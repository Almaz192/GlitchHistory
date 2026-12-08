// READY
// Cast presets for video 03 "Yamaguchi" (Hiroshima / Nagasaki, August 1945). Owner's rules (DECISIONS.md): toy-like
// round single-colour heads in beige / ochre / brown tones only, people told apart by head shape, hair, hats, glasses,
// moustaches and clothes; 1945 civilian summer wear; NO insignia, badges, uniforms or flags anywhere. The hero's name is
// never written before the last line of the video: he is HERO here.
//
// USE <YamaPerson> (person_yama.tsx, re-exported below) instead of <Person> for every spec in this file: it is a drop-in
// replacement (same props) that adds what these specs need on top of the shared cast: the hero's untucked shirt tail
// (follows the thighs when he walks / sits / falls, flutters with `wind`), the injuries, the boss's waistcoat + tie
// and the clerks' black sleeve covers.
//   <YamaPerson spec={HERO} pose="stand" t={f / 30} expr={YAMA_EXPRS.calm} wind={0.6} windYaw={90} />
//   <YamaPerson spec={HERO_BURNED} injuryK={ramp(f, a, b)} ... />   // the redness / torn sleeve fade in with injuryK
//   <YamaPerson spec={HERO_BANDAGED} ... />                           // bandages: left forearm + hand, left side of the face
// Extra props: injury ("none" | "burned" | "bandaged", overrides the spec), injuryK 0..1 (default 1), wind 0..1,
// windYaw (deg, WORLD direction the wind blows toward: 0 = +z, 90 = +x), plus every <Person> prop (attach still works).
import type { PersonSpec } from "./spec";
import type { Face } from "./face";
import type { PoseDef } from "./rig";

export { YamaPerson } from "./person_yama";
export type { YamaPersonProps, YamaSpec, YamaInjury } from "./person_yama";
import type { YamaSpec } from "./person_yama";

