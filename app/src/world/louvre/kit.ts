// Louvre worlds (video 02) — shared kit: a vertex-coloured geometry builder (one merged mesh per material, so a whole
// room is a handful of draw calls), the matte "toy" materials, box-projected textured materials (world-space UVs, no
// unwrapping: floors, walls, cobbles, zinc), painted environment maps for gold and glass, and small maths helpers.
// Everything is built once per page (memo) or per component (useMemo); nothing is set in effects (render-safety rule).
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { clamp, lerp, memo, mat4, NOISE_GLSL, rng, V3 } from "../util";

export { clamp, lerp, memo, rng };
export type { V3 };
export const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mix3 = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const nrm = (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const sstep = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const col = (hex: string) => new THREE.Color(hex);

// ---------------------------------------------------------------- geometry builder
export type MatName = "matte" | "satin" | "gold" | "iron" | "brass" | "cloth" | "glow";
type G = THREE.BufferGeometry;
/** keep position / normal / uv / color only (uv zero-filled), painted one colour (times an optional shade fn) */
export function prep(g: G, c: THREE.Color, shade?: (x: number, y: number, z: number) => number): G {
  const o = g.index ? g.toNonIndexed() : g.clone();
  const own = o.attributes.color as THREE.BufferAttribute | undefined;
  for (const k of Object.keys(o.attributes)) if (k !== "position" && k !== "normal" && k !== "uv") o.deleteAttribute(k);
  if (!o.attributes.normal) o.computeVertexNormals();
  const n = o.attributes.position.count;
  if (!o.attributes.uv) o.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  const p = o.attributes.position, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const k = shade ? shade(p.getX(i), p.getY(i), p.getZ(i)) : 1;
    const r = own ? own.getX(i) : 1, gg = own ? own.getY(i) : 1, b = own ? own.getZ(i) : 1;
    a[i * 3] = c.r * k * r; a[i * 3 + 1] = c.g * k * gg; a[i * 3 + 2] = c.b * k * b;
  }
  o.setAttribute("color", new THREE.BufferAttribute(a, 3));
  return o;
}
export const xf = (at: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], s: number | V3 = 1) => mat4(at, rot, s, new THREE.Matrix4());

export class Kit {
  parts: Partial<Record<MatName, G[]>> = {};
  /** add a geometry (cloned, painted) with an optional transform */
  add(mat: MatName, g: G, c: string | THREE.Color, m?: THREE.Matrix4, shade?: (x: number, y: number, z: number) => number) {
    const o = prep(g, typeof c === "string" ? col(c) : c, shade);
    if (m) o.applyMatrix4(m);
    (this.parts[mat] ??= []).push(o);
    return this;
  }
  /** box of size s centred at `at` (r > 0: rounded edges, the toy look) */
  box(mat: MatName, s: V3, at: V3, c: string | THREE.Color, o: { rot?: V3; r?: number; seg?: number } = {}) {
    const r = Math.min(o.r ?? 0, s[0] / 2.05, s[1] / 2.05, s[2] / 2.05);
    const g = r > 0.002 ? new RoundedBoxGeometry(s[0], s[1], s[2], o.seg ?? 2, r) : new THREE.BoxGeometry(s[0], s[1], s[2]);
    return this.add(mat, g, c, xf(at, o.rot));
  }
  /** cylinder along y centred at `at` */
  cyl(mat: MatName, r0: number, r1: number, h: number, at: V3, c: string | THREE.Color, o: { rot?: V3; seg?: number; open?: boolean } = {}) {
    return this.add(mat, new THREE.CylinderGeometry(r1, r0, h, o.seg ?? 16, 1, o.open ?? false), c, xf(at, o.rot));
  }
  sphere(mat: MatName, r: number, at: V3, c: string | THREE.Color, s: number | V3 = 1, seg = 16) {
    return this.add(mat, new THREE.SphereGeometry(r, seg, Math.max(6, Math.round(seg * 0.6))), c, xf(at, [0, 0, 0], s));
  }
  /** a rod between two points (round section) */
  rod(mat: MatName, a: V3, b: V3, r: number, c: string | THREE.Color, seg = 8) {
    const d = sub(b, a), L = Math.hypot(...d);
    const g = new THREE.CylinderGeometry(r, r, L, seg, 1, false);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...d).normalize());
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...mix3(a, b, 0.5)), q, new THREE.Vector3(1, 1, 1));
    return this.add(mat, g, c, m);
  }
  merge(other: Kit, m?: THREE.Matrix4) {
    for (const [k, gs] of Object.entries(other.parts) as [MatName, G[]][]) for (const g of gs) (this.parts[k] ??= []).push(m ? g.clone().applyMatrix4(m) : g);
    return this;
  }
  build(): Partial<Record<MatName, G>> {
    const out: Partial<Record<MatName, G>> = {};
    for (const [k, gs] of Object.entries(this.parts) as [MatName, G[]][]) if (gs.length) out[k] = mergeGeometries(gs, false)!;
    return out;
  }
}

