// GH04 mountain road (agent C): the shape of the world in numbers. A two-lane park road runs along +x, cut into a
// steep forested Blue Ridge slope: the mountain rises on the -z side, on the +z side a gravel shoulder, a row of rough
// guard stones and then the CLIFF: a ~55 m rock face and a forested slope ~240 m down to a misty valley.
// Road coordinates: x along the road (also the parameter), d = signed distance from the centre line (+ = valley side).
// Driving +x the right lane is the valley lane and the driver (US, left seat) sits on the mountain (-z) side.
// Pure maths + module-cached geometry (memo): nothing here touches a scene (render-safety rule).
import * as THREE from "three";
import { clamp, fbm, lerp, memo, rng, smooth, vnoise, V3 } from "../util";

export const ROAD = {
  half: 3.25,          // asphalt half-width (two 3.25 m lanes)
  shoulder: 1.0,       // gravel shoulder on the mountain side
  edge: 4.55,          // cliff edge distance from the centre (valley side) away from the pullouts
  stoneIn: 0.45,       // guard stones this far inside the edge
  x0: -720, x1: 720,   // terrain extent along x
};
/** places along the road (x) used by the shots */
export const SPOT = {
  tree: 40,      // 3a: the roadside oak the bolt hits (mountain side)
  cliff: 120,    // 3c: the gravel gap at the cliff edge where the driverless truck stops (no guard stones)
  park: -140,    // 5b: overlook pullout where the truck is parked (sunny)
  stop: 260,     // 6b/6c: he pulls onto the valley-side shoulder and gets out
};

// ---------------------------------------------------------------- centre line
/** centre line z (gentle mountain curves, radius >= ~180 m) */
export const rc = (x: number) => 7 * Math.sin(x / 60) + 2.5 * Math.sin(x / 26 + 1.3);
export const rcD = (x: number) => (7 / 60) * Math.cos(x / 60) + (2.5 / 26) * Math.cos(x / 26 + 1.3);
/** road surface height at x (a slow grade) */
export const ry = (x: number) => 0.012 * x + 1.1 * Math.sin(x / 85);
export const ryD = (x: number) => 0.012 + (1.1 / 85) * Math.cos(x / 85);
/** extra width of the valley-side shoulder (pullouts) */
const bump = (x: number, c: number, w: number, a: number) => a * Math.exp(-(((x - c) / w) ** 2));
export const pullout = (x: number) => bump(x, SPOT.cliff, 9, 2.6) + bump(x, SPOT.park, 14, 4.2);
/** the cliff edge distance from the centre line at x */
export const edgeD = (x: number) => ROAD.edge + pullout(x) + 0.35 * vnoise(x * 0.11, 1.7);

/** world point for road coordinates (x, d) at height y (absolute). Near the road the offset is along the true
 *  normal of the curve; far away it fades to plain +z (so the wide terrain grid never folds over itself). */
export function roadPt(x: number, d: number, y: number): V3 {
  const s = rcD(x), n = Math.hypot(1, s), w = 1 - smooth(25, 70, Math.abs(d));
  return [x - (d * s / n) * w, y, rc(x) + d * ((1 / n) * w + (1 - w))];
}
/** frame of the road at x: position on the centre line (+ lateral d), yaw (rad, rotation about +y that turns local +x
 *  onto the road direction) and pitch (rad, about the local z axis) */
export function roadFrame(x: number, d = 0): { p: V3; yaw: number; pitch: number } {
  return { p: roadPt(x, d, ry(x)), yaw: -Math.atan(rcD(x)), pitch: Math.atan(ryD(x)) };
}

