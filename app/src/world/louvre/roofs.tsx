// PARIS ROOFTOPS -> ATTIC ROOM. A field of Haussmann blocks north of the street (zinc mansards, dormers, chimney pots,
// window-grid façades; low detail), the Eiffel Tower far away in the haze, and one hero building on the "attic
// street" whose open dormer window leads into a tiny attic room (Peruggia's room): sloped wallpapered wall, plank
// floor, iron bed, table and chair, washstand with basin and jug, a white work coat on a hook, an oil lamp, and the
// wooden TRUNK with a FALSE BOTTOM (lid, removable floor panel, the painting wrapped in cloth underneath).
// Morning or dusk (tod 0..1). Light: the sun through the dormer window (its shadow box shrinks as the camera goes
// in) and, at dusk, the oil lamp on the table. Same world as the street (street.tsx): the camera can crane up from
// the street over the roofs and glide into the window.
import React, { useMemo } from "react";
import * as THREE from "three";
import { useStage } from "../../engine/context";
import { WorldLights } from "../lights";
import { Sky, Clouds } from "../sky";
import type { CloudSpec } from "../sky";
import { blendMood, MoodState } from "../moods";
import { blotches, boxMat, canvasTex, clamp, glassMat, Kit, kitMeshes, lerp, rng, sstep, V3, xf } from "./kit";
import { Bldg, buildRow, CORNICE_Y, limestoneTex, railTex, windowGridTex, zincTex } from "./haussmann";
import { PARIS_DUSK, PARIS_MORNING } from "./seasons";
import { MonaLisa } from "./paintings";
import { Shafts, Dust } from "./air";
import { ConvexGeometry } from "three/examples/jsm/geometries/ConvexGeometry.js";

// ---------------------------------------------------------------- layout
const HERO_Z = 96, HERO_X0 = -6, HERO_X1 = 4;
const FLOOR_Y = CORNICE_Y + 0.3;
/** the attic: room floor centre, the dormer window (centre of the opening, outside face), the trunk */
export const ATTIC = {
  floorY: FLOOR_Y,
  heroZ: HERO_Z,                                  // hero building façade (faces -z, onto the attic street)
  window: [-1, FLOOR_Y + 1.35, HERO_Z - 0.32] as V3,
  room: { x0: -2.8, x1: 0.8, z0: HERO_Z - 0.1, z1: HERO_Z + 3.7 },   // interior extents (front z0 is the slope foot)
  trunk: [-1.95, FLOOR_Y, HERO_Z + 2.55] as V3,   // trunk centre on the floor (long side along x)
  bed: [0.3, FLOOR_Y, HERO_Z + 2.4] as V3,
  table: [-2.25, FLOOR_Y, HERO_Z + 0.75] as V3,
  /** sun through the window (toward the light) for morning / dusk */
  sunMorning: [0.32, 0.5, -0.8] as V3,
  sunDusk: [-0.55, 0.22, -0.8] as V3,
  eiffel: [-150, 0, 900] as V3,
};
const A = ATTIC;

// ---------------------------------------------------------------- the block field (low detail)
const SEGS: [number, number][] = [[-110, -48], [-36, 20], [32, 78], [90, 140]];
const ROWS: { z: number; face: 1 | -1 }[] = [{ z: 84, face: 1 }, { z: 96, face: -1 }, { z: 140, face: 1 }, { z: 152, face: -1 }, { z: 196, face: 1 }, { z: 208, face: -1 }, { z: 250, face: 1 }];
const fieldRows = () => {
  const out: ReturnType<typeof buildRow>[] = [];
  let seed = 100;
  for (const row of ROWS) for (const [a, b] of SEGS) {
    const spans: [number, number][] = row.z === HERO_Z && a === -36 ? [[a, HERO_X0], [HERO_X1, b]] : [[a, b]];
    for (const [s0, s1] of spans) {
      const list: Bldg[] = [];
      let x = s0;
      const r = rng(seed);
      while (x < s1 - 4) { const w = Math.min(s1 - x, 11 + r() * 7); list.push({ x0: x, x1: x + w, depth: 12, seed: seed++ }); x += w; }
      // façade at z = row.z; face -1 looks toward -z (rotate 180: mirror the x spans), face +1 toward +z
      const m = new THREE.Matrix4().makeTranslation(0, 0, row.z).multiply(new THREE.Matrix4().makeRotationY(row.face < 0 ? Math.PI : 0));
      const L = row.face < 0 ? list.map((q) => ({ ...q, x0: -q.x1, x1: -q.x0 })) : list;
      out.push(buildRow(L, m, "low"));
    }
  }
  return out;
};

