// LOUVRE 1911 SALON CARRÉ (and, with era -> 1, the Mona Lisa room of today, "Salle des États" look).
// A skylit square gallery on the first floor (floor y = SALON.y): herringbone parquet, dark-wood dado with lozenges,
// red damask walls hung salon-style with gilded frames, gilded cornice, coved ceiling, a big iron-and-glass skylight
// that is the ONLY light source (directional sun through the opening: the lit pool falls on the Mona Lisa wall, plus
// dust shafts), a round velvet banquette, a low brass rail, the Grande Galerie through the east doorway (queue
// location), a service door in the west wall (to the back staircase, stairs.tsx).
// Mona Lisa: on four iron hooks with label plaque; "gone" leaves the hooks and a paler patch; optional 1911 glass box.
// era 0..1 (1911 -> today): the salon hang pops away, walls go red -> warm grey -> midnight blue, the painting moves
// onto a free-standing partition inside a thick glass case, a curved wooden barrier and belt stanchions rise, the
// skylight becomes a milky velum and the light cools. Crowds come from the cast agent: see queueSlots / crowdSlots.
import React, { useMemo } from "react";
import * as THREE from "three";
import { boxMat, canvasTex, blotches, clamp, glassMat, Kit, kitMeshes, lerp, rng, sstep, V3, xf } from "./kit";
import { Hang, Hung, hooksKit, MonaLisa, Plaque } from "./paintings";
import { LvLights } from "./lights";
import { Shafts, Dust } from "./air";
import { mixHex } from "../util";

// ---------------------------------------------------------------- layout
const Y = 7;
export const SALON = {
  y: Y,                                   // floor height (the street is y = 0)
  x0: 2, x1: 16, z0: -16, z1: -2,         // interior walls
  wallH: 7.5, cove: 2.2, ceil: Y + 9.7,   // cornice height above the floor, cove inset, flat ceiling y
  sky: [5.5, 12.5, -12.5, -5.5] as [number, number, number, number],   // skylight opening x0, x1, z0, z1
  center: [9, Y, -9] as V3,
  /** Mona Lisa panel centre (1911, on the north wall) */
  mona: [9, Y + 1.95, -16] as V3,
  /** where the 1911 painting hangs in front of the wall (panel centre incl. the frame's stand-off) */
  monaFront: [9, Y + 1.95, -15.9] as V3,
  serviceDoor: { z: -7, w: 1.05, h: 2.35 },  // west wall x = 2 -> back staircase (stairs.tsx)
  galleryDoor: { z: -9, w: 4, h: 5.6 },      // east wall x = 16 -> Grande Galerie
  gallery: { x0: 16.4, x1: 66, z0: -12.5, z1: -5.5, h: 8.5 },
  /** sun (skylight) direction toward the light */
  sunDir: [0.16, 0.87, 0.47] as V3,
};
const S = SALON;
const MID_X = (S.x0 + S.x1) / 2;

/** queue path (1911: people lining up to see the empty wall): from deep in the Grande Galerie to the wall */
export const QUEUE_PATH: V3[] = [[9, Y, -14.2], [9.2, Y, -12.6], [10.6, Y, -10.4], [13.2, Y, -9.2], [16.4, Y, -9], [30, Y, -9.1], [46, Y, -8.9], [64, Y, -9]];
/** n queue places from the wall backwards, `spacing` m apart: position + yaw (facing the next person / the wall) */
export function queueSlots(n: number, spacing = 0.72, start = 0, sway = 0.12, seed = 3): { at: V3; yaw: number }[] {
  const segs = QUEUE_PATH.slice(1).map((b, i) => { const a = QUEUE_PATH[i]; return { a, b, L: Math.hypot(b[0] - a[0], b[2] - a[2]) }; });
  const r = rng(seed), out: { at: V3; yaw: number }[] = [];
  for (let k = 0; k < n; k++) {
    let d = start + k * spacing;
    for (const s of segs) {
      if (d > s.L && s !== segs[segs.length - 1]) { d -= s.L; continue; }
      const t = d / s.L, dx = (s.b[0] - s.a[0]) / s.L, dz = (s.b[2] - s.a[2]) / s.L, j = (r() - 0.5) * 2 * sway;
      out.push({ at: [s.a[0] + dx * d - dz * j, Y, s.a[2] + dz * d + dx * j], yaw: Math.atan2(-dx, -dz) + (r() - 0.5) * 0.3 });
      void t; break;
    }
  }
  return out;
}
/** today's crowd in front of the curved barrier: n jittered places facing the painting (rows widen backwards) */
export function crowdSlots(n: number, seed = 5): { at: V3; yaw: number }[] {
  const r = rng(seed), out: { at: V3; yaw: number }[] = [], c: V3 = [9, Y, -15.4];
  for (let i = 0; i < n; i++) {
    const row = Math.floor(Math.sqrt(i * 1.3)), rad = 3.75 + row * 0.62 + r() * 0.2;
    const span = 0.42 + row * 0.06, a = (r() - 0.5) * 2 * span * Math.PI * 0.62;
    const at: V3 = [c[0] + Math.sin(a) * rad, Y, c[2] + Math.cos(a) * rad];
    out.push({ at, yaw: Math.atan2(c[0] - at[0], c[2] - at[2]) + (r() - 0.5) * 0.25 });
  }
  return out;
}
/** era for a year (0 = 1911, 1 = 2025) */
export const eraOfYear = (y: number) => clamp((y - 1911) / (2025 - 1911));

