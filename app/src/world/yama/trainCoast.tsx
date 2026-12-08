// Video 03 "Yamaguchi" (owner: agent C) — the coast line at dawn, August 7 1945: a single track on a low embankment
// along the shore, the sea with the low sun and its glitter path, small hazy islands (an inland sea), a wooded hillside
// rising behind the line, black pines, telegraph poles with sagging wires, rocks on the beach.
//   <YamaCoast />   world frame: the track runs along +x at z = 0, rail tops at y = COAST.trackY; the sea is +z
//                   (waterline ≈ z 18), the hills rise toward -z. Pair with <YamaTrain> in <group position={[0, COAST.trackY, 0]}>.
//   DAWN (MoodState), DAWN_GRADE, COAST, coastH(x, z)
// Render-safe: geometry is built once (memo); lights, fog, sky and sea are written during render.
import React, { useMemo } from "react";
import * as THREE from "three";
import { useStage } from "../../engine/context";
import type { GradeParams } from "../../engine/grade";
import { WorldLights } from "../lights";
import { Sky, Clouds, CloudSpec } from "../sky";
import { Ocean } from "../ocean";
import { MoodState, sunAt } from "../moods";
import { clamp, fbm, instanced, lerp, mat4, memo, rng, setClock, smooth, useCamRange, V3, vnoise } from "../util";
import { rockGeo } from "../foliage";
import { Track } from "./train";

export const COAST = { trackY: 3.0, bedY: 2.1, shoreZ: 18, poleZ: -3.6, poleStep: 34 };

/** dawn over the inland sea: the sun just up over the water (toward +z), pink-orange horizon, violet zenith */
export const DAWN: MoodState = {
  sunDir: sunAt(196, 5), lightDir: sunAt(196, 11), sunCol: "#ffb784", sunI: 2.5,
  hemiSky: "#8e93bf", hemiGround: "#4a3c44", hemiI: 0.95,
  fog: "#d39c8c", fogNear: 120, fogFar: 2400,
  zenith: "#4c5c98", horizon: "#f7b28c", haze: "#dca49a", glow: "#ffb066", glowI: 1.25,
  disc: "sun", discI: 8, stars: 0,
  water: { deep: "#263c62", mid: "#3c5a82", lagoon: "#52809a", shallow: "#86a8a8", foam: "#ffe6d6", glint: 1 },
  leafLift: 0.3,
};
const ID = [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1];
const curve = (d: number[]) => ID.map((v, i) => +(v + (d[i] ?? 0)).toFixed(4));
export const DAWN_GRADE: GradeParams = { ky: curve([0.02, 0.008, -0.006, 0.004, 0.018, 0.008, -0.012]), sat: [0.96, 1.08, 1.06], tintS: [0.034, 0.008], tintM: [-0.01, 0.01], tintH: [-0.02, 0.014], vig: [0.26, 0.38] };

