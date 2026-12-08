// <StationOffice f flash lamp wire />: 1972, inside the ranger station office in a thunderstorm (shot 5a). Knotty-pine
// walls, wide floorboards, a beamed ceiling; his oak desk facing the room with a green-shaded gooseneck desk lamp, a
// logbook, papers, a coffee mug, an enamel wash basin with a wet towel; behind him the window onto the storm (dark
// clouds, ridges, the tree line; lit by the flashes); a topo map and a trail map, a two-way radio with its desk
// microphone, a typewriter, a green filing cabinet, a wall phone, a coat rack with a yellow slicker. The house
// wiring runs in surface conduit from the window corner along the wall to an outlet; the lamp cord runs from there
// over the floor and up the desk to the lamp: OFFICE.wire is that path (the spark runs along it, agent A's <Sparks>).
// Coordinates: the hero sits at OFFICE.hero facing +z; the camera is in front (+z). Back wall z = -2.
import React, { useMemo } from "react";
import * as THREE from "three";
import { LvLights } from "../louvre/lights";
import { boxMat, kitMeshes } from "../louvre/kit";
import { useCamRange } from "../util";
import { Kit, V3, memo, rng, canvasTex, pineTex, floorTex, topoTex, paperTex, glowTex, xf, clamp, lerp } from "./kit";

const X0 = -2.3, X1 = 2.3, Z0 = -2.0, Z1 = 2.6, HT = 2.45;
const WIN = { x0: -0.5, x1: 0.7, y0: 0.74, y1: 1.94 };
const DESK = { x: 0.15, z: -0.64, w: 1.36, d: 0.62, top: 0.5 };
export const OFFICE = {
  hero: [0.15, 0, -1.16] as V3,
  win: WIN, z0: Z0,
  /** lamp: base on the desk, the shade (bulb) over the logbook */
  lampBase: [0.64, DESK.top, -0.5] as V3,
  lampBulb: [0.47, 0.86, -0.74] as V3,
  /** the wet towel folded in the basin (his right-front) */
  basin: [-0.22, DESK.top, -0.78] as V3,
  /** the open logbook he writes in */
  log: [0.25, DESK.top, -0.74] as V3,
  /** the spark's path: in through the window frame corner, along the conduit to the outlet, the lamp cord over the
   *  floor, up the desk leg, over the desk top to the lamp base and up the gooseneck to the bulb (m, world) */
  wire: [
    [0.74, 1.99, Z0 + 0.03], [0.86, 2.22, Z0 + 0.03], [1.15, 2.22, Z0 + 0.03], [1.15, 0.34, Z0 + 0.03],
    [1.15, 0.02, Z0 + 0.12], [0.95, 0.02, -1.2], [0.86, 0.02, -0.62], [0.82, 0.47, -0.62], [0.72, 0.505, -0.55],
    [0.64, 0.53, -0.5], [0.64, 0.8, -0.52], [0.56, 0.9, -0.62], [0.47, 0.86, -0.74],
  ] as V3[],
  desk: DESK,
};
/** a point at fraction u (0..1) along OFFICE.wire, by length */
export function wirePoint(u: number): V3 {
  const P = OFFICE.wire, L: number[] = [0];
  for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1], P[i][2] - P[i - 1][2]));
  const s = clamp(u) * L[L.length - 1];
  let i = 1; while (i < P.length - 1 && L[i] < s) i++;
  const k = (s - L[i - 1]) / Math.max(1e-6, L[i] - L[i - 1]);
  return [lerp(P[i - 1][0], P[i][0], k), lerp(P[i - 1][1], P[i][1], k), lerp(P[i - 1][2], P[i][2], k)];
}

