// Camera paths for the Louvre worlds: long continuous moves (engine CamKey lists whose pos / look are functions of
// the frame, so they are render-safe). pathCam() runs position and look along centripetal Catmull-Rom splines
// through keys, with a monotone time map (no stops at intermediate keys, ease only at the ends you ask for).
//   salonCrane     - hook: from high under the skylight, down through the light shafts, onto the Mona Lisa
//   salonToDoor    - the thief's way: painting -> service door -> both flights of the back stairs -> the locked knob
//   exitFollow     - behind a man (exitPath) out of the passage, through the side door, rising into the sunny street
//   streetToAttic  - crane up the Haussmann façade, glide over the zinc roofs, descend through the dormer window
//   morrisArc      - slow arc around the Morris column (season time-lapse)
//   eraPush        - the 1911 queue view of the wall, slow push (era time-lapse to today)
//   hooksPush      - from the empty wall into the four iron hooks
//   nightDolly     - down the dark gallery to the hero case (shatter)
// Each takes the start frame and the duration in frames and returns CamKey[] (one key with function pos / look).
import type { CamKey, V3 } from "../../engine/camera";
import { clamp } from "./kit";
import { ATTIC } from "./roofs";
import { NIGHT } from "./night";
import { SALON } from "./salon";
import { STAIRS } from "./stairs";
import { exitPath, STREET } from "./street";

export type PathKey = { t: number; pos: V3; look: V3; fov?: number };   // t: 0..1 along the move (keys in order)

/** monotone cubic (Fritsch-Carlson) through [x, y] keys; s0 / s1 force the end slopes */
export function mono(keys: [number, number][], s0?: number, s1?: number) {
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
/** centripetal Catmull-Rom through points, s in 0..n-1 */
export function catmull(P: V3[]) {
  const n = P.length;
  const get = (i: number): V3 => (i < 0 ? [2 * P[0][0] - P[1][0], 2 * P[0][1] - P[1][1], 2 * P[0][2] - P[1][2]] : i >= n ? [2 * P[n - 1][0] - P[n - 2][0], 2 * P[n - 1][1] - P[n - 2][1], 2 * P[n - 1][2] - P[n - 2][2]] : P[i]);
  return (s: number): V3 => {
    const i = Math.min(n - 2, Math.max(0, Math.floor(s))), u = clamp(s - i, 0, 1);
    const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2);
    const td = (a: V3, b: V3) => Math.pow(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1e-4, 0.5);
    const t0 = 0, t1 = t0 + td(p0, p1), t2 = t1 + td(p1, p2), t3 = t2 + td(p2, p3), t = t1 + (t2 - t1) * u;
    const L = (a: V3, b: V3, ta: number, tb: number): V3 => { const k = (t - ta) / (tb - ta || 1e-6); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; };
    const A1 = L(p0, p1, t0, t1), A2 = L(p1, p2, t1, t2), A3 = L(p2, p3, t2, t3);
    const B1 = L(A1, A2, t0, t2), B2 = L(A2, A3, t1, t3);
    return L(B1, B2, t1, t2);
  };
}
/**
 * one continuous move from frame f0 over `dur` frames through the keys. `easeIn` / `easeOut`: start / end at rest
 * (default: start already moving, end at rest). Returns a single CamKey with function pos / look / fov.
 */
export function pathCam(keys: PathKey[], f0: number, dur: number, o: { easeIn?: boolean; easeOut?: boolean; fov?: number } = {}): CamKey[] {
  const n = keys.length;
  const idx = mono(keys.map((k, i) => [k.t, i] as [number, number]), o.easeIn ? 0 : undefined, o.easeOut === false ? undefined : 0);
  const pos = catmull(keys.map((k) => k.pos)), look = catmull(keys.map((k) => k.look));
  const fovK = mono(keys.map((k, i) => [i, k.fov ?? o.fov ?? 45] as [number, number]));
  const s = (f: number) => clamp(idx(clamp((f - f0) / dur)), 0, n - 1);
  return [{ f: f0, pos: (f) => pos(s(f)), look: (f) => look(s(f)), fov: (f) => fovK(s(f)) }];
}

