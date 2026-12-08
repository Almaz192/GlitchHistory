// Video 02 v2 — part B painted backdrops (owner of this file: the shotsB agent). Canvas-painted layers for 2.5D views
// (no downloads): the Alps passing a train window (three tileable strips scrolled at different speeds) and the view of
// Florence from the hotel window (sky + hills / the Duomo, the campanile and the Palazzo Vecchio tower over the roofs /
// near roofs), each a separate layer placed at its own depth so the camera's move gives parallax.
// Florence itself is the real photochrom (public domain, c.1897, LoC / Wikimedia; assets/LICENSES.md), cropped above the
// Piazzale gardens (no catalogue number) into app/public/photos/florence_1897.jpg; the painted Florence layers below are
// kept only as a fallback.
import * as THREE from "three";
import { memo } from "../../world/util";

export const FLORENCE_PHOTO = "photos/florence_1897.jpg";

const R = (seed: number) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
function tex(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, repeatX = false) {
  return memo(`b2paint:${key}`, () => {
    const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
    draw(cv.getContext("2d")!, w, h);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    if (repeatX) t.wrapS = THREE.RepeatWrapping;
    return t;
  });
}
/** periodic ridge height 0..1 at u in [0,1) (integer harmonics: tiles seamlessly) */
const ridge = (u: number, seed: number, harm: [number, number][]) => {
  let v = 0, a = 0;
  harm.forEach(([k, amp], i) => { v += amp * Math.sin(2 * Math.PI * k * u + seed * (i + 1) * 1.7); a += amp; });
  return 0.5 + 0.5 * (v / a);
};
const pine = (g: CanvasRenderingContext2D, x: number, base: number, h: number, col: string, snow = 0) => {
  const w = h * 0.42;
  g.fillStyle = col;
  for (let i = 0; i < 3; i++) {
    const y0 = base - h * (0.18 + i * 0.27), ww = w * (1 - i * 0.24);
    g.beginPath(); g.moveTo(x, y0 - h * 0.42); g.lineTo(x + ww / 2, y0); g.lineTo(x - ww / 2, y0); g.closePath(); g.fill();
    if (snow > 0) { g.fillStyle = `rgba(240,244,250,${snow})`; g.beginPath(); g.moveTo(x, y0 - h * 0.42); g.lineTo(x + ww * 0.18, y0 - h * 0.26); g.lineTo(x - ww * 0.18, y0 - h * 0.26); g.closePath(); g.fill(); g.fillStyle = col; }
  }
  g.fillRect(x - h * 0.03, base - h * 0.2, h * 0.06, h * 0.2);
};

