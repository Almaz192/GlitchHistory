// SUNNY 1911 PARIS STREET outside the Louvre's side door: the Louvre façade (rusticated limestone, tall arched
// windows, pilasters, balustrade; the side door at x = -0.2 opens onto it — stairs.tsx is behind), a cobbled street
// with granite kerbs and pavements, a row of Haussmann buildings opposite (shops, signs, awnings, balconies, zinc
// mansards, chimneys) with a side street, cast-iron gas lamps, plane trees, a Morris column and a hoarding with the
// WANTED posters, a horse cart and an early motor car. Seasons (0 summer .. 4 summer) change sky, trees, fallen
// leaves, snow; poster age follows the season unless given. Sky / lights reuse the island-world <Sky> / <WorldLights>.
import React, { useMemo } from "react";
import * as THREE from "three";
import { useStage } from "../../engine/context";
import { WorldLights } from "../lights";
import { Sky, Clouds } from "../sky";
import type { CloudSpec } from "../sky";
import { MoodState } from "../moods";
import { blotches, boxMat, canvasTex, clamp, Kit, kitMeshes, lerp, rng, V3, xf } from "./kit";
import { awningTex, Bldg, buildRow, limestoneTex, railTex, signAtlas, zincTex } from "./haussmann";
import { STAIRS } from "./stairs";
import { LV_FONT, useLvFont } from "./font";
import { FallenLeaves, PARIS_MORNING, PlaneTrees, seasonAmounts, seasonMood, setSnow, Snowfall } from "./seasons";
import { MorrisColumn, Poster } from "./posters";
import { HorseCart, OldCar } from "./vehicles";

export const STREET = {
  facadeZ: 0,                 // Louvre façade plane (street side z > 0)
  kerbNear: 3.2, kerbFar: 14.8, rowZ: 18, kerbH: 0.14,
  door: [STAIRS.side.x, 0, 0] as V3,
  sideStreet: [20, 32] as [number, number],   // cross street x range (runs toward +z)
  morris: [6.5, 0.14, 16.4] as V3,
  hoarding: { x0: 12.4, x1: 18.6, z: 17.2 },
  /** where the cart / car drive (centre lines, along x) */
  laneFar: 11.6, laneNear: 6.6,
};
const S = STREET;

/** a walking line out of the side door into the street: u 0..1 (passage -> doorway -> pavement -> turn east) */
export function exitPath(u: number): V3 {
  const pts: V3[] = [[-0.3, 0, -5.2], [-0.25, 0, -2.0], [-0.2, 0, 0.6], [0.2, 0.14, 2.2], [2.2, 0.14, 2.6], [6.5, 0.14, 2.2]];
  const L: number[] = [0];
  for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]));
  const d = clamp(u) * L[L.length - 1];
  let i = 1;
  while (i < L.length - 1 && L[i] < d) i++;
  const t = (d - L[i - 1]) / Math.max(1e-6, L[i] - L[i - 1]), a = pts[i - 1], b = pts[i];
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

