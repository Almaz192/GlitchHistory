// Journey kit (video 02 "Mona Lisa": newspapers, prison, interrogation, Alps train, Florence hotel, 1516 road).
// Same look family as the Onoda worlds: matte toy-like geometry (soft rounded boxes, vertex colours), warm light,
// painterly grades. Here: moods + grades for every journey location, a small vertex-colour geometry builder, shared
// materials (incl. a "time dissolve" variant), canvas textures, the Mona Lisa texture and the serif font for print.
// Render-safety (docs/BRIEF.md): everything is built in memo()/useMemo and every per-frame value is written in render.
import { useEffect, useState } from "react";
import * as THREE from "three";
import { cancelRender, continueRender, delayRender, staticFile } from "remotion";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { useAsset } from "../../engine/assets";
import type { GradeParams } from "../../engine/grade";
import { MoodState, sunAt } from "../moods";
import { clamp, memo, NOISE_GLSL, rng, slim, V3 } from "../util";

export type { V3 };
const WATER = { deep: "#1c5f86", mid: "#2b86a8", lagoon: "#3fc2c4", shallow: "#8fe3d2", foam: "#fff6e6", glint: 0.6 };

// ================================================================ moods (MoodState: usable with WorldLights / Sky / Clouds)
export type JourneyMood = "paris" | "corridor" | "lamp" | "alps" | "renaissance" | "florence" | "release" | "cell";
export const JMOODS: Record<JourneyMood, MoodState> = {
  // Paris, late August afternoon: warm sun, soft blue sky, light haze over the zinc roofs
  paris: {
    sunDir: sunAt(235, 30), sunCol: "#ffe2b8", sunI: 2.9, hemiSky: "#b6cbe6", hemiGround: "#8a7c68", hemiI: 1.05,
    fog: "#d9d6cf", fogNear: 120, fogFar: 2600, zenith: "#6e9ed6", horizon: "#f2dcc2", haze: "#dcd6cc", glow: "#ffd29a", glowI: 0.65,
    disc: "sun", discI: 7, stars: 0, water: WATER, leafLift: 0.3,
  },
  // prison corridor: cold daylight from the barred window at the end, a caged lamp on the wall does the rest
  corridor: {
    sunDir: sunAt(0, 22), sunCol: "#cfdcff", sunI: 1.6, hemiSky: "#66748e", hemiGround: "#2a2826", hemiI: 0.62,
    fog: "#151a24", fogNear: 7, fogFar: 46, zenith: "#2a3550", horizon: "#3a4660", haze: "#202838", glow: "#9fb4e8", glowI: 0,
    disc: "none", discI: 0, stars: 0, water: WATER, leafLift: 0,
  },
  // the cell before the release: dim, one small high window
  cell: {
    sunDir: sunAt(180, 40), sunCol: "#d8e2ff", sunI: 1.1, hemiSky: "#5a6680", hemiGround: "#26262a", hemiI: 0.55,
    fog: "#12161e", fogNear: 6, fogFar: 40, zenith: "#2a3550", horizon: "#3a4660", haze: "#202838", glow: "#9fb4e8", glowI: 0,
    disc: "none", discI: 0, stars: 0, water: WATER, leafLift: 0,
  },
  // interrogation room at night: no sun at all, the desk lamp is the key (fill is a whisper)
  lamp: {
    sunDir: sunAt(0, 60), sunCol: "#000000", sunI: 0, hemiSky: "#46506e", hemiGround: "#2a2016", hemiI: 0.45,
    fog: "#0e0e12", fogNear: 5, fogFar: 22, zenith: "#0a0a10", horizon: "#141420", haze: "#101018", glow: "#000000", glowI: 0,
    disc: "none", discI: 0, stars: 0, water: WATER, leafLift: 0,
  },
  // the Alps in 1913: crisp clear day, low-ish side sun, blue sky, long blue haze
  alps: {
    sunDir: sunAt(165, 40), sunCol: "#fff0d8", sunI: 3.0, hemiSky: "#c0d6f2", hemiGround: "#a4a490", hemiI: 1.75,
    fog: "#c4d6ea", fogNear: 700, fogFar: 14000, zenith: "#4c8ad6", horizon: "#d8e8f6", haze: "#c9d9ea", glow: "#fff0d0", glowI: 0.5,
    disc: "sun", discI: 8, stars: 0, water: { ...WATER, deep: "#2a5a78", mid: "#3a7a98", glint: 0.8 }, leafLift: 0.35,
  },
  // 1516: Leonardo's sky - golden low sun, warm sfumato haze, muted teal zenith
  renaissance: {
    sunDir: sunAt(292, 13), sunCol: "#ffb873", sunI: 3.1, hemiSky: "#d4b8a0", hemiGround: "#6a5040", hemiI: 0.95,
    fog: "#e2c29c", fogNear: 450, fogFar: 8000, zenith: "#7f9cb4", horizon: "#f6d4a2", haze: "#e6c8a0", glow: "#ffb060", glowI: 1.15,
    disc: "sun", discI: 8, stars: 0, water: { ...WATER, deep: "#4a6a70", mid: "#6a8a84", glint: 1 }, leafLift: 0.5,
  },
  // Florence, a winter afternoon 1913: golden sun low over the roofs, pale blue sky
  florence: {
    sunDir: sunAt(172, 19), sunCol: "#ffcf9c", sunI: 3.4, hemiSky: "#c4d2e4", hemiGround: "#9a7656", hemiI: 0.85,
    fog: "#ead8c2", fogNear: 220, fogFar: 3200, zenith: "#78a2d0", horizon: "#f6dcbc", haze: "#ecd8bf", glow: "#ffc880", glowI: 0.85,
    disc: "sun", discI: 8, stars: 0, water: WATER, leafLift: 0.4,
  },
  // the release: the low sun pours in through the open cell door (bright courtyard and sky beyond it)
  release: {
    sunDir: sunAt(180, 15), sunCol: "#ffe8c4", sunI: 7.0, hemiSky: "#a8a4a0", hemiGround: "#5a4c40", hemiI: 0.55,
    fog: "#efe2ca", fogNear: 30, fogFar: 260, zenith: "#8fb4e0", horizon: "#fff1d8", haze: "#f6e8d0", glow: "#fff0c8", glowI: 1.2,
    disc: "sun", discI: 9, stars: 0, water: WATER, leafLift: 0,
  },
};

