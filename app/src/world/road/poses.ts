// GH04 road (agent C): the ranger's poses in and around the truck (cast3d rig conventions, person space: +z forward,
// +x = the person's LEFT, degrees). Seated poses expect the person origin at TRUCK.driver (seat top - 0.22, like
// the rig's sitLog) and rotationY 90 (facing the truck's +x). Toy proportions: arms are short (0.4 m to the wrist)
// and the head is big, so reaches are kept within ~0.4 m of the shoulder.
import type { IK, PoseDef, PoseFn, V3 } from "../../cast3d/rig";
import { TRUCK } from "./truck";

// steering wheel in the driver's person space (wheel centre relative to TRUCK.driver; truck +x = person +z,
// truck -z = person +x). Grip points on the rim at 10 and 2 o'clock / 9 and 3.
const wc: V3 = [-(TRUCK.wheel.c[2] - TRUCK.driver[2]), TRUCK.wheel.c[1] - TRUCK.driver[1], TRUCK.wheel.c[0] - TRUCK.driver[0]];
const tilt = (TRUCK.wheel.tilt * Math.PI) / 180, R = TRUCK.wheel.r;
/** a point on the rim at clock angle a (rad, 0 = 3 o'clock on the driver's right... + counter-clockwise as he sees it) */
export const rim = (a: number, out = 0): V3 => {
  const side = Math.cos(a) * (R + out), up = Math.sin(a) * (R + out);
  // driver's right = person -x; in-plane "up" = (z: sin tilt, y: cos tilt)
  return [wc[0] - side, wc[1] + up * Math.cos(tilt), wc[2] + up * Math.sin(tilt)];
};
const grip = (side: 1 | -1, a: number, rot: V3 = [0, 0, 0]): IK => ({ hand: rim(a, 0.02), pole: [side * 0.55, 0.35, -0.25], rot });
const SEAT = { root: [0, -0.22, -0.02] as V3, hipL: [-80, 0, 8] as V3, knL: 74, ftL: -10, hipR: [-80, 0, -8] as V3, knR: 74, ftR: -10 };

export const RPOSE = {
  /** driving: upright, both hands on the wheel at 10 and 2 */
  drive: { ...SEAT, spine: [5, 0, 0], neck: [2, 0, 0], head: [-5, 0, 0], ikL: grip(1, (150 * Math.PI) / 180, [0, 0, -30]), ikR: grip(-1, (30 * Math.PI) / 180, [0, 0, 30]) } as PoseDef,
  /** leaning forward, gripping hard at 9 and 3 (fear / speeding) */
  driveTense: { ...SEAT, spine: [12, 0, 0], neck: [4, 0, 0], head: [-10, 0, 0], ikL: grip(1, Math.PI, [0, 0, -50]), ikR: grip(-1, 0, [0, 0, 50]) } as PoseDef,
  /** looking back over the right shoulder (6a): torso twisted toward the right, left hand still on the wheel */
  lookBack: { ...SEAT, spine: [2, -24, 0], neck: [0, -12, 0], head: [-4, -10, 0], ikL: grip(1, (160 * Math.PI) / 180, [0, 0, -30]), shR: [-8, 0, -14], elR: -40 } as PoseDef,
  /** knocked out: slumped forward, head resting on the top of the wheel, turned toward the passenger side */
  slump: { ...SEAT, spine: [34, -6, -8], neck: [14, -20, 6], head: [-8, -26, 26], shL: [-14, 0, 10], elL: -30, shR: [-14, 0, -10], elR: -30 } as PoseDef,
  /** jolted awake (3c): sat bolt upright, pressed back, hands clenched on the wheel at 9 and 3 */
  wake: { ...SEAT, spine: [-6, 0, 0], neck: [-3, 0, 0], head: [-5, 0, 0], ikL: grip(1, Math.PI, [0, 0, -40]), ikR: grip(-1, 0, [0, 0, 40]) } as PoseDef,
} satisfies Record<string, PoseDef>;