// ---------------------------------------------------------------- textures
const parquetTex = () => canvasTex("parquet-chevron", 1024, 1024, (g, W, H) => {
  // point de Hongrie (chevron), seamless: 8 strips of 128 px, planks at +-45 deg with a 64 px pitch (1024 px = 2.6 m)
  g.fillStyle = "#4a2e18"; g.fillRect(0, 0, W, H);
  const r = rng(7), sw = W / 8, p = 64;
  const tones = ["#a8743e", "#b88248", "#9a6a38", "#c08c52", "#a06c3a", "#8e5e30", "#b07a42"];
  for (let k = 0; k < 8; k++) {
    const x0 = k * sw, s = k % 2 ? 1 : -1;
    for (let j = -2; j < H / p + 2; j++) {
      const c = tones[Math.floor(r() * tones.length)], y0 = j * p + (s > 0 ? 0 : sw);
      for (const dy of [-H, 0, H]) {
        g.fillStyle = c;
        g.beginPath();
        g.moveTo(x0 + 1.5, y0 + dy + 1.5); g.lineTo(x0 + sw - 1.5, y0 + dy + s * sw + 1.5);
        g.lineTo(x0 + sw - 1.5, y0 + dy + s * sw + p - 1.5); g.lineTo(x0 + 1.5, y0 + dy + p - 1.5); g.closePath(); g.fill();
        g.globalAlpha = 0.16; g.strokeStyle = "#3a2410"; g.lineWidth = 1.2;
        for (let q = 0; q < 4; q++) { const o = 8 + q * 13 + r() * 4; g.beginPath(); g.moveTo(x0 + 3, y0 + dy + o); g.lineTo(x0 + sw - 3, y0 + dy + s * sw + o); g.stroke(); }
        g.globalAlpha = 1;
      }
    }
  }
  blotches(g, W, H, 40, 3, ["#3a2410", "#d8a868"], 40, 140, 0.05);
});
const damaskTex = () => canvasTex("damask", 512, 512, (g, W, H) => {
  g.fillStyle = "#d0d0d0"; g.fillRect(0, 0, W, H);
  // lattice of ogee medallions (darker), seamless
  g.fillStyle = "#b4b4b4";
  for (const [cx, cy] of [[0, 0], [W, 0], [0, H], [W, H], [W / 2, H / 2]]) {
    g.save(); g.translate(cx, cy);
    for (let k = 0; k < 8; k++) { g.rotate(Math.PI / 4); g.beginPath(); g.ellipse(0, 70, 22, 60, 0, 0, Math.PI * 2); g.fill(); }
    g.beginPath(); g.arc(0, 0, 40, 0, Math.PI * 2); g.fill();
    g.restore();
  }
  g.strokeStyle = "#bcbcbc"; g.lineWidth = 10;
  g.beginPath(); g.moveTo(0, H / 2); g.quadraticCurveTo(W / 4, H / 4 - 40, W / 2, 0); g.moveTo(W / 2, H); g.quadraticCurveTo(W * 3 / 4, H * 3 / 4 + 40, W, H / 2);
  g.moveTo(0, H / 2); g.quadraticCurveTo(W / 4, H * 3 / 4 + 40, W / 2, H); g.moveTo(W / 2, 0); g.quadraticCurveTo(W * 3 / 4, H / 4 - 40, W, H / 2); g.stroke();
  blotches(g, W, H, 30, 11, ["#a0a0a0", "#e0e0e0"], 30, 120, 0.12);
});
const plasterTex = () => canvasTex("plaster-warm", 512, 512, (g, W, H) => {
  g.fillStyle = "#e6e0d4"; g.fillRect(0, 0, W, H);
  blotches(g, W, H, 80, 21, ["#c8bca8", "#f4eee4"], 20, 110, 0.12);
});

// ---------------------------------------------------------------- the hang
const wallPt = (wall: "N" | "S" | "E" | "W", u: number, v: number): { c: V3; yaw: number } => {
  switch (wall) {
    case "N": return { c: [MID_X + u, Y + v, S.z0], yaw: 0 };
    case "S": return { c: [MID_X - u, Y + v, S.z1], yaw: Math.PI };
    case "W": return { c: [S.x0, Y + v, -9 - u], yaw: Math.PI / 2 };
    default: return { c: [S.x1, Y + v, -9 + u], yaw: -Math.PI / 2 };
  }
};
/** fill a wall span with two rows (eye-level row of small / medium works, a high row of big canvases) */
function fillWall(wall: "N" | "S" | "E" | "W", u0: number, u1: number, skip: [number, number][], seed: number, out: Hung[], life: (r: () => number) => [number, number], rows: { v: [number, number]; h: [number, number]; w: [number, number] }[]) {
  const r = rng(seed);
  for (const row of rows) {
    let u = u0;
    while (u < u1) {
      const w = lerp(row.w[0], row.w[1], r()), h = lerp(row.h[0], row.h[1], r());
      const b = 0.1 + 0.05 * Math.sqrt(w * h);
      const a = u + b, e = a + w;
      if (e + b > u1) break;
      const hit = skip.find(([s0, s1]) => e + b > s0 && a - b < s1);
      if (hit) { u = hit[1] + 0.1; continue; }
      const v = lerp(row.v[0], row.v[1], r());
      const p = wallPt(wall, (a + e) / 2, v);
      out.push({ ...p, w, h, cell: Math.floor(r() * 16), flip: r() < 0.5, frame: r() < 0.82 ? "gold" : "wood", life: life(r) });
      u = e + b + 0.22 + r() * 0.25;
    }
  }
}
const salonHang = () => {
  const out: Hung[] = [];
  const old = (r: () => number): [number, number] => [-1, 0.14 + r() * 0.36];
  // north wall around the Mona Lisa (centre u = 0), as in the 1911 photographs: big frames close on both sides
  const N: [number, number, number, number, number][] = [
    [-1.55, 2.3, 1.4, 1.8, 5], [1.55, 2.3, 1.4, 1.8, 2], [-3.55, 2.05, 1.9, 1.45, 1], [3.55, 2.05, 1.9, 1.45, 6],
    [-5.55, 2.1, 1.15, 1.55, 0], [5.55, 2.1, 1.15, 1.55, 8], [0, 5.35, 5.0, 3.3, 9], [-4.6, 4.75, 2.7, 2.1, 7], [4.6, 4.75, 2.7, 2.1, 4],
    [-4.6, 6.6, 2.1, 1.1, 9], [4.6, 6.6, 2.1, 1.1, 12],
  ];
  const rN = rng(41);
  for (const [u, v, w, h, cell] of N) out.push({ ...wallPt("N", u, v), w, h, cell, flip: rN() < 0.5, frame: "gold", life: old(rN) });
  const rows = [
    { v: [1.95, 2.25] as [number, number], h: [0.9, 1.7] as [number, number], w: [0.8, 1.9] as [number, number] },
    { v: [4.6, 5.0] as [number, number], h: [1.7, 2.6] as [number, number], w: [1.8, 3.4] as [number, number] },
    { v: [6.55, 6.7] as [number, number], h: [0.8, 1.0] as [number, number], w: [1.0, 2.0] as [number, number] },
  ];
  fillWall("S", -6.6, 6.6, [], 5, out, old, rows);
  fillWall("E", -6.6, 6.6, [[-2.6, 2.6]], 6, out, old, rows);               // gallery doorway (u = z + 9)
  fillWall("W", -6.6, 6.6, [[-2.9, -0.6]], 7, out, old, rows);              // service door (u = -(z + 9) => z = -7 -> u = -2)
  return out;
};
const modernHang = (): Hung[] => {
  const r = rng(77), L = (): [number, number] => [0.56 + r() * 0.22, 2];
  return [
    { ...wallPt("S", 0, 3.4), w: 9.2, h: 5.2, cell: 2, frame: "gold", life: [0.52, 2] },    // the huge feast canvas opposite
    { ...wallPt("E", -4.6, 3.0), w: 2.6, h: 3.2, cell: 5, frame: "gold", life: L() },
    { ...wallPt("E", 4.6, 3.0), w: 2.4, h: 3.0, cell: 0, frame: "gold", life: L() },
    { ...wallPt("W", -5.0, 3.0), w: 2.4, h: 3.0, cell: 13, frame: "gold", life: L() },
    { ...wallPt("W", 1.4, 3.1), w: 3.2, h: 2.4, cell: 6, frame: "gold", life: L() },
    { ...wallPt("W", 5.0, 3.0), w: 2.2, h: 2.8, cell: 8, frame: "gold", life: L() },
  ];
};
const galleryHang = () => {
  const out: Hung[] = [], G = S.gallery;
  const rows = [
    { v: [2.0, 2.3] as [number, number], h: [1.0, 1.8] as [number, number], w: [0.9, 2.0] as [number, number] },
    { v: [4.8, 5.2] as [number, number], h: [1.8, 2.8] as [number, number], w: [2.0, 3.6] as [number, number] },
  ];
  const r = rng(91);
  for (const side of [1, -1]) {
    const zW = side > 0 ? G.z0 : G.z1, yaw = side > 0 ? 0 : Math.PI;
    for (const row of rows) {
      let x = G.x0 + 0.6;
      while (x < G.x1 - 2) {
        const w = lerp(row.w[0], row.w[1], r()), h = lerp(row.h[0], row.h[1], r()), b = 0.12;
        out.push({ c: [x + w / 2 + b, Y + lerp(row.v[0], row.v[1], r()), zW], yaw, w, h, cell: Math.floor(r() * 16), flip: r() < 0.5, frame: "gold" });
        x += w + 2 * b + 0.35 + r() * 0.4;
      }
    }
  }
  return out;
};