// ================================================================ grades (display-referred, engine/grade.ts)
const ID = [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1];
const curve = (d: number[]) => ID.map((v, i) => +(v + (d[i] ?? 0)).toFixed(4));
/** matte toe, soft shoulder, gentle tints (the Onoda grade family) */
export const JGRADES: Record<JourneyMood, GradeParams> = {
  paris:       { ky: curve([0.022, 0.012, 0.0, 0.008, 0.016, 0.006, -0.012]), sat: [0.96, 1.05, 1.0], tintS: [0.018, 0.0], tintM: [-0.006, 0.004], tintH: [-0.016, 0.008], vig: [0.22, 0.42] },
  corridor:    { ky: curve([0.022, 0.008, -0.01, -0.012, 0.0, 0.0, -0.012]), sat: [0.84, 0.92, 0.98], tintS: [0.03, -0.006], tintM: [0.01, -0.004], tintH: [-0.016, 0.008], vig: [0.36, 0.3] },
  cell:        { ky: curve([0.022, 0.008, -0.01, -0.012, 0.0, 0.0, -0.012]), sat: [0.84, 0.92, 0.98], tintS: [0.03, -0.006], tintM: [0.01, -0.004], tintH: [-0.016, 0.008], vig: [0.36, 0.3] },
  lamp:        { ky: curve([0.018, 0.0, -0.016, -0.01, 0.01, 0.006, -0.012]), sat: [0.88, 1.04, 1.04], tintS: [0.03, -0.004], tintM: [-0.012, 0.01], tintH: [-0.022, 0.012], vig: [0.42, 0.26] },
  alps:        { ky: curve([0.018, 0.01, 0.0, 0.01, 0.018, 0.006, -0.012]), sat: [0.98, 1.06, 1.0], tintS: [0.016, -0.004], tintM: [0.0, 0.0], tintH: [-0.008, 0.004], vig: [0.2, 0.44] },
  renaissance: { ky: curve([0.04, 0.026, 0.01, 0.008, 0.012, 0.0, -0.03]), sat: [0.86, 0.97, 0.92], tintS: [-0.01, 0.014], tintM: [-0.018, 0.01], tintH: [-0.026, 0.008], vig: [0.3, 0.36] },
  florence:    { ky: curve([0.02, 0.008, -0.004, 0.006, 0.02, 0.008, -0.012]), sat: [0.98, 1.08, 1.06], tintS: [0.02, 0.004], tintM: [-0.01, 0.008], tintH: [-0.02, 0.012], vig: [0.26, 0.38] },
  release:     { ky: curve([0.02, 0.008, -0.004, 0.01, 0.024, 0.01, -0.006]), sat: [0.9, 1.0, 0.96], tintS: [0.02, -0.002], tintM: [-0.008, 0.006], tintH: [-0.016, 0.008], vig: [0.3, 0.36] },
};
/** suggested bloom per mood (engine threshold 2.0 HDR: lamps, sun, the doorway glow) */
export const JBLOOM: Record<JourneyMood, number> = { paris: 0.5, corridor: 0.75, cell: 0.7, lamp: 0.85, alps: 0.45, renaissance: 0.65, florence: 0.6, release: 0.9 };

