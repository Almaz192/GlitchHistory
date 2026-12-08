// Hiroshima worlds (video 03, shots 3-6; owner: agent B) — shared kit: small maths, mesh helpers on top of the Louvre
// geometry Kit (world/louvre/kit.ts: vertex-coloured merged meshes, matte toy materials, box-projected textures), the
// painted canvas textures (wood planks, plaster, tiles, stone, the tanker drawing, the tear-off calendar pages, the
// document and the red seal) and the Hiroshima morning mood for <Sky>.
// Render-safety: geometry / textures / materials are built once per page (memo) or in useMemo; per-frame values are
// written during render only.
import React, { useMemo } from "react";
import * as THREE from "three";
import { Kit, kitMeshes, canvasTex, blotches, cnoise, rrect, memo, rng, V3 } from "../louvre/kit";
import type { MoodState } from "../moods";

export { Kit, kitMeshes, canvasTex, memo, rng };
export type { V3 };

// ---------------------------------------------------------------- maths
export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const ramp = (f: number, a: number, b: number) => clamp01((f - a) / (b - a));
export const sramp = (f: number, a: number, b: number) => { const t = ramp(f, a, b); return t * t * (3 - 2 * t); };
export const bump = (f: number, a: number, b: number, c: number, d: number) => sramp(f, a, b) * (1 - sramp(f, c, d));
export const mix3 = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const add3 = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const nrm3 = (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** meshes of a built Kit, created once per component instance */
export const KitMesh: React.FC<{ build: () => Kit; deps?: unknown[]; shadows?: [boolean, boolean]; position?: V3; rotation?: V3 }> = ({ build, deps = [], shadows = [true, true], position, rotation }) => {
  const meshes = useMemo(() => kitMeshes(build().build(), "warm", shadows), deps); // eslint-disable-line react-hooks/exhaustive-deps
  return <group position={position} rotation={rotation}>{meshes.map((m, i) => <primitive key={i} object={m} />)}</group>;
};

// ---------------------------------------------------------------- materials (module cache)
const MAT = new Map<string, THREE.Material>();
export const hmat = (key: string, make: () => THREE.Material) => {
  let m = MAT.get(key);
  if (!m) { m = make(); MAT.set(key, m); }
  return m;
};
export const std = (key: string, o: THREE.MeshStandardMaterialParameters) => hmat(key, () => new THREE.MeshStandardMaterial(o)) as THREE.MeshStandardMaterial;

// ---------------------------------------------------------------- textures
const grain = (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, seed: number, dark: string, n = 14) => {
  const r = rng(seed);
  g.strokeStyle = dark; g.lineWidth = 1;
  for (let i = 0; i < n; i++) {
    const yy = y + r() * h, a = 0.06 + r() * 0.1;
    g.globalAlpha = a; g.beginPath(); g.moveTo(x, yy);
    for (let s = 0; s <= 12; s++) g.lineTo(x + (s / 12) * w, yy + Math.sin(s * 0.9 + r() * 3) * 1.4);
    g.stroke();
  }
  g.globalAlpha = 1;
};
/** worn floor planks (horizontal boards; box-projected, 1 tile = 2 m) */
export const planksTex = () => canvasTex("hiro-planks", 512, 512, (g, W, H) => {
  const r = rng(11), n = 8;
  for (let i = 0; i < n; i++) {
    const y = (i / n) * H, c = 0.86 + r() * 0.2;
    g.fillStyle = `rgb(${Math.round(150 * c)},${Math.round(112 * c)},${Math.round(76 * c)})`;
    g.fillRect(0, y, W, H / n);
    grain(g, 0, y + 2, W, H / n - 4, 30 + i, "#3a2414", 10);
    g.fillStyle = "rgba(40,24,12,0.55)"; g.fillRect(0, y, W, 2);
    const cut = r() * W; g.fillRect(cut, y, 2, H / n);
  }
  blotches(g, W, H, 60, 3, ["#2a1a0e", "#c8a070"], 10, 40, 0.06);
});
/** plaster wall */
export const plasterTex = () => canvasTex("hiro-plaster", 256, 256, (g, W, H) => {
  g.fillStyle = "#eee5d2"; g.fillRect(0, 0, W, H);
  blotches(g, W, H, 90, 5, ["#d9cbb0", "#fbf5e8", "#cdbd9e"], 8, 40, 0.1);
});
/** dark cedar boards (house walls), vertical */
export const cedarTex = () => canvasTex("hiro-cedar", 256, 256, (g, W, H) => {
  const r = rng(21), n = 6;
  for (let i = 0; i < n; i++) {
    const x = (i / n) * W, c = 0.8 + r() * 0.3;
    g.fillStyle = `rgb(${Math.round(84 * c)},${Math.round(62 * c)},${Math.round(46 * c)})`; g.fillRect(x, 0, W / n, H);
    g.fillStyle = "rgba(20,12,8,0.6)"; g.fillRect(x, 0, 2, H);
  }
  g.save(); g.translate(W, 0); g.rotate(Math.PI / 2); grain(g, 0, 0, H, W, 9, "#1a100a", 30); g.restore();
});
/** grey roof tiles (kawara): rows of rounded tiles, box-projected on the roof slopes */
export const tileTex = () => canvasTex("hiro-tiles", 256, 256, (g, W, H) => {
  g.fillStyle = "#4b4f55"; g.fillRect(0, 0, W, H);
  const cols = 8, rows = 8;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const x = (i / cols) * W, y = (j / rows) * H, w = W / cols, h = H / rows;
    const gr = g.createLinearGradient(x, 0, x + w, 0);
    gr.addColorStop(0, "#2e3236"); gr.addColorStop(0.45, "#6a7078"); gr.addColorStop(1, "#33373c");
    g.fillStyle = gr; g.fillRect(x + 1, y, w - 2, h - 3);
    g.fillStyle = "rgba(20,22,26,0.7)"; g.fillRect(x, y + h - 3, w, 3);
  }
  blotches(g, W, H, 30, 8, ["#8a8a80", "#22262a"], 6, 24, 0.08);
});
/** stone blocks (embankment wall, quay) */
export const stoneTex = () => canvasTex("hiro-stone", 512, 256, (g, W, H) => {
  g.fillStyle = "#8e8a80"; g.fillRect(0, 0, W, H);
  const r = rng(31), rows = 4;
  for (let j = 0; j < rows; j++) {
    let x = -r() * 60;
    const y = (j / rows) * H, h = H / rows;
    while (x < W) {
      const w = 70 + r() * 70, c = 0.82 + r() * 0.3;
      g.fillStyle = `rgb(${Math.round(150 * c)},${Math.round(144 * c)},${Math.round(132 * c)})`;
      rrect(g, x + 2, y + 2, w - 4, h - 4, 6); g.fill();
      x += w;
    }
  }
  blotches(g, W, H, 80, 4, ["#5a5a50", "#b8b4a8", "#6a7060"], 8, 30, 0.1);
});
/** packed earth / gravel (the embankment path, the street) */
export const earthTex = () => canvasTex("hiro-earth", 512, 512, (g, W, H) => {
  g.fillStyle = "#b8a585"; g.fillRect(0, 0, W, H);
  blotches(g, W, H, 140, 6, ["#9c8a6a", "#cdbd9c", "#8a7a5c"], 10, 60, 0.12);
  const r = rng(41);
  for (let i = 0; i < 2600; i++) { const c = 110 + r() * 90; g.fillStyle = `rgba(${c},${c - 10},${c - 30},0.55)`; g.fillRect(r() * W, r() * H, 1 + r() * 2.2, 1 + r() * 2.2); }
});