// ================================================================ the Alps passing a train window (tileable in x)
/** far: sky + snowy peaks (opaque) */
export const alpsFar = () => tex("alpsFar", 2048, 768, (g, W, H) => {
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, "#6f9fd6"); sky.addColorStop(0.55, "#b9d3ee"); sky.addColorStop(1, "#e9eef2");
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  const r = R(3);
  for (let i = 0; i < 9; i++) { const x = r() * W, y = 60 + r() * 140, s = 60 + r() * 90; g.fillStyle = "rgba(255,255,255,0.55)"; for (let k = 0; k < 5; k++) { g.beginPath(); g.ellipse(x + (k - 2) * s * 0.45, y + Math.sin(k) * 8, s * 0.5, s * 0.22, 0, 0, Math.PI * 2); g.fill(); } }
  // two ranges of peaks: the far one paler
  for (const [base, amp, col, snowCol, seed] of [[0.62, 0.34, "#8d9db4", "#eef2f8", 2], [0.8, 0.36, "#6f7f92", "#f6f8fb", 5]] as [number, number, string, string, number][]) {
    const top = (x: number) => H * (base - amp * Math.pow(ridge(x / W, seed, [[2, 1], [5, 0.55], [11, 0.3], [23, 0.14]]), 1.6));
    g.fillStyle = col; g.beginPath(); g.moveTo(0, H);
    for (let x = 0; x <= W; x += 4) g.lineTo(x, top(x));
    g.lineTo(W, H); g.closePath(); g.fill();
    // snow caps: the band just under the crest, ragged
    g.fillStyle = snowCol; g.beginPath();
    for (let x = 0; x <= W; x += 4) g.lineTo(x, top(x) - 1);
    for (let x = W; x >= 0; x -= 4) g.lineTo(x, top(x) + H * (0.05 + 0.06 * ridge(x / W, seed + 9, [[17, 1], [31, 0.6]])) * (top(x) < H * (base - amp * 0.35) ? 1 : 0.2));
    g.closePath(); g.fill();
    // shaded flanks (light from the left)
    for (let x = 0; x < W; x += 3) { const d = top(x + 3) - top(x); if (d > 0) { g.fillStyle = `rgba(40,50,70,${Math.min(0.22, d * 0.05)})`; g.fillRect(x, top(x), 3, H - top(x)); } }
  }
}, true);
/** mid: forested slopes with snowy pines (transparent above) */
export const alpsMid = () => tex("alpsMid", 2048, 512, (g, W, H) => {
  const top = (x: number) => H * (0.3 + 0.32 * ridge(x / W, 7, [[3, 1], [7, 0.5], [13, 0.25]]));
  g.fillStyle = "#4f6a52"; g.beginPath(); g.moveTo(0, H);
  for (let x = 0; x <= W; x += 4) g.lineTo(x, top(x));
  g.lineTo(W, H); g.closePath(); g.fill();
  g.fillStyle = "rgba(236,240,246,0.85)";   // snowy meadows
  for (let x = 0; x <= W; x += 4) { const t = top(x); g.fillRect(x, t, 4, (H - t) * 0.22 * ridge(x / W, 3, [[9, 1], [19, 0.5]])); }
  const r = R(11);
  for (let i = 0; i < 520; i++) { const x = r() * W, t = top(x), y = t + 10 + r() * (H - t); pine(g, x, y, 26 + r() * 34, r() < 0.5 ? "#2f4a37" : "#365440", 0.6); }
}, true);
/** near: big dark pines and telegraph poles flicking past (transparent) */
export const alpsNear = () => tex("alpsNear", 2048, 512, (g, W, H) => {
  const r = R(21);
  for (let i = 0; i < 26; i++) { const x = r() * W; pine(g, x, H + 10, 220 + r() * 220, "#22362a", 0.35); }
  g.fillStyle = "#3a2c22";
  for (const x of [300, 1324]) { g.fillRect(x, 40, 14, H); g.fillRect(x - 40, 70, 94, 10); g.fillRect(x - 30, 120, 74, 8); }
  g.strokeStyle = "rgba(40,30,24,0.8)"; g.lineWidth = 2;
  for (const y of [74, 124]) { g.beginPath(); g.moveTo(0, y + 30); g.quadraticCurveTo(W * 0.25, y + 70, 307, y); g.quadraticCurveTo(W * 0.5, y + 70, 1331, y); g.quadraticCurveTo(W * 0.85, y + 70, W, y + 30); g.stroke(); }
}, true);

