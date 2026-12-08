// Newspapers of August 1911 fluttering through the air (front pages with hand-inked headlines, no real mastheads:
// only rules, an ornament and the date line). Four editions (French, English, French, Italian), printed on both sides
// (front page / inside page), bending in the wind (vertex flutter, faceted normals), with a printed photo of the
// painting itself (greyscale halftone of the public-domain Mona Lisa).
//   <FlyingNewspapers center size wind count seed/>  an endless flock: every sheet drifts with the wind, tumbles and
//                                                    wraps inside the box (fades in / out at the box ends, no pops)
//   <HeroNewspaper at rot variant flutter/>          one sheet you place / animate yourself (pose per frame)
// Dates are true: the theft (Mon 21 Aug 1911) was found on Tue 22 Aug; the papers had it on Wed 23 Aug 1911.
import React, { useMemo } from "react";
import * as THREE from "three";
import { useStage } from "../../engine/context";
import { J_SERIF, useMonaLisa, useSerif, V3 } from "./kit";
import { clamp, memo, rng } from "../util";

export const NEWS_W = 0.52, NEWS_H = 0.7;   // one sheet, metres (toy scale: a bit bigger than a real broadsheet page)
type Edition = { lines: string[]; sub: string; date: string; photo: boolean; paper: string };
/** the four editions (index = variant) */
export const EDITIONS: Edition[] = [
  { lines: ["LA JOCONDE", "VOLÉE"], sub: "Le tableau de Léonard a disparu du Louvre", date: "MERCREDI 23 AOÛT 1911", photo: true, paper: "#ebe1c8" },
  { lines: ["MONA LISA", "STOLEN"], sub: "The famous painting has vanished from the Louvre", date: "WEDNESDAY, AUGUST 23, 1911", photo: true, paper: "#eee5cf" },
  { lines: ["OÙ EST", "LA JOCONDE ?"], sub: "La police cherche le voleur dans tout Paris", date: "AOÛT 1911", photo: false, paper: "#e6dcc0" },
  { lines: ["LA GIOCONDA", "RUBATA"], sub: "Il capolavoro di Leonardo scomparso dal Louvre", date: "AGOSTO 1911", photo: true, paper: "#ece0c4" },
];

