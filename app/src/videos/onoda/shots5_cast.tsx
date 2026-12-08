// Shot 5 cast: the old soldier (HERO_OLD, ragged) walks up the trail with his rifle at port arms, stops in front of his
// old commander (OFFICER_OLD: coat, old cap, book in the pocket), grounds the rifle at his left side and salutes; the old
// man raises a folded paper, unfolds it and reads ("stop fighting", lips moving); the soldier squats and lays the rifle
// down, lets go and slowly stands with his head bowed. Everything is a pure function of the frame (render-safe): poses
// are pose stacks, the rifle and the paper are drawn here (not by <Person>) so they can pass from hand to hand / unfold.
import React, { useMemo } from "react";
import * as THREE from "three";
import { Person, Rifle, rifleMatrix, personRig, HERO_OLD, OFFICER_OLD, POSES, WALK, fk, faceOf, DIM } from "../../cast3d";
import type { PoseDef, PoseLayer, PersonProps, ExprName, Face } from "../../cast3d";
import type { Mats } from "../../cast3d/rig";
import { paperTexture } from "../../cast3d/parts";
import { B5, ramp, ramp5 } from "./shots5_beats";
import { G5, SPOT5 } from "./shots5_glade";

// ---------------------------------------------------------------- beats (frames from the voice)
export const K5 = {
  walkSlow: B5.oldMan + 8,       // starts slowing down
  walkStop: B5.books + 6,        // standing still
  ordS: B5.flew - 14, ordE: B5.flew,              // rifle from port arms to his left side (order arms)
  salS: B5.flew + 2, salE: B5.flew + 14,          // right hand up to the brow
  salDownS: B5.give + 10, salDownE: B5.give + 22,
  nod: B5.flew + 18,                              // the old man answers the salute with a small nod
  readS: B5.give - 2, readE: B5.give + 18,        // paper up
  openS: B5.give + 14, openE: B5.order + 8,       // paper unfolds
  lowerS: B5.fighting + 14, lowerE: B5.fighting + 36,
  layS: B5.soldier + 2, layE: B5.laid + 10,       // squat, rifle down to the ground
  release: B5.rifle - 4,                          // hands let go (rifle now lies on the ground)
  riseS: B5.rifle - 1, riseE: B5.one + 8,         // he stands up (slowly, head bowed)
};
const SPEED = WALK.speed;
/** metres walked since the first frame (constant pace, then a smooth stop) */
const walked = (f: number) => {
  const a = K5.walkSlow, b = K5.walkStop, s = B5.start, fr = SPEED / 30;
  if (f <= a) return Math.max(0, f - s) * fr;
  const u = Math.min(1, (f - a) / (b - a));
  return ((a - s) + (b - a) * (u - u * u * u + (u * u * u * u) / 2)) * fr;
};
const TRAIL = walked(K5.walkStop);
/** the soldier's local floor position (x, z) at frame f */
export const heroXZ = (f: number): [number, number] => [SPOT5.hero[0], SPOT5.hero[1] + TRAIL - walked(f)];
const HERO_YAW_END = (Math.atan2(SPOT5.officer[0] - SPOT5.hero[0], SPOT5.officer[1] - SPOT5.hero[1]) * 180) / Math.PI;
const OFFICER_YAW = (Math.atan2(SPOT5.hero[0] - SPOT5.officer[0], SPOT5.hero[1] - SPOT5.officer[1]) * 180) / Math.PI;

// ---------------------------------------------------------------- custom poses
/** squatting to lay the rifle down a little further in front than the library pose (his big head must not hide it) */
const LAY: PoseDef = { ...POSES.layRifle, ikR: { hand: [-0.2, 0.13, 0.52], pole: [-0.6, 0.5, 0.1], rot: [0, 0, 0] }, ikL: { hand: [0.22, 0.13, 0.52], pole: [0.6, 0.5, 0.1], rot: [0, 0, 0] } };
/** order arms: rifle upright at his LEFT side, left hand round the stock, butt on the ground (right hand free) */
const ORDER: PoseDef = { ...POSES.attention, ikL: { hand: [0.235, 0.525, 0.075], pole: [0.8, 0.7, -0.4], rot: [0, -8, 4] } };
/** the old man holding a folded paper in both hands in front of his belt */
const HOLD_LOW: PoseDef = {
  ...POSES.stand, spine: [2, 0, 0], head: [2, 0, 0],
  ikL: { hand: [0.08, 0.6, 0.2], pole: [0.6, 0.3, -0.35], rot: [0, 0, 0] },
  ikR: { hand: [-0.08, 0.6, 0.2], pole: [-0.6, 0.3, -0.35], rot: [0, 0, 0] },
};

