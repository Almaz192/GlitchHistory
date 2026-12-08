// GH04 agent B: the ranger's poses for shots 2 and 9 (cast3d rig conventions, rig.ts header). Pure data / functions.
import type { PoseDef, PoseFn } from "../../cast3d/rig";

const S = Math.sin, Cc = Math.cos, P = Math.PI;
/** one full run cycle (two strides) per RUN.period s; RUN.stride m travelled per cycle on the flat */
export const RUN = { period: 0.64, stride: 1.45, stairStride: 0.62 };

/** running on the flat: forward lean, big leg swing, back-kick, bent pumping arms */
export const run: PoseFn = (t) => {
  const p = (2 * P * t) / RUN.period;
  const hl = -34 * S(p), hr = 34 * S(p);
  const kl = 18 + 78 * Math.max(0, Cc(p)) ** 1.3, kr = 18 + 78 * Math.max(0, -Cc(p)) ** 1.3;
  return {
    root: [0, -0.03 + 0.035 * Math.abs(S(p)), 0],
    pelvis: [4, 7 * S(p), 0], spine: [10, -9 * S(p), 0], neck: [-3, 4 * S(p), 0], head: [-6, 3 * S(p), 0],
    hipL: [hl - 8, 0, 3], knL: kl, ftL: -0.4 * (hl + kl) + 10,
    hipR: [hr - 8, 0, -3], knR: kr, ftR: -0.4 * (hr + kr) + 10,
    shL: [32 * S(p), 0, 12], elL: -80 - 12 * S(p), shR: [-32 * S(p), 0, -12], elR: -80 + 12 * S(p),
  };
};
/** running UP steep stairs: deep forward lean, the lead knee high onto the next step */
export const climbUp: PoseFn = (t) => {
  const p = (2 * P * t) / 0.72;
  const hl = -42 - 30 * S(p), hr = -42 + 30 * S(p);
  const kl = 58 + 42 * S(p), kr = 58 - 42 * S(p);
  return {
    root: [0, -0.07 + 0.02 * Math.abs(S(p)), 0.02],
    pelvis: [10, 6 * S(p), 0], spine: [18, -7 * S(p), 0], neck: [-8, 0, 0], head: [-14, 2 * S(p), 0],
    hipL: [hl, 0, 4], knL: kl, ftL: -0.45 * (hl + kl) + 4,
    hipR: [hr, 0, -4], knR: kr, ftR: -0.45 * (hr + kr) + 4,
    shL: [28 * S(p), 0, 14], elL: -75, shR: [-28 * S(p), 0, -14], elR: -75,
  };
};
/** running DOWN stairs: leaning back a little, short quick steps, arms out for balance */
export const runDown: PoseFn = (t) => {
  const p = (2 * P * t) / 0.56;
  const hl = -22 - 22 * S(p), hr = -22 + 22 * S(p);
  const kl = 30 + 38 * Math.max(0, S(p)), kr = 30 + 38 * Math.max(0, -S(p));
  return {
    root: [0, -0.06, 0],
    pelvis: [0, 5 * S(p), 0], spine: [-3, -6 * S(p), 0], neck: [2, 0, 0], head: [6, 0, 0],
    hipL: [hl, 0, 5], knL: kl, ftL: -0.5 * (hl + kl) + 12,
    hipR: [hr, 0, -5], knR: kr, ftR: -0.5 * (hr + kr) + 12,
    shL: [10 * S(p), 0, 30], elL: -40, shR: [-10 * S(p), 0, -30], elR: -40,
  };
};
/** at the window: leaning in, both hands on the sill (sill 0.95 m up, ~0.45 m in front) */
export const WINDOW_LEAN: PoseDef = {
  spine: [9, 0, 0], neck: [-4, 0, 0], head: [-6, 0, 0], hipL: [0, 0, 3], hipR: [0, 0, -3], knL: 4, knR: 4,
  ikL: { hand: [0.24, 0.98, 0.4], pole: [0.8, 0.9, -0.3], rot: [-70, 0, 10] },
  ikR: { hand: [-0.24, 0.98, 0.4], pole: [-0.8, 0.9, -0.3], rot: [-70, 0, -10] },
};
/** terrified: shrinking back, hands up by the face, knees bent */
export const COWER: PoseDef = {
  spine: [-4, 0, 0], neck: [6, 0, 0], head: [4, 0, 0], hipL: [-8, 0, 7], hipR: [-8, 0, -7], knL: 16, knR: 16, root: [0, -0.03, -0.03],
  ikL: { hand: [0.2, 1.24, 0.26], pole: [0.8, 0.7, -0.2], rot: [-20, 0, 30] },
  ikR: { hand: [-0.2, 1.24, 0.26], pole: [-0.8, 0.7, -0.2], rot: [-20, 0, -30] },
};
/** the hit: rigid, arms thrown out and down, fingers spread, chin up, on tiptoe */
export const STRUCK: PoseDef = {
  spine: [-7, 0, 0], neck: [-6, 0, 0], head: [-10, 0, 0], hipL: [0, 0, 6], hipR: [0, 0, -6], ftL: 12, ftR: 12, root: [0, 0.03, 0],
  shL: [0, 0, 48], elL: -4, haL: [0, 0, 20], shR: [0, 0, -48], elR: -4, haR: [0, 0, -20],
};
/** dazed after the hit: knees soft, shoulders slumped, arms hanging a little away from the body, head lolling */
export const DAZED: PoseDef = {
  spine: [12, 0, 3], neck: [6, 0, 4], head: [2, 4, 8], hipL: [-4, 0, 5], hipR: [-4, 0, -5], knL: 10, knR: 10, root: [0, -0.02, 0],
  shL: [4, 0, 13], elL: -10, shR: [4, 0, -13], elR: -10,
};
/** fishing: holding the rod in both hands in front of the belly, the rod angled up and out (right hand on the grip,
 *  left hand forward on the rod) */