// ---------------------------------------------------------------- the storm outside the window (painted backdrop)
const stormTex = () => canvasTex("st-office-storm", 1024, 512, (g, W, H) => {
  const gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, "#1e2430"); gr.addColorStop(0.55, "#3c4656"); gr.addColorStop(0.75, "#59647a"); gr.addColorStop(1, "#2a3430");
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  const r = rng(5);
  for (let i = 0; i < 90; i++) { const x = r() * W, y = r() * H * 0.6, rr = 90 + r() * 160; const c = g.createRadialGradient(x, y + rr * 0.3, 0, x, y, rr); c.addColorStop(0, `rgba(${r() < 0.4 ? "96,106,124" : "28,34,46"},0.28)`); c.addColorStop(1, "rgba(40,46,60,0)"); g.fillStyle = c; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); }
  g.strokeStyle = "rgba(170,180,200,0.10)"; g.lineWidth = 1.5;
  for (let i = 0; i < 260; i++) { const x = r() * W, y = r() * H; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 6, y + 40 + r() * 40); g.stroke(); }
  const ridge = (y0: number, amp: number, col: string, s: number) => { g.fillStyle = col; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 8) g.lineTo(x, y0 - amp * (0.6 * Math.sin(x * 0.006 + s) + 0.4 * Math.sin(x * 0.017 + s * 2))); g.lineTo(W, H); g.fill(); };
  ridge(H * 0.66, 40, "#4a5868", 1); ridge(H * 0.74, 30, "#344238", 3);
  for (let x = 0; x < W; x += 9) { g.fillStyle = r() < 0.5 ? "#26342a" : "#2c3a2e"; g.beginPath(); g.ellipse(x, H * 0.8 + r() * 10, 10 + r() * 8, 18 + r() * 16, 0, 0, Math.PI * 2); g.fill(); }
  g.fillStyle = "#1e2a22"; g.fillRect(0, H * 0.84, W, H * 0.16);
}, { wrap: false });

// ---------------------------------------------------------------- textures for props
const radioTex = () => canvasTex("st-radio", 256, 128, (g, W, H) => {
  g.fillStyle = "#4a4e4c"; g.fillRect(0, 0, W, H);
  g.fillStyle = "#e8dcb8"; g.fillRect(16, 16, 120, 40);
  g.strokeStyle = "#333"; g.lineWidth = 2; for (let x = 24; x < 130; x += 10) { g.beginPath(); g.moveTo(x, 40); g.lineTo(x, 52); g.stroke(); }
  g.fillStyle = "#c4342a"; g.fillRect(70, 18, 3, 36);
  for (const [x, y] of [[170, 36], [214, 36], [170, 90], [214, 90]]) { g.fillStyle = "#1e1e1e"; g.beginPath(); g.arc(x, y, 14, 0, Math.PI * 2); g.fill(); g.fillStyle = "#888"; g.fillRect(x - 1, y - 12, 2, 8); }
  g.fillStyle = "#2a2a2a"; for (let y = 70; y < 116; y += 6) g.fillRect(16, y, 120, 3);
  g.fillStyle = "#ffb040"; g.beginPath(); g.arc(150, 70, 4, 0, Math.PI * 2); g.fill();
});

