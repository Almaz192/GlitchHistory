// GH04 shots 2a-2c (owner: agent B): a 1930s CCC-style wooden fire lookout on a Blue Ridge summit.
// Tower axes: centred on the origin, ground y = 0 at its feet, the cab door and the stairs on the FRONT (+z) side.
//   legs: 4 tapered timber legs from (±2.7, 0, ±2.7) to (±1.75, 7.5, ±1.75), girts at 2.5 / 5.0 / 7.5, X braces in
//   every panel (one diagonal outside, one inside the leg line: no coincident faces).
//   stairs: three switchback flights in front of the +z face (constant lanes z = 3.1 inner / 3.95 outer), 12 risers
//   each: F0 outer 0 -> 2.5 (x +1.3 -> -1.3), landing at x < -1.3, F1 inner 2.5 -> 5 (x -1.3 -> +1.3), landing at
//   x > 1.3, F2 outer 5 -> 7.5 (x +1.3 -> -1.3) onto a top landing that joins the catwalk.
//   cab: 3.5 x 3.5 m on the floor y = 7.5, catwalk around it (±2.55, rail 1.0 m), lower walls to 0.95 m, windows
//   (6-light sashes) to 2.25 m, hip roof (green-grey shingles) with 0.45 m eaves, peak at y ≈ 11.15 — BARE, no rod.
//   door: front wall, x ∈ [-1.5, -0.7], open inward against the left wall. Inside: Osborne fire finder on its pedestal
//   in the middle, a cot along the back wall, a stool.
// Render-safety: geometry built once per page (memo); per-frame values (flash light) are written during render.
import React, { useMemo } from "react";
import * as THREE from "three";
import { Kit, MATS as LV_MATS, boxMat, canvasTex, blotches, MatName } from "../louvre/kit";
import { memo, rng, V3, Path, mix3 } from "./kit";

export const TW = {
  legB: 2.7, legT: 1.75, floor: 7.5, cab: 1.75, walk: 2.55, sill: 0.95, head: 2.25, eave: 2.4, over: 0.45, rise: 1.25,
  laneIn: 3.1, laneOut: 3.95, flightX: 1.3, landX: 2.05, steps: 12,
  door: { x0: -1.5, x1: -0.7 },
};
const FL = TW.floor;
/** z of the front face (leg line) at height y */
export const faceZ = (y: number) => TW.legB - ((TW.legB - TW.legT) * y) / FL;
export const ROOF_PEAK: V3 = [0, FL + TW.eave + TW.rise, 0];
export const ROOF_EAVE_Y = FL + TW.eave;
/** where he stands at the front window inside the cab (looking out, +z), and the door threshold */
export const WINDOW_SPOT: V3 = [0.15, FL, 1.2];
export const DOOR_IN: V3 = [-1.1, FL, 1.4];
export const DOOR_OUT: V3 = [-1.1, FL, 2.15];

// ---------------------------------------------------------------- the stair path (person root: feet line)
const L = TW.laneIn, O = TW.laneOut, X = TW.flightX;
/** ground near the foot of the stairs -> up all three flights -> top landing -> catwalk -> door -> the window */
export const UP_PTS: V3[] = [
  [2.9, 0, 5.4], [X + 0.25, 0, O], [-X, 2.5, O], [-1.68, 2.5, O - 0.1], [-1.68, 2.5, L + 0.1], [-X, 2.5, L], [X, 5.0, L],
  [1.68, 5.0, L + 0.1], [1.68, 5.0, O - 0.1], [X, 5.0, O], [-X, FL, O], [-1.66, FL, O - 0.3], [-1.5, FL, 2.75], DOOR_OUT, DOOR_IN, [-0.5, FL, 1.2], WINDOW_SPOT,
];
export const UP = new Path(UP_PTS);
/** the run down: window -> door -> top landing -> F2 down -> landing -> F1 down -> landing -> F0 down -> onto the grass */
export const DOWN = new Path([...UP_PTS].reverse());
/** distance along UP where each flight starts / ends (for poses: on stairs or on the flat) */
export const STAIR_SPANS: [number, number][] = [[1, 2], [5, 6], [9, 10]].map(([a, b]) => [UP.cum[a], UP.cum[b]]);
export const onStairs = (p: Path, d: number) => { const s = p.slope(d); return Math.abs(s) > 0.3 ? Math.sign(s) : 0; };