/** paper with a ship drawing (pencil / ink lines): "tanker" = side profile + plan, "body" = hull sections */
export const drawingTex = (kind: "tanker" | "body") => canvasTex(`hiro-draw-${kind}`, 1024, 640, (g, W, H) => {
  g.fillStyle = "#f2eddd"; g.fillRect(0, 0, W, H);
  blotches(g, W, H, 40, 13, ["#e2d9c0", "#fffaf0"], 20, 80, 0.12);
  g.strokeStyle = "#2c3a52"; g.lineWidth = 3; g.strokeRect(18, 18, W - 36, H - 36);
  g.lineWidth = 1.5; g.strokeRect(28, 28, W - 56, H - 56);
  // title block (scribbles, no readable text)
  g.strokeRect(W - 300, H - 150, 272, 122);
  for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(W - 300, H - 150 + i * 30); g.lineTo(W - 28, H - 150 + i * 30); g.stroke(); }
  const r = rng(kind === "tanker" ? 51 : 52);
  g.lineWidth = 2;
  for (let i = 0; i < 4; i++) { g.beginPath(); let x = W - 285; const y = H - 135 + i * 30; g.moveTo(x, y); while (x < W - 60) { x += 6 + r() * 10; g.lineTo(x, y + (r() - 0.5) * 5); } g.stroke(); }
  g.strokeStyle = "#24324a";
  if (kind === "tanker") {
    // side profile: long low hull, raised forecastle, midship bridge, aft deckhouse + funnel
    const x0 = 90, x1 = W - 90, deck = 190, keel = 300, wl = 262;
    g.lineWidth = 3.2; g.beginPath();
    g.moveTo(x0 + 30, keel); g.lineTo(x1 - 60, keel); g.quadraticCurveTo(x1 - 10, keel - 20, x1, deck - 26);
    g.lineTo(x1 - 120, deck - 26); g.lineTo(x1 - 120, deck); g.lineTo(x0 + 80, deck); g.lineTo(x0 + 80, deck - 22); g.lineTo(x0, deck - 22);
    g.quadraticCurveTo(x0 + 6, keel - 10, x0 + 30, keel); g.stroke();
    g.lineWidth = 1.4; g.setLineDash([10, 6]); g.beginPath(); g.moveTo(x0 + 10, wl); g.lineTo(x1 - 4, wl); g.stroke(); g.setLineDash([]);
    g.lineWidth = 2.4; g.strokeRect(x0 + (x1 - x0) * 0.47, deck - 70, 70, 70);    // bridge
    g.strokeRect(x0 + (x1 - x0) * 0.49, deck - 96, 40, 26);
    g.strokeRect(x0 + 90, deck - 64, 120, 64);                                    // aft house
    g.beginPath(); g.moveTo(x0 + 130, deck - 64); g.lineTo(x0 + 120, deck - 120); g.lineTo(x0 + 165, deck - 120); g.lineTo(x0 + 170, deck - 64); g.stroke(); // funnel
    // tank bulkheads + frame stations
    g.lineWidth = 1.2;
    for (let i = 0; i <= 18; i++) { const x = x0 + 230 + i * ((x1 - x0 - 380) / 18); g.beginPath(); g.moveTo(x, deck); g.lineTo(x, keel); g.stroke(); }
    // plan view below
    const py = 430;
    g.lineWidth = 3; g.beginPath(); g.moveTo(x0, py); g.lineTo(x1 - 120, py - 60); g.quadraticCurveTo(x1 - 10, py, x1 - 120, py + 60); g.lineTo(x0, py + 60 - 120 + 120); g.lineTo(x0, py - 0); g.stroke();
    g.beginPath(); g.moveTo(x0, py - 60); g.lineTo(x1 - 120, py - 60); g.moveTo(x0, py + 60); g.lineTo(x1 - 120, py + 60); g.moveTo(x0, py - 60); g.lineTo(x0, py + 60); g.stroke();
    g.lineWidth = 1.2; g.beginPath(); g.moveTo(x0, py); g.lineTo(x1 - 20, py); g.stroke();
    for (let i = 0; i < 9; i++) { const x = x0 + 230 + i * 70; g.strokeRect(x, py - 52, 60, 104); }
    // dimension line
    g.beginPath(); g.moveTo(x0, keel + 40); g.lineTo(x1, keel + 40); g.stroke();
    for (const x of [x0, x1]) { g.beginPath(); g.moveTo(x, keel + 30); g.lineTo(x, keel + 50); g.stroke(); }
  } else {
    // body plan: half sections fore (right) and aft (left) around a centre line
    const cx = W * 0.42, base = 470, top = 150;
    g.lineWidth = 1.4; g.beginPath(); g.moveTo(cx, top - 20); g.lineTo(cx, base + 20); g.stroke();
    for (let i = 0; i < 6; i++) { const y = base - i * 60; g.beginPath(); g.moveTo(cx - 260, y); g.lineTo(cx + 260, y); g.stroke(); }
    g.lineWidth = 2.6;
    for (let i = 0; i < 7; i++) {
      const w = 240 - i * 28, s = i % 2 ? 1 : -1;
      g.beginPath(); g.moveTo(cx, base); g.bezierCurveTo(cx + s * w * 0.9, base, cx + s * w, base - 40, cx + s * w, top); g.stroke();
    }
    g.lineWidth = 2; g.strokeRect(W * 0.72, 120, 200, 240);
    for (let i = 0; i < 8; i++) { g.beginPath(); g.moveTo(W * 0.72 + 12, 140 + i * 28); g.lineTo(W * 0.72 + 70 + r() * 110, 140 + i * 28); g.stroke(); }
  }
}, { wrap: false });

