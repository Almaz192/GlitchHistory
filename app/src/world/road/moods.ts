// GH04 road (agent C): lighting moods + grades. 1969 = summer downpour (dim, cool, wet); 1972-73 = hazy summer
// afternoon over blue ridges (the 1973 chase has ONE dark cloud over the truck: its shadow is `keyScale` < 1).
import type { GradeParams } from "../../engine/grade";
import { MoodState, sunAt } from "../moods";

const WATER = { deep: "#2a3c4c", mid: "#3a5060", lagoon: "#4a6470", shallow: "#6a8088", foam: "#e0e6ea", glint: 0 };
export const RAIN69: MoodState = {
  sunDir: sunAt(150, 52), sunCol: "#d2dae4", sunI: 1.25,
  hemiSky: "#b4c0ce", hemiGround: "#6c7062", hemiI: 2.7,
  fog: "#8a99aa", fogNear: 45, fogFar: 1500,
  zenith: "#4a5562", horizon: "#8c97a3", haze: "#93a4b7", glow: "#a8b2bd", glowI: 0.12,
  disc: "none", discI: 0, stars: 0, water: WATER, leafLift: 0.08,
};
export const SUN73: MoodState = {
  sunDir: sunAt(205, 38), lightDir: sunAt(205, 42), sunCol: "#fff0d6", sunI: 2.7,
  hemiSky: "#bcd3ec", hemiGround: "#5c5a3e", hemiI: 0.95,
  fog: "#a7bdd6", fogNear: 160, fogFar: 4200,
  zenith: "#5b8fcf", horizon: "#d2e2f0", haze: "#b2c6dc", glow: "#fff2d6", glowI: 0.35,
  disc: "sun", discI: 6, stars: 0, water: WATER, leafLift: 0.45,
};
/** 5b: a warmer, later afternoon (1972-73, the day he starts carrying the can) */
export const SUN72: MoodState = { ...SUN73, sunDir: sunAt(250, 24), lightDir: sunAt(250, 30), sunCol: "#ffe2b8", sunI: 2.6, hemiSky: "#c4d2e4", glow: "#ffd9a0", glowI: 0.5 };

const ID = [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1];
const curve = (d: number[]) => ID.map((v, i) => +(v + (d[i] ?? 0)).toFixed(4));
export const RAIN_GRADE: GradeParams = { ky: curve([0.012, 0.004, -0.008, 0.0, 0.02, 0.012, 0]), sat: [0.86, 0.9, 0.94], tintS: [0.03, -0.008], tintM: [0.012, -0.006], tintH: [0.004, -0.002], vig: [0.26, 0.36] };
export const SUN_GRADE: GradeParams = { ky: curve([0, -0.008, -0.01, 0.012, 0.022, 0.01, 0]), sat: [1.0, 1.08, 1.05], tintS: [0.014, 0.0], tintM: [-0.006, 0.004], tintH: [-0.012, 0.006], vig: [0.16, 0.42] };