// ---------------------------------------------------------------- textures
const cobbleTex = () => canvasTex("cobbles", 512, 512, (g, W, H) => {
  // granite setts, 512 px = 1.6 m: rows of 16 cm, running bond
  g.fillStyle = "#4a4640"; g.fillRect(0, 0, W, H);
  const r = rng(3), rows = 10, rh = H / rows;
  for (let y = 0; y < rows; y++) {
    let x = y % 2 ? -rh * 0.6 : 0;
    while (x < W) {
      const w = rh * (1.1 + r() * 0.5), k = 0.85 + r() * 0.3, hue = r();
      g.fillStyle = hue < 0.33 ? `rgb(${150 * k},${146 * k},${138 * k})` : hue < 0.66 ? `rgb(${138 * k},${132 * k},${124 * k})` : `rgb(${150 * k},${140 * k},${122 * k})`;
      const rr = 7;
      g.beginPath(); g.roundRect(x + 2.5, y * rh + 2.5, w - 5, rh - 5, rr); g.fill();
      g.fillStyle = "rgba(255,255,255,0.12)"; g.beginPath(); g.roundRect(x + 5, y * rh + 4, w - 12, rh * 0.35, rr); g.fill();
      x += w;
    }
  }
  blotches(g, W, H, 40, 5, ["#2a2622", "#8a8070"], 20, 90, 0.12);
});
const pavementTex = () => canvasTex("pavement", 512, 512, (g, W, H) => {
  g.fillStyle = "#b4aa98"; g.fillRect(0, 0, W, H);
  blotches(g, W, H, 80, 8, ["#9a907e", "#c8bfae", "#8a8272"], 20, 110, 0.14);
  g.strokeStyle = "rgba(60,55,45,0.35)"; g.lineWidth = 3;
  for (let i = 0; i <= 2; i++) { g.beginPath(); g.moveTo(0, (i * H) / 2); g.lineTo(W, (i * H) / 2); g.stroke(); g.beginPath(); g.moveTo((i * W) / 2, 0); g.lineTo((i * W) / 2, H); g.stroke(); }
});
const louvreStoneTex = () => canvasTex("louvre-stone", 512, 512, (g, W, H) => {
  // big rusticated courses 0.6 m (512 px = 2.4 m), deep shadowed joints
  g.fillStyle = "#8a806c"; g.fillRect(0, 0, W, H);
  const rows = 4, bh = H / rows;
  for (let r = 0; r < rows; r++) for (let c = -1; c < 3; c++) {
    const x = c * (W / 2) + (r % 2 ? W / 4 : 0), y = r * bh, k = 0.93 + ((r * 3 + c * 7) % 4) * 0.03;
    g.fillStyle = `rgb(${226 * k},${214 * k},${190 * k})`; g.fillRect(x + 4, y + 5, W / 2 - 8, bh - 9);
    g.fillStyle = "rgba(255,255,245,0.18)"; g.fillRect(x + 4, y + 5, W / 2 - 8, 6);
  }
  blotches(g, W, H, 70, 13, ["#a89878", "#f0e6d0", "#7a7060"], 15, 80, 0.12);
});

