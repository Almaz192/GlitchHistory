// Agent A's set for GH04 shot 8 (1976, "Number six hit him on a trail"): a footpath along a forested Blue Ridge crest.
// The trail runs along z (toward the viewer = +z), wiggling around x = trailX(z); the crest falls away to both sides
// (forest), the trail climbs gently toward -z, and beyond z ~ -400 the land drops to the valley so the BlueRidge
// layers show past the crest. trailGround(x, z) is the ground everywhere (put people on it).
// Built from: a fine vertex-coloured mesh around the walker (worn earth path, grass verges, leaf litter, grey rock),
// a coarse <Terrain> for the far land (its cells inside the fine box are sunk 2 m under it; the box edges lie on
// terrain grid lines, so nothing is coplanar), instanced oaks / maples off the path and grey boulders.
import React, { useMemo } from "react";
import * as THREE from "three";
import { fbm, rng, V3 } from "../util";
import { rockGeo } from "../foliage";
import { DeciduousForest, GREENS, Terrain } from "./forest";
import { StormPalette, Tint } from "./env";

export const trailX = (z: number) => 1.2 * Math.sin(z / 13 + 0.6) + 0.35 * Math.sin(z / 4.7 + 1.1);
export function trailGround(x: number, z: number) {
  const fall = 240 * (1 - Math.exp(-((x / 150) ** 2)));                         // the crest falls away to both sides
  const drop = z < -380 ? 320 * (1 - Math.exp(-(((-z - 380) / 260) ** 2))) : 0; // past the crest top: down to the valley
  const climb = 0.05 * Math.min(380, -z);                                        // the path climbs gently toward -z
  const bumps = 0.7 * fbm(x * 0.045, z * 0.045, 3, 4) + 0.1 * fbm(x * 0.5, z * 0.5, 2, 7);
  const far = 14 * fbm(x / 90, z / 90, 3, 11) * Math.min(1, Math.max(0, (Math.abs(x) - 30) / 60));
  // the path itself is a shallow worn groove
  const d = Math.abs(x - trailX(z));
  return climb - fall - drop + bumps + far - 0.06 * Math.max(0, 1 - d / 0.9);
}

// the fine box (on Terrain grid lines: area x0 = -720, z0 = -900, 10 m cells)
const BOX = { x0: -40, x1: 40, z0: -100, z1: 30 };
const inBox = (x: number, z: number) => x > BOX.x0 + 0.01 && x < BOX.x1 - 0.01 && z > BOX.z0 + 0.01 && z < BOX.z1 - 0.01;
const terrainGround = (x: number, z: number) => trailGround(x, z) - (inBox(x, z) ? 2 : 0);

function fineGeo() {
  const nx = 160, nz = 260;
  const g = new THREE.PlaneGeometry(BOX.x1 - BOX.x0, BOX.z1 - BOX.z0, nx, nz).rotateX(-Math.PI / 2)
    .translate((BOX.x0 + BOX.x1) / 2, 0, (BOX.z0 + BOX.z1) / 2);
  const p = g.attributes.position as THREE.BufferAttribute, col = new Float32Array(p.count * 3);
  const grass = new THREE.Color("#4a6234"), dry = new THREE.Color("#6a6a44"), earth = new THREE.Color("#7a6248"),
    litter = new THREE.Color("#5e4a34"), rock = new THREE.Color("#8c8b84"), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    p.setY(i, trailGround(x, z));
    const d = Math.abs(x - trailX(z));
    const n = fbm(x * 0.22, z * 0.22, 3, 2), m = fbm(x * 0.08 + 5, z * 0.08, 2, 3);
    c.copy(grass).lerp(dry, THREE.MathUtils.clamp(0.45 + n, 0, 1) * 0.55);
    c.lerp(litter, THREE.MathUtils.smoothstep(d, 3.5, 6.5) * 0.8);                        // leaf litter under the trees
    c.lerp(rock, THREE.MathUtils.smoothstep(m, 0.3, 0.48) * 0.7 * THREE.MathUtils.smoothstep(d, 1.2, 2));
    const path = 1 - THREE.MathUtils.smoothstep(d + 0.12 * fbm(x * 1.3, z * 1.3, 2, 8), 0.45, 0.85);
    c.lerp(earth.clone().multiplyScalar(0.9 + 0.2 * n), path);
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

export type TrailSetProps = { tint?: Tint | StormPalette; flash?: number; flashAt?: V3 };
export const TrailSet: React.FC<TrailSetProps> = ({ tint = "day", flash = 0, flashAt }) => {
  const parts = useMemo(() => {
    const ground = new THREE.Mesh(fineGeo(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
    ground.receiveShadow = true;
    const r = rng(17), bm: THREE.Matrix4[] = [], bc: THREE.Color[] = [];
    for (let k = 0; k < 46; k++) {
      const z = 18 - r() * 110, side = r() < 0.5 ? -1 : 1, x = trailX(z) + side * (1.6 + r() * 9), s = 0.35 + r() * r() * 1.6;
      bm.push(new THREE.Matrix4().compose(new THREE.Vector3(x, trailGround(x, z) + s * 0.12, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r() * 6.28, 0)), new THREE.Vector3(s, s * 0.75, s)));
      bc.push(new THREE.Color("#d0ccc0").multiplyScalar(0.85 + r() * 0.25));
    }
    const rocks = new THREE.InstancedMesh(rockGeo(31), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), bm.length);
    bm.forEach((m, i) => rocks.setMatrixAt(i, m)); bc.forEach((c, i) => rocks.setColorAt(i, c));
    rocks.castShadow = true; rocks.receiveShadow = true; rocks.frustumCulled = false;
    return { ground, rocks };
  }, []);
  return (
    <>
      <primitive object={parts.ground} dispose={null} />
      <primitive object={parts.rocks} dispose={null} />
      <Terrain id="gh04-trail-land" area={[-720, 720, -900, 60]} res={[144, 96]} ground={terrainGround} tint={tint} fogY={-200} fogH={120} flash={flash} flashAt={flashAt} />
      {/* woods on both sides of the path, thinning to a gap ahead so the sky and the far ridges show */}
      <DeciduousForest id="gh04-trail-near" area={[-40, 40, -100, 30]} ground={trailGround} count={420} size={[2.4, 4.0]} seed={21}
        keep={(x, z) => Math.abs(x - trailX(z)) > 4.2 + (z < -40 ? 2 : 0)} greens={GREENS.summer} />
      <DeciduousForest id="gh04-trail-far" area={[-260, 260, -420, -60]} ground={trailGround} count={1400} size={[3.0, 5.0]} seed={22}
        keep={(x, z) => Math.abs(x - trailX(z)) > 7 && !(Math.abs(x) < 40 && z > -100)} shadows={false} />
    </>
  );
};