/** CJK-capable font stack (Windows system fonts) for the calendar */
const JP = "'Yu Gothic', 'Meiryo', 'MS Gothic', 'MS PGothic', sans-serif";
/** a tear-off calendar page: day `d`, Sunday pages red */
export const calPageTex = (d: number) => canvasTex(`hiro-cal-${d}`, 256, 320, (g, W, H) => {
  const red = d === 5;
  g.fillStyle = "#f7f2e6"; g.fillRect(0, 0, W, H);
  const ink = red ? "#c22a24" : "#1d2230";
  g.fillStyle = ink; g.textAlign = "center"; g.textBaseline = "middle";
  g.font = `bold 46px ${JP}`; g.fillText("8月", W / 2, 44);
  g.fillRect(28, 80, W - 56, 3);
  g.font = `bold 190px Georgia, 'Times New Roman', serif`; g.fillText(String(d), W / 2, 188);
  g.font = `bold 34px ${JP}`; g.fillText(red ? "日曜日" : "月曜日", W / 2, 290);
  g.strokeStyle = "rgba(0,0,0,0.12)"; g.lineWidth = 2; g.strokeRect(1, 1, W - 2, H - 2);
}, { wrap: false });

/** an official form: scribbled lines (no readable text) and a signature line with the stamp guide circle (right) */
export const docTex = () => canvasTex("hiro-doc", 512, 704, (g, W, H) => {
  g.fillStyle = "#f6f1e2"; g.fillRect(0, 0, W, H);
  blotches(g, W, H, 20, 61, ["#e8dfc8"], 30, 90, 0.15);
  const r = rng(62);
  g.strokeStyle = "#3a3a44"; g.lineWidth = 3;
  // title scribble
  g.beginPath(); let x = 150; g.moveTo(x, 70); while (x < 360) { x += 10 + r() * 14; g.lineTo(x, 70 + (r() - 0.5) * 8); } g.stroke();
  g.lineWidth = 1.6; g.strokeRect(40, 110, W - 80, 380);
  for (let i = 1; i < 8; i++) { g.beginPath(); g.moveTo(40, 110 + i * 47.5); g.lineTo(W - 40, 110 + i * 47.5); g.stroke(); }
  g.beginPath(); g.moveTo(160, 110); g.lineTo(160, 490); g.stroke();
  g.lineWidth = 2;
  for (let i = 0; i < 8; i++) for (const [a, b] of [[55, 145], [175, W - 60]]) {
    const y = 134 + i * 47.5; let xx = a; g.beginPath(); g.moveTo(xx, y);
    const end = a + (b - a) * (0.5 + r() * 0.5);
    while (xx < end) { xx += 5 + r() * 9; g.lineTo(xx, y + (r() - 0.5) * 6); } g.stroke();
  }
  // signature line + stamp guide
  g.lineWidth = 2.4; g.beginPath(); g.moveTo(180, 600); g.lineTo(W - 50, 600); g.stroke();
  g.beginPath(); x = 190; g.moveTo(x, 585); while (x < 300) { x += 6 + r() * 9; g.lineTo(x, 585 + (r() - 0.5) * 6); } g.stroke();
  g.setLineDash([5, 5]); g.lineWidth = 1.8; g.strokeStyle = "#9a3a34";
  g.beginPath(); g.arc(SEAL_UV[0] * W, (1 - SEAL_UV[1]) * H, 44, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
}, { wrap: false });
/** where the seal lands on the document (uv, 0..1 from the bottom-left) */
export const SEAL_UV: [number, number] = [0.78, 0.165];
/** the red seal imprint: a ring and abstract seal-script strokes (deliberately not a readable name) */
export const sealTex = () => canvasTex("hiro-seal", 256, 256, (g, W, H) => {
  g.clearRect(0, 0, W, H);
  const red = "rgba(196,30,36,0.92)";
  g.strokeStyle = red; g.fillStyle = red; g.lineCap = "round";
  g.lineWidth = 14; g.beginPath(); g.arc(W / 2, H / 2, 108, 0, Math.PI * 2); g.stroke();
  g.lineWidth = 11; g.lineJoin = "round";
  // seal-script-like maze strokes (two square spirals and a stepped bar): reads as "a seal", never as a name
  const P: [number, number][][] = [
    [[74, 76], [122, 76], [122, 120], [88, 120], [88, 96], [108, 96]],
    [[74, 148], [74, 190], [122, 190], [122, 148], [98, 148], [98, 170]],
    [[142, 70], [142, 132], [184, 132], [184, 92], [162, 92], [162, 112]],
    [[136, 156], [192, 156], [192, 190], [150, 190]],
  ];
  for (const path of P) { g.beginPath(); path.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); }
  // ink texture: speckle holes
  g.globalCompositeOperation = "destination-out";
  const r = rng(71);
  for (let i = 0; i < 500; i++) { g.globalAlpha = 0.2 + r() * 0.5; g.beginPath(); g.arc(r() * W, r() * H, 0.6 + r() * 2.2, 0, Math.PI * 2); g.fill(); }
  g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
}, { wrap: false });