// ---------------------------------------------------------------- terrain
/** waterline z at x (matches the Ocean shader's straight-shore noise exactly: ghNoise == vnoise(., ., 0)) */
const shoreZ = (x: number) => COAST.shoreZ + 3 * vnoise(x * 0.035, 0.5) + 1.2 * vnoise(x * 0.13, 3.1);
/** ground height at (x, z) */
export function coastH(x: number, z: number) {
  const sz = shoreZ(x), d = sz - z;            // inland distance from the waterline
  const beachTop = sz - 5;
  if (z >= beachTop) {
    const rocks = Math.max(0, fbm(x * 0.35, z * 0.35, 3, 5) - 0.1) * 0.9 * smooth(-3, 1, d);
    return Math.max(-4, 0.12 * d) + rocks;
  }
  if (z >= 3.6) return lerp(COAST.bedY, 0.6, smooth(3.6, beachTop, z)) + 0.15 * fbm(x * 0.2, z * 0.2, 2, 2);
  if (z >= -4.2) return COAST.bedY;
  const u = -z - 4.2;
  return COAST.bedY + u * 0.2 + smooth(6, 90, u) * (22 + 34 * (fbm(x * 0.006, z * 0.007, 4, 9) * 0.5 + 0.5))
    + 2.2 * fbm(x * 0.045, z * 0.045, 3, 4) * smooth(2, 16, u);
}
const terrainGeo = () => memo("yama-coast-terrain", () => {
  const xs: number[] = [], zs: number[] = [];
  for (let x = -520; x <= 520; x += 4) xs.push(x);
  for (let z = -380; z < -60; z += 10) zs.push(z);
  for (let z = -60; z < -8; z += 3) zs.push(z);
  for (let z = -8; z < 30; z += 1) zs.push(z);
  for (let z = 30; z <= 90; z += 6) zs.push(z);
  const nx = xs.length, nz = zs.length, pos = new Float32Array(nx * nz * 3), col = new Float32Array(nx * nz * 3);
  const c = new THREE.Color(), sand = new THREE.Color("#b49b80"), rock = new THREE.Color("#6a625b"), grass = new THREE.Color("#5b6a3c"),
    grassD = new THREE.Color("#46572f"), forest = new THREE.Color("#33472c"), wet = new THREE.Color("#5c5249"), bed = new THREE.Color("#6c6656");
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = xs[i], z = zs[j], y = coastH(x, z), k = (j * nx + i) * 3;
    pos[k] = x; pos[k + 1] = y; pos[k + 2] = z;
    const sz = shoreZ(x), n = fbm(x * 0.08, z * 0.08, 3, 1) * 0.5 + 0.5;
    if (z > sz - 5.5) {
      c.copy(sand).lerp(rock, clamp(fbm(x * 0.3, z * 0.3, 2, 6) * 1.6 + 0.3)).lerp(wet, smooth(sz - 1.5, sz + 0.5, z));
    } else if (z > -4.4 && z < 3.8) c.copy(bed).lerp(grassD, 0.25 * n);
    else if (z >= 3.8) c.copy(grass).lerp(grassD, n);
    else c.copy(grassD).lerp(forest, smooth(-6, -40, z)).lerp(grass, 0.3 * n);
    c.multiplyScalar(0.9 + 0.2 * n);
    col[k] = c.r; col[k + 1] = c.g; col[k + 2] = c.b;
  }
  const idx: number[] = [];
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = j * nx + i, b = a + 1, d = a + nx, e = d + 1;
    idx.push(a, d, b, b, d, e);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
});

