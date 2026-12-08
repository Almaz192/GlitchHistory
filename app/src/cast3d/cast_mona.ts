// Cast presets for video 02 "The Theft That Made the Mona Lisa Famous". Owner's rules (DECISIONS.md): toy-like round
// single-colour heads in beige / ochre / brown tones only (no bright heads), people told apart by head shape, hats,
// hair, moustaches, beards and clothes; no insignia, badges or flags. The hero's name is never written anywhere before
// the last line of the video: he is THIEF here. Generic period people only (no likeness of real persons).
import type { PersonSpec } from "./spec";
import type { Face } from "./face";

// ---------------------------------------------------------------- expressions (pass as <Person expr={MONA_EXPRS.nervous}>)
export const MONA_EXPRS = {
  /** eyes wide, inner brows up, small tight wavering mouth */
  nervous: { eyeW: 1.04, eyeH: 1.08, lidT: 0.02, lidB: 0.06, hl: 1.05, browY: 0.05, browTilt: -0.48, browArch: 0.12, mouthC: -0.14, mouthW: 0.48, mouthWob: 0.55, mouthTilt: 0.06 },
  /** calm, innocent: soft open eyes, raised relaxed brows, a small polite smile */
  innocent: { eyeW: 1.03, eyeH: 1.06, lidT: 0.1, lidB: 0.1, lidBC: 0.4, browY: 0.045, browTilt: -0.18, browArch: 0.5, mouthC: 0.22, mouthW: 0.54, blush: 0.08 },
  /** quiet pride: heavy lids, slight smile, chin up (pair with a raised look) */
  proud: { lidT: 0.3, lidTilt: -0.08, lidB: 0.14, lidBC: 0.35, browY: 0.03, browTilt: 0.0, browArch: 0.3, mouthC: 0.3, mouthW: 0.72, blush: 0.2 },
  /** caught: wide eyes, brows up and together, mouth a little open, sinking */
  caught: { eyeW: 1.08, eyeH: 1.14, lidT: 0.0, hl: 0.92, browY: 0.07, browTilt: -0.6, browArch: 0.15, mouthO: 0.3, mouthW: 0.42, mouthC: -0.28 },
  /** frozen shock (the painter at the empty wall) */
  shocked: { eyeW: 1.14, eyeH: 1.22, lidT: 0.0, hl: 1.12, browY: 0.1, browTilt: -0.1, browArch: 0.6, mouthO: 0.85, mouthW: 0.3, mouthC: 0 },
  /** concentrating on a careful job (lifting the painting, opening the trunk) */
  focused: { lidT: 0.3, lidB: 0.1, browY: -0.03, browTilt: 0.25, browArch: 0.1, mouthC: -0.05, mouthW: 0.5, mouthT: 1.1 },
  /** tense watchfulness: narrowed eyes, flat mouth (the trap in Florence) */
  wary: { lidT: 0.36, lidB: 0.14, lidTilt: 0.06, asymLid: 0.06, browY: -0.02, browTilt: 0.12, browArch: 0.1, mouthC: -0.06, mouthW: 0.5, mouthTilt: 0.06 },
  /** amazed, delighted crowd face */
  amazed: { eyeW: 1.08, eyeH: 1.12, lidT: 0.0, hl: 1.1, browY: 0.07, browTilt: -0.2, browArch: 0.5, mouthO: 0.4, mouthW: 0.4, mouthC: 0.25, blush: 0.15 },
  /** friendly, helpful (the passing worker) */
  friendly: { lidT: 0.16, lidB: 0.18, lidBC: 0.5, browY: 0.02, browTilt: -0.15, browArch: 0.4, mouthC: 0.45, mouthW: 0.78, blush: 0.25 },
  /** bored, indifferent (visitors walking past before the theft) */
  bored: { lidT: 0.42, lidB: 0.05, browY: -0.01, browTilt: 0.0, browArch: 0.15, mouthC: -0.04, mouthW: 0.55 },
} satisfies Record<string, Partial<Face>>;
export type MonaExpr = keyof typeof MONA_EXPRS;

