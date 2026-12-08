// GH04 station worlds (agent D): shared kit for the 1970 front yard, the ranger station (office inside, porch outside),
// the 1970s family home at night and the museum case. Painted canvas textures (clapboard, knotty pine, floorboards,
// shingles, a topo map without names), a sawtooth clapboard builder (real overlapping-board relief as ONE continuous
// strip per row: no coplanar faces, no z-fighting), toy deciduous trees (oak / maple / tulip poplar), far Blue-Ridge-like
// ridges in haze (placeholder until agent A's <BlueRidge> is wired in), and the Virginia summer / storm moods.
// Render-safety: geometry / textures / materials are built once per page (memo) or in useMemo; per-frame values are
// written during render only.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Kit, canvasTex, blotches, rrect, glassMat, xf } from "../louvre/kit";
import type { MatName } from "../louvre/kit";
import { clamp, fbm, jitter, lerp, memo, mixHex, paintGeo, rng, slim, smooth, V3 } from "../util";
import { lumpGeo } from "../foliage";
import { sunAt, type MoodState } from "../moods";
import type { GradeParams } from "../../engine/grade";

export { Kit, canvasTex, glassMat, xf, memo, rng, clamp, lerp, smooth, mixHex };
export type { V3, MatName };
export const bump = (f: number, a: number, b: number, c: number, d: number) => smooth(a, b, f) * (1 - smooth(c, d, f));
export const D2R = Math.PI / 180;