// ---------------------------------------------------------------- cross-section
type Row = { d: (x: number) => number; y: (x: number) => number; kind: "slope" | "rock" | "ditch" | "gravel" | "under" | "cliff" | "forest" | "valley" };
const n1 = (x: number, s: number, f = 0.07) => vnoise(x * f, s) * 0.7 + 0.3 * vnoise(x * f * 4.3, s + 0.5);
/** the terrain cross-section, mountain top (-d) to the far side of the valley (+d); y relative to the road level */
const ROWS: Row[] = [
  { d: () => -330, y: (x) => 190 + 40 * fbm(x * 0.004, 1, 3, 2), kind: "forest" },
  { d: () => -220, y: (x) => 140 + 26 * fbm(x * 0.006, 2, 3, 3), kind: "forest" },
  { d: () => -140, y: (x) => 92 + 14 * fbm(x * 0.009, 3, 3, 4), kind: "forest" },
  { d: () => -85, y: (x) => 58 + 7 * fbm(x * 0.014, 4, 3, 5), kind: "forest" },
  { d: () => -50, y: (x) => 34 + 4 * fbm(x * 0.02, 5, 3, 6), kind: "slope" },
  { d: () => -30, y: (x) => 20 + 2.4 * n1(x, 6, 0.05), kind: "slope" },
  { d: () => -19, y: (x) => 12 + 1.5 * n1(x, 7, 0.06), kind: "slope" },
  { d: () => -13, y: (x) => 7.8 + 1.0 * n1(x, 8, 0.09), kind: "slope" },
  { d: () => -9.5, y: (x) => 5.2 + 0.8 * n1(x, 9, 0.12), kind: "rock" },
  { d: (x) => -7.4 + 0.3 * n1(x, 10, 0.2), y: (x) => 3.2 + 0.5 * n1(x, 11, 0.15), kind: "rock" },
  { d: (x) => -6.2 + 0.2 * n1(x, 12, 0.25), y: (x) => 1.3 + 0.3 * n1(x, 13, 0.2), kind: "rock" },
  { d: () => -5.5, y: () => 0.25, kind: "slope" },
  { d: () => -5.0, y: () => -0.2, kind: "ditch" },
  { d: () => -4.5, y: () => -0.07, kind: "gravel" },
  { d: () => -ROAD.half - 0.05, y: () => -0.03, kind: "gravel" },
  { d: () => -ROAD.half + 0.2, y: () => -0.14, kind: "under" },
  { d: () => ROAD.half - 0.2, y: () => -0.14, kind: "under" },
  { d: () => ROAD.half + 0.05, y: () => -0.03, kind: "gravel" },
  { d: (x) => edgeD(x) - 0.25, y: () => -0.04, kind: "gravel" },
  { d: (x) => edgeD(x), y: () => -0.16, kind: "rock" },
  { d: (x) => edgeD(x) + 0.3 + 0.12 * n1(x, 14, 0.5), y: (x) => -1.3 + 0.3 * n1(x, 15, 0.3), kind: "cliff" },
  { d: (x) => edgeD(x) + 0.55 + 0.25 * n1(x, 16, 0.4), y: (x) => -5 + n1(x, 17, 0.2), kind: "cliff" },
  { d: (x) => edgeD(x) + 0.95 + 0.4 * n1(x, 18, 0.3), y: (x) => -12 + 1.5 * n1(x, 19, 0.2), kind: "cliff" },
  { d: (x) => edgeD(x) + 1.5 + 0.6 * n1(x, 20, 0.25), y: (x) => -21 + 2 * n1(x, 21, 0.15), kind: "cliff" },
  { d: (x) => edgeD(x) + 2.1 + 0.8 * n1(x, 22, 0.2), y: (x) => -31 + 2 * n1(x, 23, 0.15), kind: "cliff" },
  { d: (x) => edgeD(x) + 2.9 + 1.0 * n1(x, 24, 0.15), y: (x) => -41 + 2 * n1(x, 25, 0.12), kind: "cliff" },
  { d: (x) => edgeD(x) + 4.5 + 1.2 * n1(x, 26, 0.12), y: (x) => -50 + 2 * n1(x, 27, 0.1), kind: "cliff" },
  { d: (x) => edgeD(x) + 9 + 2 * n1(x, 28, 0.08), y: (x) => -56 + 2 * n1(x, 29, 0.08), kind: "rock" },
  { d: (x) => edgeD(x) + 16, y: (x) => -66 + 3 * n1(x, 30, 0.06), kind: "forest" },
  { d: (x) => edgeD(x) + 32, y: (x) => -88 + 4 * n1(x, 31, 0.04), kind: "forest" },
  { d: () => 75, y: (x) => -124 + 6 * fbm(x * 0.02, 32, 3, 7), kind: "forest" },
  { d: () => 150, y: (x) => -172 + 8 * fbm(x * 0.012, 33, 3, 8), kind: "forest" },
  { d: () => 280, y: (x) => -212 + 8 * fbm(x * 0.008, 34, 3, 9), kind: "forest" },
  { d: () => 470, y: (x) => -232 + 6 * fbm(x * 0.006, 35, 3, 10), kind: "valley" },
  { d: () => 800, y: (x) => -238 + 5 * fbm(x * 0.005, 36, 3, 11), kind: "valley" },
  { d: () => 1150, y: (x) => -205 + 25 * fbm(x * 0.004, 37, 3, 12), kind: "forest" },
  { d: () => 1600, y: (x) => -120 + 50 * fbm(x * 0.003, 38, 3, 13), kind: "forest" },
  { d: () => 2300, y: (x) => 10 + 80 * fbm(x * 0.002, 39, 3, 14), kind: "forest" },
];
/** height (absolute) of the ground at road coordinates (x, d): the cross-section interpolated between rows */
export function groundY(x: number, d: number) {
  for (let i = 0; i < ROWS.length - 1; i++) {
    const a = ROWS[i], b = ROWS[i + 1], da = a.d(x), db = b.d(x);
    if (d >= da && d <= db) return ry(x) + lerp(a.y(x), b.y(x), (d - da) / Math.max(1e-6, db - da));
  }
  return ry(x) + (d < 0 ? ROWS[0].y(x) : ROWS[ROWS.length - 1].y(x));
}

