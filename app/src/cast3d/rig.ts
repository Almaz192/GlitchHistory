// Cast3D rig: a 16-bone toy skeleton, forward kinematics into person space, two-bone arm IK, the pose library and
// layered blending. Everything here is pure math (no React, no scene), so cameras and props can ask where a hand or an
// eye is on any frame (render-safety: nothing the picture depends on is read back from the scene).
// Person space: origin on the ground between the feet, +y up, +z = the way the person faces, +x = the person's LEFT.
// Angles in pose tables are degrees. Conventions (rest pose = arms and legs hanging straight down):
//   spine/neck/head/pelvis [x, y, z] (order YXZ): x+ bends / nods forward, y+ turns to the person's left, z+ leans to the right.
//   shoulders/hips [x, y, z] (order XZY): x- swings the limb forward, z+ swings the LEFT limb out sideways (z- for the right),
//   y twists it. elbows: negative bends the forearm forward. knees: positive bends the shin back. ankles: + toes down.
import * as THREE from "three";

export type V3 = [number, number, number];
export const BONES = ["pelvis", "spine", "neck", "head", "shL", "elL", "haL", "shR", "elR", "haR", "hipL", "knL", "ftL", "hipR", "knR", "ftR"] as const;
export type Bone = (typeof BONES)[number];

/** body dimensions in metres (person ~1.6 m tall, head 0.65 m: ~2.5 heads) */
export const DIM = {
  pelvisY: 0.53, hipX: 0.1, hipY: -0.03, thigh: 0.22, shin: 0.21, ankle: 0.07,
  spineY: 0.06, neckY: 0.34, headY: 0.04, headR: 0.32, headC: 0.29,
  shX: 0.21, shY: 0.29, upper: 0.2, fore: 0.2, hand: 0.09,
};
/** height of the seat surface the "sitLog" pose expects (top of the log), m */
export const SIT_LOG_SEAT = 0.22;
/** the walk cycle: one full cycle (two steps) per `period` seconds, moving forward at `speed` m/s */
export const WALK = { period: 1.05, speed: 0.78 };

const ORDER: Record<Bone, THREE.EulerOrder> = {
  pelvis: "YXZ", spine: "YXZ", neck: "YXZ", head: "YXZ",
  shL: "XZY", elL: "XYZ", haL: "XYZ", shR: "XZY", elR: "XYZ", haR: "XYZ",
  hipL: "XZY", knL: "XYZ", ftL: "XYZ", hipR: "XZY", knR: "XYZ", ftR: "XYZ",
};

/** arm IK goal: wrist position (person space unless space = "chest"), elbow pole, hand rotation [x,y,z] deg */
export type IK = { hand: V3; pole?: V3; space?: "root" | "chest"; rot?: V3 };
/** a pose: joint angles (deg; hinges as one number), a pelvis offset `root` (m) and optional arm IK goals */
export type PoseDef = Partial<Record<Bone, V3 | number>> & { root?: V3; ikL?: IK; ikR?: IK };
export type PoseFn = (t: number) => PoseDef;

/** a resolved pose: one local rotation per bone + the pelvis offset */
export type Rig = { q: Record<Bone, THREE.Quaternion>; root: THREE.Vector3 };
export type Mats = Record<Bone, THREE.Matrix4>;

const D2R = Math.PI / 180;
const _e = new THREE.Euler();
const qFrom = (b: Bone, v: V3 | number | undefined, out = new THREE.Quaternion()) => {
  if (v === undefined) return out.identity();
  const a = typeof v === "number" ? ([v, 0, 0] as V3) : v;
  return out.setFromEuler(_e.set(a[0] * D2R, a[1] * D2R, a[2] * D2R, ORDER[b]));
};
export const emptyRig = (): Rig => ({ q: Object.fromEntries(BONES.map((b) => [b, new THREE.Quaternion()])) as Record<Bone, THREE.Quaternion>, root: new THREE.Vector3() });
export const cloneRig = (r: Rig): Rig => ({ q: Object.fromEntries(BONES.map((b) => [b, r.q[b].clone()])) as Record<Bone, THREE.Quaternion>, root: r.root.clone() });

