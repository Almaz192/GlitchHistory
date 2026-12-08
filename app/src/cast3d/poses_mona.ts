// Cast3D poses for video 02 (the Mona Lisa theft). Plain PoseDef / PoseFn objects: pass them to <Person pose> directly
// or in a stack ([base, { pose: MONA_POSES.carryHidden, mask: "arms" }]); the video 01 library (rig.ts POSES) is
// untouched. Person space: origin between the feet, +z = facing, +x = the person's LEFT; shoulders at y ≈ 0.88,
// head centre ≈ 1.26, arm reach ≈ 0.4 m from the shoulder (toy proportions: props are toy-scaled, see props_mona.tsx).
import type { PoseDef, PoseFn, V3 } from "./rig";
import { WALK } from "./rig";

const arm0 = { shL: [2, 0, 7] as V3, shR: [2, 0, -7] as V3, elL: -12, elR: -12 };
const feet = { hipL: [0, 0, 3] as V3, hipR: [0, 0, -3] as V3 };
/** seated on a chair / bed edge whose top is SIT_LOG_SEAT (0.22 m) */
export const SIT_LEGS: PoseDef = { root: [0, -0.22, -0.02], hipL: [-86, 0, 9], knL: 88, ftL: -2, hipR: [-86, 0, -9], knR: 88, ftR: -2 };
/** down on the right knee, left foot planted */
export const KNEEL_LEGS: PoseDef = { root: [0, -0.215, -0.05], hipL: [-86, 0, 8], knL: 88, ftL: -2, hipR: [-4, 0, -6], knR: 92, ftR: -8 };

/** where things are, person space (sets place walls / doors / trunks to match) */
export const MONA_REACH = {
  /** centre of the framed painting while it is lifted off the wall (the wall plane at z ≈ 0.36) */
  painting: [0, 0.88, 0.34] as V3,
  /** the locked door handle (door plane at z ≈ 0.37) */
  handle: [-0.12, 0.72, 0.34] as V3,
  /** the trunk front edge for openTrunk (trunk centre at z ≈ 0.45) */
  trunkFront: 0.27,
};

/** the false bottom of the trunk: k = 0 hands on the board inside, 1 = board lifted to the rim */
export const openTrunk = (k: number): PoseDef => ({
  ...KNEEL_LEGS, spine: [36, 0, 0], neck: [-2, 0, 0], head: [6, 0, 0],
  ikL: { hand: [0.15, 0.22 + 0.13 * k, 0.4], pole: [0.7, 0.5, 0.0], rot: [-20, 0, 0] },
  ikR: { hand: [-0.15, 0.22 + 0.13 * k, 0.4], pole: [-0.7, 0.5, 0.0], rot: [-20, 0, 0] },
});

/** knocking on a door: three knocks per `period` s, fist at the door (door plane at z ≈ 0.38) */
export const knock = (period = 1.3): PoseFn => (t: number) => {
  const ph = ((t % period) + period) % period, n = Math.floor(ph / 0.22);
  const k = n < 3 ? Math.sin((Math.PI * (ph - n * 0.22)) / 0.22) : 0;
  return { ...arm0, ...feet, spine: [2, 10, 0], head: [0, -6, 0], ikR: { hand: [-0.3, 1.04, 0.24 + 0.05 * Math.max(0, k)], pole: [-0.8, 0.3, -0.4], rot: [0, 0, -80] } };
};