// ================================================================ textures
/** white-ish painted clapboard grain (tinted by the material colour): soft brush streaks, a little weathering */
export const paintTex = () => canvasTex("st-paint", 256, 256, (g, W, H) => {
  g.fillStyle = "#f4f2ec"; g.fillRect(0, 0, W, H);
  const r = rng(11);
  for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${r() < 0.5 ? "120,110,96" : "255,255,255"},${0.03 + r() * 0.04})`; g.fillRect(r() * W, r() * H, 20 + r() * 90, 1 + r() * 2); }
  blotches(g, W, H, 14, 3, ["#b8ad98", "#ffffff"], 10, 40, 0.05);
});
/** knotty pine boards, vertical, 4 per tile (tile = 0.6 m): warm honey, darker grooves, a few knots */
export const pineTex = () => canvasTex("st-pine", 512, 512, (g, W, H) => {
  const r = rng(21), n = 4, bw = W / n;
  for (let i = 0; i < n; i++) {
    const base = jitter("#c98f55", r, 0.01, 0.08, 0.07);
    g.fillStyle = `#${base.getHexString()}`; g.fillRect(i * bw, 0, bw, H);
    for (let k = 0; k < 40; k++) { g.strokeStyle = `rgba(110,60,25,${0.05 + r() * 0.08})`; g.lineWidth = 1 + r() * 2; const x = i * bw + r() * bw; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + (r() - 0.5) * 14, H * 0.3, x + (r() - 0.5) * 14, H * 0.7, x + (r() - 0.5) * 8, H); g.stroke(); }
    for (let k = 0; k < 2; k++) if (r() < 0.75) {
      const x = i * bw + bw * (0.25 + r() * 0.5), y = r() * H, rr = 5 + r() * 7;
      const gr = g.createRadialGradient(x, y, 0, x, y, rr * 2.2); gr.addColorStop(0, "rgba(70,32,12,0.95)"); gr.addColorStop(0.45, "rgba(120,62,28,0.6)"); gr.addColorStop(1, "rgba(150,90,40,0)");
      g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, rr * 1.6, rr * 2.4, 0, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = "rgba(60,30,12,0.75)"; g.fillRect(i * bw, 0, 3, H);
    g.fillStyle = "rgba(255,220,170,0.25)"; g.fillRect(i * bw + 3, 0, 2, H);
  }
});
/** wide floorboards (tile 1 m, 6 boards along x, butt joints) */
export const floorTex = (key = "st-floor", base = "#8a5a36") => canvasTex(key, 512, 512, (g, W, H) => {
  const r = rng(31), n = 6, bh = H / n;
  for (let i = 0; i < n; i++) {
    let x = -r() * W;
    while (x < W) {
      const L = W * (0.45 + r() * 0.6), c = jitter(base, r, 0.01, 0.06, 0.06);
      g.fillStyle = `#${c.getHexString()}`; g.fillRect(x, i * bh, L, bh);
      for (let k = 0; k < 14; k++) { g.fillStyle = `rgba(50,25,10,${0.05 + r() * 0.06})`; g.fillRect(x, i * bh + r() * bh, L, 1 + r() * 2); }
      g.fillStyle = "rgba(30,15,6,0.7)"; g.fillRect(x, i * bh, 2, bh);
      x += L;
    }
    g.fillStyle = "rgba(30,15,6,0.75)"; g.fillRect(0, i * bh, W, 2);
  }
});
/** asphalt shingles (tile 1 m: 5 courses of tabs) */
export const shingleTex = (key = "st-shingle", base = "#5d5f62") => canvasTex(key, 256, 256, (g, W, H) => {
  const r = rng(41), n = 5, ch = H / n;
  g.fillStyle = base; g.fillRect(0, 0, W, H);
  for (let j = 0; j < n; j++) {
    const off = (j % 2) * (W / 8);
    for (let i = -1; i < 4; i++) {
      const c = jitter(base, r, 0.0, 0.05, 0.07);
      g.fillStyle = `#${c.getHexString()}`; g.fillRect(off + i * (W / 4) + 1, j * ch, W / 4 - 2, ch - 3);
    }
    g.fillStyle = "rgba(20,20,22,0.55)"; g.fillRect(0, j * ch + ch - 3, W, 3);
    for (let k = 0; k < 220; k++) { g.fillStyle = `rgba(${r() < 0.5 ? "20,20,20" : "200,200,200"},0.12)`; g.fillRect(r() * W, j * ch + r() * ch, 1.5, 1.5); }
  }
});
/** board-and-batten / weathered dark brown boards (ranger station exterior), tile 1 m, 5 boards */
export const battenTex = () => canvasTex("st-batten", 512, 512, (g, W, H) => {
  const r = rng(51), n = 5, bw = W / n;
  for (let i = 0; i < n; i++) {
    const c = jitter("#6b4a32", r, 0.01, 0.06, 0.06);
    g.fillStyle = `#${c.getHexString()}`; g.fillRect(i * bw, 0, bw, H);
    for (let k = 0; k < 30; k++) { g.fillStyle = `rgba(40,22,12,${0.06 + r() * 0.08})`; g.fillRect(i * bw + r() * bw, 0, 1 + r() * 2, H); }
    g.fillStyle = "rgba(30,16,8,0.8)"; g.fillRect(i * bw, 0, 4, H);
    g.fillStyle = "#58392a"; g.fillRect(i * bw - 9, 0, 18, H);
    g.fillStyle = "rgba(255,220,180,0.12)"; g.fillRect(i * bw - 9, 0, 3, H);
  }
});
/** a plain topographic map: contour rings, a river, a dashed trail, a grid. No names, no text. */
export const topoTex = (seed = 3) => canvasTex(`st-topo-${seed}`, 512, 384, (g, W, H) => {
  g.fillStyle = "#ece3c8"; g.fillRect(0, 0, W, H);
  const r = rng(seed);
  g.fillStyle = "rgba(150,190,120,0.35)";
  for (let i = 0; i < 6; i++) { g.beginPath(); g.ellipse(r() * W, r() * H, 60 + r() * 90, 40 + r() * 60, r() * 3, 0, Math.PI * 2); g.fill(); }
  for (let c = 0; c < 4; c++) {
    const cx = W * (0.2 + r() * 0.6), cy = H * (0.2 + r() * 0.6);
    for (let k = 1; k < 10; k++) {
      g.strokeStyle = k % 5 === 0 ? "rgba(140,90,50,0.8)" : "rgba(160,110,70,0.5)"; g.lineWidth = k % 5 === 0 ? 1.6 : 1;
      g.beginPath();
      for (let a = 0; a <= 64; a++) { const t = (a / 64) * Math.PI * 2, rr = k * 11 * (1 + 0.25 * Math.sin(t * 3 + c) + 0.12 * Math.sin(t * 5 + k * 0.3)); const x = cx + Math.cos(t) * rr * 1.3, y = cy + Math.sin(t) * rr; a ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.stroke();
    }
  }
  g.strokeStyle = "#4d84b8"; g.lineWidth = 3; g.beginPath(); g.moveTo(0, H * 0.7);
  for (let x = 0; x <= W; x += 16) g.lineTo(x, H * 0.7 + Math.sin(x * 0.02 + seed) * 30 - x * 0.12);
  g.stroke();
  g.strokeStyle = "#b03a2a"; g.lineWidth = 2; g.setLineDash([7, 5]); g.beginPath(); g.moveTo(W * 0.1, H * 0.15);
  for (let i = 1; i < 8; i++) g.lineTo(W * (0.1 + i * 0.11), H * (0.15 + 0.6 * Math.abs(Math.sin(i * 0.9 + seed))));
  g.stroke(); g.setLineDash([]);
  g.strokeStyle = "rgba(60,60,60,0.25)"; g.lineWidth = 1;
  for (let x = 0; x < W; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
  for (let y = 0; y < H; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  g.strokeStyle = "#6a5a44"; g.lineWidth = 6; g.strokeRect(3, 3, W - 6, H - 6);
});
/** lined paper / form (desk papers): faint lines and scribbles, no legible text */
export const paperTex = () => canvasTex("st-paper", 256, 320, (g, W, H) => {
  g.fillStyle = "#f3eee0"; g.fillRect(0, 0, W, H);
  const r = rng(61);
  g.strokeStyle = "rgba(90,120,170,0.35)"; g.lineWidth = 1;
  for (let y = 40; y < H; y += 16) { g.beginPath(); g.moveTo(14, y); g.lineTo(W - 14, y); g.stroke(); }
  g.strokeStyle = "rgba(40,40,60,0.6)"; g.lineWidth = 1.3;
  for (let y = 36; y < H * 0.75; y += 16) { let x = 20; g.beginPath(); g.moveTo(x, y); while (x < W * (0.5 + r() * 0.4)) { x += 4 + r() * 6; g.lineTo(x, y - r() * 5); } g.stroke(); }
});
/** a soft radial glow (lamp halos, window glow), white: tint with the material colour */
export const glowTex = () => canvasTex("st-glow", 128, 128, (g, W, H) => {
  const gr = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W / 2);
  gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.35, "rgba(255,255,255,0.45)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
}, { wrap: false });
/** rug: 1970s oval braided rug rings (orange / brown / olive) */
export const rugTex = () => canvasTex("st-rug", 512, 512, (g, W, H) => {
  g.clearRect(0, 0, W, H);
  const pal = ["#8a4a24", "#b8752e", "#6e6a2e", "#c9a050", "#7a3a22"];
  for (let k = 26; k > 0; k--) { g.fillStyle = pal[k % pal.length]; g.beginPath(); g.ellipse(W / 2, H / 2, (W / 2) * (k / 26), (H / 2) * (k / 26), 0, 0, Math.PI * 2); g.fill(); g.strokeStyle = "rgba(40,20,10,0.25)"; g.lineWidth = 2; g.stroke(); }
});
export { rrect };

// ================================================================ clapboard (sawtooth strip, one mesh, no coplanar faces)
export type Hole = [number, number, number, number];   // x0, x1, y0, y1 (wall-local)
/** horizontal lap siding on a wall in its local frame: x along the wall, y up, the face at z = 0 facing +z.
 *  Each course: a face sloping from z = lap (bottom, sticking out) to z = 0 (top) + a down-facing lip under it.
 *  `xr(y)` limits the run (gables). Holes skip the courses they cover (casings hide the cut ends). */
export function clapGeo(o: { x0: number; x1: number; y0: number; y1: number; course?: number; lap?: number; holes?: Hole[]; xr?: (y: number) => [number, number]; color: string; seed?: number }) {
  const h = o.course ?? 0.17, lap = o.lap ?? 0.022, r = rng(o.seed ?? 5), pos: number[] = [], cl: number[] = [];
  const base = new THREE.Color(o.color);
  const quad = (a: V3, b: V3, c: V3, d: V3, k: number) => {
    pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    for (let i = 0; i < 6; i++) cl.push(base.r * k, base.g * k, base.b * k);
  };
  for (let y = o.y0; y < o.y1 - 1e-4; y += h) {
    const yt = Math.min(o.y1, y + h), k = 0.94 + r() * 0.08;
    let [xa, xb] = o.xr ? o.xr(yt) : [o.x0, o.x1];
    xa = Math.max(xa, o.x0); xb = Math.min(xb, o.x1);
    if (xb - xa < 0.02) continue;
    // split the run around holes that overlap this course
    let runs: [number, number][] = [[xa, xb]];
    for (const [hx0, hx1, hy0, hy1] of o.holes ?? []) {
      if (yt <= hy0 || y >= hy1) continue;
      runs = runs.flatMap(([a, b]) => (hx1 <= a || hx0 >= b ? [[a, b]] : [[a, hx0], [hx1, b]].filter(([p, q]) => q - p > 0.01)) as [number, number][]);
    }
    for (const [a, b] of runs) {
      quad([a, y, lap], [b, y, lap], [b, yt, 0], [a, yt, 0], k);            // the board face
      quad([a, y, 0], [b, y, 0], [b, y, lap], [a, y, lap], k * 0.55);        // the lip (faces down)
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(cl, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.computeVertexNormals();
  return g;
}

/** a double-hung window in a wall (wall-local, face at z = 0 facing +z): casing, sill, sashes, muntins; returns the
 *  glass rectangle (centre + size, in wall-local space, set back by `inset`) */
export function addWindow(k: Kit, cx: number, y0: number, w: number, h: number, o: { trim?: string; sash?: string; depth?: number; m?: THREE.Matrix4; muntins?: [number, number]; casing?: number } = {}) {
  const t = new Kit(), trim = o.trim ?? "#f3f0e6", sash = o.sash ?? trim, cw = o.casing ?? 0.09, d = o.depth ?? 0.05;
  t.box("satin", [cw, h + 2 * cw, d], [cx - w / 2 - cw / 2, y0 + h / 2, d / 2], trim);
  t.box("satin", [cw, h + 2 * cw, d], [cx + w / 2 + cw / 2, y0 + h / 2, d / 2], trim);
  t.box("satin", [w + 2 * cw + 0.06, cw * 1.1, d + 0.015], [cx, y0 + h + cw * 0.55, (d + 0.015) / 2], trim);
  t.box("satin", [w + 2 * cw + 0.08, 0.045, d + 0.07], [cx, y0 - 0.0225, (d + 0.07) / 2], trim);
  // sashes sit 0.06 behind the face: frame bars + meeting rail
  const z = -0.06, b = 0.035;
  t.box("satin", [w, b, 0.04], [cx, y0 + b / 2, z], sash); t.box("satin", [w, b, 0.04], [cx, y0 + h - b / 2, z], sash);
  t.box("satin", [b, h, 0.04], [cx - w / 2 + b / 2, y0 + h / 2, z], sash); t.box("satin", [b, h, 0.04], [cx + w / 2 - b / 2, y0 + h / 2, z], sash);
  t.box("satin", [w, 0.04, 0.05], [cx, y0 + h / 2, z + 0.012], sash);
  const [mx, my] = o.muntins ?? [1, 1];
  for (let i = 1; i <= mx; i++) for (const half of [0, 1]) t.box("satin", [0.018, h / 2 - b, 0.02], [cx - w / 2 + (i * w) / (mx + 1), y0 + h / 4 + (half * h) / 2, z - 0.01], sash);
  for (let j = 1; j <= my; j++) for (const half of [0, 1]) t.box("satin", [w - 2 * b, 0.018, 0.02], [cx, y0 + (half * h) / 2 + (j * (h / 2)) / (my + 1), z - 0.01], sash);
  k.merge(t, o.m);
  return { c: [cx, y0 + h / 2, z - 0.025] as V3, w, h };
}

// ================================================================ trees (toy deciduous: oak, maple, tulip poplar)
export type TreeKind = "oak" | "maple" | "poplar";
const TREE_PAL: Record<TreeKind, string[]> = {
  oak: ["#4f6e2e", "#5c7a34", "#466428", "#68843a"],
  maple: ["#5f8a34", "#6f9a3c", "#557e2e", "#7aa444"],
  poplar: ["#6a8c30", "#7a9a3a", "#5c7e2a", "#86a646"],
};
/** one deciduous tree, base at the origin, ~`h` m tall (vertex colours; crown blobs + trunk + limbs) */
export function treeGeos(kind: TreeKind, seed: number, h: number) {
  return memo(`st-tree-${kind}-${seed}-${h}`, () => {
    const r = rng(seed), crown: THREE.BufferGeometry[] = [], bark: THREE.BufferGeometry[] = [];
    const tall = kind === "poplar" ? 1.0 : kind === "maple" ? 0.8 : 0.62;     // crown bottom as a fraction... of trunk
    const cr = kind === "poplar" ? h * 0.24 : kind === "maple" ? h * 0.33 : h * 0.4;
    const cy = h - cr * (kind === "poplar" ? 1.5 : 1.0);
    const trunkTop = cy * (0.75 + 0.15 * tall * 0);
    const tr = h * 0.03;
    const bc = jitter("#5e4e40", r, 0.01, 0.05, 0.05);
    const tg = new THREE.CylinderGeometry(tr * 0.6, tr, trunkTop, 9, 4); tg.translate(0, trunkTop / 2, 0);
    { const p = tg.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) + Math.sin(y * 0.9 + seed) * h * 0.012); } }
    bark.push(paintGeo(slim(tg), bc, (x, y) => 0.8 + 0.25 * clamp(y / trunkTop)));
    const limbs = 4 + Math.floor(r() * 3);
    for (let i = 0; i < limbs; i++) {
      const a = (i / limbs) * Math.PI * 2 + r(), L = cr * (0.6 + r() * 0.3), y0 = trunkTop * (0.65 + r() * 0.3);
      const end = new THREE.Vector3(Math.cos(a) * L, y0 + L * 0.8, Math.sin(a) * L), st = new THREE.Vector3(0, y0, 0);
      const g = new THREE.CylinderGeometry(tr * 0.22, tr * 0.42, st.distanceTo(end), 6, 1);
      g.translate(0, st.distanceTo(end) / 2, 0);
      g.applyMatrix4(new THREE.Matrix4().compose(st, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.clone().sub(st).normalize()), new THREE.Vector3(1, 1, 1)));
      bark.push(paintGeo(slim(g), bc.clone().multiplyScalar(0.9)));
    }
    const pal = TREE_PAL[kind], n = kind === "poplar" ? 7 : 9;
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2, d = (i === 0 ? 0 : 0.45 + r() * 0.4) * cr;
      const s = cr * (i === 0 ? 0.78 : 0.42 + r() * 0.22);
      const yy = cy + (r() - 0.35) * cr * (kind === "poplar" ? 1.6 : 0.8);
      const c = jitter(pal[Math.floor(r() * pal.length)], r, 0.01, 0.05, 0.05);
      const g = lumpGeo(seed * 31 + i, { lump: 0.22, seg: [14, 10], colour: c, under: 0.45, top: c.clone().lerp(new THREE.Color("#c8d870"), 0.25) });
      g.scale(s, s * (kind === "poplar" ? 1.15 : 0.85), s).translate(Math.cos(a) * d, yy, Math.sin(a) * d);
      crown.push(slim(g));
    }
    const mergeAll = (gs: THREE.BufferGeometry[]) => mergeGeometries(gs, false)!;
    return { crown: mergeAll(crown), bark: mergeAll(bark) };
  });
}
/** low far tree (silhouette blob on the hill, instanced, tinted per instance) */
export const farTreeGeo = () => memo("st-fartree", () => {
  const g = lumpGeo(77, { lump: 0.2, seg: [10, 7], colour: new THREE.Color("#ffffff"), under: 0.5 });
  g.scale(1, 1.2, 1).translate(0, 1, 0);
  return slim(g);
});

