// <Bolt>: a branching lightning bolt from `from` (cloud) to `to` (strike point) that lands on frame `at`.
// Drawn as screen-space capsules (one instanced quad per path segment; the fragment computes the distance to the
// segment in output pixels), blended with MAX so overlapping segments never stack into bright beads. Each capsule has
// an anti-aliased white-blue core of at least `width` px and a soft blue glow; HDR, so the engine bloom adds a halo.
// Thin far bolts therefore never alias or flicker (the core is never thinner than ~1.6 px at 1080x1920).
// Timing (env.ts boltState): stepped leader on at-2 / at-1 (part of the path, dim), peak at..at+2, then the channel
// cools over ~10 frames (branches first). A PointLight at the strike point follows strikeEnv, so the scene brightens
// from the real source. Path and branches are deterministic from `seed`.
import React, { useMemo } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { useStage } from "../../engine/context";
import { boltState, srng, strikeEnv, V3 } from "./env";

type Seg = { a: THREE.Vector3; b: THREE.Vector3; s: number; w: number; i: number };   // s = position along the path 0..1

/** integer hash -> [0, 1): the random numbers of a path node depend only on (seed, node id, k), so refining the
 *  path for a closer camera adds finer kinks without moving the coarse shape */
function hrand(seed: number, a: number, b: number, k: number) {
  let h = (seed * 374761393 + a * 668265263 + b * 2147483647 + k * 1274126177) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); h = Math.imul(h ^ (h >>> 16), 2246822519); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
type BuildCtx = { eye: THREE.Vector3 | null; view: THREE.Vector3 | null; F: number; out: Seg[]; budget: number; flat: number };
const PX_SPLIT = 7;        // keep subdividing while a segment is longer than this on screen (output px)
const PX_TWIG = 30;        // path pieces 30..240 px long on screen may sprout a small twig
const VIEW_COS = Math.cos((42 * Math.PI) / 180);   // "in view": within 42 deg of the view axis (9:16 frame + margin)
const _m = new THREE.Vector3();
/** screen length of a world segment (rough: distance to the eye at its midpoint) */
const screenLen = (c: BuildCtx, p: THREE.Vector3, q: THREE.Vector3) => {
  if (!c.eye) return 0;
  _m.copy(p).add(q).multiplyScalar(0.5).sub(c.eye);
  return (p.distanceTo(q) * c.F) / Math.max(0.25, _m.length());
};
const inView = (c: BuildCtx, p: THREE.Vector3, q: THREE.Vector3, sl: number) => {
  if (!c.eye || !c.view || sl > 2500) return true;
  for (const v of [p, q, _m.copy(p).add(q).multiplyScalar(0.5)]) {
    const d = v.clone().sub(c.eye), l = d.length();
    if (l < 1e-3 || d.dot(c.view) / l > VIEW_COS) return true;
  }
  return false;
};
type ChanOpts = { minL: number; rough: number; s0: number; s1: number; w: number; I: number; main: boolean; fade: number };
type Node = { a: THREE.Vector3; b: THREE.Vector3; lvl: number; idx: number; t0: number; t1: number; seed: number; o: ChanOpts };
/**
 * Adaptive jagged channels (midpoint displacement in 3D), refined BREADTH-FIRST over a shared budget: always `minL`
 * levels (the far look), then any in-view segment still longer than PX_SPLIT px on screen keeps splitting (up to 17
 * levels; finer levels a little calmer so the path length stays bounded). So a close strike is as finely jagged on
 * screen as a far one. Main-channel pieces 30..240 px long on screen sprout small twigs (refined the same way).
 * Random numbers come from a hash of the node id, so refining never moves the coarse shape.
 */