// ---------------------------------------------------------------- palette (heads: beige / ochre / brown only)
export const MONA_HEADS = ["#e3c19b", "#d4a77c", "#c8996c", "#b98a5e", "#a9774c", "#94673f", "#e8cba8", "#cfa47a", "#bf9168", "#dcb48a", "#8a5f3c", "#c49a72"];
const INK = "#1f1712";

/** THE THIEF (1911): honey-ochre egg head, thick dark moustache, flat cap, white work smock over dark trousers */
export const THIEF: PersonSpec = {
  id: "thief", head: "#d9a25e", headShape: "egg",
  face: { moustache: "thick", browW: 1.25, browLen: 1.05, eyeScale: 0.97, stubble: 0.25 },
  brow: "#1d150f", hair: { kind: "crop", color: "#1d150f" },
  hat: { kind: "flatCap", color: "#4b423a", band: "#3a322b" },
  top: { kind: "smock", color: "#efebe2", sleeves: "long", buttons: "#cfc7b6" },
  bottom: { kind: "trousers", color: "#3a3530" },
  shoes: { kind: "shoes", color: "#2b221c" },
  build: 0.96, seed: 701,
};
/** the same man in street clothes (Paris room, questioned by the police, Florence 1913): brown jacket, no tie */
export const THIEF_STREET: PersonSpec = {
  ...THIEF, id: "thiefStreet",
  top: { kind: "jacket", color: "#5b4a3a", sleeves: "long", inner: "#e4dccb", buttons: "#2e241c" },
  bottom: { kind: "trousers", color: "#3e3832" },
};

/** a passing worker, the plumber who opens the door: wide sandy head, bare-headed, brush moustache, blue overalls, tool bag */
export const WORKER: PersonSpec = {
  id: "worker", head: "#c39467", headShape: "wide",
  face: { moustache: "brush", stubble: 0.55, eyeScale: 1.02 },
  brow: "#3b2a1e", hair: { kind: "crop", color: "#4a3526" },
  top: { kind: "shirt", color: "#d8ccb3", sleeves: "rolled", collar: true, buttons: "#6b5a44" },
  bottom: { kind: "trousers", color: "#4f5f7a" }, overalls: "#4f5f7a",
  shoes: { kind: "boots", color: "#3b2b1f" },
  build: 1.08, seed: 702,
};

/** the painter who finds the empty wall: pale peach head, black beret, goatee, paint-spotted cream smock */
export const PAINTER: PersonSpec = {
  id: "painter", head: "#e4bd93", headShape: "round",
  face: { moustache: "thin", eyeScale: 1.0, browW: 1.1 },
  brow: "#5a4a3e", beard: { kind: "goatee", color: "#5a4a3e" },
  hair: { kind: "crop", color: "#6a5a4c" },
  hat: { kind: "beret", color: "#2a2523", band: "#2a2523" },
  top: { kind: "smock", color: "#e6dcc6", sleeves: "long", pattern: "paint", buttons: "#8a7a62" },
  bottom: { kind: "trousers", color: "#5b5550" },
  shoes: { kind: "shoes", color: "#3a2c22" },
  age: 0.35, seed: 703,
};

