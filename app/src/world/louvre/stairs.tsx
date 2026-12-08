// BACK SERVICE STAIRCASE (dim) from the Salon Carré's service door down to a LOCKED DOOR (panelled, frosted glass
// panel lit from behind, brass knob — or the knob gone, lying on the step), then a short vaulted stone passage to the
// SIDE DOOR in the Louvre façade (street.tsx is outside it). Same world coordinates as the salon (floor y = 7) and the
// street (y = 0, façade plane z = 0): a camera can travel salon -> landing -> both flights -> door -> passage -> street.
// Light sources in frame: a small landing window (cool daylight + beam), the frosted panel, the bright doorway.
import React, { useMemo } from "react";
import * as THREE from "three";
import { blotches, boxMat, canvasTex, clamp, glassMat, Kit, kitMeshes, lerp, V3, xf } from "./kit";
import { LvLights } from "./lights";
import { Shafts, Dust } from "./air";

export const STAIRS = {
  x0: -1.4, x1: 1.6, z0: -15.6, z1: -5.8,    // stairwell interior
  rise: 0.175, tread: 0.28, n: 20,           // 20 risers per flight (3.5 m)
  flightA: { x0: -1.4, x1: 0, zTop: -13.32, zBot: -8.0 },   // lower flight, climbs toward -z
  flightB: { x0: 0.2, x1: 1.6, zBot: -13.32, zTop: -8.0 },  // upper flight, climbs toward +z
  midY: 3.5, topY: 7,
  door: { x: -0.2, z: -5.8, w: 0.95, h: 2.2 },               // the locked door (hinge at its +x edge)
  passage: { x0: -1.4, x1: 1.0, z0: -5.8, z1: 0, h: 3.2 },
  side: { x: -0.2, w: 2.3, h: 3.7 },                         // side door in the façade z = 0
  window: { x: 0.1, y: 5.0, w: 0.8, h: 1.2 },                // landing window in the end wall z = -15.6
  /** sun direction through the landing window (toward the light) */
  winDir: [0.15, 0.55, -0.82] as V3,
};
const T = STAIRS;
/** a walking line down the stairs (salon service door -> locked door), u 0..1 -> point at floor level */
export function stairPath(u: number): V3 {
  const pts: V3[] = [[2.6, 7, -7], [1.0, 7, -7.2], [0.9, 7, -8.1], [0.9, 3.5, -13.4], [0.4, 3.5, -14.6], [-0.7, 3.5, -14.2], [-0.7, 3.5, -13.3], [-0.7, 0, -8.0], [-0.3, 0, -6.4]];
  const L: number[] = [0];
  for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]));
  const d = clamp(u) * L[L.length - 1];
  let i = 1;
  while (i < L.length - 1 && L[i] < d) i++;
  const t = (d - L[i - 1]) / Math.max(1e-6, L[i] - L[i - 1]), a = pts[i - 1], b = pts[i];
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

const plasterTex = () => canvasTex("plaster-stair", 512, 512, (g, W, H) => {
  g.fillStyle = "#c8c0aa"; g.fillRect(0, 0, W, H);
  blotches(g, W, H, 90, 31, ["#a89e86", "#ddd6c4", "#9a9478"], 20, 120, 0.14);
});
const stoneTex = () => canvasTex("ashlar", 512, 512, (g, W, H) => {
  // ashlar: 1 m x 0.5 m blocks (512 px = 2 m), soft joints
  g.fillStyle = "#8a8070"; g.fillRect(0, 0, W, H);
  const bh = H / 4;
  for (let r = 0; r < 4; r++) for (let c = -1; c < 3; c++) {
    const x = c * (W / 2) + (r % 2 ? W / 4 : 0), y = r * bh, k = 0.9 + ((r * 7 + c * 13) % 5) * 0.035;
    g.fillStyle = `rgb(${214 * k},${202 * k},${178 * k})`;
    g.fillRect(x + 3, y + 3, W / 2 - 6, bh - 6);
  }
  blotches(g, W, H, 60, 41, ["#a89878", "#e8dcc4", "#7a7060"], 15, 70, 0.12);
});