const Y = SALON.y;
// ---------------------------------------------------------------- salon
export const salonCrane = (f0: number, dur: number) => pathCam([
  { t: 0, pos: [12.2, Y + 9.0, -5.2], look: [9.6, Y + 2.0, -12.5], fov: 56 },
  { t: 0.35, pos: [11.2, Y + 6.0, -8.0], look: [9.2, Y + 2.2, -14.6], fov: 52 },
  { t: 0.72, pos: [9.9, Y + 2.6, -11.6], look: [9.0, Y + 2.0, -16], fov: 46 },
  { t: 1, pos: [9.2, Y + 1.98, -14.15], look: [9.0, Y + 1.95, -16], fov: 40 },
], f0, dur, { easeOut: true });

export const salonToDoor = (f0: number, dur: number) => {
  const k = STAIRS.door, kx = k.x + k.w / 2 - 0.1;
  return pathCam([
    { t: 0, pos: [9.25, Y + 1.85, -13.9], look: [9.0, Y + 1.95, -16], fov: 42 },
    { t: 0.13, pos: [7.4, Y + 1.8, -11.4], look: [4.0, Y + 1.5, -9.0], fov: 48 },
    { t: 0.26, pos: [3.4, Y + 1.7, -7.4], look: [1.0, Y + 1.2, -7.0], fov: 52 },
    { t: 0.36, pos: [1.15, Y + 1.65, -7.05], look: [0.9, Y + 0.6, -10.0], fov: 54 },
    { t: 0.52, pos: [0.95, 6.9, -10.6], look: [0.9, STAIRS.midY + 0.6, -14.8], fov: 54 },
    { t: 0.64, pos: [0.85, STAIRS.midY + 1.6, -14.3], look: [-0.8, STAIRS.midY + 0.3, -12.5], fov: 54 },
    { t: 0.76, pos: [-0.7, STAIRS.midY + 1.5, -13.2], look: [-0.5, 1.0, -8.0], fov: 52 },
    { t: 0.9, pos: [-0.6, 1.75, -8.4], look: [kx, 1.05, k.z], fov: 46 },
    { t: 1, pos: [kx - 0.12, 1.12, k.z - 0.48], look: [kx, 1.0, k.z - 0.08], fov: 38 },
  ], f0, dur, { easeOut: true });
};

// ---------------------------------------------------------------- the exit: follow a man out into the street
/** u(f) of the walking man for exitFollow (pass the same to the cast): 0..1 over the move, slower at the start */
export const exitU = (f: number, f0: number, dur: number) => clamp(mono([[0, 0], [0.55, 0.62], [1, 1]], 0.7, 0.8)(clamp((f - f0) / dur)));
export const exitFollow = (f0: number, dur: number): CamKey[] => {
  const head = (f: number) => { const p = exitPath(exitU(f, f0, dur)); return [p[0], p[1] + 1.35, p[2]] as V3; };
  const rise = mono([[0, 0], [0.45, 0.05], [0.8, 0.75], [1, 1]], 0, 0);
  return [{
    f: f0,
    pos: (f) => {
      const u = clamp((f - f0) / dur), h = head(f), r = rise(u);
      // behind him (-z) while inside; out in the street the camera lifts and swings to his left-front (looking east)
      return [h[0] - 0.25 - 1.6 * r, h[1] + 0.25 + 2.2 * r, h[2] - 1.9 + 0.6 * r];
    },
    look: (f) => {
      const u = clamp((f - f0) / dur), h = head(f), r = rise(u);
      return [h[0] + 0.3 + 7 * r, h[1] - 0.1 + 0.4 * r, h[2] + 6 - 2 * r];
    },
    fov: (f) => 50 + 6 * rise(clamp((f - f0) / dur)),
  }];
};

