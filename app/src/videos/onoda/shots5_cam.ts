// Shot 5 camera: one continuous move.
//  1. out of the dark leaves at the mouth of the trail, tracking behind the walking soldier toward the lamp;
//  2. "an old man now selling books": swing round his right shoulder onto the old commander and ease in;
//  3. widen to the two men (salute, the paper opens, "stop fighting"), keep circling slowly round them to his tears;
//  4. "laid down his rifle": settle above the rifle on the ground, looking down (the days counter freezes on "rifle");
//  5. "One promise kept him in that jungle": riseCam (world/paths.ts) straight up through the canopy chimney to the night
//     island and the moon (reverse of shot 1), then a slow lens creep under the name reveal and the photo card.
import type { CamKey, V3 } from "../../engine/camera";
import { cameraAt } from "../../engine/camera";
import { riseCam } from "../../world/paths";
import { B5, ramp5, spline } from "./shots5_beats";
import { heroXZ, K5, rifleRestXZ } from "./shots5_cast";
import { G5, GLADE5, SPOT5 } from "./shots5_glade";

const D2R = Math.PI / 180;
export const RISE0 = B5.one - 4;            // the rise takes over here (camera at rest above the rifle)
const RISE_TOP = B5.home - 8;               // top of the rise
const RISE_TILT = B5.name + 14;             // tilted up to the horizon
const O = SPOT5.officer, H = SPOT5.hero;
const M: [number, number] = [(O[0] + H[0]) / 2, (O[1] + H[1]) / 2];
/** where the rifle lies (local), for the tilt-down */
const RIFLE_AT: V3 = [rifleRestXZ()[0], 0.06, rifleRestXZ()[1]];

// ---- 1. tracking behind the soldier
const walkCam = (f: number) => {
  const [hx, hz] = heroXZ(f);
  const back = spline(f, [[B5.start, 4.7], [B5.start + 36, 3.85], [B5.oldMan, 3.7]], -0.035);
  const pos = G5(hx + 0.5, 1.55 + 0.02 * Math.sin(f * 0.11), hz + back);
  const look = G5(hx - 0.05, 0.95, hz - 1.5);
  return { pos, look };
};

// ---- 2-4. orbit: the camera circles a slowly moving centre (the officer -> between the two men -> the rifle) while it
// looks at its own pivot (face, the two men, the soldier, the rifle); monotone splines = no stop-and-go between keys
const S0 = B5.oldMan - 18;                 // the swing round the soldier starts here
const XZ = (p: [number, number] | V3): [number, number] => (p.length === 3 ? [p[0], p[2]] : [p[0], p[1]]);
const CEN: [number, [number, number]][] = [
  [S0, XZ(O)], [K5.ordS, XZ(O)], [K5.salE + 10, M], [B5.laid, M], [B5.rifle + 2, XZ(RIFLE_AT)], [RISE0, XZ(RIFLE_AT)],
];
const PIV: [number, V3][] = [
  [S0, [O[0], 1.1, O[1]]],
  [K5.ordS, [O[0], 1.05, O[1]]],
  [K5.salE + 6, [M[0], 0.95, M[1]]],
  [B5.fighting, [M[0], 0.95, M[1]]],
  [B5.soldier + 8, [H[0] * 0.6 + M[0] * 0.4, 1.02, H[1] * 0.6 + M[1] * 0.4]],
  [B5.laid + 4, [RIFLE_AT[0], 0.45, (RIFLE_AT[2] + M[1]) / 2]],
  [B5.rifle + 2, RIFLE_AT],
  [RISE0, RIFLE_AT],
];
const YAW: [number, number][] = [[S0, 6], [B5.books + 2, 40], [K5.salE, 70], [B5.order, 88], [B5.stop, 98], [B5.fighting, 106], [B5.soldier + 5, 111], [B5.laid, 115], [B5.rifle, 119], [RISE0, 121]];
const DIST: [number, number][] = [[S0, 5.95], [B5.books + 2, 3.5], [K5.salE, 3.8], [B5.order, 3.6], [B5.fighting, 3.35], [B5.laid, 3.3], [B5.rifle, 2.7], [RISE0, 2.6]];
const HGT: [number, number][] = [[S0, 1.55], [B5.books + 2, 1.42], [K5.salE, 1.34], [B5.fighting, 1.3], [B5.laid, 1.6], [B5.rifle, 2.2], [RISE0, 2.25]];
const FOV: [number, number][] = [[S0, 40], [B5.books + 2, 38], [K5.salE, 40], [B5.fighting, 39], [B5.rifle, 40], [RISE0, 40]];
const track = <T extends number[]>(keys: [number, T][], f: number) => keys[0][1].map((_, i) => spline(f, keys.map(([k, p]) => [k, p[i]] as [number, number])));
const orbitCam = (f: number) => {
  const p = track(PIV, f) as V3, c = track(CEN, f), a = spline(f, YAW) * D2R, r = spline(f, DIST), h = spline(f, HGT);
  return { pos: G5(c[0] + Math.sin(a) * r, h, c[1] + Math.cos(a) * r), look: G5(p[0], p[1], p[2]) };
};
const mix3 = (a: V3, b: V3, k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const wOrbit = (f: number) => ramp5(f, S0, B5.books + 4);
const ground = (f: number) => {
  const w = wOrbit(f);
  if (w <= 0) return walkCam(f);
  const o = orbitCam(f);
  if (w >= 1) return o;
  const k = walkCam(f);
  return { pos: mix3(k.pos, o.pos, w), look: mix3(k.look, o.look, w) };
};
const fovAt = (f: number) => (f < S0 ? 40 : spline(f, FOV));

// ---- 5. the rise
const RISE = riseCam({ from: ground(RISE0).pos, lookStart: ground(RISE0).look, column: GLADE5.center, f0: RISE0, hold: 4, f1: RISE_TOP, f2: RISE_TILT });
const riseEnd = cameraAt(RISE, RISE_TILT);

export const CAM5: CamKey[] = [
  { f: B5.start, pos: (f) => ground(f).pos, look: (f) => ground(f).look, fov: fovAt },
  { ...RISE[0], cut: true },
  { f: RISE_TILT, cut: true, pos: riseEnd.pos, look: riseEnd.look, fov: riseEnd.fov, zoom: 0.035 },
];
/** what the lens focuses on (world) */
export const focus5 = (f: number): V3 => {
  if (f >= RISE0) return ground(RISE0).look;
  const w = wOrbit(f);
  const [hx, hz] = heroXZ(f);
  const hero = G5(hx, 1.15, hz);
  return w <= 0 ? hero : mix3(hero, ground(f).look, w);
};
