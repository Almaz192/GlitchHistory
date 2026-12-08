// The detailed jungle patch: <JungleCanopy> (rainforest trees with buttress roots and leafy domed crowns, understory
// palms and small trees, hanging lianas) and <JungleFloor> (mossy ground, ferns, elephant-ear plants, shrubs, grass at
// clearings, litter, roots, rocks, a fallen log, light shafts with dust where real holes in the canopy let the sun in).
// Both read one layout (jungleLayout) from the same options, so give them the same props. The camera can DIVE through
// the canopy along the `gap` column (crowns are pushed off the axis, stray leaf sprays are left IN it to brush past the
// lens) and RISE back out the same way; `clearing` opens a glade (campfire / lamp), `path` cuts a corridor (village).
// Coordinates: local offsets are relative to `center` (ground level of the patch, flat floor with tiny bumps).
import React, { useMemo } from "react";
import * as THREE from "three";
import { useStage } from "../engine/context";
import { broadleafGeo, fernGeo, grassTuft, leafCluster, litterLeaf, lumpGeo, MATS, palmGeo, rockGeo, shrubGeo, trunkGeo, tube, TreeSpec } from "./foliage";
import { MOODS } from "./moods";
import { clamp, fbm, instanced, jitter, mat4, memo, NOISE_GLSL, rng, smooth, V3 } from "./util";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export type JungleOpts = {
  center: V3;                       // ground centre of the patch (world)
  radius?: number;                  // patch radius, m (default 44)
  seed?: number;
  clearing?: number;                // open glade radius at the centre (0 = closed understory)
  gap?: number;                     // radius of the canopy chimney above `gapAt` (dive / rise column), 0 = none
  gapAt?: [number, number];         // local x, z of the chimney (default [0, 0])
  path?: { dir: number; width: number };      // a corridor from the centre out (radians: 0 = +x, PI/2 = +z)
  keep?: [number, number, number][];          // local [x, z, r] kept free of trunks and plants (people, props)
  holes?: [number, number][];                 // local ground points that get a hole in the canopy + a light shaft
  sunDir?: V3;                      // sun direction the holes / shafts are cut for (default MOODS.shade.sunDir)
  canopy?: number;                  // canopy height scale (default 1)
  palms?: number;                   // number of understory palms (default 10)
  pad?: number;                     // how far the floor disc reaches past the radius, m (default 14)
  edgeDrop?: number;                // the floor sinks by this much at its rim (hides it under a terrain), m (default 0.1)
};
type Lay = ReturnType<typeof buildLayout>;
const keyOf = (o: JungleOpts) => JSON.stringify(o);
export const jungleLayout = (o: JungleOpts) => memo(`jl-${keyOf(o)}`, () => buildLayout(o));

const TREE_GREENS = ["#3f7a3a", "#4a8a3c", "#356e3c", "#5a9440", "#2f6640", "#6a9c42", "#447a30", "#3a7448"];
const MID_GREENS = ["#2f6a3c", "#3a7436", "#2c5e3a", "#467c34"];

