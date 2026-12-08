// Moods = lighting + sky + fog + grade presets for the Onoda worlds (matte, soft, slightly painterly; ink pass OFF).
// Every world component reads one MoodState (a preset or a blend of two, e.g. morning -> jungle shade while the camera
// dives through the canopy). Colours are ON-SCREEN targets (written to the scene through untone, see engine/tone.ts).
// Directions point FROM the scene TOWARD the light. The grade goes into the shot (`grade: moodGrade(...)`), the rest is
// applied by <WorldLights> (lights.tsx) and read by <Sky>, <Ocean>, ...
import type { GradeParams } from "../engine/grade";
import type { GradeArg } from "../engine/post";
import { clamp, lerp, mixHex, V3 } from "./util";

export type MoodName = "morning" | "shade" | "day" | "dusk" | "moon" | "night" | "campfire" | "rain" | "nightHigh";

export type MoodState = {
  sunDir: V3; sunCol: string; sunI: number;          // the sun / moon: drawn disc, sky glow, sea glitter, and the key light
  lightDir?: V3;                                      // optional key-light direction if it must differ from the drawn disc
                                                      // (a low moon in a vertical frame but a higher light on the sand)
  hemiSky: string; hemiGround: string; hemiI: number;
  fog: string; fogNear: number; fogFar: number;
  zenith: string; horizon: string; haze: string;      // sky dome gradient (haze = below / at the horizon)
  glow: string; glowI: number;                        // sky glow around the sun / moon
  disc: "sun" | "moon" | "none"; discI: number;       // sun / moon disc brightness (HDR, blooms above ~3)
  stars: number;                                      // 0..1
  water: { deep: string; mid: string; lagoon: string; shallow: string; foam: string; glint: number };
  leafLift: number;                                   // 0..1 extra brightness of sunlit leaves (translucency)
};