function refine(c: BuildCtx, roots: Node[]) {
  let q = roots;
  while (q.length) {
    const next: Node[] = [];
    for (const n of q) {
      const { a, b, lvl, idx, t0, t1, seed, o } = n;
      const sl = screenLen(c, a, b);
      const split = lvl < o.minL || (lvl < 17 && sl > PX_SPLIT && c.budget > 0 && inView(c, a, b, sl));
      if (!split) {
        const tm = (t0 + t1) / 2;
        c.out.push({ a, b, s: o.s0 + (o.s1 - o.s0) * t1, w: o.w * (1 - o.fade * tm * 0.45), i: o.main ? 1 : Math.min(0.98, o.I * (1 - o.fade * tm * 0.5)) });
        continue;
      }
      if (lvl >= o.minL) c.budget--;
      const rl = lvl < 8 ? o.rough * (0.7 + 0.2 * lvl) : o.rough * 1.5;
      const L = a.distanceTo(b);
      const m = a.clone().lerp(b, 0.4 + hrand(seed, lvl, idx, 0) * 0.2);
      const d = b.clone().sub(a).normalize();
      const u = new THREE.Vector3(hrand(seed, lvl, idx, 1) - 0.5, hrand(seed, lvl, idx, 2) - 0.5, hrand(seed, lvl, idx, 3) - 0.5).cross(d).normalize();
      if (c.flat > 0 && c.eye) {
        // close strike: kinks mostly sideways on screen, not toward the lens (the path never swings through the camera)
        const e = m.clone().sub(c.eye).normalize();
        u.addScaledVector(e, -u.dot(e) * c.flat);
      }
      m.addScaledVector(u, (hrand(seed, lvl, idx, 4) - 0.5) * 2 * rl * L);
      const tm = (t0 + t1) / 2;
      // a small side twig off a piece that is long on screen (close strikes get the fine twigs a far bolt shows)
      if (o.main && lvl >= 5 && sl > PX_TWIG && sl < PX_TWIG * 8 && hrand(seed, lvl, idx, 9) < 0.16 && c.budget > 40) {
        const side = new THREE.Vector3(hrand(seed, lvl, idx, 10) - 0.5, -0.3, hrand(seed, lvl, idx, 11) - 0.5).normalize();
        const dir = d.clone().multiplyScalar(0.6).addScaledVector(side, 0.85).normalize();
        const tl = L * (0.35 + 0.55 * hrand(seed, lvl, idx, 12));
        const ts = o.s0 + (o.s1 - o.s0) * tm;
        next.push({ a: m.clone(), b: m.clone().addScaledVector(dir, tl), lvl: 0, idx: 0, t0: 0, t1: 1, seed: (seed * 31 + lvl * 977 + idx) | 0,
          o: { minL: 3, rough: 0.4, s0: ts, s1: ts + 0.05, w: 0.5, I: 0.5, main: false, fade: 1 } });
      }
      next.push({ a, b: m, lvl: lvl + 1, idx: idx * 2, t0, t1: tm, seed, o }, { a: m, b, lvl: lvl + 1, idx: idx * 2 + 1, t0: tm, t1, seed, o });
    }
    q = next;
  }
}
const chan = (p: THREE.Vector3, q: THREE.Vector3, seed: number, o: ChanOpts): Node => ({ a: p, b: q, lvl: 0, idx: 0, t0: 0, t1: 1, seed, o });