// ---------------------------------------------------------------- the Eiffel Tower (toy silhouette, far away)
const eiffelKit = () => {
  const k = new Kit(), c = "#6a5a4a", leg = (sx: number, sz: number) => {
    const pts: V3[] = [];
    for (let i = 0; i <= 8; i++) { const t = i / 8, y = t * 116, sp = 62 * Math.pow(1 - t, 1.9) + 4; pts.push([sx * sp / 2, y, sz * sp / 2]); }
    for (let i = 0; i < 8; i++) k.rod("matte", pts[i], pts[i + 1], 4.2 * (1 - i / 10), c, 6);
  };
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) leg(sx, sz);
  k.box("matte", [46, 4, 46], [0, 57, 0], c); k.box("matte", [24, 3, 24], [0, 116, 0], c);
  k.add("matte", new THREE.CylinderGeometry(2.2, 9, 160, 8), c, xf([0, 196, 0]));
  k.box("matte", [8, 5, 8], [0, 278, 0], c); k.rod("matte", [0, 280, 0], [0, 300, 0], 0.8, c, 6);
  for (const sx of [-1, 1]) k.add("matte", new THREE.TorusGeometry(20, 2.2, 6, 16, Math.PI), c, xf([0, 20, sx * 31], [0, 0, 0], [1, 1, 1]));
  return k.build();
};