// ---------------------------------------------------------------- terrain mesh
const COL = {
  slope: new THREE.Color("#4f5a34"), forest: new THREE.Color("#2e4126"), rock: new THREE.Color("#6f6b63"), ditch: new THREE.Color("#3f3b30"),
  gravel: new THREE.Color("#7a7262"), under: new THREE.Color("#3a3a3a"), cliff: new THREE.Color("#8e897f"), valley: new THREE.Color("#3e5236"),
};
/** x samples: dense near the shot spots, coarse far away */
const xSamples = () => {
  const xs: number[] = [];
  for (let x = ROAD.x0; x <= ROAD.x1 + 1e-6;) {
    xs.push(x);
    const near = Math.min(...Object.values(SPOT).map((s) => Math.abs(x - s)));
    x += near < 60 ? 1 : near < 160 ? 2 : 6;
  }
  return xs;
};
export const terrainGeo = () => memo("road-terrain", () => {
  const xs = xSamples(), R = ROWS.length, nx = xs.length;
  // extra sub-rows between the coarse slope rows so the hill shading is smooth
  const pos = new Float32Array(nx * R * 3), col = new Float32Array(nx * R * 3), c = new THREE.Color(), streak = new THREE.Color("#5b5850"), lichen = new THREE.Color("#8d8f78");
  for (let i = 0; i < nx; i++) for (let j = 0; j < R; j++) {
    const x = xs[i], row = ROWS[j], d = row.d(x), y = ry(x) + row.y(x);
    const p = roadPt(x, d, y), k = (i * R + j) * 3;
    pos[k] = p[0]; pos[k + 1] = p[1]; pos[k + 2] = p[2];
    const n = fbm(x * 0.09, d * 0.09, 3, 2) * 0.5 + 0.5;
    c.copy(COL[row.kind]);
    if (row.kind === "cliff" || row.kind === "rock") {
      c.lerp(streak, clamp(0.5 + 0.8 * vnoise(x * 0.6, y * 0.05, 3))).lerp(lichen, 0.25 * clamp(vnoise(x * 0.3, y * 0.2, 4)));
    }
    if (row.kind === "gravel") c.multiplyScalar(0.9 + 0.2 * n);
    else c.multiplyScalar(0.82 + 0.36 * n);
    col[k] = c.r; col[k + 1] = c.g; col[k + 2] = c.b;
  }
  const idx: number[] = [];
  for (let i = 0; i < nx - 1; i++) for (let j = 0; j < R - 1; j++) {
    const a = i * R + j, b = a + 1, e = a + R, f = e + 1;
    idx.push(a, b, e, b, f, e);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // the triangle winding above faces down for +d rows: make every normal point up-ish
  const nrm = g.attributes.normal as THREE.BufferAttribute;
  let up = 0;
  for (let i = 0; i < nrm.count; i++) up += nrm.getY(i);
  if (up < 0) { for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; } g.setIndex(idx); g.computeVertexNormals(); }
  return g;
});