// ---------------------------------------------------------------- pines, rocks, poles, islands
/** a Japanese black pine: a leaning trunk and three or four flat cloud-like layers of needles */
const pineGeo = (seed: number) => memo(`yama-pine-${seed}`, () => {
  const r = rng(seed), gs: THREE.BufferGeometry[] = [];
  const lean = (r() - 0.5) * 0.5, H = 1;
  const trunk = new THREE.CylinderGeometry(0.035, 0.07, H, 7); trunk.translate(0, H / 2, 0); trunk.rotateZ(lean * 0.6);
  paint(trunk, "#3a2c24"); gs.push(trunk);
  const layers = 3 + Math.floor(r() * 2);
  for (let i = 0; i < layers; i++) {
    const t = 0.55 + (i / layers) * 0.5, s = 0.42 - i * 0.07 + r() * 0.08;
    const blob = new THREE.IcosahedronGeometry(1, 1);
    const p = blob.attributes.position;
    const ph = r() * 10;   // jitter by position (the icosahedron is non-indexed: equal corners must move together)
    for (let v = 0; v < p.count; v++) { const k = 0.85 + 0.3 * (vnoise(p.getX(v) * 2.1 + ph, p.getZ(v) * 2.1 + p.getY(v) * 1.7, seed) * 0.5 + 0.5); p.setXYZ(v, p.getX(v) * k, p.getY(v) * k, p.getZ(v) * k); }
    blob.scale(s, s * 0.32, s * 0.9);
    blob.translate(-Math.sin(lean * 0.6) * t + (r() - 0.5) * 0.25, t, (r() - 0.5) * 0.2);
    paint(blob, i % 2 ? "#2c4128" : "#324a2c", (x, y) => 0.8 + 0.5 * clamp(y - t + 0.1));
    gs.push(blob);
  }
  return mergeNI(gs);
});
function paint(g: THREE.BufferGeometry, hex: string, shade?: (x: number, y: number, z: number) => number) {
  const c = new THREE.Color(hex), p = g.attributes.position, a = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const k = shade ? shade(p.getX(i), p.getY(i), p.getZ(i)) : 1; a[i * 3] = c.r * k; a[i * 3 + 1] = c.g * k; a[i * 3 + 2] = c.b * k; }
  g.setAttribute("color", new THREE.BufferAttribute(a, 3));
}
function mergeNI(gs: THREE.BufferGeometry[]) {
  const ps: number[] = [], cs: number[] = [];
  for (const g0 of gs) {
    const g = g0.index ? g0.toNonIndexed() : g0, p = g.attributes.position, c = g.attributes.color;
    for (let i = 0; i < p.count; i++) { ps.push(p.getX(i), p.getY(i), p.getZ(i)); cs.push(c.getX(i), c.getY(i), c.getZ(i)); }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(ps, 3)); out.setAttribute("color", new THREE.Float32BufferAttribute(cs, 3));
  out.computeVertexNormals();
  return out;
}
const MATS = () => memo("yama-coast-mats", () => ({
  ground: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }),
  veg: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, flatShading: false }),
  pole: new THREE.MeshStandardMaterial({ color: "#3b2f27", roughness: 0.92 }),
  wire: new THREE.MeshBasicMaterial({ color: "#2a2426", fog: true }),
  island: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 }),
}));
const vegLayout = () => memo("yama-coast-veg", () => {
  const r = rng(21), pines: { m: THREE.Matrix4; seed: number }[] = [], rocks: THREE.Matrix4[] = [];
  for (let i = 0; i < 1400; i++) {
    const x = -480 + r() * 960, z = -6 - Math.pow(r(), 0.7) * 300;
    if (z > -5.5) continue;
    const y = coastH(x, z), s = (5 + r() * 6) * (z < -60 ? 1.3 : 1);
    pines.push({ m: mat4([x, y - 0.3, z], [0, r() * 6.28, 0], [s, s * (0.9 + r() * 0.3), s]), seed: i % 6 });
  }
  for (let i = 0; i < 520; i++) {
    const x = -480 + r() * 960, sz = shoreZ(x), z = sz - 4 + r() * 7, s = 0.5 + r() * r() * 2.4;
    rocks.push(mat4([x, coastH(x, z) - 0.15 * s, z], [r() * 0.4, r() * 6.28, r() * 0.4], [s * 1.3, s, s]));
  }
  return { pines, rocks };
});
const islandGeo = (seed: number) => memo(`yama-island-${seed}`, () => {
  const g = new THREE.SphereGeometry(1, 40, 14, 0, Math.PI * 2, 0, Math.PI / 2), p = g.attributes.position, r = rng(seed);
  const ph = r() * 10;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), y = p.getY(i), a = Math.atan2(z, x);
    const k = 1 + 0.25 * Math.sin(a * 3 + ph) + 0.15 * Math.sin(a * 7 + ph * 2);
    p.setXYZ(i, x * k, Math.pow(y, 0.8) * (0.7 + 0.5 * vnoise(x * 2 + ph, z * 2, seed)), z * k);
  }
  g.computeVertexNormals();
  paint(g, "#3b4d3a", (x, y) => 0.75 + 0.4 * y);
  return g;
});
export const COAST_ISLANDS: { at: V3; s: [number, number, number]; seed: number }[] = [
  { at: [-260, -2, 520], s: [180, 46, 120], seed: 1 }, { at: [120, -2, 780], s: [260, 70, 160], seed: 2 },
  { at: [420, -2, 600], s: [140, 34, 100], seed: 3 }, { at: [-620, -2, 1100], s: [340, 90, 200], seed: 4 },
  { at: [-60, -2, 1500], s: [420, 80, 220], seed: 5 }, { at: [700, -2, 1300], s: [300, 60, 180], seed: 6 },
];
export const DAWN_CLOUDS: CloudSpec[] = [
  { at: [-300, 220, 1500], size: 420, flat: 0.18 }, { at: [260, 260, 1700], size: 520, flat: 0.16 },
  { at: [700, 330, 1300], size: 380, flat: 0.2 }, { at: [-800, 300, 1200], size: 460, flat: 0.18 },
  { at: [0, 420, 900], size: 300, flat: 0.15 },
];