// ---------------------------------------------------------------- the Louvre façade (z = 0, facing +z)
const louvreKit = () => {
  const k = new Kit(), cream = "#e2d6ba", D = STAIRS.side;
  const x0 = -48, x1 = 48;
  // cornice, string course, balustrade
  k.box("matte", [x1 - x0, 0.7, 1.0], [0, 17.6, 0.35], "#ddd0b2", { r: 0.1 });
  k.box("matte", [x1 - x0, 0.3, 0.5], [0, 7.0, 0.2], "#d8caa8", { r: 0.05 });
  k.box("matte", [x1 - x0, 0.25, 0.7], [0, 18.95, 0.2], "#d8caa8");
  for (let x = x0 + 0.3; x < x1; x += 0.42) { k.cyl("matte", 0.1, 0.13, 0.75, [x, 18.45, 0.2], "#e0d4b8", { seg: 8 }); }
  k.box("matte", [x1 - x0, 0.2, 0.5], [0, 18.0, 0.2], "#d8caa8");
  // bays: pilasters + tall arched windows on the upper floor, square windows on the ground floor
  for (let x = x0 + 3; x < x1; x += 6) {
    k.box("matte", [0.9, 10.2, 0.32], [x - 3, 12.4, 0.16], "#e6dcc2", { r: 0.04 });
    k.box("matte", [1.1, 0.5, 0.42], [x - 3, 17.1, 0.21], "#ddd0b2", { r: 0.05 });
    if (Math.abs(x - D.x) < 3.2) continue;   // the side door bay
    // upper arched window
    k.box("satin", [2.0, 4.6, 0.06], [x, 11.0, 0.03], "#2e3644");
    k.add("satin", new THREE.CircleGeometry(1.0, 20, 0, Math.PI), "#2e3644", xf([x, 13.3, 0.04]));
    k.box("matte", [0.08, 5.4, 0.1], [x, 11.4, 0.07], "#ebe4d4");
    for (const yy of [10.0, 12.0]) k.box("matte", [2.0, 0.07, 0.1], [x, yy, 0.07], "#ebe4d4");
    for (const s of [-1, 1]) k.box("matte", [0.28, 4.8, 0.3], [x + s * 1.14, 11.0, 0.15], cream, { r: 0.03 });
    k.add("matte", new THREE.TorusGeometry(1.14, 0.15, 6, 20, Math.PI), cream, xf([x, 13.3, 0.15], [0, 0, 0], [1, 1, 1.5]));
    k.box("matte", [0.42, 0.62, 0.42], [x, 14.5, 0.22], "#ece2ca", { r: 0.05 });
    k.box("matte", [2.6, 0.18, 0.5], [x, 8.62, 0.25], "#d8caa8");
    // ground floor window (barred)
    k.box("satin", [1.5, 2.2, 0.06], [x, 3.6, 0.03], "#2a3038");
    for (let b = -0.6; b <= 0.61; b += 0.2) k.box("iron", [0.035, 2.2, 0.035], [x + b, 3.6, 0.12], "#1e1e1e");
    k.box("matte", [2.0, 0.2, 0.36], [x, 2.4, 0.18], "#d8caa8");
    k.box("matte", [2.0, 0.42, 0.3], [x, 4.92, 0.15], "#e0d4b8", { r: 0.04 });
  }
  // the side door: arched stone surround, keystone, lamp bracket either side
  const dx = D.x;
  for (const s of [-1, 1]) k.box("matte", [0.45, D.h, 0.5], [dx + s * (D.w / 2 + 0.22), D.h / 2, 0.1], cream, { r: 0.04 });
  k.add("matte", new THREE.TorusGeometry(D.w / 2 + 0.22, 0.24, 8, 20, Math.PI), cream, xf([dx, D.h, 0.1], [0, 0, 0], [1, 1, 2.0]));
  k.box("matte", [0.5, 0.72, 0.6], [dx, D.h + D.w / 2 + 0.25, 0.18], "#ece2ca", { r: 0.06 });
  k.box("matte", [D.w + 2.2, 0.3, 0.5], [dx, D.h + D.w / 2 + 0.95, 0.2], "#d8caa8", { r: 0.04 });
  // fanlight grille in the arch
  for (let a = 0.2; a < Math.PI; a += 0.35) k.rod("iron", [dx, D.h, -0.3], [dx + Math.cos(a) * (D.w / 2 - 0.05), D.h + Math.sin(a) * (D.w / 2 - 0.05), -0.3], 0.02, "#1e1e1e", 5);
  // stone threshold
  k.box("matte", [D.w + 0.6, 0.14, 0.7], [dx, 0.07, 0.1], "#cfc4aa", { r: 0.02 });
  return k.build();
};
/** the Louvre façade wall slabs around the side-door hole (stone material) */
const louvreSlabs = (): [V3, V3][] => {
  const D = STAIRS.side, t = 0.6, H = 17.3, x0 = -48, x1 = 48, a = D.x - D.w / 2, b = D.x + D.w / 2, top = D.h + D.w / 2;
  return [
    [[a - x0, H, t], [(x0 + a) / 2, H / 2, -t / 2]],
    [[x1 - b, H, t], [(b + x1) / 2, H / 2, -t / 2]],
    [[D.w, H - top, t], [D.x, top + (H - top) / 2, -t / 2]],
    // the arch spandrels (the arch itself is open: we close the corners above the leaf height)
    [[D.w, top - D.h, t * 0.25], [D.x, D.h + (top - D.h) / 2, -t + 0.05]],
  ];
};