// ---------------------------------------------------------------- forward kinematics
const _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1);
const local = (x: number, y: number, z: number, q: THREE.Quaternion) => new THREE.Matrix4().compose(_p.set(x, y, z), q, _s);
/** bone matrices in person space. `stretch` scales the vertical bone offsets of the trunk (tall / short people). */
export function fk(r: Rig, stretch = 1): Mats {
  const d = DIM, q = r.q;
  const pelvis = local(r.root.x, d.pelvisY * stretch + r.root.y, r.root.z, q.pelvis);
  const spine = pelvis.clone().multiply(local(0, d.spineY, 0, q.spine));
  const neck = spine.clone().multiply(local(0, d.neckY * stretch, 0, q.neck));
  const head = neck.clone().multiply(local(0, d.headY, 0, q.head));
  const arm = (s: number, sh: Bone, el: Bone, ha: Bone) => {
    const S = spine.clone().multiply(local(s * d.shX, d.shY * stretch, 0, q[sh]));
    const E = S.clone().multiply(local(0, -d.upper * stretch, 0, q[el]));
    const H = E.clone().multiply(local(0, -d.fore * stretch, 0, q[ha]));
    return [S, E, H];
  };
  const leg = (s: number, hip: Bone, kn: Bone, ft: Bone) => {
    const Hh = pelvis.clone().multiply(local(s * d.hipX, d.hipY, 0, q[hip]));
    const K = Hh.clone().multiply(local(0, -d.thigh * stretch, 0, q[kn]));
    const F = K.clone().multiply(local(0, -d.shin * stretch, 0, q[ft]));
    return [Hh, K, F];
  };
  const [shL, elL, haL] = arm(1, "shL", "elL", "haL");
  const [shR, elR, haR] = arm(-1, "shR", "elR", "haR");
  const [hipL, knL, ftL] = leg(1, "hipL", "knL", "ftL");
  const [hipR, knR, ftR] = leg(-1, "hipR", "knR", "ftR");
  return { pelvis, spine, neck, head, shL, elL, haL, shR, elR, haR, hipL, knL, ftL, hipR, knR, ftR };
}
/** a point given in a bone's local space, in person space */
export const bonePoint = (m: Mats, b: Bone, p: V3): THREE.Vector3 => new THREE.Vector3(...p).applyMatrix4(m[b]);

// ---------------------------------------------------------------- arm IK
const _v = () => new THREE.Vector3();
/** solve one arm (side +1 = left, -1 = right) so the wrist reaches `hand`; writes q.sh*, q.el*, q.ha* of the rig */
export function solveArm(r: Rig, side: 1 | -1, ik: IK, stretch = 1) {
  const d = DIM;
  const pelvis = local(r.root.x, d.pelvisY * stretch + r.root.y, r.root.z, r.q.pelvis);
  const spine = pelvis.multiply(local(0, d.spineY, 0, r.q.spine));
  const inv = spine.clone().invert();
  const T = new THREE.Vector3(...ik.hand);
  if (ik.space !== "chest") T.applyMatrix4(inv);
  const S = new THREE.Vector3(side * d.shX, d.shY * stretch, 0);
  const P = ik.pole ? new THREE.Vector3(...ik.pole) : new THREE.Vector3(side * 0.55, 0.0, -0.3);
  if (ik.pole && ik.space !== "chest") P.applyMatrix4(inv);
  const a = d.upper * stretch, b = d.fore * stretch;
  const dv = _v().subVectors(T, S);
  const dist = THREE.MathUtils.clamp(dv.length(), Math.abs(a - b) + 0.02, a + b - 0.002);
  const dir = dv.normalize();
  const cosA = THREE.MathUtils.clamp((a * a + dist * dist - b * b) / (2 * a * dist), -1, 1);
  const A = Math.acos(cosA);
  const toPole = _v().subVectors(P, S);
  let n = _v().crossVectors(dir, toPole);
  if (n.lengthSq() < 1e-8) n = _v().crossVectors(dir, new THREE.Vector3(0, 0, -1));
  if (n.lengthSq() < 1e-8) n = new THREE.Vector3(1, 0, 0);
  n.normalize();
  const u = dir.clone().multiplyScalar(Math.cos(A)).add(_v().crossVectors(n, dir).multiplyScalar(Math.sin(A))).normalize();
  const E = S.clone().addScaledVector(u, a);
  const Tw = S.clone().addScaledVector(dir, dist);
  const f = _v().subVectors(Tw, E).normalize();
  const yAx = u.clone().negate();
  let zAx = f.clone().addScaledVector(u, -f.dot(u));
  if (zAx.lengthSq() < 1e-6) zAx = _v().crossVectors(n, u);
  zAx.normalize();
  const xAx = _v().crossVectors(yAx, zAx).normalize();
  const m = new THREE.Matrix4().makeBasis(xAx, yAx, zAx);
  const sh = side > 0 ? "shL" : "shR", el = side > 0 ? "elL" : "elR", ha = side > 0 ? "haL" : "haR";
  r.q[sh].setFromRotationMatrix(m);
  const flex = Math.acos(THREE.MathUtils.clamp(u.dot(f), -1, 1));
  r.q[el].setFromAxisAngle(new THREE.Vector3(1, 0, 0), -flex);
  qFrom(ha, ik.rot, r.q[ha]);
}

