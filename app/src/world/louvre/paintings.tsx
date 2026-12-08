// Paintings for the Louvre worlds: a procedural atlas of generic "old master" canvases (portraits, landscapes, group
// scenes, still lifes, seascapes, ruins — painted in code, no real works except the Mona Lisa), gilded / dark-wood
// frames, a salon hang built as ONE merged mesh per material whose pictures can pop out / in with an era uniform
// (time-lapse), the Mona Lisa (public-domain photo texture) with its 1911 frame, optional 1911 glass box and a cloth
// wrap (trunk), the four iron hooks, and the painted label plaque. Hold-the-frame loading via engine useAsset.
import React, { useMemo } from "react";
import * as THREE from "three";
import { staticFile } from "remotion";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { useAsset } from "../../engine/assets";
import { canvasTex, clamp, cnoise, col, GILT_PROFILE, glassMat, goldPatch, Kit, kitMeshes, MATS, profileFrame, rng, V3, WOOD_PROFILE, xf, EnvKind } from "./kit";
import { LV_FONT, useLvFont } from "./font";

// ---------------------------------------------------------------- the atlas (4 x 4 cells of 512 px)
type Painter = (g: CanvasRenderingContext2D, r: () => number) => void;
const S = 512;
const blob = (g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, c: string, a = 1, rot = 0) => {
  g.globalAlpha = a; g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1;
};
const vgrad = (g: CanvasRenderingContext2D, y0: number, y1: number, stops: [number, string][]) => {
  const gr = g.createLinearGradient(0, y0, 0, y1);
  for (const [t, c] of stops) gr.addColorStop(t, c);
  return gr;
};
const soft = (g: CanvasRenderingContext2D, x: number, y: number, r: number, c: string, a: number) => {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, c); gr.addColorStop(1, "rgba(0,0,0,0)");
  g.globalAlpha = a; g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r); g.globalAlpha = 1;
};
const figure = (g: CanvasRenderingContext2D, x: number, y: number, h: number, robe: string, r: () => number) => {
  // a draped standing figure: robe (rounded cone), mantle, head
  g.fillStyle = robe;
  g.beginPath();
  g.moveTo(x - h * 0.08, y - h * 0.78);
  g.quadraticCurveTo(x - h * 0.2, y - h * 0.3, x - h * 0.17 - r() * 0.04 * h, y);
  g.lineTo(x + h * 0.17, y);
  g.quadraticCurveTo(x + h * 0.2, y - h * 0.3, x + h * 0.08, y - h * 0.78);
  g.closePath(); g.fill();
  g.globalAlpha = 0.35; g.fillStyle = "#000"; g.beginPath(); g.moveTo(x + h * 0.02, y - h * 0.7); g.quadraticCurveTo(x + h * 0.15, y - h * 0.3, x + h * 0.15, y); g.lineTo(x + h * 0.04, y); g.closePath(); g.fill(); g.globalAlpha = 1;
  blob(g, x, y - h * 0.86, h * 0.075, h * 0.09, "#e2b48c");
  blob(g, x - h * 0.02, y - h * 0.9, h * 0.075, h * 0.05, r() < 0.5 ? "#3a2416" : "#7a5228");
};
const P: Painter[] = [
  // 0 portrait, dark ground
  (g, r) => {
    g.fillStyle = vgrad(g, 0, S, [[0, "#3a3020"], [1, "#16120c"]]); g.fillRect(0, 0, S, S);
    soft(g, S * 0.35, S * 0.3, S * 0.5, "#6a5a38", 0.5);
    const robe = ["#1c1a1a", "#3a1414", "#1a2430"][Math.floor(r() * 3)];
    g.fillStyle = robe; g.beginPath(); g.moveTo(S * 0.18, S); g.quadraticCurveTo(S * 0.22, S * 0.55, S * 0.5, S * 0.52); g.quadraticCurveTo(S * 0.78, S * 0.55, S * 0.82, S); g.fill();
    blob(g, S * 0.5, S * 0.56, S * 0.1, S * 0.035, "#e8e0cc");
    blob(g, S * 0.5, S * 0.38, S * 0.11, S * 0.14, "#d8a880");
    soft(g, S * 0.47, S * 0.35, S * 0.1, "#f0c8a0", 0.7);
    blob(g, S * 0.5, S * 0.25, S * 0.14, S * 0.07, r() < 0.5 ? "#1a1410" : "#4a2a18");
  },
  // 1 landscape with trees and a river
  (g, r) => {
    g.fillStyle = vgrad(g, 0, S * 0.62, [[0, "#6f8fa8"], [0.7, "#d8cfa8"], [1, "#e8d8b0"]]); g.fillRect(0, 0, S, S);
    for (let i = 0; i < 7; i++) blob(g, r() * S, S * (0.1 + r() * 0.3), S * (0.08 + r() * 0.1), S * (0.03 + r() * 0.03), "#f4ecd8", 0.6);
    g.fillStyle = "#8a9aa0"; g.beginPath(); g.moveTo(0, S * 0.6); for (let x = 0; x <= S; x += 32) g.lineTo(x, S * (0.55 - 0.05 * Math.sin(x / 70 + r()))); g.lineTo(S, S); g.lineTo(0, S); g.fill();
    g.fillStyle = vgrad(g, S * 0.6, S, [[0, "#6a6a3a"], [1, "#2e2a18"]]); g.fillRect(0, S * 0.62, S, S);
    g.fillStyle = "#c8d0c0"; g.beginPath(); g.moveTo(S * 0.4, S * 0.64); g.quadraticCurveTo(S * 0.6, S * 0.8, S * 0.45, S); g.lineTo(S * 0.62, S); g.quadraticCurveTo(S * 0.72, S * 0.8, S * 0.46, S * 0.64); g.fill();
    for (let i = 0; i < 14; i++) { const x = i < 7 ? r() * S * 0.3 : S * 0.7 + r() * S * 0.3; blob(g, x, S * (0.35 + r() * 0.25), S * (0.07 + r() * 0.06), S * (0.1 + r() * 0.08), r() < 0.5 ? "#2e3a1e" : "#3e4824", 0.95); }
  },
  // 2 group scene before arches
  (g, r) => {
    g.fillStyle = vgrad(g, 0, S, [[0, "#c8b080"], [0.6, "#8a6a44"], [1, "#3a2818"]]); g.fillRect(0, 0, S, S);
    g.fillStyle = "#a08a64"; for (let i = 0; i < 3; i++) { const x = S * (0.12 + i * 0.32); g.fillRect(x, S * 0.1, S * 0.07, S * 0.55); g.beginPath(); g.arc(x + S * 0.16, S * 0.28, S * 0.13, Math.PI, 0); g.lineTo(x + S * 0.29, S * 0.65); g.lineTo(x + S * 0.23, S * 0.65); g.lineTo(x + S * 0.23, S * 0.3); g.arc(x + S * 0.16, S * 0.3, S * 0.07, 0, Math.PI, true); g.lineTo(x + S * 0.09, S * 0.65); g.fill(); }
    g.fillStyle = "#3a2a1a"; g.fillRect(0, S * 0.65, S, S * 0.35);
    const robes = ["#8a2a1e", "#2a3e6a", "#c89a3a", "#4a5a2a", "#7a2a4a", "#e0d4b8"];
    for (let i = 0; i < 6; i++) figure(g, S * (0.12 + i * 0.155 + (r() - 0.5) * 0.04), S * (0.92 + (r() - 0.5) * 0.04), S * (0.5 + r() * 0.08), robes[(i + Math.floor(r() * 6)) % 6], r);
  },
  // 3 still life
  (g, r) => {
    g.fillStyle = vgrad(g, 0, S, [[0, "#2a2418"], [1, "#0e0c08"]]); g.fillRect(0, 0, S, S);
    g.fillStyle = "#4a3420"; g.fillRect(0, S * 0.66, S, S * 0.34);
    g.fillStyle = "#e8e0cc"; g.beginPath(); g.moveTo(S * 0.15, S * 0.66); g.lineTo(S * 0.7, S * 0.66); g.lineTo(S * 0.78, S * 0.95); g.lineTo(S * 0.1, S * 0.9); g.fill();
    blob(g, S * 0.66, S * 0.45, S * 0.09, S * 0.22, "#7a7a78"); soft(g, S * 0.63, S * 0.4, S * 0.08, "#d0d0cc", 0.6);
    const fr = ["#d8761e", "#b8281c", "#8aa030", "#e0b030", "#6a1a3a"];
    for (let i = 0; i < 7; i++) { const x = S * (0.22 + r() * 0.4), y = S * (0.6 + r() * 0.1), rr = S * (0.04 + r() * 0.03); blob(g, x, y, rr, rr, fr[i % 5]); soft(g, x - rr * 0.3, y - rr * 0.3, rr * 0.6, "#fff0d0", 0.5); }
  },
  // 4 seascape with a ship
  (g, r) => {
    g.fillStyle = vgrad(g, 0, S * 0.6, [[0, "#5a6a78"], [1, "#d8c8a0"]]); g.fillRect(0, 0, S, S);
    for (let i = 0; i < 6; i++) blob(g, r() * S, S * (0.15 + r() * 0.3), S * 0.14, S * 0.05, "#e8dcc0", 0.5);
    g.fillStyle = vgrad(g, S * 0.6, S, [[0, "#3a5248"], [1, "#16241e"]]); g.fillRect(0, S * 0.6, S, S * 0.4);
    for (let i = 0; i < 30; i++) blob(g, r() * S, S * (0.62 + r() * 0.36), S * 0.03, S * 0.005, "#c8d4c0", 0.5);
    const x = S * (0.35 + r() * 0.3);
    g.fillStyle = "#2a1a10"; g.beginPath(); g.moveTo(x - S * 0.14, S * 0.6); g.lineTo(x + S * 0.16, S * 0.6); g.lineTo(x + S * 0.11, S * 0.66); g.lineTo(x - S * 0.1, S * 0.66); g.fill();
    g.fillStyle = "#3a2a1a"; g.fillRect(x - S * 0.005, S * 0.25, S * 0.01, S * 0.35); g.fillRect(x + S * 0.07, S * 0.32, S * 0.008, S * 0.28);
    g.fillStyle = "#e8dcc0"; for (const [dx, y0, w, h] of [[0, 0.28, 0.1, 0.1], [0, 0.4, 0.12, 0.12], [0.075, 0.36, 0.08, 0.1], [0.075, 0.47, 0.09, 0.1]]) { g.beginPath(); g.moveTo(x + S * dx - S * w / 2, S * y0); g.quadraticCurveTo(x + S * dx, S * (y0 + 0.03), x + S * dx + S * w / 2, S * y0); g.lineTo(x + S * dx + S * w / 2 * 0.9, S * (y0 + h)); g.lineTo(x + S * dx - S * w / 2 * 0.9, S * (y0 + h)); g.fill(); }
  },
  // 5 madonna: blue mantle, red dress, child, soft sky
  (g, r) => {
    g.fillStyle = vgrad(g, 0, S, [[0, "#8a9aa8"], [0.5, "#c8b88a"], [1, "#4a3a22"]]); g.fillRect(0, 0, S, S);
    g.fillStyle = "#5a5a30"; g.beginPath(); g.moveTo(0, S * 0.7); g.quadraticCurveTo(S * 0.5, S * 0.6, S, S * 0.72); g.lineTo(S, S); g.lineTo(0, S); g.fill();
    g.fillStyle = "#8a2420"; g.beginPath(); g.moveTo(S * 0.38, S * 0.4); g.lineTo(S * 0.62, S * 0.4); g.lineTo(S * 0.7, S * 0.95); g.lineTo(S * 0.3, S * 0.95); g.fill();
    g.fillStyle = "#24386a"; g.beginPath(); g.moveTo(S * 0.5, S * 0.22); g.quadraticCurveTo(S * 0.28, S * 0.3, S * 0.22, S * 0.95); g.lineTo(S * 0.42, S * 0.95); g.quadraticCurveTo(S * 0.38, S * 0.5, S * 0.5, S * 0.32); g.quadraticCurveTo(S * 0.62, S * 0.5, S * 0.58, S * 0.95); g.lineTo(S * 0.78, S * 0.95); g.quadraticCurveTo(S * 0.72, S * 0.3, S * 0.5, S * 0.22); g.fill();
    blob(g, S * 0.5, S * 0.3, S * 0.07, S * 0.085, "#e4b892");
    blob(g, S * 0.46, S * 0.62, S * 0.08, S * 0.09, "#eac4a0"); blob(g, S * 0.45, S * 0.53, S * 0.05, S * 0.055, "#eac4a0");
    g.strokeStyle = "rgba(230,200,120,0.6)"; g.lineWidth = 3; g.beginPath(); g.arc(S * 0.5, S * 0.29, S * 0.1, 0, Math.PI * 2); g.stroke();
    void r;
  },
  // 6 classical ruins at sunset
  (g, r) => {
    g.fillStyle = vgrad(g, 0, S * 0.7, [[0, "#6a7a90"], [0.6, "#e8b878"], [1, "#f0d8a0"]]); g.fillRect(0, 0, S, S);
    g.fillStyle = vgrad(g, S * 0.7, S, [[0, "#6a5a3a"], [1, "#2a2216"]]); g.fillRect(0, S * 0.7, S, S * 0.3);
    g.fillStyle = "#b8a080";
    for (let i = 0; i < 5; i++) { const x = S * (0.2 + i * 0.13), h = S * (0.35 + (i % 2) * 0.1 - (i === 4 ? 0.15 : 0)); g.fillRect(x, S * 0.72 - h, S * 0.05, h); }
    g.fillRect(S * 0.17, S * 0.3, S * 0.45, S * 0.04);
    for (let i = 0; i < 5; i++) blob(g, r() * S, S * (0.68 + r() * 0.1), S * 0.06, S * 0.08, "#3a3a20", 0.9);
    figure(g, S * 0.78, S * 0.9, S * 0.22, "#8a2a1e", r);
  },
  // 7 hunt in a dark forest with a bright clearing
  (g, r) => {
    g.fillStyle = "#1e2214"; g.fillRect(0, 0, S, S);
    soft(g, S * 0.55, S * 0.45, S * 0.35, "#e8d8a0", 0.8);
    g.fillStyle = "#4a4a28"; g.fillRect(0, S * 0.72, S, S * 0.28);
    for (let i = 0; i < 10; i++) { const x = r() * S; g.fillStyle = "#14160c"; g.fillRect(x, 0, S * (0.02 + r() * 0.03), S * 0.75); blob(g, x, S * (0.1 + r() * 0.2), S * 0.15, S * 0.12, "#222a14", 0.9); }
    for (let i = 0; i < 4; i++) { const x = S * (0.25 + i * 0.15); blob(g, x, S * 0.78, S * 0.06, S * 0.03, "#5a3a22"); g.fillStyle = "#5a3a22"; g.fillRect(x - S * 0.04, S * 0.78, S * 0.01, S * 0.06); g.fillRect(x + S * 0.03, S * 0.78, S * 0.01, S * 0.06); blob(g, x + S * 0.06, S * 0.76, S * 0.02, S * 0.015, "#5a3a22"); }
    figure(g, S * 0.7, S * 0.85, S * 0.25, "#7a1e18", r);
  },
];
/** the 16-cell atlas: painter (i % 8) with a seeded variation, aged varnish, cracks, canvas weave */
export const paintingAtlas = () => canvasTex("paint-atlas", 4 * S, 4 * S, (g) => {
  for (let i = 0; i < 16; i++) {
    const r = rng(100 + i * 7);
    g.save(); g.translate((i % 4) * S, Math.floor(i / 4) * S);
    g.beginPath(); g.rect(0, 0, S, S); g.clip();
    P[(i + Math.floor(i / 8)) % 8](g, r);
    // painterly dabs: short strokes in the local tone (one read-back per cell)
    const id = g.getImageData((i % 4) * S, Math.floor(i / 4) * S, S, S).data;
    for (let k = 0; k < 1400; k++) {
      const x = r() * S, y = r() * S, o = (Math.floor(y) * S + Math.floor(x)) * 4, j = 0.88 + r() * 0.24;
      g.globalAlpha = 0.4; g.fillStyle = `rgb(${id[o] * j},${id[o + 1] * j},${id[o + 2] * j})`;
      g.beginPath(); g.ellipse(x, y, 4 + r() * 7, 1.5 + r() * 2, r() * Math.PI, 0, Math.PI * 2); g.fill();
    }
    g.globalAlpha = 1;
    // varnish: warm multiply + darker edges
    g.globalCompositeOperation = "multiply";
    g.fillStyle = "rgba(220,180,110,0.55)"; g.fillRect(0, 0, S, S);
    const vg = g.createRadialGradient(S / 2, S / 2, S * 0.25, S / 2, S / 2, S * 0.75);
    vg.addColorStop(0, "rgba(255,255,255,0)"); vg.addColorStop(1, "rgba(60,40,20,0.65)");
    g.fillStyle = vg; g.fillRect(0, 0, S, S);
    g.globalCompositeOperation = "source-over";
    // craquelure
    g.strokeStyle = "rgba(20,12,6,0.18)"; g.lineWidth = 0.7;
    for (let k = 0; k < 60; k++) { let x = r() * S, y = r() * S; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 5; j++) { x += (r() - 0.5) * 30; y += (r() - 0.5) * 30; g.lineTo(x, y); } g.stroke(); }
    g.restore();
  }
}, { wrap: false });
/** uv rect [u0, v0, u1, v1] for cell i cropped to aspect w / h (centre crop), optionally mirrored */
export function cellUV(i: number, w: number, h: number, flip = false): [number, number, number, number] {
  const cx = (i % 4) / 4, cy = 1 - (Math.floor(i / 4) + 1) / 4, a = w / h;
  let du = 0.25, dv = 0.25;
  if (a < 1) du *= a; else dv /= a;
  const u0 = cx + (0.25 - du) / 2, v0 = cy + (0.25 - dv) / 2, m = 0.004;
  return flip ? [u0 + du - m, v0 + m, u0 + m, v0 + dv - m] : [u0 + m, v0 + m, u0 + du - m, v0 + dv - m];
}