// ---------------------------------------------------------------- street furniture
const lampKit = (spots: V3[]) => {
  const k = new Kit(), c = "#1e2a24";
  for (const p of spots) {
    const [x, y, z] = p;
    k.cyl("satin", 0.2, 0.24, 0.5, [x, y + 0.25, z], c, { seg: 12 });
    k.cyl("satin", 0.1, 0.16, 0.5, [x, y + 0.7, z], c, { seg: 12 });
    k.cyl("satin", 0.07, 0.09, 2.6, [x, y + 2.2, z], c, { seg: 10 });
    k.add("satin", new THREE.TorusGeometry(0.1, 0.025, 6, 14), c, xf([x, y + 1.6, z], [Math.PI / 2, 0, 0]));
    k.rod("satin", [x - 0.32, y + 3.2, z], [x + 0.32, y + 3.2, z], 0.025, c, 6);      // ladder bar
    k.cyl("satin", 0.12, 0.08, 0.16, [x, y + 3.58, z], c, { seg: 10 });
    // lantern: four glass sides + cap + finial
    k.cyl("satin", 0.15, 0.24, 0.6, [x, y + 3.95, z], "#2a3430", { seg: 4, open: true });
    k.cyl("glow", 0.14, 0.22, 0.56, [x, y + 3.95, z], "#e8e2cc", { seg: 4 });
    k.cyl("satin", 0.3, 0.12, 0.2, [x, y + 4.32, z], c, { seg: 4 });
    k.sphere("satin", 0.06, [x, y + 4.5, z], c, 1, 8);
  }
  return k.build();
};
const kerbKit = () => {
  const k = new Kit(), L = 140;
  k.box("matte", [L, S.kerbH + 0.12, 0.3], [10, (S.kerbH - 0.12) / 2, S.kerbNear - 0.15], "#a8a49a", { r: 0.03 });
  k.box("matte", [L, S.kerbH + 0.12, 0.3], [10, (S.kerbH - 0.12) / 2, S.kerbFar + 0.15], "#a8a49a", { r: 0.03 });
  // gutters
  k.box("matte", [L, 0.02, 0.4], [10, 0.005, S.kerbNear + 0.2], "#5a564e");
  k.box("matte", [L, 0.02, 0.4], [10, 0.005, S.kerbFar - 0.2], "#5a564e");
  return k.build();
};
const hoardingKit = () => {
  const k = new Kit(), H = S.hoarding, r = rng(4);
  for (let x = H.x0; x < H.x1; x += 0.24) k.box("satin", [0.22, 2.5 + r() * 0.1, 0.04], [x + 0.11, 1.4, H.z], r() < 0.5 ? "#7a6448" : "#6a563e");
  for (const y of [0.6, 2.2]) k.box("satin", [H.x1 - H.x0, 0.12, 0.05], [(H.x0 + H.x1) / 2, y, H.z + 0.04], "#5a4632");
  return k.build();
};

// ---------------------------------------------------------------- building rows
const ROW_MAIN: Bldg[] = [
  { x0: -70, x1: -55, depth: 14, seed: 1 }, { x0: -55, x1: -41, depth: 14, seed: 2 }, { x0: -41, x1: -25, depth: 14, seed: 3 },
  { x0: -25, x1: -12, depth: 14, seed: 4, signs: [0, 1], awning: [-1, 0] }, { x0: -12, x1: 4, depth: 14, seed: 5, signs: [2, 3, 4], shops: 3, awning: [1, -1, 2] },
  { x0: 4, x1: 20, depth: 14, seed: 6, signs: [5, 6], awning: [3, -1] },
  { x0: 32, x1: 47, depth: 14, seed: 7, signs: [7, 1] }, { x0: 47, x1: 62, depth: 14, seed: 8 }, { x0: 62, x1: 80, depth: 14, seed: 9 },
];
const ROW_SIDE: Bldg[] = [{ x0: 32, x1: 46, depth: 13, seed: 11 }, { x0: 46, x1: 62, depth: 13, seed: 12 }, { x0: 62, x1: 70, depth: 13, seed: 13 }];
/** the rows in world space: main row (façades at z = 18 facing -z) + both sides of the cross street */
const streetRows = () => {
  // main row: local x -> world x (rotate 180 deg flips x, so mirror the spec)
  const mirror = (l: Bldg[]) => l.map((b) => ({ ...b, x0: -b.x1, x1: -b.x0 }));
  const main = buildRow(mirror(ROW_MAIN), new THREE.Matrix4().makeTranslation(0, 0, S.rowZ).multiply(new THREE.Matrix4().makeRotationY(Math.PI)));
  // cross street: west side faces +x at x = 20 (local x runs +z ... rotateY(+90) maps local x -> -z, so mirror)
  const west = buildRow(mirror(ROW_SIDE), new THREE.Matrix4().makeTranslation(S.sideStreet[0], 0, 0).multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2)), "high");
  const east = buildRow(ROW_SIDE, new THREE.Matrix4().makeTranslation(S.sideStreet[1], 0, 0).multiply(new THREE.Matrix4().makeRotationY(-Math.PI / 2)), "high");
  return [main, west, east];
};

