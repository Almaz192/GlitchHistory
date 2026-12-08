// The Alps for video 02: one valley running north (-z) from snowy peaks to the French lowland. A deep gorge at z ~ 0
// (the viaduct), a river along the valley floor, the 1913 railway (west tunnel -> curved viaduct -> ledge north along the
// east flank), the 1516 mule road on the east bank, and a chateau hill in the lowland far north.
// Heights are analytic (baseH) then carved by the rail bed (cut / embankment, not under the viaduct, not over the
// tunnel). The mesh is a tensor grid: 4 m spacing around the gorge / rail / road, growing outward (no seams).
// Everything here is plain data + geometry builders (memoised once per page).
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { clamp, fbm, hash2, lerp, memo, rng, smooth, vnoise } from "../util";
import type { V3 } from "./kit";

// ================================================================ valley shape
export const floorY = (z: number) => (z > 0 ? z * 0.05 : z * 0.035);
export const riverX = (z: number) => 25 * Math.sin(z / 420) + 6 * Math.sin(z / 133);
export const valleyW = (z: number) => 70 + (z < -120 ? (-z - 120) * 0.3 : Math.max(0, z - 150) * 0.2);
const ampAt = (z: number) => (z > -1300 ? 1 : Math.exp((z + 1300) / 700));
export const CHATEAU: V3 = [70, 0, -2650];
/** ridged noise 0..1 (sharp crests) */
const ridged = (x: number, z: number) => {
  let v = 0, a = 0.55, f = 1;
  for (let i = 0; i < 4; i++) { const n = 1 - Math.abs(vnoise(x * f, z * f, 40 + i * 7)); v += a * n * n; f *= 2.1; a *= 0.48; }
  return v / 1.05;
};
/** a field of distinct peaks on a jittered 540 m grid (soft max = saddles between them), none inside the valley */
const CELL = 540;
function peakField(x: number, z: number) {
  const ci = Math.floor(x / CELL), cj = Math.floor(z / CELL), K = 70;
  let acc = 0;
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    const i = ci + a, j = cj + b;
    const px = (i + 0.2 + 0.6 * hash2(i, j, 3)) * CELL, pz = (j + 0.2 + 0.6 * hash2(i, j, 4)) * CELL;
    if (pz < -1900 || Math.abs(px - riverX(pz)) - valleyW(pz) < 260) continue;
    const H = (520 + 620 * hash2(i, j, 5)) * ampAt(pz), R = 220 + 120 * hash2(i, j, 6);
    const r = Math.hypot(x - px, z - pz);
    if (r > R * 3.2) continue;
    acc += Math.exp((H * Math.exp(-Math.pow(r / R, 1.3))) / K);
  }
  return acc > 1 ? K * Math.log(acc) : 0;
}
/** natural terrain (no rail carve) */
export function baseH(x: number, z: number) {
  const fl = floorY(z), d = Math.abs(x - riverX(z)), W = valleyW(z), A = ampAt(z);
  let h = fl + (d < W ? 82 * Math.pow(d / W, 1.8) : 82 + 150 * A * (1 - Math.exp(-(d - W) / 140)));
  const rg = ridged(x * 0.0019, z * 0.0019);
  h += A * smooth(W + 40, W + 600, d) * (40 + 90 * rg);
  h += peakField(x, z) * (0.8 + 0.35 * rg) * smooth(W + 60, W + 300, d);
  // lowland north: gentle hills, the chateau mound
  const low = smooth(-1500, -2100, z);
  if (low > 0) {
    h = lerp(h, fl + 10 + 18 * fbm(x * 0.004, z * 0.004, 3, 5), low * smooth(W * 0.4, W * 1.2, d) * 0.85 + low * 0.15);
    const rc = Math.hypot(x - CHATEAU[0], z - CHATEAU[2]);
    h += 34 * Math.exp(-Math.pow(rc / 150, 2)) + 4 * smooth(60, 30, rc);
  }
  h += fbm(x * 0.012, z * 0.012, 3, 9) * 6 * smooth(8, 30, d);
  if (d < 7.5) h -= Math.pow(1 - d / 7.5, 2) * 1.3;   // river bed
  return h;
}