// ---------------------------------------------------------------- matrices
const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p2 = new THREE.Vector3(), _q2 = new THREE.Quaternion(), _s2 = new THREE.Vector3();
/** blend two rigid matrices (lerp position, slerp rotation) */
const mixM = (a: THREE.Matrix4, b: THREE.Matrix4, k: number) => {
  if (k <= 0) return a.clone();
  if (k >= 1) return b.clone();
  a.decompose(_p, _q, _s); b.decompose(_p2, _q2, _s2);
  return new THREE.Matrix4().compose(_p.lerp(_p2, k), _q.slerp(_q2, k), _s.lerp(_s2, k));
};
const handC = (m: Mats, b: "haL" | "haR") => new THREE.Vector3(0, -0.045, 0.004).applyMatrix4(m[b]);
const basis = (o: THREE.Vector3, yAx: THREE.Vector3, zRef: THREE.Vector3) => {
  const y = yAx.clone().normalize(), z = zRef.clone().addScaledVector(y, -zRef.dot(y)).normalize(), x = new THREE.Vector3().crossVectors(y, z).normalize();
  return new THREE.Matrix4().makeBasis(x, y, z).setPosition(o);
};
/** rifle in the left hand at order arms, as an offset from the hand bone (so it follows the hand exactly) */
const ORDER_OFF = (() => {
  const M = fk(personRig({ spec: HERO_OLD, pose: ORDER, breathe: false }));
  const hc = handC(M, "haL"), ax = new THREE.Vector3(0, 1, 0.07).normalize();
  const g = (hc.y - 0.03) / ax.y;
  const R = basis(hc.clone().addScaledVector(ax, -g), ax, new THREE.Vector3(0, 0, 1));
  return M.haL.clone().invert().multiply(R);
})();

/** the rifle lying on the ground where LAY puts it down (person space, flattened onto the floor) */
const RIFLE_GROUND = (() => {
  const m = rifleMatrix(fk(personRig({ spec: HERO_OLD, pose: LAY, breathe: false })), "hands");
  const o = new THREE.Vector3().setFromMatrixPosition(m), ax = new THREE.Vector3().setFromMatrixColumn(m, 1);
  ax.y = 0; ax.normalize(); o.y = 0.035;
  return basis(o, ax, new THREE.Vector3(0, 0, 1));
})();
/** where the rifle lies (local glade x, z of its middle) */
export const rifleRestXZ = (): [number, number] => {
  const c = new THREE.Vector3(0, 0.5, 0).applyMatrix4(RIFLE_GROUND), a = (HERO_YAW_END * Math.PI) / 180;
  return [SPOT5.hero[0] + c.x * Math.cos(a) + c.z * Math.sin(a), SPOT5.hero[1] - c.x * Math.sin(a) + c.z * Math.cos(a)];
};

// ---------------------------------------------------------------- the soldier
type HeroState = { props: PersonProps; rifle: THREE.Matrix4; pos: [number, number, number]; yaw: number };
const mix = (list: [ExprName, number][]) => list.filter(([, w]) => w > 1e-3) as [ExprName, number][];