// ================================================================ vertex-colour geometry builder
type Col = THREE.ColorRepresentation | THREE.Color;
const _c = new THREE.Color();
/** paint a geometry (adds / overwrites `color`), optional per-vertex shade(x, y, z) multiplier in the geometry's frame */
export function tint(g: THREE.BufferGeometry, col: Col, shade?: (x: number, y: number, z: number) => number) {
  const c = col instanceof THREE.Color ? col : _c.set(col);
  const p = g.attributes.position, a = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const k = shade ? shade(p.getX(i), p.getY(i), p.getZ(i)) : 1;
    a[i * 3] = c.r * k; a[i * 3 + 1] = c.g * k; a[i * 3 + 2] = c.b * k;
  }
  g.setAttribute("color", new THREE.BufferAttribute(a, 3));
  return g;
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
/** matrix from position, euler (rad, YXZ) and scale */
export const xform = (at: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], s: number | V3 = 1, out = new THREE.Matrix4()) =>
  out.compose(_p.set(...at), _q.setFromEuler(_e.set(rot[0], rot[1], rot[2], "YXZ")), typeof s === "number" ? _s.set(s, s, s) : _s.set(...s));

/** collects painted primitives and merges them into one geometry (position / normal / color) */
export class Geo {
  gs: THREE.BufferGeometry[] = [];
  /** add any geometry, painted, placed by (at, rot, scale) */
  add(g: THREE.BufferGeometry, col: Col | null, at: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], s: number | V3 = 1, shade?: (x: number, y: number, z: number) => number) {
    if (col !== null) tint(g, col, shade);
    g.applyMatrix4(xform(at, rot, s, _m));
    this.gs.push(slim(g));
    return this;
  }
  /** box (r > 0: rounded edges, the toy look) */
  box(w: number, h: number, d: number, at: V3, col: Col, rot: V3 = [0, 0, 0], r = 0, shade?: (x: number, y: number, z: number) => number) {
    const rr = Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3);
    const g = rr > 0.002 ? new RoundedBoxGeometry(w, h, d, 2, rr) : new THREE.BoxGeometry(w, h, d);
    return this.add(g, col, at, rot, 1, shade);
  }
  cyl(rt: number, rb: number, h: number, at: V3, col: Col, rot: V3 = [0, 0, 0], seg = 16, open = false) {
    return this.add(new THREE.CylinderGeometry(rt, rb, h, seg, 1, open), col, at, rot);
  }
  sphere(r: number, at: V3, col: Col, s: number | V3 = 1, seg: [number, number] = [16, 10]) {
    return this.add(new THREE.SphereGeometry(r, seg[0], seg[1]), col, at, [0, 0, 0], s);
  }
  /** a lathe (profile [radius, y] pairs) */
  lathe(pts: [number, number][], at: V3, col: Col, rot: V3 = [0, 0, 0], seg = 20) {
    return this.add(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg), col, at, rot);
  }
  /** a tube along points with a constant radius */
  tube(pts: V3[], r: number, col: Col, seg = 6, closed = false) {
    const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), closed, "centripetal");
    return this.add(new THREE.TubeGeometry(c, Math.max(4, pts.length * 6), r, seg, closed), col);
  }
  build() {
    const g = mergeGeometries(this.gs, false)!;
    this.gs.forEach((x) => x.dispose());
    this.gs = [];
    return g;
  }
}

