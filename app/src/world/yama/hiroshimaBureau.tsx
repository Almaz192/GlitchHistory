// Video 03, shots 3-4 (owner: agent B): the shipyard drafting bureau in Hiroshima on the morning of 6 August 1945.
// A long room with four tall multi-pane windows on the north wall (z = -5) and the morning sun streaming through them
// (real directional light + window shadows, soft shafts and dust motes), plaster walls over dark wainscot, a plank
// floor, ceiling beams and two slowly turning ceiling fans, drafting boards on trestles with ship drawings, plan
// chests, shelves of binders, a door with a frosted pane, a wall clock and the tear-off calendar by the door.
// Everything static is merged into a few meshes once per page; the fans turn from the frame (during render).
// Coordinates: floor y = 0, x along the window wall, drafters stand on the -x side of their boards facing +x
// (window light from their left).
import React, { useMemo } from "react";
import * as THREE from "three";
import { useStage } from "../../engine/context";
import { Shafts, Dust } from "../louvre/air";
import { LvLights } from "../louvre/lights";
import { boxMat, glassMat, xf } from "../louvre/kit";
import { Kit, kitMeshes, memo, nrm3, rng, std, V3, planksTex, plasterTex, drawingTex, canvasTex } from "./hiroshimaKit";

export const BUREAU = {
  x0: -7, x1: 7, z0: -5, z1: 5, H: 3.5,
  sun: nrm3([0.42, 0.6, -0.68]) as V3,
  windows: [-5, -1.7, 1.7, 5].map((x) => ({ x0: x - 0.95, x1: x + 0.95, y0: 0.85, y1: 2.85 })),
  /** the hero's flat drafting board (tilt 16 deg), drafter's feet at heroAt facing +x */
  heroBoard: { at: [0.52, 0, -2.7] as V3, tilt: 16, top: 0.72 },
  heroAt: [-0.16, 0, -2.7] as V3,
  /** the other boards (tilt 52 deg): [x, z] of the board centre */
  boards: [[-3.5, -2.7], [3.7, -2.7], [-3.5, 0.9], [0.52, 0.9], [3.7, 0.9]] as [number, number][],
  calendar: [-4.55, 1.3, 4.86] as V3,        // centre of the page block on the back wall (faces -z)
  door: { x: -6.0, w: 1.0, h: 2.25 },
  packDesk: { at: [-3.05, 0, 4.15] as V3, top: 0.6, w: 1.5, d: 0.75 },   // the desk by the door (suitcases)
  stampDesk: { at: [4.55, 0, -4.05] as V3, top: 0.62, w: 1.3, d: 0.72 }, // the window desk of the insert
  fans: [[-2.0, -0.9], [3.2, -0.9]] as [number, number][],
};
const B = BUREAU;

// ---------------------------------------------------------------- textures
const wainscotTex = () => canvasTex("hiro-wainscot", 256, 128, (g, W, H) => {
  g.fillStyle = "#6a4a30"; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 2; i++) {
    const x = i * (W / 2);
    g.fillStyle = "#5a3c26"; g.fillRect(x + 10, 12, W / 2 - 20, H - 24);
    g.fillStyle = "rgba(255,220,170,0.12)"; g.fillRect(x + 10, 12, W / 2 - 20, 3);
    g.fillStyle = "rgba(0,0,0,0.3)"; g.fillRect(x + 10, H - 15, W / 2 - 20, 3);
  }
});
/** what is seen through the windows: hazy morning sky over the shipyard (cranes, a hull on the slip, the sea) */
const outsideTex = () => canvasTex("hiro-outside", 1024, 512, (g, W, H) => {
  const gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, "#bcd6ee"); gr.addColorStop(0.55, "#f2efe4"); gr.addColorStop(0.7, "#e8e4d6"); gr.addColorStop(1, "#cfc8b4");
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  g.fillStyle = "rgba(120,130,140,0.55)";
  g.fillRect(0, H * 0.7, W, H * 0.04);                                  // far sea line
  g.fillStyle = "rgba(96,100,106,0.55)";
  // cranes
  for (const [x, h] of [[140, 230], [420, 260], [760, 210]] as [number, number][]) {
    g.fillRect(x, H * 0.72 - h, 12, h); g.fillRect(x - 70, H * 0.72 - h, 200, 10); g.fillRect(x + 120, H * 0.72 - h, 6, 60);
    g.beginPath(); g.moveTo(x - 70, H * 0.72 - h); g.lineTo(x + 6, H * 0.72 - h - 40); g.lineTo(x + 130, H * 0.72 - h); g.lineWidth = 3; g.strokeStyle = "rgba(96,100,106,0.55)"; g.stroke();
  }
  // a hull on the slipway
  g.fillStyle = "rgba(88,84,80,0.5)";
  g.beginPath(); g.moveTo(300, H * 0.72); g.lineTo(330, H * 0.6); g.lineTo(700, H * 0.58); g.lineTo(730, H * 0.72); g.fill();
  // roofs of the sheds in front
  g.fillStyle = "rgba(110,104,96,0.6)";
  for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(i * 180 - 20, H); g.lineTo(i * 180 + 60, H * 0.8); g.lineTo(i * 180 + 160, H * 0.8); g.lineTo(i * 180 + 220, H); g.fill(); }
}, { wrap: false });

