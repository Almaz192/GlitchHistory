// <Island>: a small Lubang-like jungle island at toy scale (~700 x 330 m, hills to ~65 m): beach ring, ragged jungle
// edge with coconut palms, a lumpy canopy carpet (instanced cauliflower crowns), a few coastal rocks. The shape is an
// analytic wobbly ellipse; islandD() (metres to the coast, + inland) has a GLSL twin used by <Ocean> for the lagoon,
// reef ring and shore foam. A flat plateau at ISLAND.spot hosts the detailed jungle patch (<JungleCanopy>/<JungleFloor>)
// where shot 1 dives in and shot 5 rises out; the far crowns leave that patch empty.
import React, { useMemo } from "react";
import * as THREE from "three";
import { blobCrownGeo, MATS, palmGeo, rockGeo } from "./foliage";
import { clamp, fbm, instanced, jitter, lerp, mat4, memo, rng, smooth, V3 } from "./util";

const ROT = (-25 * Math.PI) / 180;
export const ISLAND = {
  a: 340, b: 158, rot: ROT,
  /** detailed jungle patch: centre (x, z), radius; y is filled in below (plateau height) */
  spot: { x: 34, z: 18, r: 46, y: 0 },
};
const cr = Math.cos(ROT), sr = Math.sin(ROT);
const W = [[3, 0.8, 0.07], [5, 2.1, 0.05], [9, 0.3, 0.025], [17, 1.7, 0.012]] as const;

/** signed distance to the coast in ~metres (+ inland) */
export function islandD(x: number, z: number) {
  const lx = cr * x + sr * z, lz = -sr * x + cr * z, A = ISLAND.a, B = ISLAND.b;
  const e = Math.max(0.03, Math.hypot(lx / A, lz / B)), th = Math.atan2(lz / B, lx / A);
  let w = 1;
  for (const [k, p, amp] of W) w += amp * Math.sin(k * th + p);
  const g = Math.hypot(lx / (A * A), lz / (B * B)) / e;
  return (w - e) / Math.max(g, 1 / A);
}
export const ISLAND_GLSL = /* glsl */ `
float islandD(vec2 p) {
  const float A = ${ISLAND.a.toFixed(1)}, B = ${ISLAND.b.toFixed(1)}, cr = ${cr.toFixed(6)}, sr = ${sr.toFixed(6)};
  float lx = cr * p.x + sr * p.y, lz = -sr * p.x + cr * p.y;
  float e = max(0.03, length(vec2(lx / A, lz / B))), th = atan(lz / B, lx / A);
  float w = 1.0 ${W.map(([k, p, a]) => `+ ${a.toFixed(4)} * sin(${k.toFixed(1)} * th + ${p.toFixed(3)})`).join(" ")};
  float g = length(vec2(lx / (A * A), lz / (B * B))) / e;
  return (w - e) / max(g, 1.0 / A);
}`;

function rawHeight(x: number, z: number) {
  const d = islandD(x, z);
  if (d < 0) return Math.max(-14, d * 0.3);
  const lx = cr * x + sr * z, lz = -sr * x + cr * z, A = ISLAND.a, B = ISLAND.b;
  const beach = 2.0 * smooth(0, 20, d);
  const ridge = 46 * Math.exp(-((lz / (B * 0.48)) ** 2)) * (0.55 + 0.45 * Math.cos((lx / A) * Math.PI * 1.1 + 0.4));
  const peak = 30 * Math.exp(-(((lx + A * 0.42) / 70) ** 2 + ((lz - 10) / 55) ** 2)) + 22 * Math.exp(-(((lx - A * 0.38) / 60) ** 2 + ((lz + 18) / 50) ** 2));
  const bumps = 9 * fbm(x / 70, z / 70, 4, 3) + 4 * fbm(x / 22, z / 22, 2, 9);
  return beach + smooth(12, 85, d) * Math.max(0, 6 + ridge + peak + bumps);
}
ISLAND.spot.y = Math.round(rawHeight(ISLAND.spot.x, ISLAND.spot.z) * 10) / 10;
/** island ground height (m) at world x, z (plateau at the jungle patch) */
export function islandHeight(x: number, z: number) {
  const h = rawHeight(x, z), s = ISLAND.spot, d = Math.hypot(x - s.x, z - s.z);
  return lerp(s.y, h, smooth(s.r + 4, s.r + 30, d));
}
export const ISLAND_SPOT: V3 = [ISLAND.spot.x, ISLAND.spot.y, ISLAND.spot.z];

// ---------------------------------------------------------------- terrain
const SAND = new THREE.Color("#ecd3a0"), WET = new THREE.Color("#c4a476"), GRASS = new THREE.Color("#86a04c"), FLOOR = new THREE.Color("#4a6a32"),
  ROCK = new THREE.Color("#8a7c68"), DEEPG = new THREE.Color("#3c5a2c");
function terrainGeo() {
  const A = ISLAND.a * 1.12, B = ISLAND.b * 1.25, step = 2.5;
  const nx = Math.ceil((2 * A) / step), nz = Math.ceil((2 * B) / step);
  const g = new THREE.PlaneGeometry(2 * A, 2 * B, nx, nz);
  g.rotateX(-Math.PI / 2);
  g.deleteAttribute("uv");
  const p = g.attributes.position, cl = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const lx = p.getX(i), lz = p.getZ(i);
    const x = cr * lx - sr * lz, z = sr * lx + cr * lz;          // local -> world
    const h = islandHeight(x, z), d = islandD(x, z);
    p.setXYZ(i, x, h, z);
    const n = fbm(x / 9, z / 9, 3, 5);
    // slope from finite differences
    const sl = Math.hypot(islandHeight(x + 2, z) - islandHeight(x - 2, z), islandHeight(x, z + 2) - islandHeight(x, z - 2)) / 4;
    if (d < 1.2 + n * 0.8) c.copy(WET);
    else c.copy(SAND).lerp(WET, clamp(0.15 + n * 0.2)).multiplyScalar(0.97 + n * 0.06);
    c.lerp(GRASS, smooth(15, 24, d + n * 5));
    c.lerp(FLOOR, smooth(22, 34, d + n * 6));
    c.lerp(DEEPG, clamp(0.3 + n * 0.5) * smooth(30, 60, d));
    c.lerp(ROCK, smooth(0.55, 0.9, sl + n * 0.15));
    cl.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(cl, 3));
  g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------- far forest
