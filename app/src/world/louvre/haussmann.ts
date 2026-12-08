// Haussmann buildings (Paris, 1911): cream limestone façades with string courses, tall French windows with stone
// surrounds, continuous wrought-iron balconies on the 2nd and 5th floors, shopfronts with awnings and painted signs on
// the ground floor, a heavy cornice, a zinc mansard roof with dormers, and chimney stacks with terracotta pots.
// One call builds a whole row into a few merged geometries: stone bodies (box-mapped limestone), zinc roofs
// (box-mapped seams), railings (alpha-tested scrollwork planes), sign boards (atlas uv) and a vertex-colour kit.
// detail "high" for the street, "low" for the rooftop field (no windows modelled: a window-grid texture instead).
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { blotches, canvasTex, Kit, lerp, rng, V3, xf } from "./kit";

export const FLOORS = [4.4, 2.7, 3.5, 3.2, 3.0, 2.9];     // ground (shops), entresol, 2nd .. 5th
export const CORNICE_Y = FLOORS.reduce((a, b) => a + b, 0);   // 19.7
export const ROOF_H = 4.6;

// ---------------------------------------------------------------- textures
export const limestoneTex = () => canvasTex("limestone", 512, 512, (g, W, H) => {
  // courses 0.55 m, 512 px = 2.2 m
  g.fillStyle = "#b8ab92"; g.fillRect(0, 0, W, H);
  const rows = 4, bh = H / rows;
  for (let r = 0; r < rows; r++) for (let c = -1; c < 3; c++) {
    const x = c * (W / 2) + (r % 2 ? W / 4 : 0), y = r * bh, k = 0.94 + ((r * 5 + c * 11) % 4) * 0.025;
    g.fillStyle = `rgb(${236 * k},${226 * k},${204 * k})`;
    g.fillRect(x + 1.5, y + 1.5, W / 2 - 3, bh - 3);
  }
  blotches(g, W, H, 70, 9, ["#c8b898", "#fffaf0", "#a89878"], 15, 90, 0.1);
});
export const zincTex = () => canvasTex("zinc", 256, 256, (g, W, H) => {
  g.fillStyle = "#8894a0"; g.fillRect(0, 0, W, H);
  blotches(g, W, H, 40, 17, ["#6e7a86", "#a4aeb8", "#7a8088"], 10, 60, 0.18);
  for (let i = 0; i < 4; i++) { g.fillStyle = "rgba(220,228,236,0.55)"; g.fillRect(i * (W / 4), 0, 3, H); g.fillStyle = "rgba(40,48,56,0.35)"; g.fillRect(i * (W / 4) + 3, 0, 2, H); }
});
/** distant façade: window grid tile (bay 2.7 m x floor 3.2 m in 256 x 256) */
export const windowGridTex = () => canvasTex("wingrid", 256, 256, (g, W, H) => {
  g.fillStyle = "#e4d8be"; g.fillRect(0, 0, W, H);
  g.fillStyle = "#d4c6a8"; g.fillRect(0, H - 14, W, 6);
  g.fillStyle = "#cbbd9e"; g.fillRect(W * 0.26, H * 0.12, W * 0.48, H * 0.7);
  g.fillStyle = "#3c4452"; g.fillRect(W * 0.3, H * 0.16, W * 0.4, H * 0.62);
  g.fillStyle = "#f0ece0"; g.fillRect(W * 0.49, H * 0.16, W * 0.02, H * 0.62); g.fillRect(W * 0.3, H * 0.36, W * 0.4, H * 0.02);
});
/** wrought-iron balcony scrollwork (alpha) : 512 x 128 = 2 m x 0.5 m... tiled along x */
export const railTex = () => canvasTex("railing", 512, 128, (g, W, H) => {
  g.clearRect(0, 0, W, H);
  g.strokeStyle = "#141414"; g.lineCap = "round";
  g.lineWidth = 7; g.beginPath(); g.moveTo(0, 6); g.lineTo(W, 6); g.moveTo(0, H - 5); g.lineTo(W, H - 5); g.stroke();
  g.lineWidth = 4;
  const n = 8, cw = W / n;
  for (let i = 0; i < n; i++) {
    const x = i * cw;
    g.beginPath(); g.moveTo(x, 6); g.lineTo(x, H - 5); g.stroke();
    // a pair of C-scrolls and a centre rosette per panel
    g.beginPath(); g.arc(x + cw * 0.3, H * 0.35, cw * 0.18, Math.PI * 0.2, Math.PI * 1.7); g.stroke();
    g.beginPath(); g.arc(x + cw * 0.7, H * 0.65, cw * 0.18, Math.PI * 1.2, Math.PI * 2.7); g.stroke();
    g.beginPath(); g.arc(x + cw * 0.5, H * 0.5, cw * 0.07, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(x + cw * 0.5, 6); g.quadraticCurveTo(x + cw * 0.5, H * 0.3, x + cw * 0.38, H * 0.42); g.moveTo(x + cw * 0.5, H - 5); g.quadraticCurveTo(x + cw * 0.5, H * 0.7, x + cw * 0.62, H * 0.58); g.stroke();
  }
}, { aniso: 4 });

// ---------------------------------------------------------------- building spec
export type Bldg = {
  x0: number; x1: number;    // along the row (local x)
  depth: number;             // body depth behind the façade
  seed: number;
  shops?: number;            // number of shopfronts (default 2)
  balconies?: boolean;       // default true
  roof?: boolean;            // zinc mansard, dormers, chimneys (default true)
  floors?: number[];         // default FLOORS
  signs?: number[];          // sign atlas cells per shop (-1 = none)
  awning?: number[];         // awning stripe colour index per shop (-1 = none)
};
export type RowGeos = { stone: THREE.BufferGeometry; zinc: THREE.BufferGeometry | null; rail: THREE.BufferGeometry | null; sign: THREE.BufferGeometry | null; awn: THREE.BufferGeometry | null; kit: Kit };

const SHOP_COLS = ["#24402e", "#5a1e1c", "#1e2c44", "#3a2a1e", "#2a3a3a"];
/**
 * Build a row of buildings in local coordinates (façade plane z = 0 facing +z, ground y = 0), then transform by `m`.
 * detail "high": modelled windows / balconies / shops; "low": bodies + roofs + dormers + chimneys only.
 */
export function buildRow(list: Bldg[], m: THREE.Matrix4, detail: "high" | "low" = "high"): RowGeos {
  const k = new Kit(), stone: THREE.BufferGeometry[] = [], zinc: THREE.BufferGeometry[] = [], rails: THREE.BufferGeometry[] = [], signs: THREE.BufferGeometry[] = [], awns: THREE.BufferGeometry[] = [];
  const boxG = (s: V3, at: V3) => { const g = new THREE.BoxGeometry(...s); g.translate(...at); return g.toNonIndexed(); };
  for (const b of list) {
    const r = rng(b.seed), W = b.x1 - b.x0, fl = b.floors ?? FLOORS, Hc = fl.reduce((a, c) => a + c, 0);
    const mx = (b.x0 + b.x1) / 2;
    stone.push(boxG([W, Hc, b.depth], [mx, Hc / 2, -b.depth / 2]));
    // cornice and string courses
    k.box("matte", [W + 0.02, 0.55, 0.75], [mx, Hc + 0.05, 0.22], "#ddd0b4", { r: detail === "low" ? 0 : 0.08 });
    k.box("matte", [W + 0.02, 0.18, 0.5], [mx, Hc - 0.35, 0.12], "#d6c8aa");
    // roof: mansard (zinc) + dormers + chimneys
    const lo = detail === "low", rr = lo ? 0 : 1;
    const n = Math.max(2, Math.round(W / 2.7)), bw = W / n;
    if (b.roof !== false) {
    const sec = new THREE.Shape();
    // cross-section in (shape x = -local z, y); extruded along shape z, then rotateY(+90deg) maps shape x -> -z, shape z -> +x
    sec.moveTo(-0.15, 0); sec.lineTo(1.3, 3.5); sec.lineTo(4.5, ROOF_H); sec.lineTo(b.depth - 0.2, ROOF_H); sec.lineTo(b.depth - 0.2, 0); sec.lineTo(-0.15, 0);
    const ex = new THREE.ExtrudeGeometry(sec, { depth: W, bevelEnabled: false });
    ex.rotateY(Math.PI / 2); ex.translate(b.x0, Hc + 0.3, 0);
    zinc.push(ex.toNonIndexed());
    for (let i = 0; i < n; i++) {
      const cx = b.x0 + (i + 0.5) * bw;
      if (i % 2 === 0 || detail === "high") {
        // dormer on the steep slope
        k.box("matte", [1.05, 1.5, 1.1], [cx, Hc + 1.35, -0.55], "#e2d6bc", { r: 0.04 * rr });
        k.box("matte", [0.62, 0.95, 0.04], [cx, Hc + 1.3, 0.02], "#2e3440");
        k.box("matte", [0.04, 0.95, 0.06], [cx, Hc + 1.3, 0.03], "#e8e2d4");
        k.box("iron", [0.82, 0.82, 1.18], [cx, Hc + 2.1, -0.55], "#6e7a86", { rot: [0, 0, Math.PI / 4] });
      }
    }
    for (const cx of [b.x0 + 0.4, b.x1 - 0.4, ...(W > 14 ? [mx] : [])]) {
      const ch = 1.6 + r() * 0.8, d = Math.min(b.depth - 2, 3.4);
      k.box("matte", [0.7, ROOF_H + ch, d], [cx, Hc + 0.3 + (ROOF_H + ch) / 2, -2.5 - d / 2], r() < 0.5 ? "#c8a888" : "#d8c4a4", { r: 0.03 * rr });
      k.box("matte", [0.82, 0.14, d + 0.12], [cx, Hc + 0.3 + ROOF_H + ch, -2.5 - d / 2], "#b89a7a");
      const pots = Math.max(2, Math.round(d / 0.45));
      for (let p = 0; p < pots; p++) k.cyl("matte", 0.11, 0.09, 0.42 + r() * 0.2, [cx, Hc + 0.3 + ROOF_H + ch + 0.25, -2.5 - d / 2 + (p + 0.5 - pots / 2) * (d / pots) * 0.92], r() < 0.6 ? "#c06a3c" : "#a85a34", { seg: lo ? 6 : 10 });
    }
    }
    if (detail === "low") continue;
    // floors
    let y = 0;
    for (let f = 0; f < fl.length; f++) {
      const h = fl[f];
      if (f > 0) k.box("matte", [W, 0.14, 0.16], [mx, y, 0.06], "#d8cbb0");
      if (f === 0) {
        // shopfronts: dark painted wood, big glass, door, fascia with sign, awning
        const shops = b.shops ?? 2, sw = W / shops;
        for (let s = 0; s < shops; s++) {
          const sx = b.x0 + (s + 0.5) * sw, c = SHOP_COLS[Math.floor(r() * SHOP_COLS.length)], w = sw - 0.9;
          k.box("satin", [w + 0.3, h - 0.5, 0.18], [sx, (h - 0.5) / 2, 0.09], c, { r: 0.02 });
          k.box("matte", [w - 0.3, h - 1.9, 0.05], [sx - 0.25, 0.65 + (h - 1.9) / 2, 0.2], "#26303a");
          k.box("satin", [0.9, 2.5, 0.05], [sx + w / 2 - 0.5, 1.25, 0.2], "#1c2228");
          k.box("satin", [w + 0.5, 0.85, 0.24], [sx, h - 0.95, 0.12], c, { r: 0.03 });
          k.box("satin", [0.08, h - 1.9, 0.08], [sx - 0.25, 0.65 + (h - 1.9) / 2, 0.24], c);
          const sg = b.signs?.[s] ?? Math.floor(r() * 8);
          if (sg >= 0) {
            const q = new THREE.PlaneGeometry(w * 0.86, 0.56); q.translate(sx, h - 0.95, 0.245);
            const uv = q.attributes.uv, row = sg;
            for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i), (7 - row + uv.getY(i)) / 8);
            signs.push(q.toNonIndexed());
          }
          const aw = b.awning?.[s] ?? (r() < 0.6 ? Math.floor(r() * 4) : -1);
          if (aw >= 0) {
            const q = new THREE.PlaneGeometry(w + 0.2, 1.6, 1, 1);
            q.rotateX(-Math.PI / 2 + 0.5); q.translate(sx, h - 1.65, 0.85);
            const uv = q.attributes.uv;
            for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (w / 0.8), (3 - aw + uv.getY(i)) / 4);
            awns.push(q.toNonIndexed());
          }
        }
        // rusticated base course
        k.box("matte", [W, 0.5, 0.06], [mx, 0.25, 0.03], "#c8bca2");
      } else {
        const wh = [0, 1.45, 2.55, 2.3, 2.2, 1.95][f], wy = y + (f === 1 ? 0.6 : 0.42) + wh / 2;
        for (let i = 0; i < n; i++) {
          const cx = b.x0 + (i + 0.5) * bw, ww = 1.2;
          k.box("satin", [ww, wh, 0.04], [cx, wy, 0.0], "#323a46");                                     // glass (dark)
          if (r() < 0.45) k.box("cloth", [ww * 0.3, wh * 0.9, 0.02], [cx + (r() < 0.5 ? -1 : 1) * ww * 0.3, wy, 0.02], r() < 0.5 ? "#e8dcc4" : "#d8c8b0");
          k.box("matte", [0.045, wh, 0.06], [cx, wy, 0.04], "#ece6d8");                                // mullion
          k.box("matte", [ww, 0.045, 0.06], [cx, wy + wh * 0.22, 0.04], "#ece6d8");                    // transom
          for (const sx of [-1, 1]) k.box("matte", [0.2, wh + 0.2, 0.16], [cx + sx * (ww / 2 + 0.1), wy, 0.08], "#e6dac0", { r: 0.02 });
          k.box("matte", [ww + 0.6, 0.24, 0.2], [cx, wy + wh / 2 + 0.14, 0.1], "#e6dac0", { r: 0.03 });   // lintel
          if (f === 2) k.box("matte", [0.32, 0.36, 0.26], [cx, wy + wh / 2 + 0.2, 0.13], "#ece2ca", { r: 0.04 });  // keystone
          k.box("matte", [ww + 0.3, 0.1, 0.22], [cx, wy - wh / 2 - 0.05, 0.11], "#ddd0b4");                // sill
          // single window railings on floors without balconies (garde-corps)
          if (f === 3 || f === 4) { const q = new THREE.PlaneGeometry(ww, 0.45); q.translate(cx, wy - wh / 2 + 0.3, 0.2); const uv = q.attributes.uv; for (let j = 0; j < uv.count; j++) uv.setX(j, uv.getX(j) * (ww / 2)); rails.push(q.toNonIndexed()); }
        }
        if ((f === 2 || f === 5) && (b.balconies ?? true)) {
          k.box("matte", [W - 0.3, 0.2, 0.75], [mx, y + 0.1, 0.38], "#dccfb2", { r: 0.04 });
          for (let i = 0; i <= n; i++) k.box("matte", [0.18, 0.32, 0.6], [b.x0 + 0.15 + i * ((W - 0.3) / n), y - 0.1, 0.3], "#d2c4a6", { r: 0.03 });
          const q = new THREE.PlaneGeometry(W - 0.32, 1.0); q.translate(mx, y + 0.7, 0.74);
          const uv = q.attributes.uv; for (let j = 0; j < uv.count; j++) uv.setX(j, uv.getX(j) * ((W - 0.32) / 2));
          rails.push(q.toNonIndexed());
        }
      }
      y += h;
    }
    void lerp;
  }
  const mg = (gs: THREE.BufferGeometry[]) => (gs.length ? mergeGeometries(gs, false)!.applyMatrix4(m) : null);
  const kitM = new Kit().merge(k, m);
  return { stone: mg(stone)!, zinc: mg(zinc), rail: mg(rails), sign: mg(signs), awn: mg(awns), kit: kitM };
}