// ---------------------------------------------------------------- print
const INK = "#1c1916";
/** text bars (body copy) in a column */
function bars(g: CanvasRenderingContext2D, r: () => number, x0: number, x1: number, y0: number, y1: number, lh: number, a = 0.72) {
  g.fillStyle = `rgba(28,25,22,${a})`;
  for (let y = y0; y < y1; y += lh) {
    let x = x0;
    const end = r() < 0.08 ? x0 + (x1 - x0) * (0.3 + r() * 0.5) : x1;
    while (x < end - 6) { const w = 6 + r() * 26; if (x + w > end) break; g.fillRect(x, y, w, lh * 0.36); x += w + lh * 0.3; }
  }
}
/** a line of headline type, fitted to a width, inked twice (spread) and worn (paper specks punched out) */
function inkLine(g: CanvasRenderingContext2D, text: string, cx: number, base: number, maxW: number, size: number, seed: number) {
  const tmp = document.createElement("canvas");
  tmp.width = Math.ceil(maxW + 40); tmp.height = Math.ceil(size * 1.4);
  const t = tmp.getContext("2d")!;
  t.font = `400 ${size}px "${J_SERIF}"`;
  const w = t.measureText(text).width, k = Math.min(1, maxW / w);
  t.fillStyle = INK; t.textAlign = "center"; t.textBaseline = "alphabetic";
  t.save(); t.translate(tmp.width / 2, size * 1.08); t.scale(k, 1);
  t.globalAlpha = 0.5; t.fillText(text, 0.9, 0.6); t.globalAlpha = 1; t.fillText(text, 0, 0);
  t.restore();
  // letterpress wear: specks where the ink did not take
  const r = rng(seed);
  t.globalCompositeOperation = "destination-out";
  for (let i = 0; i < 520; i++) { t.fillStyle = `rgba(0,0,0,${0.25 + r() * 0.6})`; t.beginPath(); t.arc(r() * tmp.width, r() * tmp.height, 0.5 + r() * 1.6, 0, 6.3); t.fill(); }
  g.drawImage(tmp, cx - tmp.width / 2, base - size * 1.08);
}
function drawFront(g: CanvasRenderingContext2D, W: number, H: number, e: Edition, v: number, img: CanvasImageSource | null) {
  const r = rng(31 + v * 7), M = W * 0.06;
  g.fillStyle = e.paper; g.fillRect(0, 0, W, H);
  // aged newsprint
  for (let i = 0; i < 380; i++) { g.fillStyle = `rgba(130,104,64,${0.02 + r() * 0.05})`; g.beginPath(); g.arc(r() * W, r() * H, 4 + r() * 40, 0, 6.3); g.fill(); }
  g.fillStyle = INK;
  // masthead without a name: heavy + thin rules, a small drawn ornament, the date line
  g.fillRect(M, M * 0.9, W - 2 * M, 7); g.fillRect(M, M * 0.9 + 12, W - 2 * M, 2);
  const oy = M * 0.9 + 56;
  g.strokeStyle = INK; g.lineWidth = 3;
  g.beginPath(); g.arc(W / 2, oy, 24, 0, 6.3); g.stroke();
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; g.beginPath(); g.moveTo(W / 2 + Math.cos(a) * 8, oy + Math.sin(a) * 8); g.lineTo(W / 2 + Math.cos(a) * 19, oy + Math.sin(a) * 19); g.stroke(); }
  g.beginPath(); g.moveTo(M, oy); g.lineTo(W / 2 - 40, oy); g.moveTo(W / 2 + 40, oy); g.lineTo(W - M, oy); g.lineWidth = 2; g.stroke();
  g.fillRect(M, oy + 40, W - 2 * M, 2);
  g.font = `400 ${Math.round(W * 0.032)}px "${J_SERIF}"`; g.textAlign = "center"; g.textBaseline = "alphabetic";
  g.fillText(e.date, W / 2, oy + 74);
  g.fillRect(M, oy + 90, W - 2 * M, 5);
  // headline (two lines, fitted)
  let y = oy + 90 + W * 0.2;
  const hs = Math.round(W * 0.19);
  e.lines.forEach((ln, i) => { inkLine(g, ln, W / 2, y, W - 2 * M, hs, 11 + v * 5 + i); y += hs * 0.98; });
  // sub-head
  g.fillStyle = INK; g.font = `400 ${Math.round(W * 0.036)}px "${J_SERIF}"`;
  const sw = g.measureText(e.sub).width, sk = Math.min(1, (W - 2 * M) / sw);
  g.save(); g.translate(W / 2, y - hs * 0.28); g.scale(sk, 1); g.fillText(e.sub, 0, 0); g.restore();
  g.fillRect(M, y - hs * 0.08, W - 2 * M, 3);
  const top = y + 8;
  // photo of the painting (greyscale halftone) or two columns of text
  const colW = (W - 2 * M - 24) / 2;
  if (e.photo && img) {
    const pw = colW * 1.05, ph = pw * 1.49, px = M;
    g.save();
    g.filter = "grayscale(1) sepia(0.25) contrast(1.15) brightness(0.95)";
    g.drawImage(img, px, top, pw, ph);
    g.restore();
    g.fillStyle = "rgba(28,25,22,0.16)";
    for (let yy = top + 2; yy < top + ph; yy += 5) for (let xx = px + 2; xx < px + pw; xx += 5) { g.beginPath(); g.arc(xx, yy, 1.1, 0, 6.3); g.fill(); }
    g.strokeStyle = INK; g.lineWidth = 2; g.strokeRect(px, top, pw, ph);
    bars(g, r, px, px + pw, top + ph + 14, top + ph + 40, 12, 0.55);
    bars(g, r, px, px + pw, top + ph + 52, H - M, 15);
    bars(g, r, px + pw + 22, W - M, top, H - M, 15);
  } else {
    bars(g, r, M, M + colW, top, H - M, 15);
    g.fillStyle = INK; g.fillRect(M + colW + 11, top, 2, H - M - top);
    bars(g, r, M + colW + 24, W - M, top, top + 220, 15);
    // a drawn box: the empty wall with four hooks (the famous photo of the gap)
    const bx = M + colW + 24, by = top + 236, bw = colW, bh = colW * 0.8;
    g.fillStyle = "#b9ad94"; g.fillRect(bx, by, bw, bh);
    g.fillStyle = "rgba(28,25,22,0.18)";
    for (let yy = by + 2; yy < by + bh; yy += 5) for (let xx = bx + 2; xx < bx + bw; xx += 5) { g.beginPath(); g.arc(xx, yy, 1.2, 0, 6.3); g.fill(); }
    g.fillStyle = INK;
    for (const [hx, hy] of [[0.36, 0.3], [0.64, 0.3], [0.36, 0.72], [0.64, 0.72]]) { g.beginPath(); g.arc(bx + bw * hx, by + bh * hy, 4.5, 0, 6.3); g.fill(); g.fillRect(bx + bw * hx - 1.5, by + bh * hy, 3, 10); }
    g.strokeStyle = INK; g.lineWidth = 2; g.strokeRect(bx, by, bw, bh);
    bars(g, r, bx, W - M, by + bh + 16, H - M, 15);
  }
}
function drawInside(g: CanvasRenderingContext2D, W: number, H: number, e: Edition, v: number) {
  const r = rng(77 + v * 13), M = W * 0.06;
  g.fillStyle = e.paper; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(130,104,64,${0.02 + r() * 0.05})`; g.beginPath(); g.arc(r() * W, r() * H, 4 + r() * 40, 0, 6.3); g.fill(); }
  g.fillStyle = INK; g.fillRect(M, M, W - 2 * M, 3);
  const n = 4, cw = (W - 2 * M - (n - 1) * 16) / n;
  for (let c = 0; c < n; c++) {
    const x = M + c * (cw + 16);
    let y = M + 20;
    while (y < H - M - 40) {
      if (r() < 0.25) { g.fillStyle = INK; g.fillRect(x + cw * 0.1, y + 4, cw * 0.8, 9); y += 26; }
      const h = 60 + r() * 160;
      if (r() < 0.18) { g.strokeStyle = INK; g.lineWidth = 2; g.strokeRect(x, y, cw, h * 0.7); bars(g, r, x + 8, x + cw - 8, y + 12, y + h * 0.7 - 8, 12, 0.6); y += h * 0.7 + 14; continue; }
      bars(g, r, x, x + cw, y, Math.min(H - M, y + h), 13);
      y += h + 12;
    }
    if (c < n - 1) { g.fillStyle = "rgba(28,25,22,0.6)"; g.fillRect(x + cw + 7, M + 16, 1.5, H - 2 * M - 16); }
  }
}
/** atlas for one edition: front page on the left half, inside page on the right half */
function editionTexture(v: number, img: CanvasImageSource | null) {
  return memo(`jnews-${v}-${img ? 1 : 0}`, () => {
    const W = 1024, H = Math.round((W * NEWS_H) / NEWS_W);
    const cv = document.createElement("canvas");
    cv.width = W * 2; cv.height = H;
    const g = cv.getContext("2d")!;
    drawFront(g, W, H, EDITIONS[v], v, img);
    g.save(); g.translate(W, 0); drawInside(g, W, H, EDITIONS[v], v); g.restore();
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return t;
  });
}

// ---------------------------------------------------------------- material: two-sided print + wind bend
const NEWS_U = { uTime: { value: 0 } };
function newsMaterial(map: THREE.Texture, instanced: boolean) {
  const m = new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: 0.92, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = NEWS_U.uTime;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", `#include <common>
      uniform float uTime; ${instanced ? "attribute vec3 aBend;" : "uniform vec3 aBendU;"}
      float newsBend(vec2 q, vec3 bnd) {
        float hx = q.x / ${(NEWS_W / 2).toFixed(3)}, hy = q.y / ${(NEWS_H / 2).toFixed(3)};
        float w1 = sin(uTime * bnd.z + bnd.x + q.y * 2.4);
        float w2 = cos(uTime * bnd.z * 0.77 + bnd.x * 1.7 + q.x * 3.1);
        return bnd.y * (hx * hx * 0.13 * w1 + hy * hy * 0.05 * w2 + hx * hy * 0.04 * w2);
      }`).replace("#include <beginnormal_vertex>", `
      vec3 bndN = ${instanced ? "aBend" : "aBendU"};
      float bz0 = newsBend(position.xy, bndN);
      float bzx = newsBend(position.xy + vec2(0.01, 0.0), bndN) - bz0, bzy = newsBend(position.xy + vec2(0.0, 0.01), bndN) - bz0;
      vec3 objectNormal = normalize(cross(vec3(0.01, 0.0, bzx), vec3(0.0, 0.01, bzy)));
      #ifdef USE_TANGENT
        vec3 objectTangent = vec3( tangent.xyz );
      #endif`).replace("#include <begin_vertex>", `#include <begin_vertex>
      transformed.z += bz0;`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <map_fragment>", `
      #ifdef USE_MAP
        vec2 nuv = gl_FrontFacing ? vec2(vMapUv.x * 0.5, vMapUv.y) : vec2(1.0 - vMapUv.x * 0.5, vMapUv.y);
        diffuseColor *= texture2D(map, nuv);
      #endif`).replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
      totalEmissiveRadiance += diffuseColor.rgb * 0.16;`);
  };
  m.customProgramCacheKey = () => `jnews-${instanced ? 1 : 0}`;
  return m;
}
const sheetGeo = () => memo("jnews-geo", () => new THREE.PlaneGeometry(NEWS_W, NEWS_H, 10, 12));

/** textures for the four editions (null until the font and the painting are loaded) */
function useEditions() {
  const fontOk = useSerif();
  const mona = useMonaLisa();
  return useMemo(() => (fontOk && mona ? EDITIONS.map((_, v) => editionTexture(v, mona.image as CanvasImageSource)) : null), [fontOk, mona]);
}

// ---------------------------------------------------------------- the flock
export type FlyingNewspapersProps = {
  center: V3;            // centre of the flight box
  size: V3;              // half-sizes of the box (m)
  wind?: V3;             // drift, m/s (default a breeze along +x)
  count?: number;        // sheets (default 48)
  seed?: number;
  tumble?: number;       // 0 = glide mostly flat .. 1 = wild tumbling (default 0.6)
  scale?: number;        // sheet size multiplier (default 1)
  keepOut?: { at: V3; r: number }[];   // spheres the sheets shrink away from (the lens, a hero sheet)
};
type Sheet = { p: V3; v: number; ph: [number, number, number, number]; w: [number, number, number]; tilt: number; roll: boolean; bend: [number, number, number]; s: number };
const _M = new THREE.Matrix4(), _Q = new THREE.Quaternion(), _E = new THREE.Euler(), _P = new THREE.Vector3(), _S = new THREE.Vector3();
export const FlyingNewspapers: React.FC<FlyingNewspapersProps> = ({ center, size, wind = [2.2, 0.15, 0.6], count = 48, seed = 4, tumble = 0.6, scale = 1, keepOut }) => {
  const st = useStage();
  const tex = useEditions();
  const sheets = useMemo<Sheet[]>(() => {
    const r = rng(seed);
    return Array.from({ length: count }, () => ({
      p: [(r() * 2 - 1), (r() * 2 - 1), (r() * 2 - 1)] as V3, v: 0.75 + r() * 0.5,
      ph: [r() * 6.28, r() * 6.28, r() * 6.28, r() * 6.28] as [number, number, number, number],
      w: [0.8 + r() * 1.6, 0.3 + r() * 0.9, 0.7 + r() * 1.4] as [number, number, number],
      tilt: (r() - 0.5) * 0.8, roll: r() < tumble * 0.5, bend: [r() * 6.28, 0.6 + r() * 0.8, 3 + r() * 4] as [number, number, number], s: 0.85 + r() * 0.3,
    }));
  }, [count, seed, tumble]);
  const meshes = useMemo(() => {
    if (!tex) return null;
    return tex.map((t, v) => {
      const own = sheets.filter((_, i) => i % 4 === v);
      const geo = sheetGeo().clone();
      const a = new Float32Array(own.length * 3);
      own.forEach((s, i) => a.set(s.bend, i * 3));
      geo.setAttribute("aBend", new THREE.InstancedBufferAttribute(a, 3));
      const m = new THREE.InstancedMesh(geo, newsMaterial(t, true), Math.max(1, own.length));
      m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
      return { m, own };
    });
  }, [tex, sheets]);
  if (!meshes) return null;
  const t = st.f / 30;
  NEWS_U.uTime.value = t;
  const wl = Math.hypot(...wind) || 1, wd: V3 = [wind[0] / wl, wind[1] / wl, wind[2] / wl];
  // the wrap axis is the dominant wind axis; sheets fade in / out at its ends
  const ax = Math.abs(wd[0]) >= Math.abs(wd[2]) ? 0 : 2;
  for (const { m, own } of meshes) {
    own.forEach((s, i) => {
      const k = t * s.v;
      const pos: number[] = [0, 1, 2].map((j) => center[j] + s.p[j] * size[j] + wind[j] * k);
      // swirl
      pos[0] += Math.sin(t * s.w[1] + s.ph[0]) * 1.4; pos[1] += Math.sin(t * s.w[0] * 0.7 + s.ph[1]) * 0.9; pos[2] += Math.cos(t * s.w[1] * 1.1 + s.ph[2]) * 1.4;
      // wrap along the box
      let u = 0;
      for (let j = 0; j < 3; j++) {
        const lo = center[j] - size[j], span = 2 * size[j];
        pos[j] = lo + (((pos[j] - lo) % span) + span) % span;
        if (j === ax) u = (pos[j] - lo) / span;
      }
      if (wind[ax] < 0) u = 1 - u;
      let sc = clamp(u / 0.1) * clamp((1 - u) / 0.1) * s.s * scale;
      for (const ko of keepOut ?? []) { const d = Math.hypot(pos[0] - ko.at[0], pos[1] - ko.at[1], pos[2] - ko.at[2]); sc *= clamp((d - ko.r) / (ko.r * 0.6 + 0.3)); }
      // orientation: rocking glide or full tumble
      const rx = s.roll ? s.ph[3] + t * s.w[2] * 2.2 : -Math.PI / 2 + s.tilt + Math.sin(t * s.w[2] + s.ph[3]) * (0.5 + tumble * 0.7);
      const ry = s.ph[0] + t * s.w[1] * (0.6 + tumble);
      const rz = Math.sin(t * s.w[0] + s.ph[2]) * (0.35 + tumble * 0.6);
      _Q.setFromEuler(_E.set(rx, ry, rz, "YXZ"));
      m.setMatrixAt(i, _M.compose(_P.set(pos[0], pos[1], pos[2]), _Q, _S.setScalar(Math.max(1e-4, sc))));
    });
    m.count = own.length;
    m.instanceMatrix.needsUpdate = true;
  }
  return <>{meshes.map(({ m }, i) => <primitive key={i} object={m} dispose={null} />)}</>;
};

// ---------------------------------------------------------------- one sheet, placed by the shot
export type HeroNewspaperProps = {
  at: V3; rot?: V3;          // position, euler (rad, YXZ); a sheet faces +z (front page) when rot = 0
  variant?: number;          // edition 0..3
  flutter?: number;          // bend amount (default 0.6)
  scale?: number;
};
export const HeroNewspaper: React.FC<HeroNewspaperProps> = ({ at, rot = [0, 0, 0], variant = 0, flutter = 0.6, scale = 1 }) => {
  const st = useStage();
  const tex = useEditions();
  const mat = useMemo(() => {
    if (!tex) return null;
    const m = newsMaterial(tex[variant % 4], false);
    const u = { value: new THREE.Vector3(1.3, flutter, 4.5) };
    const prev = m.onBeforeCompile;
    m.onBeforeCompile = (sh, r) => { sh.uniforms.aBendU = u; prev.call(m, sh, r); };
    m.customProgramCacheKey = () => "jnews-hero";
    return { m, u };
  }, [tex, variant]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!mat) return null;
  NEWS_U.uTime.value = st.f / 30;
  mat.u.value.y = flutter;
  return <mesh geometry={sheetGeo()} material={mat.m} position={at} rotation={new THREE.Euler(rot[0], rot[1], rot[2], "YXZ")} scale={scale} castShadow receiveShadow />;
};