// ================================================================ materials
/** dissolve uniforms shared by every "modern" thing that fades out of history (viaduct, rails, train) */
export const ERA_U = { uDissolve: { value: 0 }, uEdge: { value: new THREE.Color("#ffb44a") } };
function addDissolve(m: THREE.MeshStandardMaterial, key: string) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uDissolve = ERA_U.uDissolve; sh.uniforms.uEdge = ERA_U.uEdge;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", `#include <common>
      varying vec3 vDisP;`).replace("#include <project_vertex>", `#include <project_vertex>
      #ifdef USE_INSTANCING
        vDisP = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
      #else
        vDisP = (modelMatrix * vec4(transformed, 1.0)).xyz;
      #endif`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
      uniform float uDissolve; uniform vec3 uEdge; varying vec3 vDisP;
      ${NOISE_GLSL}`).replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
      {
        float dn = ghNoise(vDisP.xz * 0.07 + vDisP.y * 0.05) * 0.5 + 0.5;
        dn = dn * 0.75 + (ghNoise(vDisP.xy * 0.9 + vDisP.z * 0.7) * 0.5 + 0.5) * 0.25;
        float th = uDissolve * 1.25 - 0.12;
        if (uDissolve > 0.0 && dn < th) discard;
        float edge = uDissolve > 0.0 ? 1.0 - smoothstep(th, th + 0.05, dn) : 0.0;
        totalEmissiveRadiance += uEdge * edge * 6.0;
      }`);
  };
  m.customProgramCacheKey = () => `jm-dissolve-${key}`;
  return m;
}
/** the journey's shared materials (vertex coloured unless named otherwise) */
export const JM = () => memo("jm-mats", () => ({
  matte: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0 }),
  matte2: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0, side: THREE.DoubleSide }),
  satin: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0 }),
  iron: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.48, metalness: 0.35 }),
  brass: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.6 }),
  flat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, flatShading: true }),
  // fading out of history during the time flight (ERA_U.uDissolve 0 -> 1)
  eraMatte: addDissolve(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0 }), "matte"),
  eraIron: addDissolve(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.35 }), "iron"),
  eraSatin: addDissolve(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.05 }), "satin"),
}));

/** emissive "glass" for lit lamps / glowing openings (HDR: > 2 blooms) */
export const glowMat = (hex: string, k: number) => {
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), toneMapped: true, fog: false });
  return m;
};