// ================================================================ the railway (1913)
const RAIL_CTRL: [number, number][] = [
  [-250, 75], [-170, 36], [-95, 12], [-25, -6], [32, -36], [64, -88], [76, -150],
];
for (let z = -210; z >= -1250; z -= 90) RAIL_CTRL.push([riverX(z) + valleyW(z) + 9, z]);
export type RailSample = { p: V3; t: V3; s: number };
export const railData = () => memo("jalps-rail", () => {
  const curve = new THREE.CatmullRomCurve3(RAIL_CTRL.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, "centripetal");
  const len = curve.getLength(), n = Math.ceil(len);
  const pts = curve.getSpacedPoints(n);
  // gorge crossing: the sample closest to the river at z ~ 0
  let sG = 0, best = 1e9;
  pts.forEach((p, i) => { const d = Math.abs(p.x - riverX(p.z)) + Math.abs(p.z) * 0.2; if (d < best) { best = d; sG = (i / n) * len; } });
  const railY = (s: number) => 78 - 0.02 * Math.max(0, s - sG);
  const samples: RailSample[] = pts.map((p, i) => {
    const s = (i / n) * len, q = pts[Math.min(n, i + 1)], o = pts[Math.max(0, i - 1)];
    const t = new THREE.Vector3(q.x - o.x, 0, q.z - o.z).normalize();
    return { p: [p.x, railY(s), p.z] as V3, t: [t.x, (railY(s + 1) - railY(s - 1)) / 2, t.z] as V3, s };
  });
  // viaduct: where the natural ground is well below the bed, around the gorge
  let sA = sG, sB = sG;
  while (sA > 0 && baseH(samples[Math.round(sA)].p[0], samples[Math.round(sA)].p[2]) < railY(sA) - 5) sA -= 1;
  while (sB < len - 1 && baseH(samples[Math.round(sB)].p[0], samples[Math.round(sB)].p[2]) < railY(sB) - 5) sB += 1;
  // tunnel: going west from the viaduct, the first point where the ground is 9 m above the bed
  let sP = sA;
  while (sP > 0 && baseH(samples[Math.round(sP)].p[0], samples[Math.round(sP)].p[2]) < railY(sP) + 9) sP -= 1;
  return { samples, len, sG, sA, sB, sP, railY };
});
/** rail centre (top of the rails) + horizontal tangent at arc length s */
export function railAt(s: number): { p: V3; t: V3 } {
  const R = railData(), i = clamp(Math.floor(s), 0, R.samples.length - 2), k = clamp(s - i, 0, 1);
  const a = R.samples[i], b = R.samples[i + 1];
  const p: V3 = [lerp(a.p[0], b.p[0], k), lerp(a.p[1], b.p[1], k), lerp(a.p[2], b.p[2], k)];
  const t: V3 = [lerp(a.t[0], b.t[0], k), lerp(a.t[1], b.t[1], k), lerp(a.t[2], b.t[2], k)];
  const l = Math.hypot(t[0], t[2]) || 1;
  return { p, t: [t[0] / l, t[1], t[2] / l] };
}
export const BED_HALF = 3.4;      // flat formation half-width
export const BED_DROP = 0.62;     // rail top above formation

// nearest rail sample (grid hash over the samples)
const railHash = () => memo("jalps-railhash", () => {
  const C = 40, m = new Map<string, number[]>();
  railData().samples.forEach((s, i) => { const k = `${Math.floor(s.p[0] / C)},${Math.floor(s.p[2] / C)}`; (m.get(k) ?? m.set(k, []).get(k)!).push(i); });
  return { C, m };
});
export function nearestRail(x: number, z: number, maxD = 80): { d: number; i: number } {
  const { C, m } = railHash(), cx = Math.floor(x / C), cz = Math.floor(z / C), rr = Math.ceil(maxD / C);
  let best = maxD * maxD, bi = -1;
  for (let a = -rr; a <= rr; a++) for (let b = -rr; b <= rr; b++) {
    const l = m.get(`${cx + a},${cz + b}`);
    if (!l) continue;
    for (const i of l) { const p = railData().samples[i].p, d = (p[0] - x) ** 2 + (p[2] - z) ** 2; if (d < best) { best = d; bi = i; } }
  }
  return { d: Math.sqrt(best), i: bi };
}
/** terrain with the rail bed carved in (cut slopes, embankments; nothing under the viaduct or over the tunnel) */
export function terrainH(x: number, z: number) {
  const h = baseH(x, z);
  const n = nearestRail(x, z, 70);
  if (n.i < 0) return h;
  const R = railData(), s = R.samples[n.i].s, bed = R.samples[n.i].p[1] - BED_DROP;
  const e = Math.max(0, n.d - BED_HALF), steep = Math.max(0, e - 10) ** 2 * 0.45;
  let out = h;
  const inTunnel = s < R.sP - 2, onBridge = s > R.sA - 1 && s < R.sB + 1;
  if (!inTunnel) out = Math.min(out, bed + e * 2.2 + steep);
  if (!onBridge && !inTunnel) out = Math.max(out, bed - e * 1.5 - steep);
  return out;
}

