// Video 03 "Yamaguchi" (owner: agent C) — Nagasaki harbour, the morning of August 9 1945, seen from high over the
// south of the bay: a long narrow harbour running north between steep green hills, the town's grey-tiled houses packed
// on the lower slopes, the shipyard on the west bank (long sheds with sawtooth roofs, a tall hammerhead crane, a hull on
// the slipway), small boats; the Urakami valley closes the bay to the north, beyond its hills (3 km away) the cloud.
//   <NagasakiHarbour />   world frame: north = -z, east = +x; water level y = 0
//   HARBOUR (key places), HARBOUR_MORNING (MoodState), HARBOUR_GRADE, harbourH(x, z)
// Render-safe: geometry is built once (memo); lights, fog, sky and sea are written during render.
import React, { useMemo } from "react";
import * as THREE from "three";
import { useStage } from "../../engine/context";
import type { GradeParams } from "../../engine/grade";
import { WorldLights } from "../lights";
import { Sky, Clouds, CloudSpec } from "../sky";
import { Ocean } from "../ocean";
import { MoodState, sunAt } from "../moods";
import { fbm, instanced, lerp, mat4, memo, rng, setClock, smooth, useCamRange, V3 } from "../util";

export const HARBOUR = {
  /** the cloud's base: north beyond the Urakami hills, ~3 km from the shipyard */
  cloud: [-150, 0, -3300] as V3,
  /** the shipyard office (2nd floor) on the west bank: its window looks north-east up the harbour */
  office: [-430, 7, -40] as V3,
  crane: [-392, 0, -180] as V3,
};
export const HARBOUR_MORNING: MoodState = {
  sunDir: sunAt(118, 46), sunCol: "#fff0da", sunI: 2.8, hemiSky: "#bcd2ea", hemiGround: "#7a6e5a", hemiI: 1.05,
  fog: "#cbd6df", fogNear: 400, fogFar: 7000,
  zenith: "#5d8ccc", horizon: "#e4ecf0", haze: "#d4dee5", glow: "#fff2d8", glowI: 0.5,
  disc: "sun", discI: 7, stars: 0,
  water: { deep: "#1f4862", mid: "#2b627c", lagoon: "#3a7a86", shallow: "#5a9692", foam: "#f4f4ee", glint: 0.7 },
  leafLift: 0.4,
};
const ID = [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1];
const curve = (d: number[]) => ID.map((v, i) => +(v + (d[i] ?? 0)).toFixed(4));
export const HARBOUR_GRADE: GradeParams = { ky: curve([0.018, 0.01, 0.002, 0.008, 0.014, 0.004, -0.01]), sat: [0.96, 1.04, 1.0], tintS: [0.012, -0.004], tintM: [-0.004, 0.002], tintH: [-0.01, 0.006], vig: [0.22, 0.42] };