/** 1911 French gendarmes / city police: navy tunic and kepi (no badges), curled moustaches */
const gendarme = (id: string, head: string, extra: Partial<PersonSpec> = {}): PersonSpec => ({
  id, head,
  face: { moustache: "curled", stubble: 0.1 }, brow: INK,
  hair: { kind: "crop", color: "#231a14" },
  hat: { kind: "kepi", color: "#2d3242", band: "#1f2330", peak: "#15171c" },
  top: { kind: "uniform", color: "#30364a", sleeves: "long", collar: true, buttons: "#a08a5a" },
  bottom: { kind: "trousers", color: "#2a2f3f" },
  shoes: { kind: "boots", color: "#16130f" },
  belt: "#1d1a18",
  ...extra,
});
export const GENDARMES: PersonSpec[] = [
  gendarme("gendarmeA", "#c4976c", { seed: 711 }),
  gendarme("gendarmeB", "#a67852", { headShape: "wide", build: 1.06, seed: 712, face: { moustache: "thick", stubble: 0.2 } }),
];
/** plain-clothes inspectors: bowler hats, dark overcoats, moustaches (one with spectacles) */
export const INSPECTORS: PersonSpec[] = [
  {
    id: "inspectorA", head: "#cfa47a", headShape: "wide", face: { moustache: "curled", browW: 1.3, stubble: 0.1 }, brow: "#2a1e16",
    hair: { kind: "crop", color: "#2a1e16" }, hat: { kind: "bowler", color: "#24211e", band: "#151311" },
    top: { kind: "coat", color: "#3f3a36", sleeves: "long", inner: "#ddd6c8", buttons: "#1c1916" },
    bottom: { kind: "trousers", color: "#33302d" }, shoes: { kind: "shoes", color: "#1a1714" }, seed: 721,
  },
  {
    id: "inspectorB", head: "#b38960", headShape: "egg", face: { moustache: "brush", eyeScale: 0.95 }, brow: "#3a2c22", glasses: "#2b2420",
    hair: { kind: "crop", color: "#3a2c22" }, hat: { kind: "bowler", color: "#3a3029", band: "#211b16" },
    top: { kind: "coat", color: "#4c4238", sleeves: "long", inner: "#e0d8c8", buttons: "#221c17" },
    bottom: { kind: "trousers", color: "#3a352f" }, shoes: { kind: "shoes", color: "#1f1a16" }, height: 1.03, seed: 722,
  },
];

/** a Belle-Epoque poet (generic): round wide face, bowler, portly in a suit with a dark red tie, clean-shaven */
export const POET: PersonSpec = {
  id: "poet", head: "#e6c29c", headShape: "wide",
  face: { eyeScale: 0.96, mouthW: 0.9, stubble: 0 }, brow: "#4a3626",
  hair: { kind: "crop", color: "#4a3626" },
  hat: { kind: "bowler", color: "#3c3129", band: "#221b15" },
  top: { kind: "jacket", color: "#5d5348", sleeves: "long", tie: "#6e2f2a", inner: "#ece5d6", buttons: "#2a231d" },
  bottom: { kind: "trousers", color: "#4a433b" }, shoes: { kind: "shoes", color: "#221c17" },
  build: 1.12, seed: 731,
};
/** a young artist (generic): warm brown head, dark fringe, big dark eyes, striped shirt, bare-headed */
export const YOUNG_ARTIST: PersonSpec = {
  id: "youngArtist", head: "#a9774c", headShape: "round",
  face: { eyeScale: 1.1, browW: 1.15, stubble: 0 }, brow: "#16110d",
  hair: { kind: "fringe", color: "#16110d" },
  top: { kind: "shirt", color: "#efe7d6", sleeves: "long", pattern: "stripes" },
  bottom: { kind: "trousers", color: "#3f3a33" }, shoes: { kind: "shoes", color: "#2a211a" },
  build: 0.95, height: 0.97, seed: 732,
};

/** Florence 1913: the art dealer (thin moustache, spectacles, brown suit, bowler) */
export const DEALER: PersonSpec = {
  id: "dealer", head: "#c8a07a", headShape: "round",
  face: { moustache: "thin", eyeScale: 0.96 }, brow: "#3a2b20", glasses: "#3a2e24",
  hair: { kind: "crop", color: "#3a2b20" },
  hat: { kind: "bowler", color: "#4a3b2e", band: "#2a2019" },
  top: { kind: "jacket", color: "#6a5a48", sleeves: "long", tie: "#3c4a5a", inner: "#ebe4d4", buttons: "#2b231b" },
  bottom: { kind: "trousers", color: "#4d4338" }, shoes: { kind: "shoes", color: "#2b2119" }, seed: 741,
};
/** ... and the museum director (full greying beard, dark suit, black bowler) */
export const DIRECTOR: PersonSpec = {
  id: "director", head: "#b48d6a", headShape: "egg",
  face: { moustache: "thick", eyeScale: 0.94, browW: 1.2 }, brow: "#5e5046", beard: { kind: "full", color: "#5e5046" },
  hair: { kind: "crop", color: "#5e5046" },
  hat: { kind: "bowler", color: "#22201e", band: "#121110" },
  top: { kind: "jacket", color: "#3a3734", sleeves: "long", tie: "#2a2a2a", inner: "#e9e3d6", buttons: "#1b1a18" },
  bottom: { kind: "trousers", color: "#33312e" }, shoes: { kind: "shoes", color: "#1a1816" },
  age: 0.45, height: 1.03, seed: 742,
};

