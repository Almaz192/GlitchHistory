// <StationLot f flash />: 1973, outside the ranger station in the mountains under a storm sky (shot 7a). A rustic park
// building: dark board-and-batten walls on a fieldstone base, green-trimmed windows, a deep porch on peeled-log posts
// with a bench, a shingle roof; the gravel lot in front where the rangers stand and talk; oaks and poplars, a split-rail
// fence, and the Blue Ridge to the horizon (agent A's <StormSky> + <BlueRidge> + <StormLights>, palette "day").
// Coordinates: the building faces +z (front wall z = -4); the group stands around LOT.hero; the camera looks -z.
import React, { useMemo } from "react";
import * as THREE from "three";
import { boxMat, kitMeshes } from "../louvre/kit";
import { MATS as FOL, setLeafLight } from "../foliage";
import { setClock, useCamRange } from "../util";
import { StormSky, BlueRidge, StormLights, DeciduousForest } from "../storm";
import { useThree } from "@react-three/fiber";
import { Kit, V3, memo, xf, battenTex, shingleTex, treeGeos, TreeKind, canvasTex, rng, addWindow } from "./kit";

export const LOT = {
  hero: [0.25, 0, 0.1] as V3,
  wall: { x0: -0.6, x1: 7.4, z: -4.0, floor: 0.32, h: 2.5 },
  porch: { z: -2.5 },
};
const Wl = LOT.wall, TOP = Wl.floor + Wl.h;
const TRIM = "#3d5a3a", LOG = "#8a6a4a";