// ---------------------------------------------------------------- terrain: the bay between hills
const bayX = (z: number) => -20 + 70 * Math.sin(z * 0.0011 + 0.4);
const bayW = (z: number) => z > 300 ? 420 : z > -1500 ? lerp(140, 420, smooth(-1500, 300, z)) : lerp(0, 140, smooth(-1950, -1500, z));
export function harbourH(x: number, z: number) {
  const d = Math.abs(x - bayX(z)) - bayW(z);
  const n = fbm(x * 0.004, z * 0.004, 4, 3);
  if (d < 0) return -6 + 4 * smooth(-40, 0, d);
  const flat = 3 + 1.2 * fbm(x * 0.03, z * 0.03, 2, 1);                       // quays and the shore flats
  const hill = smooth(40, 900, d) * (150 + 140 * n) + Math.max(0, d - 40) * 0.12 + 18 * fbm(x * 0.012, z * 0.012, 3, 7) * smooth(60, 300, d);
  // the Urakami valley floor north of the bay: lower, then the far ridges
  const north = z < -1800 ? smooth(-1800, -2600, z) : 0;
  return flat + hill * (1 - 0.55 * north) + north * (60 + 90 * fbm(x * 0.003, z * 0.003, 3, 11)) * smooth(-2300, -3000, z);
}
const terrainGeo = () => memo("yama-harbour-terrain", () => {
  const xs: number[] = [], zs: number[] = [];
  for (let x = -2600; x <= 2600; x += 20) xs.push(x);
  for (let z = -4200; z < -2000; z += 60) zs.push(z);
  for (let z = -2000; z <= 1400; z += 18) zs.push(z);
  const nx = xs.length, nz = zs.length, pos = new Float32Array(nx * nz * 3), col = new Float32Array(nx * nz * 3);
  const c = new THREE.Color(), quay = new THREE.Color("#8a8476"), town = new THREE.Color("#7e7a6c"), green = new THREE.Color("#4d6a3c"),
    forest = new THREE.Color("#3a5532"), far = new THREE.Color("#55705a"), bed = new THREE.Color("#3c4a48");
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = xs[i], z = zs[j], y = harbourH(x, z), k = (j * nx + i) * 3;
    pos[k] = x; pos[k + 1] = y; pos[k + 2] = z;
    const n = fbm(x * 0.01, z * 0.01, 3, 5) * 0.5 + 0.5;
    if (y < 0) c.copy(bed);
    else if (y < 6) c.copy(quay);
    else if (y < 70) c.copy(town).lerp(green, smooth(30, 70, y) * 0.8 + 0.2 * n);
    else c.copy(green).lerp(forest, n);
    if (z < -2200) c.lerp(far, 0.4);
    c.multiplyScalar(0.88 + 0.24 * n);
    col[k] = c.r; col[k + 1] = c.g; col[k + 2] = c.b;
  }
  const idx: number[] = [];
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i, b = a + 1, d = a + nx, e = d + 1; idx.push(a, d, b, b, d, e); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
});

// ---------------------------------------------------------------- town: houses on the lower slopes
const houseGeos = () => memo("yama-harbour-house", () => {
  const body = new THREE.BoxGeometry(1, 1, 1); body.translate(0, 0.5, 0);
  const roof = new THREE.ConeGeometry(0.78, 1, 4, 1); roof.rotateY(Math.PI / 4); roof.translate(0, 0.5, 0);   // base at 0, apex at 1
  return { body, roof };
});
const townLayout = () => memo("yama-harbour-town", () => {
  const r = rng(77), body: THREE.Matrix4[] = [], roof: THREE.Matrix4[] = [], bc: THREE.Color[] = [], rc: THREE.Color[] = [];
  const walls = ["#d8d0bc", "#cfc4ae", "#b9ad96", "#8f7f6a", "#e2dccb"], roofs = ["#4a4e56", "#3e434b", "#575b62", "#5a4e46"];
  for (let i = 0; i < 26000 && body.length < 5200; i++) {
    const x = -1500 + r() * 3000, z = -2000 + r() * 2600;
    const y = harbourH(x, z);
    if (y < 3.5 || y > 75) continue;
    const dens = fbm(x * 0.006, z * 0.006, 2, 9) * 0.5 + 0.5;
    if (r() > 0.25 + dens * 0.9) continue;
    const slope = Math.abs(harbourH(x + 6, z) - harbourH(x - 6, z)) + Math.abs(harbourH(x, z + 6) - harbourH(x, z - 6));
    if (slope > 14) continue;
    const w = 7 + r() * 6, d = 6 + r() * 5, h = 4.5 + r() * (r() < 0.15 ? 5 : 2), rot = (r() - 0.5) * 0.5;
    body.push(mat4([x, y - 0.5, z], [0, rot, 0], [w, h, d]));
    roof.push(mat4([x, y - 0.5 + h, z], [0, rot, 0], [w * 1.08, 2.2 + r() * 1.2, d * 1.08]));
    bc.push(new THREE.Color(walls[Math.floor(r() * walls.length)]).multiplyScalar(0.9 + r() * 0.15));
    rc.push(new THREE.Color(roofs[Math.floor(r() * roofs.length)]).multiplyScalar(0.85 + r() * 0.2));
  }
  return { body, roof, bc, rc };
});

