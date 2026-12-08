// Cast presets for video 01. Uniforms carry NO insignia, badges or flags. Colours: head = identity (saturated);
// clothes muted so heads always read first. Age / wear are props on <Person> (the hero's wear follows his age).
import type { PersonSpec } from "./spec";

const KHAKI = "#968c5c", KHAKI_D = "#857c50", WRAPS = "#8a8158", LEATHER = "#6b4a2e", WEB = "#7a6c47";
const soldier = (id: string, head: string, extra: Partial<PersonSpec> = {}): PersonSpec => ({
  id, head,
  face: { stubble: 0.6 },
  hair: { kind: "crop", color: "#2a1f19" },
  hat: { kind: "fieldCap", color: KHAKI, band: KHAKI_D, flaps: true },
  top: { kind: "uniform", color: KHAKI, sleeves: "rolled", pockets: true, collar: true },
  bottom: { kind: "trousers", color: KHAKI_D, wraps: WRAPS },
  shoes: { kind: "boots", color: "#5a3d26" },
  belt: LEATHER, pouches: "#6e4e30", strap: WEB, satchel: "#8b7d50", canteen: "#5f6b45",
  rifle: "back",
  ...extra,
});

/** the hero: mustard head, freckles. age 0 = 1944 (22, clean uniform); age 1 = 1974 (grey, hollow, ragged) */
export const HERO: PersonSpec = soldier("hero", "#e4b23a", {
  headOld: "#c9ad6a", face: { freckles: 1, stubble: 1 }, brow: "#2b1e17", browOld: "#c3bdb2",
  hair: { kind: "crop", color: "#2a1f19", colorOld: "#aaa59c" }, wearWithAge: true, seed: 101,
});
export const HERO_OLD: PersonSpec = { ...HERO, id: "heroOld", age: 1 };

/** the commander, 1944: blue head, brush moustache, heavy brows (his face must be recognisable in 1974) */
export const OFFICER: PersonSpec = {
  id: "officer", head: "#b5875a", headOld: "#d6c3a6", headShape: "egg",
  face: { moustache: "brush", browW: 1.4, browLen: 1.1, eyeScale: 0.93, stubble: 0 },
  brow: "#1f1712", browOld: "#d6d1c8",
  hair: { kind: "crop", color: "#1f1712", colorOld: "#cfcac2" },
  hat: { kind: "officerCap", color: "#7d784c", band: "#5b5636", peak: "#2a2420" },
  top: { kind: "uniform", color: "#878152", sleeves: "long", pockets: true, collar: true },
  bottom: { kind: "trousers", color: "#7c7650" },
  shoes: { kind: "boots", color: "#33261c" },
  belt: "#4b3323", strap: "#4b3323", seed: 202,
};
/** the same man in 1974: paler head, grey brows and moustache, civilian coat, his old army cap, a book in the pocket */
export const OFFICER_OLD: PersonSpec = {
  ...OFFICER, id: "officerOld", age: 1,
  hat: { kind: "officerCap", color: "#6c6850", band: "#524e3c", peak: "#2e2a26" },
  top: { kind: "coat", color: "#6b635a", sleeves: "long", inner: "#d9d3c5", buttons: "#2c2622" },
  bottom: { kind: "trousers", color: "#4a4743" },
  shoes: { kind: "shoes", color: "#2a2522" },
  belt: undefined, strap: undefined, book: "#7a2e26",
};

/** the young traveller, 1974: orange head, long hair + headband, 70s print shirt, flares, backpack, flashlight */
export const TRAVELER: PersonSpec = {
  id: "traveler", head: "#f2883a", face: { eyeScale: 1.04, blush: 0.12 },
  hair: { kind: "long", color: "#2b211b" },
  hat: { kind: "headband", color: "#2c8a86", band: "#2c8a86" },
  top: { kind: "shirt", color: "#f1e3c4", sleeves: "rolled", pattern: "seventies", collar: true, buttons: "#6b4a2e" },
  bottom: { kind: "flares", color: "#4a6a9c" },
  shoes: { kind: "sneakers", color: "#3e64a8", sole: "#f1ede4" },
  belt: "#5e4029", backpack: "#b4472f", bedroll: "#4f6a3e", flashlight: true, seed: 303,
};

/** his three men (1944 uniforms) */
export const COMPANIONS: PersonSpec[] = [
  soldier("compGreen", "#c9a27a", { headShape: "egg", seed: 401 }),
  soldier("compPink", "#e3b08a", { headShape: "wide", build: 1.08, seed: 402 }),
  soldier("compPurple", "#9c7350", { height: 1.03, build: 0.94, seed: 403 }),
];

/** villagers: far away / as absence props only */
export const VILLAGERS: PersonSpec[] = [
  { id: "villTeal", head: "#8a5f3c", hat: { kind: "salakot", color: "#c9a764" }, top: { kind: "tee", color: "#e2d9c2", sleeves: "short" }, bottom: { kind: "shorts", color: "#6c5a45" }, shoes: { kind: "sandals", color: "#5a4030" }, seed: 501 },
  { id: "villCoral", head: "#d49a6a", hair: { kind: "crop", color: "#231a15" }, top: { kind: "shirt", color: "#5c7fa6", sleeves: "short", collar: true }, bottom: { kind: "trousers", color: "#3f4a5c" }, shoes: { kind: "sandals", color: "#4a3426" }, seed: 502 },
  { id: "villLime", head: "#c8ad86", headShape: "egg", hat: { kind: "salakot", color: "#b99556" }, top: { kind: "tee", color: "#a8563a", sleeves: "short" }, bottom: { kind: "shorts", color: "#4e5a3c" }, shoes: { kind: "sandals", color: "#5a4030" }, seed: 503 },
];

export const CAST = { HERO, HERO_OLD, OFFICER, OFFICER_OLD, TRAVELER, COMPANIONS, VILLAGERS };