const stationGeos = () => memo("st-station", () => {
  const k = new Kit();
  const W = Wl.x1 - Wl.x0, cx = (Wl.x0 + Wl.x1) / 2, D = 6;
  // fieldstone base: a band of rounded stones (rough boxes) under the walls
  const r = rng(4);
  for (let x = Wl.x0; x < Wl.x1; x += 0.3 + r() * 0.15) for (let y = 0.05; y < Wl.floor; y += 0.14) {
    const c = ["#8a857c", "#77736b", "#9a948a", "#6e6a62"][Math.floor(r() * 4)];
    k.box("matte", [0.26 + r() * 0.12, 0.12, 0.08], [x + 0.12, y, Wl.z + 0.06], c, { r: 0.03 });
  }
  k.box("matte", [W, Wl.floor, D], [cx, Wl.floor / 2, Wl.z - D / 2], "#6e6a62");
  // windows and door on the front wall (green trim, the wall itself is a textured box drawn separately)
  for (const x of [0.6, 5.6]) addWindow(k, x, Wl.floor + 0.75, 0.9, 1.15, { trim: TRIM, sash: "#e8e2d0", m: xf([0, 0, Wl.z + 0.001]), muntins: [1, 1] });
  k.box("satin", [1.0, 2.0, 0.06], [3.1, Wl.floor + 1.0, Wl.z - 0.02], "#4e6a46", { r: 0.01 });
  for (const s of [-1, 1]) k.box("satin", [0.09, 2.1, 0.05], [3.1 + s * 0.545, Wl.floor + 1.05, Wl.z + 0.025], TRIM);
  k.box("satin", [1.2, 0.1, 0.06], [3.1, Wl.floor + 2.1, Wl.z + 0.03], TRIM);
  k.sphere("brass", 0.03, [3.45, Wl.floor + 1.0, Wl.z + 0.03], "#c9a24e");
  // porch: plank deck, peeled-log posts, a log rail, a bench by the door, steps
  const pz = LOT.porch.z;
  k.box("satin", [W + 0.2, 0.08, Wl.z * -1 + pz], [cx, Wl.floor - 0.04, (Wl.z + pz) / 2], "#7e6a54");
  for (const x of [Wl.x0 + 0.15, 1.9, 4.3, Wl.x1 - 0.15]) { k.cyl("satin", 0.1, 0.11, 2.45, [x, Wl.floor + 1.22, pz + 0.12], LOG, { seg: 12 }); }
  k.box("satin", [W + 0.3, 0.2, 0.2], [cx, Wl.floor + 2.5, pz + 0.12], "#6a4e34");
  for (const [a, b] of [[Wl.x0 + 0.15, 1.9], [4.3, Wl.x1 - 0.15]]) k.cyl("satin", 0.05, 0.05, b - a, [(a + b) / 2, Wl.floor + 0.72, pz + 0.12], LOG, { rot: [0, 0, Math.PI / 2], seg: 10 });
  k.box("satin", [1.4, 0.06, 0.36], [1.0, Wl.floor + 0.42, Wl.z + 0.35], "#7a5a3a");
  for (const x of [0.4, 1.6]) k.box("satin", [0.06, 0.42, 0.3], [x, Wl.floor + 0.21, Wl.z + 0.35], "#5a4028");
  for (let i = 0; i < 2; i++) k.box("satin", [2.2, Wl.floor - i * 0.16, 0.32], [3.1, (Wl.floor - i * 0.16) / 2, pz + 0.3 + i * 0.32], "#857766");
  // a lantern by the door, a rain barrel at the corner
  k.box("iron", [0.14, 0.24, 0.14], [3.85, Wl.floor + 1.8, Wl.z + 0.1], "#2a2a2a");
  k.cyl("satin", 0.3, 0.28, 0.8, [Wl.x1 + 0.4, 0.4, Wl.z + 0.4], "#6a4a2e", { seg: 18 });
  for (const y of [0.15, 0.65]) k.add("iron", new THREE.TorusGeometry(0.3, 0.015, 6, 28), "#3a3a3a", xf([Wl.x1 + 0.4, y, Wl.z + 0.4], [Math.PI / 2, 0, 0]));
  // split-rail fence along the lot, left
  for (let z = 3; z > -12; z -= 2.6) {
    k.box("satin", [0.12, 1.0, 0.12], [-4.2, 0.5, z], "#7a6a58");
    k.box("satin", [0.08, 0.09, 2.7], [-4.2, 0.78, z - 1.3], "#8a7a66", { rot: [0.04, 0, 0] });
    k.box("satin", [0.08, 0.09, 2.7], [-4.2, 0.42, z - 1.3], "#82725e", { rot: [-0.03, 0, 0] });
  }
  return k.build();
});
const roofGeos = () => memo("st-station-roof", () => {
  const W = Wl.x1 - Wl.x0 + 0.8, cx = (Wl.x0 + Wl.x1) / 2, gs: THREE.BufferGeometry[] = [];
  // main roof: front slope from the ridge (z -7, y TOP + 1.7) down over the porch to the beam
  const z0 = -7, y0 = TOP + 1.55, z1 = LOT.porch.z + 0.45, y1 = Wl.floor + 2.62;
  const L = Math.hypot(z1 - z0, y0 - y1), a = Math.atan2(y0 - y1, z1 - z0);
  const g = new THREE.BoxGeometry(W, 0.1, L);
  g.applyMatrix4(xf([cx, (y0 + y1) / 2 + 0.06, (z0 + z1) / 2], [a, 0, 0]));
  gs.push(g);
  return gs;
});
const wallGeo = () => memo("st-station-wall", () => {
  // the front wall as one box with holes cut by splitting into pieces around the windows / door
  const W = Wl.x1 - Wl.x0, cx = (Wl.x0 + Wl.x1) / 2, y0 = Wl.floor, gs: THREE.BufferGeometry[] = [];
  const holes: [number, number, number, number][] = [[0.15, 1.05, y0 + 0.75, y0 + 1.9], [5.15, 6.05, y0 + 0.75, y0 + 1.9], [2.6, 3.6, y0, y0 + 2.0]];
  const xs = [Wl.x0, ...holes.flatMap(([a, b]) => [a, b]).sort((p, q) => p - q), Wl.x1];
  for (let i = 0; i < xs.length - 1; i++) {
    const a = xs[i], b = xs[i + 1], mid = (a + b) / 2, h = holes.find(([p, q]) => mid > p && mid < q);
    const parts: [number, number][] = h ? [[y0, h[2]], [h[3], TOP + 1.8]] : [[y0, TOP + 1.8]];
    for (const [ya, yb] of parts) if (yb - ya > 0.01) { const g = new THREE.BoxGeometry(b - a, yb - ya, 0.12); g.translate(mid, (ya + yb) / 2, Wl.z - 0.06); gs.push(g); }
  }
  void W; void cx;
  return gs;
});
const gravelTex = () => canvasTex("st-lot-gravel", 256, 256, (g, W, H) => {
  g.fillStyle = "#8e877c"; g.fillRect(0, 0, W, H);
  const r = rng(93);
  for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${r() < 0.5 ? "60,56,50" : "190,184,172"},${0.25 + r() * 0.3})`; g.beginPath(); g.arc(r() * W, r() * H, 1 + r() * 2.2, 0, Math.PI * 2); g.fill(); }
});
const grassTex = () => canvasTex("st-lot-grass", 256, 256, (g, W, H) => {
  g.fillStyle = "#53703a"; g.fillRect(0, 0, W, H);
  const r = rng(94);
  for (let i = 0; i < 5000; i++) { g.fillStyle = `rgba(${r() < 0.5 ? "30,50,20" : "130,150,80"},${0.08 + r() * 0.08})`; g.fillRect(r() * W, r() * H, 1 + r() * 2, 2 + r() * 3); }
});
type Tree = { kind: TreeKind; seed: number; h: number; at: V3 };
const TREES: Tree[] = [
  { kind: "oak", seed: 21, h: 10, at: [-6.5, 0, -6] }, { kind: "poplar", seed: 22, h: 13, at: [10.5, 0, -6.5] },
  { kind: "maple", seed: 23, h: 8, at: [-8, 0, 2] }, { kind: "oak", seed: 24, h: 11, at: [9, 0, -12] },
  { kind: "poplar", seed: 25, h: 12, at: [-11, 0, -14] }, { kind: "maple", seed: 26, h: 9, at: [3.5, 0, -12] },
];
export const StationLot: React.FC<{ f: number; flash?: number }> = ({ f, flash = 0 }) => {
  useCamRange(0.1, 40000);
  const { camera } = useThree();
  setClock(f, 0.85, 0.3);
  setLeafLight([0.4, 0.8, 0.3], 0.1, camera);
  const M = useMemo(() => ({
    k: kitMeshes(stationGeos(), "street"),
    wall: boxMat(battenTex(), { scale: 1, rough: 0.85, bump: 0.5, color: "#e0d4c8" }),
    roof: boxMat(shingleTex("st-shingle-g", "#4e5a4e"), { scale: 1.6, rough: 0.9, bump: 0.5, color: "#c8c8c8" }),
    gravel: boxMat(gravelTex(), { scale: 0.7, rough: 0.95, color: "#ffffff" }),
    grass: boxMat(grassTex(), { scale: 0.25, rough: 0.97, color: "#e8e8e0" }),
    glass: new THREE.MeshStandardMaterial({ color: "#2a3038", roughness: 0.15, metalness: 0.2 }),
  }), []);
  const trees = useMemo(() => TREES.map((t) => ({ t, g: treeGeos(t.kind, t.seed, t.h) })), []);
  const cp = camera.position;
  return (
    <>
      <StormSky tint="day" cover={0.78} fog={[60, 2200]} flash={flash > 0 ? [{ dir: [-0.4, 0.5, -1], amount: flash }] : undefined} />
      <BlueRidge center={[cp.x, 1.6, cp.z]} tint="day" near={500} arc={[-120, 120]} flash={flash} />
      <StormLights tint="day" target={[0.3, 1, -1]} shadowSize={9} flash={flash} fillScale={1.15} />
      <DeciduousForest id="st-lot" area={[-70, 70, -220, -22]} ground={() => 0} count={260} shadows={false} />
      <mesh material={M.grass} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, -60]} receiveShadow><planeGeometry args={[300, 260]} /></mesh>
      <mesh material={M.gravel} position={[2.2, -0.015, 0.2]} receiveShadow><boxGeometry args={[12, 0.04, 7.2]} /></mesh>
      {M.k.map((m, i) => <primitive key={i} object={m} />)}
      {wallGeo().map((g, i) => <mesh key={`w${i}`} geometry={g} material={M.wall} castShadow receiveShadow />)}
      {[0.6, 5.6].map((x) => <mesh key={x} material={M.glass} position={[x, Wl.floor + 0.75 + 0.575, Wl.z - 0.085]}><planeGeometry args={[0.9, 1.15]} /></mesh>)}
      {roofGeos().map((g, i) => <mesh key={`r${i}`} geometry={g} material={M.roof} castShadow receiveShadow />)}
      {trees.map(({ t, g }, i) => (
        <group key={`t${i}`} position={t.at}>
          <mesh geometry={g.bark} material={FOL().bark} castShadow receiveShadow />
          <mesh geometry={g.crown} material={FOL().crown} castShadow receiveShadow />
        </group>
      ))}
    </>
  );
};
