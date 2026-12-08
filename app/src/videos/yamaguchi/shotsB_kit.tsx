// Video 03 "Yamaguchi" — part B helpers (owner: agent B, shots 3-6 Hiroshima): the cast hook-up (agent A's shared
// cast3d/cast_yama.ts), person-space maths (world point -> wrist goal), the extra poses part B needs (carrying a
// suitcase, drafting, patting the pockets, waving the colleagues on, bowing, shielding the eyes from the flash, thrown
// down by the wave, lying, sitting up and breathing hard) and the grades of the bureau, the street, the flash and the
// dust. Everything is pure maths or module constants (render-safe).
import * as THREE from "three";
import type { GradeParams } from "../../engine/grade";
import type { PoseDef, PoseFn, IK } from "../../cast3d/rig";
import { DIM } from "../../cast3d/rig";
import type { Face } from "../../cast3d/face";
import { lerpGrade } from "../../world/moods";
import { V3, clamp01, lerp, sramp } from "../../world/yama/hiroshimaKit";

// the shared cast (agent A)
export { YamaPerson as BPerson, HERO, HERO_BURNED, COLLEAGUE_GREY, COLLEAGUE_BLUE, OFFICE_WORKERS, YAMA_EXPRS } from "../../cast3d/cast_yama";
export type { YamaPersonProps as BPersonProps } from "../../cast3d/cast_yama";

export { clamp01, lerp, sramp };
export type { V3 };

// ---------------------------------------------------------------- person space
const D2R = Math.PI / 180;
/** world point -> person space of someone at `pos` turned by `yaw` degrees (scale = spec.height) */
export function toPerson(w: V3, pos: V3, yaw: number, scale = 1): V3 {
  const v = new THREE.Vector3(w[0] - pos[0], w[1] - pos[1], w[2] - pos[2]).applyAxisAngle(new THREE.Vector3(0, 1, 0), -yaw * D2R).multiplyScalar(1 / scale);
  return [v.x, v.y, v.z];
}
/** person-space point -> world */
export function toWorld(p: V3, pos: V3, yaw: number, scale = 1): V3 {
  const v = new THREE.Vector3(p[0], p[1], p[2]).multiplyScalar(scale).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw * D2R);
  return [v.x + pos[0], v.y + pos[1], v.z + pos[2]];
}
/** yaw (deg) facing from a to b */
export const faceYaw = (a: V3, b: V3) => (Math.atan2(b[0] - a[0], b[2] - a[2]) * 180) / Math.PI;
/** standing head centre (world) of a person at pos (approximate, for cameras / focus) */
export const headAt = (pos: V3, dy = 0, scale = 1): V3 => [pos[0], pos[1] + (DIM.pelvisY + DIM.spineY + DIM.neckY + DIM.headY + DIM.headC) * scale + dy, pos[2]];
/** walking distance for a walk that starts at f0, eases to a stop over [s0, s1] (WALK.speed m/s) */
export function walkDist(f: number, f0: number, s0: number, s1: number, speed = 0.78) {
  const v = speed / 30;
  if (f <= s0) return Math.max(0, f - f0) * v;
  const d = Math.min(f, s1) - s0, L = s1 - s0;
  return (s0 - f0) * v + v * (d - (d * d) / (2 * L));
}
/** talking mouth 0..1 */
export const talk = (f: number, f0: number, f1: number, amp = 1) => (f < f0 || f > f1 ? 0 : amp * sramp(f, f0, f0 + 4) * (1 - sramp(f, f1 - 4, f1)) * (0.45 + 0.55 * Math.abs(Math.sin(f * 0.61) * Math.sin(f * 0.23 + 1.3))));
/** expression mix helper: [[face, w], ...] */
export type Mix = [Partial<Face>, number][];

