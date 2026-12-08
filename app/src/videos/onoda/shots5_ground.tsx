// Shot 5 ground (owner, 2026-11-29: the glade floor looked low-res and crawled when the camera rose over it). A clean
// replacement for the jungle floor surface of the shot-5 patch, laid 3 cm over the original one (which it hides):
//  - one painted, TILEABLE litter texture (soil, moss, fallen leaves, twigs, pebbles; 2048 px per 2.6 m), mipmapped with
//    anisotropic filtering, sampled twice at two scales / rotations so it never visibly repeats from above;
//  - smooth macro tints per vertex (moss / dry litter / dark soil, trampled earth in the glade centre and on the trail);
//  - extra instanced grass tufts round the glade and matte fallen leaves on top (3D detail that holds up from above).
// Built once at creation (memo); nothing in effects (render-safe).
import React, { useMemo } from "react";
import * as THREE from "three";
import { ISLAND_SPOT } from "../../world/island";
import { G5_JUNGLE, floor5, SPOT5 } from "./shots5_glade";
import { grassTuft, litterLeaf, MATS } from "../../world/foliage";
import { clamp, fbm, instanced, jitter, mat4, memo, rng, smooth } from "../../world/util";

const C = ISLAND_SPOT;
const TILE = 2.6, TEX = 2048, LIFT = 0.03;
const E = (G5_JUNGLE.radius ?? 44) + (G5_JUNGLE.pad ?? 14);

