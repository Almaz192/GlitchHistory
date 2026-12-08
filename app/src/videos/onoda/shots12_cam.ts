// Shots 1-2 helpers (owner: shots12.tsx): vector math, a monotone spline for camera timing, and the two big camera
// moves of the segment as pure functions of the frame (render-safe: nothing is read back from the scene).
//   hookDive  - shot 1: glide from high over the morning sea to the island, down the canopy chimney, curve in and land
//               in front of the old soldier's face (log-height timing: moving from frame 0, decelerating into the landing)
//   eyeAxis   - a camera on a face / eye axis at a distance (ECU, push into the pupil, pull back out of it)
import type { V3 } from "../../engine/camera";
import { glide } from "../../engine/camera";

export const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scl = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
export const nrm = (a: V3): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const mix = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const smooth = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/** smoothstep in log space (heights / distances that span decades) */
export const lsm = (a: number, b: number, x: number) => smooth(Math.log(a), Math.log(b), Math.log(Math.max(1e-4, x)));
export const ramp = (f: number, f0: number, f1: number) => glide((f - f0) / Math.max(1, f1 - f0));
export const toV3 = (v: { x: number; y: number; z: number }): V3 => [v.x, v.y, v.z];

/** monotone cubic through keys [[x, y], ...] (Fritsch-Carlson, no overshoot); s0 / s1 force the end slopes
 *  (default: the end segments' secant). Clamped outside the keys. */
export function spline(keys: [number, number][], s0?: number, s1?: number) {
  const n = keys.length, xs = keys.map((k) => k[0]), ys = keys.map((k) => k[1]);
  const h = xs.slice(1).map((x, i) => x - xs[i]), d = ys.slice(1).map((y, i) => (y - ys[i]) / h[i]);
  const m = ys.map((_, i) => {
    if (i === 0) return s0 ?? d[0];
    if (i === n - 1) return s1 ?? d[n - 2];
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
/** a spline through positive values, interpolated in log space (distances, heights, fov-ish zooms) */
export const logSpline = (keys: [number, number][], s0?: number, s1?: number) => {
  const s = spline(keys.map(([x, y]) => [x, Math.log(y)] as [number, number]), s0, s1);
  return (x: number) => Math.exp(s(x));
};

export type CamOut = { pos: V3; look: V3; fov: number };

// ---------------------------------------------------------------- shot 1: the dive
const DOWN: V3 = nrm([0, -1, -0.08]);
export type HookDive = {
  start: V3;                 // first camera position (high over the sea)
  islandLook: V3;            // what the high camera looks at
  chimney: V3;               // ground point under the canopy chimney (the dive column)
  subject: V3;               // the face (between the eyes): the arc centre and what it turns onto
  heights: [number, number][];  // [frame, height above the chimney ground] down the column; the last key starts the arc
  land: number;              // frame the arc lands in front of the face
  landDist: number;          // distance to the face at the landing, m
  landElev: number;          // camera elevation above the face at the landing, deg
  fovLand: number;
};
/** camera of the dive at frame f: glide + vertical dive down the chimney (log-height timing, moving from frame 0),
 *  then an arc around the face (elevation and distance eased, so the tilt-up onto him never whips); holds after land */
export function hookDive(o: HookDive, f: number): CamOut & { cl: number } {
  const g = o.chimney, c0 = o.heights[0][1], H = logSpline(o.heights);
  const FA = o.heights[o.heights.length - 1][0];
  const high = (fr: number) => {
    const cl = H(fr);
    const v = clamp01(Math.log(c0 / cl) / Math.log(c0 / 70)), hz = 1 - (1 - v) * (1 - v);
    return [lerp(o.start[0], g[0], hz), g[1] + cl, lerp(o.start[2], g[2], hz)] as V3;
  };
  const look = (pos: V3) => {
    const camH = pos[1] - g[1];
    const dHigh = nrm(sub(o.islandLook, pos)), dSub = nrm(sub(o.subject, pos));
    const d = nrm(mix(mix(dHigh, DOWN, lsm(380, 60, camH)), dSub, lsm(22, 2.0, camH)));
    return add(pos, d, 3);
  };
  const fovAt = (camH: number) => (camH > 40 ? lerp(52, 42, lsm(40, 300, camH)) : lerp(46, 52, lsm(12, 30, camH)));
  if (f <= FA) { const pos = high(f); return { pos, look: look(pos), fov: fovAt(pos[1] - g[1]), cl: pos[1] - g[1] }; }
  // arc around the face, continuous in position and velocity with the column at FA
  const pA = high(FA), vy = pA[1] - high(FA - 1)[1];
  const hv: V3 = [pA[0] - o.subject[0], 0, pA[2] - o.subject[2]], hd = Math.hypot(hv[0], hv[2]), hdir = nrm(hv);
  const yA = pA[1] - o.subject[1], rA = Math.hypot(hd, yA), phA = Math.atan2(yA, hd);
  const r = logSpline([[FA, rA], [o.land, o.landDist]], (yA * vy) / (rA * rA), 0)(f);
  const ph = spline([[FA, phA], [o.land, (o.landElev * Math.PI) / 180]], (hd * vy) / (rA * rA), 0)(f);
  const pos = add(add(o.subject, hdir, r * Math.cos(ph)), [0, 1, 0], r * Math.sin(ph));
  const u = clamp01((f - FA) / (o.land - FA));
  return { pos, look: look(pos), fov: lerp(fovAt(pA[1] - g[1]), o.fovLand, glide(u)), cl: pos[1] - g[1] };
}

// ---------------------------------------------------------------- eye / face axis cameras
/** camera on an axis: at `target + axis * dist`, looking at the target */
export const onAxis = (target: V3, axis: V3, dist: number, fov: number): CamOut => ({ pos: add(target, nrm(axis), dist), look: target, fov });