// ---------------------------------------------------------------- the shipyard: sheds, crane, a hull on the slipway, boats
const yardGeo = () => memo("yama-harbour-yard", () => {
  const gs: { g: THREE.BufferGeometry; c: string }[] = [];
  const box = (w: number, h: number, d: number, at: V3, c: string, ry = 0) => { const g = new THREE.BoxGeometry(w, h, d); g.rotateY(ry); g.translate(at[0], at[1] + h / 2, at[2]); gs.push({ g, c }); };
  // sheds along the west quay, sawtooth roofs
  for (let i = 0; i < 7; i++) {
    const z = 260 - i * 95, x = bayX(z) - bayW(z) - 55, y = harbourH(x, z);
    box(60, 16, 80, [x, y - 1, z], "#8c8578");
    for (let k = 0; k < 6; k++) {
      const t = new THREE.CylinderGeometry(0.01, 9.5, 6, 3, 1); t.rotateZ(Math.PI / 2); t.rotateY(Math.PI / 2); t.scale(1, 1, 1);
      t.translate(x, y + 15 + 3, z - 33 + k * 13.2); gs.push({ g: t, c: k % 2 ? "#4f545a" : "#575c62" });
    }
  }
  // the hammerhead crane: a tapered lattice tower (solid body + bracing), the long jib, the cab, the counterweight
  const [cx, , cz] = HARBOUR.crane, cy = harbourH(cx, cz);
  const tower = new THREE.CylinderGeometry(5, 8, 58, 4, 1); tower.rotateY(Math.PI / 4); tower.translate(cx, cy + 29, cz); gs.push({ g: tower, c: "#3c403e" });
  for (let k = 0; k < 7; k++) { const b = new THREE.BoxGeometry(14 - k * 0.5, 0.8, 14 - k * 0.5); b.translate(cx, cy + 4 + k * 8, cz); gs.push({ g: b, c: "#2e3230" }); }
  box(96, 6, 7, [cx + 18, cy + 58, cz], "#383c3a"); box(9, 8, 9, [cx, cy + 56, cz], "#2e3230");
  box(12, 7, 9, [cx - 26, cy + 51, cz], "#2a2c2b"); box(4, 4, 4, [cx + 52, cy + 54, cz], "#2e3230");
  const cable = new THREE.CylinderGeometry(0.3, 0.3, 40, 4); cable.translate(cx + 52, cy + 34, cz); gs.push({ g: cable, c: "#222" });
  // the hull on the slipway: a long tapered body with a primer-red bottom, scaffolding around it
  const hz = -60, hx = bayX(hz) - bayW(hz) + 10, hy = harbourH(hx - 30, hz);
  const hull = new THREE.CylinderGeometry(11, 11, 150, 12, 1); hull.rotateZ(Math.PI / 2); hull.rotateY(-0.35); hull.scale(1, 0.8, 1);
  hull.translate(hx - 20, hy + 9, hz); gs.push({ g: hull, c: "#6c6862" });
  const bottom = new THREE.CylinderGeometry(10.6, 10.6, 146, 12, 1, false, Math.PI * 0.6, Math.PI * 0.8); bottom.rotateZ(Math.PI / 2); bottom.rotateY(-0.35); bottom.scale(1, 0.8, 1);
  bottom.translate(hx - 20, hy + 8.6, hz); gs.push({ g: bottom, c: "#7a3a2c" });
  for (let k = 0; k < 9; k++) { const p = new THREE.BoxGeometry(1, 24, 1); p.translate(hx - 85 + k * 16 * Math.cos(0.35), hy + 12, hz + 13 - k * 16 * Math.sin(-0.35) * 0.0 + (k * 16) * Math.sin(0.35)); gs.push({ g: p, c: "#6a5a48" }); }
  // the office building of the yard (two storeys, by the water): its window looks up the harbour
  const [ox, , oz] = HARBOUR.office, oy = harbourH(ox, oz);
  box(40, 12, 18, [ox - 6, oy - 1, oz - 4], "#c9bfa8"); box(42, 1.2, 20, [ox - 6, oy + 11, oz - 4], "#5a5650");
  // merge (vertex colours)
  const ps: number[] = [], ns: number[] = [], cs: number[] = [];
  for (const { g: g0, c } of gs) {
    const g = g0.index ? g0.toNonIndexed() : g0; g.computeVertexNormals();
    const p = g.attributes.position, n = g.attributes.normal, col = new THREE.Color(c);
    for (let i = 0; i < p.count; i++) { ps.push(p.getX(i), p.getY(i), p.getZ(i)); ns.push(n.getX(i), n.getY(i), n.getZ(i)); cs.push(col.r, col.g, col.b); }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(ps, 3)); out.setAttribute("normal", new THREE.Float32BufferAttribute(ns, 3)); out.setAttribute("color", new THREE.Float32BufferAttribute(cs, 3));
  return out;
});
const boatsLayout = () => memo("yama-harbour-boats", () => {
  const r = rng(5), ms: THREE.Matrix4[] = [];
  for (let i = 0; i < 40; i++) {
    const z = -1300 + r() * 1500, x = bayX(z) + (r() - 0.5) * bayW(z) * 1.4, s = 6 + r() * 14;
    if (Math.abs(x - bayX(z)) > bayW(z) - 40) continue;
    ms.push(mat4([x, 0.3, z], [0, r() * 6.28, 0], [s * 0.35, s * 0.18, s]));
  }
  return ms;
});
const boatGeo = () => memo("yama-harbour-boat", () => {
  const g = new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2); g.scale(1, 1, 1);
  const cab = new THREE.BoxGeometry(0.9, 1.4, 0.35); cab.translate(0, 0.7, -0.1);
  const merged = new THREE.BufferGeometry();
  const a = g.toNonIndexed(), b = cab.toNonIndexed();
  const pos = new Float32Array([...a.attributes.position.array, ...b.attributes.position.array]);
  merged.setAttribute("position", new THREE.BufferAttribute(pos, 3)); merged.computeVertexNormals();
  return merged;
});
export const HARBOUR_CLOUDS: CloudSpec[] = [
  { at: [-1200, 700, -4200], size: 700, flat: 0.25 }, { at: [900, 800, -3800], size: 640, flat: 0.25 },
  { at: [2000, 650, -2600], size: 600, flat: 0.3 }, { at: [-2400, 750, -2000], size: 650, flat: 0.25 },
];
const MATS = () => memo("yama-harbour-mats", () => ({
  ground: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }),
  yard: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.05 }),
  house: new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.9, metalness: 0 }),
  boat: new THREE.MeshStandardMaterial({ color: "#6a6058", roughness: 0.85 }),
}));