// ---------------------------------------------------------------- poses (person space: +z forward, +x = the person's LEFT)
const feet = { hipL: [0, 0, 3] as V3, hipR: [0, 0, -3] as V3 };
const arm0 = { shL: [2, 0, 7] as V3, shR: [2, 0, -7] as V3, elL: -12, elR: -12 };
/** right arm straight down a little out, holding a suitcase (use as an "armR" layer) */
export const CARRY_R: PoseDef = { shR: [2, 0, -13], elR: -5, haR: [0, 0, 0] };
/** standing at a drafting board: leaning in, the right hand drawing, the left hand on the board */
export const draft = (bx: number, by: number, lean = 14): PoseFn => (t) => ({
  ...feet, spine: [lean, 0, 0], neck: [6, 0, 0], head: [12, 0, 0],
  ikR: { hand: [-0.08 + 0.05 * Math.sin(t * 1.3), by, bx + 0.02 * Math.sin(t * 2.1)], pole: [-0.8, 0.2, -0.3], rot: [-40, 0, 0] },
  ikL: { hand: [0.24, by - 0.05, bx - 0.05], pole: [0.8, 0.2, -0.3], rot: [-40, 0, 0] },
});
/** patting the pockets with the left hand (chest pocket, trouser pocket), head down — t in seconds */
export const PAT: PoseFn = (t) => {
  const ph = (t * 2.6) % 2, chest = ph < 1;
  const tap = Math.abs(Math.sin(t * 2.6 * Math.PI)) * 0.03;
  const hand: V3 = chest ? [0.1, 0.92 + tap, 0.2] : [0.21, 0.5 + tap, 0.1];
  return { ...feet, spine: [6, 4, 0], neck: [8, 0, 0], head: [16, 8, 0], ikL: { hand, pole: [0.8, 0.0, -0.2], rot: [0, 0, 30] } };
};
/** waving the colleagues on with the left hand ("go on, I'll catch up") */
export const WAVE_ON: PoseFn = (t) => {
  const s = Math.sin(2 * Math.PI * 1.6 * t);
  return { ...feet, spine: [-1, 6, 0], head: [-3, 4, 0], ikL: { hand: [0.3, 0.98 + 0.03 * s, 0.32 + 0.07 * s], pole: [0.9, -0.2, -0.3], rot: [-30 + 35 * s, 0, 10] } };
};
/** a polite bow, arms at the sides */
export const BOW = (k: number): PoseDef => ({ ...arm0, ...feet, spine: [22 * k, 0, 0], neck: [8 * k, 0, 0], head: [10 * k, 0, 0] });
/** shielding the eyes from the flash with the LEFT forearm, head turned to the left (toward the light) */
export const SHIELD_L: PoseDef = {
  ...feet, spine: [-4, 14, 0], neck: [2, 10, 0], head: [8, 12, 0], shR: [8, 0, -12], elR: -18,
  ikL: { hand: [0.12, 1.34, 0.26], pole: [0.9, 0.6, -0.1], rot: [0, 0, 95] },
};
/** a pose mirrored left <-> right (person space x -> -x: bone eulers [x, y, z] -> [x, -y, -z], IK goals and poles x
 *  negated, L/R bones swapped) */
export function mirrorPose(d: PoseDef): PoseDef {
  const out: Record<string, unknown> = {};
  const swap = (k: string) => (k.endsWith("L") ? k.slice(0, -1) + "R" : k.endsWith("R") ? k.slice(0, -1) + "L" : k);
  const mv = (v: V3): V3 => [v[0], -v[1], -v[2]];
  const mp = (v: V3): V3 => [-v[0], v[1], v[2]];
  for (const [k, v] of Object.entries(d)) {
    if (v === undefined) continue;
    if (k === "root") { out.root = mp(v as V3); continue; }
    if (k === "ikL" || k === "ikR") { const ik = v as IK; out[k === "ikL" ? "ikR" : "ikL"] = { ...ik, hand: mp(ik.hand), pole: ik.pole ? mp(ik.pole) : ik.pole, rot: ik.rot ? mv(ik.rot) : ik.rot }; continue; }
    out[swap(k)] = Array.isArray(v) ? mv(v as V3) : v;
  }
  return out as PoseDef;
}
/** left arm straight down a little out, holding a suitcase (use as an "armL" layer) */
export const CARRY_L: PoseDef = mirrorPose(CARRY_R);
/** patting the pockets with the RIGHT hand */
export const PAT_R: PoseFn = (t) => mirrorPose(PAT(t));
/** waving the colleagues on with the RIGHT hand */
export const WAVE_R: PoseFn = (t) => mirrorPose(WAVE_ON(t));
/** flinching from a flash behind-left: hunched, head turned away to the right and down, eyes squeezed, the RIGHT hand
 *  up at the brow as a visor; the left arm keeps the suitcase */
