// Canvas textures drawn once per distinct drawing (key) and reused, shared by every canvas of the page (crossfades
// stack two WebGL canvases; three uploads a texture per renderer). Least-recently-used drawings are evicted when the
// pixel budget is exceeded, never one used in the current frame.
import * as THREE from "three";

type Entry = { cv: HTMLCanvasElement; tex: THREE.CanvasTexture; px: number; used: number; tick: number };
const live = new Map<string, Entry>();
const BUDGET = 160e6; // canvas pixels kept (~640 MB of RGBA in CPU memory at worst; GPU copies are mip-mapped)
let total = 0, tick = 0;

const evict = (frame: number) => {
  if (total <= BUDGET) return;
  const old = [...live.entries()].filter(([, e]) => e.used !== frame).sort((a, b) => a[1].tick - b[1].tick);
  for (const [k, e] of old) {
    if (total <= BUDGET * 0.8) break;
    e.tex.dispose(); live.delete(k); total -= e.px;
  }
};

/** the texture for `key`, drawing it with draw(ctx) on a w x h canvas the first time (ctx is pre-scaled by k) */
export function canvasTexture(key: string, w: number, h: number, k: number, frame: number, draw: (g: CanvasRenderingContext2D) => void, mip = true) {
  const full = `${w}x${h}|${key}`;
  let e = live.get(full);
  if (!e) {
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    const g = cv.getContext("2d")!;
    g.setTransform(k, 0, 0, k, 0, 0);
    draw(g);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    if (!mip) { tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter; }
    e = { cv, tex, px: w * h, used: frame, tick: ++tick };
    live.set(full, e);
    total += e.px;
    evict(frame);
  }
  e.used = frame; e.tick = ++tick;
  return e.tex;
}

/** canvas scale tiers (x the design size); pick the smallest that gives >= `over` texels per screen pixel */
const TIERS = [0.25, 0.375, 0.5, 0.75, 1, 1.5, 2, 3, 4, 5];
export function tierFor(designH: number, screenPx: number, over = 1.3, max = 5) {
  const want = (screenPx * over) / designH;
  for (const t of TIERS) if (t >= want && t <= max) return t;
  return Math.min(max, TIERS[TIERS.length - 1]);
}

/** on-screen height in px of something `h` metres tall at distance `d` (vertical fov in degrees) */
export const screenPx = (h: number, d: number, fovDeg: number, pxH: number) =>
  (h / (2 * Math.max(d, 0.05) * Math.tan((fovDeg * Math.PI) / 360))) * pxH;