// ---------------------------------------------------------------- architecture (static kit)
/** a quad (a, b, c, d) whose normal faces the point `toward` */
function quadGeo(a: V3, b: V3, c: V3, d: V3, toward: V3) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3));
  g.computeVertexNormals();
  const nn = new THREE.Vector3().fromBufferAttribute(g.attributes.normal as THREE.BufferAttribute, 0);
  const m = new THREE.Vector3(...a).add(new THREE.Vector3(...c)).multiplyScalar(0.5);
  if (nn.dot(new THREE.Vector3(...toward).sub(m)) < 0) {
    g.setAttribute("position", new THREE.Float32BufferAttribute([...a, ...c, ...b, ...a, ...d, ...c], 3));
    g.computeVertexNormals();
  }
  return g;
}
const COL = { dado: "#3e2618", dadoLt: "#5a3a24", gold: "#c9a14e", cream: "#e4d4b0", cove: "#dcc8a0", iron: "#2a2826" };
function coveStrip(k: Kit, a: V3, b: V3, inward: V3, R: number, y0: number, c: string) {
  // quarter-round cove from the cornice (wall line a->b at y0) curving inward R, mitred at both ends
  const n = 10, pos: number[] = [], idx: number[] = [];
  const L = Math.hypot(b[0] - a[0], b[2] - a[2]), ux = (b[0] - a[0]) / L, uz = (b[2] - a[2]) / L;
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * Math.PI / 2, d = R * (1 - Math.cos(t)), y = y0 + R * Math.sin(t);
    for (const e of [0, 1]) {
      const along = e ? L - d : d;
      pos.push(a[0] + ux * along + inward[0] * d, y, a[2] + uz * along + inward[2] * d);
    }
  }
  for (let i = 0; i < n; i++) { const p = i * 2; idx.push(p, p + 1, p + 2, p + 1, p + 3, p + 2); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  // make sure normals face the room (down / inward)
  const nn = g.attributes.normal;
  if (nn.getY(Math.floor(nn.count / 2)) > 0) { g.index!.array.reverse(); g.computeVertexNormals(); }
  k.add("matte", g, c);
  // gilded ribs across the cove
  const ribs = Math.floor(L / 1.6);
  for (let j = 1; j < ribs; j++) {
    const along = (j / ribs) * L, pts: V3[] = [];
    for (let i = 0; i <= 6; i++) { const t = (i / 6) * Math.PI / 2, d = R * (1 - Math.cos(t)) - 0.04, y = y0 + R * Math.sin(t) - 0.04 * Math.cos(t); pts.push([a[0] + ux * along + inward[0] * d, y, a[2] + uz * along + inward[2] * d]); }
    for (let i = 0; i < 6; i++) k.rod("gold", pts[i], pts[i + 1], 0.035, COL.gold, 6);
  }
}
const salonKit = () => {
  const k = new Kit(), H = S.wallH;
  const walls: { a: V3; b: V3; inward: V3; doors: [number, number, number][] }[] = [
    { a: [S.x0, Y, S.z0], b: [S.x1, Y, S.z0], inward: [0, 0, 1], doors: [] },
    { a: [S.x1, Y, S.z0], b: [S.x1, Y, S.z1], inward: [-1, 0, 0], doors: [[S.galleryDoor.z - S.z0 - S.galleryDoor.w / 2, S.galleryDoor.z - S.z0 + S.galleryDoor.w / 2, S.galleryDoor.h]] },
    { a: [S.x1, Y, S.z1], b: [S.x0, Y, S.z1], inward: [0, 0, -1], doors: [] },
    { a: [S.x0, Y, S.z1], b: [S.x0, Y, S.z0], inward: [1, 0, 0], doors: [[S.z1 - S.serviceDoor.z - S.serviceDoor.w / 2, S.z1 - S.serviceDoor.z + S.serviceDoor.w / 2, S.serviceDoor.h]] },
  ];
  for (const w of walls) {
    const L = Math.hypot(w.b[0] - w.a[0], w.b[2] - w.a[2]), ux = (w.b[0] - w.a[0]) / L, uz = (w.b[2] - w.a[2]) / L;
    const P = (along: number, y: number, out: number): V3 => [w.a[0] + ux * along + w.inward[0] * out, y, w.a[2] + uz * along + w.inward[2] * out];
    const yaw = Math.atan2(w.inward[0], w.inward[2]);
    const free = (s: number, e: number) => w.doors.every(([d0, d1]) => e < d0 - 0.15 || s > d1 + 0.15);
    // dado: plinth, panels with lozenges, capping rail
    const seg = (s: number, e: number, fn: (s: number, e: number) => void) => {
      let c = s;
      for (const [d0, d1] of [...w.doors].sort((p, q) => p[0] - q[0])) { if (d0 - 0.2 > c) fn(c, d0 - 0.2); c = d1 + 0.2; }
      if (e > c) fn(c, e);
    };
    seg(0, L, (s, e) => {
      const m = (s + e) / 2, len = e - s;
      k.box("satin", [len, 1.12, 0.06], P(m, Y + 0.56, 0.03), COL.dado, { rot: [0, yaw, 0] });
      k.box("satin", [len, 0.18, 0.1], P(m, Y + 0.09, 0.05), "#2a1a10", { rot: [0, yaw, 0] });
      k.box("satin", [len, 0.08, 0.14], P(m, Y + 1.14, 0.07), COL.dadoLt, { rot: [0, yaw, 0], r: 0.02 });
      const n = Math.max(1, Math.round(len / 1.7));
      for (let i = 0; i < n; i++) {
        const c = s + (i + 0.5) * (len / n);
        k.box("satin", [len / n - 0.14, 0.74, 0.03], P(c, Y + 0.62, 0.065), COL.dadoLt, { rot: [0, yaw, 0], r: 0.012 });
        k.box("satin", [0.34, 0.34, 0.04], P(c, Y + 0.62, 0.085), "#6a4a2e", { rot: [0, yaw, Math.PI / 4], r: 0.01 });
        k.sphere("gold", 0.045, P(c, Y + 0.62, 0.11), COL.gold, [1, 1, 0.5], 10);
      }
      // cornice (gilded) under the cove
      k.box("gold", [len, 0.32, 0.3], P(m, Y + H - 0.16, 0.15), COL.gold, { rot: [0, yaw, 0], r: 0.05 });
      k.box("matte", [len, 0.16, 0.42], P(m, Y + H + 0.08, 0.21), COL.cream, { rot: [0, yaw, 0], r: 0.04 });
      k.box("gold", [len, 0.08, 0.36], P(m, Y + H - 0.4, 0.18), "#b8903e", { rot: [0, yaw, 0], r: 0.03 });
    });
    // cornice over the doors (continuous)
    for (const [d0, d1, dh] of w.doors) {
      const m = (d0 + d1) / 2, wd = d1 - d0;
      k.box("gold", [wd + 0.8, 0.32, 0.3], P(m, Y + H - 0.16, 0.15), COL.gold, { rot: [0, yaw, 0], r: 0.05 });
      k.box("matte", [wd + 0.8, 0.16, 0.42], P(m, Y + H + 0.08, 0.21), COL.cream, { rot: [0, yaw, 0], r: 0.04 });
      // door surround: gilded architrave; the big doorway gets an entablature and pilasters
      const big = wd > 2;
      const t = big ? 0.32 : 0.14;
      k.box(big ? "gold" : "satin", [t, dh + t, 0.12], P(d0 - t / 2, Y + (dh + t) / 2, 0.06), big ? COL.gold : COL.dadoLt, { rot: [0, yaw, 0], r: 0.03 });
      k.box(big ? "gold" : "satin", [t, dh + t, 0.12], P(d1 + t / 2, Y + (dh + t) / 2, 0.06), big ? COL.gold : COL.dadoLt, { rot: [0, yaw, 0], r: 0.03 });
      k.box(big ? "gold" : "satin", [wd + 2 * t, t, 0.14], P(m, Y + dh + t / 2, 0.07), big ? COL.gold : COL.dadoLt, { rot: [0, yaw, 0], r: 0.03 });
      if (big) {
        k.box("matte", [wd + 1.2, 0.5, 0.3], P(m, Y + dh + 0.6, 0.15), COL.cream, { rot: [0, yaw, 0], r: 0.06 });
        k.box("gold", [wd + 1.4, 0.12, 0.38], P(m, Y + dh + 0.9, 0.19), COL.gold, { rot: [0, yaw, 0], r: 0.04 });
        k.sphere("gold", 0.35, P(m, Y + dh + 0.6, 0.32), COL.gold, [2.2, 0.9, 0.4], 14);
        // jambs: the wall thickness inside the doorway (dark wood reveal)
        for (const e of [d0, d1]) k.box("satin", [0.03, dh, 0.6], P(e, Y + dh / 2, -0.3), COL.dado, { rot: [0, yaw, 0] });
        k.box("satin", [wd, 0.03, 0.6], P(m, Y + dh, -0.3), COL.dado, { rot: [0, yaw, 0] });
      }
    }
    coveStrip(k, [w.a[0], Y + H + 0.16, w.a[2]], [w.b[0], Y + H + 0.16, w.b[2]], w.inward, S.cove, Y + H + 0.16, COL.cove);
  }
  // flat ceiling ring around the skylight
  const [sx0, sx1, sz0, sz1] = S.sky, ci = S.cove, cy = Y + H + 0.16 + ci;
  const ring: [number, number, number, number][] = [
    [S.x0 + ci, S.x1 - ci, S.z0 + ci, sz0], [S.x0 + ci, S.x1 - ci, sz1, S.z1 - ci], [S.x0 + ci, sx0, sz0, sz1], [sx1, S.x1 - ci, sz0, sz1],
  ];
  for (const [x0, x1, z0, z1] of ring) k.box("matte", [x1 - x0, 0.3, z1 - z0], [(x0 + x1) / 2, cy + 0.15, (z0 + z1) / 2], "#e8dcc0");
  // skylight well and iron grid
  const wellH = 1.1;
  for (const [a, b, c2, d] of [[sx0, sx1, sz0, sz0], [sx0, sx1, sz1, sz1], [sx0, sx0, sz0, sz1], [sx1, sx1, sz0, sz1]] as [number, number, number, number][]) {
    const lx = Math.max(0.2, b - a), lz = Math.max(0.2, d - c2);
    k.box("matte", [lx, wellH, lz], [(a + b) / 2, cy + wellH / 2, (c2 + d) / 2], "#e0d2b4");
  }
  k.box("gold", [sx1 - sx0 + 0.3, 0.16, 0.16], [(sx0 + sx1) / 2, cy - 0.02, sz0], COL.gold);
  k.box("gold", [sx1 - sx0 + 0.3, 0.16, 0.16], [(sx0 + sx1) / 2, cy - 0.02, sz1], COL.gold);
  k.box("gold", [0.16, 0.16, sz1 - sz0 + 0.3], [sx0, cy - 0.02, (sz0 + sz1) / 2], COL.gold);
  k.box("gold", [0.16, 0.16, sz1 - sz0 + 0.3], [sx1, cy - 0.02, (sz0 + sz1) / 2], COL.gold);
  const gy = cy + wellH;
  for (let i = 0; i <= 10; i++) k.box("iron", [0.035, 0.08, sz1 - sz0], [sx0 + (i / 10) * (sx1 - sx0), gy, (sz0 + sz1) / 2], COL.iron);
  for (let i = 0; i <= 6; i++) k.box("iron", [sx1 - sx0, 0.08, 0.035], [(sx0 + sx1) / 2, gy, sz0 + (i / 6) * (sz1 - sz0)], COL.iron);
  return k.build();
};
const railKit = () => {
  const k = new Kit(), off = 0.85, h = 0.72;
  const runs: [V3, V3][] = [
    [[S.x0 + off, Y, S.z0 + off], [S.x1 - off, Y, S.z0 + off]],
    [[S.x1 - off, Y, S.z0 + off], [S.x1 - off, Y, -11.4]], [[S.x1 - off, Y, -6.6], [S.x1 - off, Y, S.z1 - off]],
    [[S.x0 + off, Y, S.z1 - off], [S.x0 + off, Y, -6.0]], [[S.x0 + off, Y, -8.0], [S.x0 + off, Y, S.z0 + off]],
  ];
  for (const [a, b] of runs) {
    const L = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(1, Math.round(L / 2.2));
    for (let i = 0; i <= n; i++) {
      const t = i / n, p: V3 = [lerp(a[0], b[0], t), Y, lerp(a[2], b[2], t)];
      k.cyl("brass", 0.03, 0.022, h, [p[0], Y + h / 2, p[2]], "#c8a050", { seg: 10 });
      k.cyl("iron", 0.09, 0.07, 0.05, [p[0], Y + 0.025, p[2]], "#2a2420", { seg: 12 });
      k.sphere("brass", 0.035, [p[0], Y + h + 0.01, p[2]], "#d8b060", 1, 10);
    }
    k.rod("brass", [a[0], Y + h - 0.03, a[2]], [b[0], Y + h - 0.03, b[2]], 0.018, "#c8a050", 8);
  }
  return k.build();
};
const banquetteKit = () => {
  const k = new Kit(), c = S.center, R = 1.35;
  k.cyl("cloth", R, R - 0.02, 0.42, [c[0], Y + 0.21, c[2]], "#2e4a36", { seg: 40 });
  k.add("cloth", new THREE.TorusGeometry(R - 0.05, 0.07, 10, 40), "#38583f", xf([c[0], Y + 0.42, c[2]], [Math.PI / 2, 0, 0]));
  k.cyl("cloth", R - 0.06, R - 0.06, 0.08, [c[0], Y + 0.44, c[2]], "#34523c", { seg: 40 });
  for (let i = 0; i < 28; i++) { const a = (i / 28) * Math.PI * 2, rr = R - 0.45 - (i % 2) * 0.35; k.sphere("cloth", 0.025, [c[0] + Math.cos(a) * rr, Y + 0.485, c[2] + Math.sin(a) * rr], "#1e3426", [1, 0.5, 1], 6); }
  k.cyl("cloth", 0.42, 0.5, 0.95, [c[0], Y + 0.95, c[2]], "#2e4a36", { seg: 28 });
  k.sphere("cloth", 0.42, [c[0], Y + 1.42, c[2]], "#34523c", [1, 0.45, 1], 20);
  k.cyl("gold", 0.08, 0.05, 0.35, [c[0], Y + 1.75, c[2]], COL.gold, { seg: 12 });
  k.sphere("gold", 0.11, [c[0], Y + 1.98, c[2]], COL.gold, 1, 14);
  k.cyl("satin", R + 0.03, R + 0.03, 0.08, [c[0], Y + 0.04, c[2]], "#3a2416", { seg: 40 });
  return k.build();
};
const galleryKit = () => {
  const k = new Kit(), G = S.gallery, L = G.x1 - G.x0, mx = (G.x0 + G.x1) / 2, w = G.z1 - G.z0, mz = (G.z0 + G.z1) / 2;
  for (const z of [G.z0, G.z1]) {
    const inw = z === G.z0 ? 1 : -1;
    k.box("satin", [L, 1.12, 0.06], [mx, Y + 0.56, z + inw * 0.03], COL.dado);
    k.box("satin", [L, 0.08, 0.14], [mx, Y + 1.14, z + inw * 0.07], COL.dadoLt, { r: 0.02 });
    k.box("gold", [L, 0.3, 0.28], [mx, Y + G.h - 0.15, z + inw * 0.14], COL.gold, { r: 0.04 });
    // pilasters
    for (let x = G.x0 + 6; x < G.x1; x += 9) k.box("matte", [0.6, G.h - 1.2, 0.16], [x, Y + 1.1 + (G.h - 1.2) / 2, z + inw * 0.08], "#d8c8a4", { r: 0.03 });
  }
  // barrel vault (flattened) with a skylight strip at the crown
  const n = 14, R = w / 2;
  for (let i = 0; i < n; i++) {
    if (i >= 5 && i < 9) continue;
    const a0 = (i / n) * Math.PI, a1 = ((i + 1) / n) * Math.PI;
    const y0 = Y + G.h + Math.sin(a0) * R * 0.55, y1 = Y + G.h + Math.sin(a1) * R * 0.55;
    const z0 = mz - Math.cos(a0) * R, z1 = mz - Math.cos(a1) * R;
    k.add("matte", quadGeo([G.x0, y0, z0], [G.x1, y0, z0], [G.x1, y1, z1], [G.x0, y1, z1], [mx, Y, mz]), "#e2d2b0");
  }
  for (let x = G.x0 + 1.5; x < G.x1; x += 3) k.box("iron", [0.08, 0.1, w * 0.4], [x, Y + G.h + R * 0.52, mz], COL.iron);
  return k.build();
};

