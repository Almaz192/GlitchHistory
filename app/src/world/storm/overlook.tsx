// Agent A's sets for GH04 shots 1 (hook) and 10a: a Blue Ridge OVERLOOK — a grassy rock ledge at the origin with a low
// dry-stone wall along its edge (z = WALL_Z), the mountainside dropping ~390 m into the valley toward -z (forested
// terrain + instanced oak / maple trees), the BlueRidge layers beyond and the storm above. The viewer looks toward -z.
// overlookGround(x, z) is the ground height everywhere (put people / props on it).
import React, { useMemo } from "react";
import * as THREE from "three";
import { fbm, rng, V3 } from "../util";
import { rockGeo } from "../foliage";
import { DeciduousForest, GREENS, Terrain } from "./forest";
import { paletteOf, StormPalette, Tint } from "./env";

export const EDGE_Z = -5.5;          // where the ledge ends and the drop begins
export const WALL_Z = -4.6;          // stone wall centre line
export function overlookGround(x: number, z: number) {
  const n = 0.16 * fbm(x * 0.05 + 3, z * 0.05, 3, 4) + 0.03 * fbm(x * 0.7, z * 0.7, 2, 9);
  const side = 0.0022 * x * x;                                  // the ledge sits on a spur: higher to the sides
  if (z >= EDGE_Z) return n + side;
  const d = EDGE_Z - z;
  return n + side * Math.exp(-d / 60) - (385 * (1 - Math.exp(-d / 230)) + 7 * (1 - Math.exp(-d / 2.5)))
    + 22 * fbm(x / 70, z / 70, 3, 12) * Math.min(1, d / 45);
}

const stoneMat = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
const grassMat = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });

/** the ledge ground (z from EDGE_Z toward the viewer): grass, worn earth by the wall, grey rock patches */
function ledgeGeo() {
  const x0 = -60, x1 = 60, z0 = EDGE_Z, z1 = 60, nx = 120, nz = 66;
  const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx, nz).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
  const p = g.attributes.position as THREE.BufferAttribute, col = new Float32Array(p.count * 3);
  const grass = new THREE.Color("#55703a"), dry = new THREE.Color("#7d7a4c"), earth = new THREE.Color("#6a5a46"), rock = new THREE.Color("#8a8a84");
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    p.setY(i, overlookGround(x, z));
    const n = fbm(x * 0.18, z * 0.18, 3, 2), m = fbm(x * 0.06 + 5, z * 0.06, 2, 3);
    c.copy(grass).lerp(dry, THREE.MathUtils.clamp(0.5 + n, 0, 1) * 0.5);
    c.lerp(earth, THREE.MathUtils.clamp(1 - Math.abs(z - WALL_Z - 1.6) / 2.2, 0, 1) * 0.6 * (Math.abs(x) < 9 ? 1 : 0.3));
    c.lerp(rock, THREE.MathUtils.smoothstep(m, 0.25, 0.45) * 0.75);
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/** one fieldstone (radius ~1, flat): an irregular lump (displaced icosahedron) cut by a few random planes into big flat
 *  faces (split / weathered fieldstone), flat-shaded so the cuts read as angular facets. Colour varies smoothly over
 *  the stone: grey with ochre stains, moss patches only on the upward faces, small pale lichen spots. Displacement and
 *  cuts are functions of the vertex position, so shared corners stay together (closed, no cracks). */
function fieldstoneGeo(seed: number) {
  const g = new THREE.IcosahedronGeometry(1, 2);
  const p = g.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3();
  const r = rng(seed * 13 + 1);
  const cuts = Array.from({ length: 10 }, (_, i) => {
    const n = new THREE.Vector3(r() - 0.5, (r() - 0.5) * 0.8, r() - 0.5).normalize();
    if (i === 0) n.set((r() - 0.5) * 0.25, 1, (r() - 0.5) * 0.25).normalize();      // the flat top
    if (i === 1) n.set((r() - 0.5) * 0.25, -1, (r() - 0.5) * 0.25).normalize();     // the bed
    return { n, d: i < 2 ? 0.55 + r() * 0.12 : 0.6 + r() * 0.16 };
  });
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    v.multiplyScalar(1 + 0.16 * fbm(v.x * 1.4 + seed, v.z * 1.4 + v.y * 0.8, 2, seed));
    for (const c of cuts) { const k = v.dot(c.n) - c.d; if (k > 0) v.addScaledVector(c.n, -k); }
    v.y *= 0.62;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();               // non-indexed: one normal per triangle; coplanar cut faces read as one face
  const col = new Float32Array(p.count * 3), c = new THREE.Color(), n = g.attributes.normal as THREE.BufferAttribute;
  const grey = new THREE.Color("#b4b2aa"), ochre = new THREE.Color("#a68e66"), moss = new THREE.Color("#5d7140"), lichen = new THREE.Color("#cfcdb8");
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), up = n.getY(i);
    c.copy(grey).multiplyScalar(0.92 + 0.14 * fbm(x * 3 + seed, z * 3 + y * 2, 2, seed + 2));
    c.lerp(ochre, THREE.MathUtils.clamp(fbm(x * 1.5 + seed, z * 1.5 - y, 2, seed + 5) * 2.2 + 0.1, 0, 0.6));
    c.lerp(moss, 0.8 * THREE.MathUtils.smoothstep(up, 0.55, 0.85) * THREE.MathUtils.smoothstep(fbm(x * 2.4 - seed, z * 2.4, 2, seed + 7), 0.08, 0.22));
    c.lerp(lichen, 0.55 * THREE.MathUtils.smoothstep(fbm(x * 7 + seed, z * 7 + y * 7, 2, seed + 9), 0.24, 0.32));
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return g;
}
const STONE_VARIANTS = 5;