export const MONA_POSES = {
  /** both hands on the sides of the framed painting, lifting it off its hooks (painting centre MONA_REACH.painting) */
  liftPainting: {
    ...feet, spine: [-5, 0, 0], neck: [3, 0, 0], head: [9, 0, 0],
    ikL: { hand: [0.205, 0.88, 0.33], pole: [0.7, 0.5, -0.2], rot: [0, 0, 70] },
    ikR: { hand: [-0.205, 0.88, 0.33], pole: [-0.7, 0.5, -0.2], rot: [0, 0, -70] },
  },
  /** carrying the framed painting in front, lower (walking away from the wall, or the dealer examining it) */
  holdPainting: {
    ...feet, spine: [2, 0, 0], neck: [4, 0, 0], head: [12, 0, 0],
    ikL: { hand: [0.205, 0.8, 0.3], pole: [0.7, 0.3, -0.2], rot: [0, 0, 70] },
    ikR: { hand: [-0.205, 0.8, 0.3], pole: [-0.7, 0.3, -0.2], rot: [0, 0, -70] },
  },
  /** the painting hidden under the smock (HiddenPainting prop): left forearm under it, right hand holding the coat */
  carryHidden: {
    ...arm0, spine: [3, 0, 0], head: [-2, 0, 0],
    ikL: { hand: [-0.05, 0.6, 0.215], pole: [0.7, 0.1, 0.3], rot: [0, 40, 80] },
    ikR: { hand: [0.03, 0.8, 0.22], pole: [-0.7, 0.2, 0.2], rot: [0, -30, -70] },
  },
  /** right hand on a door handle (MONA_REACH.handle); use tryDoor for the rattle */
  openDoor: {
    ...arm0, ...feet, spine: [2, -10, 0], head: [0, 6, 0],
    ikR: { hand: [-0.12, 0.72, 0.3], pole: [-0.7, 0.4, -0.3], rot: [0, 0, -60] },
  },
  /** rattling a locked handle (t in s); looks fine with carryHidden on the left arm */
  tryDoor: ((t: number) => ({
    ...arm0, ...feet, spine: [5, -8, 0], head: [0, 6, 0],
    ikR: { hand: [-0.12, 0.72 - 0.018 * Math.abs(Math.sin(2 * Math.PI * 2.6 * t)), 0.34 + 0.008 * Math.sin(2 * Math.PI * 5.2 * t)], pole: [-0.7, 0.4, -0.3], rot: [0, 0, -60] },
  })) as PoseFn,
  /** alone on the edge of a bed / chair (seat SIT_LOG_SEAT), slumped, hands clasped between the knees, head down */
  sitAlone: {
    ...SIT_LEGS, spine: [24, 0, 0], neck: [10, 0, 0], head: [12, 0, 0],
    ikL: { hand: [0.035, 0.36, 0.25], pole: [0.6, 0.4, 0.1], rot: [0, -30, 0] },
    ikR: { hand: [-0.035, 0.36, 0.25], pole: [-0.6, 0.4, 0.1], rot: [0, 30, 0] },
  },
  /** questioned on a chair: upright, hands flat on the thighs, chin up toward the standing questioner */
  sitUpright: {
    ...SIT_LEGS, spine: [-1, 0, 0], neck: [-2, 0, 0], head: [-6, 0, 0],
    ikL: { hand: [0.12, 0.37, 0.21], pole: [0.7, 0.6, -0.3], rot: [-75, 0, 0] },
    ikR: { hand: [-0.12, 0.37, 0.21], pole: [-0.7, 0.6, -0.3], rot: [-75, 0, 0] },
  },
  /** kneeling at the open trunk, lifting the false bottom (see openTrunk(k) for the motion) */
  openTrunk: openTrunk(1),
  /** frozen in shock: half-raised arms, leaning back (the painter at the empty wall; palette / brush still in hand) */
  shocked: {
    ...feet, spine: [-8, 0, 0], neck: [-3, 0, 0], head: [-3, 0, 0],
    ikL: { hand: [0.26, 0.8, 0.2], pole: [0.8, 0.2, -0.3], rot: [0, 0, 30] },
    ikR: { hand: [-0.26, 0.83, 0.21], pole: [-0.8, 0.2, -0.3], rot: [0, 0, -30] },
  },
  /** painting at an easel: brush forward in the right hand, palette held low in the left */
  paint: {
    ...feet, spine: [3, 8, 0], neck: [0, -4, 0], head: [2, -4, 0],
    ikL: { hand: [0.2, 0.68, 0.17], pole: [0.8, 0.2, -0.3], rot: [-60, 0, 0] },
    ikR: { hand: [-0.1, 0.9, 0.35], pole: [-0.8, 0.2, -0.3], rot: [0, 0, -40] },
  },
  /** filming with a phone held up at the side of the head (Phone prop on the right hand): toy arms cannot lift it
   *  over the big head, so it is held out to the side, where it reads from behind as well */
  phoneUp: {
    ...feet, shL: [2, 0, 7], elL: -12, spine: [-3, -4, 0], neck: [-2, -3, 0], head: [-5, -6, 0],
    ikR: { hand: [-0.36, 1.18, 0.1], pole: [-0.9, 0.4, -0.5], rot: [0, 0, 0] },
  },
  /** the same with the left hand */
  phoneUpL: {
    ...feet, shR: [2, 0, -7], elR: -12, spine: [-3, 4, 0], neck: [-2, 3, 0], head: [-5, 6, 0],
    ikL: { hand: [0.36, 1.18, 0.1], pole: [0.9, 0.4, -0.5], rot: [0, 0, 0] },
  },
  /** a 1911 parasol over the right shoulder (Parasol prop on the right hand) */
  parasol: { ...arm0, ...feet, ikR: { hand: [-0.12, 0.76, 0.18], pole: [-0.7, 0.3, -0.2], rot: [0, 0, 0] } },
  /** a museum visitor: hands clasped behind the back */
  handsBack: {
    ...feet, spine: [-3, 0, 0], head: [-3, 0, 0],
    ikL: { hand: [0.035, 0.57, -0.19], pole: [0.6, 0.7, -0.6], rot: [0, 0, 0] },
    ikR: { hand: [-0.035, 0.57, -0.19], pole: [-0.6, 0.7, -0.6], rot: [0, 0, 0] },
  },
  /** carrying a wrapped painting upright against the chest (Leonardo's helpers) */
  carryBundle: {
    ...feet, spine: [-4, 0, 0], head: [-2, 0, 0],
    ikL: { hand: [0.17, 0.72, 0.24], pole: [0.8, 0.3, -0.2], rot: [0, 0, 60] },
    ikR: { hand: [-0.17, 0.72, 0.24], pole: [-0.8, 0.3, -0.2], rot: [0, 0, -60] },
  },
  /** a walking staff in the right hand (Staff prop) */
  staff: { ...arm0, ...feet, ikR: { hand: [-0.25, 0.76, 0.17], pole: [-0.8, 0.3, -0.3], rot: [0, 0, 0] } },
  /** pointing ahead with the right arm (inspector) */
  point: { ...arm0, ...feet, spine: [0, 10, 0], head: [0, -8, 0], ikR: { hand: [-0.36, 0.95, 0.22], pole: [-0.8, 0.1, -0.4], rot: [0, 0, -80] } },
  /** a bag hanging from the straight left arm (ToolBag prop) */
  carryBag: { ...arm0, ...feet, shL: [2, 0, 11], elL: -5 },
  /** hands on the hips, chest out (proud) */
  handsOnHips: {
    ...feet, spine: [-5, 0, 0], neck: [-2, 0, 0], head: [-6, 0, 0],
    ikL: { hand: [0.25, 0.58, 0.03], pole: [0.8, 0.7, -0.6], rot: [0, 0, 20] },
    ikR: { hand: [-0.25, 0.58, 0.03], pole: [-0.8, 0.7, -0.6], rot: [0, 0, -20] },
  },
  /** caught: head and shoulders down, arms hanging */
  headDown: { shL: [4, 0, 4], shR: [4, 0, -4], elL: -6, elR: -6, ...feet, spine: [9, 0, 0], neck: [9, 0, 0], head: [12, 0, 0] },
  /** reading a newspaper / paper order held in both hands (like rig readPaper, a little wider) */
  readWide: {
    ...arm0, ...feet, spine: [3, 0, 0], neck: [6, 0, 0], head: [12, 0, 0],
    ikL: { hand: [0.2, 0.74, 0.31], pole: [0.6, 0.4, -0.2], rot: [0, 0, 0] },
    ikR: { hand: [-0.2, 0.74, 0.31], pole: [-0.6, 0.4, -0.2], rot: [0, 0, 0] },
  },
} satisfies Record<string, PoseDef | PoseFn>;
export type MonaPoseName = keyof typeof MONA_POSES;