// ---------------------------------------------------------------- the hang (frames + canvases, one mesh per material)
export type Hung = {
  c: V3;               // centre of the canvas, ON the wall surface (frames stand out from there)
  yaw: number;         // wall facing: 0 = facing +z, PI/2 = facing +x, PI = facing -z, -PI/2 = facing -x
  w: number; h: number;
  cell: number; flip?: boolean;
  frame?: "gold" | "wood" | "black";
  life?: [number, number]; // visible while era in [in, out] (pop scale over 0.04); default always
};
const FRAME_COL = { gold: "#caa250", wood: "#4a3020", black: "#1e1a16" };
/** frames (gold / satin) + canvases with per-vertex centre and life (aPC, aLife) for the era pop */
export function hangGeos(list: Hung[], seed = 1) {
  const r = rng(seed);
  const golds: THREE.BufferGeometry[] = [], woods: THREE.BufferGeometry[] = [], canv: THREE.BufferGeometry[] = [];
  const life = (g: THREE.BufferGeometry, c: V3, l: [number, number]) => {
    const n = g.attributes.position.count, pc = new Float32Array(n * 3), lf = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { pc.set(c, i * 3); lf.set(l, i * 2); }
    g.setAttribute("aPC", new THREE.BufferAttribute(pc, 3)); g.setAttribute("aLife", new THREE.BufferAttribute(lf, 2));
    return g;
  };
  for (const p of list) {
    const k = new Kit(), size = Math.sqrt(p.w * p.h);
    const b = 0.07 + 0.045 * size, d = 0.06 + 0.035 * size, kind = p.frame ?? "gold";
    const fc = col(FRAME_COL[kind]).multiplyScalar(0.92 + r() * 0.16);
    if (kind === "gold") {
      k.add("gold", profileFrame(p.w + 2 * b, p.h + 2 * b, GILT_PROFILE(b, d)), fc);
      // corner and centre cartouches on bigger frames
      if (size > 0.9) for (const sx of [-1, 1]) for (const sy of [-1, 1]) k.sphere("gold", b * 0.3, [sx * (p.w / 2 + b * 0.55), sy * (p.h / 2 + b * 0.55), d * 0.95], fc, [1, 1, 0.5], 10);
      if (size > 1.4) for (const sy of [-1, 1]) k.sphere("gold", b * 0.34, [0, sy * (p.h / 2 + b * 0.55), d * 0.95], fc, [1.7, 0.8, 0.45], 10);
    } else {
      k.add("satin", profileFrame(p.w + 2 * b, p.h + 2 * b, WOOD_PROFILE(b, d)), fc);
      k.add("gold", profileFrame(p.w + 0.05, p.h + 0.05, [[0, d * 0.4, 1], [0.012, d * 0.45, 1.1], [0.025, d * 0.3, 0.8], [0.025, 0, 0.6]]), "#c8a050");
    }
    const m = xf([p.c[0], p.c[1], p.c[2]], [0, p.yaw, 0]);
    const built = k.build();
    const lf = p.life ?? [-1, 2];
    if (built.gold) golds.push(life(built.gold.applyMatrix4(m), p.c, lf));
    if (built.satin) woods.push(life(built.satin.applyMatrix4(m), p.c, lf));
    // canvas quad
    const q = new THREE.PlaneGeometry(p.w, p.h);
    const [u0, v0, u1, v1] = cellUV(p.cell, p.w, p.h, p.flip);
    const uv = q.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) < 0.5 ? u0 : u1, uv.getY(i) < 0.5 ? v0 : v1);
    q.translate(0, 0, 0.012); q.applyMatrix4(m);
    canv.push(life(q.toNonIndexed(), p.c, lf));
  }
  // mergeGeometries needs identical attribute sets per group (canvases have no colour, frames do)
  const merge = (gs: THREE.BufferGeometry[]) => (gs.length ? mergeGeometries(gs, false) : null);
  return { gold: merge(golds), wood: merge(woods), canvas: merge(canv) };
}