export function heroAt(f: number): HeroState {
  const [x, z] = heroXZ(f);
  const pos = G5(x, 0, z);
  const yaw = 180 + (HERO_YAW_END - 180 + (HERO_YAW_END < 0 ? 360 : 0)) * ramp(f, K5.walkSlow, K5.walkStop);
  const t = f / 30;
  const kStop = ramp(f, K5.walkSlow, K5.walkStop + 4);
  const kOrd = ramp5(f, K5.ordS, K5.ordE);
  const kSal = ramp5(f, K5.salS, K5.salE) * (1 - ramp5(f, K5.salDownS, K5.salDownE));
  const kLay = ramp5(f, K5.layS, K5.layE);
  const kRise = ramp5(f, K5.riseS, K5.riseE);
  const released = f >= K5.release;
  const tw = walked(f) / SPEED + 0.3;     // walk-cycle time follows the distance: strides slow down as he stops
  const layers: PoseLayer[] = released
    ? ["stand", { pose: LAY, w: 1 - kRise }]
    : [{ pose: "walk", t: tw }, { pose: "attention", w: kStop }, { pose: "holdRifle", mask: "arms" }, { pose: ORDER, mask: "arms", w: kOrd },
      { pose: "salute", mask: "armR", w: kSal }, { pose: LAY, w: kLay }];
  // head: down a little while walking, up when he sees him, bowed after he lets go of the rifle
  const look: [number, number, number] = [0, -5 + 7 * ramp(f, B5.oldMan, B5.oldMan + 16) - 13 * kRise, 0];
  // face: haunted -> recognition -> determined (salute) -> sad -> tears (welling, never falling) -> relief
  const wSur = 0.65 * ramp(f, B5.oldMan + 4, B5.oldMan + 18) * (1 - ramp(f, K5.ordS, K5.ordE + 6));
  const wDet = ramp(f, K5.ordS, K5.salE) * (1 - ramp(f, B5.stop - 6, B5.stop + 14));
  const wSad = ramp(f, B5.stop - 6, B5.stop + 14) * (1 - ramp(f, B5.fighting, B5.soldier + 8));
  const wCry = ramp(f, B5.fighting, B5.soldier + 8) * (1 - 0.6 * ramp(f, K5.riseS, K5.riseE));
  const wRel = 0.8 * ramp(f, K5.riseS, K5.riseE);
  const wHaunt = Math.max(0, 1 - wDet - wSad - wCry - wRel);
  const expr = mix([["haunted", wHaunt], ["surprised", wSur], ["determined", wDet], ["sad", wSad], ["crying", wCry], ["relieved", wRel]]);
  const props: PersonProps = { spec: HERO_OLD, pose: layers, t, look, expr, rifle: "none", position: pos, rotationY: yaw, catchlight: 0.9 };
  // rifle (person space)
  const M = fk(personRig(props));
  const port = () => rifleMatrix(M, "hands"), order = () => M.haL.clone().multiply(ORDER_OFF);
  let rifle: THREE.Matrix4;
  if (released) rifle = mixM(rifleMatrix(fk(personRig({ ...props, pose: LAY })), "hands"), RIFLE_GROUND, ramp(f, K5.release, K5.release + 6));
  else if (f < K5.ordS) rifle = port();
  else if (f < K5.layS) rifle = mixM(port(), order(), kOrd);
  else rifle = mixM(order(), port(), ramp(f, K5.layS + 2, K5.layE - 6));
  return { props, rifle, pos, yaw };
}

// ---------------------------------------------------------------- the old commander
export function officerAt(f: number) {
  const pos = G5(SPOT5.officer[0], 0, SPOT5.officer[1]);
  const t = f / 30 + 1.7;
  const kRead = ramp5(f, K5.readS, K5.readE) * (1 - ramp5(f, K5.lowerS, K5.lowerE));
  const open = ramp5(f, K5.openS, K5.openE) * (1 - 0.85 * ramp5(f, K5.lowerS + 6, K5.lowerE + 10));
  const nod = Math.sin(Math.PI * Math.min(1, Math.max(0, (f - K5.nod) / 18))) ** 2;
  const look: [number, number, number] = [0, -2 - 11 * nod + 6 * ramp(f, K5.lowerS, K5.lowerE), 0];
  const wStern = ramp(f, K5.readS, K5.readE) * (1 - ramp(f, B5.fighting, B5.fighting + 20));
  const wSad = ramp(f, B5.fighting, B5.fighting + 20);
  const w0 = Math.max(0, 1 - wStern - wSad);
  const face: Face = faceOf(mix([["gentle", w0 * 0.5 + wSad * 0.35], ["sad", w0 * 0.5 + wSad * 0.65 + wStern * 0.3], ["stern", wStern * 0.45], ["tired", wStern * 0.25]]));
  // lips move with "stop fighting" (stop | fight | ing)
  const syl = [[B5.stop, B5.stop + 8], [B5.stop + 9, B5.stop + 16], [B5.stop + 17, B5.fighting - 1]];
  let mo = 0;
  for (const [a, b] of syl) if (f >= a && f <= b) mo = Math.max(mo, 0.32 * Math.sin((Math.PI * (f - a)) / (b - a)));
  const expr: Partial<Face> = { ...face, mouthO: mo, mouthW: face.mouthW * (1 - 0.35 * mo / 0.32) };
  const props: PersonProps = { spec: OFFICER_OLD, pose: [HOLD_LOW, { pose: "readPaper", w: kRead }], t, look, expr, position: pos, rotationY: OFFICER_YAW + 16 * kRead, catchlight: 0.9 };
  return { props, open, read: kRead, M: fk(personRig(props)), pos };
}