function buildLayout(o: JungleOpts) {
  const R = o.radius ?? 44, r = rng(o.seed ?? 3), clr = o.clearing ?? 0, gap = o.gap ?? 0, ga = o.gapAt ?? [0, 0];
  const sun = new THREE.Vector3(...(o.sunDir ?? MOODS.shade.sunDir)).normalize(), H = o.canopy ?? 1;
  const keep = o.keep ?? [], holes = (o.holes ?? []).map(([x, z]) => new THREE.Vector3(x, 0, z));
  const pathD = o.path ? [Math.cos(o.path.dir), Math.sin(o.path.dir)] : null;
  const inPath = (x: number, z: number, m: number) => {
    if (!pathD || !o.path) return false;
    const t = x * pathD[0] + z * pathD[1];
    return t > 0 && Math.abs(-x * pathD[1] + z * pathD[0]) < o.path.width / 2 + m;
  };
  const freeP = (x: number, z: number, m: number) => Math.hypot(x, z) > clr + m && !inPath(x, z, m) && keep.every(([kx, kz, kr]) => Math.hypot(x - kx, z - kz) > kr + m);
  const free = (x: number, z: number, m: number) => freeP(x, z, m) && (gap <= 0 || Math.hypot(x - ga[0], z - ga[1]) > gap + m);
  const rayDist = (p: THREE.Vector3, g: THREE.Vector3) => { const v = p.clone().sub(g), t = Math.max(0, v.dot(sun)); return v.sub(sun.clone().multiplyScalar(t)).length(); };
  const nearHole = (p: THREE.Vector3, d: number) => holes.some((g) => rayDist(p, g) < d);
  const poisson = (n: number, minD: number, rad: number, accept: (x: number, z: number) => boolean, tries = 4000) => {
    const pts: [number, number][] = [];
    for (let i = 0; i < tries && pts.length < n; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * rad, x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (!accept(x, z)) continue;
      if (pts.every(([px, pz]) => (px - x) ** 2 + (pz - z) ** 2 > minD * minD)) pts.push([x, z]);
    }
    return pts;
  };

  // ---- big rainforest trees
  const trees: (TreeSpec & { green: string; hit: boolean })[] = [];
  for (const [x, z] of poisson(80, 8.2, R, (x, z) => free(x, z, 2.2))) {
    const cr = 4.4 + r() * 2.8, crv = cr * (0.5 + r() * 0.14), cy = (16.5 + r() * 7.5 + cr * 0.4) * H;
    let cx = x + (r() - 0.5) * 2.5, cz = z + (r() - 0.5) * 2.5;
    if (gap > 0) {
      const dx = cx - ga[0], dz = cz - ga[1], d = Math.hypot(dx, dz), need = gap + cr * 0.8;
      if (d < need) { cx = ga[0] + (dx / (d || 1)) * need; cz = ga[1] + (dz / (d || 1)) * need; }
    }
    if (clr > 0) {   // crowns lean out over the glade but leave the sky open above it
      const d = Math.hypot(cx, cz), need = clr * 0.75 + cr * 0.6;
      if (d < need) { cx = (cx / (d || 1)) * need; cz = (cz / (d || 1)) * need; }
    }
    const c = new THREE.Vector3(cx, cy, cz);
    trees.push({
      base: [x, 0, z], height: cy, radius: 0.3 + cr * 0.045 + r() * 0.12, lean: [0, 0, 0], buttress: r() < 0.55 ? 0.5 + r() * 0.9 : 0.12,
      branches: 3 + Math.floor(r() * 3), seed: Math.floor(r() * 1e6), crown: { c: [cx, cy, cz], r: [cr, crv, cr] },
      green: TREE_GREENS[Math.floor(r() * TREE_GREENS.length)], hit: nearHole(c, cr * 0.95),
    });
  }
  // ---- small understory trees
  const smalls: (TreeSpec & { green: string })[] = [];
  for (const [x, z] of poisson(30, 5.5, R * 0.95, (x, z) => free(x, z, 1.5) && trees.every((t) => Math.hypot(x - t.base[0], z - t.base[2]) > 2.5))) {
    const cr = 1.6 + r() * 1.2, cy = (5.5 + r() * 5) * H;
    let cx = x + (r() - 0.5), cz = z + (r() - 0.5);
    if (gap > 0) { const dx = cx - ga[0], dz = cz - ga[1], d = Math.hypot(dx, dz), need = gap + cr * 0.6; if (d < need) { cx = ga[0] + (dx / (d || 1)) * need; cz = ga[1] + (dz / (d || 1)) * need; } }
    smalls.push({ base: [x, 0, z], height: cy, radius: 0.1 + r() * 0.06, lean: [0, 0, 0], buttress: 0, branches: 2, seed: Math.floor(r() * 1e6), crown: { c: [cx, cy, cz], r: [cr, cr * 0.6, cr] }, green: MID_GREENS[Math.floor(r() * MID_GREENS.length)] });
  }
  const trunkClear = (x: number, z: number, m: number) => trees.every((t) => Math.hypot(x - t.base[0], z - t.base[2]) > t.radius + t.buttress + m)
    && smalls.every((t) => Math.hypot(x - t.base[0], z - t.base[2]) > 0.3 + m);

  // ---- crown leaf sprays (instanced): 3 variants for big trees, 1 for small
  const sprays: { m: THREE.Matrix4[]; c: THREE.Color[] }[] = [0, 1, 2, 3].map(() => ({ m: [], c: [] }));
  const lumps: { m: THREE.Matrix4[]; c: THREE.Color[] } = { m: [], c: [] };
  const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), nv = new THREE.Vector3(), sv = new THREE.Vector3(), M = new THREE.Matrix4(), spin = new THREE.Quaternion();
  const addSpray = (k: number, p: THREE.Vector3, n: THREE.Vector3, s: number, colr: THREE.Color) => {
    q.setFromUnitVectors(up, nv.copy(n).add(new THREE.Vector3(0, 0.7, 0)).normalize());
    spin.setFromAxisAngle(up, r() * 6.28);
    q.multiply(spin);
    M.compose(p, q, sv.set(s, s, s));
    sprays[k].m.push(M.clone()); sprays[k].c.push(colr);
  };
  for (const t of trees) {
    const [cx, cy, cz] = t.crown.c, [cr, crv] = t.crown.r, N = Math.round(cr * cr * 2.1), base = t.green;
    for (let i = 0; i < N; i++) {
      const u = r() * 1.3 - 0.3, ph = r() * Math.PI * 2, s = Math.sqrt(1 - u * u);
      const n = new THREE.Vector3(Math.cos(ph) * s, u, Math.sin(ph) * s);
      const p = new THREE.Vector3(cx + n.x * cr, cy + n.y * crv, cz + n.z * cr).multiplyScalar(1).lerp(new THREE.Vector3(cx, cy, cz), r() * 0.15);
      if (nearHole(p, 1.9)) continue;
      if (gap > 0 && Math.hypot(p.x - ga[0], p.z - ga[1]) < gap) continue;
      addSpray(Math.floor(r() * 3), p, n, 1.15 + r() * 0.7, jitter(base, r, 0.012, 0.05, 0.06));
    }
    if (!t.hit) {
      lumps.m.push(mat4([cx, cy - crv * 0.1, cz], [0, r() * 6, 0], [cr * 0.74, crv * 0.72, cr * 0.74]));
      lumps.c.push(new THREE.Color(base).multiplyScalar(0.42));
    }
  }
  for (const t of smalls) {
    const [cx, cy, cz] = t.crown.c, [cr, crv] = t.crown.r, N = Math.round(cr * cr * 3.2);
    for (let i = 0; i < N; i++) {
      const u = r() * 1.4 - 0.4, ph = r() * Math.PI * 2, s = Math.sqrt(1 - u * u);
      const n = new THREE.Vector3(Math.cos(ph) * s, u, Math.sin(ph) * s);
      const p = new THREE.Vector3(cx + n.x * cr, cy + n.y * crv, cz + n.z * cr);
      if (gap > 0 && Math.hypot(p.x - ga[0], p.z - ga[1]) < gap * 0.6) continue;
      addSpray(3, p, n, 0.8 + r() * 0.4, jitter(t.green, r, 0.012, 0.05, 0.06));
    }
  }
  // stray sprays in the chimney: they brush past the lens on the dive / rise
  if (gap > 0) for (let i = 0; i < 26; i++) {
    const y = (6 + r() * 22) * H, a = r() * Math.PI * 2, d = 0.35 + r() * (gap * 0.9);
    const p = new THREE.Vector3(ga[0] + Math.cos(a) * d, y, ga[1] + Math.sin(a) * d);
    addSpray(Math.floor(r() * 4), p, new THREE.Vector3(Math.cos(a), 0.4, Math.sin(a)).normalize(), 0.9 + r() * 0.5, jitter(TREE_GREENS[i % TREE_GREENS.length], r, 0.012, 0.05, 0.06));
  }

  // ---- palms
  const palms: { m: THREE.Matrix4[]; c: THREE.Color[] }[] = [0, 1, 2].map(() => ({ m: [], c: [] }));
  const nP = o.palms ?? 10;
  for (const [x, z] of poisson(nP, 5, R * 0.9, (x, z) => free(x, z, clr > 0 ? 0.8 : 1.5) && trunkClear(x, z, 1.2))) {
    const k = Math.floor(r() * 3), face = clr > 0 ? Math.atan2(-x, -z) : r() * 6.28;   // lean toward the glade
    palms[k].m.push(mat4([x, -0.1, z], [0, face - Math.PI / 2 + (r() - 0.5) * 0.6, 0], (0.75 + r() * 0.35) * H));
    palms[k].c.push(jitter("#ffffff", r, 0, 0, 0.06));
  }

  // ---- understory plants
  const place = (n: number, minD: number, m: number, rad = R + 4) =>
    poisson(n, minD, rad, (x, z) => freeP(x, z, m) && trunkClear(x, z, 0.35), n * 40);
  // dense around the action (centre), sparser out to the rim
  const ferns = [...place(36, 0.75, 0.1, Math.max(7, clr + 3)), ...place(90, 0.9, 0.15, Math.max(14, clr + 8)), ...place(170, 1.2, 0.2)];
  const plants = [...place(30, 1.5, 0.25, Math.max(14, clr + 8)), ...place(50, 2.0, 0.3)];
  const shrubs = [...place(14, 1.8, 0.3, Math.max(14, clr + 8)), ...place(40, 2.4, 0.4)];
  const grass = clr > 0 ? poisson(260, 0.45, clr + 3, (x, z) => { const d = Math.hypot(x, z); return d > clr * 0.55 && !inPath(x, z, -0.2) && keep.every(([kx, kz, kr]) => Math.hypot(x - kx, z - kz) > kr * 0.7); }, 9000) : [];
  const litter: [number, number][] = [];
  for (let i = 0; i < 4200; i++) { const a = r() * Math.PI * 2, d = Math.pow(r(), 0.7) * (R + 4); if (clr > 0 && d < clr * 0.7 && (d < 1.3 || r() < 0.85)) continue; litter.push([Math.cos(a) * d, Math.sin(a) * d]); }
  const rocks = place(9, 6, 1.0);

  // ---- lianas hanging from crowns
  const vines: THREE.Vector3[][] = [];
  for (let i = 0; i < 22 && trees.length; i++) {
    const t = trees[Math.floor(r() * trees.length)], [cx, cy, cz] = t.crown.c, [cr, crv] = t.crown.r;
    const a = r() * Math.PI * 2, d = cr * (0.3 + r() * 0.5);
    const top = new THREE.Vector3(cx + Math.cos(a) * d, cy - crv * 0.5, cz + Math.sin(a) * d);
    if (gap > 0 && Math.hypot(top.x - ga[0], top.z - ga[1]) < gap + 0.6) continue;
    if (!free(top.x, top.z, 0.3)) continue;
    const endY = r() < 0.5 ? 0.05 : 1.5 + r() * 5, sway = new THREE.Vector3((r() - 0.5) * 2.5, 0, (r() - 0.5) * 2.5), pts: THREE.Vector3[] = [];
    for (let k = 0; k <= 14; k++) {
      const s = k / 14, y = top.y + (endY - top.y) * s;
      pts.push(new THREE.Vector3(top.x + sway.x * Math.sin(s * Math.PI) + Math.sin(s * 9 + i) * 0.12, y, top.z + sway.z * Math.sin(s * Math.PI) + Math.cos(s * 8 + i) * 0.12));
    }
    vines.push(pts);
  }
  // ---- light holes + shafts
  const shafts = holes.map((g) => ({ g, len: (28 * H) / Math.max(0.2, sun.y), rad: 0.9 + r() * 0.6 }));
  return { R, pad: o.pad ?? 14, drop: o.edgeDrop ?? 0.1, clr, gap, ga, H, sun, trees, smalls, sprays, lumps, palms, ferns, plants, shrubs, grass, litter, rocks, vines, shafts, inPath, free };
}