const COL = { step: "#b8b0a0", nose: "#a8a090", dado: "#6a5a40", rail: "#4a3220", iron: "#222", door: "#3e4a38", frame: "#2e3628" };
const stairKit = () => {
  const k = new Kit();
  const step = (x0: number, x1: number, zA: number, zB: number, y: number) => {
    // a solid step block from y - rise to y, between zA and zB (any order), with a rounded nosing
    const z0 = Math.min(zA, zB), z1 = Math.max(zA, zB);
    k.box("matte", [x1 - x0, T.rise, z1 - z0], [(x0 + x1) / 2, y - T.rise / 2, (z0 + z1) / 2], COL.step, { r: 0.012 });
  };
  // flight A (lower): step i top at y = i * rise
  for (let i = 1; i < T.n; i++) {
    const zA = T.flightA.zBot - (i - 1) * T.tread, zB = zA - T.tread;
    step(T.flightA.x0, T.flightA.x1, zA, zB, i * T.rise);
    k.box("matte", [T.flightA.x1 - T.flightA.x0, i * T.rise - T.rise, T.tread], [(T.flightA.x0 + T.flightA.x1) / 2, (i * T.rise - T.rise) / 2, (zA + zB) / 2], "#9a9284");
  }
  // flight B (upper)
  for (let j = 1; j < T.n; j++) {
    const zA = T.flightB.zBot + (j - 1) * T.tread, zB = zA + T.tread;
    step(T.flightB.x0, T.flightB.x1, zA, zB, T.midY + j * T.rise);
    // the soffit under flight B: a sloped slab
  }
  const L = T.flightB.zTop - T.flightB.zBot, ang = Math.atan2(T.midY, L);
  k.box("matte", [T.flightB.x1 - T.flightB.x0, 0.2, Math.hypot(L, T.midY)], [(T.flightB.x0 + T.flightB.x1) / 2, T.midY + T.midY / 2 - 0.25, (T.flightB.zBot + T.flightB.zTop) / 2], "#a49c8c", { rot: [-ang, 0, 0] });
  // landings
  k.box("matte", [T.x1 - T.x0, 0.3, T.flightA.zTop - T.z0], [(T.x0 + T.x1) / 2, T.midY - 0.15, (T.z0 + T.flightA.zTop) / 2], COL.step);
  k.box("matte", [T.x1 - T.x0, 0.3, T.z1 - T.flightB.zTop], [(T.x0 + T.x1) / 2, T.topY - 0.15, (T.flightB.zTop + T.z1) / 2], COL.step);
  k.box("matte", [T.x1 - T.x0, 0.1, T.z1 - T.flightA.zBot], [(T.x0 + T.x1) / 2, -0.05, (T.flightA.zBot + T.z1) / 2], "#a09888");
  // balustrade along the well (x = 0.1): iron balusters, wooden handrail, both flights
  const rail = (x: number, zA: number, zB: number, yA: number, yB: number) => {
    const n = Math.round(Math.abs(zB - zA) / 0.14);
    for (let i = 0; i <= n; i++) { const t = i / n, z = lerp(zA, zB, t), y = lerp(yA, yB, t); k.rod("iron", [x, y, z], [x, y + 0.9, z], 0.012, COL.iron, 6); }
    k.rod("satin", [x, yA + 0.92, zA], [x, yB + 0.92, zB], 0.035, COL.rail, 10);
  };
  rail(0.0, T.flightA.zBot, T.flightA.zTop, 0, T.midY);
  rail(0.2, T.flightB.zBot, T.flightB.zTop, T.midY, T.topY);
  k.rod("satin", [0.0, T.midY + 0.92, T.flightA.zTop], [0.2, T.midY + 0.92, T.flightB.zBot], 0.035, COL.rail, 10);
  // newel posts
  for (const [x, y, z] of [[0.0, 0, T.flightA.zBot], [0.2, T.topY, T.flightB.zTop]] as V3[]) { k.box("satin", [0.12, 1.05, 0.12], [x, y + 0.52, z], COL.rail, { r: 0.02 }); k.sphere("satin", 0.08, [x, y + 1.1, z], COL.rail); }
  // wall handrails on brackets
  const wrail = (x: number, zA: number, zB: number, yA: number, yB: number) => {
    k.rod("satin", [x, yA + 0.88, zA], [x, yB + 0.88, zB], 0.025, "#3a2818", 8);
    for (let t = 0.1; t < 1; t += 0.3) { const z = lerp(zA, zB, t), y = lerp(yA, yB, t) + 0.88; k.rod("iron", [x, y - 0.06, z], [x + Math.sign(-x) * 0.07, y - 0.06, z], 0.008, COL.iron, 6); }
  };
  wrail(T.x0 + 0.06, T.flightA.zBot, T.flightA.zTop, 0, T.midY);
  wrail(T.x1 - 0.06, T.flightB.zBot, T.flightB.zTop, T.midY, T.topY);
  // dado line (brown oil paint below 1.2 m on the walls, a dark stripe)
  // door frame of the locked door (in the wall z = -5.8)
  const D = T.door;
  k.box("satin", [0.09, D.h + 0.09, 0.2], [D.x - D.w / 2 - 0.045, (D.h + 0.09) / 2, D.z], COL.frame);
  k.box("satin", [0.09, D.h + 0.09, 0.2], [D.x + D.w / 2 + 0.045, (D.h + 0.09) / 2, D.z], COL.frame);
  k.box("satin", [D.w + 0.18, 0.09, 0.2], [D.x, D.h + 0.045, D.z], COL.frame);
  // window frame (landing window)
  const W = T.window, wz = T.z0;
  k.box("satin", [W.w + 0.12, 0.08, 0.32], [W.x, W.y - W.h / 2 - 0.04, wz + 0.05], "#d8d0bc");
  for (const sx of [-1, 1]) k.box("satin", [0.06, W.h, 0.1], [W.x + sx * W.w / 2, W.y, wz - 0.1], "#e0dace");
  k.box("satin", [W.w, 0.05, 0.08], [W.x, W.y, wz - 0.1], "#e0dace");
  k.box("satin", [0.04, W.h, 0.08], [W.x, W.y, wz - 0.1], "#e0dace");
  return k.build();
};
/** walls of the stairwell + passage as [size, centre] slabs (plaster / stone), holes for doors and the window */
const wallSlabs = (): { plaster: [V3, V3][]; stone: [V3, V3][] } => {
  const t = 0.3, Ht = T.topY + 3.6, pl: [V3, V3][] = [], st: [V3, V3][] = [];
  const zc = (T.z0 + T.z1) / 2, zl = T.z1 - T.z0;
  pl.push([[t, Ht, zl + 2 * t], [T.x0 - t / 2, Ht / 2, zc]]);                         // west wall
  // east wall (x1): hole for the salon service door at z = -7 (y 7 .. 9.35)
  pl.push([[t, Ht, (-7.525) - T.z0], [T.x1 + t / 2, Ht / 2, (T.z0 - 7.525) / 2]]);
  pl.push([[t, Ht, T.z1 - (-6.475)], [T.x1 + t / 2, Ht / 2, (T.z1 - 6.475) / 2]]);
  pl.push([[t, 7, 1.05], [T.x1 + t / 2, 3.5, -7]]);
  pl.push([[t, Ht - 9.35, 1.05], [T.x1 + t / 2, 9.35 + (Ht - 9.35) / 2, -7]]);
  // end wall z0 with the window hole
  const W = T.window, wx0 = W.x - W.w / 2, wx1 = W.x + W.w / 2, wy0 = W.y - W.h / 2, wy1 = W.y + W.h / 2;
  pl.push([[wx0 - T.x0 + t, Ht, t], [(T.x0 - t + wx0) / 2, Ht / 2, T.z0 - t / 2]]);
  pl.push([[T.x1 + t - wx1, Ht, t], [(wx1 + T.x1 + t) / 2, Ht / 2, T.z0 - t / 2]]);
  pl.push([[W.w, wy0, t], [W.x, wy0 / 2, T.z0 - t / 2]]);
  pl.push([[W.w, Ht - wy1, t], [W.x, wy1 + (Ht - wy1) / 2, T.z0 - t / 2]]);
  // wall z1 (between stairwell and passage) with the locked-door hole; above the door the wall continues to the top
  const D = T.door, dx0 = D.x - D.w / 2, dx1 = D.x + D.w / 2;
  pl.push([[dx0 - T.x0, Ht, t], [(T.x0 + dx0) / 2, Ht / 2, T.z1 + t / 2]]);
  pl.push([[T.x1 - dx1, Ht, t], [(dx1 + T.x1) / 2, Ht / 2, T.z1 + t / 2]]);
  pl.push([[D.w, Ht - D.h, t], [D.x, D.h + (Ht - D.h) / 2, T.z1 + t / 2]]);
  pl.push([[T.x1 - T.x0 + 2 * t, t, zl + 2 * t], [(T.x0 + T.x1) / 2, Ht + t / 2, zc]]);   // ceiling
  // passage (stone): side walls, vault approximated by a flat ceiling with ribs
  const P = T.passage;
  st.push([[t, P.h + 0.6, P.z1 - P.z0], [P.x0 - t / 2, (P.h + 0.6) / 2, (P.z0 + P.z1) / 2]]);
  st.push([[t, P.h + 0.6, P.z1 - P.z0], [P.x1 + t / 2, (P.h + 0.6) / 2, (P.z0 + P.z1) / 2]]);
  st.push([[P.x1 - P.x0 + 2 * t, t, P.z1 - P.z0], [(P.x0 + P.x1) / 2, P.h + 0.6 + t / 2, (P.z0 + P.z1) / 2]]);
  st.push([[P.x1 - P.x0, 0.1, P.z1 - P.z0], [(P.x0 + P.x1) / 2, -0.05, (P.z0 + P.z1) / 2]]);
  return { plaster: pl, stone: st };
};
const passageKit = () => {
  const k = new Kit(), P = T.passage, mx = (P.x0 + P.x1) / 2, w = P.x1 - P.x0;
  // barrel vault: arch ribs and curved panels
  const n = 10, R = w / 2;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI, a1 = ((i + 1) / n) * Math.PI, am = (a0 + a1) / 2;
    const x = mx - Math.cos(am) * R, y = P.h + Math.sin(am) * R * 0.6;
    k.box("matte", [2 * R * Math.sin((a1 - a0) / 2) + 0.02, 0.16, P.z1 - P.z0], [x, y, (P.z0 + P.z1) / 2], "#cfc3a8", { rot: [0, 0, Math.atan2(Math.cos(am) * 0.6, Math.sin(am))] });
  }
  for (let z = P.z0 + 1.2; z < P.z1 - 0.5; z += 2.2) for (let i = 0; i < n; i++) {
    const am = ((i + 0.5) / n) * Math.PI;
    k.box("matte", [2 * R * Math.sin(Math.PI / n / 2) + 0.04, 0.12, 0.3], [mx - Math.cos(am) * (R - 0.08), P.h + Math.sin(am) * (R - 0.08) * 0.6 - 0.04, z], "#b8ab90", { rot: [0, 0, Math.atan2(Math.cos(am) * 0.6, Math.sin(am))] });
  }
  // flagstone floor joints are in the texture; a worn runner of flat stones
  k.box("matte", [w * 0.5, 0.012, P.z1 - P.z0], [mx, 0.006, (P.z0 + P.z1) / 2], "#9c9080");
  return k.build();
};