// ================================================================ far ridges (Blue Ridge layers in haze)
export type RidgeLayer = { d: number; h: number; amp: number; col: string; seed: number; trees?: boolean };
/** a ring segment of a ridge silhouette around `center` at distance d, azimuth a0..a1 (deg, 0 = -z, + toward +x),
 *  height h + amp * noise; vertex coloured top lighter (soft forest tops), MeshBasic, no fog */
export function ridgeGeo(c: V3, L: RidgeLayer, a0: number, a1: number) {
  return memo(`st-ridge-${c.join(",")}-${L.d}-${L.h}-${L.amp}-${L.seed}-${a0}-${a1}-${L.col}`, () => {
    const n = 220, pos: number[] = [], cl: number[] = [], top = new THREE.Color(L.col), bot = top.clone().multiplyScalar(0.92);
    for (let i = 0; i < n; i++) {
      const u0 = i / n, u1 = (i + 1) / n;
      const P = (u: number) => {
        const a = (a0 + (a1 - a0) * u) * D2R, x = c[0] + Math.sin(a) * L.d, z = c[2] - Math.cos(a) * L.d;
        const hh = L.h + L.amp * (0.55 * fbm(u * 6 + L.seed, L.seed * 0.7, 4, L.seed) + 0.45 * Math.sin(u * 9 + L.seed)) + (L.trees ? L.d * 0.002 * fbm(u * 120, L.seed, 2, 3) : 0);
        return { x, z, y: c[1] + hh };
      };
      const p0 = P(u0), p1 = P(u1), y0 = c[1] - L.d * 0.05;
      pos.push(p0.x, y0, p0.z, p1.x, y0, p1.z, p1.x, p1.y, p1.z, p0.x, y0, p0.z, p1.x, p1.y, p1.z, p0.x, p0.y, p0.z);
      for (const k of [bot, bot, top, bot, top, top]) cl.push(k.r, k.g, k.b);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(cl, 3));
    return g;
  });
}
export const ridgeMat = () => memo("st-ridge-mat", () => new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide, toneMapped: true }));