// ---------------------------------------------------------------- pieces
/** board frame: matrix of the board's top surface centre (local x = up the slope, z = across, y = normal) */
export function boardMatrix(cx: number, cz: number, tilt: number, top: number) {
  const a = (tilt * Math.PI) / 180;
  return new THREE.Matrix4().compose(new THREE.Vector3(cx, top, cz), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, a)), new THREE.Vector3(1, 1, 1));
}
export const BOARD = { len: 0.78, wid: 1.12, th: 0.035 };
function addBoard(k: Kit, cx: number, cz: number, tilt: number, top: number, paper: boolean) {
  const wood = "#8a6a48", dark = "#4a3626", a = (tilt * Math.PI) / 180;
  const m = boardMatrix(cx, cz, tilt, top);
  const sub = new Kit();
  sub.box("satin", [BOARD.len, BOARD.th, BOARD.wid], [0, -BOARD.th / 2, 0], "#c9b28c", { r: 0.008 });                 // board
  sub.box("matte", [BOARD.len + 0.03, BOARD.th * 1.4, 0.03], [0, -BOARD.th / 2, BOARD.wid / 2 + 0.015], wood, { r: 0.006 });
  sub.box("matte", [BOARD.len + 0.03, BOARD.th * 1.4, 0.03], [0, -BOARD.th / 2, -BOARD.wid / 2 - 0.015], wood, { r: 0.006 });
  sub.box("matte", [0.03, 0.03, BOARD.wid + 0.06], [-BOARD.len / 2 - 0.02, 0.005, 0], dark, { r: 0.008 });         // pencil ledge
  if (paper) {
    sub.box("satin", [0.025, 0.012, BOARD.wid * 0.92], [BOARD.len * 0.12, 0.012, 0], "#3a3a3e", { r: 0.004 });     // parallel rule
  }
  k.merge(sub, m);
  // trestle: two A-legs under the board
  const low = top - Math.sin(a) * BOARD.len * 0.5 - 0.04;
  for (const s of [-1, 1]) {
    const z = cz + s * (BOARD.wid / 2 - 0.12);
    k.rod("matte", [cx - 0.32, 0, z], [cx, low, z], 0.022, dark);
    k.rod("matte", [cx + 0.32, 0, z], [cx, low, z], 0.022, dark);
    k.box("matte", [0.72, 0.035, 0.05], [cx, 0.02, z], dark, { r: 0.01 });
  }
  k.rod("matte", [cx, 0.28, cz - BOARD.wid / 2 + 0.12], [cx, 0.28, cz + BOARD.wid / 2 - 0.12], 0.018, dark);
  k.rod("matte", [cx, low * 0.8, cz - BOARD.wid / 2 + 0.12], [cx, low, cz - BOARD.wid / 2 + 0.12], 0.02, dark);
}
function addFan(k: Kit, x: number, z: number) {
  k.cyl("satin", 0.025, 0.025, 0.5, [x, B.H - 0.25, z], "#3a3632", { seg: 10 });
  k.cyl("satin", 0.1, 0.12, 0.05, [x, B.H - 0.03, z], "#3a3632");
}