/** a low dry-stone wall from x0 to x1 along z, ~0.7 m high: two courses of flat fieldstones + cap stones */
function wallGeo(x0: number, x1: number, z: number, seed: number) {
  const r = rng(seed), mats: THREE.Matrix4[][] = Array.from({ length: STONE_VARIANTS }, () => []), cols: THREE.Color[][] = Array.from({ length: STONE_VARIANTS }, () => []);
  const tints = ["#d8d6cf", "#cfc9bb", "#d6c7a6", "#c4c8bd", "#dcd8cc"].map((h) => new THREE.Color(h));
  for (let row = 0; row < 3; row++) {
    let x = x0 + r() * 0.3;
    while (x < x1) {
      const w = 0.42 + r() * 0.4, h = row === 2 ? 0.17 + r() * 0.05 : 0.24 + r() * 0.08, y = row * 0.24 + h * 0.5;
      const gy = overlookGround(x + w / 2, z), v = Math.floor(r() * STONE_VARIANTS);
      mats[v].push(new THREE.Matrix4().compose(new THREE.Vector3(x + w / 2, gy + y - 0.04, z + (r() - 0.5) * 0.08),
        new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * 0.12, r() * 6.28, (r() - 0.5) * 0.14)),
        new THREE.Vector3(w * 0.55, h * 1.05, row === 2 ? 0.34 : 0.3)));
      cols[v].push(tints[Math.floor(r() * tints.length)].clone().multiplyScalar(0.9 + r() * 0.15));
      x += w * 0.9;
    }
  }
  return { mats, cols };
}

export type OverlookProps = { tint?: Tint | StormPalette; flash?: number; flashAt?: V3; trees?: boolean; wall?: boolean; wallFrom?: number; wallTo?: number; /** valley fog [y, thickness] on the slope terrain (default [-300, 150]) */ fog?: [number, number] };
export const Overlook: React.FC<OverlookProps> = ({ tint = "day", flash = 0, flashAt, trees = true, wall = true, wallFrom = -9, wallTo = 9, fog = [-300, 150] }) => {
  const parts = useMemo(() => {
    const ledge = new THREE.Mesh(ledgeGeo(), grassMat()); ledge.receiveShadow = true;
    const w = wallGeo(wallFrom, wallTo, WALL_Z, 5);
    const stoneM = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.93 });
    const wall = new THREE.Group();
    w.mats.forEach((ms, v) => {
      if (!ms.length) return;
      const im = new THREE.InstancedMesh(fieldstoneGeo(11 + v * 7), stoneM, ms.length);
      ms.forEach((m, i) => im.setMatrixAt(i, m)); w.cols[v].forEach((c, i) => im.setColorAt(i, c));
      im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; wall.add(im);
    });
    // boulders on the ledge and at the brink
    const r = rng(8), bm: THREE.Matrix4[] = [];
    for (const [x, z, s] of [[-12, -3.5, 1.6], [-14.5, 1, 1.1], [13, -4.2, 1.9], [16, 2.5, 1.2], [-10.5, -6.5, 2.4], [11.5, -7, 2.8], [-22, -2, 2.2], [24, -1, 2.6]] as V3[]) {
      bm.push(new THREE.Matrix4().compose(new THREE.Vector3(x, overlookGround(x, z) + s * 0.15, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r() * 6, 0)), new THREE.Vector3(s, s * 0.8, s)));
    }
    const rocks = new THREE.InstancedMesh(rockGeo(22), stoneMat(), bm.length);
    bm.forEach((m, i) => rocks.setMatrixAt(i, m)); rocks.castShadow = true; rocks.receiveShadow = true; rocks.frustumCulled = false;
    return { ledge, wall, rocks };
  }, [wallFrom, wallTo]);
  const pal = paletteOf(tint);
  void pal;
  return (
    <>
      <primitive object={parts.ledge} dispose={null} />
      {wall && <primitive object={parts.wall} dispose={null} />}
      <primitive object={parts.rocks} dispose={null} />
      <Terrain id="gh04-overlook-slope" area={[-1100, 1100, -1000, EDGE_Z]} res={[220, 140]} ground={overlookGround} tint={tint} fogY={fog[0]} fogH={fog[1]} flash={flash} flashAt={flashAt} />
      {trees && <>
        {/* the slope below the edge: dense canopy */}
        <DeciduousForest id="gh04-ov-slope" area={[-260, 260, -330, -9]} ground={overlookGround} count={1500} size={[3.2, 5.2]} seed={3}
          keep={(x, z) => !(Math.abs(x) < 9 && z > -14)} shadows={false} />
        {/* the woods on both sides of the ledge (frame the view) */}
        <DeciduousForest id="gh04-ov-sides" area={[-70, 70, -9, 60]} ground={overlookGround} count={140} size={[2.6, 4.0]} seed={9}
          keep={(x) => Math.abs(x) > 19} greens={GREENS.summer} />
      </>}
    </>
  );
};