// ---------------------------------------------------------------- textures / materials
const woodTex = () => canvasTex("lk-wood", 256, 256, (g, W, H) => {
  g.fillStyle = "#d8d2c6"; g.fillRect(0, 0, W, H);
  const r = rng(7);
  for (let i = 0; i < 70; i++) {
    const y = r() * H, a = 0.05 + r() * 0.12;
    g.strokeStyle = r() < 0.5 ? "#6a5a48" : "#f4eee2"; g.globalAlpha = a; g.lineWidth = 1 + r() * 1.5;
    g.beginPath(); g.moveTo(0, y);
    for (let s = 0; s <= 16; s++) g.lineTo((s / 16) * W, y + Math.sin(s * 0.7 + i) * 1.6);
    g.stroke();
  }
  g.globalAlpha = 1;
  blotches(g, W, H, 40, 9, ["#8a7a66", "#f0ebe0"], 10, 40, 0.08);
});
export const shingleTex = () => canvasTex("lk-shingle", 256, 256, (g, W, H) => {
  const rows = 8, r = rng(17);
  for (let j = 0; j < rows; j++) {
    const y = (j / rows) * H, h = H / rows;
    let x = j % 2 ? -12 : 0;
    while (x < W) {
      const w = 14 + r() * 16, c = 0.82 + r() * 0.3;
      g.fillStyle = `rgb(${Math.round(96 * c)},${Math.round(112 * c)},${Math.round(100 * c)})`;
      g.fillRect(x, y, w - 1.5, h);
      g.fillStyle = "rgba(20,26,22,0.5)"; g.fillRect(x + w - 1.5, y, 1.5, h);
      x += w;
    }
    const gr = g.createLinearGradient(0, y, 0, y + h);
    gr.addColorStop(0, "rgba(20,24,20,0.55)"); gr.addColorStop(0.18, "rgba(20,24,20,0)"); gr.addColorStop(1, "rgba(255,255,255,0.06)");
    g.fillStyle = gr; g.fillRect(0, y, W, h);
  }
  blotches(g, W, H, 30, 4, ["#3a4438", "#9aa490"], 8, 30, 0.1);
});
export const towerMats = () => memo("lk-tower-mats", () => {
  const lv = LV_MATS("cool");
  const wood = boxMat(woodTex(), { scale: 1.3, vcol: true, rough: 0.9 });
  const glass = new THREE.MeshStandardMaterial({ color: "#d4e4ee", transparent: true, opacity: 0.12, roughness: 0.06, metalness: 0.2, depthWrite: false, side: THREE.DoubleSide });
  const roof = new THREE.MeshStandardMaterial({ map: shingleTex(), color: "#ffffff", roughness: 0.9, flatShading: true, side: THREE.DoubleSide });
  shingleTex().repeat.set(10, 7);
  return { wood, glass, roof, satin: lv.satin, cloth: lv.cloth, brass: lv.brass, iron: lv.iron, matte: lv.matte } as Record<string, THREE.Material>;
});

// ---------------------------------------------------------------- geometry helpers
const _u = new THREE.Vector3();
/** a rectangular beam from a to b: `w` across (horizontal side), `d` the other way */
function beam(k: Kit, mat: MatName, a: V3, b: V3, w: number, d: number, c: string | THREE.Color) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), ax = B.clone().sub(A), Ln = ax.length();
  ax.normalize();
  const side = Math.abs(ax.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : _u.set(0, 1, 0).cross(ax).normalize().clone();
  const up = new THREE.Vector3().crossVectors(ax, side).normalize();
  // box axes: x = side (w), y = along (Ln), z = up (d)
  const m = new THREE.Matrix4().makeBasis(side, ax, up).setPosition(A.clone().add(B).multiplyScalar(0.5));
  return k.add(mat, new THREE.BoxGeometry(w, Ln, d), c, m);
}
const box = (k: Kit, mat: MatName, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, c: string | THREE.Color) =>
  k.box(mat, [Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)], [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], c);

const TIMBER = "#9a8a74", TIMBER_D = "#857560", PLANK = "#a49478", SIDING = "#8a6446", TRIM = "#ece6d4", GREEN = "#5a6e58";