// ---------------------------------------------------------------- the room
const roomGeos = () => memo("st-office", () => {
  const k = new Kit(), wood = new Kit();
  const OAK = "#8a5a32", OAK_D = "#5e3a20", MET = "#5d6e5a";
  // window: casing, sill, sash with 6 panes; storm-dark trim
  const wx = (WIN.x0 + WIN.x1) / 2, ww = WIN.x1 - WIN.x0, wh = WIN.y1 - WIN.y0;
  k.box("satin", [ww + 0.2, 0.1, 0.05], [wx, WIN.y1 + 0.05, Z0 + 0.075], OAK_D);
  k.box("satin", [ww + 0.26, 0.05, 0.16], [wx, WIN.y0 - 0.025, Z0 + 0.1], OAK_D);
  k.box("satin", [ww + 0.16, 0.08, 0.04], [wx, WIN.y0 - 0.09, Z0 + 0.07], OAK_D);
  for (const s of [-1, 1]) k.box("satin", [0.1, wh + 0.2, 0.05], [wx + s * (ww / 2 + 0.05), (WIN.y0 + WIN.y1) / 2, Z0 + 0.075], OAK_D);
  for (const y of [WIN.y0 + 0.02, (WIN.y0 + WIN.y1) / 2, WIN.y1 - 0.02]) k.box("satin", [ww, 0.04, 0.04], [wx, y, Z0 - 0.02], "#e9e2cf");
  for (const x of [WIN.x0 + 0.02, WIN.x1 - 0.02, wx]) k.box("satin", [0.04, wh, 0.04], [x, (WIN.y0 + WIN.y1) / 2, Z0 - 0.02], "#e9e2cf");
  for (const y of [WIN.y0 + wh * 0.25, WIN.y0 + wh * 0.75]) k.box("satin", [ww, 0.02, 0.025], [wx, y, Z0 - 0.025], "#e9e2cf");
  // baseboards, ceiling beams
  k.box("satin", [X1 - X0, 0.1, 0.025], [0, 0.05, Z0 + 0.0125], OAK_D);
  for (const s of [-1, 1]) k.box("satin", [0.025, 0.1, Z1 - Z0], [s > 0 ? X1 - 0.0125 : X0 + 0.0125, 0.05, (Z0 + Z1) / 2], OAK_D);
  for (let z = Z0 + 0.6; z < Z1; z += 1.2) k.box("satin", [X1 - X0, 0.16, 0.14], [0, HT - 0.08, z], "#6e4426");
  // the desk (oak, pedestal drawers on his right, knee hole), chair
  const { x: dx, z: dz, w: dw, d: dd, top } = DESK;
  k.box("satin", [dw, 0.04, dd], [dx, top - 0.02, dz], OAK, { r: 0.008 });
  k.box("satin", [0.42, top - 0.04, dd - 0.04], [dx - dw / 2 + 0.23, (top - 0.04) / 2, dz], OAK);
  k.box("satin", [0.04, top - 0.04, dd - 0.04], [dx + dw / 2 - 0.04, (top - 0.04) / 2, dz], OAK);
  k.box("satin", [dw - 0.06, top - 0.16, 0.025], [dx, (top - 0.04) / 2 + 0.06, dz + dd / 2 - 0.03], OAK_D);   // modesty panel (front)
  for (let i = 0; i < 3; i++) { k.box("satin", [0.38, 0.12, 0.02], [dx - dw / 2 + 0.23, top - 0.12 - i * 0.14, dz - dd / 2 + 0.005], OAK_D); k.box("brass", [0.08, 0.015, 0.02], [dx - dw / 2 + 0.23, top - 0.12 - i * 0.14, dz - dd / 2 - 0.01], "#b8964e"); }
  // swivel chair (seat top 0.22), oak, slat back
  const [hx, , hz] = OFFICE.hero;
  k.cyl("iron", 0.03, 0.03, 0.14, [hx, 0.07, hz - 0.04], "#3a3a3a");
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; k.box("iron", [0.26, 0.025, 0.035], [hx + Math.cos(a) * 0.11, 0.02, hz - 0.04 + Math.sin(a) * 0.11], "#3a3a3a", { rot: [0, -a, 0] }); }
  k.box("satin", [0.38, 0.05, 0.34], [hx, 0.195, hz - 0.04], OAK, { r: 0.015 });
  k.box("satin", [0.4, 0.2, 0.04], [hx, 0.5, hz - 0.24], OAK, { r: 0.012, rot: [-0.12, 0, 0] });
  for (const s of [-1, 1]) k.box("satin", [0.03, 0.3, 0.03], [hx + s * 0.17, 0.35, hz - 0.22], OAK_D);
  // the desk things: logbook (open), papers, pencil, mug, ashtray-free; the enamel basin with water
  wood.box("satin", [0.42, 0.02, 0.3], [OFFICE.log[0], top + 0.01, OFFICE.log[2]], "#3a4a3c", { rot: [0, 0.05, 0] });
  k.box("satin", [0.012, 0.012, 0.16], [OFFICE.log[0] + 0.26, top + 0.006, OFFICE.log[2] + 0.12], "#e0b030", { rot: [0, 0.6, 0] });
  k.cyl("satin", 0.04, 0.04, 0.1, [dx - 0.62, top + 0.05, dz + 0.16], "#e8e4d8", { seg: 16 });
  k.cyl("satin", 0.033, 0.033, 0.01, [dx - 0.62, top + 0.097, dz + 0.16], "#3a2214", { seg: 16 });
  const [bx, , bz] = OFFICE.basin;
  k.cyl("satin", 0.1, 0.15, 0.08, [bx, top + 0.04, bz], "#f0eee6", { seg: 24, open: true });
  k.cyl("satin", 0.1, 0.1, 0.004, [bx, top + 0.002, bz], "#f0eee6", { seg: 24 });
  k.cyl("satin", 0.135, 0.135, 0.004, [bx, top + 0.062, bz], "#8fb0c4", { seg: 24 });                 // water
  k.add("satin", new THREE.TorusGeometry(0.15, 0.008, 6, 32), "#2a3a5a", xf([bx, top + 0.08, bz], [Math.PI / 2, 0, 0]));
  // the desk lamp: weighted base, gooseneck, green shade (bulb inside)
  const [lx, ly, lz] = OFFICE.lampBase, [ux, uy, uz] = OFFICE.lampBulb;
  k.cyl("brass", 0.08, 0.09, 0.03, [lx, ly + 0.015, lz], "#3e4a3c", { seg: 20 });
  const neck = new THREE.CatmullRomCurve3([new THREE.Vector3(lx, ly + 0.03, lz), new THREE.Vector3(lx, ly + 0.28, lz - 0.02), new THREE.Vector3(lx - 0.04, uy + 0.07, uz + 0.14), new THREE.Vector3(ux, uy + 0.06, uz)]);
  k.add("iron", new THREE.TubeGeometry(neck, 24, 0.011, 6, false), "#2c2c2c");
  k.add("satin", new THREE.CylinderGeometry(0.035, 0.11, 0.12, 24, 1, true), "#2e5a3a", xf([ux, uy, uz], [0.35, 0, 0.15]));
  // the radio on the side table, the typewriter, the microphone on the desk
  k.box("satin", [0.5, 0.04, 0.42], [1.38, 0.48, -1.55], OAK);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box("satin", [0.04, 0.46, 0.04], [1.38 + sx * 0.22, 0.23, -1.55 + sz * 0.18], OAK_D);
  k.box("satin", [0.44, 0.24, 0.26], [1.38, 0.62, -1.62], "#4a4e4c", { r: 0.012 });
  k.box("satin", [0.26, 0.07, 0.22], [1.38, 0.535, -1.4], "#2e2e30", { r: 0.02 });
  k.rod("iron", [1.62, 0.74, -1.7], [1.7, 1.3, -1.72], 0.004, "#888");
  k.cyl("iron", 0.045, 0.05, 0.02, [dx + 0.55, top + 0.01, dz - 0.18], "#2a2a2a", { seg: 16 });
  k.rod("iron", [dx + 0.55, top + 0.02, dz - 0.18], [dx + 0.55, top + 0.13, dz - 0.2], 0.007, "#555");
  k.sphere("iron", 0.032, [dx + 0.55, top + 0.16, dz - 0.21], "#3a3a3a", [1, 1.3, 1]);
  // filing cabinet (green), coat rack with a yellow slicker, wall phone, a fire extinguisher by the door
  k.box("satin", [0.42, 0.92, 0.5], [X0 + 0.26, 0.46, -1.2], MET, { r: 0.01 });
  for (let i = 0; i < 3; i++) { k.box("satin", [0.38, 0.27, 0.01], [X0 + 0.475, 0.18 + i * 0.29, -1.2], "#6a7c66"); k.box("iron", [0.012, 0.02, 0.1], [X0 + 0.485, 0.24 + i * 0.29, -1.2], "#c8c8c8"); }
  k.cyl("satin", 0.025, 0.03, 1.7, [1.85, 0.85, 0.9], OAK_D);
  k.cyl("satin", 0.16, 0.16, 0.03, [1.85, 0.015, 0.9], OAK_D);
  for (let i = 0; i < 4; i++) k.rod("satin", [1.85, 1.62, 0.9], [1.85 + Math.cos(i * 1.6) * 0.14, 1.7, 0.9 + Math.sin(i * 1.6) * 0.14], 0.012, OAK_D);
  k.add("cloth", new THREE.CylinderGeometry(0.09, 0.2, 0.9, 16, 1, true), "#e0b828", xf([1.89, 1.18, 0.9]));
  k.box("satin", [0.12, 0.2, 0.08], [X0 + 0.04, 1.35, 0.3], "#1c1c1c", { r: 0.02 });
  k.box("satin", [0.05, 0.05, 0.2], [X0 + 0.1, 1.48, 0.3], "#1c1c1c", { r: 0.02 });
  k.cyl("satin", 0.06, 0.06, 0.4, [X0 + 0.12, 0.2, 1.7], "#b8281e", { seg: 16 });
  // conduit (surface wiring) from the window corner to the outlet, the outlet, the lamp cord
  const P = OFFICE.wire;
  k.add("iron", new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P.slice(0, 4).map((p) => new THREE.Vector3(...p)), false, "catmullrom", 0.02), 48, 0.012, 6, false), "#8a8a86");
  k.box("iron", [0.08, 0.12, 0.03], [P[3][0], P[3][1], Z0 + 0.015], "#d8d0bc");
  const cord = [P[3], [P[3][0], 0.3, Z0 + 0.04] as V3, ...P.slice(4, 10)].map((p) => new THREE.Vector3(p[0], Math.max(0.012, p[1]), p[2]));
  k.add("satin", new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cord, false, "catmullrom", 0.1), 64, 0.006, 5, false), "#2a2622");
  // wall maps (framed), a framed photo of a ridge
  return { k: k.build(), wood: wood.build() };
});