// ================================================================ Florence from the hotel window (c. 1913, late afternoon)
/** far: sky, warm haze, the hills of Fiesole */
export const florenceFar = () => tex("floFar", 2048, 1024, (g, W, H) => {
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, "#7da6d6"); sky.addColorStop(0.45, "#c6d6e6"); sky.addColorStop(0.72, "#f3dcb8"); sky.addColorStop(1, "#f6d2a4");
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  const r = R(4);
  for (let i = 0; i < 7; i++) {
    const x = r() * W, y = 90 + r() * 260, s = 90 + r() * 140;
    for (let k = 0; k < 6; k++) { g.fillStyle = `rgba(255,${236 + (k % 2) * 10},${214 + (k % 3) * 12},0.42)`; g.beginPath(); g.ellipse(x + (k - 2.5) * s * 0.4, y + Math.sin(k * 1.7) * 14, s * 0.55, s * 0.2, 0, 0, Math.PI * 2); g.fill(); }
  }
  for (const [base, amp, col, seed] of [[0.7, 0.12, "#a8b4b8", 3], [0.79, 0.1, "#8f9e8c", 8]] as [number, number, string, number][]) {
    g.fillStyle = col; g.beginPath(); g.moveTo(0, H);
    for (let x = 0; x <= W; x += 4) g.lineTo(x, H * (base - amp * ridge(x / W, seed, [[1, 1], [3, 0.5], [7, 0.25]])));
    g.lineTo(W, H); g.closePath(); g.fill();
  }
  // villas and cypresses on the hills
  for (let i = 0; i < 40; i++) { const x = r() * W, y = H * (0.74 + r() * 0.12); g.fillStyle = "#e6d2ae"; g.fillRect(x, y, 10, 7); g.fillStyle = "#b8643e"; g.fillRect(x - 1, y - 3, 12, 3); g.fillStyle = "#4e5e44"; g.fillRect(x + 14, y - 12, 4, 19); }
});
/** a terracotta roof row (helper): houses from x0 to x1 standing on `base`, heights h0..h1 */
function roofRow(g: CanvasRenderingContext2D, r: () => number, x0: number, x1: number, base: number, h0: number, h1: number, scale: number, haze: number) {
  const walls = ["#e2c494", "#d8b282", "#e8d2a8", "#cf9e72", "#e0b890", "#d4a878", "#ead8b6"];
  let x = x0;
  while (x < x1) {
    const w = (60 + r() * 90) * scale, h = h0 + r() * (h1 - h0), top = base - h;
    g.fillStyle = walls[Math.floor(r() * walls.length)]; g.fillRect(x, top, w, h + 4);
    // windows with green shutters
    const rows = Math.max(1, Math.floor(h / (34 * scale))), cols = Math.max(1, Math.floor(w / (26 * scale)));
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
      const wx = x + (j + 0.5) * (w / cols) - 4 * scale, wy = top + 14 * scale + i * 34 * scale;
      if (wy > base - 12 * scale) continue;
      g.fillStyle = r() < 0.4 ? "#4f6a4e" : "#3a3430"; g.fillRect(wx, wy, 8 * scale, 13 * scale);
    }
    // the roof: a low hipped terracotta cap with a dark eave
    const rh = (10 + r() * 10) * scale;
    g.fillStyle = r() < 0.5 ? "#b8603c" : "#a8563a"; g.beginPath(); g.moveTo(x - 4 * scale, top + 2); g.lineTo(x + w * 0.2, top - rh); g.lineTo(x + w * 0.8, top - rh); g.lineTo(x + w + 4 * scale, top + 2); g.closePath(); g.fill();
    g.fillStyle = "rgba(60,30,20,0.45)"; g.fillRect(x - 4 * scale, top + 1, w + 8 * scale, 3 * scale);
    g.strokeStyle = "rgba(90,40,25,0.35)"; g.lineWidth = 1;
    for (let k = 0; k < w; k += 6 * scale) { g.beginPath(); g.moveTo(x + k, top); g.lineTo(x + k + 3 * scale, top - rh + 2); g.stroke(); }
    if (r() < 0.25) { g.fillStyle = "#9a5a40"; g.fillRect(x + w * 0.3, top - rh - 12 * scale, 8 * scale, 14 * scale); }
    x += w + r() * 4 * scale;
  }
  if (haze > 0) { g.fillStyle = `rgba(246,224,196,${haze})`; g.fillRect(x0, base - h1 - 40 * scale, x1 - x0, h1 + 44 * scale); }
}
/** mid: the skyline — the Duomo's ribbed dome, Giotto's campanile, the Palazzo Vecchio tower, over a sea of roofs */
export const florenceMid = () => tex("floMid", 2048, 1024, (g, W, H) => {
  const r = R(7), base = H * 0.78;
  // Palazzo Vecchio: block + tall crenellated tower (left)
  const pv = W * 0.2;
  g.fillStyle = "#d9c08e"; g.fillRect(pv - 70, base - 190, 150, 190);
  g.fillStyle = "#cdb07c"; g.fillRect(pv - 12, base - 430, 40, 250);
  g.fillStyle = "#d9c08e"; g.fillRect(pv - 22, base - 470, 60, 44);
  for (let i = 0; i < 6; i++) { g.fillStyle = "#c8aa76"; g.fillRect(pv - 22 + i * 10, base - 480, 6, 12); g.fillRect(pv - 70 + i * 25, base - 200, 12, 12); }
  g.fillStyle = "#cdb07c"; g.fillRect(pv - 6, base - 520, 28, 52); g.fillStyle = "#b8643e"; g.beginPath(); g.moveTo(pv - 10, base - 520); g.lineTo(pv + 8, base - 556); g.lineTo(pv + 26, base - 520); g.fill();
  g.fillStyle = "#3a3430"; g.fillRect(pv + 2, base - 445, 10, 18);
  // the cathedral: nave, drum, dome with white ribs, lantern
  const dc = W * 0.52, dr = 150;
  g.fillStyle = "#e6dcc6"; g.fillRect(dc - 330, base - 150, 660, 150);
  g.fillStyle = "#b45e3c"; g.beginPath(); g.moveTo(dc - 340, base - 150); g.lineTo(dc, base - 205); g.lineTo(dc + 340, base - 150); g.fill();
  g.fillStyle = "#e9e0cc"; g.fillRect(dc - dr * 0.95, base - 300, dr * 1.9, 130);
  for (let i = 0; i < 7; i++) { g.fillStyle = "#4e6a58"; g.fillRect(dc - dr * 0.8 + i * dr * 0.26, base - 280, 7, 70); g.fillStyle = "#3a3430"; g.beginPath(); g.arc(dc - dr * 0.8 + i * dr * 0.26 + 3, base - 240, 9, 0, Math.PI * 2); g.fill(); }
  const domeY = base - 300;
  const dg = g.createLinearGradient(dc - dr, 0, dc + dr, 0);
  dg.addColorStop(0, "#d27a50"); dg.addColorStop(0.45, "#c46a44"); dg.addColorStop(1, "#8e4a30");
  g.fillStyle = dg; g.beginPath(); g.moveTo(dc - dr, domeY);
  g.bezierCurveTo(dc - dr, domeY - dr * 1.05, dc - dr * 0.25, domeY - dr * 1.32, dc, domeY - dr * 1.42);
  g.bezierCurveTo(dc + dr * 0.25, domeY - dr * 1.32, dc + dr, domeY - dr * 1.05, dc + dr, domeY); g.closePath(); g.fill();
  g.strokeStyle = "#f2eadb"; g.lineWidth = 6;
  for (const k of [-0.62, -0.2, 0.2, 0.62]) { g.beginPath(); g.moveTo(dc + k * dr * 1.55, domeY); g.quadraticCurveTo(dc + k * dr * 1.2, domeY - dr * 1.1, dc + k * dr * 0.15, domeY - dr * 1.38); g.stroke(); }
  g.lineWidth = 3; g.strokeStyle = "rgba(242,234,219,0.6)"; g.beginPath(); g.moveTo(dc - dr, domeY); g.lineTo(dc + dr, domeY); g.stroke();
  g.fillStyle = "#eee6d4"; g.fillRect(dc - 22, domeY - dr * 1.42 - 60, 44, 62);
  g.fillStyle = "#8a6a4a"; g.beginPath(); g.moveTo(dc - 26, domeY - dr * 1.42 - 60); g.lineTo(dc, domeY - dr * 1.42 - 110); g.lineTo(dc + 26, domeY - dr * 1.42 - 60); g.fill();
  g.fillStyle = "#c9a24a"; g.beginPath(); g.arc(dc, domeY - dr * 1.42 - 114, 7, 0, Math.PI * 2); g.fill();
  // Giotto's campanile: tall, white with green and pink panels
  const cx = dc + 250;
  g.fillStyle = "#efe8da"; g.fillRect(cx - 34, base - 520, 68, 520);
  for (let i = 0; i < 6; i++) { const y = base - 500 + i * 84; g.fillStyle = "#5f8a6c"; g.fillRect(cx - 34, y, 68, 5); g.fillStyle = "#d89a8c"; g.fillRect(cx - 26, y + 14, 52, 6); g.fillStyle = "#3a3430"; g.fillRect(cx - 8, y + 30, 16, 34); }
  g.fillStyle = "#e6dcc6"; g.fillRect(cx - 40, base - 532, 80, 14);
  // San Lorenzo (small dome, far left of the cathedral) and other towers
  g.fillStyle = "#c46a44"; g.beginPath(); g.ellipse(W * 0.36, base - 150, 50, 48, 0, Math.PI, 0); g.fill(); g.fillStyle = "#e6dcc6"; g.fillRect(W * 0.36 - 50, base - 152, 100, 60);
  for (const x of [W * 0.08, W * 0.72, W * 0.88]) { g.fillStyle = "#d6c49c"; g.fillRect(x, base - 220 - r() * 60, 30, 260); g.fillStyle = "#b45e3c"; g.fillRect(x - 4, base - 236 - r() * 60, 38, 14); }
  // the sea of roofs in front
  roofRow(g, r, -20, W + 20, base + 60, 120, 190, 0.8, 0.12);
  roofRow(g, r, -20, W + 20, H, 150, 230, 1.0, 0.0);
  // warm afternoon haze over everything
  const hz = g.createLinearGradient(0, 0, 0, H); hz.addColorStop(0, "rgba(246,220,190,0.0)"); hz.addColorStop(0.7, "rgba(246,220,190,0.18)"); hz.addColorStop(1, "rgba(246,220,190,0.05)");
  g.globalCompositeOperation = "source-atop"; g.fillStyle = hz; g.fillRect(0, 0, W, H); g.globalCompositeOperation = "source-over";
});
/** near: big roofs just below the window */
export const florenceNear = () => tex("floNear", 2048, 768, (g, W, H) => {
  const r = R(13);
  roofRow(g, r, -40, W + 40, H, 260, 420, 2.2, 0.0);
  const sh = g.createLinearGradient(0, 0, 0, H); sh.addColorStop(0, "rgba(255,210,160,0.0)"); sh.addColorStop(1, "rgba(80,40,30,0.25)");
  g.globalCompositeOperation = "source-atop"; g.fillStyle = sh; g.fillRect(0, 0, W, H); g.globalCompositeOperation = "source-over";
});