export const FISH_HOLD: PoseDef = {
  spine: [3, 0, 0], head: [-2, 0, 0], hipL: [0, 0, 4], hipR: [0, 0, -4], knL: 3, knR: 3,
  ikR: { hand: [-0.06, 0.72, 0.3], pole: [-0.8, 0.5, -0.2], rot: [-80, 0, -10] },
  ikL: { hand: [0.03, 0.84, 0.5], pole: [0.8, 0.6, -0.2], rot: [-80, 0, 10] },
};
/** fishing, dazed: the rod sagging (hands lower, nearer the body) */
export const FISH_SAG: PoseDef = {
  spine: [12, 0, 3], neck: [6, 0, 3], head: [2, 4, 8], hipL: [-4, 0, 5], hipR: [-4, 0, -5], knL: 10, knR: 10, root: [0, -0.02, 0],
  ikR: { hand: [-0.08, 0.6, 0.26], pole: [-0.8, 0.4, -0.2], rot: [-60, 0, -10] },
  ikL: { hand: [0.02, 0.66, 0.42], pole: [0.8, 0.5, -0.2], rot: [-60, 0, 10] },
};
/** fishing, dazed, the rod drooping off to his LEFT side (the trout hangs low beside him) */
export const FISH_LEFT: PoseDef = {
  spine: [12, 8, 3], neck: [6, 0, 3], head: [2, 4, 8], hipL: [-4, 0, 5], hipR: [-4, 0, -5], knL: 10, knR: 10, root: [0, -0.02, 0],
  ikR: { hand: [-0.03, 0.62, 0.28], pole: [-0.8, 0.4, -0.2], rot: [-60, 0, -10] },
  ikL: { hand: [0.19, 0.65, 0.2], pole: [0.8, 0.5, -0.2], rot: [-60, 0, 10] },
};
/** the jolt of a hit, trunk + legs only (layer it over a holding pose): chin up, back arched, on tiptoe */
export const JOLT_TRUNK: PoseDef = { spine: [-9, 0, 0], neck: [-6, 0, 0], head: [-12, 0, 0] };
export const JOLT_LEGS: PoseDef = { root: [0, 0.03, 0], hipL: [0, 0, 6], hipR: [0, 0, -6], ftL: 14, ftR: 14 };
/** fishing, dazed, the rod held up high to his LEFT and a little back (9b): the trout dangles on a long line beside
 *  him over the grass, where the bear can take it */
export const FISH_RAISE_LEFT: PoseDef = {
  spine: [10, 6, 4], neck: [6, 0, 3], head: [2, 4, 8], hipL: [-4, 0, 5], hipR: [-4, 0, -5], knL: 10, knR: 10, root: [0, -0.02, 0],
  ikR: { hand: [-0.02, 0.66, 0.24], pole: [-0.8, 0.4, -0.2], rot: [-60, 0, -10] },
  ikL: { hand: [0.1, 0.9, 0.17], pole: [0.8, 0.6, -0.3], rot: [-40, 0, 30] },
};