// ---------------------------------------------------------------- modern parts (era pop-ins)
const partitionKit = () => {
  const k = new Kit(), c = S.mona;
  k.box("matte", [3.6, 4.7, 0.55], [c[0], Y + 2.35, S.z0 + 0.275], "#232f40", { r: 0.02 });
  return k.build();
};
const caseKit = () => {
  // today's case: deep bronze-grey frame around thick laminated glass, a beige-grey backing panel
  const k = new Kit(), c = S.mona, W = 1.25, H = 1.45, D = 0.42, t = 0.05, zf = S.z0 + 0.55;
  k.box("matte", [W - 0.1, H - 0.1, 0.03], [c[0], c[1], zf + 0.02], "#9a9284");
  for (const [sx, sy, w2, h2] of [[0, H / 2, W, t], [0, -H / 2, W, t], [W / 2, 0, t, H], [-W / 2, 0, t, H]] as [number, number, number, number][])
    k.box("iron", [w2 + 0.001, h2 + 0.001, D], [c[0] + sx, c[1] + sy, zf + D / 2], "#4a4640", { r: 0.01 });
  return k.build();
};
const barrierKit = () => {
  // curved wooden barrier: an arc wall (oak top, dark front), radius ~3.2 m around the painting
  const k = new Kit(), c: V3 = [S.mona[0], Y, S.z0 + 0.55], R = 3.2, h = 1.02, n = 28, span = 1.25;
  for (let i = 0; i < n; i++) {
    const a0 = -span + (i / n) * 2 * span, a1 = -span + ((i + 1) / n) * 2 * span, am = (a0 + a1) / 2;
    const L = 2 * R * Math.sin((a1 - a0) / 2) + 0.01;
    const p: V3 = [c[0] + Math.sin(am) * R, Y + h / 2, c[2] + Math.cos(am) * R];
    k.box("satin", [L, h, 0.16], p, "#5a3a22", { rot: [0, am, 0] });
    k.box("satin", [L + 0.01, 0.06, 0.3], [p[0], Y + h + 0.03, p[2]], "#b88a52", { rot: [0, am, 0], r: 0.02 });
  }
  return k.build();
};
const stanchionKit = () => {
  const k = new Kit();
  const lanes: V3[][] = [];
  for (const x of [5.2, 7.6, 10.4, 12.8]) lanes.push([[x, Y, -11.4], [x, Y, -5.2]]);
  for (const ln of lanes) {
    const [a, b] = ln, n = 4;
    for (let i = 0; i <= n; i++) {
      const p: V3 = [lerp(a[0], b[0], i / n), Y, lerp(a[2], b[2], i / n)];
      k.cyl("iron", 0.17, 0.17, 0.04, [p[0], Y + 0.02, p[2]], "#1c1c1e", { seg: 16 });
      k.cyl("brass", 0.03, 0.03, 0.95, [p[0], Y + 0.5, p[2]], "#b8b4ac", { seg: 10 });
      k.cyl("iron", 0.045, 0.045, 0.06, [p[0], Y + 0.98, p[2]], "#1c1c1e", { seg: 10 });
      if (i < n) { const q: V3 = [lerp(a[0], b[0], (i + 1) / n), Y, lerp(a[2], b[2], (i + 1) / n)]; k.box("matte", [0.012, 0.05, Math.hypot(q[0] - p[0], q[2] - p[2])], [(p[0] + q[0]) / 2, Y + 0.93, (p[2] + q[2]) / 2], "#2a2c3e"); }
    }
  }
  return k.build();
};