/** an unlit painted layer material (the picture's own colours, a little brightness control) */
export const paintMat = (t: THREE.Texture, key: string, transparent: boolean, gain = 1) => memo(`b2pmat:${key}:${gain}`, () => {
  const m = new THREE.MeshBasicMaterial({ map: t, transparent, depthWrite: !transparent, fog: false, side: THREE.DoubleSide });
  m.color.setScalar(gain);
  return m;
});

// ================================================================ the photochrom as a depth-displaced plane (2.5D)
/** depth (m) of a row of the cropped photo, v = 0 top .. 1 bottom: sky far, hills, the city, the near roofs */
const PHOTO_DEPTH: [number, number][] = [[0, 520], [0.41, 480], [0.46, 340], [0.52, 230], [0.57, 160], [0.69, 105], [0.81, 66], [0.9, 44], [1, 30]];
export const photoDepth = (v: number) => {
  for (let i = 1; i < PHOTO_DEPTH.length; i++) {
    const [v1, d1] = PHOTO_DEPTH[i], [v0, d0] = PHOTO_DEPTH[i - 1];
    if (v <= v1) { const t = (v - v0) / (v1 - v0), s = t * t * (3 - 2 * t); return d0 + (d1 - d0) * s; }
  }
  return PHOTO_DEPTH[PHOTO_DEPTH.length - 1][1];
};
export type PhotoRig = {
  eye: [number, number, number];   // reference viewpoint (the picture is exact from here; moving away gives parallax)
  anchor: [number, number];        // the photo point (u, v) that sits straight ahead of `eye` at elevation `elev`
  elev: number;                    // degrees above the horizon for the anchor
  hfov: number;                    // horizontal angle (deg) the whole photo spans from the eye
  aspect: number;                  // photo width / height
};
/** a plane of (nx x ny) quads whose vertices sit at their row's depth along the ray from the eye (looking +z, image
 *  left = +x); uv = the photo */
export function photoGeometry(r: PhotoRig, nx = 8, ny = 120) {
  const D0 = 100, Wd = 2 * D0 * Math.tan((r.hfov * Math.PI) / 360), Hd = Wd / r.aspect;
  const yA = r.eye[1] + D0 * Math.tan((r.elev * Math.PI) / 180);
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const u = i / nx, v = j / ny, k = photoDepth(v) / D0;
    const x0 = r.eye[0] + (r.anchor[0] - u) * Wd, y0 = yA + (r.anchor[1] - v) * Hd, z0 = r.eye[2] + D0;
    pos.push(r.eye[0] + (x0 - r.eye[0]) * k, r.eye[1] + (y0 - r.eye[1]) * k, r.eye[2] + (z0 - r.eye[2]) * k);
    uv.push(u, 1 - v);
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}
