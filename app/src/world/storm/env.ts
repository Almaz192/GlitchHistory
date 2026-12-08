// Storm kit: timing envelopes, palettes and small shared helpers (no React). See index.ts for the whole kit.
import * as THREE from "three";
import type { Kick } from "../../engine/camera";
import type { V3 } from "../util";

export type { V3 };
export const FPS = 30;

/** far plane every storm component needs (ridges reach ~16 km, the sky dome sits just inside the far plane) */
export const STORM_FAR = 40000;
/** raise the camera far plane to at least `far` (DURING render; never lowers it, keeps near) */
export function ensureFar(cam: THREE.Camera, far = STORM_FAR) {
  const c = cam as THREE.PerspectiveCamera;
  if (c.isPerspectiveCamera && c.far < far) { c.far = far; c.updateProjectionMatrix(); }
}

// ---------------------------------------------------------------- strike timing
/** Brightness envelope of one strike landing on frame `at`, 0..1 (deterministic per frame):
 *  at-2, at-1: the faint stepped leader (0.12, 0.3); at, at+1, at+2: the peak with one small re-strike (1, 0.72, 0.95);
 *  then afterglow decaying to 0 by ~at+14. Never a run of full-white frames: drive lights / grade from it, not a fill. */
export function strikeEnv(f: number, at: number): number {
  const d = Math.round(f) - at;
  if (d < -2 || d > 16) return 0;
  if (d === -2) return 0.12;
  if (d === -1) return 0.3;
  if (d === 0) return 1;
  if (d === 1) return 0.72;
  if (d === 2) return 0.95;
  return 0.55 * Math.exp(-(d - 3) / 3.6) * (1 - Math.max(0, d - 13) / 4);
}
/** several strikes: the max of their envelopes */
export const strikesEnv = (f: number, ats: number[]) => ats.reduce((m, a) => Math.max(m, strikeEnv(f, a)), 0);
/** the bolt's own visibility: leader progress (fraction of the path drawn, 0..1) and channel brightness */
export function boltState(f: number, at: number): { prog: number; I: number; branchI: number } {
  const d = Math.round(f) - at;
  if (d < -2 || d > 13) return { prog: 0, I: 0, branchI: 0 };
  if (d === -2) return { prog: 0.42, I: 0.28, branchI: 0.5 };
  if (d === -1) return { prog: 0.8, I: 0.4, branchI: 0.7 };
  const e = strikeEnv(f, at);
  return { prog: 1, I: d <= 2 ? e : 0.9 * e, branchI: d <= 2 ? 1 : Math.max(0, 1 - (d - 2) / 4) };
}
/** a light camera jolt for a strike (engine Kick list for Shot.kicks): one soft kick on the peak frame */
export const strikeKick = (at: number, strength = 0.55): Kick[] => [[at, strength]];

// ---------------------------------------------------------------- palettes (on-screen sRGB targets)
export type Tint = "day" | "dusk" | "sunset" | "night";
export type StormPalette = {
  zen: string; hor: string; haze: string;           // sky gradient + the haze at / below the horizon
  cloudDark: string; cloudLit: string; cloudMid: string; // storm deck: bellies, lit rims, body
  glow: string; glowI: number; glowDir: V3;         // sun / afterglow behind the clouds (direction toward it)
  ridgeNear: string; ridgeFar: string; forest: string; valleyFog: string; // BlueRidge
  light: string; lightI: number; lightDir: V3;      // suggested key (dim sun through the deck)
  hemiSky: string; hemiGround: string; hemiI: number;
  flash: string;                                    // lightning light colour
  rain: string;
};
const N = (x: number, y: number, z: number): V3 => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; };
export const PALETTES: Record<Tint, StormPalette> = {
  // summer thunderstorm by day: slate-blue deck, pale silver horizon, blue ridges
  day: {
    zen: "#2a3342", hor: "#9eabbb", haze: "#93a4b7", cloudDark: "#222a36", cloudLit: "#b4bfcc", cloudMid: "#47525f",
    glow: "#fff2d8", glowI: 0.25, glowDir: N(0.4, 0.35, -1),
    ridgeNear: "#33504c", ridgeFar: "#8ea4be", forest: "#3d5e3e", valleyFog: "#a3b2c2",
    light: "#e6ecf4", lightI: 1.6, lightDir: N(0.5, 0.8, 0.3), hemiSky: "#b4c0d0", hemiGround: "#4a5040", hemiI: 1.25,
    flash: "#cfe0ff", rain: "#b6c2d0",
  },
  // spring dusk storm (1942): violet-blue deck, a faint warm band low on the horizon
  dusk: {
    zen: "#1f2438", hor: "#8a7f98", haze: "#6e7690", cloudDark: "#1c2132", cloudLit: "#9c93b0", cloudMid: "#3a3f58",
    glow: "#ffad7a", glowI: 0.55, glowDir: N(-0.6, 0.06, -1),
    ridgeNear: "#212d3a", ridgeFar: "#5f6a88", forest: "#25362e", valleyFog: "#6b7290",
    light: "#b7b9d8", lightI: 0.8, lightDir: N(-0.5, 0.35, -0.6), hemiSky: "#7a80a2", hemiGround: "#2a2c32", hemiI: 0.95,
    flash: "#d6e2ff", rain: "#8f97ae",
  },
  // sunset storm (10a): dark deck with orange-pink bellies, a gold band under it, purple ridges
  sunset: {
    zen: "#2c2a44", hor: "#f0a46c", haze: "#c98a7e", cloudDark: "#2e2a40", cloudLit: "#ffbf86", cloudMid: "#5e4658",
    glow: "#ff9a52", glowI: 1.2, glowDir: N(-0.35, 0.05, -1),
    ridgeNear: "#2c2a3c", ridgeFar: "#9a7f9c", forest: "#2e3a30", valleyFog: "#c28c8c",
    light: "#ffb27a", lightI: 1.6, lightDir: N(-0.35, 0.12, -1), hemiSky: "#a88aa8", hemiGround: "#3a2c30", hemiI: 0.75,
    flash: "#e2e6ff", rain: "#b89aa4",
  },
  // night storm: almost black deck, lit only by the flashes
  night: {
    zen: "#0d1220", hor: "#2c344c", haze: "#262e44", cloudDark: "#0c1019", cloudLit: "#4a5470", cloudMid: "#1a2032",
    glow: "#6070a0", glowI: 0.1, glowDir: N(0, 0.3, -1),
    ridgeNear: "#10161f", ridgeFar: "#2c3650", forest: "#121a16", valleyFog: "#283048",
    light: "#8090c0", lightI: 0.25, lightDir: N(0.3, 0.8, 0.2), hemiSky: "#2c3450", hemiGround: "#0c0e12", hemiI: 0.45,
    flash: "#d0dcff", rain: "#6a7490",
  },
};
export const paletteOf = (t: Tint | StormPalette): StormPalette => (typeof t === "string" ? PALETTES[t] : t);

/** sRGB hex -> linear THREE.Vector3 (for shader uniforms that are later untoned) */
export const lin3 = (hex: string, out = new THREE.Vector3()) => { const c = new THREE.Color(hex); return out.set(c.r, c.g, c.b); };

/** deterministic 0..1 stream (mulberry32), same as world/util rng */
export const srng = (seed: number) => {
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
