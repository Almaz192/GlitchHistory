// Video 02 "Mona Lisa", part A helpers (owner: shotsA.tsx and its shotsA_* files): vector math, smooth camera keys,
// walkers along paths, person-space helpers, and the small set pieces part A needs that the world / cast kits do not
// have (step stool, FERMÉ sign stand, the painting peeking from under the smock, a cap, a key, a shrug pose).
// Everything is a pure function of the frame; meshes / materials are created in useMemo or module caches (render-safe).
import React, { useMemo } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { glide } from "../../engine/camera";
import type { V3 } from "../../engine/camera";
import type { Mats, PoseDef } from "../../cast3d/rig";
import { WALK } from "../../cast3d/rig";
import type { PersonProps } from "../../cast3d/Person";
import { MonaLisa as ToyMona, pmat, handAt } from "../../cast3d/props_mona";
import * as P from "../../cast3d/parts";
import { Plaque } from "../../world/louvre";

// ================================================================ math
export const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scl = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
export const nrm = (a: V3): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const mix = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const smooth = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/** smootherstep ramp between two frames */
export const ramp = (f: number, f0: number, f1: number) => glide((f - f0) / Math.max(1, f1 - f0));
export const toV3 = (v: { x: number; y: number; z: number }): V3 => [v.x, v.y, v.z];
export const D2R = Math.PI / 180;
/** a horizontal direction from a yaw in degrees (0 = +z, 90 = +x) */
export const dirOf = (yawDeg: number): V3 => [Math.sin(yawDeg * D2R), 0, Math.cos(yawDeg * D2R)];

/** C1 curve through [frame, value] keys (3-point parabolic tangents); s0 / s1 = end slopes (default 0: ease in / out;
 *  pass "free" for the secant). Clamped outside the keys. */
export function curve(keys: [number, number][], s0: number | "free" = 0, s1: number | "free" = 0) {
  const n = keys.length, xs = keys.map((k) => k[0]), ys = keys.map((k) => k[1]);
  if (n === 1) return () => ys[0];
  const m = ys.map((_, i) => {
    if (i === 0) return s0 === "free" ? (ys[1] - ys[0]) / (xs[1] - xs[0]) : s0;
    if (i === n - 1) return s1 === "free" ? (ys[n - 1] - ys[n - 2]) / (xs[n - 1] - xs[n - 2]) : s1;
    const h0 = xs[i] - xs[i - 1], h1 = xs[i + 1] - xs[i], d0 = (ys[i] - ys[i - 1]) / h0, d1 = (ys[i + 1] - ys[i]) / h1;
    return (d0 * h1 + d1 * h0) / (h0 + h1);
  });
  return (x: number) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0;
    while (x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i], t = (x - xs[i]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
  };
}
/** monotone version (Fritsch-Carlson: never overshoots; for distances along a path, time, amounts) */
export function mono(keys: [number, number][], s0 = 0, s1 = 0) {
  const n = keys.length, xs = keys.map((k) => k[0]), ys = keys.map((k) => k[1]);
  if (n === 1) return () => ys[0];
  const h = xs.slice(1).map((x, i) => x - xs[i]), d = ys.slice(1).map((y, i) => (y - ys[i]) / h[i]);
  const m = ys.map((_, i) => {
    if (i === 0) return s0;
    if (i === n - 1) return s1;
    if (d[i - 1] * d[i] <= 0) return 0;
    const w1 = 2 * h[i] + h[i - 1], w2 = h[i] + 2 * h[i - 1];
    return (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
  });
  return (x: number) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0;
    while (x > xs[i + 1]) i++;
    const t = (x - xs[i]) / h[i], t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h[i] * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h[i] * m[i + 1];
  };
}
/** a V3 curve through [frame, V3] keys */
export function curve3(keys: [number, V3][], s0: number | "free" = 0, s1: number | "free" = 0) {
  const c = [0, 1, 2].map((i) => curve(keys.map(([f, v]) => [f, v[i]] as [number, number]), s0, s1));
  return (f: number): V3 => [c[0](f), c[1](f), c[2](f)];
}
/** step-wise value from [frame, value] keys, eased between neighbours over their gap */
export const tw = (f: number, keys: [number, number][]) => mono(keys)(f);