// ================================================================ canvas textures (painted once, cached per page)
/** a canvas texture drawn once per key (w x h px); repeat-wrapped, sRGB */
export function paintTex(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, srgb = true) {
  return memo(`jtex-${key}`, () => {
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    draw(cv.getContext("2d")!, w, h);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    return t;
  });
}
const hexA = (hex: string, a: number) => { const c = new THREE.Color(hex); return `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${a})`; };
/** soft painterly blocks with mortar (stone walls, floor flags, tiles): palette jitter per block, rounded shading */
export function blockTexture(key: string, o: { px?: number; cols: number; rows: number; mortar: string; pal: string[]; gap?: number; stagger?: boolean; noise?: number; seed?: number; bevel?: number }) {
  const S = o.px ?? 512;
  return paintTex(key, S, S, (g) => {
    const r = rng(o.seed ?? 3), bw = S / o.cols, bh = S / o.rows, gap = (o.gap ?? 0.06) * Math.min(bw, bh);
    g.fillStyle = o.mortar; g.fillRect(0, 0, S, S);
    for (let j = 0; j < o.rows; j++) {
      const off = o.stagger !== false && j % 2 ? bw / 2 : 0;
      for (let i = -1; i <= o.cols; i++) {
        const x = i * bw + off, y = j * bh, col = o.pal[Math.floor(r() * o.pal.length)];
        const c = new THREE.Color(col).multiplyScalar(0.92 + r() * 0.16);
        const rad = Math.min(bw, bh) * 0.12;
        const grd = g.createLinearGradient(0, y, 0, y + bh);
        grd.addColorStop(0, "#" + c.clone().multiplyScalar(1.08).getHexString());
        grd.addColorStop(1, "#" + c.clone().multiplyScalar(0.86).getHexString());
        g.fillStyle = grd;
        g.beginPath();
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (g as any).roundRect(x + gap / 2, y + gap / 2, bw - gap, bh - gap, rad);
        g.fill();
      }
    }
    // mottling
    const n = o.noise ?? 0.06;
    for (let i = 0; i < 1400; i++) { g.fillStyle = hexA(r() < 0.5 ? "#000000" : "#ffffff", n * r()); const s = 2 + r() * S * 0.03; g.beginPath(); g.arc(r() * S, r() * S, s, 0, 6.3); g.fill(); }
  });
}
/** plaster / painted wall: base colour + soft blotches */
export function plasterTexture(key: string, base: string, blot = 0.05, seed = 5) {
  return paintTex(key, 512, 512, (g, W, H) => {
    const r = rng(seed);
    g.fillStyle = base; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 900; i++) {
      const s = 6 + r() * 60;
      g.fillStyle = hexA(r() < 0.55 ? "#000000" : "#ffffff", blot * r() * 0.6);
      g.beginPath(); g.arc(r() * W, r() * H, s, 0, 6.3); g.fill();
    }
  });
}
/** wood planks running along u */
export function woodTexture(key: string, pal: string[], planks = 6, seed = 7) {
  return paintTex(key, 512, 512, (g, W, H) => {
    const r = rng(seed), ph = H / planks;
    for (let j = 0; j < planks; j++) {
      const c = new THREE.Color(pal[j % pal.length]).multiplyScalar(0.9 + r() * 0.2);
      g.fillStyle = "#" + c.getHexString(); g.fillRect(0, j * ph, W, ph);
      for (let k = 0; k < 14; k++) { g.strokeStyle = hexA("#2a1a10", 0.05 + r() * 0.07); g.lineWidth = 1 + r() * 2; g.beginPath(); const y = j * ph + r() * ph; g.moveTo(0, y); g.bezierCurveTo(W * 0.3, y + (r() - 0.5) * 8, W * 0.6, y + (r() - 0.5) * 8, W, y + (r() - 0.5) * 6); g.stroke(); }
      g.fillStyle = hexA("#1a100a", 0.55); g.fillRect(0, j * ph, W, 2.5);
      const cut = r() * W; g.fillRect(cut, j * ph, 2.5, ph);
    }
  });
}