// ---------------------------------------------------------------- the tower kit
export const towerKit = () => memo("lk-tower-kit", () => {
  const k = new Kit(), r = rng(3);
  const tc = () => new THREE.Color(TIMBER).multiplyScalar(0.9 + r() * 0.2);
  const legAt = (sx: number, sz: number, y: number): V3 => { const h = TW.legB - ((TW.legB - TW.legT) * y) / FL; return [sx * h, y, sz * h]; };
  const corners: [number, number][] = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  // legs + concrete footings
  for (const [sx, sz] of corners) {
    beam(k, "matte", legAt(sx, sz, -0.2), legAt(sx, sz, FL - 0.13), 0.24, 0.24, tc());
    k.box("satin", [0.56, 0.42, 0.56], [sx * TW.legB, 0.06, sz * TW.legB], "#b8b2a6", { r: 0.03 });
  }
  // girts + X braces on the four faces
  const levels = [0, 2.5, 5.0, FL - 0.2];
  for (let f = 0; f < 4; f++) {
    const [ax, az] = corners[f], [bx, bz] = corners[(f + 1) % 4];
    const nx = (ax + bx) / 2, nz = (az + bz) / 2;             // outward face normal (horizontal part)
    const off = (p: V3, o: number): V3 => [p[0] + nx * o, p[1], p[2] + nz * o];
    for (let i = 1; i < levels.length; i++) {
      const y = levels[i];
      beam(k, "matte", legAt(ax, az, y), legAt(bx, bz, y), 0.12, 0.2, tc());
    }
    for (let i = 0; i < levels.length - 1; i++) {
      const y0 = levels[i] + 0.25, y1 = levels[i + 1] - 0.05;
      beam(k, "matte", off(legAt(ax, az, y0), 0.17), off(legAt(bx, bz, y1), 0.17), 0.06, 0.15, TIMBER_D);
      beam(k, "matte", off(legAt(bx, bz, y0), -0.17), off(legAt(ax, az, y1), -0.17), 0.06, 0.15, TIMBER_D);
    }
  }
  // floor: joists + one deck for cab and catwalk (top at FL) + its edge trim
  for (let x = -2.3; x <= 2.31; x += 0.46) box(k, "matte", x - 0.05, x + 0.05, FL - 0.34, FL - 0.1, -2.5, 2.5, TIMBER_D);
  box(k, "matte", -2.4, 2.4, FL - 0.42, FL - 0.34, -1.9, -1.7, TIMBER_D); box(k, "matte", -2.4, 2.4, FL - 0.42, FL - 0.34, 1.7, 1.9, TIMBER_D);
  // deck boards (gaps between boards: real geometry, no texture lines)
  for (let x = -TW.walk + 0.08; x < TW.walk; x += 0.15) box(k, "matte", x - 0.07, x + 0.065, FL - 0.1, FL, -TW.walk, TW.walk, new THREE.Color(PLANK).multiplyScalar(0.88 + r() * 0.2));
  // catwalk railing (gap on the front where the top landing joins: x in [-landX, -flightX])
  const railY = [0.5, 1.0], RW = TW.walk - 0.05;
  const rail = (a: V3, b: V3, posts = true) => {
    for (const h of railY) beam(k, "matte", [a[0], FL + h, a[2]], [b[0], FL + h, b[2]], 0.06, 0.08, TIMBER);
    if (!posts) return;
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 1.1));
    for (let i = 0; i <= n; i++) { const p = mix3(a, b, i / n); k.box("matte", [0.08, 1.04, 0.08], [p[0], FL + 0.52, p[2]], TIMBER_D); }
  };
  rail([-RW, 0, -RW], [RW, 0, -RW]); rail([RW, 0, -RW], [RW, 0, RW]); rail([-RW, 0, -RW], [-RW, 0, RW]);
  rail([-0.8, 0, RW], [RW, 0, RW]); rail([-RW, 0, RW], [-TW.landX - 0.04, 0, RW]);
  // ---------------- cab
  const C = TW.cab, wallT = 0.08, y0 = FL, ys = FL + TW.sill, yh = FL + TW.head, ye = FL + TW.eave;
  for (const [sx, sz] of corners) k.box("satin", [0.15, TW.eave, 0.15], [sx * (C - 0.03), FL + TW.eave / 2, sz * (C - 0.03)], TRIM);
  // lower walls (front has the door gap)
  const lowWall = (axis: "x" | "z", s: number, a0: number, a1: number) => {
    if (axis === "z") box(k, "matte", a0, a1, y0, ys, s * C - wallT / 2, s * C + wallT / 2, SIDING);
    else box(k, "matte", s * C - wallT / 2, s * C + wallT / 2, y0, ys, a0, a1, SIDING);
    // siding battens (proud of the wall)
    for (let y = y0 + 0.12; y < ys - 0.05; y += 0.16) {
      if (axis === "z") box(k, "matte", a0, a1, y - 0.012, y + 0.012, s * (C + 0.035) - 0.012, s * (C + 0.035) + 0.012, new THREE.Color(SIDING).multiplyScalar(0.82));
      else box(k, "matte", s * (C + 0.035) - 0.012, s * (C + 0.035) + 0.012, y - 0.012, y + 0.012, a0, a1, new THREE.Color(SIDING).multiplyScalar(0.82));
    }
  };
  lowWall("z", -1, -C + 0.07, C - 0.07); lowWall("x", 1, -C + 0.07, C - 0.07); lowWall("x", -1, -C + 0.07, C - 0.07);
  lowWall("z", 1, TW.door.x1 + 0.06, C - 0.07);
  // sills, headers, mullions, muntins (per wall) + one glass plane per wall section
  const glassQuads: { c: V3; w: number; h: number; ry: number }[] = [];
  const frameWall = (axis: "x" | "z", s: number, a0: number, a1: number, panes: number) => {
    const P = (a: number, y: number, o = 0): V3 => (axis === "z" ? [a, y, s * (C + o)] : [s * (C + o), y, a]);
    const B = (A0: number, A1: number, Y0: number, Y1: number, o0: number, o1: number, c: string) =>
      axis === "z" ? box(k, "satin", A0, A1, Y0, Y1, s * (C + o0), s * (C + o1), c) : box(k, "satin", s * (C + o0), s * (C + o1), Y0, Y1, A0, A1, c);
    B(a0, a1, ys - 0.04, ys + 0.03, -0.06, 0.1, TRIM);            // sill (proud outside)
    B(a0, a1, yh, ye, -0.055, 0.055, TRIM);                       // header band
    const w = (a1 - a0) / panes;
    for (let i = 0; i <= panes; i++) { if (i === 0 || i === panes) continue; const a = a0 + i * w; B(a - 0.045, a + 0.045, ys + 0.03, yh, -0.05, 0.05, TRIM); }
    // one horizontal muntin high in each sash (above a standing man's hat: his face stays in clear glass)
    for (let i = 0; i < panes; i++) B(a0 + i * w, a0 + (i + 1) * w, FL + 1.97, FL + 2.0, -0.025, 0.025, TRIM);
    const c = P((a0 + a1) / 2, (ys + 0.03 + yh) / 2);
    glassQuads.push({ c, w: a1 - a0, h: yh - ys - 0.03, ry: axis === "z" ? 0 : Math.PI / 2 });
  };
  frameWall("z", -1, -C + 0.075, C - 0.075, 3); frameWall("x", 1, -C + 0.075, C - 0.075, 3); frameWall("x", -1, -C + 0.075, C - 0.075, 3);
  frameWall("z", 1, TW.door.x1 + 0.05, C - 0.075, 1);
  // door frame + the narrow wall left of it + transom
  box(k, "satin", TW.door.x0 - 0.06, TW.door.x0, y0, FL + 2.05, C - 0.06, C + 0.06, TRIM);
  box(k, "satin", TW.door.x1, TW.door.x1 + 0.06, y0, ye, C - 0.06, C + 0.06, TRIM);
  box(k, "satin", TW.door.x0 - 0.06, TW.door.x1 + 0.06, FL + 2.05, ye, C - 0.055, C + 0.055, TRIM);
  box(k, "matte", -C + 0.075, TW.door.x0 - 0.06, y0, ys, C - wallT / 2, C + wallT / 2, SIDING);
  box(k, "satin", -C + 0.075, TW.door.x0 - 0.06, ys - 0.04, ye, C - 0.05, C + 0.05, TRIM);
  // the door, open inward against the left wall: lower panel wood, upper half a 4-light window
  const dx = TW.door.x0 + 0.05, dz0 = C - 0.08, dz1 = C - 0.08 - 0.78;
  box(k, "matte", dx - 0.022, dx + 0.022, y0 + 0.02, FL + 1.0, dz1, dz0, SIDING);
  box(k, "satin", dx - 0.025, dx + 0.025, FL + 1.0, FL + 2.0, dz1, dz1 + 0.06, TRIM); box(k, "satin", dx - 0.025, dx + 0.025, FL + 1.0, FL + 2.0, dz0 - 0.06, dz0, TRIM);
  box(k, "satin", dx - 0.025, dx + 0.025, FL + 1.94, FL + 2.0, dz1, dz0, TRIM); box(k, "satin", dx - 0.025, dx + 0.025, FL + 1.0, FL + 1.06, dz1, dz0, TRIM);
  box(k, "satin", dx - 0.015, dx + 0.015, FL + 1.06, FL + 1.94, (dz0 + dz1) / 2 - 0.015, (dz0 + dz1) / 2 + 0.015, TRIM);
  k.sphere("brass", 0.03, [dx + 0.05, FL + 1.0, dz1 + 0.08], "#c8a050");
  glassQuads.push({ c: [dx, FL + 1.5, (dz0 + dz1) / 2], w: dz0 - dz1 - 0.1, h: 0.88, ry: Math.PI / 2 });
  // ceiling (inside), eave soffit + fascia
  box(k, "matte", -C + 0.07, C - 0.07, ye - 0.04, ye - 0.005, -C + 0.07, C - 0.07, "#b8a78c");
  const E = C + TW.over;
  for (const s of [-1, 1]) {
    box(k, "satin", -E, E, ye - 0.16, ye - 0.01, s * E - 0.03 * s - 0.02, s * E - 0.03 * s + 0.02, TRIM);
    box(k, "satin", s * E - 0.03 * s - 0.02, s * E - 0.03 * s + 0.02, ye - 0.16, ye - 0.01, -E + 0.04, E - 0.04, TRIM);
    box(k, "matte", -E + 0.05, E - 0.05, ye - 0.06, ye - 0.02, s > 0 ? C + 0.06 : -E + 0.05, s > 0 ? E - 0.05 : -C - 0.06, "#c8b898");
    box(k, "matte", s > 0 ? C + 0.06 : -E + 0.05, s > 0 ? E - 0.05 : -C - 0.06, ye - 0.06, ye - 0.02, -C - 0.06, C + 0.06, "#c8b898");
  }
  // roof peak cap (a plain wooden block: no rod, no finial)
  k.box("matte", [0.2, 0.14, 0.2], [ROOF_PEAK[0], ROOF_PEAK[1] - 0.03, ROOF_PEAK[2]], "#5a564c", { r: 0.02 });
  // hip ridge boards along the four hips
  for (const [sx, sz] of corners) beam(k, "matte", [sx * (E + 0.02), ye + 0.03, sz * (E + 0.02)], [sx * 0.08, ROOF_PEAK[1] - 0.06, sz * 0.08], 0.09, 0.06, "#4e5a4e");
  // ---------------- inside: fire finder, cot, stool
  k.box("matte", [0.14, 1.04, 0.14], [0, FL + 0.52, 0], TIMBER_D);
  k.box("matte", [0.5, 0.06, 0.5], [0, FL + 0.03, 0], TIMBER_D);
  k.cyl("matte", 0.44, 0.44, 0.05, [0, FL + 1.065, 0], "#6e5a44", { seg: 40 });
  k.cyl("cloth", 0.385, 0.385, 0.012, [0, FL + 1.095, 0], "#e8e0c8", { seg: 40 });
  k.add("brass", new THREE.TorusGeometry(0.41, 0.014, 8, 48), "#c8a050", new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0, FL + 1.1, 0));
  for (const s of [-1, 1]) k.box("brass", [0.03, 0.12, 0.012], [s * 0.41, FL + 1.16, 0], "#c8a050");
  box(k, "matte", -0.95, 0.95, FL + 0.32, FL + 0.4, -C + 0.1, -C + 0.85, "#6e5a44");
  for (const sx of [-0.9, 0.9]) for (const sz of [-C + 0.14, -C + 0.8]) box(k, "matte", sx - 0.03, sx + 0.03, FL, FL + 0.34, sz - 0.03, sz + 0.03, "#5e4a38");
  k.box("cloth", [1.8, 0.1, 0.72], [0, FL + 0.45, -C + 0.475], "#6e7a8a", { r: 0.04 });
  k.box("cloth", [0.4, 0.09, 0.28], [-0.7, FL + 0.54, -C + 0.475], "#e8e2d4", { r: 0.04 });
  k.cyl("matte", 0.17, 0.17, 0.04, [1.1, FL + 0.5, -0.4], "#7a6248", { seg: 20 });
  for (const a of [0, 2.1, 4.2]) beam(k, "matte", [1.1 + Math.cos(a) * 0.12, FL + 0.48, -0.4 + Math.sin(a) * 0.12], [1.1 + Math.cos(a) * 0.17, FL, -0.4 + Math.sin(a) * 0.17], 0.03, 0.03, "#5e4a38");
  // ---------------- stairs
  stairs(k, r);
  return { k, glassQuads };
});