// ---------------------------------------------------------------- the component
export type ParisStreetProps = {
  season?: number;            // 0 summer, 1 autumn, 2 winter, 3 spring, 4 summer (continuous)
  posterAge?: number;         // 0..1 (default: season / 4)
  posterTitle?: string;       // "WANTED" (default) / "AVIS" / ...
  posters?: boolean;          // Morris column + hoarding posters (default true)
  cart?: number | null;       // x of the horse cart on the far lane (null = none)
  car?: number | null;        // x of the motor car on the near lane, driving west (null = none)
  mood?: MoodState;           // override the sky / light (default: the season's)
  lights?: boolean;           // default true
  clouds?: boolean;           // default true
  snowfall?: number;          // falling snow amount (default: from the season)
  sky?: boolean;              // draw the sky dome (default true; off when another location draws it)
  fillScale?: number;         // multiplies the sky fill (e.g. inside the passage looking out)
};
const CLOUDS: CloudSpec[] = [
  { at: [-120, 140, 260], size: 40, puffs: 7, flat: 0.5 }, { at: [60, 160, 320], size: 55, puffs: 8, flat: 0.45 }, { at: [200, 130, 200], size: 38, puffs: 6, flat: 0.5 },
  { at: [-40, 180, 420], size: 60, puffs: 8, flat: 0.4 }, { at: [140, 150, -260], size: 45, puffs: 7, flat: 0.5 },
];
const LAMPS: V3[] = [[-30, S.kerbH, 2.7], [-16, S.kerbH, 2.7], [-5.5, S.kerbH, 2.7], [12.5, S.kerbH, 2.7], [26, S.kerbH, 2.7], [40, S.kerbH, 2.7], [-24, S.kerbH, 15.3], [-10, S.kerbH, 15.3], [2, S.kerbH, 15.3], [16, S.kerbH, 15.3], [36, S.kerbH, 15.3], [50, S.kerbH, 15.3]];
const TREES = [-34, -23, -13, -1.5, 10.5, 38, 49, 60].map((x, i) => ({ at: [x, S.kerbH, 16.2] as V3, yaw: i * 1.7, s: 0.95 + ((i * 37) % 10) / 50 }));