// ================================================================ camera
export type CamOut = { pos: V3; look: V3; fov: number };
export type CamKey3 = { f: number; pos: V3; look: V3; fov: number };
/** a smooth camera through keys at their frames: per-coordinate monotone cubic (C1, never overshoots between keys;
 *  eases in at the first key and out at the last unless `free0` / `free1`, which start / end with the secant speed) */
export function keyCam(keys: CamKey3[], o: { free0?: boolean; free1?: boolean } = {}) {
  const n = keys.length;
  const sl = (a: number, b: number, i: number, j: number) => (b - a) / Math.max(1, keys[j].f - keys[i].f);
  const ch = (get: (k: CamKey3) => number) => {
    const k: [number, number][] = keys.map((x) => [x.f, get(x)]);
    const s0 = o.free0 && n > 1 ? sl(k[0][1], k[1][1], 0, 1) : 0, s1 = o.free1 && n > 1 ? sl(k[n - 2][1], k[n - 1][1], n - 2, n - 1) : 0;
    return mono(k, s0, s1);
  };
  const P = [0, 1, 2].map((i) => ch((k) => k.pos[i])), L = [0, 1, 2].map((i) => ch((k) => k.look[i])), F = ch((k) => k.fov);
  return (f: number): CamOut => ({ pos: [P[0](f), P[1](f), P[2](f)], look: [L[0](f), L[1](f), L[2](f)], fov: F(f) });
}
/** camera at `target + axis * dist` looking at the target */
export const onAxis = (target: V3, axis: V3, dist: number, fov: number): CamOut => ({ pos: add(target, nrm(axis), dist), look: target, fov });
/** orbit point around a centre: yaw deg (0 = +z), elevation deg, distance */
export const orbitPt = (c: V3, yaw: number, el: number, d: number): V3 => {
  const a = yaw * D2R, e = el * D2R;
  return [c[0] + Math.sin(a) * Math.cos(e) * d, c[1] + Math.sin(e) * d, c[2] + Math.cos(a) * Math.cos(e) * d];
};
/** blend two cameras (positions / looks / fov linearly) */
export const mixCam = (a: CamOut, b: CamOut, t: number): CamOut => ({ pos: mix(a.pos, b.pos, t), look: mix(a.look, b.look, t), fov: lerp(a.fov, b.fov, t) });

/** set the camera's near / far planes (render-time) */
export const CamRange: React.FC<{ near: number; far: number }> = ({ near, far }) => {
  const { camera } = useThree();
  const c = camera as THREE.PerspectiveCamera;
  if (c.near !== near || c.far !== far) { c.near = near; c.far = far; c.updateProjectionMatrix(); }
  return null;
};