/** soft dust puff sprite (alpha), shared by the shock wave and the haze */
export const puffTex = () => canvasTex("hiro-puff", 128, 128, (g, W, H) => {
  const img = g.createImageData(W, H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const u = (i / (W - 1)) * 2 - 1, v = (j / (H - 1)) * 2 - 1, d = Math.hypot(u, v);
    const n = cnoise(u * 3 + 5, v * 3 + 2, 3) * 0.6 + cnoise(u * 7, v * 7, 9) * 0.4;
    const a = Math.max(0, Math.min(1, (1 - d) * 1.6 - 0.15 + (n - 0.5) * 0.9));
    const k = (j * W + i) * 4;
    img.data[k] = 255; img.data[k + 1] = 255; img.data[k + 2] = 255; img.data[k + 3] = Math.round(a * a * 255);
  }
  g.putImageData(img, 0, 0);
}, { wrap: false });

// ---------------------------------------------------------------- the Hiroshima morning (Sky mood)
const N = (x: number, y: number, z: number): V3 => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; };
/** the morning sun (world direction toward it) for the riverside: from the river side, a little to +x */
export const HIRO_SUN: V3 = N(0.15, 0.62, -0.77);
/** toward the blast, from the hero's place on the embankment (3 km away): across the river and toward the station
 *  (-x), i.e. behind-left of him as he walks back toward the shipyard (+x) — his LEFT side takes the flash */