// ================================================================ the 1516 mule road (east bank, to the chateau)
export const roadData = () => memo("jalps-road", () => {
  const ctrl: THREE.Vector3[] = [];
  for (let z = -380; z >= -2560; z -= 110) {
    const off = 22 + 10 * Math.sin(z / 300) + smooth(-1900, -2400, z) * 40;
    ctrl.push(new THREE.Vector3(riverX(z) + off, 0, z));
  }
  ctrl.push(new THREE.Vector3(CHATEAU[0] + 20, 0, CHATEAU[2] + 60));
  const curve = new THREE.CatmullRomCurve3(ctrl, false, "centripetal");
  const len = curve.getLength(), n = Math.ceil(len / 2);
  const pts = curve.getSpacedPoints(n).map((p) => new THREE.Vector3(p.x, terrainH(p.x, p.z), p.z));
  return { pts, len, step: len / n };
});
/** road point + heading at arc length s (on the ground) */
export function roadAt(s: number): { p: V3; t: V3 } {
  const R = roadData(), f = clamp(s / R.step, 0, R.pts.length - 1.001), i = Math.floor(f), k = f - i;
  const a = R.pts[i], b = R.pts[i + 1];
  const p: V3 = [lerp(a.x, b.x, k), lerp(a.y, b.y, k), lerp(a.z, b.z, k)];
  const d = new THREE.Vector3(b.x - a.x, 0, b.z - a.z).normalize();
  return { p: [p[0], terrainH(p[0], p[2]), p[2]], t: [d.x, 0, d.z] };
}
const nearRoad = (x: number, z: number) => {
  let best = 1e9;
  const pts = roadData().pts;
  for (let i = 0; i < pts.length; i += 3) { const p = pts[i]; const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < best) best = d; }
  return Math.sqrt(best);
};

// ================================================================ terrain mesh
const COL = {
  meadow: new THREE.Color("#7f9e56"), meadow2: new THREE.Color("#9aa85e"), forest: new THREE.Color("#4e6e3c"),
  rock: new THREE.Color("#9a9284"), rock2: new THREE.Color("#6f6a62"), gravel: new THREE.Color("#a49882"),
  field1: new THREE.Color("#a8a862"), field2: new THREE.Color("#8fa058"), field3: new THREE.Color("#c2a868"), cut: new THREE.Color("#9a8a72"),
};
/** one terrain grid: xs / zs samples, heights from hf, painted; `sink` lowers vertices (outer ring under the core) */
function gridGeo(xs: number[], zs: number[], hf: (x: number, z: number) => number, sink?: (x: number, z: number) => number) {
  const nx = xs.length, nz = zs.length, pos = new Float32Array(nx * nz * 3), col = new Float32Array(nx * nz * 3), idx: number[] = [];
  const c = new THREE.Color();
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = xs[i], z = zs[j], h0 = baseH(x, z), h = hf(x, z), k = (j * nx + i) * 3;
    pos[k] = x; pos[k + 1] = h - (sink ? sink(x, z) : 0); pos[k + 2] = z;
    const d = Math.abs(x - riverX(z)), n1 = fbm(x * 0.02, z * 0.02, 3, 2), n2 = vnoise(x * 0.004, z * 0.004, 8);
    c.copy(COL.meadow).lerp(COL.meadow2, clamp(0.5 + n1));
    c.lerp(COL.forest, smooth(0.0, 0.5, n2) * smooth(420, 300, h) * 0.8);
    const low = smooth(-1500, -1900, z);
    if (low > 0) { const cell = Math.floor(x / 70 + 0.5 * Math.floor(z / 55)) * 7 + Math.floor(z / 55) * 13, q = Math.abs(Math.sin(cell * 12.9898) * 43758.5) % 1; c.lerp(q < 0.33 ? COL.field1 : q < 0.66 ? COL.field2 : COL.field3, low * 0.75); }
    c.lerp(COL.gravel, smooth(9, 3, d) * 0.85);
    if (Math.abs(h - h0) > 0.6) c.lerp(COL.cut, clamp(Math.abs(h - h0) / 4) * 0.8);
    col[k] = c.r; col[k + 1] = c.g; col[k + 2] = c.b;
  }
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i, b = a + 1, cc = a + nx, d = cc + 1; idx.push(a, cc, b, b, cc, d); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const nrm = g.attributes.normal;
  for (let v = 0; v < nx * nz; v++) {
    const rk = smooth(0.8, 0.58, nrm.getY(v)), k = v * 3;
    if (rk > 0) { c.setRGB(col[k], col[k + 1], col[k + 2]).lerp(COL.rock, rk); col[k] = c.r; col[k + 1] = c.g; col[k + 2] = c.b; }
  }
  g.attributes.color.needsUpdate = true;
  return g;
}
const range = (a: number, b: number, step: number) => { const o: number[] = []; for (let v = a; v <= b + 1e-6; v += step) o.push(v); return o; };
/** core: isotropic 6 m grid over the gorge, the line, the valley and the road to the chateau (no long thin cells);
 *  outer ring: 40 m grid to the horizon, sunk 14 m wherever the core covers it */