/** forward speed of walkCareful (shorter stride than rig WALK) */
export const WALK_CAREFUL_SPEED = WALK.speed * (18 / 22);
/** a slower, careful walk (the thief leaving the museum): same cycle as rig WALK, shorter arm swing, head steady */
export const walkCareful: PoseFn = (t: number) => {
  const p = (2 * Math.PI * t) / WALK.period, S = Math.sin;
  const hl = -18 * S(p), hr = 18 * S(p);
  const kl = 6 + 36 * Math.max(0, Math.cos(p)) ** 1.6, kr = 6 + 36 * Math.max(0, -Math.cos(p)) ** 1.6;
  return {
    root: [0, -0.01 + 0.01 * Math.cos(2 * p), 0], pelvis: [0, 4 * S(p), 1.5 * Math.cos(2 * p)],
    spine: [3, -5 * S(p), 0], neck: [0, 2 * S(p), 0], head: [-1, 3 * S(p), 0],
    hipL: [hl, 0, 2], knL: kl, ftL: -0.55 * (hl + kl) + 6, hipR: [hr, 0, -2], knR: kr, ftR: -0.55 * (hr + kr) + 6,
    shL: [10 * S(p), 0, 7], elL: -16, shR: [-10 * S(p), 0, -7], elR: -16,
  };
};