export type StationOfficeProps = {
  f: number;
  flash?: number;           // 0..1 strike envelope outside (lights the window + a cold fill)
  lamp?: number;            // desk lamp brightness multiplier (1 normal; > 1 flare when the spark arrives)
  shadowTarget?: V3;
};
export const StationOffice: React.FC<StationOfficeProps> = ({ f, flash = 0, lamp = 1, shadowTarget = [0.1, 0.8, -0.9] }) => {
  useCamRange(0.03, 60);
  void f;
  const G = roomGeos();
  const M = useMemo(() => ({
    room: kitMeshes(G.k, "warm"),
    wood: kitMeshes(G.wood, "warm"),
    pine: boxMat(pineTex(), { scale: 1 / 0.6, rough: 0.6, bump: 0.35, env: "warm", envI: 0.2, color: "#f0e4d4" }),
    ceil: boxMat(pineTex(), { scale: 1 / 0.6, rough: 0.7, color: "#b8a490" }),
    floor: boxMat(floorTex(), { scale: 0.9, rough: 0.55, bump: 0.4, env: "warm", envI: 0.25, color: "#e8d8c4" }),
    storm: new THREE.MeshBasicMaterial({ map: stormTex(), fog: false, toneMapped: true }),
    glass: new THREE.MeshStandardMaterial({ color: "#a8b8c8", transparent: true, opacity: 0.12, roughness: 0.05, metalness: 0.1, depthWrite: false }),
    shade: new THREE.MeshBasicMaterial({ map: glowTex(), color: "#ffd9a0", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }),
    bulb: new THREE.MeshBasicMaterial({ color: "#fff2d0", toneMapped: false }),
    map1: new THREE.MeshStandardMaterial({ map: topoTex(3), roughness: 0.8 }),
    map2: new THREE.MeshStandardMaterial({ map: topoTex(8), roughness: 0.8 }),
    paper: new THREE.MeshStandardMaterial({ map: paperTex(), roughness: 0.85 }),
    radio: new THREE.MeshStandardMaterial({ map: radioTex(), roughness: 0.6 }),
    frame: new THREE.MeshStandardMaterial({ color: "#4a2e1a", roughness: 0.6 }),
  }), [G]);
  const spot = useMemo(() => { const l = new THREE.SpotLight(); l.castShadow = false; return l; }, []);
  const F = clamp(flash);
  const k = 1 + 2.6 * F;
  M.storm.color.setRGB(k * 0.95, k, k * 1.08);
  const lampI = 0.18 * lamp;
  const [lgx, lgy, lgz] = OFFICE.log;
  spot.color.set("#ffd296"); spot.intensity = 5 * lamp; spot.distance = 3.2; spot.decay = 2; spot.angle = 0.95; spot.penumbra = 0.7;
  spot.position.set(OFFICE.lampBulb[0], OFFICE.lampBulb[1] - 0.04, OFFICE.lampBulb[2]);
  spot.target.position.set(lgx - 0.05, lgy, lgz + 0.05); spot.target.updateMatrixWorld();
  M.bulb.color.setRGB(1.6 * Math.min(4, lamp), 1.45 * Math.min(4, lamp), 1.1 * Math.min(4, lamp));
  M.shade.opacity = clamp(0.55 * lamp, 0, 1);
  const wx = (WIN.x0 + WIN.x1) / 2, wy = (WIN.y0 + WIN.y1) / 2, ww = WIN.x1 - WIN.x0, wh = WIN.y1 - WIN.y0;
  const [ux, uy, uz] = OFFICE.lampBulb;
  return (
    <>
      <LvLights
        sun={{ dir: [0.35, 0.45, -1], col: F > 0.05 ? "#d4e2ff" : "#9fb2cc", I: 0.7 + 4.5 * F, target: shadowTarget, size: 2.6, map: 2048 }}
        hemi={{ sky: "#d8c4a8", ground: "#5a3e2a", I: 0.55 + 0.5 * F }}
        bg="#1e2430"
        points={[
          { at: [ux, uy - 0.04, uz + 0.02], col: "#ffcf8e", I: lampI, dist: 4.5, decay: 2 },
          { at: [wx, wy, Z0 + 0.4], col: "#b8cae6", I: 0.5 + 9 * F, dist: 5, decay: 2 },
          { at: [0.9, 2.0, 1.2], col: "#ffe0b8", I: 1.1, dist: 7, decay: 2 },
          // the lamp's spill on his face (front-left, from the shade's rim) and a soft fill from the camera side
          { at: [ux - 0.06, uy + 0.3, uz + 0.26], col: "#ffe2bc", I: 0.75 * Math.min(lamp, 1.6), dist: 1.5, decay: 2 },
          { at: [0.42, 1.22, 0.35], col: "#ffe8cc", I: 0.55, dist: 2.1, decay: 2 },
        ]} />
      <primitive object={spot} dispose={null} />
      <primitive object={spot.target} dispose={null} />
      {/* shell: floor, ceiling, walls (back wall around the window hole) */}
      <mesh material={M.floor} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, (Z0 + Z1) / 2]} receiveShadow><planeGeometry args={[X1 - X0, Z1 - Z0]} /></mesh>
      <mesh material={M.ceil} rotation={[Math.PI / 2, 0, 0]} position={[0, HT, (Z0 + Z1) / 2]}><planeGeometry args={[X1 - X0, Z1 - Z0]} /></mesh>
      <mesh material={M.pine} position={[(X0 + WIN.x0) / 2, HT / 2, Z0 - 0.05]} receiveShadow castShadow><boxGeometry args={[WIN.x0 - X0, HT, 0.1]} /></mesh>
      <mesh material={M.pine} position={[(WIN.x1 + X1) / 2, HT / 2, Z0 - 0.05]} receiveShadow castShadow><boxGeometry args={[X1 - WIN.x1, HT, 0.1]} /></mesh>
      <mesh material={M.pine} position={[wx, WIN.y0 / 2, Z0 - 0.05]} receiveShadow><boxGeometry args={[ww, WIN.y0, 0.1]} /></mesh>
      <mesh material={M.pine} position={[wx, (WIN.y1 + HT) / 2, Z0 - 0.05]} receiveShadow castShadow><boxGeometry args={[ww, HT - WIN.y1, 0.1]} /></mesh>
      {[X0 - 0.05, X1 + 0.05].map((x, i) => <mesh key={i} material={M.pine} position={[x, HT / 2, (Z0 + Z1) / 2]} receiveShadow><boxGeometry args={[0.1, HT, Z1 - Z0]} /></mesh>)}
      {/* the storm outside, the glass */}
      <mesh material={M.storm} position={[wx, 1.3, Z0 - 7]}><planeGeometry args={[16, 8]} /></mesh>
      <mesh material={M.glass} position={[wx, wy, Z0 - 0.035]} renderOrder={4}><planeGeometry args={[ww, wh]} /></mesh>
      {/* furniture + props */}
      {M.room.map((m, i) => <primitive key={`r${i}`} object={m} />)}
      {M.wood.map((m, i) => <primitive key={`w${i}`} object={m} />)}
      {/* papers on the desk (slightly raised above the top / the logbook: no coplanar faces) */}
      <mesh material={M.paper} position={[OFFICE.log[0], DESK.top + 0.0215, OFFICE.log[2]]} rotation={[-Math.PI / 2, 0, 0.05]}><planeGeometry args={[0.36, 0.26]} /></mesh>
      <mesh material={M.paper} position={[DESK.x - 0.42, DESK.top + 0.003, DESK.z + 0.14]} rotation={[-Math.PI / 2, 0, -0.3]}><planeGeometry args={[0.2, 0.26]} /></mesh>
      {/* maps on the wall (frames 2 cm proud, the map 1 cm in front of the board) */}
      <mesh material={M.frame} position={[-1.3, 1.5, Z0 + 0.01]}><boxGeometry args={[1.0, 0.76, 0.02]} /></mesh>
      <mesh material={M.map1} position={[-1.3, 1.5, Z0 + 0.0215]}><planeGeometry args={[0.94, 0.7]} /></mesh>
      <mesh material={M.frame} position={[X0 + 0.01, 1.45, -0.35]} rotation={[0, Math.PI / 2, 0]}><boxGeometry args={[1.1, 0.8, 0.02]} /></mesh>
      <mesh material={M.map2} position={[X0 + 0.0215, 1.45, -0.35]} rotation={[0, Math.PI / 2, 0]}><planeGeometry args={[1.04, 0.74]} /></mesh>
      <mesh material={M.radio} position={[1.38, 0.62, -1.62 + 0.131]}><planeGeometry args={[0.42, 0.21]} /></mesh>
      {/* lamp bulb + its glow */}
      <mesh material={M.bulb} position={[ux, uy - 0.03, uz]}><sphereGeometry args={[0.028, 16, 12]} /></mesh>
      <mesh material={M.shade} position={[ux, uy - 0.08, uz + 0.02]} renderOrder={6}><planeGeometry args={[0.5, 0.5]} /></mesh>
    </>
  );
};