// ---------------------------------------------------------------- asphalt ribbon (UV: u across 0..1, v = metres / 16)
export const ROAD_TILE = 16;
export const roadGeo = () => memo("road-ribbon", () => {
  const xs = xSamples(), pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const across = [-ROAD.half - 0.02, -ROAD.half, ...Array.from({ length: 9 }, (_, i) => -ROAD.half + ((i + 1) / 10) * 2 * ROAD.half), ROAD.half, ROAD.half + 0.02];
  const ys = (k: number) => (k === 0 || k === across.length - 1 ? -0.13 : 0);
  let s = 0;
  xs.forEach((x, i) => {
    if (i) { const a = roadPt(xs[i - 1], 0, ry(xs[i - 1])), b = roadPt(x, 0, ry(x)); s += Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); }
    across.forEach((d, k) => {
      const p = roadPt(x, d, ry(x) + ys(k) + 0.0025 * Math.max(0, 1 - (d / ROAD.half) ** 2) * 0);
      pos.push(...p);
      uv.push(clamp((d + ROAD.half) / (2 * ROAD.half)), s / ROAD_TILE);
    });
  });
  const A = across.length;
  for (let i = 0; i < xs.length - 1; i++) for (let k = 0; k < A - 1; k++) {
    const a = i * A + k, b = a + 1, e = a + A, f = e + 1;
    idx.push(a, e, b, b, e, f);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const nrm = g.attributes.normal as THREE.BufferAttribute;
  if (nrm.getY(Math.floor(A / 2)) < 0) { for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; } g.setIndex(idx); g.computeVertexNormals(); }
  return g;
});
/** asphalt: dark grey, low-contrast mottling (no fine high-contrast grain: it would shimmer), two worn wheel tracks per
 *  lane, a faded yellow dashed centre line painted INTO the texture (no decal planes, no z-fighting). 3 m dash, 9 m gap. */
export const roadTex = () => memo("road-tex", () => {
  const W = 256, H = 1024, cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const g = cv.getContext("2d")!, img = g.createImageData(W, H), r = rng(77);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const u = i / W, v = j / H;
    const m = 0.5 + 0.5 * (0.6 * vnoise(u * 6, v * 24, 1) + 0.4 * vnoise(u * 18, v * 72, 2));
    // wheel tracks (lighter, polished) at 0.18 / 0.34 and 0.66 / 0.82 of the width
    const tr = [0.17, 0.33, 0.67, 0.83].reduce((a, c) => a + Math.exp(-(((u - c) / 0.045) ** 2)), 0);
    const crack = Math.max(0, 1 - Math.abs(vnoise(u * 3 + 9, v * 10, 5)) * 30) * 0.12;
    let L = 62 + 14 * m + 8 * tr - 18 * crack + (r() - 0.5) * 3;
    // edges a bit darker / dustier
    const e = smooth(0.05, 0.0, u) + smooth(0.95, 1.0, u);
    L = lerp(L, 74, e * 0.5);
    let R = L, G = L, B = L + 2;
    // centre dashes (u 0.5, 12 cm wide; one dash of 3 m every 12 m = 0.25 of a 16 m tile ... use 2 per tile: 3 m dash + 5 m gap)
    const du = Math.abs(u - 0.5) / (0.12 / 6.5), vv = (v * 16) % 8;
    const dash = smooth(1.15, 0.85, du) * (smooth(0, 0.15, vv) * smooth(3.0, 2.85, vv)) * (0.7 + 0.3 * m);
    R = lerp(R, 196, dash); G = lerp(G, 160, dash); B = lerp(B, 70, dash);
    const k = (j * W + i) * 4;
    img.data[k] = R; img.data[k + 1] = G; img.data[k + 2] = B; img.data[k + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 16; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  return t;
});

// ---------------------------------------------------------------- guard stones, oaks, forest crowns, boulders
/** guard stone matrices along the valley side (gaps at the cliff spot and the overlook) */
export const stoneLayout = () => memo("road-stones", () => {
  const r = rng(5), out: THREE.Matrix4[] = [], q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let x = ROAD.x0 + 2; x < ROAD.x1; x += 3.1 + r() * 0.5) {
    if (Math.abs(x - SPOT.cliff) < 9 || Math.abs(x - SPOT.park) < 13) continue;
    const d = edgeD(x) - ROAD.stoneIn - 0.1 * r(), s = 0.85 + r() * 0.3;
    const p = roadPt(x, d, groundY(x, d) - 0.06);
    const f = roadFrame(x);
    out.push(new THREE.Matrix4().compose(new THREE.Vector3(...p), q.setFromEuler(e.set((r() - 0.5) * 0.12, f.yaw + (r() - 0.5) * 0.3, (r() - 0.5) * 0.12)), new THREE.Vector3(0.62 * s, 0.5 * s, 0.5 * s)));
  }
  return out;
});