function buildRoom(): Kit {
  const k = new Kit(), wall = "#ebe2cd", trim = "#5a3e28", beam = "#6e5036";
  const { x0, x1, z0, z1, H } = B;
  // back + side walls (plaster) and window wall pieces
  k.box("matte", [x1 - x0, H, 0.2], [0, H / 2, z1 + 0.1], wall);
  k.box("matte", [0.2, H, z1 - z0], [x0 - 0.1, H / 2, 0], wall);
  k.box("matte", [0.2, H, z1 - z0], [x1 + 0.1, H / 2, 0], wall);
  const wins = B.windows;
  k.box("matte", [x1 - x0, 0.85, 0.24], [0, 0.425, z0 - 0.12], wall);
  k.box("matte", [x1 - x0, H - 2.85, 0.24], [0, (H + 2.85) / 2, z0 - 0.12], wall);
  const piers = [x0, ...wins.flatMap((w) => [w.x0, w.x1]), x1];
  for (let i = 0; i < piers.length; i += 2) { const a = piers[i], b = piers[i + 1]; if (b - a > 0.01) k.box("matte", [b - a, 2.0, 0.24], [(a + b) / 2, 1.85, z0 - 0.12], wall); }
  // windows: frame, sashes 3 x 4 panes, sill
  for (const w of wins) {
    const cx = (w.x0 + w.x1) / 2, cy = (w.y0 + w.y1) / 2, ww = w.x1 - w.x0, wh = w.y1 - w.y0, zf = z0 - 0.06;
    for (const s of [-1, 1]) k.box("satin", [0.07, wh + 0.1, 0.1], [cx + s * (ww / 2 - 0.02), cy, zf], "#d8d2c4", { r: 0.01 });
    k.box("satin", [ww + 0.1, 0.07, 0.1], [cx, w.y1 + 0.01, zf], "#d8d2c4", { r: 0.01 });
    k.box("satin", [ww + 0.18, 0.05, 0.26], [cx, w.y0 - 0.01, z0 + 0.02], "#cfc7b6", { r: 0.012 });
    for (let i = 1; i < 3; i++) k.box("satin", [0.03, wh, 0.04], [w.x0 + (ww * i) / 3, cy, zf], "#d8d2c4");
    for (let j = 1; j < 4; j++) k.box("satin", [ww, 0.03, 0.04], [cx, w.y0 + (wh * j) / 4, zf], "#d8d2c4");
    k.box("satin", [ww, 0.05, 0.06], [cx, cy + 0.12, zf], "#d8d2c4");
  }
  // wainscot rail + skirting
  for (const [a, b, c, rot] of [[0, 0.95, z1 - 0.01, 0], [x0 + 0.01, 0.95, 0, 1], [x1 - 0.01, 0.95, 0, 1]] as [number, number, number, number][]) {
    const len = rot ? z1 - z0 : x1 - x0;
    k.box("satin", rot ? [0.05, 0.05, len] : [len, 0.05, 0.05], [a, b, c], trim, { r: 0.01 });
    k.box("satin", rot ? [0.04, 0.12, len] : [len, 0.12, 0.04], [a, 0.06, c], trim);
  }
  k.box("satin", [x1 - x0, 0.05, 0.05], [0, 0.95, z0 + 0.01], trim, { r: 0.01 });
  // ceiling + beams
  k.box("matte", [x1 - x0, 0.1, z1 - z0], [0, H + 0.05, 0], "#d9ccb2");
  for (let x = x0 + 1.75; x < x1; x += 3.5) k.box("matte", [0.22, 0.26, z1 - z0], [x, H - 0.13, 0], beam, { r: 0.02 });
  k.box("matte", [x1 - x0, 0.2, 0.18], [0, H - 0.1, z0 + 0.09], beam);
  k.box("matte", [x1 - x0, 0.2, 0.18], [0, H - 0.1, z1 - 0.09], beam);
  // door on the back wall (frame, panel, frosted pane, knob)
  const d = B.door;
  k.box("satin", [d.w + 0.16, d.h + 0.08, 0.08], [d.x, (d.h + 0.08) / 2, z1 - 0.03], trim);
  k.box("satin", [d.w, d.h, 0.05], [d.x, d.h / 2, z1 - 0.06], "#6e4c30", { r: 0.01 });
  k.box("satin", [d.w * 0.66, d.h * 0.36, 0.02], [d.x, d.h * 0.7, z1 - 0.09], "#e6e2d6");
  k.sphere("brass", 0.035, [d.x + d.w * 0.38, 1.0, z1 - 0.12], "#c8a050");
  // wall clock above the pack desk (hands ~7:45)
  const cl: V3 = [-2.6, 2.55, z1 - 0.06];
  k.cyl("satin", 0.24, 0.24, 0.07, cl, "#5a3e28", { rot: [Math.PI / 2, 0, 0], seg: 28 });
  k.cyl("matte", 0.2, 0.2, 0.02, [cl[0], cl[1], cl[2] - 0.045], "#f2ecdc", { rot: [Math.PI / 2, 0, 0], seg: 28 });
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; k.box("matte", [0.016, 0.04, 0.01], [cl[0] + Math.sin(a) * 0.16, cl[1] + Math.cos(a) * 0.16, cl[2] - 0.06], "#2a2622", { rot: [0, 0, -a] }); }
  const hand = (ang: number, len: number, w: number) => k.box("matte", [w, len, 0.01], [cl[0] + Math.sin(ang) * len / 2, cl[1] + Math.cos(ang) * len / 2, cl[2] - 0.068], "#1e1a16", { rot: [0, 0, -ang] });
  hand((7.75 / 12) * Math.PI * 2, 0.1, 0.022); hand((45 / 60) * Math.PI * 2, 0.15, 0.014);
  // calendar backing board + nail
  const c = B.calendar;
  k.box("satin", [0.36, 0.52, 0.02], [c[0], c[1] - 0.02, c[2] + 0.04], "#7a5638", { r: 0.008 });
  k.box("matte", [0.3, 0.09, 0.03], [c[0], c[1] + 0.2, c[2] + 0.01], "#b03028", { r: 0.008 });   // the red header strip
  // drafting boards
  addBoard(k, B.heroBoard.at[0], B.heroBoard.at[2], B.heroBoard.tilt, B.heroBoard.top, true);
  for (const [x, z] of B.boards) addBoard(k, x, z, 52, 0.86, true);
  // plan chests along the right wall, shelves of binders on the back wall
  for (let i = 0; i < 3; i++) {
    const z = -3.2 + i * 1.6;
    k.box("satin", [0.75, 0.82, 1.5], [x1 - 0.42, 0.41, z], "#7a5a3c", { r: 0.02 });
    for (let j = 0; j < 4; j++) { k.box("satin", [0.02, 0.15, 1.36], [x1 - 0.8, 0.12 + j * 0.19, z], "#6a4c32"); k.box("brass", [0.03, 0.025, 0.14], [x1 - 0.82, 0.13 + j * 0.19, z], "#c8a050"); }
  }
  const r = rng(91);
  for (let s = 0; s < 3; s++) {
    const y = 1.05 + s * 0.55, sx0 = 0.2, sx1 = 4.4;
    k.box("satin", [sx1 - sx0, 0.035, 0.32], [(sx0 + sx1) / 2, y, z1 - 0.17], "#6a4c32");
    for (let x = sx0 + 0.05; x < sx1 - 0.08;) {
      const w = 0.05 + r() * 0.05, h = 0.3 + r() * 0.12, cc = ["#3e4a5a", "#6a3a2e", "#5a5240", "#2e3a34", "#7a6a4a"][Math.floor(r() * 5)];
      k.box("matte", [w, h, 0.26], [x + w / 2, y + 0.02 + h / 2, z1 - 0.18], cc, { r: 0.006 });
      x += w + 0.004 + (r() < 0.08 ? 0.12 : 0);
    }
  }
  for (const x of [0.2, 4.4]) k.box("satin", [0.04, 1.7, 0.32], [x, 1.85, z1 - 0.17], "#5a3e28");
  // pack desk (by the door) and the stamp desk (by the window)
  for (const dk of [B.packDesk, B.stampDesk]) {
    const [x, , z] = dk.at;
    k.box("satin", [dk.w, 0.045, dk.d], [x, dk.top - 0.022, z], "#7a5a3c", { r: 0.012 });
    k.box("satin", [dk.w - 0.1, 0.14, dk.d - 0.1], [x, dk.top - 0.12, z], "#6a4c32", { r: 0.01 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box("matte", [0.05, dk.top - 0.05, 0.05], [x + sx * (dk.w / 2 - 0.06), (dk.top - 0.05) / 2, z + sz * (dk.d / 2 - 0.06)], "#5a3e28");
  }
  // clutter on the far boards' ledges + a tea kettle stand + coat rack with a hat
  k.cyl("matte", 0.02, 0.02, 1.7, [-6.55, 0.85, 4.4], "#4a3626", { seg: 8 });
  k.cyl("matte", 0.2, 0.2, 0.03, [-6.55, 0.015, 4.4], "#4a3626", { seg: 16 });
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; k.rod("matte", [-6.55, 1.6, 4.4], [-6.55 + Math.cos(a) * 0.16, 1.68, 4.4 + Math.sin(a) * 0.16], 0.012, "#4a3626"); }
  k.cyl("matte", 0.13, 0.15, 0.09, [-6.42, 1.72, 4.4], "#d8cba8", { seg: 16 });                    // a straw hat on the rack
  k.cyl("matte", 0.23, 0.23, 0.015, [-6.42, 1.68, 4.4], "#d8cba8", { seg: 20 });
  for (const [x, z] of B.fans) addFan(k, x, z);
  return k;
}