export const CORE = { x0: -1000, x1: 1000, z0: -2800, z1: 800 };
export const terrainGeo = () => memo("jalps-terrain", () => {
  const core = gridGeo(range(CORE.x0, CORE.x1, 6), range(CORE.z0, CORE.z1, 6), terrainH);
  const inside = (x: number, z: number) => Math.min(x - CORE.x0, CORE.x1 - x, z - CORE.z0, CORE.z1 - z);
  const outer = gridGeo(range(-3400, 3400, 40), range(-4400, 2800, 40), baseH, (x, z) => 14 * smooth(0, 60, inside(x, z)));
  return mergeGeometries([core, outer], false)!;
});

// ================================================================ pines
export const pinesData = () => memo("jalps-pines", () => {
  const r = rng(17), out: { p: V3; s: number; snow: boolean; c: number }[] = [];
  const place = (x0: number, x1: number, z0: number, z1: number, step: number, maxN: number) => {
    for (let z = z0; z < z1; z += step) for (let x = x0; x < x1; x += step) {
      if (out.length >= maxN) return;
      const x2 = x + (r() - 0.5) * step, z2 = z + (r() - 0.5) * step;
      const dens = vnoise(x2 * 0.006, z2 * 0.006, 21) * 0.6 + vnoise(x2 * 0.02, z2 * 0.02, 22) * 0.4;
      if (dens < 0.05) continue;
      const h = terrainH(x2, z2), d = Math.abs(x2 - riverX(z2));
      if (h > 360 + dens * 40 || d < 12) continue;
      const hx = terrainH(x2 + 2, z2) - h, hz = terrainH(x2, z2 + 2) - h, slope = Math.hypot(hx, hz) / 2;
      if (slope > 0.95) continue;
      if (nearestRail(x2, z2, 14).i >= 0) continue;
      if (z2 < -360 && z2 > -2600 && nearRoad(x2, z2) < 9) continue;
      if (z2 < -1500 && r() < 0.75) continue;
      out.push({ p: [x2, h - 0.3, z2], s: 0.75 + r() * 0.6, snow: h > 250 + r() * 40, c: r() });
    }
  };
  place(-340, 460, -1300, 260, 7.5, 5200);
  const dense = (x: number, z: number) => x > -340 && x < 460 && z > -1300 && z < 260;
  const r2 = rng(18);
  for (let z = -2600; z < 1200; z += 26) for (let x = -1500; x < 1500; x += 26) {
    if (out.length >= 7600) break;
    const x2 = x + (r2() - 0.5) * 26, z2 = z + (r2() - 0.5) * 26;
    if (dense(x2, z2)) continue;
    const dens = vnoise(x2 * 0.006, z2 * 0.006, 21) * 0.6 + vnoise(x2 * 0.02, z2 * 0.02, 22) * 0.4;
    if (dens < 0.05) continue;
    const h = baseH(x2, z2), d = Math.abs(x2 - riverX(z2));
    if (h > 360 + dens * 40 || d < 12 || (z2 < -1500 && r2() < 0.75)) continue;
    const hx = baseH(x2 + 3, z2) - h, hz = baseH(x2, z2 + 3) - h;
    if (Math.hypot(hx, hz) / 3 > 0.95) continue;
    if (z2 < -360 && z2 > -2600 && nearRoad(x2, z2) < 9) continue;
    out.push({ p: [x2, h - 0.4, z2], s: 0.9 + r2() * 0.7, snow: h > 250 + r2() * 40, c: r2() });
  }
  return out;
});