// ================================================================ walkers
/** a walking line: points (feet level) + distance keys [frame, metres along the line] */
export type WalkSpec = { path: V3[]; dist: [number, number][]; speed?: number };
const pathCache = new Map<V3[], { pts: V3[]; L: number[] }>();
function sampled(path: V3[]) {
  let c = pathCache.get(path);
  if (c) return c;
  // centripetal Catmull-Rom through the points, densely sampled, arc-length table
  const n = path.length, get = (i: number): V3 => (i < 0 ? add(path[0], sub(path[0], path[1])) : i >= n ? add(path[n - 1], sub(path[n - 1], path[n - 2])) : path[i]);
  const pts: V3[] = [];
  for (let i = 0; i < n - 1; i++) {
    const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2);
    const td = (a: V3, b: V3) => Math.pow(len(sub(b, a)) || 1e-4, 0.5);
    const t1 = td(p0, p1), t2 = t1 + td(p1, p2), t3 = t2 + td(p2, p3);
    for (let s = 0; s < 24; s++) {
      const t = t1 + (t2 - t1) * (s / 24);
      const L = (a: V3, b: V3, ta: number, tb: number) => mix(a, b, (t - ta) / (tb - ta || 1e-6));
      const A1 = L(p0, p1, 0, t1), A2 = L(p1, p2, t1, t2), A3 = L(p2, p3, t2, t3);
      const B1 = L(A1, A2, 0, t2), B2 = L(A2, A3, t1, t3);
      pts.push(L(B1, B2, t1, t2));
    }
  }
  pts.push(path[n - 1]);
  const Ls = [0];
  for (let i = 1; i < pts.length; i++) Ls.push(Ls[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]));
  c = { pts, L: Ls };
  pathCache.set(path, c);
  return c;
}
/** point on a path at arc length d (horizontal length; y follows the points) */
export function pathAt(path: V3[], d: number): V3 {
  const { pts, L } = sampled(path);
  const D = Math.min(Math.max(d, 0), L[L.length - 1]);
  let i = 1;
  while (i < L.length - 1 && L[i] < D) i++;
  return mix(pts[i - 1], pts[i], (D - L[i - 1]) / Math.max(1e-6, L[i] - L[i - 1]));
}
export const pathLen = (path: V3[]) => { const { L } = sampled(path); return L[L.length - 1]; };
/** a walker at frame f: feet position, heading (deg), walk phase (s), speed fraction 0..1 */
export function walkAt(w: WalkSpec, f: number) {
  const D = mono(w.dist), d = D(f), sp = w.speed ?? WALK.speed;
  const pos = pathAt(w.path, d);
  const a = pathAt(w.path, d - 0.08), b = pathAt(w.path, d + 0.08);
  const yaw = Math.atan2(b[0] - a[0], b[2] - a[2]) / D2R;
  const v = Math.abs(D(f + 0.5) - D(f - 0.5)) * 30;
  return { pos, yaw, t: d / sp, moving: clamp01(v / (sp * 0.6)), d };
}
/** walk pose stack: the walk cycle at distance-locked phase, settling to a stand as the walker stops */
export const walkPose = (wk: { t: number; moving: number }, base: PersonProps["pose"] = "walk"): PersonProps["pose"] =>
  [{ pose: base as never, t: wk.t }, { pose: "stand", w: 1 - wk.moving }];
/** unwrap an angle (deg) toward a reference so blends never spin the long way */
export const near = (a: number, ref: number) => a + 360 * Math.round((ref - a) / 360);

// ================================================================ person-space helpers
const rootM = (p: Pick<PersonProps, "position" | "rotationY" | "scale" | "spec">) => new THREE.Matrix4().compose(
  new THREE.Vector3(...(p.position ?? [0, 0, 0])), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (p.rotationY ?? 0) * D2R),
  new THREE.Vector3().setScalar((p.scale ?? 1) * (p.spec.height ?? 1)));
/** world point -> person space */
export const toLocal = (p: Pick<PersonProps, "position" | "rotationY" | "scale" | "spec">, w: V3): V3 => toV3(new THREE.Vector3(...w).applyMatrix4(rootM(p).invert()));
/** person space -> world */
export const toWorld = (p: Pick<PersonProps, "position" | "rotationY" | "scale" | "spec">, l: V3): V3 => toV3(new THREE.Vector3(...l).applyMatrix4(rootM(p)));
/** face expression with a talking mouth (open 0..1) */
export const talkAmt = (f: number, f0: number, f1: number, amp = 1) => {
  if (f < f0 || f > f1) return 0;
  const e = smooth(f0, f0 + 5, f) * smooth(f1, f1 - 5, f);
  return e * amp * (0.5 + 0.5 * Math.abs(Math.sin(f * 0.55) * Math.sin(f * 0.23 + 1.3)));
};