export type NagasakiHarbourProps = {
  mood?: MoodState;
  shadowTarget?: V3; shadowSize?: number;
  near?: number; far?: number;
  clouds?: boolean;
};
export const NagasakiHarbour: React.FC<NagasakiHarbourProps> = ({ mood = HARBOUR_MORNING, shadowTarget, shadowSize = 600, near = 1, far = 9000, clouds = true }) => {
  const st = useStage();
  useCamRange(near, far);
  setClock(st.f, 0.3, 0);
  const M = MATS();
  const meshes = useMemo(() => {
    const T = townLayout(), H = houseGeos();
    const body = instanced(H.body, M.house, T.body, T.bc, [true, true]);
    const roof = instanced(H.roof, M.house, T.roof, T.rc, [true, true]);
    const boats = instanced(boatGeo(), M.boat, boatsLayout(), undefined, [false, true]);
    return { body, roof, boats };
  }, [M]);
  return (
    <>
      <WorldLights mood={mood} target={shadowTarget ?? st.cam.look} shadowSize={shadowSize} shadowMap={4096} />
      <Sky mood={mood} />
      {clouds ? <Clouds mood={mood} clouds={HARBOUR_CLOUDS} seed={9} /> : null}
      <Ocean mood={mood} shore={{ p: [0, 9000], n: [0, 1] }} reef={false} amp={0.5} />
      <mesh geometry={terrainGeo()} material={M.ground} receiveShadow castShadow />
      <mesh geometry={yardGeo()} material={M.yard} receiveShadow castShadow />
      <primitive object={meshes.body} />
      <primitive object={meshes.roof} />
      <primitive object={meshes.boats} />
    </>
  );
};