/** the three flights, landings, posts, handrails */
function stairs(k: Kit, r: () => number) {
  const H = 2.5, n = TW.steps, rise = H / n, run = (2 * TW.flightX) / n, W = 0.74;
  const flight = (y0: number, dir: 1 | -1, z: number) => {
    const xs = -dir * TW.flightX;     // start x (bottom)
    for (let i = 1; i < n; i++) {
      const x = xs + dir * (i - 0.5) * run;
      box(k, "matte", x - run * 0.56, x + run * 0.56, y0 + i * rise - 0.045, y0 + i * rise, z - W / 2 + 0.02, z + W / 2 - 0.02, new THREE.Color(PLANK).multiplyScalar(0.88 + r() * 0.2));
    }
    for (const s of [-1, 1]) {
      const zz = z + s * (W / 2 + 0.03);
      beam(k, "matte", [xs - dir * 0.05, y0 - 0.12, zz], [-xs + dir * 0.05, y0 + H - 0.12, zz], 0.05, 0.24, TIMBER_D);
      // handrail: posts at both ends and in the middle, rail parallel to the pitch
      for (const t of [0.06, 0.5, 0.94]) { const x = xs + dir * t * 2 * TW.flightX, y = y0 + t * H; k.box("matte", [0.06, 0.95, 0.06], [x, y + 0.45, zz], TIMBER_D); }
      beam(k, "matte", [xs + dir * 0.06 * 2 * TW.flightX, y0 + 0.06 * H + 0.93, zz], [xs + dir * 0.94 * 2 * TW.flightX, y0 + 0.94 * H + 0.93, zz], 0.06, 0.06, TIMBER);
    }
  };
  flight(0, -1, TW.laneOut); flight(2.5, 1, TW.laneIn); flight(5.0, -1, TW.laneOut);
  // landings (deck boards across x) at 2.5 (left), 5.0 (right), 7.5 (left, joins the catwalk)
  const landing = (y: number, x0: number, x1: number, z0: number, z1: number) => {
    for (let z = z0 + 0.075; z < z1; z += 0.15) box(k, "matte", x0, x1, y - 0.1, y, z - 0.07, Math.min(z1, z + 0.065), new THREE.Color(PLANK).multiplyScalar(0.88 + r() * 0.2));
    box(k, "matte", x0, x1, y - 0.32, y - 0.1, z0 + 0.05, z0 + 0.15, TIMBER_D); box(k, "matte", x0, x1, y - 0.32, y - 0.1, z1 - 0.15, z1 - 0.05, TIMBER_D);
  };
  const zA = TW.laneIn - 0.42, zB = TW.laneOut + 0.42;
  landing(2.5, -TW.landX, -TW.flightX, zA, zB);
  landing(5.0, TW.flightX, TW.landX, zA, zB);
  landing(FL, -TW.landX, -TW.flightX, TW.walk, zB);
  // posts from the ground under the landings' corners; ties back to the front legs
  const post = (x: number, y1: number, z: number) => box(k, "matte", x - 0.08, x + 0.08, -0.2, y1 - 0.1, z - 0.08, z + 0.08, TIMBER);
  for (const z of [zA + 0.1, zB - 0.1]) { post(-TW.landX + 0.1, FL, z); post(TW.landX - 0.1, 5.0, z); }
  for (const y of [2.5, 5.0]) {
    const sx = y === 2.5 ? -1 : 1, lz = faceZ(y), lx = (TW.legB - ((TW.legB - TW.legT) * y) / FL) * sx;
    beam(k, "matte", [lx, y - 0.2, lz], [sx * (TW.landX - 0.1), y - 0.2, zA + 0.1], 0.1, 0.16, TIMBER_D);
  }
  beam(k, "matte", [-TW.landX + 0.1, 2.5 - 0.22, zB - 0.1], [-TW.landX + 0.1, FL - 0.22, zA + 0.1], 0.06, 0.14, TIMBER_D);   // a brace on the left post pair
  // landing railings (outer sides)
  const railAt = (y: number, a: V3, b: V3) => {
    for (const h of [0.5, 1.0]) beam(k, "matte", [a[0], y + h, a[2]], [b[0], y + h, b[2]], 0.06, 0.07, TIMBER);
    for (const p of [a, b]) k.box("matte", [0.07, 1.04, 0.07], [p[0], y + 0.52, p[2]], TIMBER_D);
  };
  railAt(2.5, [-TW.landX + 0.03, 0, zA + 0.03], [-TW.landX + 0.03, 0, zB - 0.03]);
  railAt(5.0, [TW.landX - 0.03, 0, zA + 0.03], [TW.landX - 0.03, 0, zB - 0.03]);
  railAt(FL, [-TW.landX + 0.03, 0, TW.walk + 0.03], [-TW.landX + 0.03, 0, zB - 0.03]);
  railAt(FL, [-TW.landX + 0.03, 0, zB - 0.03], [-TW.flightX - 0.04, 0, zB - 0.03]);
  railAt(FL, [-TW.flightX + 0.03, 0, TW.walk + 0.45], [-TW.flightX + 0.03, 0, TW.laneOut - 0.42]);
}