// ================================================================ poses
/** a shrug: shoulders up, forearms out, palms up */
export const SHRUG: PoseDef = {
  hipL: [0, 0, 3], hipR: [0, 0, -3], spine: [-3, 0, 0], neck: [0, 0, 0], head: [-6, 0, 6],
  ikL: { hand: [0.3, 0.72, 0.17], pole: [0.8, -0.2, -0.3], rot: [0, 0, 60] },
  ikR: { hand: [-0.3, 0.72, 0.17], pole: [-0.8, -0.2, -0.3], rot: [0, 0, -60] },
};
/** holding a cap in front of the belly with both hands (the nervous young artist) */
export const CAP_HANDS: PoseDef = {
  ikL: { hand: [0.06, 0.5, 0.25], pole: [0.7, 0.2, -0.2], rot: [-40, 0, 30] },
  ikR: { hand: [-0.06, 0.5, 0.25], pole: [-0.7, 0.2, -0.2], rot: [-40, 0, -30] },
};
/** hugging a flat thing to the chest: both mittens on its sides (the painting under the cloth, see CoatPainting) */
export const CARRY_COAT: PoseDef = {
  spine: [3, 0, 0], head: [-2, 0, 0],
  ikL: { hand: [0.2, 0.66, 0.22], pole: [0.8, -0.2, -0.3], rot: [0, 0, 0] },
  ikR: { hand: [-0.2, 0.68, 0.22], pole: [-0.8, -0.2, -0.3], rot: [0, 0, 0] },
};

// ================================================================ props
/** the painting pressed to the chest under a white cloth: rendered in SPINE space (attach with M.spine). The framed
 *  panel (toy scale) sits on the chest; a draped cloth covers its lower part on a slant, so the frame corner on his
 *  LEFT (+x) and her eyes show. cover 0..1 pulls the cloth up over her face. */