// ================================================================ moods + grades
const N = (x: number, y: number, z: number): V3 => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; };
const WATER = { deep: "#28404c", mid: "#36525c", lagoon: "#4a6a6a", shallow: "#6a8a84", foam: "#e0e8e8", glint: 0.2 };
/** 1970 Virginia summer afternoon: high warm sun from camera-left-front, blue sky, light haze over the ridges */
export const VA_SUN: MoodState = {
  sunDir: sunAt(140, 48), sunCol: "#fff0d4", sunI: 3.0, hemiSky: "#b4cce6", hemiGround: "#5e6a3e", hemiI: 1.0,
  fog: "#b9cbdc", fogNear: 40, fogFar: 900, zenith: "#5f97d4", horizon: "#d8e6ee", haze: "#c4d6e2", glow: "#fff2d6", glowI: 0.35,
  disc: "none", discI: 0, stars: 0, water: WATER, leafLift: 0.45,
};
/** the storm over the yard: the sun gone behind the anvil, cold grey-blue, darker */
export const VA_STORM: MoodState = {
  sunDir: sunAt(140, 48), sunCol: "#b4c0d0", sunI: 0.75, hemiSky: "#8c98aa", hemiGround: "#3c4434", hemiI: 1.35,
  fog: "#5a6472", fogNear: 25, fogFar: 520, zenith: "#2c3440", horizon: "#6c7682", haze: "#5e6874", glow: "#8a96a6", glowI: 0.05,
  disc: "none", discI: 0, stars: 0, water: WATER, leafLift: 0.05,
};
export const STORM_DIR = N(-0.3, 0.6, -0.74);
const ID = [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1];
const curve = (d: number[]) => ID.map((v, i) => +(v + (d[i] ?? 0)).toFixed(4));
export const ST_GRADES: Record<"sun" | "storm" | "office" | "porch" | "home" | "museum", GradeParams> = {
  sun:    { ky: curve([0.016, 0.008, 0.0, 0.008, 0.016, 0.006, -0.01]), sat: [0.98, 1.08, 1.02], tintS: [0.014, -0.004], tintM: [-0.006, 0.004], tintH: [-0.014, 0.008], vig: [0.2, 0.42] },
  storm:  { ky: curve([0.03, 0.016, -0.004, -0.014, -0.006, -0.008, -0.026]), sat: [0.8, 0.88, 0.9], tintS: [0.03, -0.012], tintM: [0.012, -0.008], tintH: [0.0, 0.0], vig: [0.3, 0.34] },
  office: { ky: curve([0.02, 0.006, -0.008, 0.002, 0.014, 0.006, -0.012]), sat: [0.92, 1.04, 1.02], tintS: [0.026, -0.008], tintM: [-0.008, 0.006], tintH: [-0.018, 0.01], vig: [0.3, 0.34] },
  porch:  { ky: curve([0.028, 0.014, -0.002, -0.008, 0.0, -0.004, -0.02]), sat: [0.84, 0.92, 0.94], tintS: [0.026, -0.01], tintM: [0.006, -0.004], tintH: [-0.006, 0.004], vig: [0.28, 0.34] },
  home:   { ky: curve([0.018, 0.0, -0.016, -0.01, 0.012, 0.006, -0.012]), sat: [0.88, 1.04, 1.04], tintS: [0.034, -0.008], tintM: [-0.01, 0.01], tintH: [-0.022, 0.012], vig: [0.36, 0.3] },
  museum: { ky: curve([0.01, -0.006, -0.02, -0.008, 0.016, 0.008, -0.01]), sat: [0.9, 1.04, 1.04], tintS: [0.02, -0.004], tintM: [-0.012, 0.01], tintH: [-0.02, 0.012], vig: [0.42, 0.28] },
};