const CANOPY = ["#2f6a36", "#3b7a38", "#4a8a3c", "#2a5e3a", "#558f3e", "#3f7040", "#62983f", "#356a2e"];
type Inst = { m: THREE.Matrix4[]; c: THREE.Color[] };
function forest(seed: number) {
  const r = rng(seed), crowns: Inst[] = [{ m: [], c: [] }, { m: [], c: [] }, { m: [], c: [] }];
  const palms: Inst[] = [{ m: [], c: [] }, { m: [], c: [] }, { m: [], c: [] }], rocks: Inst = { m: [], c: [] };
  const s = ISLAND.spot, step = 7.2, A = ISLAND.a * 1.1, B = ISLAND.b * 1.2;
  for (let lx = -A; lx < A; lx += step) for (let lz = -B; lz < B; lz += step) {
    const jx = lx + (r() - 0.5) * step * 0.9, jz = lz + (r() - 0.5) * step * 0.9;
    const x = cr * jx - sr * jz, z = sr * jx + cr * jz, d = islandD(x, z), n = fbm(x / 40, z / 40, 3, 11);
    const ds = Math.hypot(x - s.x, z - s.z);
    if (d < 21 + n * 10 || ds < s.r - 3) continue;
    const edge = smooth(21, 45, d), rad = lerp(3.2, 5.6, edge) * (0.8 + r() * 0.45) * (ds < s.r + 25 ? 1.15 : 1);
    const lift = lerp(0.6, 1.25, edge) * rad + lerp(0, 9, smooth(30, 70, d)) + (ds < s.r + 30 ? 6 * smooth(s.r + 30, s.r, ds) : 0);
    const k = Math.floor(r() * 3);
    crowns[k].m.push(mat4([x, islandHeight(x, z) + lift, z], [0, r() * 6.28, 0], [rad * (0.95 + r() * 0.15), rad * (0.8 + r() * 0.3), rad * (0.95 + r() * 0.15)]));
    crowns[k].c.push(jitter(CANOPY[Math.floor(r() * CANOPY.length)], r, 0.012, 0.06, 0.05));
  }
  // coconut palms along the top of the beach
  for (let i = 0; i < 2600; i++) {
    const th = r() * Math.PI * 2, e = 0.82 + r() * 0.2;
    const lx = Math.cos(th) * ISLAND.a * e, lz = Math.sin(th) * ISLAND.b * e, x = cr * lx - sr * lz, z = sr * lx + cr * lz, d = islandD(x, z);
    if (d < 13 || d > 30 || r() > 0.35) continue;
    const k = Math.floor(r() * 3);
    palms[k].m.push(mat4([x, islandHeight(x, z) - 0.2, z], [0, r() * 6.28, 0], 0.85 + r() * 0.5));
    palms[k].c.push(jitter("#ffffff", r, 0, 0, 0.05));
  }
  // coastal rocks on the headlands
  for (let i = 0; i < 60000 && rocks.m.length < 70; i++) {
    const lx = (r() * 2 - 1) * ISLAND.a * 1.1, lz = (r() * 2 - 1) * ISLAND.b * 1.2, x = cr * lx - sr * lz, z = sr * lx + cr * lz, d = islandD(x, z);
    if (d < -6 || d > 4 || fbm(x / 50, z / 50, 2, 4) < 0.2) continue;
    const sc = 1.5 + r() * 4.5;
    rocks.m.push(mat4([x, islandHeight(x, z) - sc * 0.2, z], [0, r() * 6.28, 0], [sc * (1 + r() * 0.5), sc, sc]));
    rocks.c.push(jitter("#ffffff", r, 0, 0, 0.08));
  }
  return { crowns, palms, rocks };
}

const islandParts = () => memo("gh-island", () => {
  const M = MATS(), ground = new THREE.Mesh(terrainGeo(), M.ground);
  ground.receiveShadow = true; ground.castShadow = true;
  const f = forest(7);
  const crownGeos = [blobCrownGeo(1), blobCrownGeo(2), blobCrownGeo(3)];
  const palmGeos = [palmGeo(11, { height: 9, lean: 1.8 }), palmGeo(12, { height: 11, lean: 3.2 }), palmGeo(13, { height: 7.5, lean: 0.8 })];
  const rock = rockGeo(5);
  const group = new THREE.Group();
  group.add(ground);
  f.crowns.forEach((x, i) => group.add(instanced(crownGeos[i], M.crown, x.m, x.c)));
  f.palms.forEach((x, i) => group.add(instanced(palmGeos[i], M.palm, x.m, x.c)));
  group.add(instanced(rock, M.bark, f.rocks.m, f.rocks.c));
  return group;
});

/** the island (terrain + far forest + beach palms + rocks). Static: build cost is paid once per page. */
export const Island: React.FC = () => {
  const g = useMemo(() => islandParts().clone(), []);
  return <primitive object={g} dispose={null} />;
};