// ---------------------------------------------------------------- expressions (pass as <YamaPerson expr={YAMA_EXPRS.calm}>)
export const YAMA_EXPRS = {
  /** the hook: quiet, steady, a faint closed smile, soft open eyes */
  calm: { lidT: 0.16, lidB: 0.08, lidBC: 0.3, browY: 0.01, browTilt: -0.08, browArch: 0.3, mouthC: 0.12, mouthW: 0.62 },
  /** the hook and the name: calm with open eyes (calm reads sleepy in a close-up) */
  serene: { lidT: 0.07, lidB: 0.02, lidBC: 0.2, browY: 0.015, browTilt: -0.1, browArch: 0.3, mouthC: 0.13, mouthW: 0.6 },
  /** "oh no, my stamp": brows up, eyes wide, small open mouth */
  realize: { eyeW: 1.06, eyeH: 1.1, lidT: 0.02, hl: 1.05, browY: 0.07, browTilt: -0.3, browArch: 0.45, mouthO: 0.32, mouthW: 0.36, mouthC: -0.05 },
  /** the flash: eyes squeezed, brows down hard, mouth tight */
  squint: { shut: 0.82, shutC: -0.2, browY: -0.04, browTilt: 0.5, browArch: 0.0, browW: 1.15, mouthC: -0.25, mouthW: 0.55, mouthT: 1.25 },
  /** in pain (just burned): one eye narrower, inner brows up, mouth pulled down at one side */
  pain: { lidT: 0.42, lidB: 0.18, asymLid: 0.12, lidTilt: -0.15, browY: 0.02, browTilt: -0.55, browArch: 0.05, mouthC: -0.38, mouthW: 0.62, mouthTilt: 0.12, mouthT: 1.15 },
  /** dazed after the blast: wide unfocused eyes (small highlights), slack mouth */
  dazed: { eyeW: 1.04, eyeH: 1.06, lidT: 0.12, hl: 0.55, browY: 0.03, browTilt: -0.12, browArch: 0.15, mouthO: 0.18, mouthW: 0.4, mouthC: -0.08 },
  /** "but he was alive": exhausted relief, heavy lids, a weak smile */
  alive: { lidT: 0.38, lidB: 0.12, lidBC: 0.3, bags: 0.35, browY: 0.02, browTilt: -0.35, browArch: 0.2, mouthC: 0.18, mouthW: 0.6 },
  /** the train home: tired, thinking, looking out of the window */
  pensive: { lidT: 0.34, lidB: 0.08, bags: 0.4, browY: 0.0, browTilt: -0.22, browArch: 0.15, mouthC: -0.08, mouthW: 0.56 },
  /** telling the boss: earnest, open eyes, brows up and together, mouth open mid-word */
  earnest: { eyeW: 1.04, eyeH: 1.06, lidT: 0.04, browY: 0.05, browTilt: -0.4, browArch: 0.25, mouthO: 0.3, mouthW: 0.46, mouthC: -0.05 },
  /** the boss doesn't believe it: one brow up, narrowed eyes, mouth flat and slanted */
  skeptical: { lidT: 0.38, lidB: 0.12, asymLid: 0.1, asymBrow: 0.07, browY: 0.0, browTilt: 0.22, browArch: 0.2, mouthC: -0.1, mouthW: 0.6, mouthTilt: 0.16 },
  /** "you're crazy": a dismissive smirk, lids heavy, mouth curled up at one side */
  smirk: { lidT: 0.34, lidB: 0.16, lidBC: 0.4, asymBrow: 0.05, browY: 0.02, browTilt: 0.05, browArch: 0.35, mouthC: 0.38, mouthW: 0.66, mouthTilt: 0.2 },
  /** the window flashes: shock, wide eyes, mouth open */
  shock: { eyeW: 1.14, eyeH: 1.2, lidT: 0.0, hl: 1.12, browY: 0.1, browTilt: -0.15, browArch: 0.55, mouthO: 0.75, mouthW: 0.32, mouthC: 0 },
  /** a colleague's friendly goodbye smile */
  friendly: { lidT: 0.16, lidB: 0.2, lidBC: 0.5, browY: 0.02, browTilt: -0.15, browArch: 0.4, mouthC: 0.45, mouthW: 0.76, blush: 0.15 },
  /** concentrating at the drawing board */
  focused: { lidT: 0.3, lidB: 0.1, browY: -0.03, browTilt: 0.25, browArch: 0.1, mouthC: -0.05, mouthW: 0.5, mouthT: 1.1 },
} satisfies Record<string, Partial<Face>>;
export type YamaExpr = keyof typeof YAMA_EXPRS;

// ---------------------------------------------------------------- palette (heads: beige / ochre / brown only)
export const YAMA_HEADS = ["#e2b07a", "#c99a6c", "#b68558", "#d4a77c", "#a9774c", "#e3c19b", "#bf9168", "#94673f"];
const INK = "#16110d";
const WHITE_SHIRT = "#f1ede4";

/** THE HERO, a young ship engineer (29): warm honey head, short black hair, strong dark brows, white open-collar
 *  short-sleeve shirt worn out (the tail flutters in the wind), dark work trousers, dark shoes */
export const HERO: YamaSpec = {
  id: "yamaHero", head: "#e2b07a", headShape: "round",
  face: { eyeScale: 1.05, browW: 1.2, browLen: 1.05, stubble: 0.15 },
  brow: INK, hair: { kind: "crop", color: INK, colorOld: "#c9c4bb" },
  top: { kind: "shirt", color: WHITE_SHIRT, sleeves: "short", collar: true, buttons: "#d9d2c2" },
  bottom: { kind: "trousers", color: "#34373d" },
  shoes: { kind: "shoes", color: "#2a221c" },
  build: 0.97, seed: 801,
  yama: { hem: true },
};
/** after the Hiroshima blast: torn left sleeve (a ragged flap), reddened left forearm and left cheek (soft, no gore),
 *  the shirt dusty. Fade it in with <YamaPerson injuryK={0..1}> */