export const ParisStreet: React.FC<ParisStreetProps> = ({ season = 0, posterAge, posterTitle = "WANTED", posters = true, cart = null, car = null, mood, lights = true, clouds = true, snowfall, sky = true, fillScale = 1 }) => {
  const st = useStage();
  const font = useLvFont();
  const a = seasonAmounts(season);
  const m = mood ?? seasonMood(season);
  setSnow(a.snow);
  const louvre = useMemo(() => kitMeshes(louvreKit(), "street"), []);
  const lamps = useMemo(() => kitMeshes(lampKit(LAMPS), "street"), []);
  const kerbs = useMemo(() => kitMeshes(kerbKit(), "street"), []);
  const hoard = useMemo(() => kitMeshes(hoardingKit(), "street"), []);
  const rows = useMemo(streetRows, []);
  const rowMeshes = useMemo(() => rows.map((r) => kitMeshes(r.kit.build(), "street")), [rows]);
  const mats = useMemo(() => ({
    cobble: boxMat(cobbleTex(), { scale: 1 / 1.6, rough: 0.8, bump: 1.4, env: "street", envI: 0.2 }),
    pave: boxMat(pavementTex(), { scale: 1 / 2.2, rough: 0.9, bump: 0.4 }),
    louvre: boxMat(louvreStoneTex(), { scale: 1 / 2.4, rough: 0.9, bump: 1.0 }),
    stone: boxMat(limestoneTex(), { scale: 1 / 2.2, rough: 0.9, bump: 0.6 }),
    zinc: boxMat(zincTex(), { scale: 1 / 2.0, rough: 0.55, metal: 0.25, env: "street", envI: 0.5 }),
    rail: new THREE.MeshStandardMaterial({ map: railTex(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.6, metalness: 0.3, color: "#ffffff" }),
    awn: new THREE.MeshStandardMaterial({ map: awningTex(), side: THREE.DoubleSide, roughness: 0.9 }),
  }), []);
  const signMat = useMemo(() => (font ? new THREE.MeshStandardMaterial({ map: signAtlas(LV_FONT), roughness: 0.5 }) : null), [font]);
  const age = posterAge ?? clamp(season / 4);
  const fall = snowfall ?? a.snow * 0.9;
  return (
    <group>
      {lights ? <WorldLights mood={m} target={[st.cam.look[0], 0, st.cam.look[2]]} shadowSize={32} shadowMap={4096} fillScale={fillScale} /> : null}
      {sky ? <Sky mood={m} /> : null}
      {sky && clouds && m.disc !== "none" ? <Clouds mood={m} clouds={CLOUDS} /> : null}
      {/* ground: cobbled road, pavements (raised), side street */}
      <mesh material={mats.cobble} position={[10, -0.05, (S.kerbNear + S.kerbFar) / 2]} receiveShadow><boxGeometry args={[150, 0.1, S.kerbFar - S.kerbNear]} /></mesh>
      <mesh material={mats.pave} position={[10, S.kerbH / 2 - 0.05, S.kerbNear / 2]} receiveShadow><boxGeometry args={[150, S.kerbH + 0.1, S.kerbNear]} /></mesh>
      <mesh material={mats.pave} position={[10, S.kerbH / 2 - 0.05, (S.kerbFar + S.rowZ) / 2]} receiveShadow><boxGeometry args={[150, S.kerbH + 0.1, S.rowZ - S.kerbFar]} /></mesh>
      <mesh material={mats.cobble} position={[(S.sideStreet[0] + S.sideStreet[1]) / 2, -0.04, 60]} receiveShadow><boxGeometry args={[S.sideStreet[1] - S.sideStreet[0], 0.1, 84]} /></mesh>
      {kerbs.map((x, i) => <primitive key={`k${i}`} object={x} />)}
      {/* Louvre façade */}
      {louvreSlabs().map(([s, c], i) => <mesh key={`l${i}`} material={mats.louvre} position={c} castShadow receiveShadow><boxGeometry args={s} /></mesh>)}
      {louvre.map((x, i) => <primitive key={`L${i}`} object={x} />)}
      {/* Haussmann rows */}
      {rows.map((r, i) => (
        <group key={`r${i}`}>
          <mesh geometry={r.stone} material={mats.stone} castShadow receiveShadow />
          {r.zinc ? <mesh geometry={r.zinc} material={mats.zinc} castShadow receiveShadow /> : null}
          {r.rail ? <mesh geometry={r.rail} material={mats.rail} castShadow /> : null}
          {r.awn ? <mesh geometry={r.awn} material={mats.awn} castShadow receiveShadow /> : null}
          {r.sign && signMat ? <mesh geometry={r.sign} material={signMat} /> : null}
          {rowMeshes[i].map((x, j) => <primitive key={j} object={x} />)}
        </group>
      ))}
      {lamps.map((x, i) => <primitive key={`g${i}`} object={x} />)}
      <PlaneTrees spots={TREES} season={season} />
      <FallenLeaves amount={a.leaves} areas={LEAF_AREAS} />
      {posters ? (
        <group>
          <MorrisColumn at={S.morris} yaw={0.25} age={age} title={posterTitle} />
          {hoard.map((x, i) => <primitive key={`h${i}`} object={x} />)}
          {[0, 1, 2, 3].map((i) => <Poster key={`p${i}`} kind={i === 2 ? "notice" : "wanted"} title={posterTitle} at={[S.hoarding.x0 + 0.9 + i * 1.5, 1.55 + (i % 2) * 0.12, S.hoarding.z - 0.025]} yaw={Math.PI} w={0.66} h={0.92} age={Math.min(1, age * (0.85 + i * 0.08))} seed={20 + i} />)}
        </group>
      ) : null}
      {cart !== null ? <HorseCart at={[cart, 0, S.laneFar]} dist={cart} /> : null}
      {car !== null ? <OldCar at={[car, 0, S.laneNear]} yaw={Math.PI} dist={-car} /> : null}
      <Snowfall amount={fall} />
    </group>
  );
};
const LEAF_AREAS = [
  { x: [-40, 40] as [number, number], z: [S.kerbFar + 0.3, S.rowZ - 0.2] as [number, number], y: S.kerbH, n: 900 },
  { x: [-40, 40] as [number, number], z: [S.kerbFar - 1.6, S.kerbFar - 0.05] as [number, number], y: 0, n: 700 },
  { x: [-40, 40] as [number, number], z: [0.4, S.kerbNear - 0.1] as [number, number], y: S.kerbH, n: 260 },
];
export { PARIS_MORNING };