/** Leonardo, old (1516): pale head, long white beard and hair, soft dark cap, long red-brown robe with a dark collar */
export const LEONARDO: PersonSpec = {
  id: "leonardo", head: "#e2c7a4", headOld: "#dcc6ab", headShape: "egg",
  face: { moustache: "thick", eyeScale: 0.92, browW: 1.3, browLen: 1.15, stubble: 0 },
  brow: "#e6e1d7", browOld: "#e6e1d7",
  beard: { kind: "long", color: "#e9e5dc", colorOld: "#e9e5dc" },
  hair: { kind: "crop", color: "#d2cbbf", colorOld: "#d2cbbf" },
  hat: { kind: "renCap", color: "#3b2f2a", band: "#2d2420" },
  top: { kind: "robe", color: "#6e4a3a", sleeves: "long", trim: "#3a2b22" },
  bottom: { kind: "trousers", color: "#3a302a" }, shoes: { kind: "shoes", color: "#2c241e" },
  age: 0.85, seed: 751,
};
/** his two travelling helpers: belted tunics, hose, soft caps; one with a satchel, one with a pack and bedroll */
export const HELPERS: PersonSpec[] = [
  {
    id: "helperA", head: "#c99b6c", headShape: "round", face: { eyeScale: 1.05 }, brow: "#4a3427",
    hair: { kind: "long", color: "#4a3427" }, hat: { kind: "beret", color: "#5a3e2e", band: "#5a3e2e" },
    top: { kind: "tunic", color: "#7a6a4a", sleeves: "long" }, belt: "#4a3424",
    bottom: { kind: "trousers", color: "#4c4236" }, shoes: { kind: "boots", color: "#4b3a2c" }, satchel: "#6b5238", seed: 752,
  },
  {
    id: "helperB", head: "#9e7452", headShape: "wide", face: { stubble: 0.5 }, brow: "#2a1f18",
    hair: { kind: "crop", color: "#2a1f18" }, hat: { kind: "renCap", color: "#5d5850", band: "#47433d" },
    top: { kind: "tunic", color: "#8a5a3e", sleeves: "long" }, belt: "#3e2c1e",
    bottom: { kind: "trousers", color: "#4a3f35" }, shoes: { kind: "boots", color: "#3e2f24" },
    backpack: "#6b5238", bedroll: "#8a7a5a", build: 1.06, seed: 753,
  },
];

/** 2025: the thieves as dark faceless silhouettes in hi-vis vests and full helmets (no weapons, no violence) */
const thief2025 = (id: string, vest: string, extra: Partial<PersonSpec> = {}): PersonSpec => ({
  id, head: "#35302c", faceless: true,
  hat: { kind: "moto", color: "#1d1e21", band: "#111214" },
  top: { kind: "shirt", color: "#25262a", sleeves: "long", buttons: "#25262a" }, vest,
  bottom: { kind: "trousers", color: "#212227" }, shoes: { kind: "sneakers", color: "#1b1b1d", sole: "#3a3a3c" },
  ...extra,
});
export const THIEVES_2025: PersonSpec[] = [
  thief2025("thief2025A", "#c2b63e", { seed: 761 }),
  thief2025("thief2025B", "#d1873a", { build: 1.06, height: 1.03, seed: 762 }),
];

export const CAST_MONA = { THIEF, THIEF_STREET, WORKER, PAINTER, GENDARMES, INSPECTORS, POET, YOUNG_ARTIST, DEALER, DIRECTOR, LEONARDO, HELPERS, THIEVES_2025 };