const roomGeos = () => memo("hiro-bureau-room", () => buildRoom().build());
const fanBladeGeos = () => memo("hiro-fan-blades", () => {
  const k = new Kit();
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; k.box("satin", [0.62, 0.012, 0.13], [Math.cos(a) * 0.38, 0, Math.sin(a) * 0.38], "#5a3a22", { rot: [0, -a, 0.08], r: 0.005 }); }
  k.cyl("satin", 0.08, 0.08, 0.04, [0, 0, 0], "#3a3632");
  return k.build();
});

/** the paper on a board (the other drafters' drawings) */
const BoardPapers: React.FC = () => {
  const items = useMemo(() => {
    const out: { m: THREE.Matrix4; kind: "tanker" | "body" }[] = [];
    B.boards.forEach(([x, z], i) => {
      const m = boardMatrix(x, z, 52, 0.86).multiply(new THREE.Matrix4().compose(new THREE.Vector3(0.02, 0.002, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, -Math.PI / 2)), new THREE.Vector3(1, 1, 1)));
      out.push({ m, kind: i % 2 ? "tanker" : "body" });
    });
    return out;
  }, []);
  const geo = useMemo(() => new THREE.PlaneGeometry(BOARD.wid * 0.86, BOARD.len * 0.84), []);
  return <>{items.map((it, i) => (
    <mesh key={i} geometry={geo} matrixAutoUpdate={false} matrix={it.m} receiveShadow
      material={std(`hiro-paper-${it.kind}`, { map: drawingTex(it.kind), roughness: 0.9 })} />
  ))}</>;
};