// ---------------------------------------------------------------- resolving / blending
/** a pose table -> rig (IK solved against this pose's own pelvis and spine) */
export function resolvePose(def: PoseDef, stretch = 1): Rig {
  const r = emptyRig();
  for (const b of BONES) qFrom(b, def[b], r.q[b]);
  if (def.root) r.root.set(...def.root);
  if (def.ikL) solveArm(r, 1, def.ikL, stretch);
  if (def.ikR) solveArm(r, -1, def.ikR, stretch);
  return r;
}

export type Mask = "all" | "upper" | "arms" | "armL" | "armR" | "legs" | "head" | "trunk";
const MASKS: Record<Mask, Bone[]> = {
  all: [...BONES],
  upper: ["spine", "neck", "head", "shL", "elL", "haL", "shR", "elR", "haR"],
  arms: ["shL", "elL", "haL", "shR", "elR", "haR"],
  armL: ["shL", "elL", "haL"],
  armR: ["shR", "elR", "haR"],
  legs: ["pelvis", "hipL", "knL", "ftL", "hipR", "knR", "ftR"],
  head: ["neck", "head"],
  trunk: ["pelvis", "spine", "neck", "head"],
};
/** in-place: rig a moves toward rig b by w on the masked bones (the root follows when the pelvis is in the mask) */
export function blendInto(a: Rig, b: Rig, w: number, mask: Mask = "all") {
  if (w <= 0) return a;
  const k = Math.min(1, w);
  for (const bone of MASKS[mask]) a.q[bone].slerp(b.q[bone], k);
  if (MASKS[mask].includes("pelvis")) a.root.lerp(b.root, k);
  return a;
}
/** multiply an extra local rotation (deg) onto a bone */
export function addRot(r: Rig, b: Bone, deg: V3) {
  if (!deg[0] && !deg[1] && !deg[2]) return;
  r.q[b].multiply(qFrom(b, deg));
}

// ---------------------------------------------------------------- the pose library
const S = (x: number) => Math.sin(x);
const arm0 = { shL: [2, 0, 7] as V3, shR: [2, 0, -7] as V3, elL: -12, elR: -12 };