export const COAT_PAINT = { y: 0.09, z: 0.19, scale: 0.8, tilt: -0.08 };
/** her face on the panel, painting space (panel centre at the origin, picture toward +z) */
export const MONA_FACE_P: V3 = [0, 0.085, 0.012];
const drapeGeo = () => P.geo("gmA-drape", () => {
  const W = 0.44, Hh = 0.33, g = new THREE.PlaneGeometry(W, Hh, 28, 20);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), ax = Math.abs(x) / (W / 2), top = (y + Hh / 2) / Hh;
    // rounded over the panel, wrapping back at the sides, soft vertical folds that fade toward the top edge
    let z = 0.026 - 0.05 * Math.max(0, ax - 0.78) ** 2 * 8;
    z += (0.008 + 0.006 * (1 - top)) * Math.sin(x * 46 + 0.7) + 0.004 * Math.sin(x * 97 + y * 13);
    // the top edge rolls over a little
    z += 0.012 * Math.max(0, top - 0.9) * 10;
    p.setXYZ(i, x + 0.004 * Math.sin(y * 40), y, z);
  }
  g.computeVertexNormals();
  return g;
});
export const CoatPainting: React.FC<{ color?: string; cover?: number }> = ({ color = "#efebe2", cover = 0 }) => {
  const cloth = pmat(`gmA-drape:${color}`, color, { rough: 0.95, map: P.wearTexture(0, 5), side: THREE.DoubleSide });
  const c = COAT_PAINT;
  const fy = lerp(-0.1, 0.1, cover), rot = lerp(-0.36, -0.1, cover);
  return (
    <group position={[0, c.y, c.z]} rotation={[c.tilt, 0, 0]}>
      <ToyMona scale={c.scale} position={[0, 0, 0]} />
      <mesh geometry={drapeGeo()} material={cloth} position={[0.0, fy, 0.016]} rotation={[0, 0, rot]} castShadow receiveShadow />
    </group>
  );
};
/** a museum step stool (0.52 m), origin on the floor at its centre */
export const STOOL_H = 0.52;
export const StepStool: React.FC<{ at: V3; yaw?: number }> = ({ at, yaw = 0 }) => {
  const wood = pmat("gmA-stool", "#7a5434", { rough: 0.7 }), top = pmat("gmA-stoolTop", "#8e6440", { rough: 0.6 });
  const H = STOOL_H;
  return (
    <group position={at} rotation={[0, yaw, 0]}>
      <mesh geometry={P.rbox(0.46, 0.035, 0.36, 0.01)} material={top} position={[0, H - 0.0175, 0]} castShadow receiveShadow />
      {[-1, 1].map((s) => <mesh key={s} geometry={P.rbox(0.03, H - 0.035, 0.34, 0.006)} material={wood} position={[s * 0.2, (H - 0.035) / 2, 0]} castShadow receiveShadow />)}
      <mesh geometry={P.rbox(0.38, 0.05, 0.02, 0.005)} material={wood} position={[0, H * 0.35, 0.16]} castShadow />
      <mesh geometry={P.rbox(0.38, 0.05, 0.02, 0.005)} material={wood} position={[0, H * 0.35, -0.16]} castShadow />
    </group>
  );
};
/** a sign stand: turned post on a round base with a board "FERMÉ" hanging from a brass bar; origin on the floor */
export const SignStand: React.FC<{ at: V3; yaw?: number; text?: string }> = ({ at, yaw = 0, text = "FERMÉ" }) => {
  const brass = pmat("gmA-brass", "#c8a050", { rough: 0.35, metal: 0.8 }), iron = pmat("gmA-iron", "#2a2420", { rough: 0.5, metal: 0.4 });
  return (
    <group position={at} rotation={[0, yaw, 0]}>
      <mesh geometry={P.cyl(0.17, 0.2, 0.04, 20)} material={iron} position={[0, 0.02, 0]} castShadow receiveShadow />
      <mesh geometry={P.cyl(0.028, 0.034, 1.12, 12)} material={brass} position={[0, 0.6, 0]} castShadow />
      <mesh geometry={P.sphere(0.045, 12, 10)} material={brass} position={[0, 1.18, 0]} castShadow />
      <Plaque at={[0, 0.98, 0.04]} text={text} w={0.5} h={0.2} plate="#ece2c8" ink="#3a2414" />
    </group>
  );
};
/** a soft flat cap held in both hands (person space: attach with M) */
export const HeldCap: React.FC<{ M: Mats; color?: string; squeeze?: number }> = ({ M, color = "#4a4038", squeeze = 0 }) => {
  const c = handAt(M, "L").add(handAt(M, "R")).multiplyScalar(0.5);
  const yaw = new THREE.Euler().setFromRotationMatrix(M.pelvis, "YXZ").y;
  const m = pmat(`gmA-cap:${color}`, color, { rough: 0.95, map: P.wearTexture(0.1, 9) });
  return (
    <group position={[c.x, c.y + 0.02, c.z + 0.02]} rotation={[1.25, yaw, 0]} scale={[1 - 0.25 * squeeze, 1, 1 + 0.1 * squeeze]}>
      <mesh geometry={P.sphere(0.12, 16, 10)} material={m} scale={[1, 0.32, 0.95]} castShadow />
      <mesh geometry={P.rbox(0.16, 0.012, 0.08, 0.005)} material={m} position={[0, -0.02, 0.1]} castShadow />
    </group>
  );
};
/** a big iron key in a hand (person space) */
export const HeldKey: React.FC<{ M: Mats; side?: "L" | "R"; turn?: number }> = ({ M, side = "R", turn = 0 }) => {
  const c = handAt(M, side);
  const yaw = new THREE.Euler().setFromRotationMatrix(M.pelvis, "YXZ").y;
  const m = pmat("gmA-key", "#3a3632", { rough: 0.4, metal: 0.7 });
  return (
    <group position={[c.x, c.y, c.z]} rotation={[0, yaw, turn]}>
      <mesh geometry={P.cyl(0.006, 0.006, 0.11, 8)} material={m} position={[0, 0, 0.06]} rotation={[Math.PI / 2, 0, 0]} />
      <mesh geometry={P.geo("gmA-keyRing", () => new THREE.TorusGeometry(0.022, 0.006, 6, 14))} material={m} position={[0, 0, 0.0]} />
      <mesh geometry={P.rbox(0.008, 0.03, 0.02, 0.002)} material={m} position={[0, -0.016, 0.105]} />
    </group>
  );
};