// ---------------------------------------------------------------- the painted litter tile
function paintTile() {
  const cv = document.createElement("canvas");
  cv.width = cv.height = TEX;
  const g = cv.getContext("2d")!;
  const r = rng(77);
  const wrap = (x: number, y: number, rad: number, draw: (X: number, Y: number) => void) => {
    for (const dx of [-TEX, 0, TEX]) for (const dy of [-TEX, 0, TEX]) {
      if (x + dx + rad < 0 || x + dx - rad > TEX || y + dy + rad < 0 || y + dy - rad > TEX) continue;
      draw(x + dx, y + dy);
    }
  };
  const hex = (c: THREE.Color, a = 1) => `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${a})`;
  const srgb = (h: string, rr: () => number, dh = 0.02, ds = 0.08, dl = 0.07) => { const c = jitter(h, rr, dh, ds, dl); return c.convertLinearToSRGB(); };
  g.fillStyle = "#5e4c38"; g.fillRect(0, 0, TEX, TEX);
  // soft earth / moss blotches (large, low contrast)
  const BLOT = ["#4a3c2c", "#6e5a44", "#52703a", "#7e6240", "#3f4a2c", "#5a5a34"];
  for (let i = 0; i < 260; i++) {
    const x = r() * TEX, y = r() * TEX, rad = 50 + r() * 240, col = srgb(BLOT[Math.floor(r() * BLOT.length)], r), a = 0.18 + r() * 0.3;
    wrap(x, y, rad, (X, Y) => {
      const gr = g.createRadialGradient(X, Y, 0, X, Y, rad);
      gr.addColorStop(0, hex(col, a)); gr.addColorStop(1, hex(col, 0));
      g.fillStyle = gr; g.fillRect(X - rad, Y - rad, 2 * rad, 2 * rad);
    });
  }
  // moss cushions: clusters of small soft dots
  for (let i = 0; i < 70; i++) {
    const cx = r() * TEX, cy = r() * TEX, n = 14 + Math.floor(r() * 26), spread = 30 + r() * 70;
    for (let k = 0; k < n; k++) {
      const x = cx + (r() - 0.5) * 2 * spread, y = cy + (r() - 0.5) * 2 * spread, rad = 6 + r() * 14, col = srgb(r() < 0.5 ? "#4f7034" : "#64843c", r);
      wrap(x, y, rad, (X, Y) => { g.fillStyle = hex(col, 0.55); g.beginPath(); g.arc(X, Y, rad, 0, Math.PI * 2); g.fill(); });
    }
  }
  // twigs
  for (let i = 0; i < 55; i++) {
    const x = r() * TEX, y = r() * TEX, L = 60 + r() * 190, a = r() * Math.PI, w = 2.5 + r() * 3, col = srgb("#3e3024", r), bx = (r() - 0.5) * 30, by = (r() - 0.5) * 30;
    wrap(x, y, L, (X, Y) => {
      g.strokeStyle = hex(col, 0.85); g.lineWidth = w; g.lineCap = "round";
      g.beginPath(); g.moveTo(X - Math.cos(a) * L / 2, Y - Math.sin(a) * L / 2);
      g.quadraticCurveTo(X + bx, Y + by, X + Math.cos(a) * L / 2, Y + Math.sin(a) * L / 2); g.stroke();
    });
  }
  // fallen leaves: simple pointed ovals with a midrib, a soft contact shadow, muted ochres / browns / faded greens
  const LEAF = ["#8a6a3c", "#9c7440", "#7a5a34", "#a8823e", "#6e5a30", "#8a8040", "#b0703a", "#5e6a34", "#c09050"];
  g.shadowColor = "rgba(20,14,8,0.45)"; g.shadowBlur = 7; g.shadowOffsetX = 2; g.shadowOffsetY = 3;
  for (let i = 0; i < 1250; i++) {
    const x = r() * TEX, y = r() * TEX, L = 38 + r() * 72, W = L * (0.36 + r() * 0.2), a = r() * Math.PI * 2;
    const col = srgb(LEAF[Math.floor(r() * LEAF.length)], r, 0.02, 0.1, 0.08), dark = col.clone().multiplyScalar(0.72), curl = (r() - 0.5) * 0.5;
    wrap(x, y, L, (X, Y) => {
      g.save(); g.translate(X, Y); g.rotate(a);
      g.beginPath(); g.moveTo(-L / 2, 0);
      g.quadraticCurveTo(-L * 0.05, -W * (0.62 + curl * 0.3), L / 2, 0);
      g.quadraticCurveTo(-L * 0.05, W * (0.62 - curl * 0.3), -L / 2, 0);
      g.fillStyle = hex(col); g.fill();
      g.shadowColor = "transparent";
      g.strokeStyle = hex(dark, 0.55); g.lineWidth = 1.6; g.stroke();
      g.beginPath(); g.moveTo(-L / 2 - L * 0.08, 0); g.lineTo(L * 0.42, 0); g.strokeStyle = hex(dark, 0.6); g.lineWidth = 1.8; g.stroke();
      g.restore();
      g.shadowColor = "rgba(20,14,8,0.45)";
    });
  }
  g.shadowColor = "transparent";
  // pebbles
  for (let i = 0; i < 70; i++) {
    const x = r() * TEX, y = r() * TEX, rad = 5 + r() * 11, col = srgb("#8a8478", r, 0.02, 0.04, 0.1);
    wrap(x, y, rad, (X, Y) => {
      const gr = g.createRadialGradient(X - rad * 0.3, Y - rad * 0.3, rad * 0.1, X, Y, rad);
      gr.addColorStop(0, hex(col.clone().multiplyScalar(1.2))); gr.addColorStop(1, hex(col.clone().multiplyScalar(0.6)));
      g.fillStyle = gr; g.beginPath(); g.ellipse(X, Y, rad, rad * 0.75, 0.3, 0, Math.PI * 2); g.fill();
    });
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 16;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

// ---------------------------------------------------------------- floor surface
const trailW = (x: number, z: number) => (z > 0 ? 1 - smooth(0.55, 1.05, Math.abs(x)) : 0) * smooth(-0.5, 0.8, z);
/** 0 = undisturbed litter .. 1 = bare trampled earth (glade centre, the trail) */
const trample = (x: number, z: number) => {
  const d = Math.hypot(x, z);
  return clamp(Math.max(0.75 * (1 - smooth(1.0, 2.6, d)), 0.85 * trailW(x, z)) + 0.15 * fbm(x / 1.3, z / 1.3, 2, 21));
};
function floorGeo() {
  const step = 0.3, n = Math.ceil((2 * E) / step);
  const pos: number[] = [], uv: number[] = [], col: number[] = [], tr: number[] = [], idx: number[] = [];
  const c = new THREE.Color(), moss = new THREE.Color(0.8, 1.04, 0.78), dry = new THREE.Color(1.12, 1.0, 0.86), dark = new THREE.Color(0.7, 0.68, 0.66);
  for (let i = 0; i <= n; i++) for (let k = 0; k <= n; k++) {
    const x = -E + i * step, z = -E + k * step;
    pos.push(x, floor5(x, z) + LIFT, z);
    uv.push(x / TILE, z / TILE);
    const a = fbm(x / 4, z / 4, 3, 31), b = fbm(x / 11 + 3, z / 11, 2, 37);
    c.setRGB(1, 1, 1).lerp(dry, clamp(0.5 + a * 1.4)).lerp(moss, clamp(0.35 + b * 1.6) * 0.75).lerp(dark, clamp(-a * 1.2) * 0.6);
    col.push(c.r, c.g, c.b);
    tr.push(trample(x, z));
  }
  for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) {
    if (Math.hypot(-E + (i + 0.5) * step, -E + (k + 0.5) * step) > E) continue;
    const a = i * (n + 1) + k, b = (i + 1) * (n + 1) + k;
    idx.push(a, a + 1, b, a + 1, b + 1, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute("aTrample", new THREE.Float32BufferAttribute(tr, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
function floorMat(tex: THREE.Texture) {
  const m = new THREE.MeshStandardMaterial({ map: tex, vertexColors: true, roughness: 0.96, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace("#include <common>", `#include <common>
      attribute float aTrample; varying float vTr; varying vec2 vMacro;`).replace("#include <uv_vertex>", `#include <uv_vertex>
      vTr = aTrample; vMacro = uv;`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
      varying float vTr; varying vec2 vMacro;`).replace("#include <map_fragment>", `
      {
        // two lookups of the same tile at different scales / rotations, blended by a slow wave: no visible repeat
        vec2 u1 = vMapUv;
        vec2 u2 = mat2(0.8, -0.6, 0.6, 0.8) * vMapUv * 0.61 + vec2(0.37, 0.71);
        vec4 t1 = texture2D(map, u1), t2 = texture2D(map, u2);
        float w = 0.5 + 0.38 * sin(vMacro.x * 0.83 + 1.7 * sin(vMacro.y * 0.57)) * cos(vMacro.y * 0.71 - 0.4);
        vec3 t = mix(t1.rgb, t2.rgb, w);
        // trampled earth: the litter flattens toward bare soil
        float l = dot(t, vec3(0.3, 0.5, 0.2));
        t = mix(t, vec3(0.135, 0.094, 0.058) * (0.75 + 1.2 * l), vTr * 0.78);
        diffuseColor.rgb *= t;
      }`);
  };
  m.customProgramCacheKey = () => "gh5-ground";
  return m;
}

// ---------------------------------------------------------------- grass tufts + fallen leaves on top
function detailGroup() {
  const r = rng(91), grp = new THREE.Group(), M = MATS();
  const keepOut = (x: number, z: number) =>
    Math.hypot(x - SPOT5.officer[0], z - SPOT5.officer[1]) < 0.45 || Math.hypot(x - SPOT5.hero[0], z - SPOT5.hero[1]) < 0.5 ||
    Math.hypot(x - SPOT5.stump[0], z - SPOT5.stump[1]) < 0.4 || (z > -0.2 && z < 0.75 && Math.abs(x - 0.1) < 0.7);   // the rifle's place
  // grass: sparse in the trampled middle, thick round the edge of the glade, none on the trail
  const tufts: [number, number][][] = [[], [], []];
  for (let i = 0; i < 9000 && tufts.flat().length < 2600; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 7.5, x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (keepOut(x, z) || r() > (0.12 + 0.88 * smooth(1.4, 3.2, d)) * (1 - 0.95 * trailW(x, z))) continue;
    tufts[Math.floor(r() * 3)].push([x, z]);
  }
  const PAL = [["#4e7a34", "#5e8a3a", "#44702e", "#6e8c3e"], ["#56803a", "#6a9040", "#4a7432", "#7a9444"], ["#4a6e30", "#5a7e36", "#3e6a2c", "#688a3a"]];
  tufts.forEach((list, k) => {
    const geo = memo(`gh5-tuft${k}`, () => grassTuft(500 + k, 1.05, PAL[k]));
    grp.add(instanced(geo, M.plant, list.map(([x, z]) => mat4([x, floor5(x, z) + LIFT - 0.01, z], [0, r() * 6.28, 0], 0.7 + r() * 0.7)),
      list.map(() => jitter("#ffffff", r, 0, 0, 0.1))));
  });
  // fallen leaves (3D, matte): thicker under the trees, thin in the trampled middle
  const leaves: [number, number][] = [];
  for (let i = 0; i < 12000 && leaves.length < 2400; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 9, x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (keepOut(x, z) || r() > 0.2 + 0.8 * (1 - trample(x, z))) continue;
    leaves.push([x, z]);
  }
  const LIT = ["#a8823e", "#b89048", "#8a6a34", "#98943e", "#c0803a", "#76843a", "#d0a050", "#7a5a34"];
  grp.add(instanced(litterLeaf(), M.litter,
    leaves.map(([x, z]) => mat4([x, floor5(x, z) + LIFT + 0.012, z], [(r() - 0.5) * 0.35, r() * 6.28, (r() - 0.5) * 0.35], 0.42 + r() * 0.38)),
    leaves.map(() => jitter(LIT[Math.floor(r() * LIT.length)], r, 0.02, 0.08, 0.06).multiplyScalar(0.7)), [false, true]));
  grp.position.set(C[0], C[1], C[2]);
  return grp;
}

const groundMesh = () => memo("gh5-ground", () => {
  const m = new THREE.Mesh(floorGeo(), floorMat(paintTile()));
  m.receiveShadow = true;
  m.position.set(C[0], C[1], C[2]);
  return m;
});

/** the clean ground of the shot-5 patch + grass and leaves on top (place next to <JungleFloor {...G5_JUNGLE}/>) */
export const Ground5: React.FC = () => {
  const grp = useMemo(() => { const g = new THREE.Group(); g.add(groundMesh().clone(), memo("gh5-detail", detailGroup).clone()); return g; }, []);
  return <primitive object={grp} dispose={null} />;
};