export const HERO_BURNED: YamaSpec = { ...HERO, id: "yamaHeroBurned", wear: 0.22, yama: { hem: true, injury: "burned" } };
/** August 7-9: white bandages round the left forearm and hand, a wrap round the head with a pad over the left cheek;
 *  the torn sleeve is gone (a clean shirt) */
export const HERO_BANDAGED: YamaSpec = { ...HERO, id: "yamaHeroBandaged", wear: 0.08, yama: { hem: true, injury: "bandaged" } };
/** optional: the hero at 93 (grey hair, round glasses, a cardigan-coloured shirt) */
export const HERO_OLD: YamaSpec = {
  ...HERO, id: "yamaHeroOld", age: 0.95, glasses: "#2b2420",
  top: { kind: "shirt", color: "#b9ab92", sleeves: "long", collar: true, buttons: "#6b5d48" },
  bottom: { kind: "trousers", color: "#4a463f" }, yama: { hem: false },
};

/** colleague A (walks to the station with the hero): sandy wide head, flat cap, grey short-sleeve shirt */
export const COLLEAGUE_GREY: YamaSpec = {
  id: "yamaColGrey", head: "#c99a6c", headShape: "wide",
  face: { eyeScale: 0.97, browW: 1.05, stubble: 0.35 }, brow: "#2a1f18",
  hair: { kind: "crop", color: "#231a14" },
  hat: { kind: "flatCap", color: "#55504a", band: "#45403b" },
  top: { kind: "shirt", color: "#9d9b94", sleeves: "short", collar: true, buttons: "#5e5c56" },
  bottom: { kind: "trousers", color: "#3e3a35" }, shoes: { kind: "shoes", color: "#2b231d" },
  belt: "#3a2e24", build: 1.05, seed: 811,
};
/** colleague B: warm brown egg head, dark fringe, light-blue short-sleeve shirt, bare-headed, a little taller */
export const COLLEAGUE_BLUE: YamaSpec = {
  id: "yamaColBlue", head: "#b68558", headShape: "egg",
  face: { eyeScale: 1.02, browW: 1.1, mouthW: 0.95 }, brow: INK,
  hair: { kind: "fringe", color: INK },
  top: { kind: "shirt", color: "#a9c2d6", sleeves: "short", collar: true, buttons: "#6f8496" },
  bottom: { kind: "trousers", color: "#4a453f" }, shoes: { kind: "shoes", color: "#2a211a" },
  belt: "#33281f", height: 1.03, build: 0.95, seed: 812,
};
export const COLLEAGUES: YamaSpec[] = [COLLEAGUE_GREY, COLLEAGUE_BLUE];

/** the Nagasaki boss: older (greying), wide head, brush moustache, round glasses, white shirt, dark waistcoat + tie */
export const BOSS: YamaSpec = {
  id: "yamaBoss", head: "#c9a27e", headShape: "wide", age: 0.45,
  face: { moustache: "brush", browW: 1.35, browLen: 1.1, eyeScale: 0.94, stubble: 0 },
  brow: "#2a221c", browOld: "#cfc9bf", glasses: "#2b2420",
  hair: { kind: "crop", color: "#2a2420", colorOld: "#bdb7ad" },
  top: { kind: "shirt", color: "#ece7dc", sleeves: "long", collar: true, buttons: "#cfc6b4" },
  bottom: { kind: "trousers", color: "#3a3632" }, shoes: { kind: "shoes", color: "#1f1a16" },
  build: 1.1, height: 0.98, seed: 821,
  yama: { waistcoat: "#4b4239", tie: "#5a3330" },
};