export const POSES = {
  /** relaxed standing */
  stand: { ...arm0, hipL: [0, 0, 2], hipR: [0, 0, -2], spine: [1, 0, 0], head: [-1, 0, 0] },
  /** at attention: straight, chest out, chin up, arms tight */
  attention: { shL: [0, 0, 2.5], shR: [0, 0, -2.5], elL: -3, elR: -3, spine: [-4, 0, 0], neck: [-2, 0, 0], head: [-5, 0, 0], hipL: [0, 0, 0.5], hipR: [0, 0, -0.5] },
  /** military salute, right hand at the side of the brow */
  salute: {
    shL: [0, 0, 2.5], elL: -3, spine: [-4, 0, 0], neck: [-2, 0, 0], head: [-5, 0, 0], hipL: [0, 0, 0.5], hipR: [0, 0, -0.5],
    ikR: { hand: [-0.36, 1.19, 0.15], pole: [-0.85, 0.95, 0.05], rot: [-10, -70, -12] },
  },
  /** walk cycle; t in seconds */
  walk: (t: number) => {
    const p = (2 * Math.PI * t) / WALK.period;
    const hl = -22 * S(p), hr = 22 * S(p);
    const kl = 6 + 42 * Math.max(0, Math.cos(p)) ** 1.6, kr = 6 + 42 * Math.max(0, -Math.cos(p)) ** 1.6;
    return {
      root: [0, -0.012 + 0.012 * Math.cos(2 * p), 0],
      pelvis: [0, 5 * S(p), 2 * Math.cos(2 * p)],
      spine: [4, -7 * S(p), 0], neck: [0, 3 * S(p), 0], head: [-2, 2 * S(p), 0],
      hipL: [hl, 0, 2], knL: kl, ftL: -0.55 * (hl + kl) + 6,
      hipR: [hr, 0, -2], knR: kr, ftR: -0.55 * (hr + kr) + 6,
      shL: [20 * S(p), 0, 7], elL: -16 - 10 * Math.max(0, -S(p)),
      shR: [-20 * S(p), 0, -7], elR: -16 - 10 * Math.max(0, S(p)),
    };
  },
  /** sitting on the ground by a fire, knees up, forearms on the knees, hands out toward the warmth */
  sitFire: {
    root: [0, -0.38, -0.05], spine: [16, 0, 0], neck: [4, 0, 0], head: [-8, 0, 0],
    hipL: [-130, 0, 14], knL: 105, ftL: 25, hipR: [-130, 0, -14], knR: 105, ftR: 25,
    ikL: { hand: [0.15, 0.33, 0.4], pole: [0.6, 0.2, 0.0], rot: [-40, 0, 0] },
    ikR: { hand: [-0.15, 0.33, 0.4], pole: [-0.6, 0.2, 0.0], rot: [-40, 0, 0] },
  },
  /** sitting on a log (seat top at SIT_LOG_SEAT), leaning on the thighs, hands loosely together */
  sitLog: {
    root: [0, -0.22, -0.02], spine: [12, 0, 0], neck: [3, 0, 0], head: [-5, 0, 0],
    hipL: [-86, 0, 9], knL: 88, ftL: -2, hipR: [-86, 0, -9], knR: 88, ftR: -2,
    ikL: { hand: [0.07, 0.36, 0.27], pole: [0.6, 0.4, 0.0], rot: [0, -20, 0] },
    ikR: { hand: [-0.07, 0.36, 0.27], pole: [-0.6, 0.4, 0.0], rot: [0, 20, 0] },
  },
  /** rifle held diagonally across the chest (port arms): muzzle up past the LEFT shoulder, never at the lens */
  holdRifle: {
    spine: [0, 6, 0], head: [0, -6, 0], hipL: [0, 0, 3], hipR: [0, 0, -3],
    ikR: { hand: [-0.11, 0.62, 0.24], pole: [-0.6, 0.4, -0.2], rot: [0, 0, 0] },
    ikL: { hand: [0.15, 0.88, 0.26], pole: [0.6, 0.5, -0.3], rot: [0, 0, 0] },
  },
  /** squatting to lay the rifle on the ground in front (end of "lower the rifle") */
  layRifle: {
    root: [0, -0.22, -0.08], pelvis: [25, 0, 0], spine: [38, 0, 0], neck: [-6, 0, 0], head: [-34, 0, 0],
    hipL: [-105, 0, 12], knL: 115, ftL: -35, hipR: [-105, 0, -12], knR: 115, ftR: -35,
    ikR: { hand: [-0.2, 0.13, 0.42], pole: [-0.6, 0.5, 0.1], rot: [0, 0, 0] },
    ikL: { hand: [0.22, 0.13, 0.42], pole: [0.6, 0.5, 0.1], rot: [0, 0, 0] },
  },
  /** holding a sheet of paper in both hands, reading */
  readPaper: {
    ...arm0, spine: [2, 0, 0], neck: [6, 0, 0], head: [9, 0, 0],
    ikL: { hand: [0.17, 0.82, 0.33], pole: [0.6, 0.5, -0.2], rot: [0, 0, 0] },
    ikR: { hand: [-0.17, 0.82, 0.33], pole: [-0.6, 0.5, -0.2], rot: [0, 0, 0] },
  },
  /** right hand on the LEFT shoulder of someone standing ~0.8 m to this person's right (use reachR for exact) */
  handOnShoulder: {
    ...arm0, spine: [0, -8, -2], head: [2, -10, 0],
    ikR: { hand: [-0.56, 0.9, 0.08], pole: [-0.4, 0.4, -0.4], rot: [0, 0, -30] },
  },
  /** standing, slow "no" (pair with the `shake` prop; this pose alone is a calm stand with the head down a little) */
  shakeHead: { ...arm0, spine: [3, 0, 0], head: [6, 0, 0] },
  /** down on the right knee, left foot planted, left forearm on the left knee */
  kneel: {
    root: [0, -0.215, -0.05], spine: [6, 0, 0], head: [-4, 0, 0],
    hipL: [-86, 0, 8], knL: 88, ftL: -2, hipR: [-4, 0, -6], knR: 92, ftR: -8,
    ikL: { hand: [0.13, 0.37, 0.27], pole: [0.6, 0.6, 0.0], rot: [0, 0, 0] },
    shR: [6, 0, -10], elR: -18,
  },
  /** right arm forward holding a flashlight at chest height, beam ahead and slightly down */
  holdFlashlight: {
    ...arm0, spine: [2, 4, 0],
    ikR: { hand: [-0.12, 0.8, 0.36], pole: [-0.6, 0.4, -0.1], rot: [0, 0, 0] },
  },
  /** asleep sitting on the ground, knees hugged, head resting on the knees */
  hugKnees: {
    root: [0, -0.38, -0.1], spine: [28, 0, 0], neck: [10, 14, 0], head: [2, 26, 20],
    hipL: [-135, 0, 5], knL: 130, ftL: 5, hipR: [-135, 0, -5], knR: 130, ftR: 5,
    ikL: { hand: [-0.03, 0.22, 0.3], pole: [0.6, 0.6, 0.2], rot: [0, 0, 0] },
    ikR: { hand: [0.03, 0.2, 0.3], pole: [-0.6, 0.6, 0.2], rot: [0, 0, 0] },
  },
  /** rifle slung on the back, arms relaxed (pair with rifle="back") */
  sling: { ...arm0, shR: [0, 0, -9], elR: -26 },
} satisfies Record<string, PoseDef | PoseFn>;
export type PoseName = keyof typeof POSES;
export const POSE_NAMES = Object.keys(POSES) as PoseName[];

