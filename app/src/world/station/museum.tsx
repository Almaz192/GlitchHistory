// <MuseumCase f />: shot 10b — a quiet, dark museum gallery; on a wooden plinth a glass display case with bronze
// edges, inside it the light straw ranger hat (seven scorch holes) on a dark hat stand, under one warm spotlight.
// Behind: deep slate-blue walls, two dim framed paintings (Blue Ridge landscapes, no text), a bench, a velvet rope on
// brass posts. No logos, no plaques, no lettering anywhere. Coordinates: the case is centred on x = 0, z = 0.
// Glass: five panes inset 6 mm inside the bronze posts (never coplanar), the bottom of the side panes 3 mm above the
// plinth top; the hat never touches the glass (brim radius 0.243 m at scale 0.5 inside a 0.62 m case).
import React, { useMemo } from "react";
import * as THREE from "three";
import { CampaignHat } from "../../cast3d";
import type { PersonSpec } from "../../cast3d/spec";
import { LvLights } from "../louvre/lights";
import { boxMat, kitMeshes } from "../louvre/kit";
import { useCamRange } from "../util";
import { Kit, V3, memo, canvasTex, rng, floorTex, glowTex } from "./kit";

const PL = { w: 0.74, top: 1.0 };              // plinth: footprint, top height
const CASE = { hw: 0.31, h: 0.6, bar: 0.022 };  // half width inside the bars, height above the plinth top
export const HAT_SCALE = 0.5;
/** the hat's origin (head-centre point): the stand puts the brim ~0.29 m above the plinth */
export const MUSEUM = {
  hat: [0, PL.top + 0.2, 0] as V3,
  caseTop: PL.top + CASE.h,
};
const WALL_Z = -3.2;

const paintingTex = (key: string, seed: number) => canvasTex(key, 256, 192, (g, W, H) => {
  // a soft oil landscape: evening sky, layered blue ridges, a meadow — no text
  const gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, "#e0b07a"); gr.addColorStop(0.45, "#c88a5a"); gr.addColorStop(1, "#6a5a48");
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  const r = rng(seed);
  const cols = ["#8a8aa0", "#6a7090", "#4e5a78", "#3a4a5a"];
  cols.forEach((c, i) => {
    g.fillStyle = c; g.beginPath(); g.moveTo(0, H);
    const base = H * (0.42 + i * 0.12);
    for (let x = 0; x <= W; x += 8) g.lineTo(x, base - 18 * Math.sin(x / (40 + i * 12) + r() * 0.4 + seed) - 10 * r());
    g.lineTo(W, H); g.closePath(); g.fill();
  });
  g.fillStyle = "#4a5a34"; g.fillRect(0, H * 0.86, W, H * 0.14);
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${r() < 0.5 ? "255,240,220" : "30,20,10"},0.06)`; g.fillRect(r() * W, r() * H, 2, 2); }
}, { wrap: false });
const wallTex = () => canvasTex("st-mus-wall", 128, 128, (g, W, H) => {
  g.fillStyle = "#4a5864"; g.fillRect(0, 0, W, H);
  const r = rng(12);
  for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(${r() < 0.5 ? "255,255,255" : "0,0,0"},0.035)`; g.fillRect(r() * W, r() * H, 2, 2); }
});