/** drawing-office clerks (desks, drawing boards, papers). The two men with black sleeve covers are the period touch. */
export const OFFICE_WORKERS: YamaSpec[] = [
  {
    id: "yamaClerkA", head: "#d4a77c", headShape: "round", face: { eyeScale: 0.95, stubble: 0.2 }, brow: "#2a1f18", glasses: "#2e2722",
    hair: { kind: "crop", color: "#2a1f18" },
    top: { kind: "shirt", color: "#ebe6da", sleeves: "long", collar: true, buttons: "#cfc6b4" },
    bottom: { kind: "trousers", color: "#3c3a37" }, shoes: { kind: "shoes", color: "#221c17" }, belt: "#2e251e",
    seed: 831, yama: { armCovers: "#22211f" },
  },
  {
    id: "yamaClerkB", head: "#a9774c", headShape: "wide", face: { eyeScale: 1.0, browW: 1.2, stubble: 0.4 }, brow: INK,
    hair: { kind: "crop", color: INK },
    top: { kind: "shirt", color: "#d9cdb0", sleeves: "short", collar: true, buttons: "#8f8468" },
    bottom: { kind: "trousers", color: "#4b463e" }, shoes: { kind: "shoes", color: "#2b231d" }, belt: "#3a2e24",
    build: 1.06, seed: 832,
  },
  {
    // a woman clerk: hair in a bun, light blouse, loose dark indigo work trousers (1945 wartime wear)
    id: "yamaClerkC", head: "#e3c19b", headShape: "egg", face: { eyeScale: 1.06, mouthW: 0.85, blush: 0.18 }, brow: "#2a1f18",
    hair: { kind: "bun", color: "#1d1611" },
    top: { kind: "shirt", color: "#ece4d2", sleeves: "long", collar: true, buttons: "#c9bda5" },
    bottom: { kind: "trousers", color: "#4b4a62" }, shoes: { kind: "shoes", color: "#3a2c22" },
    build: 0.9, height: 0.95, seed: 833,
  },
  {
    // an older clerk: greying, thin moustache, sleeve covers
    id: "yamaClerkD", head: "#bf9168", headShape: "egg", age: 0.38, face: { moustache: "thin", eyeScale: 0.95, stubble: 0 }, brow: "#3a2c22",
    hair: { kind: "crop", color: "#3a2c22", colorOld: "#b8b2a8" },
    top: { kind: "shirt", color: "#d6d2c6", sleeves: "long", collar: true, buttons: "#8a8478" },
    bottom: { kind: "trousers", color: "#3f3d3a" }, shoes: { kind: "shoes", color: "#221c17" }, belt: "#2e251e",
    seed: 834, yama: { armCovers: "#2a2826" },
  },
];

// ---------------------------------------------------------------- a few poses (plain PoseDefs; stack with masks)
const feet = { hipL: [0, 0, 3] as [number, number, number], hipR: [0, 0, -3] as [number, number, number] };
export const YAMA_POSES = {
  /** standing calm and upright, arms loose (the hook) */
  standCalm: { ...feet, shL: [1, 0, 6], shR: [1, 0, -6], elL: -9, elR: -9, spine: [-1, 0, 0], head: [-2, 0, 0] },
  /** shielding the eyes from the flash with the right forearm, head turned away a little */
  shieldEyes: {
    ...feet, spine: [6, -6, 0], neck: [4, 0, 0], head: [6, -8, 0], shL: [8, 0, 10], elL: -20,
    ikR: { hand: [0.02, 1.32, 0.3], pole: [-0.8, 0.6, 0.2], rot: [0, 0, -95] },
  },
  /** pressing a name stamp onto a document on a desk in front (stamp in the right hand, desk top at y ≈ 0.62) */
  pressStamp: {
    ...feet, spine: [16, 0, 0], neck: [6, 0, 0], head: [10, 0, 0], shL: [4, 0, 8], elL: -16,
    ikR: { hand: [-0.08, 0.72, 0.36], pole: [-0.7, 0.4, -0.2], rot: [0, 0, 0] },
  },
} satisfies Record<string, PoseDef>;

export const CAST_YAMA = { HERO, HERO_BURNED, HERO_BANDAGED, HERO_OLD, COLLEAGUES, COLLEAGUE_GREY, COLLEAGUE_BLUE, BOSS, OFFICE_WORKERS };
export type { PersonSpec };