/** the whole bolt: main channel + `branches` big branches (each with a twig), all adaptive to the eye */
export function buildBolt(from: V3, to: V3, seed: number, branches: number, levels: number, eye: V3 | null, F: number, view: V3 | null = null): Seg[] {
  const r = srng(seed * 7 + 3);
  const A = new THREE.Vector3(...from), B = new THREE.Vector3(...to), L = A.distanceTo(B);
  const c: BuildCtx = { eye: eye ? new THREE.Vector3(...eye) : null, view: view ? new THREE.Vector3(...view).normalize() : null, F, out: [], budget: 2600,
    flat: eye ? 0.85 * Math.max(0, Math.min(1, (60 - B.distanceTo(new THREE.Vector3(...eye))) / 30)) : 0 };
  refine(c, [chan(A, B, seed * 7 + 3, { minL: levels, rough: 0.3, s0: 0, s1: 1, w: 1, I: 1, main: true, fade: 0 })]);
  // points along the main channel by path parameter
  const mainSegs = c.out.filter((sg) => sg.i >= 1).sort((x, y) => x.s - y.s);
  const pointAt = (t: number) => (mainSegs.find((sg) => sg.s >= t) ?? mainSegs[mainSegs.length - 1]).b.clone();
  const down = B.clone().sub(A).normalize();
  c.budget += 1400;
  for (let k = 0; k < branches; k++) {
    const t0 = 0.06 + ((k + r() * 0.8) / Math.max(1, branches)) * 0.86;
    const p0 = pointAt(t0);
    const side = new THREE.Vector3(r() - 0.5, (r() - 0.5) * 0.3, r() - 0.5).normalize();
    const dir = down.clone().multiplyScalar(0.75).addScaledVector(side, 0.75 + r() * 0.5).normalize();
    const len = L * (0.1 + r() * 0.22) * (1 - t0 * 0.75);
    const p1 = p0.clone().addScaledVector(dir, len);
    const w = 0.62 - r() * 0.15, I = 0.55 + r() * 0.25, bs = seed * 101 + k * 13 + 5;
    const n0 = c.out.length;
    refine(c, [chan(p0, p1, bs, { minL: 5, rough: 0.38, s0: t0, s1: t0 + (len / L) * 0.9, w, I, main: false, fade: 1 })]);
    // one twig off the middle of the branch
    if (r() < 0.6) {
      const brs = c.out.slice(n0);
      const q0 = brs[Math.floor(brs.length * (0.3 + r() * 0.3))]?.b ?? p0;
      const d2 = dir.clone().addScaledVector(new THREE.Vector3(r() - 0.5, -0.4, r() - 0.5), 0.9).normalize();
      refine(c, [chan(q0.clone(), q0.clone().addScaledVector(d2, len * (0.25 + r() * 0.25)), bs + 1, { minL: 4, rough: 0.4, s0: t0 + 0.1, s1: t0 + 0.2, w: w * 0.6, I: I * 0.6, main: false, fade: 1 })]);
    }
  }
  return c.out;
}