const N = (x: number, y: number, z: number): V3 => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; };
/** sun direction from azimuth (deg, 0 = -z / north, 90 = +x / east) and elevation (deg) */
export const sunAt = (az: number, el: number): V3 => {
  const a = (az * Math.PI) / 180, e = (el * Math.PI) / 180;
  return N(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
};

export const MOODS: Record<MoodName, MoodState> = {
  // golden morning over the sea: low warm sun ahead-left of the approach (camera comes from +z), soft blue zenith
  morning: {
    sunDir: sunAt(74, 18), sunCol: "#ffc68c", sunI: 3.1, hemiSky: "#a9c8e8", hemiGround: "#6a6a4a", hemiI: 1.05,
    fog: "#cfdfe6", fogNear: 650, fogFar: 8500, zenith: "#7cb0e2", horizon: "#ffe4bc", haze: "#d6e2e6", glow: "#ffb66e", glowI: 0.9,
    disc: "sun", discI: 9, stars: 0,
    water: { deep: "#1c5f86", mid: "#2b86a8", lagoon: "#3fc2c4", shallow: "#8fe3d2", foam: "#fff6e6", glint: 1 }, leafLift: 0.5,
  },
  // under the canopy: the same sun higher (shafts), green-filtered fill, short green haze
  shade: {
    sunDir: sunAt(74, 56), sunCol: "#ffd9a0", sunI: 3.4, hemiSky: "#8fb486", hemiGround: "#44502e", hemiI: 0.9,
    fog: "#7a9868", fogNear: 5, fogFar: 78, zenith: "#8fb6d6", horizon: "#e8e0b8", haze: "#c9d6b0", glow: "#ffe0a0", glowI: 0.5,
    disc: "sun", discI: 7, stars: 0,
    water: { deep: "#1c5f86", mid: "#2b86a8", lagoon: "#3fc2c4", shallow: "#8fe3d2", foam: "#fff6e6", glint: 1 }, leafLift: 0.7,
  },
  // jungle at plain daytime (campfire clearing by day)
  day: {
    sunDir: sunAt(30, 62), sunCol: "#fff0d6", sunI: 2.8, hemiSky: "#a9c7a6", hemiGround: "#3a4430", hemiI: 0.8,
    fog: "#8aa486", fogNear: 8, fogFar: 110, zenith: "#78a8d8", horizon: "#e2ecef", haze: "#d4e2dc", glow: "#fff4d8", glowI: 0.4,
    disc: "sun", discI: 7, stars: 0,
    water: { deep: "#1e6a92", mid: "#2b8fb4", lagoon: "#45c8c8", shallow: "#98e6d6", foam: "#ffffff", glint: 1 }, leafLift: 0.5,
  },
  // dusk: violet-orange, low sun far through the trees (the village path)
  dusk: {
    sunDir: sunAt(95, 9), sunCol: "#ff9a62", sunI: 1.5, hemiSky: "#8c78a8", hemiGround: "#3a2c34", hemiI: 0.62,
    fog: "#c08a80", fogNear: 12, fogFar: 230, zenith: "#4a4484", horizon: "#ffa86e", haze: "#e0a088", glow: "#ff8c58", glowI: 1.3,
    disc: "sun", discI: 6, stars: 0.05,
    water: { deep: "#253e66", mid: "#3c5a80", lagoon: "#5a7f96", shallow: "#8aa0a8", foam: "#ffd8c0", glint: 0.8 }, leafLift: 0.35,
  },
  // moonlit beach / sea: cool, readable, a big moon over the water
  moon: {
    sunDir: sunAt(5, 8), lightDir: sunAt(5, 36), sunCol: "#a8c0ff", sunI: 1.2, hemiSky: "#40588e", hemiGround: "#1a2030", hemiI: 0.72,
    fog: "#22345a", fogNear: 30, fogFar: 520, zenith: "#0c1430", horizon: "#2e4272", haze: "#22345a", glow: "#8fa8e8", glowI: 0.55,
    disc: "moon", discI: 5, stars: 1,
    water: { deep: "#0b1a36", mid: "#14294c", lagoon: "#1c3a5c", shallow: "#2c5670", foam: "#c8d8ff", glint: 1 }, leafLift: 0.1,
  },
  // night in the jungle (lamp clearing): very dim blue fill, moon through gaps, short blue haze
  night: {
    sunDir: sunAt(-150, 52), sunCol: "#9db4ff", sunI: 0.8, hemiSky: "#26365e", hemiGround: "#0b0e16", hemiI: 0.42,
    fog: "#121c34", fogNear: 5, fogFar: 70, zenith: "#0a1230", horizon: "#24365e", haze: "#1a2850", glow: "#8fa8e8", glowI: 0.5,
    disc: "moon", discI: 5, stars: 1,
    water: { deep: "#0b1a36", mid: "#14294c", lagoon: "#1c3a5c", shallow: "#2c5670", foam: "#c8d8ff", glint: 1 }, leafLift: 0.08,
  },
  // night above the island (the rise in shot 5): moonlit sea, long haze
  nightHigh: {
    sunDir: sunAt(-10, 13), lightDir: sunAt(-10, 38), sunCol: "#9db4ff", sunI: 1.0, hemiSky: "#2c3e6a", hemiGround: "#0f131c", hemiI: 0.55,
    fog: "#1e2f58", fogNear: 300, fogFar: 4200, zenith: "#070d26", horizon: "#2a3e6c", haze: "#1e2f58", glow: "#8fa8e8", glowI: 0.6,
    disc: "moon", discI: 5, stars: 1,
    water: { deep: "#0a1834", mid: "#12284a", lagoon: "#163452", shallow: "#204660", foam: "#9fb4e8", glint: 1 }, leafLift: 0.08,
  },
  // campfire night: almost no ambient, the fire does the work
  campfire: {
    sunDir: sunAt(-150, 55), sunCol: "#8fa6ff", sunI: 0.45, hemiSky: "#1f2c4e", hemiGround: "#0a0c12", hemiI: 0.36,
    fog: "#0f1830", fogNear: 4, fogFar: 46, zenith: "#081028", horizon: "#1c2a50", haze: "#152246", glow: "#7f98d8", glowI: 0.4,
    disc: "moon", discI: 4, stars: 0.9,
    water: { deep: "#0b1a36", mid: "#14294c", lagoon: "#1c3a5c", shallow: "#2c5670", foam: "#c8d8ff", glint: 1 }, leafLift: 0.05,
  },
  // tropical rain: overcast grey-green, flat light, short wet haze
  rain: {
    sunDir: sunAt(10, 70), sunCol: "#c4d0d4", sunI: 0.55, hemiSky: "#8e9ea2", hemiGround: "#2a322c", hemiI: 0.95,
    fog: "#66766f", fogNear: 2, fogFar: 42, zenith: "#58646a", horizon: "#8c9894", haze: "#7a8884", glow: "#b0bcc0", glowI: 0.1,
    disc: "none", discI: 0, stars: 0,
    water: { deep: "#28404c", mid: "#36525c", lagoon: "#4a6a6a", shallow: "#6a8a84", foam: "#e0e8e8", glint: 0.2 }, leafLift: 0.05,
  },
};

// ---------------------------------------------------------------- grades (display-referred, engine/grade.ts)
const ID = [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1];
const curve = (d: number[]) => ID.map((v, i) => +(v + (d[i] ?? 0)).toFixed(4));
/** matte toe (lifted blacks), soft shoulder, gentle tints: painterly, never crunchy */
export const GH_GRADES: Record<MoodName, GradeParams> = {
  morning:   { ky: curve([0.022, 0.012, 0.0, 0.008, 0.016, 0.006, -0.012]), sat: [0.98, 1.08, 1.02], tintS: [0.024, -0.002], tintM: [-0.008, 0.005], tintH: [-0.02, 0.01], vig: [0.22, 0.42] },
  shade:     { ky: curve([0.03, 0.024, 0.012, 0.012, 0.02, 0.006, -0.012]), sat: [0.94, 1.06, 1.02], tintS: [0.012, -0.014], tintM: [-0.006, -0.004], tintH: [-0.018, 0.008], vig: [0.32, 0.34] },
  day:       { ky: curve([0.018, 0.01, 0.002, 0.008, 0.014, 0.004, -0.01]), sat: [0.98, 1.05, 1.0], tintS: [0.01, -0.006], tintM: [0, 0], tintH: [-0.008, 0.004], vig: [0.2, 0.42] },
  dusk:      { ky: curve([0.02, 0.006, -0.008, 0.002, 0.018, 0.008, -0.012]), sat: [0.96, 1.1, 1.08], tintS: [0.036, 0.012], tintM: [-0.012, 0.012], tintH: [-0.022, 0.016], vig: [0.28, 0.36] },
  moon:      { ky: curve([0.02, 0.006, -0.012, -0.02, -0.006, 0.0, -0.012]), sat: [0.86, 0.92, 0.96], tintS: [0.034, -0.008], tintM: [0.018, -0.006], tintH: [-0.008, 0.006], vig: [0.32, 0.3] },
  night:     { ky: curve([0.018, 0.004, -0.014, -0.02, -0.004, 0.0, -0.012]), sat: [0.86, 0.94, 1.0], tintS: [0.032, -0.008], tintM: [0.014, -0.004], tintH: [-0.016, 0.01], vig: [0.34, 0.3] },
  nightHigh: { ky: curve([0.016, 0.004, -0.012, -0.018, -0.004, 0.0, -0.01]), sat: [0.86, 0.92, 0.98], tintS: [0.034, -0.008], tintM: [0.018, -0.006], tintH: [-0.008, 0.006], vig: [0.3, 0.32] },
  campfire:  { ky: curve([0.016, -0.002, -0.016, -0.01, 0.01, 0.006, -0.012]), sat: [0.88, 1.06, 1.06], tintS: [0.03, -0.006], tintM: [-0.01, 0.01], tintH: [-0.022, 0.012], vig: [0.36, 0.3] },
  rain:      { ky: curve([0.036, 0.022, 0.004, -0.006, 0.0, -0.008, -0.03]), sat: [0.78, 0.84, 0.86], tintS: [0.018, -0.012], tintM: [0.008, -0.008], tintH: [0.0, 0.0], vig: [0.28, 0.34] },
};

/** a mood preset, or a blend between two (t 0..1) */
export type MoodArg = MoodName | MoodState | { from: MoodName | MoodState; to: MoodName | MoodState; t: number };
const res = (m: MoodName | MoodState): MoodState => (typeof m === "string" ? MOODS[m] : m);

const lerpDir = (a: V3, b: V3, t: number): V3 => N(lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t));
export function blendMood(a: MoodState, b: MoodState, t: number): MoodState {
  const k = clamp(t);
  if (k <= 0) return a;
  if (k >= 1) return b;
  const H = (x: string, y: string) => mixHex(x, y, k), L = (x: number, y: number) => lerp(x, y, k);
  return {
    sunDir: lerpDir(a.sunDir, b.sunDir, k), sunCol: H(a.sunCol, b.sunCol), sunI: L(a.sunI, b.sunI),
    ...(a.lightDir || b.lightDir ? { lightDir: lerpDir(a.lightDir ?? a.sunDir, b.lightDir ?? b.sunDir, k) } : {}),
    hemiSky: H(a.hemiSky, b.hemiSky), hemiGround: H(a.hemiGround, b.hemiGround), hemiI: L(a.hemiI, b.hemiI),
    // fog distances blend in log space (85 m -> 3600 m must not sit at ~1800 m halfway)
    fog: H(a.fog, b.fog), fogNear: Math.exp(L(Math.log(a.fogNear), Math.log(b.fogNear))), fogFar: Math.exp(L(Math.log(a.fogFar), Math.log(b.fogFar))),
    zenith: H(a.zenith, b.zenith), horizon: H(a.horizon, b.horizon), haze: H(a.haze, b.haze), glow: H(a.glow, b.glow), glowI: L(a.glowI, b.glowI),
    disc: k < 0.5 ? a.disc : b.disc, discI: a.disc === b.disc ? L(a.discI, b.discI) : (k < 0.5 ? a.discI * (1 - 2 * k) : b.discI * (2 * k - 1)),
    stars: L(a.stars, b.stars),
    water: {
      deep: H(a.water.deep, b.water.deep), mid: H(a.water.mid, b.water.mid), lagoon: H(a.water.lagoon, b.water.lagoon),
      shallow: H(a.water.shallow, b.water.shallow), foam: H(a.water.foam, b.water.foam), glint: L(a.water.glint, b.water.glint),
    },
    leafLift: L(a.leafLift, b.leafLift),
  };
}
export const moodOf = (m: MoodArg): MoodState =>
  typeof m === "object" && "t" in m ? blendMood(res(m.from), res(m.to), m.t) : res(m as MoodName | MoodState);

