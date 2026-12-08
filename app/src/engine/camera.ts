// Camera grammar (SCENE_PLAN 3, template story.ts): a shot is a list of keys. The first key frames the shot; every
// later key glides there with a symmetric smootherstep over `dur` frames (default 24) or jumps there on `cut`.
// Holds should creep: give a key `push` (% of the camera-to-look distance per frame, 0.15-0.35 normal, ~0.6 on punch
// words), `zoom` (% of tan(fov/2) per frame, for lenses next to walls), or `track` (metres per frame, pos + look).
// Positions can be functions of the frame (orbit / crane helpers below). Kicks are impact shakes: the image flips sign
// every frame and decays over 7 frames. Angles: fov and roll in degrees.
import * as THREE from "three";

export type V3 = [number, number, number];
export type V3Fn = V3 | ((f: number) => V3);
export type NumFn = number | ((f: number) => number);
export type CamKey = {
  f: number;          // frame the key starts (use tl.at("word") for word anchors)
  dur?: number;       // glide length in frames (default 24)
  cut?: boolean;      // hard cut on f instead of a glide
  pos: V3Fn;
  look: V3Fn;
  fov?: NumFn;        // vertical fov, degrees (default 40)
  roll?: NumFn;       // degrees, + = clockwise on screen
  push?: number;      // dolly toward look, % of the distance per frame from f
  zoom?: number;      // lens push, % of tan(fov/2) per frame from f
  track?: V3;         // metres per frame added to pos and look from f
};
export type CamState = { pos: V3; look: V3; fov: number; roll: number };
/** impact shakes: [frame, strength]; 1 = ~3 px at 720p, flips sign every frame, gone after 7 frames */
export type Kick = [number, number];

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
/** symmetric smootherstep (attack = release) */
export const glide = (u: number) => { const x = clamp01(u); return x * x * x * (x * (6 * x - 15) + 10); };
export const ease = { glide, inOut: (u: number) => { const x = clamp01(u); return x * x * (3 - 2 * x); }, out: (u: number) => 1 - (1 - clamp01(u)) ** 3, in: (u: number) => clamp01(u) ** 3 };
const val3 = (v: V3Fn, f: number): V3 => (typeof v === "function" ? v(f) : v);
const valN = (v: NumFn | undefined, f: number, d: number) => (v === undefined ? d : typeof v === "function" ? v(f) : v);
const lerp3 = (a: V3, b: V3, k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

/** one key's framing at frame f, including its own creep (push / zoom / track since the key's frame) */
export function keyState(k: CamKey, f: number): CamState {
  const t = Math.max(0, f - k.f);
  let pos = val3(k.pos, f), look = val3(k.look, f), fov = valN(k.fov, f, 40);
  if (k.track) { pos = [pos[0] + k.track[0] * t, pos[1] + k.track[1] * t, pos[2] + k.track[2] * t]; look = [look[0] + k.track[0] * t, look[1] + k.track[1] * t, look[2] + k.track[2] * t]; }
  if (k.push) pos = lerp3(look, pos, Math.exp(-(k.push / 100) * t));
  if (k.zoom) fov = (360 / Math.PI) * Math.atan(Math.tan((fov * Math.PI) / 360) * Math.exp(-(k.zoom / 100) * t));
  return { pos, look, fov, roll: valN(k.roll, f, 0) };
}

/** offset from the kicks at frame f (template kickAt, in frames) */
export function kickAt(kicks: Kick[] | undefined, f: number) {
  let a = 0;
  for (const [f0, g] of kicks ?? []) {
    const n = Math.floor(f - f0 + 1e-6);
    if (n >= 0 && n < 7) a += g * (n % 2 ? -1 : 1) * (1 - n / 7) ** 1.5;
  }
  return a;
}

/** camera at frame f from the keys (sorted by f) plus kicks */
export function cameraAt(keys: CamKey[], f: number, kicks?: Kick[]): CamState {
  if (!keys.length) throw new Error("camera: no keys");
  let cur = keyState(keys[0], f);
  for (let i = 1; i < keys.length; i++) {
    const k = keys[i];
    if (f < k.f) break;
    const s = keyState(k, f);
    if (k.cut) { cur = s; continue; }
    const g = glide((f - k.f) / (k.dur ?? 24));
    cur = { pos: lerp3(cur.pos, s.pos, g), look: lerp3(cur.look, s.look, g), fov: cur.fov + (s.fov - cur.fov) * g, roll: cur.roll + (s.roll - cur.roll) * g };
  }
  return withKicks(cur, kicks, f);
}

/** add the kicks' shake at frame f to a camera state */
function withKicks(cur: CamState, kicks: Kick[] | undefined, f: number): CamState {
  const a = kickAt(kicks, f);
  if (!a) return cur;
  const c = cur, d: V3 = [c.look[0] - c.pos[0], c.look[1] - c.pos[1], c.look[2] - c.pos[2]];
  const L = Math.hypot(...d), h = Math.hypot(d[0], d[2]) || 1;
  const m = (3 / 640) * Math.tan((c.fov * Math.PI) / 360) * L * a; // metres at the look distance for 3 px (720p) x a
  return { ...c, look: [c.look[0] - (d[2] / h) * m, c.look[1] + 0.6 * m, c.look[2] + (d[0] / h) * m], roll: c.roll + a * 0.23 };
}

/** the camera at frame f, smoothed in time with a Gaussian of `sigma` frames (owner 2026-11-30: no "move - stop"
 *  mechanics; every glide start/stop becomes a soft continuous drift). The window stays inside [lo, hi) and never
 *  crosses a `cut` key (a cut stays a cut); kicks are added after smoothing (they keep their snap). sigma 0 = raw. */
export function cameraSmooth(keys: CamKey[], f: number, kicks: Kick[] | undefined, sigma: number | undefined, lo: number, hi: number): CamState {
  if (!sigma || sigma <= 0) return cameraAt(keys, f, kicks);
  let a = lo, b = hi - 1;
  for (const k of keys) if (k.cut) { if (k.f <= f) a = Math.max(a, k.f); else b = Math.min(b, k.f - 1); }
  const R = Math.ceil(sigma * 2.5);
  let w = 0, fov = 0, roll = 0;
  const pos: V3 = [0, 0, 0], look: V3 = [0, 0, 0];
  for (let d = -R; d <= R; d++) {
    const g = Math.exp(-0.5 * (d / sigma) ** 2);
    const s = cameraAt(keys, Math.min(b, Math.max(a, f + d)));
    for (let i = 0; i < 3; i++) { pos[i] += s.pos[i] * g; look[i] += s.look[i] * g; }
    fov += s.fov * g; roll += s.roll * g; w += g;
  }
  return withKicks({ pos: [pos[0] / w, pos[1] / w, pos[2] / w], look: [look[0] / w, look[1] / w, look[2] / w], fov: fov / w, roll: roll / w }, kicks, f);
}

/** frame where the glide into the current key ends (pick billboard views per key, not per frame) */
export const keyEnd = (keys: CamKey[], f: number) => {
  let e = 0;
  for (const k of keys) if (f >= k.f) e = k.f + (k.cut ? 0 : k.dur ?? 24);
  return Math.max(f, e);
};

/** apply a state to a three camera */
export function applyCamera(cam: THREE.PerspectiveCamera, s: CamState) {
  cam.position.set(...s.pos);
  cam.up.set(0, 1, 0);
  cam.lookAt(s.look[0], s.look[1], s.look[2]);
  if (s.roll) cam.rotateZ((s.roll * Math.PI) / 180);
  if (cam.fov !== s.fov) { cam.fov = s.fov; cam.updateProjectionMatrix(); }
  cam.updateMatrixWorld();
}

const _m = new THREE.Matrix4(), _z = new THREE.Quaternion(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _u = new THREE.Vector3(0, 1, 0);
/** the camera's world orientation for a state (screen-aligned billboards) */
export function camQuat(s: CamState, out = new THREE.Quaternion()) {
  _m.lookAt(_a.set(...s.pos), _b.set(...s.look), _u);
  out.setFromRotationMatrix(_m);
  if (s.roll) out.multiply(_z.setFromAxisAngle(_a.set(0, 0, 1), (s.roll * Math.PI) / 180));
  return out;
}

// ---------------- movement helpers (all return f => V3, usable as pos / look of a key) ----------------
/** straight move from a to b between frames f0 and f1 (smootherstep by default) */
export const dolly = (a: V3, b: V3, f0: number, f1: number, e: (u: number) => number = glide) => (f: number): V3 => lerp3(a, b, e((f - f0) / Math.max(1, f1 - f0)));
/** orbit around `center` at `radius` and `height` (above center), angle a0 -> a1 degrees (0 = +z side, 90 = +x side) */
export const orbit = (center: V3, radius: number, height: number, a0: number, a1: number, f0: number, f1: number, e: (u: number) => number = (u) => clamp01(u)) => (f: number): V3 => {
  const a = ((a0 + (a1 - a0) * e((f - f0) / Math.max(1, f1 - f0))) * Math.PI) / 180;
  return [center[0] + Math.sin(a) * radius, center[1] + height, center[2] + Math.cos(a) * radius];
};
/** crane: quadratic Bezier from a over control c to b (a curved rise / descent), smootherstep timing */
export const crane = (a: V3, c: V3, b: V3, f0: number, f1: number, e: (u: number) => number = glide) => (f: number): V3 => {
  const s = e((f - f0) / Math.max(1, f1 - f0)), r = 1 - s;
  return [0, 1, 2].map((i) => r * r * a[i] + 2 * s * r * c[i] + s * s * b[i]) as V3;
};
/** continuous push-in as a position function: pos slides toward look by `rate` % per frame from f0 */
export const pushIn = (pos: V3, look: V3, f0: number, rate: number) => (f: number): V3 => lerp3(look, pos, Math.exp(-(rate / 100) * Math.max(0, f - f0)));

/** value at frame f from keys [[frame, value], ...] with an ease between keys (default smootherstep) */
export function tween(f: number, keys: [number, number][], e: (u: number) => number = glide) {
  if (!keys.length) return 0;
  if (f <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [f1, v1] = keys[i], [f0, v0] = keys[i - 1];
    if (f < f1) return v0 + (v1 - v0) * e((f - f0) / Math.max(1, f1 - f0));
  }
  return keys[keys.length - 1][1];
}
/** a number, a function of the frame, or tweened keys [[frame, value], ...] */
export type NumAnim = number | ((f: number) => number) | [number, number][];
export const numAt = (v: NumAnim | undefined, f: number, d: number) =>
  v === undefined ? d : typeof v === "number" ? v : typeof v === "function" ? v(f) : tween(f, v);