const cache = new Map<string, Rig>();
/** the rig of a named pose at time t (static poses are solved once) */
export function poseRig(p: PoseName | PoseDef | PoseFn, t = 0, stretch = 1): Rig {
  if (typeof p === "string") {
    const def = POSES[p];
    if (!def) throw new Error(`cast3d: unknown pose ${p}`);
    if (typeof def === "function") return resolvePose(def(t), stretch);
    const k = `${p}|${stretch}`;
    let r = cache.get(k);
    if (!r) { r = resolvePose(def, stretch); cache.set(k, r); }
    return cloneRig(r);
  }
  return resolvePose(typeof p === "function" ? p(t) : p, stretch);
}

/** a layer of a pose stack: a pose, its weight (default 1) and which bones it drives (default all) */
export type PoseLayer = PoseName | PoseDef | PoseFn | { pose: PoseName | PoseDef | PoseFn; w?: number; mask?: Mask; t?: number };
export type PoseInput = PoseLayer | PoseLayer[];
const defOf = (p: PoseName | PoseDef | PoseFn, t: number): PoseDef => {
  const d: PoseDef | PoseFn = typeof p === "string" ? POSES[p] : p;
  return typeof d === "function" ? d(t) : d;
};
const _w = new THREE.Vector3(), _g = new THREE.Vector3();
/** blend a pose stack: the first layer is the base, each later one overrides its mask by its weight.
 *  A partial layer whose arm is posed by IK moves the WRIST along a straight line toward its goal (re-solving the
 *  arm), so reaches like attention -> salute or holdRifle -> layRifle look natural instead of swinging out. */
export function stackRig(input: PoseInput, t: number, stretch = 1): Rig {
  const layers = Array.isArray(input) ? input : [input];
  let out: Rig | null = null;
  for (const L of layers) {
    const o = typeof L === "object" && "pose" in L ? L : { pose: L as PoseName | PoseDef | PoseFn };
    const lt = o.t ?? t;
    const r = poseRig(o.pose, lt, stretch);
    const w = Math.max(0, o.w ?? 1), mask = o.mask ?? "all";
    if (!out) {
      if (w >= 1 && mask === "all") { out = r; continue; }
      out = poseRig("stand", t, stretch);
    }
    if (w <= 0) continue;
    const def = w < 1 ? defOf(o.pose, lt) : null;
    const arms = def ? ([[1, def.ikL], [-1, def.ikR]] as [1 | -1, IK | undefined][]).filter(([s, ik]) => ik && ik.space !== "chest" && MASKS[mask].includes(s > 0 ? "shL" : "shR")) : [];
    const before = arms.length ? fk(out, stretch) : null;
    blendInto(out, r, w, mask);
    for (const [s, ik] of arms) {
      _w.setFromMatrixPosition(before![s > 0 ? "haL" : "haR"]);
      _g.set(...ik!.hand);
      const rot = ik!.rot ? (ik!.rot.map((v) => v * w) as V3) : undefined;
      solveArm(out, s, { hand: _w.lerp(_g, w).toArray() as V3, pole: ik!.pole, rot }, stretch);
    }
  }
  return out ?? poseRig("stand", t, stretch);
}