// ---------------------------------------------------------------- shared geometries
const G = () => memo("gh-jungle-geos", () => {
  const light = ["#eef4e6", "#dfe9d6", "#f6f8ee", "#d4e0cc"];
  return {
    sprays: [
      leafCluster(1, { count: 9, L: 0.95, W: 0.42, pal: light, shape: "lance", up: 0.5 }),
      leafCluster(2, { count: 8, L: 1.05, W: 0.5, pal: light, shape: "oval", up: 0.35 }),
      leafCluster(3, { count: 11, L: 0.8, W: 0.34, pal: light, shape: "lance", up: 0.6, droop: 0.3 }),
      leafCluster(4, { count: 8, L: 0.6, W: 0.3, pal: light, shape: "oval", up: 0.4 }),
    ],
    lump: lumpGeo(9, { lump: 0.22, seg: [12, 8], colour: new THREE.Color("#ffffff"), under: 0.35 }),
    palms: [palmGeo(21, { height: 9, lean: 1.6, young: true }), palmGeo(22, { height: 11, lean: 2.6 }), palmGeo(23, { height: 7, lean: 1.0, young: true })],
    ferns: [fernGeo(1), fernGeo(2), fernGeo(3)],
    plants: [broadleafGeo(1, 1.1), broadleafGeo(2, 1.4), broadleafGeo(3, 0.9)],
    shrubs: [shrubGeo(1, 1.2), shrubGeo(2, 1.6)],
    grass: [grassTuft(1), grassTuft(2, 1.3)],
    rock: rockGeo(3),
  };
});

