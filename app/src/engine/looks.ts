// Looks: one name per mood = a display-referred grade preset (grade.ts) + a suggested light rig (rig.tsx) + how the
// character cards take that light (cast.tsx). Grades run after the Neutral tone map, so they act on what you see.
// Day is near-neutral on purpose: the cards must keep the colours of characters/out/inkcolor.png.
import type { GradeParams } from "./grade";

export type LookName = "day" | "golden" | "sunset" | "night" | "interior" | "neon" | "game" | "bank"
  // video 02 worlds (Alpha reuses "game"); vhs80s also switches on the VHS tape pass (vhs.ts VHS_LOOKS)
  | "era70s" | "vhs80s" | "wellness" | "neonZ";

const ID = [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1];
const curve = (d: number[]) => ID.map((v, i) => +(v + (d[i] ?? 0)).toFixed(4));

/** tint pairs are (Cb, Cr) zero-luma offsets: +Cb = blue, -Cb = yellow, +Cr = red, -Cr = green/cyan */
export const GRADES: Record<LookName, GradeParams> = {
  day:      { ky: curve([0, -0.006, -0.008, 0.005, 0.012, 0.006, 0]), sat: [1.0, 1.05, 1.02], tintS: [0.008, 0.0], tintM: [0, 0], tintH: [0, 0], vig: [0.1, 0.45] },
  golden:   { ky: curve([0, -0.01, -0.012, 0.02, 0.03, 0.015, 0]), sat: [1.0, 1.1, 1.12], tintS: [0.022, 0.004], tintM: [-0.006, 0.006], tintH: [-0.016, 0.01], vig: [0.18, 0.4] },
  sunset:   { ky: curve([0, -0.014, -0.02, 0.0, 0.025, 0.015, 0]), sat: [1.02, 1.14, 1.15], tintS: [0.03, 0.014], tintM: [-0.01, 0.014], tintH: [-0.022, 0.02], vig: [0.24, 0.38] },
  night:    { ky: curve([0, -0.02, -0.05, -0.06, -0.03, -0.01, 0]), sat: [0.85, 0.88, 0.95], tintS: [0.04, -0.006], tintM: [0.022, -0.004], tintH: [-0.006, 0.004], vig: [0.32, 0.32] },
  interior: { ky: curve([0, -0.008, -0.01, 0.01, 0.018, 0.008, 0]), sat: [1.0, 1.06, 1.04], tintS: [0.012, 0.0], tintM: [-0.008, 0.006], tintH: [-0.012, 0.006], vig: [0.22, 0.36] },
  neon:     { ky: curve([0, -0.02, -0.035, -0.01, 0.02, 0.012, 0]), sat: [1.1, 1.25, 1.18], tintS: [0.04, 0.012], tintM: [0.012, 0.016], tintH: [-0.004, 0.02], vig: [0.28, 0.34] },
  game:     { ky: curve([0, -0.004, 0.0, 0.03, 0.03, 0.012, 0]), sat: [1.08, 1.22, 1.12], tintS: [0.01, 0.0], tintM: [0, 0], tintH: [-0.004, 0], vig: [0.06, 0.5] },
  bank:     { ky: curve([0, -0.012, -0.018, 0.0, 0.016, 0.008, 0]), sat: [0.94, 0.95, 0.98], tintS: [0.018, -0.014], tintM: [0.006, -0.008], tintH: [-0.004, -0.002], vig: [0.16, 0.42] },
  // video 02 worlds
  // 70s Kodachrome: faded (lifted) blacks and rolled highlights, rich warm mids, brown shadows, orange mids, cream tops
  era70s:   { ky: curve([0.055, 0.03, 0.01, 0.0, 0.0, -0.014, -0.04]), sat: [0.88, 1.14, 0.96], tintS: [-0.016, 0.016], tintM: [-0.016, 0.009], tintH: [-0.026, 0.004], vig: [0.26, 0.34] },
  // 80s tape neon: VHS black level, crushed low mids, cyan-blue shadows, magenta mids, pink highlights
  vhs80s:   { ky: curve([0.03, 0.004, -0.022, -0.01, 0.02, 0.01, -0.016]), sat: [1.1, 1.22, 1.06], tintS: [0.04, -0.014], tintM: [0.018, 0.022], tintH: [0.004, 0.018], vig: [0.3, 0.32] },
  // wellness: airy, low contrast, pastel (desaturated), warm beige everywhere
  wellness: { ky: curve([0.075, 0.064, 0.05, 0.04, 0.026, 0.008, -0.02]), sat: [0.78, 0.86, 0.86], tintS: [-0.012, 0.012], tintM: [-0.013, 0.006], tintH: [-0.011, 0.003], vig: [0.06, 0.55] },
  // Gen Z neon: deep shadows, saturated pink / purple
  neonZ:    { ky: curve([0, -0.03, -0.055, -0.02, 0.025, 0.012, 0]), sat: [1.1, 1.22, 1.12], tintS: [0.045, 0.03], tintM: [0.012, 0.022], tintH: [-0.004, 0.016], vig: [0.36, 0.3] },
};