/** a plane in the XY plane (w x h, centred) whose UVs are in metres / tile, so a repeat texture keeps its scale */
export function tiledPlane(w: number, h: number, tile: number, segX = 1, segY = 1) {
  const g = new THREE.PlaneGeometry(w, h, segX, segY);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / tile, (uv.getY(i) * h) / tile);
  return g;
}
/** rewrite a (placed) geometry's UVs as world metres / tile, projected by the dominant normal axis (box-mapping) */
export function worldUV(g: THREE.BufferGeometry, tile: number, off: [number, number] = [0, 0]) {
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u: number, v: number;
    if (ay >= ax && ay >= az) { u = p.getX(i); v = p.getZ(i); }
    else if (ax >= az) { u = p.getZ(i) * Math.sign(n.getX(i) || 1); v = p.getY(i); }
    else { u = -p.getX(i) * Math.sign(n.getZ(i) || 1); v = p.getY(i); }
    uv[i * 2] = u / tile + off[0]; uv[i * 2 + 1] = v / tile + off[1];
  }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return g;
}
/** textured boxes / planes merged into one geometry with world-scaled UVs (one texture per builder) */
export class TGeo {
  gs: THREE.BufferGeometry[] = [];
  constructor(public tile: number) {}
  add(g: THREE.BufferGeometry, at: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], s: number | V3 = 1) {
    const o = g.index ? g.toNonIndexed() : g;
    o.applyMatrix4(xform(at, rot, s, _m));
    for (const k of Object.keys(o.attributes)) if (k !== "position" && k !== "normal") o.deleteAttribute(k);
    worldUV(o, this.tile);
    this.gs.push(o);
    return this;
  }
  box(w: number, h: number, d: number, at: V3, rot: V3 = [0, 0, 0]) { return this.add(new THREE.BoxGeometry(w, h, d), at, rot); }
  build() { const g = mergeGeometries(this.gs, false)!; this.gs = []; return g; }
}
/** textured standard material (map in sRGB, matte) */
export const texMat = (map: THREE.Texture, o: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ map, roughness: 0.9, metalness: 0, ...o });

// ================================================================ assets: the painting, the print font
const PHOTO = "photos/mona_lisa_pd.jpg";
/** the Mona Lisa (public domain, assets/LICENSES.md) as a texture; holds the render until it is loaded */
export function useMonaLisa(): THREE.Texture | null {
  return useAsset<THREE.Texture>(`jtex:${PHOTO}`, async () => {
    const t = await new THREE.TextureLoader().loadAsync(staticFile(PHOTO));
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return t;
  });
}

export const J_SERIF = "GH Journey Serif";   // DM Serif Display (OFL, app/public/fonts) for newspaper print
let serifReady = false, serifLoading: Promise<void> | null = null;
const loadSerif = () => {
  if (!serifLoading) {
    const face = new FontFace(J_SERIF, `url(${staticFile("fonts/DMSerifDisplay-Regular.ttf")})`);
    serifLoading = face.load().then((f) => { (document.fonts as unknown as Set<FontFace>).add(f); serifReady = true; });
  }
  return serifLoading;
};
/** true once the print font is usable (holds the render until then) */
export function useSerif() {
  const [ok, setOk] = useState(serifReady);
  const [handle] = useState(() => (serifReady ? null : delayRender("journey serif")));
  useEffect(() => {
    if (ok) return;
    loadSerif().then(() => { setOk(true); if (handle !== null) continueRender(handle); }).catch((e) => cancelRender(e));
  }, [ok, handle]);
  return ok;
}

// ================================================================ small maths
export const ramp = (f: number, a: number, b: number) => clamp((f - a) / (b - a));
export const sramp = (f: number, a: number, b: number) => { const t = ramp(f, a, b); return t * t * (3 - 2 * t); };
/** door-knock shake: a few decaying jolts after each hit frame (0..1) */
export const knockAt = (f: number, hits: number[]) => {
  let a = 0;
  for (const h of hits) { const n = f - h; if (n >= 0 && n < 9) a += (n % 2 ? -1 : 1) * Math.pow(1 - n / 9, 1.6); }
  return a;
};