// ---------------------------------------------------------------- the component
/** grow children up from the salon floor (k 0..1); nothing is drawn at 0 */
const Rise: React.FC<{ k: number; children: React.ReactNode }> = ({ k, children }) =>
  k < 0.002 ? null : <group scale={[1, k, 1]} position={[0, Y * (1 - k), 0]}>{children}</group>;
export type SalonProps = {
  era?: number;               // 0 = 1911 .. 1 = today
  mona?: "wall" | "gone" | "none";   // the painting on its hooks / taken (hooks + paler patch) / not drawn here
  glassBox?: number;          // 0..1 the 1911 protective glass box around the painting
  monaOffset?: V3;            // move the painting off the hooks (lifting it down), metres
  serviceDoor?: number;       // 0..1 the service door to the back stairs, swinging into the stairwell
  shafts?: number;            // dust light shafts from the skylight (default 1)
  gallery?: boolean;          // draw the Grande Galerie beyond the east doorway (default true)
  lights?: boolean;           // add the salon's lights (default true; off when another location lights the shot)
  lightScale?: number;        // multiplies the salon lights (cross-blend with the stairs during a continuous move)
  sceneFx?: boolean;          // the salon writes background + fog (default true)
  plaque?: boolean;           // the 1911 label plaque under the painting (default true)
  frame?: number;             // frame number for dust motion (default: the Stage frame through <Dust>)
};
export const SalonCarre: React.FC<SalonProps> = ({ era = 0, mona = "wall", glassBox = 0, monaOffset = [0, 0, 0], serviceDoor = 0, shafts = 1, gallery = true, lights = true, plaque = true, lightScale = 1, sceneFx = true }) => {
  const e = clamp(era);
  const statics = useMemo(() => kitMeshes(salonKit(), "warm"), []);
  const rail = useMemo(() => kitMeshes(railKit(), "warm"), []);
  const bench = useMemo(() => kitMeshes(banquetteKit(), "warm"), []);
  const gal = useMemo(() => kitMeshes(galleryKit(), "warm"), []);
  const modern = useMemo(() => ({ part: kitMeshes(partitionKit(), "cool"), cs: kitMeshes(caseKit(), "cool"), bar: kitMeshes(barrierKit(), "warm"), st: kitMeshes(stanchionKit(), "cool") }), []);
  const hooks = useMemo(() => kitMeshes(hooksKit(new Kit(), new THREE.Matrix4().makeTranslation(S.mona[0], S.mona[1], S.z0)).build(), "warm"), []);
  const hangOld = useMemo(salonHang, []), hangNew = useMemo(modernHang, []), hangGal = useMemo(galleryHang, []);
  const mats = useMemo(() => ({
    floor: boxMat(parquetTex(), { scale: 1 / 2.6, rough: 0.55, env: "warm", envI: 0.25, bump: 0.6 }),
    wall: boxMat(damaskTex(), { scale: 1 / 0.9, rough: 0.9, color: "#8a2e26", bump: 0.4 }),
    ghost: boxMat(damaskTex(), { scale: 1 / 0.9, rough: 0.9, color: "#c06048", bump: 0.4 }),
    galWall: boxMat(damaskTex(), { scale: 1 / 0.9, rough: 0.9, color: "#8a2e26", bump: 0.4 }),
    plaster: boxMat(plasterTex(), { scale: 1 / 3, rough: 0.95 }),
    sky: new THREE.MeshBasicMaterial({ color: "#ffffff" }),
    door: new THREE.MeshStandardMaterial({ color: "#4a2e1c", roughness: 0.6 }),
  }), []);
  // era colours: damask red -> warm grey -> midnight blue; pattern fades to flat paint
  const wallHex = e < 0.5 ? mixHex("#9a3428", "#b0a088", sstep(0.15, 0.5, e)) : mixHex("#a89880", "#26344a", sstep(0.55, 0.85, e));
  for (const m of [mats.wall, mats.galWall]) { m.color.set(wallHex); m.userData.u.uTexMix.value = lerp(1, 0.08, sstep(0.2, 0.6, e)); }
  mats.ghost.color.set(mixHex("#c46650", wallHex, sstep(0.0, 0.2, e)));
  const skyGlow = lerp(2.3, 1.7, sstep(0.5, 0.9, e));
  mats.sky.color.set(mixHex("#fff4dc", "#f2f4f8", sstep(0.5, 0.9, e))).multiplyScalar(skyGlow);
  const pop = (a: number, b: number) => sstep(a, b, e);
  const monaZ = lerp(0, 0.55, pop(0.6, 0.68));
  const doorA = -serviceDoor * 1.7;
  const G = S.gallery;
  const wallBoxes: [V3, V3][] = useMemo(() => {
    // [size, centre] of plain wall slabs (damask material) — the four walls with door holes
    const t = 0.4, Wt = S.wallH + 0.2, out: [V3, V3][] = [];
    const yc = Y + Wt / 2;
    out.push([[S.x1 - S.x0 + 2 * t, Wt, t], [MID_X, yc, S.z0 - t / 2]]);
    out.push([[S.x1 - S.x0 + 2 * t, Wt, t], [MID_X, yc, S.z1 + t / 2]]);
    const gd = S.galleryDoor, sd = S.serviceDoor;
    // east wall x1: split around the gallery doorway
    out.push([[t, Wt, (gd.z - gd.w / 2) - S.z0], [S.x1 + t / 2, yc, (S.z0 + gd.z - gd.w / 2) / 2]]);
    out.push([[t, Wt, S.z1 - (gd.z + gd.w / 2)], [S.x1 + t / 2, yc, (S.z1 + gd.z + gd.w / 2) / 2]]);
    out.push([[t, Wt - gd.h, gd.w], [S.x1 + t / 2, Y + gd.h + (Wt - gd.h) / 2, gd.z]]);
    // west wall x0: split around the service door
    out.push([[t, Wt, (sd.z - sd.w / 2) - S.z0], [S.x0 - t / 2, yc, (S.z0 + sd.z - sd.w / 2) / 2]]);
    out.push([[t, Wt, S.z1 - (sd.z + sd.w / 2)], [S.x0 - t / 2, yc, (S.z1 + sd.z + sd.w / 2) / 2]]);
    out.push([[t, Wt - sd.h, sd.w], [S.x0 - t / 2, Y + sd.h + (Wt - sd.h) / 2, sd.z]]);
    return out;
  }, []);
  // today the skylight is a milky velum: soft light (weak key, strong fill)
  const keyI = lerp(4.2, 1.1, pop(0.5, 0.9)), hemiI = lerp(1.5, 2.5, pop(0.5, 0.9));
  return (
    <group>
      {lights ? (
        <LvLights
          sun={{ dir: S.sunDir, col: mixHex("#ffe9c8", "#f4f2ec", pop(0.5, 0.9)), I: keyI, target: [9, Y + 3, -10], size: 11, map: 4096 }}
          hemi={{ sky: mixHex("#f4e2c4", "#e6ecf2", pop(0.5, 0.9)), ground: mixHex("#7a4a30", "#4a4a52", pop(0.5, 0.9)), I: hemiI }}
          bg="#2a1e16" fog={[mixHex("#c8a682", "#a8aab0", pop(0.5, 0.9)), 14, 95]} scale={lightScale} sceneFx={sceneFx}
        />
      ) : null}
      {/* floor (salon + gallery) */}
      <mesh material={mats.floor} position={[34.3, Y - 0.05, -9]} receiveShadow><boxGeometry args={[65.4, 0.1, 15]} /></mesh>
      {wallBoxes.map(([s, c], i) => <mesh key={i} material={mats.wall} position={c} castShadow receiveShadow><boxGeometry args={s} /></mesh>)}
      {statics.map((m, i) => <primitive key={i} object={m} />)}
      {/* skylight glass (the light source) — does not cast shadows, the iron grid does */}
      <mesh material={mats.sky} position={[(S.sky[0] + S.sky[1]) / 2, S.ceil + 1.2, (S.sky[2] + S.sky[3]) / 2]} rotation={[Math.PI / 2, 0, 0]}><planeGeometry args={[S.sky[1] - S.sky[0], S.sky[3] - S.sky[2]]} /></mesh>
      <Hang list={hangOld} era={e} seed={1} />
      <Hang list={hangNew} era={e} seed={2} />
      {/* the Mona Lisa: hooks always (hidden behind it), paler patch when gone */}
      {e < 0.62 ? hooks.map((m, i) => <primitive key={`h${i}`} object={m} />) : null}
      {mona === "gone" && e < 0.62 ? <mesh material={mats.ghost} position={[S.mona[0], S.mona[1] + 0.02, S.z0 + 0.004]} receiveShadow><boxGeometry args={[0.98, 1.24, 0.004]} /></mesh> : null}
      {mona === "wall" ? <MonaLisa at={[S.mona[0] + monaOffset[0], S.mona[1] + monaOffset[1], S.z0 + 0.1 + monaZ + monaOffset[2]]} glassBox={e < 0.6 ? glassBox : 0} /> : null}
      {plaque && e < 0.5 ? <Plaque at={[S.mona[0], Y + 1.3, S.z0 + 0.04]} text="LÉONARD DE VINCI" w={0.42} h={0.07} /> : null}
      {/* modern: partition, case with thick glass, curved barrier, belt stanchions */}
      <Rise k={pop(0.6, 0.66)}>{modern.part.map((m, i) => <primitive key={i} object={m} />)}</Rise>
      {pop(0.64, 0.7) > 0.001 ? (
        <group position={[S.mona[0], S.mona[1], S.z0 + 0.55]} scale={pop(0.64, 0.7)}>
          <group position={[-S.mona[0], -S.mona[1], -(S.z0 + 0.55)]}>
            {modern.cs.map((m, i) => <primitive key={i} object={m} />)}
            <mesh position={[S.mona[0], S.mona[1], S.z0 + 0.55 + 0.4]} material={glassMat("cool", 0.18, "#dfeee8")} renderOrder={5}><boxGeometry args={[1.2, 1.4, 0.05]} /></mesh>
          </group>
        </group>
      ) : null}
      <Rise k={pop(0.72, 0.8)}>{modern.bar.map((m, i) => <primitive key={i} object={m} />)}</Rise>
      <Rise k={pop(0.8, 0.88)}>{modern.st.map((m, i) => <primitive key={i} object={m} />)}</Rise>
      {/* 1911 furniture pops out */}
      {pop(0.36, 0.42) < 0.999 ? <group scale={1 - pop(0.36, 0.42)} position={[S.center[0] * pop(0.36, 0.42), Y * pop(0.36, 0.42), S.center[2] * pop(0.36, 0.42)]}>{bench.map((m, i) => <primitive key={i} object={m} />)}</group> : null}
      <Rise k={1 - pop(0.4, 0.46)}>{rail.map((m, i) => <primitive key={i} object={m} />)}</Rise>
      {/* service door (west wall), hinged at its -z edge, swinging out into the stair landing */}
      <group position={[S.x0 - 0.2, Y, S.serviceDoor.z - S.serviceDoor.w / 2]} rotation={[0, doorA, 0]}>
        <mesh material={mats.door} position={[0, S.serviceDoor.h / 2, S.serviceDoor.w / 2]} castShadow receiveShadow><boxGeometry args={[0.05, S.serviceDoor.h, S.serviceDoor.w]} /></mesh>
        <mesh position={[0.04, 1.0, S.serviceDoor.w - 0.12]}><sphereGeometry args={[0.035, 12, 8]} /><meshStandardMaterial color="#c8a050" metalness={0.8} roughness={0.3} /></mesh>
      </group>
      {gallery ? (
        <group>
          <mesh material={mats.galWall} position={[(G.x0 + G.x1) / 2, Y + G.h / 2, G.z0 - 0.2]} receiveShadow><boxGeometry args={[G.x1 - G.x0, G.h, 0.4]} /></mesh>
          <mesh material={mats.galWall} position={[(G.x0 + G.x1) / 2, Y + G.h / 2, G.z1 + 0.2]} receiveShadow><boxGeometry args={[G.x1 - G.x0, G.h, 0.4]} /></mesh>
          <mesh material={mats.galWall} position={[G.x1 + 0.2, Y + G.h / 2, (G.z0 + G.z1) / 2]} receiveShadow><boxGeometry args={[0.4, G.h, G.z1 - G.z0]} /></mesh>
          {gal.map((m, i) => <primitive key={i} object={m} />)}
          <mesh material={mats.sky} position={[(G.x0 + G.x1) / 2, Y + G.h + 1.6, (G.z0 + G.z1) / 2]} rotation={[Math.PI / 2, 0, 0]}><planeGeometry args={[G.x1 - G.x0, 2.4]} /></mesh>
          <Hang list={hangGal} era={0} seed={3} />
        </group>
      ) : null}
      {shafts > 0.01 ? <Shafts rect={S.sky} y={S.ceil + 1.1} dir={S.sunDir} floorY={Y} I={shafts * lerp(1, 0, pop(0.5, 0.85))} /> : null}
      {shafts > 0.01 ? <Dust center={[9, Y + 3.5, -11.5]} size={[8, 7, 8]} I={shafts * lerp(1, 0.15, pop(0.5, 0.85))} beam={{ rect: S.sky, y: S.ceil + 1.1, dir: S.sunDir }} /> : null}
    </group>
  );
};