// ---------------------------------------------------------------- street -> roofs -> attic
export const streetToAttic = (f0: number, dur: number) => {
  const w = ATTIC.window, tr = ATTIC.trunk;
  return pathCam([
    { t: 0, pos: [1.5, 1.7, 9.0], look: [0.5, 6, 18], fov: 52 },
    { t: 0.14, pos: [1.0, 12, 11.5], look: [0.5, 22, 22], fov: 52 },
    { t: 0.3, pos: [0.5, 31, 17.5], look: [0, 25, 50], fov: 50 },
    { t: 0.52, pos: [-0.5, 34, 52], look: [-1, 22, 92], fov: 48 },
    { t: 0.7, pos: [-1.0, 30.5, 85.0], look: [w[0], w[1], 97], fov: 46 },
    { t: 0.82, pos: [-1.0, 23.2, 91.5], look: [w[0], w[1] - 0.1, 97], fov: 46 },
    { t: 0.9, pos: [w[0], w[1] + 0.05, w[2] - 1.1], look: [w[0], w[1] - 0.15, w[2] + 3], fov: 48 },
    { t: 0.96, pos: [w[0] + 0.05, w[1] + 0.1, w[2] + 0.75], look: [tr[0] + 0.3, tr[1] + 0.3, tr[2]], fov: 54 },
    { t: 1, pos: [-0.8, tr[1] + 1.85, 98.1], look: [tr[0], tr[1] + 0.2, tr[2]], fov: 52 },
  ], f0, dur, { easeOut: true });
};
/** inside the attic, looking down into the trunk (hold with a slow push) */
export const trunkHold = (f0: number, dur: number) => {
  const tr = ATTIC.trunk;
  return pathCam([
    { t: 0, pos: [-0.8, tr[1] + 1.85, 98.1], look: [tr[0], tr[1] + 0.2, tr[2]], fov: 52 },
    { t: 1, pos: [-1.05, tr[1] + 2.0, 98.5], look: [tr[0] - 0.05, tr[1] + 0.05, tr[2]], fov: 46 },
  ], f0, dur, { easeIn: false, easeOut: true });
};

// ---------------------------------------------------------------- posters, era, hooks, night
export const morrisArc = (f0: number, dur: number) => {
  // wide enough to see the pavement (leaves / snow) and the nearest plane tree change with the seasons
  const c = STREET.morris, a0 = Math.PI + 0.5, a1 = Math.PI - 0.15;
  return pathCam([0, 0.5, 1].map((t) => {
    const a = a0 + (a1 - a0) * t, R = 5.6 - 0.8 * t;
    return { t, pos: [c[0] + Math.sin(a) * R, 1.9, c[2] + Math.cos(a) * R] as V3, look: [c[0] + 0.6, 2.3, c[2]] as V3, fov: 50 - 3 * t };
  }), f0, dur, { easeIn: false, easeOut: false });
};
export const eraPush = (f0: number, dur: number) => pathCam([
  { t: 0, pos: [11.2, Y + 1.75, -6.6], look: [9.0, Y + 2.4, -16], fov: 50 },
  { t: 1, pos: [10.2, Y + 1.72, -9.2], look: [9.0, Y + 2.2, -16], fov: 46 },
], f0, dur, { easeIn: false, easeOut: false });
export const hooksPush = (f0: number, dur: number) => pathCam([
  { t: 0, pos: [9.7, Y + 1.8, -12.4], look: [9.0, Y + 1.95, -16], fov: 44 },
  { t: 1, pos: [9.05, Y + 2.02, -14.45], look: [9.0, Y + 2.02, -16], fov: 40 },
], f0, dur, { easeIn: false, easeOut: true });
export const nightDolly = (f0: number, dur: number) => {
  const o = NIGHT.origin, c = NIGHT.cases[NIGHT.hero];
  return pathCam([
    { t: 0, pos: [o[0] + 2.6, o[1] + 1.4, o[2] + 2.5], look: [o[0] + 0.2, o[1] + 2.2, o[2] - 20], fov: 54 },
    { t: 0.6, pos: [o[0] + 1.9, o[1] + 1.3, c[2] + 4.2], look: [c[0], c[1] + 0.3, c[2]], fov: 48 },
    { t: 1, pos: [c[0] + 1.1, c[1] + 0.55, c[2] + 1.75], look: [c[0], c[1] + 0.25, c[2]], fov: 44 },
  ], f0, dur, { easeIn: false, easeOut: true });
};