const boltMat = (glow: boolean) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, fog: false,
  side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  uniforms: {
    uProg: { value: 1 }, uI: { value: 1 }, uBranch: { value: 1 }, uW: { value: 2.2 }, uWorldW: { value: 0.04 },
    uGlowPx: { value: 26 }, uCore: { value: new THREE.Vector3(1, 1, 1) }, uGlowCol: { value: new THREE.Vector3(0.5, 0.65, 1) },
    uCoreI: { value: 10 }, uGlowI: { value: 0.9 }, uNear: { value: 0.1 },
  },
  vertexShader: /* glsl */ `
    attribute vec3 aA; attribute vec3 aB; attribute vec3 aS;   // aS = (s along path, width scale, intensity)
    uniform float uProg, uW, uWorldW, uGlowPx, uNear;
    varying vec2 vPx; varying vec2 vA; varying vec2 vB; varying float vW; varying float vI;
    const vec2 RES = vec2(1080.0, 1920.0);
    vec3 clipNear(vec3 p, vec3 q) { if (p.z > -uNear) { float t = (-uNear - p.z) / (q.z - p.z); return mix(p, q, clamp(t, 0.0, 1.0)); } return p; }
    void main() {
      vec3 a = (modelViewMatrix * vec4(aA, 1.0)).xyz, b = (modelViewMatrix * vec4(aB, 1.0)).xyz;
      bool off = (a.z > -uNear && b.z > -uNear) || aS.x > uProg + 0.001;
      vec3 a2 = clipNear(a, b), b2 = clipNear(b, a);
      vec4 ca = projectionMatrix * vec4(a2, 1.0), cb = projectionMatrix * vec4(b2, 1.0);
      vec2 pa = (ca.xy / ca.w * 0.5 + 0.5) * RES, pb = (cb.xy / cb.w * 0.5 + 0.5) * RES;
      // width: the projected world width, never below uW px
      float depth = max(-0.5 * (a2.z + b2.z), uNear);
      float wpx = max(uW, uWorldW * projectionMatrix[1][1] * 960.0 / depth) * aS.y;
      float R = ${glow ? "uGlowPx * max(aS.y, 0.6) * 2.2 + wpx" : "wpx + 2.0"};
      vec2 d = pb - pa; float L = length(d); vec2 dir = L > 1e-3 ? d / L : vec2(0.0, 1.0); vec2 nrm = vec2(-dir.y, dir.x);
      // position.x: -1 = end a, +1 = end b; position.y: side
      vec2 base = position.x < 0.0 ? pa - dir * R : pb + dir * R;
      vec2 px = base + nrm * position.y * R;
      float z = position.x < 0.0 ? ca.z / ca.w : cb.z / cb.w;
      gl_Position = off ? vec4(2.0, 2.0, 2.0, 1.0) : vec4(px / RES * 2.0 - 1.0, z, 1.0);
      vPx = px; vA = pa; vB = pb; vW = wpx; vI = aS.z;
    }`,
  fragmentShader: /* glsl */ `
    uniform float uI, uBranch, uGlowPx, uCoreI, uGlowI; uniform vec3 uCore, uGlowCol;
    varying vec2 vPx; varying vec2 vA; varying vec2 vB; varying float vW; varying float vI;
    void main() {
      vec2 ab = vB - vA; float t = clamp(dot(vPx - vA, ab) / max(dot(ab, ab), 1e-4), 0.0, 1.0);
      float d = length(vPx - (vA + ab * t));
      float k = vI >= 0.99 ? uI : uI * uBranch * vI;
      ${glow
        ? `float G = uGlowPx * max(vW / 2.4, 1.0);
           float g = exp(-pow(d / (G * 0.28), 2.0)) * 0.6 + exp(-pow(d / (G * 0.9), 2.0)) * 0.4;
           g *= 1.0 - smoothstep(G * 1.4, G * 2.2, d);
           gl_FragColor = vec4(uGlowCol * uGlowI * g * k, 1.0);`
        : `float h = vW * 0.5;
           float core = 1.0 - smoothstep(h - 0.8, h + 0.8, d);
           float coverage = min(1.0, vW / 1.6);
           gl_FragColor = vec4(mix(uGlowCol, uCore, 0.85) * uCoreI * core * k * coverage, 1.0);`}
    }`,
});