export const FLINCH: PoseDef = {
  ...feet, spine: [8, -10, 0], neck: [6, -8, 0], head: [12, -14, 0], shL: [2, 0, 13], elL: -5, haL: [0, 0, 0],
  ikR: { hand: [-0.24, 1.36, 0.36], pole: [-0.9, -0.2, -0.3], rot: [0, 0, -70] },   // within reach, just in front of the turned face
};
/** thrown back by the wave: arms flung forward and up, chest arched back */
export const HIT: PoseDef = {
  hipL: [-14, 0, 6], hipR: [8, 0, -6], knL: 20, knR: 10, spine: [-20, 0, 0], neck: [-8, 0, 0], head: [-14, 0, 0],
  shL: [-70, 0, 34], elL: -30, shR: [-64, 0, -34], elR: -34,
};
/** lying on his back (feet toward +z), knees a little up, arms out */
export const LIE: PoseDef = {
  root: [0, -0.37, 0.05], pelvis: [-84, 0, 0], spine: [8, 0, 0], neck: [10, 0, 0], head: [14, -10, 0],
  hipL: [-14, 0, 10], knL: 24, ftL: -10, hipR: [-4, 0, -8], knR: 10, ftR: -6,
  shL: [-20, 0, 40], elL: -20, shR: [-10, 0, -46], elR: -16,
};
/** sitting up on the ground, leaning back on the right hand, the left forearm resting on the knee, breathing hard */
export const sitUp = (breath = 1): PoseFn => (t) => {
  const b = Math.sin(t * 2 * Math.PI * 0.75) * breath;
  return {
    root: [0, -0.39, -0.04], pelvis: [-8, 0, 0], spine: [6 + 4 * b, 4, -3], neck: [4 + 2 * b, 0, 0], head: [6, 0, 0],
    hipL: [-80, 0, 10], knL: 70, ftL: 10, hipR: [-84, 6, -14], knR: 92, ftR: 14,
    ikR: { hand: [-0.27, 0.04, -0.18], pole: [-0.8, 0.5, -0.4], rot: [0, 0, 0] },
    ikL: { hand: [0.2, 0.36 + 0.01 * b, 0.33], pole: [0.8, 0.3, -0.2], rot: [-50, 30, 20] },
  };
};
/** reach goal helper with a default pole for each side */
export const reach = (side: "L" | "R", hand: V3, rot: V3 = [0, 0, 0]): IK => ({ hand, pole: side === "L" ? [0.8, 0.3, -0.3] : [-0.8, 0.3, -0.3], rot });

// ---------------------------------------------------------------- grades
const ID = [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1];
const curve = (d: number[]) => ID.map((v, i) => +(v + (d[i] ?? 0)).toFixed(4));
/** the bureau in morning sun: warm mids, gentle contrast, soft vignette */
export const BUREAU_GRADE: GradeParams = { ky: curve([0.02, 0.008, -0.006, 0.006, 0.014, 0.004, -0.014]), sat: [0.95, 1.06, 1.0], tintS: [0.02, -0.002], tintM: [-0.012, 0.008], tintH: [-0.018, 0.008], vig: [0.24, 0.38] };
/** the riverside street: clear morning, slightly cool shadows */
export const STREET_GRADE: GradeParams = { ky: curve([0.02, 0.01, 0.0, 0.008, 0.014, 0.004, -0.014]), sat: [0.97, 1.06, 1.0], tintS: [0.024, -0.004], tintM: [-0.006, 0.004], tintH: [-0.016, 0.008], vig: [0.2, 0.42] };
/** the flash: lifted, warm, the top of the curve held well below white (the frame stays readable) */
export const FLASH_GRADE: GradeParams = { ky: curve([0.07, 0.07, 0.05, 0.02, -0.03, -0.06, -0.1]), sat: [0.85, 0.82, 0.7], tintS: [-0.01, 0.02], tintM: [-0.022, 0.012], tintH: [-0.03, 0.012], vig: [0.26, 0.36] };
/** after the wave: brown dust, lifted blacks, low saturation */
export const DUST_GRADE: GradeParams = { ky: curve([0.05, 0.034, 0.012, 0.0, 0.0, -0.01, -0.04]), sat: [0.78, 0.86, 0.84], tintS: [-0.008, 0.016], tintM: [-0.03, 0.014], tintH: [-0.03, 0.01], vig: [0.34, 0.32] };
export const gradeMix = (a: GradeParams, b: GradeParams, t: number) => lerpGrade(a, b, clamp01(t));
