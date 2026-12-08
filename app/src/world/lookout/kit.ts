// GH04 lookout worlds (owner: agent B) — shared kit: maths, the two storm moods (1942 spring dusk on the summit, 1977
// June afternoon at the pond) and their grades, a deciduous Appalachian tree (oak / maple: bent trunk, branches, lumpy
// crown), ground helpers (polar terrain mesh from a height function) and stand-in far ridges + storm sky for when the
// storm kit (world/storm, agent A) is not used.
// Render-safety: geometry / materials are built once per page (memo); per-frame values are written during render.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { tube, lumpGeo } from "../foliage";
import { clamp, fbm, jitter, memo, rng, slim, V3 } from "../util";
import { GH_GRADES, lerpGrade } from "../moods";
import type { GradeParams } from "../../engine/grade";

export { clamp, memo, rng };
export type { V3 };

// ---------------------------------------------------------------- maths
export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const ramp = (f: number, a: number, b: number) => clamp01((f - a) / (b - a));
export const sramp = (f: number, a: number, b: number) => { const t = ramp(f, a, b); return t * t * (3 - 2 * t); };
export const bump = (f: number, a: number, b: number, c: number, d: number) => sramp(f, a, b) * (1 - sramp(f, c, d));
export const mix3 = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const add3 = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const len3 = (a: V3) => Math.hypot(a[0], a[1], a[2]);
export const yawTo = (from: V3, to: V3) => (Math.atan2(to[0] - from[0], to[2] - from[2]) * 180) / Math.PI;

/** a polyline path walked at constant speed: position + heading (deg) at a distance */
export class Path {
  pts: V3[]; cum: number[] = [0];
  constructor(pts: V3[]) {
    this.pts = pts;
    for (let i = 1; i < pts.length; i++) this.cum.push(this.cum[i - 1] + len3([pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]]));
  }
  get length() { return this.cum[this.cum.length - 1]; }
  seg(d: number) { let i = 1; while (i < this.cum.length - 1 && d > this.cum[i]) i++; return i; }
  at(d: number): V3 {
    const x = Math.min(this.length, Math.max(0, d)), i = this.seg(x);
    const k = (x - this.cum[i - 1]) / Math.max(1e-6, this.cum[i] - this.cum[i - 1]);
    return mix3(this.pts[i - 1], this.pts[i], k);
  }
  /** heading (deg) of the segment at d, softly blended into the next one over `blend` m around the corners */
  yaw(d: number, blend = 0.35) {
    const x = Math.min(this.length - 1e-4, Math.max(0, d)), i = this.seg(x);
    const y0 = yawTo(this.pts[i - 1], this.pts[i]);
    if (i + 1 < this.pts.length && this.cum[i] - x < blend) {
      let y1 = yawTo(this.pts[i], this.pts[i + 1]);
      while (y1 - y0 > 180) y1 -= 360; while (y1 - y0 < -180) y1 += 360;
      return lerp(y0, y1, 0.5 * (1 - (this.cum[i] - x) / blend));
    }
    if (i > 1 && x - this.cum[i - 1] < blend) {
      let yp = yawTo(this.pts[i - 2], this.pts[i - 1]);
      while (yp - y0 > 180) yp -= 360; while (yp - y0 < -180) yp += 360;
      return lerp(y0, yp, 0.5 * (1 - (x - this.cum[i - 1]) / blend));
    }
    return y0;
  }
  /** vertical slope of the segment at d (rise / horizontal run) */
  slope(d: number) {
    const i = this.seg(Math.min(this.length - 1e-4, Math.max(0, d))), a = this.pts[i - 1], b = this.pts[i];
    return (b[1] - a[1]) / Math.max(1e-6, Math.hypot(b[0] - a[0], b[2] - a[2]));
  }
}
/** distance along a path for an eased start / stop: constant `speed` m/s between f0 and f1 (soft start over `ease`
 *  frames, soft stop over `ease` frames), clamped to [0, len] */
export function travel(f: number, f0: number, f1: number, len: number, ease = 6) {
  const T = Math.max(1, f1 - f0), e = Math.min(ease, T / 2);
  const v = len / (T - e);                           // so the area under the trapezoid = len
  const t = Math.min(T, Math.max(0, f - f0));
  let d: number;
  if (t < e) d = (v * t * t) / (2 * e);
  else if (t > T - e) { const u = T - t; d = len - (v * u * u) / (2 * e); }
  else d = (v * e) / 2 + v * (t - e);
  return Math.min(len, Math.max(0, d));
}

// ---------------------------------------------------------------- grades
/** grades: dusk warmth mixed with the rain's flatter, cooler curve */
export const TOWER_GRADE: GradeParams = lerpGrade(GH_GRADES.dusk, GH_GRADES.rain, 0.35);
export const POND_GRADE: GradeParams = lerpGrade(GH_GRADES.day, GH_GRADES.rain, 0.3);

// ---------------------------------------------------------------- deciduous trees (oak / maple)
const BARKS = ["#6e6256", "#7a6c5e", "#5e544a", "#86786a"];
const LEAVES_SPRING = ["#7fae4a", "#8cba52", "#6e9e40", "#9cc25e"];
const LEAVES_SUMMER = ["#4f7a34", "#5c8a3a", "#46702e", "#668e40"];
export type TreeGeo = { wood: THREE.BufferGeometry; crown: THREE.BufferGeometry; h: number };
/** an Appalachian hardwood: slightly bent trunk, 4-6 limbs, a crown of 6-9 lumps (white crown, tinted per instance).
 *  `stunt` (0..1) = wind-stunted summit oak (low, wide, leaning). Height ~ 1 (scale per instance). */