export type HiroBureauProps = {
  /** sun strength 0..1 (1 = the morning sun through the windows) */
  sun?: number;
  shafts?: number;
  shadowTarget?: V3; shadowSize?: number;
};
/** the whole bureau: room, furniture, fans (turning), window view, sun + fill, shafts and motes */
export const HiroBureau: React.FC<HiroBureauProps> = ({ sun = 1, shafts = 1, shadowTarget = [0, 1, -1], shadowSize = 8 }) => {
  const st = useStage();
  const room = useMemo(() => kitMeshes(roomGeos(), "warm"), []);
  const blades = useMemo(() => B.fans.map(() => kitMeshes(fanBladeGeos(), "warm", [false, false])), []);
  const floorMat = useMemo(() => boxMat(planksTex(), { scale: 0.5, rough: 0.7, bump: 0.6, env: "warm", envI: 0.25 }), []);
  const wallMat = useMemo(() => boxMat(plasterTex(), { scale: 0.45, rough: 0.95, bump: 0.3 }), []);
  const wainMat = useMemo(() => boxMat(wainscotTex(), { scale: 1.1, scaleV: 1.05, rough: 0.6, env: "warm", envI: 0.2 }), []);
  const outMat = useMemo(() => new THREE.MeshBasicMaterial({ map: outsideTex(), fog: false, toneMapped: true, color: new THREE.Color(1.15, 1.12, 1.06) }), []);
  const glass = glassMat("warm", 0.08, "#eef4f2");
  const spin = (st.f / 30) * Math.PI * 2 * 0.55;
  const { x0, x1, z0, z1 } = B;
  return (
    <>
      <LvLights sun={{ dir: B.sun, col: "#ffe9c8", I: 3.4 * sun, target: shadowTarget, size: shadowSize, map: 2048 }}
        hemi={{ sky: "#fff2de", ground: "#a8865e", I: 1.25 }} bg="#e8dcc4" />
      {room.map((m, i) => <primitive key={i} object={m} />)}
      {/* floor, plaster faces and wainscot as textured overlays just inside the shell */}
      <mesh material={floorMat} position={[0, 0.001, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[x1 - x0, z1 - z0]} /></mesh>
      <mesh material={wallMat} position={[0, B.H / 2 + 0.48, z1 - 0.002]} rotation={[0, Math.PI, 0]} receiveShadow><planeGeometry args={[x1 - x0, B.H - 0.95]} /></mesh>
      <mesh material={wainMat} position={[0, 0.475, z1 - 0.004]} rotation={[0, Math.PI, 0]} receiveShadow><planeGeometry args={[x1 - x0, 0.95]} /></mesh>
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh material={wallMat} position={[s * (x1 - 0.002), B.H / 2 + 0.48, 0]} rotation={[0, -s * Math.PI / 2, 0]} receiveShadow><planeGeometry args={[z1 - z0, B.H - 0.95]} /></mesh>
          <mesh material={wainMat} position={[s * (x1 - 0.004), 0.475, 0]} rotation={[0, -s * Math.PI / 2, 0]} receiveShadow><planeGeometry args={[z1 - z0, 0.95]} /></mesh>
        </group>
      ))}
      <mesh material={wainMat} position={[0, 0.425, z0 + 0.002]} receiveShadow><planeGeometry args={[x1 - x0, 0.85]} /></mesh>
      {/* window glass + the view outside */}
      {B.windows.map((w, i) => (
        <mesh key={i} material={glass} position={[(w.x0 + w.x1) / 2, (w.y0 + w.y1) / 2, z0 - 0.1]} renderOrder={5}><planeGeometry args={[w.x1 - w.x0, w.y1 - w.y0]} /></mesh>
      ))}
      <mesh material={outMat} position={[0, 2.4, z0 - 9]}><planeGeometry args={[40, 20]} /></mesh>
      <BoardPapers />
      {B.fans.map(([x, z], i) => (
        <group key={i} position={[x, B.H - 0.52, z]} rotation={[0, spin + i * 0.7, 0]}>{blades[i].map((m, j) => <primitive key={j} object={m} />)}</group>
      ))}
      {shafts > 0 ? B.windows.map((w, i) => (
        <Shafts key={i} rect={[0, 0, 0, 0]} y={0} dir={B.sun} floorY={0} I={1.1 * shafts * sun} color="#ffe2b0" slices={6} win={{ x0: w.x0 + 0.05, x1: w.x1 - 0.05, y0: w.y0, y1: w.y1, z: z0 }} />
      )) : null}
      <Dust center={[0, 1.5, -2.2]} size={[12, 2.8, 5.5]} n={900} I={0.9 * sun} color="#fff0d4" beam={{ rect: [x0, x1, z0 - 1.3, z0 + 1.3], y: 1.85, dir: B.sun }} />
    </>
  );
};
