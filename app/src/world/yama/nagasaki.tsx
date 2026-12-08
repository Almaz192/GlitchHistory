// Video 03 "Yamaguchi" (owner: agent C) — Nagasaki, 9 August 1945: the shipyard design office (shots 8-11).
//   <NagaBureau f />   the design section, ~10:50: a long room, pale sage plaster over dark wainscot, rows of flat desks
//                      facing the front (papers, ledgers, an abacus, rolled drawings), shelves and a hull-lines drawing on
//                      the back wall, the morning sun through tall windows on the LEFT wall (real shadows + soft shafts).
//                      Floor y = 0, the clerks face +z (the camera side), the front aisle runs along x at NB.aisleZ.
//   <NagaOffice f flash damage />  the section chief's office: his desk in front of a big window that looks over the
//                      harbour and the hills, a side window on the left wall with the sun coming in, a bookcase, a clock
//                      at 11:01. `flash` 0..1: the window floods with a warm white light from beyond the hills (a strong
//                      light through the window + shafts; never pure white, the hills stay readable). `damage` 1: after
//                      the blast — no glass, a broken bar, the chair over, papers on the floor, dust in the light.
// Toy scale for the cast (agent A's people): seats 0.22 m, desk tops 0.5 m. Everything static is merged once per page.
import React, { useMemo } from "react";
import * as THREE from "three";
import { Dust, Shafts } from "../louvre/air";
import { LvLights } from "../louvre/lights";
import { Kit, blotches, boxMat, canvasTex, clamp, glassMat, kitMeshes, lerp, memo, nrm, rng, V3 } from "../louvre/kit";
import { useCamRange } from "../util";

const WAIN = 0.85;   // wainscot height = window sills