/** the shot grade for a mood (or a blend of two moods): use as `grade:` of a Shot */
export const moodGrade = (m: MoodArg): GradeArg => {
  if (typeof m === "string") return GH_GRADES[m];
  if (typeof m === "object" && "t" in m && typeof m.from === "string" && typeof m.to === "string") return { from: GH_GRADES[m.from], to: GH_GRADES[m.to], t: clamp(m.t) };
  return GH_GRADES.day;
};
/** suggested bloom per mood (the engine threshold is 2.0 HDR: only fire, lamps, moon, sun glints glow) */
export const MOOD_BLOOM: Record<MoodName, number> = { morning: 0.55, shade: 0.5, day: 0.4, dusk: 0.6, moon: 0.75, night: 0.8, nightHigh: 0.75, campfire: 0.85, rain: 0.5 };

/** blend two grades (for three-way mixes like time of day + rain) */
export const lerpGrade = (a: GradeParams, b: GradeParams, t: number): GradeParams => {
  const k = clamp(t), L = (x: number, y: number) => lerp(x, y, k);
  return {
    ky: a.ky.map((v, i) => L(v, b.ky[i])), sat: [L(a.sat[0], b.sat[0]), L(a.sat[1], b.sat[1]), L(a.sat[2], b.sat[2])],
    tintS: [L(a.tintS[0], b.tintS[0]), L(a.tintS[1], b.tintS[1])], tintM: [L(a.tintM[0], b.tintM[0]), L(a.tintM[1], b.tintM[1])],
    tintH: [L(a.tintH[0], b.tintH[0]), L(a.tintH[1], b.tintH[1])], vig: [L(a.vig[0], b.vig[0]), L(a.vig[1], b.vig[1])],
  };
};