export type StairsProps = {
  doorOpen?: number;          // 0..1 the locked door (swings into the passage)
  knob?: "on" | "off" | "floor";   // the brass knob: fitted / removed / lying on the bottom step
  sideOpen?: number;          // 0..1 the side door leaves in the façade (swing inward)
  lights?: boolean;           // the stairwell's own lights (default true)
  beam?: number;              // window beam + dust (default 1)
  lightScale?: number;        // multiplies the stairwell lights (cross-blends)
  sceneFx?: boolean;          // write background + fog (default true)
};
export const BackStairs: React.FC<StairsProps> = ({ doorOpen = 0, knob = "on", sideOpen = 1, lights = true, beam = 1, lightScale = 1, sceneFx = true }) => {
  const statics = useMemo(() => kitMeshes(stairKit(), "cool"), []);
  const pass = useMemo(() => kitMeshes(passageKit(), "warm"), []);
  const slabs = useMemo(wallSlabs, []);
  const mats = useMemo(() => ({
    plaster: boxMat(plasterTex(), { scale: 1 / 2.2, rough: 0.95, bump: 0.5 }),
    dado: boxMat(plasterTex(), { scale: 1 / 2.2, rough: 0.7, color: "#7a6646", bump: 0.3 }),
    stone: boxMat(stoneTex(), { scale: 1 / 2, rough: 0.92, bump: 0.8 }),
    door: new THREE.MeshStandardMaterial({ color: COL.door, roughness: 0.55 }),
    frost: new THREE.MeshStandardMaterial({ color: "#e8ecdc", emissive: "#fff2d6", emissiveIntensity: 1.25, roughness: 0.3, transparent: true, opacity: 0.92 }),
    win: new THREE.MeshBasicMaterial({ color: new THREE.Color("#eef4ff").multiplyScalar(2.6) }),
    brass: new THREE.MeshStandardMaterial({ color: "#c8a050", metalness: 0.85, roughness: 0.3, envMapIntensity: 1 }),
    leaf: new THREE.MeshStandardMaterial({ color: "#4a3a28", roughness: 0.6 }),
  }), []);
  const D = T.door;
  const doorA = doorOpen * 1.6;   // hinge at the +x edge, swings toward +z (into the passage)
  const knobAt: V3 = [D.w - 0.1, 1.0, 0];
  return (
    <group>
      {lights ? (
        <LvLights
          sun={{ dir: T.winDir, col: "#e8f0ff", I: 3.2, target: [0.3, 3.6, -13], size: 7, map: 2048, far: 40 }}
          hemi={{ sky: "#a8a49a", ground: "#4a4234", I: 0.75 }}
          bg="#141210" fog={["#3a3a38", 6, 40]}
          points={[
            { at: [0.2, 4.6, -14.6], col: "#d8e2f0", I: 5, dist: 12 },           // window bounce
            { at: [D.x, 1.6, D.z - 0.6], col: "#ffe8c0", I: 1.2, dist: 5 },      // glow through the frosted panel
            { at: [-0.2, 2.2, -1.2], col: "#fff0d8", I: 6 * sideOpen, dist: 9 },  // daylight from the open side door
          ]}
          scale={lightScale} sceneFx={sceneFx}
        />
      ) : null}
      {slabs.plaster.map(([s, c], i) => <mesh key={`p${i}`} material={mats.plaster} position={c} castShadow receiveShadow><boxGeometry args={s} /></mesh>)}
      {/* dark oil-paint dado on the stairwell walls */}
      <mesh material={mats.dado} position={[T.x0 + 0.01, 0.6, (T.z0 + T.z1) / 2]} receiveShadow><boxGeometry args={[0.02, 1.2, T.z1 - T.z0]} /></mesh>
      {slabs.stone.map(([s, c], i) => <mesh key={`s${i}`} material={mats.stone} position={c} castShadow receiveShadow><boxGeometry args={s} /></mesh>)}
      {statics.map((m, i) => <primitive key={i} object={m} />)}
      {pass.map((m, i) => <primitive key={`v${i}`} object={m} />)}
      {/* landing window: bright glass (source) + beam */}
      <mesh material={mats.win} position={[T.window.x, T.window.y, T.z0 - 0.2]}><planeGeometry args={[T.window.w, T.window.h]} /></mesh>
      {beam > 0.01 ? <Shafts rect={[T.window.x - 0.4, T.window.x + 0.4, T.z0 - 0.1, T.z0 + 0.1]} y={T.window.y + 0.6} dir={T.winDir} floorY={T.midY} I={beam * 2.2} color="#dfe8ff" slices={5} /> : null}
      {beam > 0.01 ? <Dust center={[0.2, 4.4, -14]} size={[3, 3, 3]} n={400} I={beam * 0.8} color="#e8f0ff" /> : null}
      {/* the locked door: panelled leaf, frosted upper panel, brass knob + escutcheon */}
      <group position={[D.x + D.w / 2, 0, D.z]} rotation={[0, doorA, 0]}>
        <group position={[-D.w, 0, 0]}>
          <mesh material={mats.door} position={[D.w / 2, 0.5, 0]} castShadow receiveShadow><boxGeometry args={[D.w, 1.0, 0.05]} /></mesh>
          <mesh material={mats.door} position={[D.w / 2, D.h - 0.08, 0]} castShadow><boxGeometry args={[D.w, 0.16, 0.05]} /></mesh>
          <mesh material={mats.door} position={[0.06, 1.55, 0]} castShadow><boxGeometry args={[0.12, 1.1, 0.05]} /></mesh>
          <mesh material={mats.door} position={[D.w - 0.06, 1.55, 0]} castShadow><boxGeometry args={[0.12, 1.1, 0.05]} /></mesh>
          <mesh material={mats.frost} position={[D.w / 2, 1.55, 0]}><boxGeometry args={[D.w - 0.24, 1.1, 0.012]} /></mesh>
          <mesh material={mats.door} position={[D.w / 2, 1.55, 0]}><boxGeometry args={[0.035, 1.1, 0.03]} /></mesh>
          {/* lower raised panels */}
          <mesh material={mats.door} position={[D.w / 2, 0.52, -0.035]}><boxGeometry args={[D.w - 0.22, 0.75, 0.02]} /></mesh>
          {/* escutcheon plate on the stair side, knob */}
          <mesh material={mats.brass} position={[knobAt[0], knobAt[1], -0.03]}><boxGeometry args={[0.06, 0.2, 0.008]} /></mesh>
          <mesh material={mats.door} position={[knobAt[0], knobAt[1] - 0.05, -0.036]}><boxGeometry args={[0.012, 0.03, 0.004]} /></mesh>
          {knob === "on" ? (
            <group position={[knobAt[0], knobAt[1], -0.03]}>
              <mesh material={mats.brass} position={[0, 0, -0.03]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.009, 0.009, 0.06, 8]} /></mesh>
              <mesh material={mats.brass} position={[0, 0, -0.07]} scale={[1, 1, 0.8]}><sphereGeometry args={[0.032, 16, 12]} /></mesh>
            </group>
          ) : <mesh material={mats.door} position={[knobAt[0], knobAt[1], -0.032]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.008, 0.008, 0.01, 8]} /></mesh>}
        </group>
      </group>
      {knob === "floor" ? <mesh material={mats.brass} position={[D.x + 0.15, 0.03, D.z - 0.7]} scale={[1, 0.8, 1]}><sphereGeometry args={[0.032, 16, 12]} /></mesh> : null}
      {/* side door leaves in the façade (inward) */}
      {[-1, 1].map((s) => (
        <group key={s} position={[T.side.x + s * T.side.w / 2, 0, -0.35]} rotation={[0, s * sideOpen * 1.45, 0]}>
          <mesh material={mats.leaf} position={[-s * T.side.w / 4, T.side.h / 2, 0]} castShadow receiveShadow><boxGeometry args={[T.side.w / 2, T.side.h, 0.08]} /></mesh>
          <mesh material={mats.leaf} position={[-s * T.side.w / 4, T.side.h * 0.7, -0.05]}><boxGeometry args={[T.side.w / 2 - 0.2, T.side.h * 0.35, 0.03]} /></mesh>
          <mesh material={mats.leaf} position={[-s * T.side.w / 4, T.side.h * 0.25, -0.05]}><boxGeometry args={[T.side.w / 2 - 0.2, T.side.h * 0.3, 0.03]} /></mesh>
        </group>
      ))}
      <mesh material={glassMat("cool", 0.1)} position={[T.window.x, T.window.y, T.z0 - 0.06]} renderOrder={5}><planeGeometry args={[T.window.w, T.window.h]} /></mesh>
    </group>
  );
};
void xf;