/** patch a material so vertices scale about aPC by the life window of uEra (pop in / out) */
export function eraPop<T extends THREE.Material>(m: T, u: { uEra: { value: number } }, tag: string, gilt = false): T {
  m.onBeforeCompile = (sh) => {
    if (gilt) goldPatch(sh);
    sh.uniforms.uEra = u.uEra;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", `#include <common>
      attribute vec3 aPC; attribute vec2 aLife; uniform float uEra;`).replace("#include <begin_vertex>", `#include <begin_vertex>
      {
        float sIn = smoothstep(aLife.x - 0.035, aLife.x, uEra), sOut = 1.0 - smoothstep(aLife.y, aLife.y + 0.035, uEra);
        float s = sIn * sOut;
        transformed = aPC + (transformed - aPC) * s;
      }`);
  };
  m.customProgramCacheKey = () => `lv-pop-${tag}`;
  return m;
}

/** a hang as meshes; `era` drives the pop (pictures whose life excludes the era are hidden) */
export const Hang: React.FC<{ list: Hung[]; era?: number; seed?: number; env?: EnvKind }> = ({ list, era = 0, seed = 1, env = "warm" }) => {
  const geos = useMemo(() => hangGeos(list, seed), [list, seed]);
  const atlas = paintingAtlas();
  const u = useMemo(() => ({ uEra: { value: 0 } }), []);
  const mats = useMemo(() => {
    const M = MATS(env);
    return {
      gold: eraPop((M.gold as THREE.MeshStandardMaterial).clone(), u, "gold", true),
      wood: eraPop((M.satin as THREE.MeshStandardMaterial).clone(), u, "wood"),
      canvas: eraPop(new THREE.MeshStandardMaterial({ map: atlas, roughness: 0.55, metalness: 0 }), u, "canvas"),
    };
  }, [atlas, u, env]);
  u.uEra.value = era;
  return (
    <group>
      {geos.gold ? <mesh geometry={geos.gold} material={mats.gold} castShadow receiveShadow frustumCulled={false} /> : null}
      {geos.wood ? <mesh geometry={geos.wood} material={mats.wood} castShadow receiveShadow frustumCulled={false} /> : null}
      {geos.canvas ? <mesh geometry={geos.canvas} material={mats.canvas} receiveShadow frustumCulled={false} /> : null}
    </group>
  );
};

// ---------------------------------------------------------------- the Mona Lisa
/** the real panel is 77 x 53 cm */
export const MONA_W = 0.53, MONA_H = 0.77;
const MONA_URL = "photos/mona_lisa_pd.jpg";
const texLoader = new THREE.TextureLoader();
/** the public-domain photo as a texture (holds the frame until loaded) */
export function useMonaTex(): THREE.Texture | null {
  return useAsset<THREE.Texture>(`tex:${MONA_URL}`, async () => {
    const t = await texLoader.loadAsync(staticFile(MONA_URL));
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return t;
  });
}
/** the 1911 frame (carved, dark gilt), the glass box and the wrap: geometry around a panel centred at the origin, front +z */
const monaKit = () => {
  // the carved frame of 1909 (walnut with gilt mouldings), ~11 cm wide
  const k = new Kit(), b = 0.11, d = 0.075, W = MONA_W, H = MONA_H;
  k.add("satin", profileFrame(W + 2 * b, H + 2 * b, [[0, 0, 0.6], [0, d * 0.6, 0.8], [b * 0.08, d, 1.1], [b * 0.2, d * 0.95, 1.0], [b * 0.32, d * 0.7, 0.75], [b * 0.62, d * 0.75, 0.9], [b * 0.72, d * 0.55, 0.7], [b * 0.72, d * 0.4, 0.7]]), "#5a3c22");
  const ib = b * 0.28;
  k.add("gold", profileFrame(W + 2 * ib + 0.01, H + 2 * ib + 0.01, [[0, d * 0.42, 0.8], [0.012, d * 0.62, 1.1], [0.026, d * 0.66, 1.15], [0.04, d * 0.5, 0.85], [0.05, d * 0.3, 0.7], [ib + 0.005, d * 0.2, 0.6], [ib + 0.005, 0, 0.5]]), "#c8a050");
  k.add("gold", profileFrame(W + 2 * b - 0.02, H + 2 * b - 0.02, [[0, d * 0.96, 1.0], [0.008, d * 1.04, 1.15], [0.02, d * 1.04, 1.1], [0.028, d * 0.95, 0.8]]), "#b8923e");
  k.box("satin", [W + 0.02, H + 0.02, 0.02], [0, 0, -0.012], "#5a4026");   // the poplar panel's edge, behind the paint
  return k.build();
};
const boxKit = () => {
  // 1911 protective glass box: a shallow wooden case, glass front (separate mesh), brass screws
  const k = new Kit(), W = MONA_W + 0.4, H = MONA_H + 0.42, D = 0.2, t = 0.045, c = "#2a1a10";
  k.box("matte", [W, t, D], [0, H / 2 - t / 2, D / 2 - 0.02], c, { r: 0.008 });
  k.box("matte", [W, t, D], [0, -H / 2 + t / 2, D / 2 - 0.02], c, { r: 0.008 });
  k.box("matte", [t, H, D], [W / 2 - t / 2, 0, D / 2 - 0.02], c, { r: 0.008 });
  k.box("matte", [t, H, D], [-W / 2 + t / 2, 0, D / 2 - 0.02], c, { r: 0.008 });
  k.box("matte", [W - 0.02, H - 0.02, 0.02], [0, 0, -0.03], "#5a4a3a");
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) k.cyl("brass", 0.012, 0.012, 0.01, [sx * (W / 2 - t / 2), sy * (H / 2 - t / 2), D - 0.015], "#c8a050", { rot: [Math.PI / 2, 0, 0], seg: 10 });
  return { geos: k.build(), W, H, D };
};
/** red cloth wrap: a puffy box around the panel; morph target 0 = the cloth opened flat under / behind it */
const clothGeo = () => {
  const g = new THREE.BoxGeometry(MONA_W + 0.12, MONA_H + 0.12, 0.1, 16, 20, 4);
  const p = g.attributes.position, open = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = cnoise(x * 9 + 3, y * 9, 2) - 0.5, n2 = cnoise(x * 23, y * 23 + z * 10, 5) - 0.5;
    p.setXYZ(i, x * (1 + 0.06 * n), y * (1 + 0.04 * n2), z * (1 + 0.5 * n) + 0.015 * n2);
    // open: the wrap folded back flat under the panel (it still fits the trunk), gentle folds
    const sx = z > 0 ? 1.05 : 1.0, sy = z > 0 ? 1.1 : 1.02;
    open.set([x * sx + 0.01 * n, y * sy + 0.01 * n2, -0.035 + 0.012 * Math.sin(x * 30 + y * 7) * (z > 0 ? 1 : 0.3)], i * 3);
  }
  g.morphAttributes.position = [new THREE.BufferAttribute(open, 3)];
  g.computeVertexNormals();
  return g;
};

export type MonaLisaProps = {
  at?: V3;              // panel centre
  yaw?: number;         // 0 = facing +z
  frame?: boolean;      // the 1911 frame (default true)
  glassBox?: number;    // 0..1 the 1911 glass box (scale in) — Peruggia left box and frame on the stairs
  cloth?: number;       // 0 = no cloth, (0..1] wrapped amount (1 = fully wrapped, small = opened flat)
  scale?: number;
  env?: EnvKind;
};
export const MonaLisa: React.FC<MonaLisaProps> = ({ at = [0, 0, 0], yaw = 0, frame = true, glassBox = 0, cloth = 0, scale = 1, env = "warm" }) => {
  const tex = useMonaTex();
  const parts = useMemo(() => kitMeshes(monaKit(), env), [env]);
  const box = useMemo(() => { const b = boxKit(); return { meshes: kitMeshes(b.geos, env), b }; }, [env]);
  const paint = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.42, metalness: 0, envMap: undefined }), []);
  const clothMesh = useMemo(() => {
    const m = new THREE.Mesh(clothGeo(), new THREE.MeshStandardMaterial({ color: "#8e2a22", roughness: 0.92 }));
    m.castShadow = true; m.receiveShadow = true;
    return m;
  }, []);
  if (tex && paint.map !== tex) { paint.map = tex; paint.needsUpdate = true; }
  if (clothMesh.morphTargetInfluences) clothMesh.morphTargetInfluences[0] = clamp(1 - cloth);
  return (
    <group position={at} rotation={[0, yaw, 0]} scale={scale}>
      <mesh material={paint} position={[0, 0, 0.016]} castShadow receiveShadow><planeGeometry args={[MONA_W, MONA_H]} /></mesh>
      {frame ? parts.map((m, i) => <primitive key={i} object={m} />) : <mesh position={[0, 0, -0.001]} castShadow receiveShadow><boxGeometry args={[MONA_W + 0.01, MONA_H + 0.01, 0.03]} /><meshStandardMaterial color="#5a4026" roughness={0.8} /></mesh>}
      {glassBox > 0.001 ? (
        <group scale={[1, 1, Math.max(0.001, glassBox)]} position={[0, 0, -0.02]}>
          {box.meshes.map((m, i) => <primitive key={i} object={m} />)}
          <mesh position={[0, 0, box.b.D - 0.03]} material={glassMat(env, 0.07)} renderOrder={5}><planeGeometry args={[box.b.W - 0.06, box.b.H - 0.06]} /></mesh>
        </group>
      ) : null}
      {cloth > 0.001 ? <primitive object={clothMesh} /> : null}
    </group>
  );
};

/** the four iron hooks (as in the August 1911 photo): two upper, two lower and wider. Positions are offsets from the
 *  painting centre on the wall plane (x right, y up). */
export const HOOKS: [number, number][] = [[-0.17, 0.36], [0.17, 0.36], [-0.3, -0.06], [0.3, -0.06]];
export function hooksKit(k: Kit, m: THREE.Matrix4) {
  for (const [x, y] of HOOKS) {
    const h = new Kit();
    h.cyl("iron", 0.03, 0.03, 0.014, [0, 0, 0.007], "#3a3430", { rot: [Math.PI / 2, 0, 0], seg: 14 });     // wall rose
    h.rod("iron", [0, 0, 0.01], [0, 0, 0.095], 0.011, "#4a4440");                                         // pin
    h.rod("iron", [0, -0.006, 0.095], [0, 0.05, 0.105], 0.0105, "#4a4440");                               // upturned tip
    h.sphere("iron", 0.012, [0, 0.05, 0.105], "#4a4440", 1, 10);
    k.merge(h, m.clone().multiply(xf([x, y, 0])));
  }
  return k;
}

// ---------------------------------------------------------------- label plaque (canvas text, DM Serif Display)
export const Plaque: React.FC<{ at: V3; yaw?: number; text: string; w?: number; h?: number; ink?: string; plate?: string }> = ({ at, yaw = 0, text, w = 0.34, h = 0.06, ink = "#2a1e10", plate = "#c8a858" }) => {
  const ok = useLvFont();
  const tex = useMemo(() => (ok ? canvasTex(`plaque-${text}-${ink}-${plate}`, 512, Math.round(512 * h / w), (g, W, H) => {
    g.fillStyle = plate; g.fillRect(0, 0, W, H);
    g.strokeStyle = "rgba(0,0,0,0.35)"; g.lineWidth = 4; g.strokeRect(6, 6, W - 12, H - 12);
    g.fillStyle = ink; g.textAlign = "center"; g.textBaseline = "middle";
    g.font = `${Math.round(H * 0.5)}px "${LV_FONT}"`;
    g.fillText(text, W / 2, H * 0.54, W * 0.9);
  }, { wrap: false }) : null), [ok, text, ink, plate, w, h]);
  const mats = useMemo(() => {
    const side = new THREE.MeshStandardMaterial({ color: plate, roughness: 0.4, metalness: 0.6 });
    const face = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45, metalness: 0.3 });
    return [side, side, side, side, face, side];
  }, [tex, plate]);
  return (
    <mesh position={at} rotation={[0, yaw, 0]} material={mats} receiveShadow>
      <boxGeometry args={[w, h, 0.008]} />
    </mesh>
  );
};