const SOIL = new THREE.Color("#4a3c2c"), MOSS = new THREE.Color("#52703a"), LITTER = new THREE.Color("#7e6240"), DIRT = new THREE.Color("#6e5a44"), GLADE = new THREE.Color("#6a7a3a");
function floorGeo(L: Lay) {
  const pos: number[] = [], cl: number[] = [], idx: number[] = [];
  const E = L.R + L.pad, step = 0.45, n = Math.ceil((2 * E) / step), c = new THREE.Color();
  for (let i = 0; i <= n; i++) for (let k = 0; k <= n; k++) {
    const x = -E + i * step, z = -E + k * step;
    const y = floorY(L, x, z);
    pos.push(x, y, z);
    const n = fbm(x / 3, z / 3, 3, 4), n2 = fbm(x / 9 + 5, z / 9, 2, 8);
    c.copy(SOIL).lerp(LITTER, clamp(0.45 + n * 0.9)).lerp(MOSS, clamp(0.35 + n2 * 1.1) * 0.8);
    if (L.clr > 0) { const d = Math.hypot(x, z); c.lerp(GLADE, smooth(L.clr * 0.5, L.clr * 0.95, d) * (1 - smooth(L.clr, L.clr + 3, d)) * 0.7).lerp(DIRT, (1 - smooth(L.clr * 0.35, L.clr * 0.75, d)) * 0.85); }
    if (L.inPath(x, z, 0.4)) c.lerp(DIRT, 0.75 * (0.8 + 0.2 * n));
    cl.push(c.r, c.g, c.b);
  }
  for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) {
    const x = -E + (i + 0.5) * step, z = -E + (k + 0.5) * step;
    if (Math.hypot(x, z) > E) continue;                     // a disc, cut from the grid
    const a = i * (n + 1) + k, b = (i + 1) * (n + 1) + k;
    idx.push(a, a + 1, b, a + 1, b + 1, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(cl, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
/** local floor height (m above the patch centre) */
export const floorNoise = (x: number, z: number) => 0.1 * fbm(x / 2.5, z / 2.5, 3, 2) + 0.2 * fbm(x / 9, z / 9, 2, 6);
export function floorY(L: { clr: number; R: number; pad: number; drop: number }, x: number, z: number) {
  const d = Math.hypot(x, z), flat = L.clr > 0 ? smooth(L.clr * 0.6, L.clr + 2, d) : 1;
  return floorNoise(x, z) * flat - L.drop * smooth(L.R + L.pad * 0.4, L.R + L.pad, d);
}

function woodGeo(L: Lay, seed: number) {
  const r = rng(seed), gs: THREE.BufferGeometry[] = [];
  for (const t of L.trees) gs.push(trunkGeo(t));
  for (const t of L.smalls) gs.push(trunkGeo(t));
  // surface roots
  for (const t of L.trees) if (t.buttress > 0.4) for (let i = 0; i < 4; i++) {
    const a = r() * Math.PI * 2, len = 1.5 + r() * 2.5, [x, , z] = t.base;
    const pts = [0, 0.33, 0.66, 1].map((s) => new THREE.Vector3(x + Math.cos(a + s * 0.3) * (t.radius + s * len), floorY(L, x, z) + 0.12 - s * 0.16, z + Math.sin(a + s * 0.3) * (t.radius + s * len)));
    gs.push(tube(pts, (s) => (0.16 + t.radius * 0.15) * (1 - 0.7 * s), 6, () => new THREE.Color("#6a5848")));
  }
  // lianas
  for (const v of L.vines) gs.push(tube(v, (s) => 0.045 * (1 - 0.35 * s), 5, (s) => new THREE.Color("#5a5438").lerp(new THREE.Color("#4e6a30"), s * 0.6)));
  // a fallen mossy log
  const a = r() * Math.PI, lx = (r() - 0.5) * L.R * 0.8, lz = (r() - 0.5) * L.R * 0.8;
  const ex = Math.cos(a) * 3.6, ez = Math.sin(a) * 3.6;
  if (L.free(lx, lz, 3) && L.free(lx + ex, lz + ez, 1.5) && L.free(lx - ex, lz - ez, 1.5)) {
    const len = 5 + r() * 2, pts = [0, 0.25, 0.5, 0.75, 1].map((s) => new THREE.Vector3(lx + Math.cos(a) * (s - 0.5) * len, floorY(L, lx, lz) + 0.28, lz + Math.sin(a) * (s - 0.5) * len));
    gs.push(tube(pts, () => 0.34, 10, (s, ang) => new THREE.Color("#6a5644").lerp(new THREE.Color("#4e6e2e"), clamp(Math.sin(ang) * 1.4 - 0.1)), true));
  }
  return mergeGeometries(gs.map((g) => { const o = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(o.attributes)) if (!["position", "normal", "color"].includes(k)) o.deleteAttribute(k); return o; }), false)!;
}

function canopyGroup(o: JungleOpts) {
  const L = jungleLayout(o), g = G(), M = MATS(), grp = new THREE.Group();
  const wood = new THREE.Mesh(woodGeo(L, (o.seed ?? 3) + 1), M.bark);
  wood.castShadow = wood.receiveShadow = true;
  grp.add(wood);
  L.sprays.forEach((s, i) => grp.add(instanced(g.sprays[i], M.leaf, s.m, s.c)));
  grp.add(instanced(g.lump, M.crown, L.lumps.m, L.lumps.c));
  L.palms.forEach((p, i) => grp.add(instanced(g.palms[i], M.palm, p.m.map((m) => { const e = m.clone(); const pp = new THREE.Vector3().setFromMatrixPosition(e); e.setPosition(pp.x, floorY(L, pp.x, pp.z) - 0.1, pp.z); return e; }), p.c)));
  grp.position.set(...o.center);
  return grp;
}
function floorGroup(o: JungleOpts) {
  const L = jungleLayout(o), g = G(), M = MATS(), grp = new THREE.Group(), r = rng((o.seed ?? 3) + 9);
  const floor = new THREE.Mesh(floorGeo(L), M.ground);
  floor.receiveShadow = true;
  grp.add(floor);
  const at = (x: number, z: number, s: number | V3, rot = r() * 6.28, sink = 0) => mat4([x, floorY(L, x, z) - sink, z], [0, rot, 0], s);
  const split = <T,>(arr: T[], n: number) => arr.reduce((acc, v, i) => { acc[i % n].push(v); return acc; }, Array.from({ length: n }, () => [] as T[]));
  split(L.ferns, 3).forEach((list, i) => grp.add(instanced(g.ferns[i], M.plant, list.map(([x, z]) => at(x, z, 0.8 + r() * 0.6)), list.map(() => jitter("#ffffff", r, 0.0, 0.0, 0.08)))));
  split(L.plants, 3).forEach((list, i) => grp.add(instanced(g.plants[i], M.plant, list.map(([x, z]) => at(x, z, 0.8 + r() * 0.5)), list.map(() => jitter("#ffffff", r, 0.0, 0.0, 0.08)))));
  split(L.shrubs, 2).forEach((list, i) => grp.add(instanced(g.shrubs[i], M.plant, list.map(([x, z]) => at(x, z, 0.9 + r() * 0.6)), list.map(() => jitter("#9cc890", r, 0.02, 0.05, 0.06)))));
  if (L.grass.length) split(L.grass, 2).forEach((list, i) => grp.add(instanced(g.grass[i], M.plant, list.map(([x, z]) => at(x, z, 0.8 + r() * 0.7)), list.map(() => jitter("#ffffff", r, 0, 0, 0.08)), [false, true])));
  const LIT = ["#a8823e", "#b89048", "#8a6a34", "#98943e", "#c0803a", "#76843a", "#d0a050"];
  grp.add(instanced(litterLeaf(), M.litter, L.litter.map(([x, z]) => mat4([x, floorY(L, x, z) + 0.02, z], [(r() - 0.5) * 0.3, r() * 6.28, (r() - 0.5) * 0.3], 0.8 + r() * 0.9)),
    L.litter.map(() => jitter(LIT[Math.floor(r() * LIT.length)], r, 0.02, 0.08, 0.06).multiplyScalar(0.72)), [false, true]));
  grp.add(instanced(g.rock, M.bark, L.rocks.map(([x, z]) => at(x, z, [0.6 + r() * 0.9, 0.5 + r() * 0.6, 0.6 + r() * 0.9], r() * 6.28, 0.1)), L.rocks.map(() => jitter("#ffffff", r, 0, 0, 0.06))));
  grp.position.set(...o.center);
  return grp;
}

/** trees, crowns, palms, lianas of the patch (static, built once per option set) */
export const JungleCanopy: React.FC<JungleOpts> = (o) => {
  const k = keyOf(o);
  const grp = useMemo(() => memo(`jc-${k}`, () => canopyGroup(o)).clone(), [k]); // eslint-disable-line react-hooks/exhaustive-deps
  return <primitive object={grp} dispose={null} />;
};

/** ground, understory plants, litter, rocks + the light shafts (`shafts` 0..1 = their brightness, fade them out above
 *  the canopy) */
export const JungleFloor: React.FC<JungleOpts & { shafts?: number; shaftColor?: string }> = ({ shafts = 1, shaftColor = "#ffe2a8", ...o }) => {
  const k = keyOf(o);
  const grp = useMemo(() => memo(`jf-${k}`, () => floorGroup(o)).clone(), [k]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <primitive object={grp} dispose={null} />
      <LightShafts opts={o} intensity={shafts} color={shaftColor} />
    </>
  );
};

// ---------------------------------------------------------------- light shafts + dust
const shaftMat = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
  uniforms: { uCol: { value: new THREE.Color() }, uI: { value: 1 }, uTime: { value: 0 } },
  vertexShader: `varying vec3 vN, vV; varying vec2 vUv;
    void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); vUv = uv; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: `uniform vec3 uCol; uniform float uI, uTime; varying vec3 vN, vV; varying vec2 vUv;
    ${NOISE_GLSL}
    void main(){
      float f = pow(abs(dot(normalize(vN), normalize(vV))), 2.2);
      float along = vUv.y;
      float fade = smoothstep(0.0, 0.12, along) * (1.0 - smoothstep(0.55, 0.95, along));
      float dust = 0.7 + 0.3 * ghNoise(vec2(along * 26.0 - uTime * 0.25, vUv.x * 6.0));
      gl_FragColor = vec4(uCol * f * fade * dust * uI * 0.16, 1.0);
    }`,
});
const LightShafts: React.FC<{ opts: JungleOpts; intensity: number; color: string }> = ({ opts, intensity, color }) => {
  const st = useStage();
  const L = jungleLayout(opts);
  const parts = useMemo(() => {
    const grp = new THREE.Group(), r = rng(4), mat = shaftMat();
    const up = new THREE.Vector3(0, 1, 0);
    for (const s of L.shafts) for (const k of [1, 0.6]) {
      const geo = new THREE.CylinderGeometry(s.rad * k, s.rad * k * 1.25, s.len, 16, 1, true);
      geo.translate(0, s.len / 2, 0);
      const m = new THREE.Mesh(geo, mat);
      m.quaternion.setFromUnitVectors(up, L.sun);
      m.position.set(s.g.x, floorY(L, s.g.x, s.g.z), s.g.z);
      m.renderOrder = 5;
      grp.add(m);
    }
    // dust motes drifting in the shafts
    const n = 90 * L.shafts.length, pos = new Float32Array(n * 3), seed = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const s = L.shafts[i % L.shafts.length], t = r() * 9, a = r() * 6.28, d = Math.sqrt(r()) * s.rad;
      const p = s.g.clone().addScaledVector(L.sun, t / L.sun.y * 0.9).add(new THREE.Vector3(Math.cos(a) * d, 0, Math.sin(a) * d));
      pos.set([p.x, p.y + 0.2, p.z], i * 3); seed[i] = r();
    }
    const pg = new THREE.BufferGeometry();
    pg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    pg.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
    const pm = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      uniforms: { uTime: { value: 0 }, uI: { value: 1 }, uPx: { value: 1 } },
      vertexShader: `attribute float aSeed; uniform float uTime, uPx; varying float vA;
        void main(){ vec3 p = position + vec3(sin(uTime * 0.3 + aSeed * 40.0), sin(uTime * 0.21 + aSeed * 17.0) * 0.6, cos(uTime * 0.27 + aSeed * 23.0)) * 0.35;
          vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(28.0 / -mv.z, 1.0, 6.0) * uPx; vA = 0.5 + 0.5 * sin(uTime * 1.3 + aSeed * 60.0); }`,
      fragmentShader: `uniform float uI; varying float vA; void main(){ vec2 p = gl_PointCoord * 2.0 - 1.0; float a = exp(-dot(p, p) * 3.0); gl_FragColor = vec4(vec3(1.0, 0.86, 0.55) * a * vA * uI * 0.9, 1.0); }`,
    });
    const pts = new THREE.Points(pg, pm);
    pts.frustumCulled = false; pts.renderOrder = 6;
    grp.add(pts);
    grp.position.set(...opts.center);
    return { grp, pm, mat };
  }, [L]); // eslint-disable-line react-hooks/exhaustive-deps
  const mat = parts.mat;
  (mat.uniforms.uCol.value as THREE.Color).set(color);
  mat.uniforms.uI.value = intensity; mat.uniforms.uTime.value = st.f / 30;
  parts.pm.uniforms.uTime.value = st.f / 30; parts.pm.uniforms.uI.value = intensity; parts.pm.uniforms.uPx.value = st.pxH / 1920;
  parts.grp.visible = intensity > 0.01 && L.shafts.length > 0;
  return <primitive object={parts.grp} dispose={null} />;
};