// ---------------------------------------------------------------- component
const roofGeo = () => memo("lk-roof", () => {
  const E = TW.cab + TW.over;
  const g = new THREE.ConeGeometry(E * Math.SQRT2, TW.rise, 4, 6, true);
  g.rotateY(Math.PI / 4);
  g.translate(0, FL + TW.eave + TW.rise / 2, 0);
  return g.toNonIndexed();
});
export const LookoutTower: React.FC<{ shadows?: boolean }> = ({ shadows = true }) => {
  const M = towerMats();
  const { k, glassQuads } = towerKit();
  const meshes = useMemo(() => {
    const geos = memo("lk-tower-geos", () => k.build());
    return (Object.entries(geos) as [MatName, THREE.BufferGeometry][]).map(([name, g]) => {
      const mat = name === "matte" ? M.wood : name === "satin" ? M.satin : name === "cloth" ? M.cloth : name === "brass" ? M.brass : M.matte;
      const m = new THREE.Mesh(g, mat);
      m.castShadow = shadows; m.receiveShadow = shadows; m.frustumCulled = false;
      return m;
    });
  }, [k, M, shadows]);
  return (
    <group>
      {meshes.map((m, i) => <primitive key={i} object={m} />)}
      <mesh geometry={roofGeo()} material={M.roof} castShadow={shadows} receiveShadow={shadows} />
      {glassQuads.map((q, i) => (
        <mesh key={`g${i}`} position={q.c} rotation={[0, q.ry, 0]} material={M.glass} renderOrder={2}>
          <planeGeometry args={[q.w, q.h]} />
        </mesh>
      ))}
    </group>
  );
};

/** points on the metal / frame parts of the cab where sparks jump at the strike (world, tower space) */
export const SPARK_PTS: V3[] = [
  [0.41, FL + 1.12, 0], [-0.41, FL + 1.12, 0], [TW.cab, FL + TW.head, TW.cab], [-TW.cab, FL + TW.head, TW.cab],
  [TW.cab, FL + TW.sill, -TW.cab], [-TW.cab, FL + TW.sill, -TW.cab], [TW.door.x0 + 0.1, FL + 1.0, TW.cab - 0.7], [0, FL + TW.eave - 0.05, 0],
];