/** shop sign atlas (8 rows): painted boards with gilt lettering — generic trades, no brands */
export const SIGN_WORDS = ["BOULANGERIE", "CAFÉ", "PHARMACIE", "LIBRAIRIE", "TABAC", "CHAPELLERIE", "ÉPICERIE", "HORLOGERIE"];
export const signAtlas = (font: string) => canvasTex(`signs-${font}`, 1024, 1024, (g, W, H) => {
  const rh = H / 8;
  SIGN_WORDS.forEach((w, i) => {
    const y = i * rh;
    g.fillStyle = ["#24402e", "#5a1e1c", "#1e2c44", "#3a2a1e", "#2a3a3a", "#4a2a3a", "#2e3a24", "#3a3022"][i]; g.fillRect(0, y, W, rh);
    g.strokeStyle = "#c8a050"; g.lineWidth = 6; g.strokeRect(10, y + 10, W - 20, rh - 20);
    g.fillStyle = "#e8c870"; g.textAlign = "center"; g.textBaseline = "middle";
    g.font = `${Math.round(rh * 0.56)}px "${font}"`;
    g.fillText(w, W / 2, y + rh * 0.54, W * 0.86);
  });
}, { wrap: false });
/** awning stripes (4 colourways), repeat along u */
export const awningTex = () => canvasTex("awnings", 64, 256, (g, W, H) => {
  const pals = [["#b83a2e", "#f0e6d2"], ["#2e5a3a", "#efe6cf"], ["#2a3e6a", "#f0e8d8"], ["#c88a2a", "#f2ead8"]];
  pals.forEach((p, i) => { for (let s = 0; s < 4; s++) { g.fillStyle = p[s % 2]; g.fillRect((s * W) / 4, i * (H / 4), W / 4, H / 4); } g.fillStyle = "rgba(0,0,0,0.15)"; g.fillRect(0, i * (H / 4), W, 6); });
});