const museumGeos = () => memo("st-museum", () => {
  const k = new Kit();
  // plinth: walnut box with a plinth base and a top cap (cap 3 mm proud of the box: no coplanar faces)
  k.box("satin", [PL.w, PL.top - 0.06, PL.w], [0, (PL.top - 0.06) / 2 + 0.06, 0], "#5a3a22");
  k.box("satin", [PL.w + 0.04, 0.06, PL.w + 0.04], [0, 0.03, 0], "#3a2416");
  k.box("satin", [PL.w + 0.03, 0.03, PL.w + 0.03], [0, PL.top - 0.015, 0], "#4a2e1a");
  // the case: bronze posts on the four vertical edges and a bronze base rim; the glass hood's top edges are frameless
  // (bonded glass), so no bar ever crosses the hat in the high camera
  const hw = CASE.hw, b = CASE.bar, y0 = PL.top, y1 = PL.top + CASE.h, bc = "#7a5a32";
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box("brass", [b, CASE.h - 0.004, b], [sx * (hw + b / 2), (y0 + y1) / 2, sz * (hw + b / 2)], bc);
  for (const s of [-1, 1]) {
    k.box("brass", [2 * hw + 2 * b, b * 0.8, b], [0, y0 + b * 0.4 + 0.003, s * (hw + b / 2)], bc);
    k.box("brass", [b, b * 0.8, 2 * hw], [s * (hw + b / 2), y0 + b * 0.4 + 0.003, 0], bc);
  }
  // hat stand: a dark round foot, a slim post and a head form (hidden under the crown)
  const [hx, hy, hz] = MUSEUM.hat;
  k.cyl("satin", 0.07, 0.08, 0.02, [hx, y0 + 0.01 + 0.002, hz], "#1e1a18", { seg: 28 });
  k.cyl("satin", 0.012, 0.012, hy - y0 + 0.02, [hx, (hy + y0) / 2, hz], "#1e1a18", { seg: 12 });
  k.sphere("satin", 0.075, [hx, hy + 0.06, hz], "#26201c", [1, 0.85, 1], 20);
  // bench (left, back), a velvet rope on brass posts (front left)
  k.box("satin", [1.5, 0.06, 0.42], [-1.6, 0.45, -1.7], "#5a3a22", { r: 0.01 });
  for (const x of [-2.25, -0.95]) k.box("iron", [0.05, 0.42, 0.36], [x, 0.21, -1.7], "#2a2622");
  for (const x of [-1.3, 1.3]) {
    k.cyl("brass", 0.12, 0.14, 0.03, [x, 0.015, 0.85], "#8a6a3a", { seg: 20 });
    k.cyl("brass", 0.02, 0.02, 0.92, [x, 0.48, 0.85], "#9a7a44", { seg: 10 });
    k.sphere("brass", 0.04, [x, 0.96, 0.85], "#a8884a");
  }
  // the rope: a sagging chain of short segments between the posts
  const N = 16;
  for (let i = 0; i < N; i++) {
    const u0 = i / N, u1 = (i + 1) / N, x0 = -1.3 + 2.6 * u0, x1 = -1.3 + 2.6 * u1;
    const yA = 0.9 - 0.22 * Math.sin(Math.PI * u0), yB = 0.9 - 0.22 * Math.sin(Math.PI * u1);
    k.rod("cloth", [x0, yA, 0.85], [x1, yB, 0.85], 0.018, "#6a1a22");
  }
  // picture frames (gilt) on the back wall
  for (const x of [-1.55, 1.55]) {
    k.box("gold", [1.1, 0.06, 0.05], [x, 2.05, WALL_Z + 0.025], "#8a6a30");
    k.box("gold", [1.1, 0.06, 0.05], [x, 1.25, WALL_Z + 0.025], "#8a6a30");
    for (const s of [-1, 1]) k.box("gold", [0.06, 0.86, 0.05], [x + s * 0.52, 1.65, WALL_Z + 0.025], "#8a6a30");
  }
  for (const x of [-1.55, 1.55]) {
    k.box("brass", [0.42, 0.04, 0.1], [x, 2.2, WALL_Z + 0.09], "#9a7a44", { r: 0.015 });
    k.rod("brass", [x, 2.16, WALL_Z + 0.005], [x, 2.2, WALL_Z + 0.06], 0.008, "#9a7a44");
  }
  // baseboard + a chair rail
  k.box("satin", [8, 0.14, 0.03], [0, 0.07, WALL_Z + 0.015], "#22282c");
  return k.build();
});