// ================================================================ textures
const floorTex = () => canvasTex("naga-floor", 512, 512, (g, W, H) => {
  const r = rng(11), n = 8, pw = W / n;
  for (let i = 0; i < n; i++) {
    let y = -r() * H * 0.6;
    while (y < H) {
      const len = H * (0.42 + r() * 0.5);
      g.fillStyle = `hsl(${26 + r() * 6}, ${34 + r() * 10}%, ${28 + r() * 9}%)`; g.fillRect(i * pw, y, pw, len);
      for (let k = 0; k < 7; k++) { g.fillStyle = `rgba(38,22,10,${0.05 + r() * 0.07})`; g.fillRect(i * pw + r() * pw, y, 1 + r() * 2, len); }
      g.fillStyle = "rgba(22,13,6,0.6)"; g.fillRect(i * pw, y, pw, 2);
      y += len;
    }
    g.fillStyle = "rgba(22,13,6,0.55)"; g.fillRect(i * pw, 0, 2, H);
  }
}, { wrap: true });
const plasterTex = () => canvasTex("naga-plaster", 256, 256, (g, W, H) => {
  g.fillStyle = "#ffffff"; g.fillRect(0, 0, W, H);
  blotches(g, W, H, 60, 3, ["#d9d4c4", "#efe9dc", "#cfc8b4"], 10, 50, 0.1);
}, { wrap: true });
const wainTex = () => canvasTex("naga-wain", 256, 128, (g, W, H) => {
  g.fillStyle = "#5c4130"; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 2; i++) {
    const x = i * (W / 2);
    g.fillStyle = "#4e3626"; g.fillRect(x + 9, 14, W / 2 - 18, H - 30);
    g.fillStyle = "rgba(255,222,180,0.13)"; g.fillRect(x + 9, 14, W / 2 - 18, 3);
    g.fillStyle = "rgba(0,0,0,0.25)"; g.fillRect(x + 9, H - 19, W / 2 - 18, 3);
  }
  g.fillStyle = "#6e5038"; g.fillRect(0, 0, W, 6);
}, { wrap: true });
/** a hull-lines drawing on the bureau's back wall: body plan + waterlines, blue on cream, no writing */
const linesTex = () => canvasTex("naga-lines", 512, 256, (g, W, H) => {
  g.fillStyle = "#ece4cf"; g.fillRect(0, 0, W, H);
  g.strokeStyle = "rgba(50,70,120,0.75)"; g.lineWidth = 1.6;
  for (let i = 0; i < 7; i++) { g.beginPath(); const y = 60 + i * 22; g.moveTo(30, y); g.bezierCurveTo(140, y + 10 - i, 360, y + 10 - i, 482, y - 4 + i * 2); g.stroke(); }
  for (let i = 0; i < 9; i++) { const x = 60 + i * 50; g.beginPath(); g.moveTo(x, 40); g.lineTo(x, 216); g.stroke(); }
  g.lineWidth = 2.4; g.beginPath(); g.moveTo(30, 60); g.bezierCurveTo(60, 210, 420, 214, 482, 70); g.stroke();
  g.strokeStyle = "rgba(60,60,60,0.5)"; g.lineWidth = 3; g.strokeRect(10, 10, W - 20, H - 20);
});
/** clock face: 11:01 in the office (the hands are part of the texture), 10:50 in the bureau */
const clockTex = (h: number, m: number) => canvasTex(`naga-clock-${h}-${m}`, 128, 128, (g) => {
  g.fillStyle = "#efe6d0"; g.beginPath(); g.arc(64, 64, 62, 0, Math.PI * 2); g.fill();
  g.fillStyle = "#2a2420";
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; g.fillRect(64 + Math.sin(a) * 52 - 2, 64 - Math.cos(a) * 52 - 2, i % 3 ? 3 : 6, i % 3 ? 3 : 6); }
  const hand = (a: number, l: number, w: number) => { g.lineWidth = w; g.lineCap = "round"; g.beginPath(); g.moveTo(64, 64); g.lineTo(64 + Math.sin(a) * l, 64 - Math.cos(a) * l); g.stroke(); };
  g.strokeStyle = "#2a2420"; hand(((h % 12) + m / 60) / 12 * Math.PI * 2, 30, 6); hand((m / 60) * Math.PI * 2, 46, 4);
});
/** the view from the chief's window: sky (own plane, so the flash glow sits between it and the hills) */
const skyTex = () => canvasTex("naga-sky", 64, 256, (g, W, H) => {
  const gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, "#9fbcd2"); gr.addColorStop(0.55, "#d6dcd6"); gr.addColorStop(1, "#f2e4c8");
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
});
/** hills, the far shore with houses, a crane, the harbour water (alpha: transparent sky). Plane 26 x 13 m, y -5..8 */
const VIEW = { w: 26, h: 13, y0: -5, z: -10.5, x: -0.4 };
const hillsTex = () => canvasTex("naga-hills", 1024, 512, (g, W, H) => {
  const r = rng(21), Y = (y: number) => ((VIEW.y0 + VIEW.h - y) / VIEW.h) * H;   // world y on the plane -> canvas y
  const ridge = (base: number, amp: number, seed: number, col: string, freq = 1) => {
    g.fillStyle = col; g.beginPath(); g.moveTo(0, H);
    for (let x = 0; x <= W; x += 8) {
      const u = x / W, y = base + amp * (0.55 * Math.sin(u * 6.1 * freq + seed) + 0.3 * Math.sin(u * 13.7 * freq + seed * 2.3) + 0.15 * Math.sin(u * 31 * freq + seed));
      g.lineTo(x, Y(y));
    }
    g.lineTo(W, H); g.closePath(); g.fill();
  };
  ridge(3.0, 0.9, 1.0, "#93a2aa", 0.8);          // far mountains, blue in the haze
  ridge(2.25, 0.7, 2.6, "#7b8c78");              // mid hills
  ridge(1.75, 0.45, 4.1, "#66784f", 1.3);        // near hills, green
  // the town on the far shore: little roofs
  for (let i = 0; i < 420; i++) {
    const x = r() * W, y = Y(1.35 + r() * 0.55 * (0.6 + 0.4 * Math.sin(x * 0.01)));
    g.fillStyle = ["#7d7466", "#8f8676", "#6a6258", "#a49a88", "#5d564f"][Math.floor(r() * 5)];
    g.fillRect(x, y, 4 + r() * 6, 2 + r() * 3);
  }
  // water
  g.fillStyle = "#6f8f96"; g.fillRect(0, Y(1.32), W, H);
  for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(230,240,240,${0.08 + r() * 0.12})`; g.fillRect(r() * W, Y(1.3) + r() * (H - Y(1.3)), 6 + r() * 26, 1.5); }
  // the shipyard's far quay: sheds and a crane, dark
  g.fillStyle = "#4d4c4a"; g.fillRect(W * 0.62, Y(1.62), W * 0.2, Y(1.32) - Y(1.62));
  for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(W * (0.62 + i * 0.05), Y(1.62)); g.lineTo(W * (0.645 + i * 0.05), Y(1.78)); g.lineTo(W * (0.67 + i * 0.05), Y(1.62)); g.fill(); }
  g.strokeStyle = "#3e3d3c"; g.lineWidth = 4; g.beginPath(); g.moveTo(W * 0.86, Y(1.32)); g.lineTo(W * 0.86, Y(2.6)); g.moveTo(W * 0.8, Y(2.6)); g.lineTo(W * 0.93, Y(2.6)); g.stroke();
}, { srgb: true });
/** warm radial glow (the flash behind the hills) */
const glowTex = () => canvasTex("naga-glow", 256, 256, (g, W, H) => {
  const gr = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W / 2);
  gr.addColorStop(0, "rgba(255,250,236,1)"); gr.addColorStop(0.3, "rgba(255,236,200,0.7)"); gr.addColorStop(0.7, "rgba(255,200,150,0.18)"); gr.addColorStop(1, "rgba(255,190,140,0)");
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
});

// ================================================================ room shell
type WallSpec = { axis: "x" | "z"; at: number; inward: 1 | -1; from: number; to: number; holes: [number, number][]; y0: number; y1: number };
/** a wall whose INNER face is at `at` (axis "x": the plane z = at, running along x; "z": the plane x = at), with window holes */
function addWall(plaster: Kit, wain: Kit, H: number, w: WallSpec, T = 0.14) {
  const off = w.at - (w.inward * T) / 2;
  const seg = (k: Kit, a: number, b: number, ya: number, yb: number) => {
    if (b - a < 1e-3 || yb - ya < 1e-3) return;
    const c = (a + b) / 2, l = b - a, y = (ya + yb) / 2, h = yb - ya;
    if (w.axis === "x") k.box("matte", [l, h, T], [c, y, off], "#ffffff");
    else k.box("matte", [T, h, l], [off, y, c], "#ffffff");
  };
  seg(wain, w.from, w.to, 0, WAIN);
  if (!w.holes.length) { seg(plaster, w.from, w.to, WAIN, H); return; }
  seg(plaster, w.from, w.to, w.y1, H);
  seg(plaster, w.from, w.to, WAIN, w.y0);
  const edges = [w.from, ...w.holes.slice().sort((p, q) => p[0] - q[0]).flat(), w.to];
  for (let i = 0; i < edges.length; i += 2) seg(plaster, edges[i], edges[i + 1], w.y0, w.y1);
}
/** a window in a wall: frame, sash bars (cols x rows panes), sill. `broken`: two bars gone, one hanging */
function addWindow(k: Kit, axis: "x" | "z", at: number, inward: 1 | -1, a: number, b: number, y0: number, y1: number, cols: number, rows: number, col: string, broken = false) {
  const put = (u: number, y: number, n: number, su: number, sy: number, sn: number, rot: V3 = [0, 0, 0]) => {
    const p: V3 = axis === "x" ? [u, y, at + n * inward] : [at + n * inward, y, u];
    const s: V3 = axis === "x" ? [su, sy, sn] : [sn, sy, su];
    k.box("satin", s, p, col, { rot });
  };
  const W = 0.07, n0 = -0.05;
  put((a + b) / 2, y1 - W / 2, n0, b - a, W, 0.09); put((a + b) / 2, y0 + W / 2, n0, b - a, W, 0.09);
  put(a + W / 2, (y0 + y1) / 2, n0, W, y1 - y0, 0.09); put(b - W / 2, (y0 + y1) / 2, n0, W, y1 - y0, 0.09);
  put((a + b) / 2, y0 - 0.015, 0.05, b - a + 0.14, 0.04, 0.2);                               // sill
  const bw = 0.035;
  for (let i = 1; i < cols; i++) {
    const u = a + ((b - a) * i) / cols;
    if (broken && i === 1) {   // this bar is broken: the upper part hangs askew from the head
      put(u + 0.06, y1 - 0.42, n0 + 0.04, bw, 0.7, bw, axis === "x" ? [0, 0, 0.28] : [0.28, 0, 0]);
      continue;
    }
    put(u, (y0 + y1) / 2, n0, bw, y1 - y0, bw);
  }
  for (let j = 1; j < rows; j++) {
    const y = y0 + ((y1 - y0) * j) / rows;
    if (broken && j === rows - 1) { put(a + (b - a) * 0.8, y, n0, (b - a) * 0.4, bw, bw); continue; }  // half a rail gone
    put((a + b) / 2, y, n0, b - a, bw, bw);
  }
}
/** glass panes of a window (one plane each; the bars sit on top) */
const panes = (axis: "x" | "z", at: number, inward: 1 | -1, a: number, b: number, y0: number, y1: number) =>
  ({ axis, p: (axis === "x" ? [(a + b) / 2, (y0 + y1) / 2, at - inward * 0.05] : [at - inward * 0.05, (y0 + y1) / 2, (a + b) / 2]) as V3, w: b - a, h: y1 - y0 });

// ---------------------------------------------------------------- furniture
const WOOD = "#6a4630", WOOD_D = "#4b3222", WOOD_L = "#8a623f", PAPER = "#ebe4d2", PAPER2 = "#ddd3bb", BLUE_P = "#c9d6de";
/** flat desk, top surface y = top, centred (x, z), w along x, d along z; drawers on the +x side */
function addDesk(k: Kit, x: number, z: number, w = 0.95, d = 0.52, top = 0.5, col = WOOD) {
  k.box("satin", [w, 0.035, d], [x, top - 0.0175, z], col, { r: 0.008 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box("satin", [0.04, top - 0.035, 0.04], [x + sx * (w / 2 - 0.04), (top - 0.035) / 2, z + sz * (d / 2 - 0.04)], WOOD_D);
  k.box("satin", [w - 0.06, 0.06, 0.02], [x, top - 0.065, z - d / 2 + 0.03], WOOD_D);   // apron at the back
  k.box("satin", [0.3, 0.24, d - 0.06], [x + w / 2 - 0.19, top - 0.155, z], col);       // drawer block
  k.box("brass", [0.06, 0.012, 0.012], [x + w / 2 - 0.19, top - 0.12, z + d / 2 - 0.025], "#b8964e");
}
/** office chair, the sitter at (x, z) facing +z (seat top 0.22) */
function addChair(k: Kit, x: number, z: number, col = WOOD_L) {
  k.box("satin", [0.34, 0.035, 0.3], [x, 0.2, z - 0.05], col, { r: 0.01 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box("satin", [0.03, 0.19, 0.03], [x + sx * 0.14, 0.095, z - 0.05 + sz * 0.12], WOOD_D);
  for (const sx of [-1, 1]) k.box("satin", [0.03, 0.42, 0.03], [x + sx * 0.14, 0.42, z - 0.2], WOOD_D);
  k.box("satin", [0.32, 0.12, 0.025], [x, 0.56, z - 0.2], col, { r: 0.01 });
}
/** things on a desk top (top surface y = top): papers, a ledger, maybe an abacus, an ink stone, a rolled drawing */
function addDeskThings(k: Kit, x: number, z: number, top: number, seed: number, cloth: Kit) {
  const r = rng(seed);
  for (let i = 0; i < 3; i++) cloth.box("cloth", [0.2, 0.004, 0.28], [x - 0.15 + r() * 0.16, top + 0.003 + i * 0.002, z + 0.02 + (r() - 0.5) * 0.06], i % 2 ? PAPER : PAPER2, { rot: [0, (r() - 0.5) * 0.5, 0] });
  if (r() < 0.8) k.box("satin", [0.17, 0.035, 0.24], [x + 0.22, top + 0.018, z - 0.06], ["#3e4a3c", "#5a3a2a", "#2e3a4a"][Math.floor(r() * 3)], { rot: [0, (r() - 0.5) * 0.3, 0] });
  if (r() < 0.5) {   // abacus
    const ax = x - 0.28, az = z - 0.12;
    k.box("satin", [0.24, 0.02, 0.09], [ax, top + 0.01, az], "#3a2618");
    for (let i = 0; i < 9; i++) k.box("satin", [0.012, 0.016, 0.07], [ax - 0.1 + i * 0.025, top + 0.026, az], "#2a1a10");
  }
  if (r() < 0.6) { k.box("satin", [0.07, 0.015, 0.1], [x + 0.32, top + 0.008, z + 0.16], "#2a2a2c"); k.cyl("satin", 0.025, 0.025, 0.09, [x + 0.36, top + 0.045, z - 0.2], "#6a5a48"); }
  if (r() < 0.5) cloth.cyl("cloth", 0.025, 0.025, 0.55, [x - 0.05, top + 0.026, z - 0.17], BLUE_P, { rot: [0, 0, Math.PI / 2 + (r() - 0.5) * 0.2] });
}

// ================================================================ the bureau
export const NB = {
  x0: -3.4, x1: 3.4, z0: -4.8, z1: 5.4, H: 3.1,
  win: { zs: [-3.3, -1.1, 1.1], w: 1.3, y0: WAIN, y1: 2.65 },   // tall windows on the left wall (x = x0)
  rows: [-0.15, -1.75, -3.35], cols: [-1.95, -0.65, 0.65, 1.95], // clerks' seats (person origin, facing +z)
  deskDz: 0.55,                                                  // desk centre in front of the clerk
  aisleZ: 1.25,
  sun: nrm([-0.62, 0.5, 0.32]) as V3,
};
const bureauGeos = () => memo("naga-bureau", () => {
  const plaster = new Kit(), wain = new Kit(), k = new Kit(), cloth = new Kit(), { x0, x1, z0, z1, H } = NB;
  const holes = NB.win.zs.map((z) => [z - NB.win.w / 2, z + NB.win.w / 2] as [number, number]);
  addWall(plaster, wain, H, { axis: "z", at: x0, inward: 1, from: z0, to: z1, holes, y0: NB.win.y0, y1: NB.win.y1 });
  addWall(plaster, wain, H, { axis: "z", at: x1, inward: -1, from: z0, to: z1, holes: [], y0: 0, y1: 0 });
  addWall(plaster, wain, H, { axis: "x", at: z0, inward: 1, from: x0 - 0.14, to: x1 + 0.14, holes: [], y0: 0, y1: 0 });
  addWall(plaster, wain, H, { axis: "x", at: z1, inward: -1, from: x0 - 0.14, to: x1 + 0.14, holes: [], y0: 0, y1: 0 });
  for (const z of NB.win.zs) addWindow(k, "z", x0, 1, z - NB.win.w / 2, z + NB.win.w / 2, NB.win.y0, NB.win.y1, 2, 4, "#e4dccb");
  // ceiling, beams, lamps (off by day)
  k.box("matte", [x1 - x0 + 0.3, 0.08, z1 - z0 + 0.3], [0, H + 0.04, (z0 + z1) / 2], "#e4dccb");
  for (let z = z0 + 1.2; z < z1; z += 2.1) k.box("satin", [x1 - x0, 0.16, 0.14], [0, H - 0.08, z], WOOD_D);
  for (const x of [-1.3, 1.3]) for (const z of [-3.2, -0.9, 1.4]) {
    k.rod("iron", [x, H, z], [x, H - 0.55, z], 0.008, "#2a2a2a");
    k.cyl("satin", 0.2, 0.05, 0.12, [x, H - 0.6, z], "#e8e2d2", { seg: 20, open: true });
  }
  // skirting + picture rail
  k.box("satin", [x1 - x0, 0.035, 0.03], [0, WAIN, z0 + 0.015], WOOD_L);
  // the desks, chairs and their things (the hero's desk = row 0, col 0: his chair pushed in, drawings waiting)
  for (const z of NB.rows) for (const x of NB.cols) {
    addDesk(k, x, z + NB.deskDz);
    addChair(k, x, z);
    addDeskThings(k, x, z + NB.deskDz, 0.5, Math.round(x * 31 + z * 17 + 100), cloth);
  }
  // the back wall: shelves of binders, the hull-lines drawing (own mesh), a cabinet
  for (const sx of [-1, 1]) {
    const cx = sx * 2.35;
    k.box("satin", [1.3, 1.9, 0.36], [cx, 0.95, z0 + 0.2], WOOD_D);
    for (let s = 0; s < 4; s++) {
      const y = 0.18 + s * 0.44, r = rng(s * 7 + (sx > 0 ? 3 : 0));
      k.box("satin", [1.22, 0.025, 0.32], [cx, y, z0 + 0.22], WOOD);
      let x = cx - 0.56;
      while (x < cx + 0.55) {
        const w = 0.05 + r() * 0.04, h = 0.26 + r() * 0.1;
        k.box("satin", [w * 0.92, h, 0.26], [x + w / 2, y + 0.013 + h / 2, z0 + 0.24], ["#4a3a2e", "#6a5440", "#3a4440", "#7a6a50", "#5a4a5a"][Math.floor(r() * 5)]);
        x += w;
      }
    }
  }
  k.box("satin", [0.9, 0.45, 0.4], [0, 0.225, z0 + 0.22], WOOD);
  k.cyl("satin", 0.16, 0.16, 0.04, [-0.8, 2.55, z0 + 0.03], "#3a2a1e", { rot: [Math.PI / 2, 0, 0], seg: 24 });
  return { plaster: plaster.build().matte!, wain: wain.build().matte!, k: k.build(), cloth: cloth.build() };
});
export const NagaBureau: React.FC<{ f: number; shafts?: number }> = ({ shafts = 1 }) => {
  useCamRange(0.05, 60);
  const G = bureauGeos();
  const room = useMemo(() => [...kitMeshes(G.k, "warm"), ...kitMeshes(G.cloth, "warm")], [G]);
  const M = useMemo(() => ({
    floor: boxMat(floorTex(), { scale: 0.5, rough: 0.62, bump: 0.5, env: "warm", envI: 0.25 }),
    plaster: boxMat(plasterTex(), { scale: 0.45, rough: 0.95, bump: 0.25, color: "#c6c8ad" }),
    wain: boxMat(wainTex(), { scale: 0.55, scaleV: 1 / WAIN, rough: 0.6, env: "warm", envI: 0.2 }),
    lines: new THREE.MeshStandardMaterial({ map: linesTex(), roughness: 0.9 }),
    clock: new THREE.MeshStandardMaterial({ map: clockTex(10, 50), roughness: 0.6 }),
  }), []);
  const glass = glassMat("warm", 0.07, "#eef4f2");
  const { x0, x1, z0, z1 } = NB;
  return (
    <>
      <LvLights sun={{ dir: NB.sun, col: "#ffe6c2", I: 3.6, target: [0, 0.6, -0.8], size: 6, map: 2048 }}
        hemi={{ sky: "#f4eee0", ground: "#9a7c5a", I: 1.15 }} bg="#e9e2cf"
        points={[{ at: [-2.6, 1.7, -1.1], col: "#fff0da", I: 2.2, dist: 7 }, { at: [0.0, 2.4, 2.6], col: "#f6ead2", I: 1.4, dist: 7 }]} />
      <mesh material={M.floor} position={[0, 0.001, (z0 + z1) / 2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[x1 - x0, z1 - z0]} /></mesh>
      <mesh geometry={G.plaster} material={M.plaster} receiveShadow castShadow />
      <mesh geometry={G.wain} material={M.wain} receiveShadow castShadow />
      {room.map((m, i) => <primitive key={i} object={m} />)}
      <mesh material={M.lines} position={[0, 1.9, z0 + 0.006]} receiveShadow><planeGeometry args={[2.0, 1.0]} /></mesh>
      <mesh material={M.clock} position={[-0.8, 2.55, z0 + 0.052]} receiveShadow><circleGeometry args={[0.14, 32]} /></mesh>
      {NB.win.zs.map((z, i) => (
        <mesh key={i} material={glass} position={[x0 - 0.05, (NB.win.y0 + NB.win.y1) / 2, z]} rotation={[0, Math.PI / 2, 0]} renderOrder={5}><planeGeometry args={[NB.win.w, NB.win.y1 - NB.win.y0]} /></mesh>
      ))}
      {/* shafts through the left windows: Shafts handles windows in a z-plane, so build them in a frame turned 90 deg
          (local z = -world x, local x = world z) */}
      {shafts > 0 ? (
        <group rotation={[0, -Math.PI / 2, 0]}>
          {NB.win.zs.map((z, i) => (
            <Shafts key={i} rect={[0, 0, 0, 0]} y={0} dir={[NB.sun[2], NB.sun[1], -NB.sun[0]]} floorY={0} I={0.9 * shafts} color="#ffe2b4" slices={6}
              win={{ x0: z - NB.win.w / 2 + 0.06, x1: z + NB.win.w / 2 - 0.06, y0: NB.win.y0, y1: NB.win.y1, z: -x0 }} />
          ))}
        </group>
      ) : null}
      <Dust center={[0, 1.4, -1.2]} size={[6, 2.6, 7]} n={700} I={0.7} color="#fff0d4" />
    </>
  );
};

// ================================================================ the chief's office
export const NO = {
  x0: -2.9, x1: 2.6, z0: -2.4, z1: 2.7, H: 2.95,
  win: { x0: -0.95, x1: 1.55, y0: WAIN, y1: 2.5, cols: 3, rows: 3 },        // the big window behind the chief (z = z0)
  side: { z0: -1.6, z1: 0.1, y0: WAIN, y1: 2.5 },                             // the side window (right wall x = x1)
  desk: { at: [0, 0, -1.05] as V3, w: 1.5, d: 0.76, top: 0.5 },
  boss: [0, 0, -1.74] as V3,              // the chief's seat (person origin, facing +z)
  hero: [-1.12, 0, -1.08] as V3,          // the hero stands by the left end of the desk
  sun: nrm([0.8, 0.5, 0.3]) as V3,        // morning sun through the side window (right wall)
  flashDir: nrm([0.32, 0.16, -1]) as V3,  // toward the flash: beyond the big window, low, a little to the right
  clock: [-1.7, 2.2, -2.4] as V3,
};
const officeGeos = (damage: boolean) => memo(`naga-office-${damage ? 1 : 0}`, () => {
  const plaster = new Kit(), wain = new Kit(), k = new Kit(), cloth = new Kit(), { x0, x1, z0, z1, H, win, side, desk } = NO;
  addWall(plaster, wain, H, { axis: "x", at: z0, inward: 1, from: x0 - 0.14, to: x1 + 0.14, holes: [[win.x0, win.x1]], y0: win.y0, y1: win.y1 });
  addWall(plaster, wain, H, { axis: "z", at: x0, inward: 1, from: z0, to: z1, holes: [], y0: 0, y1: 0 });
  addWall(plaster, wain, H, { axis: "z", at: x1, inward: -1, from: z0, to: z1, holes: [[side.z0, side.z1]], y0: side.y0, y1: side.y1 });
  addWall(plaster, wain, H, { axis: "x", at: z1, inward: -1, from: x0 - 0.14, to: x1 + 0.14, holes: [], y0: 0, y1: 0 });
  addWindow(k, "x", z0, 1, win.x0, win.x1, win.y0, win.y1, win.cols, win.rows, "#efe8da", damage);
  addWindow(k, "z", x1, -1, side.z0, side.z1, side.y0, side.y1, 2, 3, "#efe8da", false);
  k.box("matte", [x1 - x0 + 0.3, 0.08, z1 - z0 + 0.3], [(x0 + x1) / 2, H + 0.04, (z0 + z1) / 2], "#e6ddca");
  k.box("satin", [x1 - x0, 0.06, 0.05], [(x0 + x1) / 2, H - 0.03, z0 + 0.025], WOOD_L);
  k.rod("iron", [-0.3, H, -0.4], [-0.3, H - 0.5, -0.4], 0.008, "#2a2a2a");
  k.cyl("satin", 0.24, 0.06, 0.14, [-0.3, H - 0.56, -0.4], "#e8e2d2", { seg: 20, open: true });
  // the chief's desk: a big pedestal desk (drawers both ends, open knee hole), green blotter, lamp, telephone, trays
  const [dx, , dz] = desk.at, T = desk.top;
  k.box("satin", [desk.w, 0.045, desk.d], [dx, T - 0.0225, dz], "#5a3a26", { r: 0.01 });
  for (const s of [-1, 1]) {
    k.box("satin", [0.38, T - 0.045, desk.d - 0.04], [dx + s * (desk.w / 2 - 0.21), (T - 0.045) / 2, dz], "#5a3a26");
    for (let i = 0; i < 3; i++) k.box("brass", [0.08, 0.014, 0.014], [dx + s * (desk.w / 2 - 0.21), 0.1 + i * 0.13, dz - desk.d / 2 + 0.008], "#b8964e");
  }
  k.box("satin", [desk.w - 0.8, 0.3, 0.025], [dx, T - 0.2, dz + desk.d / 2 - 0.1], "#4e3220");   // modesty panel (front, set back)
  cloth.box("cloth", [0.62, 0.006, 0.4], [dx - 0.05, T + 0.003, dz - 0.06], "#3f5a48");
  k.cyl("brass", 0.07, 0.07, 0.02, [dx - 0.58, T + 0.01, dz - 0.22], "#9a7a40");
  k.rod("brass", [dx - 0.58, T + 0.02, dz - 0.22], [dx - 0.58, T + 0.3, dz - 0.18], 0.01, "#9a7a40");
  k.cyl("satin", 0.13, 0.05, 0.1, [dx - 0.58, T + 0.33, dz - 0.14], "#2f5a44", { seg: 20, open: true });
  k.box("satin", [0.16, 0.06, 0.2], [dx + 0.52, T + 0.03, dz - 0.2], "#1c1c1e", { r: 0.02 });     // telephone
  k.box("satin", [0.2, 0.03, 0.05], [dx + 0.52, T + 0.09, dz - 0.2], "#1c1c1e", { r: 0.012 });
  k.box("satin", [0.28, 0.05, 0.22], [dx + 0.42, T + 0.025, dz + 0.16], "#6a4a2e");              // tray
  cloth.box("cloth", [0.24, 0.02, 0.2], [dx + 0.42, T + 0.06, dz + 0.16], PAPER);
  k.cyl("satin", 0.03, 0.03, 0.05, [dx + 0.25, T + 0.025, dz - 0.25], "#202024");                 // inkwell
  // his chair: wooden swivel chair with arms (upright, or knocked over after the blast)
  const ch = new Kit(), [bx, , bz] = NO.boss;
  ch.box("satin", [0.42, 0.04, 0.36], [0, 0.2, -0.05], "#6a4630", { r: 0.012 });
  ch.cyl("iron", 0.02, 0.02, 0.16, [0, 0.1, -0.05], "#2a2a2a");
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.6; ch.box("iron", [0.03, 0.025, 0.24], [Math.sin(a) * 0.1, 0.02, -0.05 + Math.cos(a) * 0.1], "#2a2a2a", { rot: [0, a, 0] }); }
  ch.box("satin", [0.42, 0.34, 0.035], [0, 0.48, -0.24], "#6a4630", { r: 0.012 });
  for (const s of [-1, 1]) { ch.box("satin", [0.04, 0.03, 0.3], [s * 0.2, 0.42, -0.07], WOOD_D); ch.box("satin", [0.03, 0.2, 0.03], [s * 0.2, 0.31, 0.04], WOOD_D); }
  k.merge(ch, damage ? new THREE.Matrix4().compose(new THREE.Vector3(1.05, 0.2, -1.9), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.9, Math.PI / 2 - 0.1, "YXZ")), new THREE.Vector3(1, 1, 1))
    : new THREE.Matrix4().makeTranslation(bx, 0, bz));
  // a bookcase in the right corner, a cabinet, a coat stand, a picture of a ship (no lettering)
  k.box("satin", [0.86, 2.0, 0.4], [2.1, 1.0, z0 + 0.24], "#4e3424");
  for (let s = 0; s < 4; s++) {
    const y = 0.25 + s * 0.45, r = rng(40 + s);
    let x = 1.72;
    while (x < 2.46) {
      const w = 0.05 + r() * 0.035, h = 0.28 + r() * 0.08;
      k.box("satin", [w * 0.9, h, 0.26], [x + w / 2, y + h / 2, z0 + 0.26], ["#4a3a2e", "#6a5440", "#3a4440", "#7a6a50"][Math.floor(r() * 4)]);
      x += w;
    }
  }
  k.box("satin", [0.7, 0.9, 0.45], [x1 - 0.3, 0.45, 0.6], "#5a3c28");
  k.rod("satin", [-2.5, 0, 1.6], [-2.5, 1.75, 1.6], 0.025, WOOD_D);
  for (let i = 0; i < 4; i++) k.rod("satin", [-2.5, 1.62, 1.6], [-2.5 + 0.15 * Math.sin(i * 1.57), 1.7, 1.6 + 0.15 * Math.cos(i * 1.57)], 0.012, WOOD_D);
  cloth.cyl("cloth", 0.13, 0.15, 0.08, [-2.42, 1.74, 1.62], "#d8cfb4");
  cloth.cyl("cloth", 0.22, 0.22, 0.012, [-2.42, 1.71, 1.62], "#d8cfb4");
  k.box("satin", [0.8, 0.55, 0.04], [x0 + 0.02, 1.75, -0.6], "#7a5a30", { rot: [0, Math.PI / 2, 0] });
  // the clock
  k.cyl("satin", 0.17, 0.17, 0.05, [NO.clock[0], NO.clock[1], z0 + 0.025], "#4a3020", { rot: [Math.PI / 2, 0, 0], seg: 28 });
  // the rug
  cloth.box("cloth", [2.6, 0.008, 2.3], [-0.2, 0.004, -0.6], "#6e3a30");
  cloth.box("cloth", [2.4, 0.012, 2.1], [-0.2, 0.006, -0.6], "#7e4a3a");
  if (damage) {   // things knocked down: the lamp on its side, the tray and books on the floor, glass bits under the window
    const r = rng(77);
    for (let i = 0; i < 26; i++) k.box("satin", [0.03 + r() * 0.06, 0.004, 0.02 + r() * 0.05], [win.x0 + r() * (win.x1 - win.x0), 0.006, z0 + 0.15 + r() * 0.9], "#cfdad8", { rot: [0, r() * 3, 0] });
    for (let i = 0; i < 4; i++) k.box("satin", [0.07, 0.3, 0.22], [1.6 + r() * 0.6, 0.11, -1.6 + r() * 0.4], ["#4a3a2e", "#6a5440", "#3a4440"][i % 3], { rot: [Math.PI / 2, r() * 3, 0] });
  }
  return { plaster: plaster.build().matte!, wain: wain.build().matte!, k: k.build(), cloth: cloth.build() };
});

/** loose sheets of paper (planes). mode "desk": on the desk, lifting with `lift` 0..1 (the flash); "air": swirling in
 *  the dusty air after the blast and lying on the floor. t in seconds */
const PAPER_MAT = () => memo("naga-paper", () => new THREE.MeshStandardMaterial({ color: "#efe8d8", roughness: 0.9, side: THREE.DoubleSide, emissive: "#8a7a64", emissiveIntensity: 0.55 }));
const PAPER_GEO = () => memo("naga-paper-geo", () => {
  const g = new THREE.PlaneGeometry(0.2, 0.28, 2, 3), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, 0.012 * Math.sin(p.getY(i) * 9) + 0.01 * p.getX(i) * 4);
  g.computeVertexNormals();
  return g;
});
export const Papers: React.FC<{ mode: "desk" | "air"; lift?: number; t: number; airT?: number }> = ({ mode, lift = 0, t, airT = 0 }) => {
  const mat = PAPER_MAT(), geo = PAPER_GEO(), [dx, , dz] = NO.desk.at, T = NO.desk.top;
  if (mode === "desk") {
    const base: [number, number, number][] = [[-0.12, -0.02, 0.2], [0.02, 0.1, -0.3], [0.2, -0.12, 0.6], [-0.3, 0.12, -0.5], [0.42, 0.16, 0.1], [-0.05, 0.22, 1.2]];
    return (
      <>
        {base.map(([x, z, a], i) => {
          const d = clamp(lift * 1.4 - i * 0.07), up = 0.04 + 0.34 * d * (0.6 + 0.4 * ((i * 37) % 10) / 10);
          const fl = d * Math.sin(t * (5 + i) + i * 1.7);
          return (
            <mesh key={i} geometry={geo} material={mat} castShadow receiveShadow
              position={[dx + x + d * 0.12 * Math.sin(i * 2.1), T + 0.01 + i * 0.003 + (d > 0 ? up * d : 0), dz + z + d * (0.18 + 0.1 * Math.sin(i))]}
              rotation={[-Math.PI / 2 + d * (0.6 + 0.5 * Math.sin(i * 1.3)) + 0.25 * fl, 0.3 * fl, a + d * 0.8 * Math.sin(i * 3.1)]} />
          );
        })}
      </>
    );
  }
  const r = rng(91);
  const flying = Array.from({ length: 16 }, (_, i) => ({ c: [-1.9 + r() * 3.4, 1.6 + r() * 0.5, -2.1 + r() * 1.7] as V3, R: 0.1 + r() * 0.3, w: 0.25 + r() * 0.35, ph: r() * 6.28, fall: 0.03 + r() * 0.04, i }));
  const floor = Array.from({ length: 22 }, () => ({ p: [-1.9 + r() * 3.6, 0.012 + r() * 0.01, -2.1 + r() * 3.0] as V3, a: r() * 6.28 }));
  return (
    <>
      {flying.map(({ c, R, w, ph, fall, i }) => {
        const a = ph + airT * w * 2.2, y = c[1] - airT * fall;
        return (
          <mesh key={i} geometry={geo} material={mat} castShadow
            position={[c[0] + R * Math.cos(a), Math.max(0.15, y), c[2] + R * Math.sin(a)]}
            rotation={[a * 0.9, a * 0.6 + i, 0.4 * Math.sin(a * 1.3)]} />
        );
      })}
      {floor.map(({ p, a }, i) => <mesh key={`f${i}`} geometry={geo} material={mat} receiveShadow position={p} rotation={[-Math.PI / 2, 0, a]} />)}
    </>
  );
};

/** the flash light through the big window: a strong directional light (window bar shadows), fixed in the scene */
const FlashLight: React.FC<{ I: number; col: string }> = ({ I, col }) => {
  const l = useMemo(() => {
    const d = new THREE.DirectionalLight();
    d.shadow.mapSize.set(2048, 2048); d.shadow.radius = 2; d.shadow.bias = -0.0004;
    const c = d.shadow.camera; c.left = -3.5; c.right = 3.5; c.top = 3.5; c.bottom = -3.5; c.near = 0.5; c.far = 40; c.updateProjectionMatrix();
    return d;
  }, []);
  const t: V3 = [-0.4, 0.8, -0.6], D = 16;
  l.position.set(t[0] + NO.flashDir[0] * D, t[1] + NO.flashDir[1] * D, t[2] + NO.flashDir[2] * D);
  l.target.position.set(...t); l.target.updateMatrixWorld();
  l.intensity = I; l.color.set(col); l.castShadow = I > 0.01; l.shadow.normalBias = 0.01;
  return (<><primitive object={l} dispose={null} /><primitive object={l.target} dispose={null} /></>);
};

export type NagaOfficeProps = {
  f: number;
  /** 0..1 the flash through the big window (1 = peak) */
  flash?: number;
  /** after the blast: no glass, broken bar, chair over, dust */
  damage?: boolean;
  /** 0..1 papers on the desk lifting (shot 10) */
  lift?: number;
  /** seconds since the start of the after shot (papers drifting down, no wrap) */
  airT?: number;
  shadowTarget?: V3; shadowSize?: number;
};
export const NagaOffice: React.FC<NagaOfficeProps> = ({ f, flash = 0, damage = false, lift = 0, airT = 0, shadowTarget = [-0.4, 0.7, -1.0], shadowSize = 3.6 }) => {
  useCamRange(0.04, 60);
  const G = officeGeos(damage);
  const room = useMemo(() => [...kitMeshes(G.k, "warm"), ...kitMeshes(G.cloth, "warm")], [G]);
  const M = useMemo(() => ({
    floor: boxMat(floorTex(), { scale: 0.55, rough: 0.6, bump: 0.5, env: "warm", envI: 0.25, color: "#c8b8a8" }),
    plaster: boxMat(plasterTex(), { scale: 0.45, rough: 0.95, bump: 0.25, color: "#d9ceb2" }),
    wain: boxMat(wainTex(), { scale: 0.55, scaleV: 1 / WAIN, rough: 0.55, env: "warm", envI: 0.22 }),
    clock: new THREE.MeshStandardMaterial({ map: clockTex(11, 1), roughness: 0.6 }),
    sky: new THREE.MeshBasicMaterial({ map: skyTex(), fog: false }),
    hills: new THREE.MeshBasicMaterial({ map: hillsTex(), fog: false, transparent: true, alphaTest: 0.5 }),
    glow: new THREE.MeshBasicMaterial({ map: glowTex(), fog: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
    haze: new THREE.MeshBasicMaterial({ color: "#c7a684", fog: false, transparent: true, depthWrite: false }),
  }), []);
  const glass = glassMat("warm", 0.07, "#eef4f2");
  const F = clamp(flash);
  // the view: normal morning, the flash (sky blazing behind dark-ish hills, warm), the dusty after
  const skyK = damage ? 0.85 : 1 + 7 * F, hillK = damage ? 0.72 : 1 + 0.6 * F;
  M.sky.color.setRGB(skyK * (damage ? 1.0 : 1), skyK * (damage ? 0.84 : 1 - 0.06 * F), skyK * (damage ? 0.66 : 1 - 0.16 * F));
  M.hills.color.setRGB(hillK * (damage ? 0.95 : 1), hillK * (damage ? 0.85 : 1 - 0.05 * F), hillK * (damage ? 0.74 : 1 - 0.14 * F));
  M.glow.opacity = F; M.glow.color.setRGB(2.6, 2.3, 1.8);
  M.haze.opacity = damage ? 0.32 : 0;
  const { x0, x1, z0, z1, win, side } = NO;
  const fl = F > 0 ? lerp(0, 1, F) : 0;
  const flashCol = F > 0.6 ? "#fff3e2" : "#ffd9b0";
  const pW = panes("x", z0, 1, win.x0, win.x1, win.y0, win.y1), pS = panes("z", x1, -1, side.z0, side.z1, side.y0, side.y1);
  return (
    <>
      <LvLights
        sun={{ dir: NO.sun, col: damage ? "#ffd2a0" : "#ffe6c2", I: damage ? 2.8 : 3.3, target: shadowTarget, size: shadowSize, map: 2048 }}
        hemi={{ sky: damage ? "#d8c4a8" : "#f4eee0", ground: damage ? "#8a6a4a" : "#9a7c5a", I: (damage ? 1.0 : 1.1) + 0.4 * fl }}
        bg={damage ? "#c9a684" : "#dfe4e0"}
        fog={damage ? ["#c4a586", 1.5, 20] : undefined}
        points={[
          { at: [(win.x0 + win.x1) / 2, 1.7, z0 + 0.35], col: damage ? "#f2cfa4" : "#e9eef0", I: (damage ? 1.6 : 1.2) + 5 * fl, dist: 6 },
          { at: [x1 - 0.4, 1.7, (side.z0 + side.z1) / 2], col: "#fff0da", I: 1.4, dist: 5 },
        ]} />
      <FlashLight I={20 * fl} col={flashCol} />
      <mesh material={M.floor} position={[(x0 + x1) / 2, 0.001, (z0 + z1) / 2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[x1 - x0, z1 - z0]} /></mesh>
      <mesh geometry={G.plaster} material={M.plaster} receiveShadow castShadow />
      <mesh geometry={G.wain} material={M.wain} receiveShadow castShadow />
      {room.map((m, i) => <primitive key={i} object={m} />)}
      <mesh material={M.clock} position={[NO.clock[0], NO.clock[1], z0 + 0.052]}><circleGeometry args={[0.15, 32]} /></mesh>
      {!damage ? <mesh material={glass} position={pW.p} renderOrder={5}><planeGeometry args={[pW.w, pW.h]} /></mesh> : null}
      {!damage ? <mesh material={glass} position={pS.p} rotation={[0, Math.PI / 2, 0]} renderOrder={5}><planeGeometry args={[pS.w, pS.h]} /></mesh> : null}
      {/* the view through the big window */}
      <mesh material={M.sky} position={[VIEW.x, 4, VIEW.z - 2]}><planeGeometry args={[40, 20]} /></mesh>
      <mesh material={M.glow} position={[0.4, 1.9, VIEW.z - 1]} renderOrder={1}><planeGeometry args={[18, 12]} /></mesh>
      <mesh material={M.hills} position={[VIEW.x, VIEW.y0 + VIEW.h / 2, VIEW.z]}><planeGeometry args={[VIEW.w, VIEW.h]} /></mesh>
      <mesh material={M.haze} position={[VIEW.x, 2, VIEW.z + 0.5]} renderOrder={2}><planeGeometry args={[30, 16]} /></mesh>
      <mesh material={M.sky} position={[x1 + 6, 3, (side.z0 + side.z1) / 2]} rotation={[0, -Math.PI / 2, 0]}><planeGeometry args={[20, 14]} /></mesh>
      {/* shafts: the side-window sun (calm), the flash through the big window, the dusty sun after */}
      <group rotation={[0, -Math.PI / 2, 0]}>
        <Shafts rect={[0, 0, 0, 0]} y={0} dir={[NO.sun[2], NO.sun[1], -NO.sun[0]]} floorY={0} I={damage ? 1.6 : 0.7} color={damage ? "#ffd8a8" : "#ffe2b4"} slices={6}
          win={{ x0: side.z0 + 0.06, x1: side.z1 - 0.06, y0: side.y0, y1: side.y1, z: -x1 }} />
      </group>
      {fl > 0.01 ? (
        <Shafts rect={[0, 0, 0, 0]} y={0} dir={NO.flashDir} floorY={0} I={0.35 * fl} color="#fff0d8" slices={8} win={{ x0: win.x0 + 0.05, x1: win.x1 - 0.05, y0: win.y0, y1: win.y1, z: z0 }} />
      ) : null}
      {damage ? (
        <>
          <Shafts rect={[0, 0, 0, 0]} y={0} dir={nrm([0.2, 0.45, -1])} floorY={0} I={0.9} color="#f2d4ae" slices={8} win={{ x0: win.x0 + 0.05, x1: win.x1 - 0.05, y0: win.y0, y1: win.y1, z: z0 }} />
          <Dust center={[-0.4, 1.2, -1.0]} size={[4.5, 2.4, 3.6]} n={1400} I={1.0} color="#f6dcb8" />
          <Papers mode="air" t={f / 30} airT={airT} />
        </>
      ) : (
        <>
          <Papers mode="desk" lift={lift} t={f / 30} />
          <Dust center={[-0.6, 1.3, -0.6]} size={[3.5, 2.2, 3.2]} n={500} I={0.6} color="#fff0d4" />
        </>
      )}
    </>
  );
};
