// Shared helpers for the Glitch History worlds (src/world): seeded random, value noise (JS + GLSL twins), a module
// cache for heavy geometry (built once per page, reused by every shot / canvas), the per-frame clock and wind uniforms
// shared by all swaying foliage, and the camera near/far range (set DURING RENDER, never in an effect).
import * as THREE from "three";
import { useThree } from "@react-three/fiber";

export type V3 = [number, number, number];

// ---------------------------------------------------------------- numbers
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const lerp3 = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/** mulberry32: deterministic 0..1 stream */
export const rng = (seed: number) => {
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
export const hash2 = (x: number, z: number, s = 0) => { const v = Math.sin(x * 127.1 + z * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
/** smooth value noise in -1..1 */
export function vnoise(x: number, z: number, s = 0) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz, s), b = hash2(ix + 1, iz, s), c = hash2(ix, iz + 1, s), d = hash2(ix + 1, iz + 1, s);
  return (a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz) * 2 - 1;
}
export function fbm(x: number, z: number, oct = 4, s = 0) {
  let v = 0, a = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { v += a * vnoise(x * f, z * f, s + i * 13); f *= 2.03; a *= 0.5; }
  return v;
}

export const NOISE_GLSL = /* glsl */ `
float ghHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float ghNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  float a = ghHash(i), b = ghHash(i + vec2(1.0, 0.0)), c = ghHash(i + vec2(0.0, 1.0)), d = ghHash(i + vec2(1.0, 1.0));
  return (a + (b - a) * u.x + (c - a) * u.y + (a - b - c + d) * u.x * u.y) * 2.0 - 1.0;
}
float ghFbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * ghNoise(p); p = p * 2.03 + 17.1; a *= 0.5; } return v; }
`;

// ---------------------------------------------------------------- colours
const _c = new THREE.Color();
/** a colour with a little seeded hue / saturation / lightness jitter (linear THREE.Color) */
export const jitter = (hex: string, r: () => number, h = 0.02, s = 0.06, l = 0.06, out = new THREE.Color()) => {
  out.set(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  out.getHSL(hsl);
  return out.setHSL(hsl.h + (r() - 0.5) * 2 * h, clamp(hsl.s + (r() - 0.5) * 2 * s), clamp(hsl.l + (r() - 0.5) * 2 * l));
};
export const mixHex = (a: string, b: string, t: number) => "#" + _c.set(a).lerp(new THREE.Color(b), t).getHexString();

// ---------------------------------------------------------------- module cache
const cache = new Map<string, unknown>();
/** build once per page (geometry, textures, materials shared by every shot and canvas) */
export const memo = <T,>(key: string, make: () => T): T => {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key) as T;
};

// ---------------------------------------------------------------- clock + wind (shared uniforms)
/** one set of uniforms for every swaying material; written during render by <WorldClock> / the location components */
export const WIND = {
  uTime: { value: 0 },
  uWind: { value: 0.35 },          // 0 calm .. 1 storm
  uWindDir: { value: new THREE.Vector2(0.8, 0.6) },
  uWet: { value: 0 },              // 0 dry .. 1 soaked (rain): darker, glossier ground, bark and leaves
};
/** every location root calls this once per render: clock, wind, wetness (the uniforms are shared by all worlds) */
export const setClock = (f: number, wind = 0.35, wet = 0, fps = 30) => { WIND.uTime.value = f / fps; WIND.uWind.value = wind; WIND.uWet.value = wet; };

/** camera clip range, set during render (deep worlds need far > the engine's 1000 m; close leaves need a small near) */
export function useCamRange(near: number, far: number) {
  const { camera } = useThree();
  const c = camera as THREE.PerspectiveCamera;
  if (c.near !== near || c.far !== far) { c.near = near; c.far = far; c.updateProjectionMatrix(); }
}
/** near plane that follows the camera's clearance above the ground: tiny in the leaves, larger high up (depth precision) */
export const nearFor = (clearance: number) => clamp(clearance * 0.012, 0.04, 3);

// ---------------------------------------------------------------- geometry helpers
/** paint every vertex of a geometry one colour (adds a color attribute) */
export function paintGeo(g: THREE.BufferGeometry, col: THREE.Color | string, shade?: (x: number, y: number, z: number) => number) {
  const c = typeof col === "string" ? new THREE.Color(col) : col;
  const p = g.attributes.position, n = p.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const k = shade ? shade(p.getX(i), p.getY(i), p.getZ(i)) : 1;
    a[i * 3] = c.r * k; a[i * 3 + 1] = c.g * k; a[i * 3 + 2] = c.b * k;
  }
  g.setAttribute("color", new THREE.BufferAttribute(a, 3));
  return g;
}
/** strip everything but position / normal / color (so different builders can be merged) */
export function slim(g: THREE.BufferGeometry) {
  const o = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(o.attributes)) if (k !== "position" && k !== "normal" && k !== "color") o.deleteAttribute(k);
  if (!o.attributes.normal) o.computeVertexNormals();
  return o;
}
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
/** compose a matrix from position, euler (rad, YXZ) and scale */
export const mat4 = (p: V3, rot: V3 = [0, 0, 0], s: number | V3 = 1, out = new THREE.Matrix4()) =>
  out.compose(_p.set(...p), _q.setFromEuler(_e.set(rot[0], rot[1], rot[2], "YXZ")), typeof s === "number" ? _s.set(s, s, s) : _s.set(...s));
export const tmpM4 = _m4;

/** instanced mesh from matrices (+ optional per-instance colours); frustum culling off (bounding sphere of the template) */
export function instanced(geo: THREE.BufferGeometry, mat: THREE.Material, mats: THREE.Matrix4[], cols?: THREE.Color[], shadows: [boolean, boolean] = [true, true]) {
  const m = new THREE.InstancedMesh(geo, mat, Math.max(1, mats.length));
  mats.forEach((x, i) => m.setMatrixAt(i, x));
  if (cols) cols.forEach((c, i) => m.setColorAt(i, c));
  m.count = mats.length;
  m.instanceMatrix.needsUpdate = true;
  if (m.instanceColor) m.instanceColor.needsUpdate = true;
  m.castShadow = shadows[0]; m.receiveShadow = shadows[1];
  m.frustumCulled = false;
  return m;
}