export type TreeInst = { m: THREE.Matrix4; kind: number; tint: THREE.Color };
/** detailed roadside trees (oaks / maples / tulip poplars) on the mountain side and a few at the cliff top */
export const treeLayout = () => memo("road-trees", () => {
  const r = rng(11), out: TreeInst[] = [];
  const greens = ["#3f6a2e", "#4b7432", "#36602c", "#557a36", "#2f5628"];
  const add = (x: number, d: number, s: number, kind: number) => {
    const p = roadPt(x, d, groundY(x, d) - 0.15);
    out.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r() * 6.28, 0)), new THREE.Vector3(s, s * (0.9 + r() * 0.2), s)), kind, tint: new THREE.Color(greens[Math.floor(r() * greens.length)]) });
  };
  for (let x = ROAD.x0; x < ROAD.x1; x += 4 + r() * 5) {
    if (Math.abs(x - SPOT.tree) < 7) continue;                     // the strike oak stands alone
    const d = -8 - r() * 7, s = 0.8 + r() * 0.45;
    add(x, d, s, Math.floor(r() * 4));
    if (r() < 0.8) add(x + r() * 3, -16 - r() * 16, 0.9 + r() * 0.5, Math.floor(r() * 4));
    if (r() < 0.6) add(x + r() * 3, -33 - r() * 20, 1.0 + r() * 0.5, Math.floor(r() * 4));
  }
  return out;
});
/** where the strike oak stands (3a): on the mountain-side bank, its crown leaning over the ditch */
export const STRIKE_TREE = (() => { const d = -6.4; return { x: SPOT.tree, d, p: roadPt(SPOT.tree, d, 0) }; })();
export const strikeTreeBase = (): V3 => { const p = roadPt(SPOT.tree, STRIKE_TREE.d, groundY(SPOT.tree, STRIKE_TREE.d) - 0.15); return p; };

/** far forest: lumpy crowns covering the slopes and the valley (instanced; colour per instance) */
export const canopyLayout = () => memo("road-canopy", () => {
  const r = rng(23), out: { m: THREE.Matrix4; c: THREE.Color }[] = [];
  const pal = ["#2f4a27", "#3a5a2c", "#28401f", "#46653a", "#34502a", "#506d3c"];
  const put = (x: number, d: number, s: number) => {
    const y = groundY(x, d), p = roadPt(x, d, y + s * 0.55);
    out.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r() * 6.28, 0)), new THREE.Vector3(s, s * 0.8, s)), c: new THREE.Color(pal[Math.floor(r() * pal.length)]) });
  };
  // mountain side above the roadside trees
  for (let i = 0; i < 2600; i++) { const x = ROAD.x0 + r() * (ROAD.x1 - ROAD.x0), d = -40 - Math.pow(r(), 0.8) * 280; put(x, d, 4 + r() * 3 + (-d) * 0.012); }
  // below the cliff: the slope and the valley floor
  for (let i = 0; i < 4200; i++) { const x = ROAD.x0 + r() * (ROAD.x1 - ROAD.x0), d = 14 + Math.pow(r(), 1.6) * 520; if (d < edgeD(x) + 12) continue; put(x, d, 4.5 + r() * 3 + d * 0.01); }
  return out;
});
/** loose rocks / pebbles at the cliff edge spot (3c): positions in road coordinates */
export const PEBBLES = Array.from({ length: 9 }, (_, i) => {
  const r = rng(900 + i);
  return { x: SPOT.cliff + 1.0 + (r() - 0.5) * 2.6, s: 0.05 + r() * 0.07, dl: (r() - 0.2) * 0.25, t0: Math.floor(r() * 14) };
});