export type BoltProps = {
  from: V3; to: V3;          // cloud end, strike point (world)
  at: number;                // strike frame (absolute)
  f?: number;                // frame (default: the stage frame)
  seed?: number;
  branches?: number;         // default 5
  detail?: number;           // minimum subdivision levels of the main channel (default 8). Finer detail is added
                             // automatically where the bolt is long on screen (close strikes): no need to set it
  width?: number;            // core width in px at 1080x1920 (default 2.4; the core is never thinner)
  worldWidth?: number;       // core width in metres when close (default 0.05)
  glow?: number;             // glow radius in px (default 30)
  intensity?: number;        // brightness scale (default 1)
  light?: number;            // PointLight intensity (candela) at the peak, default 10; illuminance = light / d^2 (the
                             // storm key is ~1.5): a hit 1.5 m from a face ~5-10, a tree 10 m away ~150; 0 = no light
  lightAt?: V3;              // where the light sits (default: 1.5 m above `to`)
  lightColor?: string;
  over?: boolean;            // draw on top of everything (no depth test): a strike right on a character in close-up
  color?: string;            // glow colour (default soft blue)
};
/** a lightning bolt; see header. Everything at frame f is a pure function of (f, at, seed). */
export const Bolt: React.FC<BoltProps> = (p) => {
  const st = useStage();
  const { camera } = useThree();
  const f = p.f ?? st.f;
  // the eye used for the adaptive detail, quantised (grid ~1/6 of its distance to the strike point, power-of-2 steps)
  // so it stays the same over the bolt's short life on a slowly moving camera -> the path never changes mid-strike
  const cp = st.cam.pos, dTo = Math.hypot(cp[0] - p.to[0], cp[1] - p.to[1], cp[2] - p.to[2]);
  const g = Math.pow(2, Math.round(Math.log2(Math.max(0.25, dTo / 6))));
  const eye: V3 = [Math.round(cp[0] / g) * g, Math.round(cp[1] / g) * g, Math.round(cp[2] / g) * g];
  const fov = (camera as THREE.PerspectiveCamera).fov ?? 50;
  const F = Math.pow(2, Math.round(Math.log2(960 / Math.tan((fov * Math.PI) / 360)) * 4) / 4);
  const lk = st.cam.look, vl = Math.hypot(lk[0] - cp[0], lk[1] - cp[1], lk[2] - cp[2]) || 1;
  const view: V3 = [0, 1, 2].map((i) => Math.round(((lk[i] - cp[i]) / vl) * 10) / 10) as V3;
  const segs = useMemo(() => buildBolt(p.from, p.to, p.seed ?? 1, p.branches ?? 5, p.detail ?? 8, eye, F, view),
    [p.from[0], p.from[1], p.from[2], p.to[0], p.to[1], p.to[2], p.seed, p.branches, p.detail, eye[0], eye[1], eye[2], F, view[0], view[1], view[2]]); // eslint-disable-line react-hooks/exhaustive-deps
  const parts = useMemo(() => {
    const quad = new THREE.BufferGeometry();
    quad.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    quad.setIndex([0, 1, 2, 0, 2, 3]);
    const g = new THREE.InstancedBufferGeometry();
    g.index = quad.index; g.setAttribute("position", quad.attributes.position);
    const A = new Float32Array(segs.length * 3), B = new Float32Array(segs.length * 3), S = new Float32Array(segs.length * 3);
    segs.forEach((s, i) => { A.set([s.a.x, s.a.y, s.a.z], i * 3); B.set([s.b.x, s.b.y, s.b.z], i * 3); S.set([s.s, s.w, s.i], i * 3); });
    g.setAttribute("aA", new THREE.InstancedBufferAttribute(A, 3));
    g.setAttribute("aB", new THREE.InstancedBufferAttribute(B, 3));
    g.setAttribute("aS", new THREE.InstancedBufferAttribute(S, 3));
    g.instanceCount = segs.length;
    const glow = new THREE.Mesh(g, boltMat(true)), core = new THREE.Mesh(g, boltMat(false));
    glow.frustumCulled = false; core.frustumCulled = false;
    glow.renderOrder = 30; core.renderOrder = 31;
    const light = new THREE.PointLight("#cfe0ff", 0, 0, 2);
    return { glow, core, light };
  }, [segs]);
  const bs = boltState(f, p.at);
  const env = strikeEnv(f, p.at);
  const k = p.intensity ?? 1;
  const glowCol = new THREE.Color(p.color ?? "#b4c4ff");
  for (const m of [parts.glow.material, parts.core.material] as THREE.ShaderMaterial[]) {
    const u = m.uniforms;
    u.uProg.value = bs.prog; u.uI.value = bs.I * k; u.uBranch.value = bs.branchI;
    u.uW.value = p.width ?? 2.4; u.uWorldW.value = p.worldWidth ?? 0.05; u.uGlowPx.value = p.glow ?? 30;
    (u.uGlowCol.value as THREE.Vector3).set(glowCol.r, glowCol.g, glowCol.b);
    u.uNear.value = (camera as THREE.PerspectiveCamera).near ?? 0.1;
    m.depthTest = !p.over;
  }
  parts.glow.visible = parts.core.visible = bs.I > 0.001;
  const la = p.lightAt ?? [p.to[0], p.to[1] + 1.5, p.to[2]];
  parts.light.position.set(...la);
  parts.light.color.set(p.lightColor ?? "#cfe0ff");
  parts.light.intensity = (p.light ?? 10) * env;
  return (
    <>
      <primitive object={parts.glow} dispose={null} />
      <primitive object={parts.core} dispose={null} />
      {(p.light ?? 10) > 0 && <primitive object={parts.light} dispose={null} />}
    </>
  );
};