// ---------------------------------------------------------------- the paper (folded in half, opens on its fold)
const PW = 0.27, PH = 0.19;
const paperParts = () => {
  const half = (top: boolean) => {
    const g = new THREE.PlaneGeometry(PW, PH);
    g.translate(0, PH / 2, 0);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, (top ? 0.5 : 0) + uv.getY(i) * 0.5);
    return g;
  };
  const front = new THREE.MeshStandardMaterial({ color: "#ffffff", map: paperTexture(), roughness: 0.9 });
  const back = new THREE.MeshStandardMaterial({ color: "#e9e1cd", roughness: 0.92 });
  return { bottom: half(false), top: half(true), plain: new THREE.PlaneGeometry(PW, PH).translate(0, PH / 2, 0), front, back };
};
const Paper: React.FC<{ M: Mats; open: number; read: number }> = ({ M, open, read }) => {
  const P = useMemo(paperParts, []);
  const l = handC(M, "haL"), r = handC(M, "haR");
  const c = l.clone().add(r).multiplyScalar(0.5);
  const eye = new THREE.Vector3(0, DIM.headC, 0.2).applyMatrix4(M.head);
  const xa = r.clone().sub(l).normalize(), back = new THREE.Vector3(0, 0, -1).transformDirection(M.spine);
  const fwd = new THREE.Vector3(0, 0.45, -1).normalize().transformDirection(M.spine);   // held low: facing him, tilted up a little
  const zr = eye.clone().sub(c).normalize().add(back.multiplyScalar(1.7)).normalize().lerp(fwd, 1 - read);
  const zAx = zr.addScaledVector(xa, -zr.dot(xa)).normalize(), yAx = new THREE.Vector3().crossVectors(zAx, xa);
  const m = new THREE.Matrix4().makeBasis(xa, yAx, zAx).setPosition(c);
  const phi = Math.PI * (1 - open) * 0.985 + 0.12 * open;   // folded (top half down over the front) -> open with a soft crease
  const y0 = -0.045;
  return (
    <group matrixAutoUpdate={false} matrix={m}>
      <group position={[0, y0, 0]}>
        <mesh geometry={P.bottom} material={P.front} position={[0, 0, 0.0012]} castShadow />
        <mesh geometry={P.plain} material={P.back} position={[0, 0, -0.0012]} rotation={[0, Math.PI, 0]} castShadow />
        <group position={[0, PH, 0]} rotation={[phi, 0, 0]}>
          <mesh geometry={P.top} material={P.front} position={[0, 0, -0.0012]} castShadow />
          <mesh geometry={P.plain} material={P.back} position={[0, 0, -0.0036]} rotation={[0, Math.PI, 0]} castShadow />
        </group>
      </group>
    </group>
  );
};

// ---------------------------------------------------------------- the two men on the glade
export const Cast5: React.FC<{ f: number }> = ({ f }) => {
  const h = heroAt(f), o = officerAt(f);
  const D = Math.PI / 180;
  return (
    <>
      <Person {...h.props} />
      <group position={h.pos} rotation={[0, h.yaw * D, 0]}><Rifle matrix={h.rifle} /></group>
      <Person {...o.props} />
      <group position={o.pos} rotation={[0, (o.props.rotationY ?? 0) * D, 0]}><Paper M={o.M} open={o.open} read={o.read} /></group>
    </>
  );
};