// ---------------------------------------------------------------- standing / ground poses
/** lifting the can onto the seat with both hands (5b): leaning in a little, wrists at ~chest height in front */
export const liftCan = (reach: number): PoseDef => ({
  spine: [10 + 8 * reach, 0, 0], neck: [4, 0, 0], head: [-8, 0, 0], hipL: [-4, 0, 3], hipR: [-4, 0, -3], knL: 4, knR: 4,
  ikL: { hand: [0.11, 0.9 + 0.24 * reach, 0.24 + 0.2 * reach], pole: [0.6, 0.4, -0.2], rot: [0, 0, -20] },
  ikR: { hand: [-0.11, 0.9 + 0.24 * reach, 0.24 + 0.2 * reach], pole: [-0.6, 0.4, -0.2], rot: [0, 0, 20] },
});
/** standing, the right hand touching the singed hair at the right temple (under the hat brim), left arm relaxed */
export const touchHair: PoseDef = {
  shL: [2, 0, 7], elL: -14, spine: [2, 0, 3], neck: [0, 0, 4], head: [2, 0, 8], hipL: [0, 0, 2], hipR: [0, 0, -2],
  ikR: { hand: [-0.36, 1.3, 0.36], pole: [-0.9, 0.6, -0.3], rot: [-10, -30, -80] },
};
/** stepping down out of the cab (6b), seen from outside: weight on the right foot, left hand on the door */
export const stepDown: PoseDef = {
  root: [0, -0.06, 0], spine: [10, 0, 0], head: [-6, 0, 0], hipL: [-38, 0, 6], knL: 46, ftL: -6, hipR: [-6, 0, -4], knR: 12,
  ikL: { hand: [0.34, 0.95, 0.12], pole: [0.8, 0.6, -0.2], rot: [0, 0, -40] }, shR: [6, 0, -14], elR: -20,
};
/** relieved: chest up, arms loose, head back a little (an exhale) */
export const relieved: PoseDef = { shL: [4, 0, 9], shR: [4, 0, -9], elL: -10, elR: -10, spine: [-5, 0, 0], neck: [-4, 0, 0], head: [-6, 0, 0], hipL: [0, 0, 2], hipR: [0, 0, -2] };
/** cowering under the strike: knees bent, hunched, arms up beside the hat */
export const cower: PoseDef = {
  root: [0, -0.06, 0], spine: [14, 0, 0], neck: [6, 0, 0], head: [6, 0, 0], hipL: [-18, 0, 6], hipR: [-18, 0, -6], knL: 30, knR: 30, ftL: -10, ftR: -10,
  ikL: { hand: [0.36, 1.02, 0.14], pole: [0.9, 0.7, -0.2], rot: [0, 0, -30] }, ikR: { hand: [-0.36, 1.02, 0.14], pole: [-0.9, 0.7, -0.2], rot: [0, 0, 30] },
};
/** crawling on hands and knees; t = seconds (one cycle every 0.9 s) */
export const crawl: PoseFn = (t: number) => {
  const p = (2 * Math.PI * t) / 0.9, s = Math.sin(p);
  return {
    root: [0, -0.2, -0.08], pelvis: [62, 3 * s, 0], spine: [16, -4 * s, 0], neck: [-38, 0, 0], head: [-40, 3 * s, 0],
    hipL: [-60 + 12 * s, 0, 8], knL: 92 - 10 * s, ftL: 30, hipR: [-60 - 12 * s, 0, -8], knR: 92 + 10 * s, ftR: 30,
    ikL: { hand: [0.17, 0.04 + 0.04 * Math.max(0, s), 0.5 + 0.06 * s], pole: [0.6, 0.6, 0.0], rot: [60, 0, 0] },
    ikR: { hand: [-0.17, 0.04 + 0.04 * Math.max(0, -s), 0.5 - 0.06 * s], pole: [-0.6, 0.6, 0.0], rot: [60, 0, 0] },
  };
};
/** kneeling (right knee down), reaching up to the seat for the can with the right hand */
export const kneelReach: PoseDef = {
  root: [0, -0.215, -0.05], spine: [-2, 8, 0], head: [-10, 0, 0], hipL: [-86, 0, 8], knL: 88, ftL: -2, hipR: [-4, 0, -6], knR: 92, ftR: -8,
  ikL: { hand: [0.2, 0.42, 0.28], pole: [0.6, 0.6, 0.0], rot: [0, 0, 0] },
  ikR: { hand: [-0.1, 1.0, 0.34], pole: [-0.7, 0.4, -0.2], rot: [-30, 0, 20] },
};
/** kneeling, head bowed forward, both hands holding the can up over the back of the head (pouring) */
export const kneelPour: PoseDef = {
  root: [0, -0.215, -0.05], spine: [24, 0, 0], neck: [20, 0, 0], head: [22, 0, 0], hipL: [-86, 0, 8], knL: 88, ftL: -2, hipR: [-4, 0, -6], knR: 92, ftR: -8,
  ikL: { hand: [0.1, 0.98, 0.3], pole: [0.8, 0.6, -0.1], rot: [0, 0, -20] },
  ikR: { hand: [-0.1, 0.98, 0.3], pole: [-0.8, 0.6, -0.1], rot: [0, 0, 20] },
};
/** kneeling upright after the pour, hands on the thighs (relief) */
export const kneelRelief: PoseDef = {
  root: [0, -0.215, -0.05], spine: [-3, 0, 0], neck: [-4, 0, 0], head: [-6, 0, 0], hipL: [-86, 0, 8], knL: 88, ftL: -2, hipR: [-4, 0, -6], knR: 92, ftR: -8,
  ikL: { hand: [0.16, 0.42, 0.26], pole: [0.6, 0.6, 0.0], rot: [0, 0, 0] }, ikR: { hand: [-0.2, 0.62, 0.3], pole: [-0.6, 0.3, -0.2], rot: [0, 0, 20] },
};
/** standing, head bowed a little, both hands holding the can up at the hat brim, tipping it over his head */
export const standPour: PoseDef = {
  root: [0, -0.02, 0], spine: [6, 0, 0], neck: [4, 0, 0], head: [12, 0, 0], hipL: [-6, 0, 4], hipR: [-6, 0, -4], knL: 8, knR: 8,
  ikL: { hand: [0.09, 1.38, 0.3], pole: [0.8, 0.4, -0.3], rot: [0, 0, -20] },
  ikR: { hand: [-0.09, 1.38, 0.3], pole: [-0.8, 0.4, -0.3], rot: [0, 0, 20] },
};
/** bent far over at the hips, both hands holding the can up above the back of his head (dousing the burning hair) */
export const pourBent: PoseDef = {
  root: [0, -0.04, -0.06], spine: [52, 0, 0], neck: [14, 0, 0], head: [12, 0, 0], hipL: [-26, 0, 6], hipR: [-26, 0, -6], knL: 18, knR: 18, ftL: -6, ftR: -6,
  ikL: { hand: [0.09, 1.24, 0.5], pole: [0.8, 0.6, -0.2], rot: [-40, 0, -20] },
  ikR: { hand: [-0.09, 1.24, 0.5], pole: [-0.8, 0.6, -0.2], rot: [-40, 0, 20] },
};
/** standing at the open door, the right hand patting the can on the seat (y = hand height offset for the pat bounce) */
export const patCan = (y: number, x = -0.02, z = 0.44): PoseDef => ({
  spine: [10 + 12 * Math.max(0, z - 0.44), 0, 0], neck: [4, 0, 0], head: [-6, 0, 0], hipL: [-4, 0, 3], hipR: [-4, 0, -3], knL: 4, knR: 4, shL: [4, 0, 8], elL: -14,
  ikR: { hand: [x, 1.24 + y, z], pole: [-0.7, 0.5, -0.2], rot: [-60, 0, 10] },
});
/** sitting on the ground, back against a wheel, knees up, both hands holding the can in the lap (6c).
 *  lean 0 = upright, 1 = head back against the tyre (relief) */
