// Cast3D character spec: what a person is made of (colours, clothes, props, identity). Colours are sRGB hex.
import * as THREE from "three";
import type { FaceIdentity } from "./face";
import type { Face2Identity } from "./face2";
import type { HairKind, HeadShape } from "./parts";

export type HatKind = "fieldCap" | "officerCap" | "headband" | "salakot"
  // video 02 (parts_mona.ts): 1911 flat cap, painter's beret, gendarme kepi, bowler, straw boater, wide 1911 lady's hat,
  // Renaissance soft cap, modern baseball cap, full motorbike helmet with a dark visor (faceless)
  | "flatCap" | "beret" | "kepi" | "bowler" | "boater" | "ladyHat" | "renCap" | "ballCap" | "moto"
  // video 04: park ranger campaign hat (flat stiff wide brim, tall crown with four pinched dents, leather band)
  | "campaign";
export type PersonSpec = {
  id: string;
  head: string;                 // head + skin colour (saturated, matte)
  headOld?: string;             // head colour at age 1 (default: greyed / desaturated head)
  headShape?: HeadShape;
  face?: FaceIdentity & { stubble?: number };   // identity offsets; stubble = how much grows by age 1 (default 0.8)
  brow?: string; browOld?: string;
  hair?: { kind: HairKind; color: string; colorOld?: string };
  hat?: { kind: HatKind; color: string; band?: string; peak?: string; flaps?: boolean; straw?: boolean };   // straw: woven straw surface (video 04 campaign hat)
  // video 02 tops (skirts follow the thighs, see skirt.tsx): smock = knee-length work coat, jacket = 1910s suit jacket
  // (lapels, shirt + tie), tunic = Renaissance belted tunic, robe = floor-length robe, dress = blouse + long skirt
  // (skirt colour = bottom.color). pattern: stripes (Breton), paint (painter's dabs). tie = tie colour (jacket, smock).
  top: { kind: "uniform" | "shirt" | "tee" | "coat" | "smock" | "jacket" | "tunic" | "robe" | "dress"; color: string; sleeves: "short" | "rolled" | "long"; pattern?: "seventies" | "stripes" | "paint"; pockets?: boolean; collar?: boolean; inner?: string; buttons?: string; tie?: string; trim?: string };
  bottom: { kind: "trousers" | "shorts" | "flares"; color: string; wraps?: string };
  shoes: { kind: "boots" | "shoes" | "sneakers" | "sandals"; color: string; sole?: string; sock?: string };
  belt?: string; pouches?: string; strap?: string; satchel?: string; canteen?: string;
  backpack?: string; bedroll?: string; glasses?: string; book?: string;
  rifle?: "back" | "hands" | "ground";  // default rifle placement (Person prop `rifle` overrides)
  // video 02 additions (all optional; a spec without them renders exactly as before)
  beard?: { kind: "full" | "long" | "goatee"; color: string; colorOld?: string };   // 3D beard (parts_mona.ts)
  overalls?: string;            // bib + braces over the top (trousers take bottom.color)
  vest?: string;                // hi-vis vest colour (reflective stripes added)
  faceless?: boolean;           // no painted face (silhouettes, helmets)
  flashlight?: boolean;
  build?: number;               // 1 = normal; 0.92 slim, 1.08 stocky
  height?: number;              // overall scale (1 = 1.65 m)
  age?: number;                 // 0..1 default age
  wear?: number;                // 0..1 clothes wear (fade, patches, holes, ragged hems)
  wearWithAge?: boolean;        // wear follows age (the hero)
  seed?: number;
  // video 04: face style v2 (face2.ts: big painted eyes, large mimicry, tears, soot). Absent = the v1 face (face.ts).
  faceStyle?: "v2";
  face2?: Face2Identity;
};

// ---------------------------------------------------------------- colour helpers (sRGB hex in, hex out)
const C = new THREE.Color(), D = new THREE.Color(), hsl = { h: 0, s: 0, l: 0 };
/** linear-light mix of two colours */
export const mixHex = (a: string, b: string, t: number) => `#${C.set(a).lerp(D.set(b), THREE.MathUtils.clamp(t, 0, 1)).getHexString()}`;
/** scale saturation and shift lightness (HSL) */
export const tone = (hex: string, sat: number, light = 0) => {
  C.set(hex).getHSL(hsl);
  C.setHSL(hsl.h, THREE.MathUtils.clamp(hsl.s * sat, 0, 1), THREE.MathUtils.clamp(hsl.l + light, 0, 1));
  return `#${C.getHexString()}`;
};
export const shade = (hex: string, k: number) => `#${C.set(hex).multiplyScalar(k).getHexString()}`;
/** default aged head: much less saturated, a little darker and warmer-grey */
export const agedHead = (hex: string) => mixHex(tone(hex, 0.45, -0.06), "#9c9384", 0.25);
/** sun-faded cloth */
export const faded = (hex: string, w: number) => mixHex(hex, tone(hex, 0.5, 0.1), w * 0.8);
export const hashId = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) % 100000; };