/** Suggested light rig per look (rig.tsx). az = degrees from the camera's forward axis (0 = backlight,
 *  +90 = from screen right, 180 = from behind the lens), el = elevation. sky / fog / ground are ON-SCREEN colours. */
export type Rig = {
  key: string; keyI: number; az: number; el: number;   // key (sun / main lamp), casts shadows, cards read it
  sky: string; ground: string; fillI: number;          // hemisphere fill
  bg: string; fog?: [string, number, number];          // background colour, fog colour + near/far (m)
  envI: number;                                         // scene.environmentIntensity when an HDRI is used
};
export const RIGS: Record<LookName, Rig> = {
  day:      { key: "#fff4e2", keyI: 2.6, az: 125, el: 48, sky: "#cfe4ff", ground: "#b8a284", fillI: 1.1, bg: "#9cc6ee", fog: ["#bcd6f0", 30, 260], envI: 1 },
  golden:   { key: "#ffb36b", keyI: 3.2, az: 35, el: 12, sky: "#d8b0b8", ground: "#8a6a60", fillI: 0.9, bg: "#ffc47c", fog: ["#efb489", 40, 300], envI: 0.9 },
  sunset:   { key: "#ff8a52", keyI: 2.8, az: 20, el: 6, sky: "#b48ab0", ground: "#6a4a58", fillI: 0.8, bg: "#f59a6a", fog: ["#e49a84", 30, 240], envI: 0.8 },
  night:    { key: "#9db8ff", keyI: 0.9, az: 120, el: 40, sky: "#2a3a66", ground: "#141822", fillI: 0.45, bg: "#16213e", fog: ["#1c2848", 20, 160], envI: 0.35 },
  interior: { key: "#ffe2bc", keyI: 2.2, az: 130, el: 35, sky: "#fff0dc", ground: "#8c6e58", fillI: 1.0, bg: "#e8d6bd", envI: 0.8 },
  neon:     { key: "#ff5ad8", keyI: 1.8, az: 110, el: 25, sky: "#3a46ff", ground: "#1a0f2e", fillI: 0.8, bg: "#120a26", fog: ["#2a1450", 15, 120], envI: 0.5 },
  game:     { key: "#ffffff", keyI: 2.8, az: 140, el: 55, sky: "#d6ecff", ground: "#9ac27a", fillI: 1.25, bg: "#7fc8ff", fog: ["#b4dcff", 40, 300], envI: 1.1 },
  bank:     { key: "#eef6ff", keyI: 2.3, az: 135, el: 50, sky: "#e4eef6", ground: "#8a9098", fillI: 1.1, bg: "#d9e4ea", envI: 0.9 },
  era70s:   { key: "#ffc98a", keyI: 2.5, az: 120, el: 32, sky: "#eadbc0", ground: "#7a4e2e", fillI: 0.95, bg: "#d9ae74", envI: 0.75 },
  vhs80s:   { key: "#ff6ad5", keyI: 2.0, az: 115, el: 24, sky: "#3ad8ff", ground: "#2a0f3a", fillI: 0.8, bg: "#150b30", fog: ["#2a1452", 18, 140], envI: 0.5 },
  wellness: { key: "#fff1de", keyI: 2.3, az: 130, el: 46, sky: "#fbf3e7", ground: "#d8c5a8", fillI: 1.3, bg: "#efe4d3", fog: ["#efe4d3", 25, 220], envI: 1.0 },
  neonZ:    { key: "#ff4fb8", keyI: 1.9, az: 105, el: 22, sky: "#7a4dff", ground: "#150a24", fillI: 0.75, bg: "#0e0620", fog: ["#24104a", 14, 110], envI: 0.45 },
};

/** How strongly cards take the key light colour (0 = painted colours) and their overall brightness per look. */
export const CARD_LOOK: Record<LookName, { tint: number; gain: number; grad: number }> = {
  day: { tint: 0.25, gain: 1.0, grad: 1 },
  golden: { tint: 0.5, gain: 1.0, grad: 1.2 },
  sunset: { tint: 0.55, gain: 0.96, grad: 1.3 },
  night: { tint: 0.45, gain: 0.72, grad: 1.4 },
  interior: { tint: 0.3, gain: 0.98, grad: 1 },
  neon: { tint: 0.5, gain: 0.85, grad: 1.4 },
  game: { tint: 0.15, gain: 1.0, grad: 0.8 },
  bank: { tint: 0.2, gain: 0.98, grad: 1 },
  era70s: { tint: 0.4, gain: 0.98, grad: 1.15 },
  vhs80s: { tint: 0.42, gain: 0.9, grad: 1.35 },
  wellness: { tint: 0.18, gain: 1.02, grad: 0.85 },
  neonZ: { tint: 0.34, gain: 0.9, grad: 1.35 },
};