// ---------------------------------------------------------------- hero building: custom mansard with the dormer and the room
const wallpaperTex = () => canvasTex("wallpaper", 256, 256, (g, W, H) => {
  g.fillStyle = "#d8c8a4"; g.fillRect(0, 0, W, H);
  g.fillStyle = "#c8b48c"; for (let i = 0; i < 4; i++) g.fillRect(i * (W / 4), 0, W / 8, H);
  const r = rng(6);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const x = i * (W / 4) + W / 8 + W / 16, y = j * (H / 4) + (i % 2) * (H / 8);
    g.fillStyle = "#b8986a"; for (let p = 0; p < 5; p++) { const a = (p / 5) * Math.PI * 2; g.beginPath(); g.ellipse(x + Math.cos(a) * 6, y + Math.sin(a) * 6, 5, 3, a, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = "#9a5a4a"; g.beginPath(); g.arc(x, y, 3, 0, Math.PI * 2); g.fill();
    void r;
  }
  blotches(g, W, H, 30, 4, ["#a89070", "#f0e4c8"], 20, 80, 0.12);
});
const planksTex = () => canvasTex("planks", 512, 512, (g, W, H) => {
  const r = rng(12), n = 6, pw = W / n;
  for (let i = 0; i < n; i++) {
    const k = 0.85 + r() * 0.25;
    g.fillStyle = `rgb(${150 * k},${110 * k},${72 * k})`; g.fillRect(i * pw, 0, pw, H);
    g.fillStyle = "rgba(60,36,20,0.25)"; for (let s = 0; s < 6; s++) g.fillRect(i * pw + r() * pw, 0, 1.5, H);
    g.fillStyle = "#3a2414"; g.fillRect(i * pw, 0, 3, H);
    const cut = r() * H; g.fillRect(i * pw, cut, pw, 3);
  }
  blotches(g, W, H, 30, 15, ["#4a2e18", "#c8a070"], 20, 90, 0.12);
});
const SLOPE = { run: 1.45, rise: 3.5 };   // steep mansard slope: horizontal run over its rise
const slopeAng = Math.atan2(SLOPE.run, SLOPE.rise);
/** z of the slope (outer face) at height h above the room floor, in world */
const slopeZ = (h: number) => HERO_Z - 0.15 + h * (SLOPE.run / SLOPE.rise);

/** pieces of the front slope around the dormer opening: [x0, x1, h0, h1] in world x / height above the floor */
const SLOPE_PIECES: [number, number, number, number][] = [[HERO_X0, -1.62, 0, 3.5], [-0.38, HERO_X1, 0, 3.5], [-1.62, -0.38, 0, 0.55], [-1.62, -0.38, 2.35, 3.5]];
const heroRoofKit = () => {
  const k = new Kit(), Hc = CORNICE_Y, D = 12, W = HERO_X1 - HERO_X0, mx = (HERO_X0 + HERO_X1) / 2;
  // cornice
  k.box("matte", [W + 0.02, 0.55, 0.75], [mx, Hc + 0.05, HERO_Z - 0.22], "#ddd0b4", { r: 0.06 });
  // dormer: cheeks, roof (gable), sill, frame
  const dx = -1, y0 = FLOOR_Y + 0.55, y1 = FLOOR_Y + 2.35, zf = HERO_Z - 0.32;
  for (const s of [-1, 1]) k.box("matte", [0.14, y1 - y0 + 0.1, slopeZ(2.35) - zf + 0.1], [dx + s * 0.62, (y0 + y1) / 2, (zf + slopeZ(2.35)) / 2], "#e2d6bc", { r: 0.03 });
  // the dormer's own little pitched roof: a triangular prism resting on the cheeks (fix 2026-11-30: it used to be a
  // 45°-rotated box whose lower half hung over the window and poked through the cheeks -> z-fighting flicker)
  {
    const tri = new THREE.Shape(); tri.moveTo(-0.76, 0); tri.lineTo(0.76, 0); tri.lineTo(0, 0.44); tri.closePath();
    const depth = slopeZ(2.83) + 0.1 - (zf - 0.12);   // ends inside the mansard slope (not into the room)
    k.add("iron", new THREE.ExtrudeGeometry(tri, { depth, bevelEnabled: false }), "#6e7a86", xf([dx, y1 + 0.04, zf - 0.12]));
  }
  k.box("matte", [1.45, 0.16, 0.2], [dx, y1 + 0.08, zf - 0.05], "#e6dac0", { r: 0.03 });
  k.box("matte", [1.3, 0.1, 0.5], [dx, y0 - 0.02, zf + 0.12], "#ddd0b4");
  for (const s of [-1, 1]) k.box("satin", [0.08, y1 - y0, 0.1], [dx + s * 0.5, (y0 + y1) / 2, zf + 0.04], "#ece6d8");
  k.box("satin", [1.08, 0.08, 0.1], [dx, y1 - 0.04, zf + 0.04], "#ece6d8");
  // dormer inner floor (window reveal) and ceiling
  k.box("matte", [1.1, 0.05, slopeZ(0.55) - zf + 0.1], [dx, y0 + 0.02, (zf + slopeZ(0.55)) / 2], "#d0c4a8");
  k.box("matte", [1.1, 0.05, slopeZ(2.35) - zf + 0.1], [dx, y1 - 0.02, (zf + slopeZ(2.35)) / 2], "#e8e0cc");
  // chimneys
  for (const cx of [HERO_X0 + 0.4, HERO_X1 - 0.4]) {
    k.box("matte", [0.7, 6.4, 3.2], [cx, Hc + 0.3 + 3.2, HERO_Z + 2.5 + 1.6], "#d0b494", { r: 0.03 });
    for (let p = 0; p < 6; p++) k.cyl("matte", 0.11, 0.09, 0.5, [cx, Hc + 6.95, HERO_Z + 2.7 + p * 0.5], "#c06a3c", { seg: 10 });
  }
  void D;
  return k.build();
};
const roomKit = () => {
  const k = new Kit(), R = A.room, y = FLOOR_Y;
  // iron bed: frame, mattress, blanket, pillow
  const b = A.bed;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.cyl("iron", 0.022, 0.022, sz < 0 ? 0.95 : 0.75, [b[0] + sx * 0.45, y + (sz < 0 ? 0.475 : 0.375), b[2] + sz * 0.98], "#2a2a2e", { seg: 8 });
  for (const sz of [-1, 1]) { k.rod("iron", [b[0] - 0.45, y + (sz < 0 ? 0.92 : 0.72), b[2] + sz * 0.98], [b[0] + 0.45, y + (sz < 0 ? 0.92 : 0.72), b[2] + sz * 0.98], 0.02, "#2a2a2e"); for (let i = -2; i <= 2; i++) k.rod("iron", [b[0] + i * 0.15, y + 0.42, b[2] + sz * 0.98], [b[0] + i * 0.15, y + (sz < 0 ? 0.92 : 0.72), b[2] + sz * 0.98], 0.01, "#2a2a2e", 6); }
  k.box("cloth", [0.88, 0.16, 1.9], [b[0], y + 0.5, b[2]], "#e8e2d2", { r: 0.06 });
  k.box("cloth", [0.94, 0.08, 1.3], [b[0], y + 0.6, b[2] + 0.28], "#7a6a56", { r: 0.04 });
  k.box("cloth", [0.6, 0.12, 0.34], [b[0], y + 0.64, b[2] - 0.72], "#f0ece2", { r: 0.06 });
  // table + chair (under the window, left)
  const t = A.table;
  k.box("satin", [0.9, 0.05, 0.6], [t[0], y + 0.74, t[2]], "#8a6440", { r: 0.01 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box("satin", [0.05, 0.72, 0.05], [t[0] + sx * 0.38, y + 0.36, t[2] + sz * 0.24], "#7a5634");
  const c: V3 = [t[0] + 0.15, y, t[2] + 0.62];
  k.box("satin", [0.42, 0.04, 0.42], [c[0], y + 0.45, c[2]], "#7a5634");
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box("satin", [0.04, 0.45, 0.04], [c[0] + sx * 0.18, y + 0.225, c[2] + sz * 0.18], "#6a4a2e");
  for (const sx of [-1, 1]) k.box("satin", [0.04, 0.5, 0.04], [c[0] + sx * 0.18, y + 0.72, c[2] + 0.19], "#6a4a2e");
  k.box("satin", [0.4, 0.12, 0.03], [c[0], y + 0.88, c[2] + 0.19], "#6a4a2e");
  // things on the table: a bowl, a bottle, a few papers
  k.cyl("matte", 0.08, 0.05, 0.06, [t[0] + 0.25, y + 0.8, t[2] - 0.05], "#e8e4d8", { seg: 14 });
  k.cyl("satin", 0.035, 0.035, 0.24, [t[0] + 0.05, y + 0.89, t[2] + 0.12], "#2e4a32", { seg: 10 });
  k.box("matte", [0.22, 0.01, 0.3], [t[0] - 0.12, y + 0.77, t[2] + 0.05], "#efe6d0", { rot: [0, 0.3, 0] });
  // washstand with basin and jug (back right corner)
  const w: V3 = [-0.5, y, R.z1 - 0.3];
  k.box("satin", [0.6, 0.78, 0.42], [w[0] - 0.2, y + 0.39, w[2]], "#7a5a3a", { r: 0.02 });
  k.box("matte", [0.62, 0.04, 0.44], [w[0] - 0.2, y + 0.8, w[2]], "#e0dcd0");
  k.add("matte", new THREE.SphereGeometry(0.19, 20, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), "#f2f0ea", xf([w[0] - 0.22, y + 0.98, w[2]], [0, 0, 0], [1, 0.6, 1]));
  k.add("matte", new THREE.LatheGeometry([[0, 0], [0.08, 0], [0.09, 0.05], [0.07, 0.16], [0.05, 0.22], [0.07, 0.28], [0.06, 0.3]].map(([a, bb]) => new THREE.Vector2(a, bb)), 16), "#f2f0ea", xf([w[0] - 0.02, y + 0.82, w[2] - 0.05]));
  // a white work coat on a hook on the back wall, a small mirror, a shelf
  const cx = -1.8;
  k.cyl("iron", 0.012, 0.012, 0.08, [cx, y + 1.75, R.z1 - 0.04], "#2a2a2a", { rot: [Math.PI / 2, 0, 0], seg: 6 });
  k.box("cloth", [0.52, 0.95, 0.12], [cx, y + 1.25, R.z1 - 0.1], "#efece4", { r: 0.05 });
  k.box("cloth", [0.16, 0.7, 0.1], [cx - 0.3, y + 1.35, R.z1 - 0.12], "#e8e4dc", { r: 0.04, rot: [0, 0, 0.12] });
  k.box("cloth", [0.16, 0.7, 0.1], [cx + 0.3, y + 1.35, R.z1 - 0.12], "#e8e4dc", { r: 0.04, rot: [0, 0, -0.12] });
  k.box("satin", [0.36, 0.48, 0.03], [w[0] - 0.2, y + 1.45, R.z1 - 0.02], "#6a4a2a", { r: 0.01 });
  k.box("satin", [0.3, 0.42, 0.01], [w[0] - 0.2, y + 1.45, R.z1 - 0.04], "#b8c4c8");
  k.box("satin", [0.9, 0.04, 0.22], [R.x0 + 0.5, y + 1.7, R.z1 - 0.12], "#7a5634");
  for (let i = 0; i < 4; i++) k.box("matte", [0.05, 0.22, 0.16], [R.x0 + 0.2 + i * 0.07, y + 1.83, R.z1 - 0.12], ["#6a2a22", "#2a3a5a", "#3a4a2a", "#7a6a3a"][i]);
  // ceiling beam
  k.box("satin", [R.x1 - R.x0, 0.16, 0.16], [(R.x0 + R.x1) / 2, y + 2.47, HERO_Z + 1.8], "#6a4a2e");
  return k.build();
};

// ---------------------------------------------------------------- the trunk with a false bottom
const TRUNK = { L: 1.06, H: 0.56, D: 0.74, t: 0.025, false: 0.17 };
const trunkKit = () => {
  const k = new Kit(), { L, H, D, t } = TRUNK, wood = "#6a4428", band = "#2e2a26";
  k.box("satin", [L, t, D], [0, t / 2, 0], wood);
  for (const s of [-1, 1]) { k.box("satin", [L, H, t], [0, H / 2, s * (D / 2 - t / 2)], wood); k.box("satin", [t, H, D], [s * (L / 2 - t / 2), H / 2, 0], wood); }
  k.box("matte", [L - 2 * t, 0.002, D - 2 * t], [0, t + 0.001, 0], "#3a2a1c");                       // dark inside
  // iron bands, brass corners, lock plate, handles
  // iron bands wrap the outside only (front, back, bottom) — never through the inside
  for (const x of [-0.3, 0.3]) for (const s of [-1, 1]) k.box("iron", [0.04, H + 0.01, 0.008], [x, H / 2, s * (D / 2 + 0.004)], band);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { k.box("brass", [0.07, 0.07, 0.07], [sx * (L / 2 - 0.03), H - 0.03, sz * (D / 2 - 0.03)], "#b8903e", { r: 0.01 }); k.box("brass", [0.07, 0.07, 0.07], [sx * (L / 2 - 0.03), 0.035, sz * (D / 2 - 0.03)], "#b8903e", { r: 0.01 }); }
  k.box("brass", [0.12, 0.12, 0.02], [0, H - 0.08, D / 2 + 0.008], "#c8a050", { r: 0.01 });
  for (const s of [-1, 1]) k.add("iron", new THREE.TorusGeometry(0.06, 0.012, 6, 12, Math.PI), band, xf([s * (L / 2 + 0.015), H * 0.62, 0], [0, Math.PI / 2, Math.PI]));
  return k.build();
};
const lidKit = () => {
  const k = new Kit(), { L, D } = TRUNK, wood = "#6e4829";
  // lid local origin at the back hinge line; the lid extends toward +z
  k.box("satin", [L + 0.01, 0.08, D + 0.01], [0, 0.04, D / 2], wood, { r: 0.02 });
  // shallow barrel top: half cylinder along x, flattened in height (scale acts before the rotation: local x -> up)
  k.add("satin", new THREE.CylinderGeometry(D / 2, D / 2, L + 0.01, 20, 1, false, 0, Math.PI), wood, xf([0, 0.08, D / 2], [0, 0, Math.PI / 2], [0.22, 1, 1]));
  for (const x of [-0.3, 0.3]) k.add("iron", new THREE.CylinderGeometry(D / 2 + 0.006, D / 2 + 0.006, 0.04, 20, 1, false, 0, Math.PI), "#2e2a26", xf([x, 0.08, D / 2], [0, 0, Math.PI / 2], [0.235, 1, 1]));
  k.box("brass", [0.08, 0.1, 0.02], [0, -0.01, D + 0.012], "#c8a050", { r: 0.01 });
  return k.build();
};
const panelKit = () => {
  // the false floor: a thin board (with finger notch) carrying folded clothes
  const k = new Kit(), { L, D, t } = TRUNK;
  k.box("satin", [L - 2 * t - 0.01, 0.018, D - 2 * t - 0.01], [0, 0, 0], "#7a5232");
  k.box("matte", [0.1, 0.02, 0.03], [L / 2 - 0.12, 0.004, 0], "#3a2618");
  const cl: [number, number, string][] = [[-0.26, -0.12, "#e8e2d4"], [0.08, -0.14, "#4a5a7a"], [0.3, 0.12, "#6a5a48"], [-0.18, 0.16, "#dcd4c4"]];
  for (const [x, z, c] of cl) k.box("cloth", [0.36, 0.07, 0.28], [x, 0.045, z], c, { r: 0.03 });
  k.box("cloth", [0.34, 0.06, 0.26], [-0.26, 0.11, -0.12], "#c8beac", { r: 0.03 });
  return k.build();
};
export type TrunkProps = {
  at?: V3; yaw?: number;   // yaw default PI: the lock side faces -z (the room / the window), the lid hinges at the wall
  lid?: number;        // 0 closed .. 1 open (thrown back)
  panel?: number;      // 0 in place .. 1 lifted out and set down beside the trunk
  cloth?: number;      // 1 = painting fully wrapped .. 0 = cloth opened (painting visible); 0 hides the cloth
  painting?: boolean;  // the hidden painting under the false bottom (default true)
};
export const Trunk: React.FC<TrunkProps> = ({ at = A.trunk, yaw = Math.PI, lid = 0, panel = 0, cloth = 1, painting = true }) => {
  const body = useMemo(() => kitMeshes(trunkKit(), "warm"), []);
  const lidM = useMemo(() => kitMeshes(lidKit(), "warm"), []);
  const pan = useMemo(() => kitMeshes(panelKit(), "warm"), []);
  const { D, H } = TRUNK;
  const la = -lid * 1.95;
  // panel path: straight up out of the trunk, then over to the floor beside it (local -x), tilted
  const up = sstep(0, 0.45, panel), over = sstep(0.4, 1, panel);
  const pp: V3 = [-lerp(0, TRUNK.L * 0.5 + 0.55, over), lerp(TRUNK.false, H + 0.35, up) * (1 - over) + over * 0.25, lerp(0, -0.12, over)];
  return (
    <group position={at} rotation={[0, yaw, 0]}>
      {body.map((m, i) => <primitive key={i} object={m} />)}
      <group position={[0, H, -D / 2]} rotation={[la, 0, 0]}>{lidM.map((m, i) => <primitive key={i} object={m} />)}</group>
      <group position={pp} rotation={[0, 0, -over * 1.15]}>{pan.map((m, i) => <primitive key={i} object={m} />)}</group>
      {painting ? (
        <group position={[0, 0.08, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          {/* long side along the trunk; the top of the picture toward the trunk's local +x end */}
          <group rotation={[0, 0, -Math.PI / 2]}><MonaLisa frame={false} cloth={cloth} /></group>
        </group>
      ) : null}
    </group>
  );
};

// ---------------------------------------------------------------- oil lamp (dusk)
const lampKit = (at: V3) => {
  const k = new Kit(), [x, y, z] = at;
  k.cyl("brass", 0.07, 0.09, 0.03, [x, y + 0.015, z], "#b8903e", { seg: 14 });
  k.add("satin", new THREE.SphereGeometry(0.075, 16, 12), "#8a6a3a", xf([x, y + 0.09, z], [0, 0, 0], [1, 0.75, 1]));
  k.cyl("brass", 0.03, 0.04, 0.05, [x, y + 0.165, z], "#b8903e", { seg: 10 });
  k.add("satin", new THREE.LatheGeometry([[0.025, 0], [0.05, 0.04], [0.05, 0.1], [0.03, 0.2], [0.032, 0.24]].map(([a, b]) => new THREE.Vector2(a, b)), 16), "#f0e8d8", xf([x, y + 0.19, z]));
  return k.build();
};

// ---------------------------------------------------------------- the component
export type RoofsProps = {
  tod?: number;          // 0 morning .. 1 dusk
  window?: number;       // dormer casements 0 closed .. 1 open inward
  lid?: number; panel?: number; cloth?: number; painting?: boolean;
  lamp?: number;         // oil lamp flame (default: on at dusk)
  field?: boolean;       // the surrounding roofs (default true; off for interior-only shots)
  lights?: boolean;
};
const CLOUDS: CloudSpec[] = [
  { at: [-160, 150, 520], size: 60, puffs: 8, flat: 0.45 }, { at: [120, 170, 600], size: 70, puffs: 9, flat: 0.4 }, { at: [300, 140, 420], size: 50, puffs: 7, flat: 0.5 },
  { at: [-320, 160, 300], size: 55, puffs: 7, flat: 0.45 },
];
export const ParisRoofs: React.FC<RoofsProps> = ({ tod = 0, window: win = 1, lid = 0, panel = 0, cloth = 1, painting = true, lamp, field = true, lights = true }) => {
  const st = useStage();
  const k = clamp(tod), R = A.room;
  const base = blendMood(PARIS_MORNING, PARIS_DUSK, k);
  const sunDir: V3 = [lerp(A.sunMorning[0], A.sunDusk[0], k), lerp(A.sunMorning[1], A.sunDusk[1], k), lerp(A.sunMorning[2], A.sunDusk[2], k)];
  // inside the room: hemisphere fill drops (the window is the light), shadow box shrinks around the room
  const cam = st.cam.pos, dIn = Math.hypot(cam[0] - A.window[0], cam[1] - A.window[1], cam[2] - A.window[2]);
  const inside = cam[2] > A.window[2] + 0.2 && Math.abs(cam[0] - A.window[0]) < 3 && Math.abs(cam[1] - FLOOR_Y - 1.2) < 1.5 ? 1 : sstep(3, 0.4, dIn) * 0.8;
  const m: MoodState = { ...base, sunDir, lightDir: sunDir, fogFar: 1700, fogNear: 80, hemiI: base.hemiI * lerp(1, 0.62, inside), sunI: base.sunI * lerp(1, 1.35, inside) };
  const shadowSize = Math.exp(lerp(Math.log(150), Math.log(4.5), sstep(60, 3, dIn)));
  const target: V3 = dIn < 25 ? [A.trunk[0] + 0.5, FLOOR_Y + 0.5, A.trunk[2] - 1.0] : [st.cam.look[0], 20, st.cam.look[2]];
  const rows = useMemo(() => (field ? fieldRows() : []), [field]);
  const rowMeshes = useMemo(() => rows.map((r) => kitMeshes(r.kit.build(), "street")), [rows]);
  const hero = useMemo(() => {
    const h = buildRow([{ x0: -HERO_X1, x1: -HERO_X0, depth: 12, seed: 501, roof: false, signs: [-1, -1], awning: [-1, -1] }], new THREE.Matrix4().makeTranslation(0, 0, HERO_Z).multiply(new THREE.Matrix4().makeRotationY(Math.PI)), "high");
    return { h, meshes: kitMeshes(h.kit.build(), "street"), roof: kitMeshes(heroRoofKit(), "street"), room: kitMeshes(roomKit(), "warm") };
  }, []);
  const eiffel = useMemo(() => kitMeshes(eiffelKit(), "street", [false, false]), []);
  const lampM = useMemo(() => kitMeshes(lampKit([A.table[0] - 0.25, FLOOR_Y + 0.765, A.table[2] - 0.1]), "warm"), []);
  const mats = useMemo(() => ({
    grid: boxMat(windowGridTex(), { scale: 1 / 2.7, scaleV: 1 / 3.2, rough: 0.9 }),
    stone: boxMat(limestoneTex(), { scale: 1 / 2.2, rough: 0.9, bump: 0.6 }),
    zinc: boxMat(zincTex(), { scale: 1 / 2.0, rough: 0.55, metal: 0.25, env: "street", envI: 0.5 }),
    rail: new THREE.MeshStandardMaterial({ map: railTex(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.6, metalness: 0.3 }),
    paper: boxMat(wallpaperTex(), { scale: 1 / 0.7, rough: 0.92, bump: 0.3 }),
    planks: boxMat(planksTex(), { scale: 1 / 1.2, rough: 0.75, bump: 0.5 }),
    road: boxMat(limestoneTex(), { scale: 1 / 1.4, rough: 0.9, color: "#8a8680" }),
    flame: new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffb860").multiplyScalar(5) }),
    sash: new THREE.MeshStandardMaterial({ color: "#ece6d8", roughness: 0.6 }),
  }), []);
  const slopeMats = useMemo(() => [mats.zinc, mats.zinc, mats.zinc, mats.zinc, mats.paper, mats.zinc], [mats]);
  const sideWalls = useMemo(() => [R.x0 - 0.08, R.x1 + 0.08].map((x) => {
    // wedge-shaped side wall that follows the sloped front (never pokes out of the roof)
    const pts: THREE.Vector3[] = [];
    for (const dx of [-0.08, 0.08]) for (const [z, yy] of [[slopeZ(0) + 0.17, 0], [R.z1 + 0.2, 0], [R.z1 + 0.2, 2.7], [slopeZ(2.7) + 0.17, 2.7]]) pts.push(new THREE.Vector3(x + dx, FLOOR_Y + yy, z));
    return new ConvexGeometry(pts);
  }), []); // eslint-disable-line react-hooks/exhaustive-deps
  const lampOn = lamp ?? sstep(0.4, 0.8, k);
  const fl = 0.9 + 0.1 * Math.sin(st.f * 0.9) * Math.sin(st.f * 0.37 + 1.3);
  return (
    <group>
      {lights ? (
        <>
          <WorldLights mood={m} target={target} shadowSize={shadowSize} shadowMap={4096} />
          <pointLight position={[A.table[0] - 0.25, FLOOR_Y + 1.05, A.table[2] - 0.1]} color="#ffb46a" intensity={lampOn * 3.2 * fl} distance={6} decay={2} />
          {/* bounce from the sunlit floor patch under the window (its source is in frame) */}
          <pointLight position={[A.trunk[0] + 0.3, FLOOR_Y + 0.35, A.trunk[2] - 0.6]} color={k > 0.5 ? "#ffb070" : "#ffe2b8"} intensity={inside * 2.2 * (1 - 0.5 * k)} distance={4.5} decay={2} />
        </>
      ) : null}
      <Sky mood={m} />
      <Clouds mood={m} clouds={CLOUDS} />
      {/* streets of the field (flat) */}
      {field ? <mesh material={mats.road} position={[15, -0.06, 150]} receiveShadow><boxGeometry args={[320, 0.1, 260]} /></mesh> : null}
      {rows.map((r, i) => (
        <group key={i}>
          <mesh geometry={r.stone} material={mats.grid} castShadow receiveShadow />
          {r.zinc ? <mesh geometry={r.zinc} material={mats.zinc} castShadow receiveShadow /> : null}
          {rowMeshes[i].map((x, j) => <primitive key={j} object={x} />)}
        </group>
      ))}
      <group position={A.eiffel} scale={0.85}>{eiffel.map((x, i) => <primitive key={i} object={x} />)}</group>
      {/* hero building: façade detail, custom mansard with the open dormer */}
      <mesh geometry={hero.h.stone} material={mats.stone} castShadow receiveShadow />
      {hero.h.rail ? <mesh geometry={hero.h.rail} material={mats.rail} castShadow /> : null}
      {hero.meshes.map((x, i) => <primitive key={`hm${i}`} object={x} />)}
      {hero.roof.map((x, i) => <primitive key={`hr${i}`} object={x} />)}
      {SLOPE_PIECES.map(([x0, x1, h0, h1], i) => {
        const len = (h1 - h0) / Math.cos(slopeAng), hm = (h0 + h1) / 2;
        return <mesh key={`sp${i}`} material={slopeMats} position={[(x0 + x1) / 2, FLOOR_Y + hm, slopeZ(hm) + 0.08]} rotation={[slopeAng, 0, 0]} castShadow receiveShadow><boxGeometry args={[x1 - x0, len, 0.16]} /></mesh>;
      })}
      {/* upper shallow slope + flat top + gable ends */}
      <mesh material={mats.zinc} position={[(HERO_X0 + HERO_X1) / 2, FLOOR_Y + 4.05, HERO_Z + 3.0]} rotation={[Math.atan2(3.2, 1.1), 0, 0]} castShadow receiveShadow><boxGeometry args={[HERO_X1 - HERO_X0, 3.4, 0.14]} /></mesh>
      <mesh material={mats.zinc} position={[(HERO_X0 + HERO_X1) / 2, FLOOR_Y + 4.6, HERO_Z + 8.3]} castShadow receiveShadow><boxGeometry args={[HERO_X1 - HERO_X0, 0.14, 7.4]} /></mesh>
      {/* the room: walls (wallpaper), floor (planks), ceiling */}
      <mesh material={mats.planks} position={[(R.x0 + R.x1) / 2, FLOOR_Y - 0.05, (R.z0 + R.z1) / 2]} receiveShadow><boxGeometry args={[R.x1 - R.x0 + 0.4, 0.1, R.z1 - R.z0 + 0.4]} /></mesh>
      {sideWalls.map((g, i) => <mesh key={`sw${i}`} geometry={g} material={mats.paper} castShadow receiveShadow />)}
      <mesh material={mats.paper} position={[(R.x0 + R.x1) / 2, FLOOR_Y + 1.3, R.z1 + 0.08]} castShadow receiveShadow><boxGeometry args={[R.x1 - R.x0 + 0.4, 2.6, 0.16]} /></mesh>
      {/* ceiling: its front edge stays inside the slope's thickness (fix 2026-11-30: it used to start 15 cm in front of
          the roof and showed through the zinc outside as a wallpaper band) */}
      <mesh material={mats.paper} position={[(R.x0 + R.x1) / 2, FLOOR_Y + 2.6, (slopeZ(2.54) + 0.12 + R.z1 + 0.15) / 2]} castShadow receiveShadow><boxGeometry args={[R.x1 - R.x0 + 0.4, 0.12, R.z1 + 0.15 - (slopeZ(2.54) + 0.12)]} /></mesh>
      {hero.room.map((x, i) => <primitive key={`rm${i}`} object={x} />)}
      {/* dormer casements (open inward), glass */}
      {[-1, 1].map((s) => (
        <group key={s} position={[A.window[0] + s * 0.46, FLOOR_Y + 1.45, A.window[2] + 0.08]} rotation={[0, s * -win * 1.5, 0]}>
          <group position={[-s * 0.23, 0, 0]}>
            <mesh material={mats.sash} castShadow><boxGeometry args={[0.46, 1.72, 0.04]} /></mesh>
            <mesh material={glassMat("street", 0.12)} position={[0, 0, 0.025]} renderOrder={5}><planeGeometry args={[0.36, 1.6]} /></mesh>
          </group>
        </group>
      ))}
      <Trunk at={A.trunk} yaw={Math.PI} lid={lid} panel={panel} cloth={cloth} painting={painting} />
      {lampM.map((x, i) => <primitive key={`l${i}`} object={x} />)}
      {lampOn > 0.01 ? <mesh material={mats.flame} position={[A.table[0] - 0.25, FLOOR_Y + 1.02, A.table[2] - 0.1]} scale={[1, 1.8, 1]}><sphereGeometry args={[0.018 * lampOn, 10, 8]} /></mesh> : null}
      <Shafts rect={[0, 0, 0, 0]} y={0} win={{ x0: A.window[0] - 0.42, x1: A.window[0] + 0.42, y0: FLOOR_Y + 0.62, y1: FLOOR_Y + 2.28, z: A.window[2] + 0.1 }} dir={sunDir} floorY={FLOOR_Y} I={(1 - k * 0.6) * 1.6} color={k > 0.5 ? "#ffb880" : "#ffe6b8"} slices={4} />
      <Dust center={[A.window[0], FLOOR_Y + 1.2, A.window[2] + 1.3]} size={[2.4, 2.2, 2.4]} n={350} I={0.7} />
    </group>
  );
};
void lerp;