export const MuseumCase: React.FC<{ f: number; spec: PersonSpec; scorch: number; turn?: number }> = ({ f, spec, scorch, turn = 0 }) => {
  useCamRange(0.05, 60);
  void f;
  const G = museumGeos();
  const M = useMemo(() => ({
    k: kitMeshes(G, "warm"),
    floor: boxMat(floorTex("st-mus-floor", "#3a2418"), { scale: 0.8, rough: 0.4, env: "warm", envI: 0.25, color: "#8a7c70" }),
    wall: boxMat(wallTex(), { scale: 1.5, rough: 0.95, color: "#c8d0d8" }),
    p1: new THREE.MeshStandardMaterial({ map: paintingTex("st-mus-p1", 3), roughness: 0.8 }),
    p2: new THREE.MeshStandardMaterial({ map: paintingTex("st-mus-p2", 8), roughness: 0.8 }),
    glass: new THREE.MeshBasicMaterial({ color: "#dfeeee", transparent: true, opacity: 0.06, depthWrite: false, side: THREE.DoubleSide }),
    pool: new THREE.MeshBasicMaterial({ map: glowTex(), color: "#ffcf8a", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.18 }),
  }), [G]);
  const spot = useMemo(() => { const l = new THREE.SpotLight(); l.castShadow = true; l.shadow.mapSize.set(1024, 1024); l.shadow.bias = -0.0004; l.shadow.normalBias = 0.02; return l; }, []);
  const [hx, hy, hz] = MUSEUM.hat;
  spot.color.set("#fff0da"); spot.intensity = 18; spot.distance = 6; spot.decay = 2; spot.angle = 0.3; spot.penumbra = 0.55;
  spot.position.set(0.45, 3.5, 1.3); spot.target.position.set(hx, hy + 0.05, hz); spot.target.updateMatrixWorld();
  const hw = CASE.hw, y0 = PL.top + 0.003, y1 = PL.top + CASE.h - 0.006, gh = y1 - y0, inset = 0.006;
  return (
    <>
      <LvLights
        hemi={{ sky: "#6a7480", ground: "#20160e", I: 0.45 }}
        bg="#0c1014"
        points={[
          { at: [-1.55, 2.25, WALL_Z + 0.75], col: "#ffd6a6", I: 3.2, dist: 3.2, decay: 2 },
          { at: [1.55, 2.25, WALL_Z + 0.75], col: "#ffd6a6", I: 3.2, dist: 3.2, decay: 2 },
          // a soft wash low on the wall behind the case (reads the wall plane, stays far below the hat)
          { at: [0, 1.2, WALL_Z + 1.1], col: "#c8d4e0", I: 0.9, dist: 2.2, decay: 2 },
          { at: [0.2, 1.6, 2.2], col: "#ffe2c0", I: 0.35, dist: 5, decay: 2 },
        ]} />
      <primitive object={spot} dispose={null} />
      <primitive object={spot.target} dispose={null} />
      <mesh material={M.floor} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -0.5]} receiveShadow><planeGeometry args={[8, 8]} /></mesh>
      <mesh material={M.wall} position={[0, 2, WALL_Z - 0.06]} receiveShadow><boxGeometry args={[8, 4, 0.12]} /></mesh>
      <mesh material={M.p1} position={[-1.55, 1.65, WALL_Z + 0.012]}><planeGeometry args={[0.98, 0.74]} /></mesh>
      <mesh material={M.p2} position={[1.55, 1.65, WALL_Z + 0.012]}><planeGeometry args={[0.98, 0.74]} /></mesh>
      {M.k.map((m, i) => <primitive key={i} object={m} />)}
      {/* a soft pool of the spot on the floor */}
      <mesh material={M.pool} rotation={[-Math.PI / 2, 0, 0]} position={[0.1, 0.004, 0.25]} renderOrder={3}><planeGeometry args={[1.9, 1.9]} /></mesh>
      {/* the hat */}
      <CampaignHat spec={spec} scorch={scorch} position={[hx, hy, hz]} rotation={[0, turn, 0]} scale={HAT_SCALE} />
      {/* glass: four sides + the top, inset inside the bronze bars */}
      {[-1, 1].map((s) => (
        <React.Fragment key={s}>
          <mesh material={M.glass} position={[0, y0 + gh / 2, s * (hw + inset)]} renderOrder={8}><planeGeometry args={[2 * hw, gh]} /></mesh>
          <mesh material={M.glass} position={[s * (hw + inset), y0 + gh / 2, 0]} rotation={[0, Math.PI / 2, 0]} renderOrder={8}><planeGeometry args={[2 * hw, gh]} /></mesh>
        </React.Fragment>
      ))}
      <mesh material={M.glass} position={[0, y1, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={8}><planeGeometry args={[2 * hw, 2 * hw]} /></mesh>
    </>
  );
};