export const sitWheel = (lean: number): PoseDef => ({
  root: [0, -0.4, -0.04], spine: [-6 - 8 * lean, 0, 0], neck: [2 - 4 * lean, 0, 0], head: [-4 - 10 * lean, 0, 0],
  hipL: [-100, 0, 16], knL: 80, ftL: 18, hipR: [-100, 0, -16], knR: 80, ftR: 18,
  ikL: { hand: [0.1, 0.46, 0.36], pole: [0.7, 0.2, 0.1], rot: [-20, 0, -10] },
  ikR: { hand: [-0.1, 0.46, 0.36], pole: [-0.7, 0.2, 0.1], rot: [-20, 0, 10] },
});
/** sitting against the wheel facing forward, both hands lifting the can up beside the RIGHT side of the hat brim (6c pour) */
export const sitPour: PoseDef = {
  root: [0, -0.4, -0.04], spine: [-2, -4, 6], neck: [2, 0, 4], head: [2, 8, 8],
  hipL: [-100, 0, 16], knL: 80, ftL: 18, hipR: [-100, 0, -16], knR: 80, ftR: 18,
  ikR: { hand: [-0.5, 0.86, 0.1], pole: [-0.9, 0.2, -0.3], rot: [0, 0, 70] },
  ikL: { hand: [0.14, 0.36, 0.36], pole: [0.7, 0.2, 0.1], rot: [-20, 0, -10] },
};
/** kneeling (right knee down), the right arm reaching up and out to his RIGHT side (into the cab beside him), left hand on the thigh */
export const kneelReachR: PoseDef = {
  root: [0, -0.215, -0.05], spine: [-2, -6, -8], head: [-6, 0, 0], hipL: [-86, 0, 8], knL: 88, ftL: -2, hipR: [-4, 0, -6], knR: 92, ftR: -8,
  ikL: { hand: [0.2, 0.42, 0.28], pole: [0.6, 0.6, 0.0], rot: [0, 0, 0] },
  ikR: { hand: [-0.46, 1.02, -0.1], pole: [-0.5, 0.2, -0.6], rot: [-20, 0, 60] },
};