export function hardwoodGeo(seed: number, stunt = 0): TreeGeo {
  return memo(`lk-tree-${seed}-${stunt}`, () => {
    const r = rng(seed), wood: THREE.BufferGeometry[] = [], crown: THREE.BufferGeometry[] = [];
    const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    const H = lerp(1, 0.62, stunt), lean = v((r() - 0.5) * 0.12 + stunt * 0.12, 0, (r() - 0.5) * 0.12);
    const bark = jitter(BARKS[Math.floor(r() * BARKS.length)], r, 0.01, 0.04, 0.05);
    const barkCol = (_t: number, a: number, p: THREE.Vector3) => bark.clone().multiplyScalar(0.86 + 0.14 * Math.sin(a * 5 + p.y * 9) + 0.05 * fbm(a, p.y * 4, 2, seed));
    const top = v(lean.x * H * 0.55, H * 0.55, lean.z * H * 0.55);
    wood.push(tube([v(0, -0.05, 0), v(lean.x * 0.2, H * 0.2, lean.z * 0.2), top.clone().multiplyScalar(0.7).add(v((r() - 0.5) * 0.04, 0, (r() - 0.5) * 0.04)), top], (t) => 0.045 * (1 - 0.5 * t) * (1 + 0.5 * Math.exp(-t * 12)), 9, barkCol));
    const nB = 4 + Math.floor(r() * 3), tips: THREE.Vector3[] = [];
    for (let i = 0; i < nB; i++) {
      const a = (i / nB) * Math.PI * 2 + r() * 0.6, out = lerp(0.22, 0.34, r()) * (1 + stunt * 0.4), up = lerp(0.2, 0.36, r()) * H;
      const p0 = top.clone().add(v(0, -r() * 0.12 * H, 0));
      const p2 = p0.clone().add(v(Math.cos(a) * out, up, Math.sin(a) * out));
      const p1 = p0.clone().lerp(p2, 0.5).add(v(0, 0.05, 0));
      wood.push(tube([p0, p1, p2], (t) => 0.022 * (1 - 0.7 * t), 6, barkCol));
      tips.push(p2);
    }
    tips.push(top.clone().add(v(0, 0.3 * H, 0)));
    const white = new THREE.Color("#ffffff");
    tips.forEach((t, i) => {
      const s = (0.2 + r() * 0.08) * (1 + stunt * 0.25);
      const g = lumpGeo(seed * 13 + i, { lump: 0.22, seg: [14, 10], colour: white, under: 0.55, top: white });
      g.scale(s, s * 0.78, s).translate(t.x, t.y + 0.02, t.z);
      crown.push(g);
    });
    // fill lump in the middle so the crown reads solid
    const fill = lumpGeo(seed * 13 + 99, { lump: 0.18, seg: [14, 10], colour: white, under: 0.6, top: white });
    fill.scale(0.3, 0.24, 0.3).translate(top.x, top.y + 0.18 * H, top.z);
    crown.push(fill);
    const m = (gs: THREE.BufferGeometry[]) => mergeGeometries(gs.map(slim), false)!;
    return { wood: m(wood), crown: m(crown), h: H };
  });
}
export const leafPalette = (season: "spring" | "summer") => (season === "spring" ? LEAVES_SPRING : LEAVES_SUMMER);

// ---------------------------------------------------------------- terrain
/** a polar terrain mesh around (cx, cz): rings from r0 to R (denser near the centre), heights from `h`, colours from `c` */
export function polarTerrain(key: string, cx: number, cz: number, R: number, h: (x: number, z: number) => number, c: (x: number, z: number, y: number, slope: number) => THREE.Color, rings = 90, segs = 160, r0 = 0.4) {
  return memo(`lk-terrain-${key}`, () => {
    const pos: number[] = [], col: number[] = [], idx: number[] = [];
    const radius = (i: number) => r0 * Math.pow(R / r0, i / rings);
    // centre vertex
    pos.push(cx, h(cx, cz), cz);
    let cc = c(cx, cz, h(cx, cz), 0); col.push(cc.r, cc.g, cc.b);
    for (let i = 0; i <= rings; i++) {
      const rr = radius(i);
      for (let j = 0; j < segs; j++) {
        const a = (j / segs) * Math.PI * 2, x = cx + Math.cos(a) * rr, z = cz + Math.sin(a) * rr, y = h(x, z);
        const e = Math.max(0.05, rr * 0.02), sl = Math.hypot(h(x + e, z) - y, h(x, z + e) - y) / e;
        pos.push(x, y, z);
        cc = c(x, z, y, sl); col.push(cc.r, cc.g, cc.b);
      }
    }
    for (let j = 0; j < segs; j++) idx.push(0, 1 + ((j + 1) % segs), 1 + j);
    for (let i = 0; i < rings; i++) for (let j = 0; j < segs; j++) {
      const a = 1 + i * segs + j, b = 1 + i * segs + ((j + 1) % segs), c2 = a + segs, d = b + segs;
      idx.push(a, b, c2, b, d, c2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  });
}