// ---------------------------------------------------------------- materials
/** shader patch: snow on upward faces (world normal), amount SNOW.uSnow */
export function snowPatch(sh: THREE.WebGLProgramParametersWithUniforms) {
  sh.uniforms.uSnow = SNOW.uSnow;
  sh.vertexShader = sh.vertexShader.replace("#include <common>", `#include <common>
    varying vec3 vSW; varying vec3 vSN;`).replace("#include <project_vertex>", `#include <project_vertex>
    {
      mat4 sm = modelMatrix;
      #ifdef USE_INSTANCING
        sm = modelMatrix * instanceMatrix;
      #endif
      vSW = (sm * vec4(transformed, 1.0)).xyz; vSN = normalize(mat3(sm) * objectNormal);
    }`);
  sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
    varying vec3 vSW; varying vec3 vSN; uniform float uSnow;
    ${NOISE_GLSL}`).replace("#include <color_fragment>", `#include <color_fragment>
    if (uSnow > 0.001) {
      float sn = smoothstep(0.55, 0.9, vSN.y) * smoothstep(0.15, 0.55, (ghNoise(vSW.xz * 2.0) * 0.5 + 0.5) * 0.7 + uSnow * 0.75 - 0.25) * min(1.0, uSnow * 1.6);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.95, 0.98), sn);
    }`);
}
/** shader patch for gilded wood: fine carved relief (noise bump) and patina variation, in world space */
export function goldPatch(sh: THREE.WebGLProgramParametersWithUniforms) {
  sh.vertexShader = sh.vertexShader.replace("#include <common>", `#include <common>
    varying vec3 vGW;`).replace("#include <project_vertex>", `#include <project_vertex>
    {
      mat4 gm = modelMatrix;
      #ifdef USE_INSTANCING
        gm = modelMatrix * instanceMatrix;
      #endif
      vGW = (gm * vec4(transformed, 1.0)).xyz;
    }`);
  sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
    varying vec3 vGW;
    ${NOISE_GLSL}`).replace("#include <color_fragment>", `#include <color_fragment>
    float gH = ghNoise(vGW.xy * 38.0 + vGW.z * 31.0) * 0.6 + ghNoise(vGW.zy * 71.0 + vGW.x * 53.0) * 0.4;
    diffuseColor.rgb *= 0.86 + 0.28 * (gH * 0.5 + 0.5);`).replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
    normal = normalize(normal - vec3(dFdx(gH), dFdy(gH), 0.0) * 0.9);`);
}
const envCanvas = (kind: "warm" | "cool" | "night" | "street") => {
  const W = 512, H = 256, cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const g = cv.getContext("2d")!;
  const pal = {
    warm: ["#fff6e4", "#e9d2a8", "#8a4a32", "#5a3826", "#2c1c14"],
    cool: ["#f4f8ff", "#d8e0e8", "#4a5a70", "#2c3442", "#16181c"],
    night: ["#202a44", "#141c30", "#2a1218", "#120c10", "#060608"],
    street: ["#cfe2f6", "#f0e6d2", "#c8b89a", "#7a705e", "#3a3630"],
  }[kind];
  const gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, pal[0]); gr.addColorStop(0.3, pal[1]); gr.addColorStop(0.5, pal[2]); gr.addColorStop(0.75, pal[3]); gr.addColorStop(1, pal[4]);
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  // a few bright "windows" / skylights so gold and glass catch highlights
  g.fillStyle = kind === "night" ? "rgba(255,70,60,0.9)" : "rgba(255,255,250,0.95)";
  for (let i = 0; i < 6; i++) g.fillRect((i / 6) * W + 20, kind === "night" ? H * 0.42 : 10, kind === "night" ? 14 : 46, kind === "night" ? 10 : 36);
  if (kind === "night") { g.fillStyle = "rgba(150,180,255,0.7)"; for (let i = 0; i < 4; i++) g.fillRect((i / 4) * W + 60, H * 0.3, 22, 50); }
  const t = new THREE.CanvasTexture(cv);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
};
export const envTex = (kind: "warm" | "cool" | "night" | "street") => memo(`lv-env-${kind}`, () => envCanvas(kind));

export type EnvKind = "warm" | "cool" | "night" | "street";
/** the vertex-coloured materials of one environment kind (gold and glass reflect that kind's painted surroundings) */
export const MATS = (env: EnvKind = "warm") => memo(`lv-mats-${env}`, () => {
  const e = envTex(env);
  const std = (o: THREE.MeshStandardMaterialParameters) => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
    if (env === "street") { m.onBeforeCompile = snowPatch; m.customProgramCacheKey = () => "lv-snowy"; }
    return m;
  };
  return {
    matte: std({ roughness: 0.86, metalness: 0 }),
    satin: std({ roughness: 0.5, metalness: 0, envMap: e, envMapIntensity: 0.35 }),
    cloth: std({ roughness: 0.95, metalness: 0, side: THREE.DoubleSide }),
    gold: Object.assign(std({ roughness: 0.38, metalness: 0.6, envMap: e, envMapIntensity: env === "night" ? 1.6 : 1.25 }), { onBeforeCompile: goldPatch, customProgramCacheKey: () => "lv-gold" }),
    brass: std({ roughness: 0.3, metalness: 0.8, envMap: e, envMapIntensity: 1.0 }),
    iron: std({ roughness: 0.55, metalness: 0.35, envMap: e, envMapIntensity: 0.4 }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: true }),
  } as Record<MatName, THREE.Material>;
});
/** clear glass (cases, windows): transparent, reflective, no depth write */
export const glassMat = (env: EnvKind = "warm", opacity = 0.14, tint = "#e8f4f0") => memo(`lv-glass-${env}-${opacity}-${tint}`, () => new THREE.MeshStandardMaterial({
  color: tint, transparent: true, opacity, roughness: 0.04, metalness: 0.1, envMap: envTex(env), envMapIntensity: 2.2, depthWrite: false, side: THREE.DoubleSide,
}));

/** meshes for a built kit (one per material) */
export function kitMeshes(geos: Partial<Record<MatName, G>>, env: EnvKind = "warm", shadows: [boolean, boolean] = [true, true]) {
  const M = MATS(env);
  return (Object.entries(geos) as [MatName, G][]).map(([k, g]) => {
    const m = new THREE.Mesh(g, M[k]);
    m.castShadow = shadows[0] && k !== "glow"; m.receiveShadow = shadows[1] && k !== "glow";
    m.frustumCulled = false;
    return m;
  });
}

// ---------------------------------------------------------------- box-projected textured materials
export type BoxMatOpts = {
  scale: number;            // texture repeats per metre (1 / tile size)
  scaleV?: number;          // vertical repeats per metre on walls (default = scale)
  rough?: number; metal?: number; color?: string;
  bump?: number;            // derivative bump from the texture luminance (0 = off)
  texMix?: number;          // 0 = flat colour, 1 = full texture (uniform, can change per frame)
  vcol?: boolean;           // multiply by vertex colours
  env?: EnvKind; envI?: number;
  side?: THREE.Side;
};
/** MeshStandardMaterial sampling `tex` in world space (dominant-axis box projection); per instance (uniforms mutable) */
export function boxMat(tex: THREE.Texture, o: BoxMatOpts) {
  const m = new THREE.MeshStandardMaterial({
    map: tex, roughness: o.rough ?? 0.85, metalness: o.metal ?? 0, color: o.color ?? "#ffffff", vertexColors: o.vcol ?? false,
    side: o.side ?? THREE.FrontSide, ...(o.env ? { envMap: envTex(o.env), envMapIntensity: o.envI ?? 0.3 } : {}),
  });
  const u = { uBoxScale: { value: o.scale }, uBoxScaleV: { value: o.scaleV ?? o.scale }, uTexMix: { value: o.texMix ?? 1 }, uBump: { value: o.bump ?? 0 }, uSnow: SNOW.uSnow };
  m.userData.u = u;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", `#include <common>
      varying vec3 vBW; varying vec3 vBN;`).replace("#include <project_vertex>", `#include <project_vertex>
      {
        mat4 bm = modelMatrix;
        #ifdef USE_INSTANCING
          bm = modelMatrix * instanceMatrix;
        #endif
        vBW = (bm * vec4(transformed, 1.0)).xyz;
        vBN = normalize(mat3(bm) * objectNormal);
      }`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vBW; varying vec3 vBN; uniform float uBoxScale, uBoxScaleV, uTexMix, uBump, uSnow;
      ${NOISE_GLSL}`).replace("#include <map_fragment>", `
      float bxH = 0.5;
      {
        vec3 an = abs(vBN);
        vec2 buv = an.y > max(an.x, an.z) ? vBW.xz * uBoxScale : (an.x > an.z ? vec2(vBW.z * uBoxScale, vBW.y * uBoxScaleV) : vec2(vBW.x * uBoxScale, vBW.y * uBoxScaleV));
        vec4 tc = texture2D(map, buv);
        bxH = dot(tc.rgb, vec3(0.333));
        diffuseColor.rgb *= mix(vec3(1.0), tc.rgb, uTexMix);
        if (uSnow > 0.001) {
          float up = smoothstep(0.45, 0.85, vBN.y);
          float sn = up * smoothstep(0.15, 0.55, (ghNoise(vBW.xz * 0.9) * 0.5 + 0.5) * 0.7 + uSnow * 0.75 - 0.25) * min(1.0, uSnow * 1.6);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.95, 0.98), sn);
          bxH = mix(bxH, 0.9, sn);
        }
      }`).replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
      if (uBump > 0.0) normal = normalize(normal - vec3(dFdx(bxH), dFdy(bxH), 0.0) * uBump * uTexMix);`);
  };
  m.customProgramCacheKey = () => `lv-box-${o.vcol ? 1 : 0}`;
  return m;
}

/** snow cover for outdoor materials (written during render by the Paris street / roofs; 0 elsewhere) */
export const SNOW = { uSnow: { value: 0 } };

// ---------------------------------------------------------------- canvas textures (drawn once per page)
export function canvasTex(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, o: { srgb?: boolean; wrap?: boolean; aniso?: number } = {}) {
  return memo(`lv-tex-${key}`, () => {
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    const g = cv.getContext("2d")!;
    draw(g, w, h);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = o.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
    if (o.wrap !== false) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = o.aniso ?? 8;
    return t;
  });
}
/** soft value noise for canvas painting (0..1) */
export const cnoise = (x: number, y: number, s = 0) => {
  const h = (a: number, b: number) => { const v = Math.sin(a * 127.1 + b * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = h(ix, iy), b = h(ix + 1, iy), c = h(ix, iy + 1), d = h(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
};
/** sprinkle soft blotches over a canvas (plaster, stone, grime) */
export function blotches(g: CanvasRenderingContext2D, w: number, h: number, n: number, seed: number, cols: string[], rmin: number, rmax: number, alpha = 0.08) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const x = r() * w, y = r() * h, rad = rmin + r() * (rmax - rmin);
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    const c = cols[Math.floor(r() * cols.length)];
    gr.addColorStop(0, c); gr.addColorStop(1, "rgba(0,0,0,0)");
    g.globalAlpha = alpha * (0.5 + r());
    g.fillStyle = gr;
    // wrap so the tile stays seamless
    for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) { g.save(); g.translate(dx, dy); g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill(); g.restore(); }
  }
  g.globalAlpha = 1;
}

export const GLSL_NOISE = NOISE_GLSL;

/** rounded rectangle path */
export function rrect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
  g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
  g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath();
}

/** a picture-frame ring (outer w x h, border b, depth d) as an extruded, bevelled shape in the xy plane, front at +z */
export function frameGeo(w: number, h: number, b: number, d: number, bevel = 0.35) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, -h / 2); s.lineTo(w / 2, -h / 2); s.lineTo(w / 2, h / 2); s.lineTo(-w / 2, h / 2); s.lineTo(-w / 2, -h / 2);
  const hole = new THREE.Path();
  const iw = w / 2 - b, ih = h / 2 - b;
  hole.moveTo(-iw, -ih); hole.lineTo(-iw, ih); hole.lineTo(iw, ih); hole.lineTo(iw, -ih); hole.lineTo(-iw, -ih);
  s.holes.push(hole);
  const bv = Math.min(b * bevel, d * 0.8);
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.001, d - bv), bevelEnabled: true, bevelThickness: bv, bevelSize: bv * 0.8, bevelSegments: 3, curveSegments: 1 });
  g.translate(0, 0, -(d - bv));
  return g;
}

/** a moulded picture frame: the profile [inset from the outer edge, height above the back, shade] swept around an
 *  outer w x h rectangle with mitred corners (faceted, carved look). Front faces +z, back at z = 0. */
export function profileFrame(w: number, h: number, prof: [number, number, number][]) {
  const pos: number[] = [], cl: number[] = [];
  const W2 = w / 2, H2 = h / 2;
  const ring = (d: number, z: number): V3[] => [[-W2 + d, -H2 + d, z], [W2 - d, -H2 + d, z], [W2 - d, H2 - d, z], [-W2 + d, H2 - d, z]];
  for (let i = 0; i < prof.length - 1; i++) {
    const a = ring(prof[i][0], prof[i][1]), b = ring(prof[i + 1][0], prof[i + 1][1]), sa = prof[i][2], sb = prof[i + 1][2];
    for (let s = 0; s < 4; s++) {
      const a0 = a[s], a1 = a[(s + 1) % 4], b0 = b[s], b1 = b[(s + 1) % 4];
      pos.push(...a0, ...a1, ...b1, ...a0, ...b1, ...b0);
      for (const k of [sa, sa, sb, sa, sb, sb]) cl.push(k, k, k);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(cl, 3));
  g.computeVertexNormals();
  // faces must point out of the frame (front +z, outer sides outward): flip the winding if they do not
  const n = g.attributes.normal;
  let up = 0;
  for (let i = 0; i < n.count; i++) up += n.getZ(i);
  if (up < 0) {
    const p = g.attributes.position.array as Float32Array, c = g.attributes.color.array as Float32Array;
    for (let i = 0; i < p.length; i += 9) for (let k = 0; k < 3; k++) {
      const t = p[i + 3 + k]; p[i + 3 + k] = p[i + 6 + k]; p[i + 6 + k] = t;
      const u = c[i + 3 + k]; c[i + 3 + k] = c[i + 6 + k]; c[i + 6 + k] = u;
    }
    g.computeVertexNormals();
  }
  return g;
}
/** gilded salon frame profile for border b and depth d: back edge, outer bead, cove, flat, inner bead, sight slope */
export const GILT_PROFILE = (b: number, d: number): [number, number, number][] => [
  [0, 0, 0.6], [0, d * 0.55, 0.75], [b * 0.06, d * 0.9, 1.05], [b * 0.14, d, 1.15], [b * 0.22, d * 0.86, 0.95], [b * 0.34, d * 0.52, 0.62],
  [b * 0.48, d * 0.6, 0.85], [b * 0.6, d * 0.92, 1.12], [b * 0.7, d * 0.95, 1.1], [b * 0.78, d * 0.7, 0.8], [b * 0.9, d * 0.42, 0.72], [b, d * 0.3, 0.55], [b, 0, 0.4],
];
/** plain dark-wood frame profile */
export const WOOD_PROFILE = (b: number, d: number): [number, number, number][] => [
  [0, 0, 0.6], [0, d * 0.7, 0.8], [b * 0.1, d, 1.1], [b * 0.55, d * 0.85, 1.0], [b * 0.8, d * 0.6, 0.85], [b * 0.95, d * 0.5, 0.9], [b, d * 0.35, 0.7], [b, 0, 0.5],
];