export const BLAST_DIR: V3 = N(-0.52, 0.32, -0.85);     // ~18 deg up: the glare clears the far-bank roofs
const WATER = { deep: "#2a4a52", mid: "#3c6670", lagoon: "#4a7a80", shallow: "#7aa0a0", foam: "#f4efe4", glint: 0.8 };
export const HIRO_MORNING: MoodState = {
  sunDir: HIRO_SUN, sunCol: "#fff0d8", sunI: 2.7, hemiSky: "#c6d8ea", hemiGround: "#9a8a6e", hemiI: 1.15,
  fog: "#d8dfe2", fogNear: 60, fogFar: 1900, zenith: "#7eaedc", horizon: "#f0eadc", haze: "#dfe3e0", glow: "#fff2d6", glowI: 0.35,
  disc: "sun", discI: 7, stars: 0, water: WATER, leafLift: 0.4,
};
/** the sky the moment of the flash: warm cream everywhere (never pure white: the grade keeps it readable) */
export const HIRO_FLASH: MoodState = {
  ...HIRO_MORNING, sunDir: BLAST_DIR, sunCol: "#fff6e6", hemiSky: "#fff1dc", hemiGround: "#e8d2b0", hemiI: 1.3,
  // the sky a lifted warm cream, brightest toward the blast (glow + the river's <Glare>), so the light has a place
  fog: "#e6d6ba", zenith: "#d6c6aa", horizon: "#eedcbc", haze: "#eadbc0", glow: "#fff6e4", glowI: 3.2, disc: "none", discI: 0,
};
/** after the blast: brown dust in the air, the sun a dim disc */
export const HIRO_DUST: MoodState = {
  ...HIRO_MORNING, sunCol: "#f0c890", sunI: 1.6, hemiSky: "#c8b498", hemiGround: "#7a6448", hemiI: 1.05,
  fog: "#b8a080", fogNear: 4, fogFar: 140, zenith: "#a8a090", horizon: "#c8ae88", haze: "#bca482", glow: "#f0c080", glowI: 0.6, discI: 2.2,
};