/** telegraph poles along the land side of the line, with two sagging wires (x from x0 to x1) */
const polesGeo = (x0: number, x1: number) => memo(`yama-poles-${x0}-${x1}`, () => {
  const poles: THREE.BufferGeometry[] = [], wires: THREE.BufferGeometry[] = [];
  const top = (x: number) => COAST.bedY + 7.2 + 0 * x;
  for (let x = Math.ceil((x0 - 10) / COAST.poleStep) * COAST.poleStep + 10; x <= x1; x += COAST.poleStep) {
    const g = new THREE.CylinderGeometry(0.09, 0.13, 7.6, 8); g.translate(x, COAST.bedY + 3.6, COAST.poleZ); poles.push(g);
    const arm = new THREE.BoxGeometry(0.1, 0.1, 1.5); arm.translate(x, top(x) - 0.4, COAST.poleZ); poles.push(arm);
    if (x + COAST.poleStep <= x1) for (const dz of [-0.6, 0.6]) {
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k <= 12; k++) { const t = k / 12; pts.push(new THREE.Vector3(x + t * COAST.poleStep, top(x) - 0.33 - 0.9 * 4 * t * (1 - t), COAST.poleZ + dz)); }
      wires.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.025, 4));
    }
  }
  return { poles: mergeP(poles), wires: mergeP(wires) };
});
function mergeP(gs: THREE.BufferGeometry[]) {
  const ps: number[] = [], ns: number[] = [];
  for (const g0 of gs) {
    const g = g0.index ? g0.toNonIndexed() : g0, p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) { ps.push(p.getX(i), p.getY(i), p.getZ(i)); ns.push(n.getX(i), n.getY(i), n.getZ(i)); }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(ps, 3)); out.setAttribute("normal", new THREE.Float32BufferAttribute(ns, 3));
  return out;
}

export type YamaCoastProps = {
  mood?: MoodState;
  shadowTarget?: V3;          // centre of the sun's shadow box (default: the camera's look point)
  shadowSize?: number;        // half-size, m (default 40)
  track?: [number, number];   // stretch of track to draw (default -500..500)
  near?: number; far?: number;
};
export const YamaCoast: React.FC<YamaCoastProps> = ({ mood = DAWN, shadowTarget, shadowSize = 40, track = [-500, 500], near = 0.1, far = 4000 }) => {
  const st = useStage();
  useCamRange(near, far);
  setClock(st.f, 0.3, 0);
  const M = MATS(), V = vegLayout();
  const groups = useMemo(() => {
    const bySeed = new Map<number, THREE.Matrix4[]>();
    V.pines.forEach((p) => { const l = bySeed.get(p.seed) ?? []; l.push(p.m); bySeed.set(p.seed, l); });
    const pineMeshes = [...bySeed.entries()].map(([s, ms]) => instanced(pineGeo(s), M.veg, ms, undefined, [true, true]));
    const rockMesh = instanced(rockGeo(17), M.veg, V.rocks, undefined, [true, true]);
    return { pineMeshes, rockMesh };
  }, [V, M]);
  const poles = polesGeo(track[0], track[1]);
  return (
    <>
      <WorldLights mood={mood} target={shadowTarget ?? st.cam.look} shadowSize={shadowSize} shadowMap={2048} />
      <Sky mood={mood} discSize={1.4} />
      <Clouds mood={mood} clouds={DAWN_CLOUDS} seed={3} />
      <Ocean mood={mood} shore={{ p: [0, COAST.shoreZ], n: [0, -1] }} reef={false} amp={0.6} />
      <mesh geometry={terrainGeo()} material={M.ground} receiveShadow castShadow />
      {groups.pineMeshes.map((m, i) => <primitive key={i} object={m} />)}
      <primitive object={groups.rockMesh} />
      {COAST_ISLANDS.map((is, i) => <mesh key={i} geometry={islandGeo(is.seed)} material={M.island} position={is.at} scale={is.s} />)}
      <mesh geometry={poles.poles} material={M.pole} castShadow receiveShadow />
      <mesh geometry={poles.wires} material={M.wire} />
      <group position={[0, COAST.trackY, 0]}><Track x0={track[0]} x1={track[1]} /></group>
    </>
  );
};
