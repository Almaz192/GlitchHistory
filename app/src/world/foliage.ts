// Procedural toy-like tropical vegetation, all real geometry (no alpha cards: clean silhouettes, no cut-out aliasing
// under DOF), vertex-coloured, matte. Builders return merged BufferGeometries (position / normal / color) in a local
// frame (base at the origin, up = +y); locations instance them. Materials sway in the shared wind (util WIND) and
// leaves get a soft backlit glow when the camera looks toward the sun through them (uLeafLift, uSunView).
import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { clamp, fbm, jitter, memo, NOISE_GLSL, rng, slim, V3, WIND } from "./util";

type C = THREE.Color;
const col = (h: string) => new THREE.Color(h);
const merge = (gs: THREE.BufferGeometry[]) => { const m = mergeGeometries(gs.map(slim), false)!; gs.forEach((g) => g.dispose()); return m; };

// ---------------------------------------------------------------- materials
export const LEAF_U = { uLeafLift: { value: 0.4 }, uSunView: { value: new THREE.Vector3(0, 1, 0) } };
/** world sun direction -> view space, written during render by the location (camera of this frame) */
export function setLeafLight(sunDir: V3, lift: number, cam: THREE.Camera) {
  const v = LEAF_U.uSunView.value.set(...sunDir).transformDirection(cam.matrixWorldInverse);
  LEAF_U.uSunView.value.copy(v);
  LEAF_U.uLeafLift.value = lift;
}

type SwayKind = "leaf" | "tree" | "none";
function swayMat(kind: SwayKind, o: { rough?: number; side?: THREE.Side; lift?: boolean; amp?: number; leafy?: boolean; mottle?: boolean }) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: o.rough ?? 0.85, metalness: 0, side: o.side ?? THREE.FrontSide });
  const amp = o.amp ?? 1;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = WIND.uTime; sh.uniforms.uWind = WIND.uWind; sh.uniforms.uWindDir = WIND.uWindDir; sh.uniforms.uWet = WIND.uWet;
    sh.uniforms.uLeafLift = LEAF_U.uLeafLift; sh.uniforms.uSunView = LEAF_U.uSunView;
    if (kind !== "none") sh.vertexShader = sh.vertexShader.replace("#include <common>", `#include <common>
      uniform float uTime, uWind; uniform vec2 uWindDir;`).replace("#include <begin_vertex>", `#include <begin_vertex>
      {
        #ifdef USE_INSTANCING
          vec3 iP = instanceMatrix[3].xyz;
        #else
          vec3 iP = modelMatrix[3].xyz;
        #endif
        float ph = dot(iP, vec3(0.37, 0.11, 0.53));
        float w = uWind * ${amp.toFixed(3)};
        ${kind === "tree"
          ? `float h = max(position.y, 0.0);
             float b = h * h * 0.0016 * (0.6 + 0.4 * sin(uTime * 0.9 + ph)) * w;
             transformed.xz += uWindDir * b + vec2(sin(uTime * 1.7 + ph * 2.0), cos(uTime * 1.3 + ph)) * h * 0.004 * w;
             float r = length(position.xz);
             transformed.y += sin(uTime * 2.3 + ph + position.x * 0.8) * r * 0.012 * w;`
          : `float r = length(position);
             transformed += vec3(sin(uTime * 3.1 + ph * 3.0 + position.z * 2.1), sin(uTime * 3.7 + ph * 2.0 + position.x * 1.7) * 0.7,
                                 cos(uTime * 2.9 + ph + position.y * 1.9)) * r * 0.035 * w;`}
      }`);
    if (o.leafy) {
      sh.vertexShader = sh.vertexShader.replace("#include <common>", `#include <common>
        varying vec3 vObjP;`).replace("#include <begin_vertex>", `#include <begin_vertex>
        vObjP = position;`);
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
        varying vec3 vObjP;
        ${NOISE_GLSL}`).replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        vec3 q = vObjP * 5.0;
        float lv = (ghNoise(q.xz + q.y * 0.7) + ghNoise(q.zy * 1.13 + q.x * 0.6 + 3.1) + ghNoise(q.yx * 0.93 + q.z * 0.8 + 7.7)) / 3.0;
        normal = normalize(normal - vec3(dFdx(lv), dFdy(lv), 0.0) * 1.6);`).replace("#include <color_fragment>", `#include <color_fragment>
        {
          vec3 q = vObjP * 5.0;
          float lc = (ghNoise(q.xz + q.y * 0.7) + ghNoise(q.zy * 1.13 + q.x * 0.6 + 3.1) + ghNoise(q.yx * 0.93 + q.z * 0.8 + 7.7)) / 3.0;
          float l2 = ghNoise(vObjP.xz * 13.0 + vObjP.y * 9.0);
          diffuseColor.rgb *= 0.86 + 0.42 * lc + 0.08 * l2;
        }`);
    }
    if (o.mottle) {
      sh.vertexShader = sh.vertexShader.replace("#include <common>", `#include <common>
        varying vec3 vWP;`).replace("#include <project_vertex>", `#include <project_vertex>
        vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
        varying vec3 vWP;
        ${NOISE_GLSL}`).replace("#include <color_fragment>", `#include <color_fragment>
        {
          float fade = 1.0 - smoothstep(14.0, 45.0, length(vWP - cameraPosition));
          vec2 q = vWP.xz;
          float a = ghNoise(q * 1.7), b = ghNoise(q * 4.3 + 7.0), c = ghNoise(q * 0.6 + 3.0);
          vec3 tint = mix(vec3(1.0), vec3(1.25, 1.05, 0.7), smoothstep(0.15, 0.6, a));      // ochre litter
          tint = mix(tint, vec3(0.75, 1.12, 0.7), smoothstep(0.2, 0.65, c) * 0.7);           // moss
          diffuseColor.rgb *= mix(vec3(1.0), tint * (0.82 + 0.3 * b), fade);
        }`);
    }
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
      uniform float uLeafLift, uWet; uniform vec3 uSunView;`)
      .replace("#include <color_fragment>", `#include <color_fragment>
      diffuseColor.rgb *= mix(1.0, ${kind === "none" ? "0.58" : "0.8"}, uWet);`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
      roughnessFactor = mix(roughnessFactor, ${kind === "none" ? "0.4" : "0.42"}, uWet);`);
    if (o.lift) sh.fragmentShader = sh.fragmentShader.replace("#include <opaque_fragment>", `
        {
          float bl = pow(max(dot(-normalize(vViewPosition), uSunView), 0.0), 4.0);
          outgoingLight += diffuseColor.rgb * vec3(1.0, 0.95, 0.6) * uLeafLift * (0.25 + 1.1 * bl);
        }
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `gh-${kind}-${amp}-${o.lift ? 1 : 0}-${o.leafy ? 1 : 0}-${o.mottle ? 1 : 0}`;
  return m;
}
export const MATS = () => memo("gh-mats", () => ({
  leaf: swayMat("leaf", { side: THREE.DoubleSide, rough: 0.78, lift: true }),
  leafStill: swayMat("leaf", { side: THREE.DoubleSide, rough: 0.78, lift: true, amp: 0.25 }),
  palm: swayMat("tree", { side: THREE.DoubleSide, rough: 0.8, lift: true }),
  plant: swayMat("tree", { side: THREE.DoubleSide, rough: 0.7, lift: true, amp: 2.5 }),
  crown: swayMat("tree", { rough: 0.9, lift: true, amp: 0.3, leafy: true }),
  bark: swayMat("none", { rough: 0.95 }),
  ground: swayMat("none", { rough: 0.97, mottle: true }),
  litter: swayMat("none", { rough: 0.9, side: THREE.DoubleSide }),
  sand: swayMat("none", { rough: 0.95 }),
}));

// ---------------------------------------------------------------- leaves
export type LeafShape = "lance" | "oval" | "heart" | "palmlet";
const shapeFn: Record<LeafShape, (t: number) => number> = {
  lance: (t) => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.7)), 0.8),
  oval: (t) => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.85)), 0.7),
  heart: (t) => Math.pow(Math.sin(Math.PI * (0.22 + 0.78 * t)), 0.75) * (1 - 0.1 * t),
  palmlet: (t) => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.55)), 0.6),
};
export type LeafOpts = { L: number; W: number; n?: number; fold?: number; droop?: number; shape?: LeafShape; base: C; tip: C; edge?: number };
/** one leaf blade along +z, upper side +y, V-folded along the midrib and drooping toward the tip */
export function leafBlade(o: LeafOpts) {
  const n = o.n ?? 6, sh = shapeFn[o.shape ?? "lance"], pos: number[] = [], cl: number[] = [], idx: number[] = [];
  const e = o.edge ?? 1.08, c = new THREE.Color();
  for (let i = 0; i <= n; i++) {
    const t = i / n, z = o.L * t * (1 - 0.06 * t), w = sh(t) * o.W * 0.5, y = -(o.droop ?? 0.25) * o.L * t * t, f = (o.fold ?? 0.3) * w;
    c.copy(o.base).lerp(o.tip, t);
    pos.push(-w, y - f, z, 0, y + f * 0.15, z, w, y - f, z);
    cl.push(c.r * e, c.g * e, c.b * e, c.r * 0.86, c.g * 0.86, c.b * 0.86, c.r * e, c.g * e, c.b * e);
  }
  for (let i = 0; i < n; i++) {
    const a = i * 3, b = (i + 1) * 3;
    idx.push(a, b, a + 1, a + 1, b, b + 1, a + 1, b + 1, a + 2, a + 2, b + 1, b + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(cl, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** a spray of leaves radiating from the origin, domed toward +y (the unit a crown is built from) */
export function leafCluster(seed: number, o: { count: number; L: number; W: number; up?: number; spread?: number; shape?: LeafShape; pal: string[]; droop?: number }) {
  const r = rng(seed), gs: THREE.BufferGeometry[] = [];
  for (let i = 0; i < o.count; i++) {
    const yaw = (i / o.count) * Math.PI * 2 + (r() - 0.5) * 0.7, inner = i % 3 === 0;
    const pitch = (o.up ?? 0.45) + (r() - 0.5) * (o.spread ?? 0.6) + (inner ? 0.5 : 0);
    const L = o.L * (0.75 + r() * 0.45) * (inner ? 0.8 : 1), base = jitter(o.pal[Math.floor(r() * o.pal.length)], r, 0.015, 0.05, 0.05);
    const g = leafBlade({ L, W: o.W * (0.8 + r() * 0.35), n: 5, fold: 0.28, droop: o.droop ?? 0.22, shape: o.shape, base: base.clone().multiplyScalar(0.72), tip: base.clone().multiplyScalar(1.12) });
    g.rotateX(-pitch);
    g.rotateY(yaw);
    g.translate((r() - 0.5) * 0.12, (r() - 0.5) * 0.1, (r() - 0.5) * 0.12);
    gs.push(g);
  }
  return merge(gs);
}

// ---------------------------------------------------------------- tubes (trunks, branches, vines, stems)
/** a tube along points with a radius per point (+ optional per-vertex colour fn of (t, angle)) */
export function tube(pts: THREE.Vector3[], rad: (t: number, a: number) => number, seg = 8, colFn?: (t: number, a: number, p: THREE.Vector3) => C, cap = false) {
  const n = pts.length, pos: number[] = [], cl: number[] = [], idx: number[] = [];
  let prevN = new THREE.Vector3(1, 0, 0);
  const T = new THREE.Vector3(), B = new THREE.Vector3(), Nn = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    T.subVectors(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]).normalize();
    // parallel transport of the normal
    Nn.copy(prevN).sub(v.copy(T).multiplyScalar(prevN.dot(T))).normalize();
    if (Nn.lengthSq() < 1e-6) Nn.set(0, 0, 1);
    prevN.copy(Nn);
    B.crossVectors(T, Nn);
    const t = i / (n - 1);
    for (let k = 0; k <= seg; k++) {
      const a = (k / seg) * Math.PI * 2, r = rad(t, a);
      v.copy(pts[i]).addScaledVector(Nn, Math.cos(a) * r).addScaledVector(B, Math.sin(a) * r);
      pos.push(v.x, v.y, v.z);
      const c = colFn ? colFn(t, a, v) : col("#806650");
      cl.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < seg; k++) {
    const a = i * (seg + 1) + k, b = a + seg + 1;
    idx.push(a, a + 1, b, a + 1, b + 1, b);
  }
  if (cap) {   // separate vertices (flat normal), pale cut wood, facing out of the tube's end
    const c0 = pos.length / 3, p = pts[n - 1], last = (n - 1) * (seg + 1), cc = new THREE.Color("#7e664c");
    pos.push(p.x, p.y, p.z); cl.push(cc.r, cc.g, cc.b);
    for (let k = 0; k <= seg; k++) { pos.push(pos[(last + k) * 3], pos[(last + k) * 3 + 1], pos[(last + k) * 3 + 2]); const c = cc.clone().multiplyScalar(0.8 + 0.2 * Math.sin(k * 2.1)); cl.push(c.r, c.g, c.b); }
    for (let k = 0; k < seg; k++) idx.push(c0 + 1 + k + 1, c0, c0 + 1 + k);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(cl, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const bezier = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, n: number) => {
  const out: THREE.Vector3[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t;
    out.push(new THREE.Vector3().addScaledVector(a, u * u * u).addScaledVector(b, 3 * u * u * t).addScaledVector(c, 3 * u * t * t).addScaledVector(d, t * t * t));
  }
  return out;
};

const BARK = ["#8a7664", "#7c6a58", "#958068", "#6e6054"];
export type TreeSpec = { base: V3; height: number; radius: number; lean: V3; buttress: number; branches: number; seed: number; crown: { c: V3; r: [number, number, number] } };
/** a rainforest trunk (taper, slight S-bend, buttress fins, moss at the foot) + branches reaching into its crown */
export function trunkGeo(t: TreeSpec) {
  const r = rng(t.seed), gs: THREE.BufferGeometry[] = [];
  const b = new THREE.Vector3(...t.base), top = new THREE.Vector3(...t.crown.c).add(new THREE.Vector3(0, -t.crown.r[1] * 0.35, 0));
  const mid1 = b.clone().lerp(top, 0.35).add(new THREE.Vector3((r() - 0.5) * 0.8, 0, (r() - 0.5) * 0.8));
  const mid2 = b.clone().lerp(top, 0.7).add(new THREE.Vector3((r() - 0.5) * 0.8, 0, (r() - 0.5) * 0.8));
  const spine = bezier(b.clone().add(new THREE.Vector3(0, -0.4, 0)), mid1, mid2, top, 18);
  const bark = jitter(BARK[Math.floor(r() * BARK.length)], r, 0.01, 0.04, 0.05), moss = col("#4f6a34"), lichen = col("#9aa28a");
  const fins = 4 + Math.floor(r() * 3), ph = r() * 6;
  gs.push(tube(spine, (tt, a) => {
    const h = tt * (t.height + 0.4);
    const flare = t.buttress * Math.exp(-h / 0.9) * Math.pow(Math.abs(Math.cos((a * fins) / 2 + ph)), 6);
    return t.radius * (1 - 0.55 * tt) * (1 + 0.25 * Math.exp(-h / 0.5)) + flare;
  }, 12, (tt, a, p) => {
    const h = tt * t.height, streak = 0.88 + 0.12 * Math.sin(a * 7 + p.y * 0.7 + ph) + 0.06 * fbm(a * 2, p.y * 0.8, 2, t.seed);
    const c = bark.clone().multiplyScalar(streak);
    c.lerp(moss, clamp(1 - h / 2.2) * 0.75 + clamp(0.35 + 0.3 * Math.sin(a * 3 + ph)) * 0.25 * (h < 8 ? 1 : 0));
    if (Math.sin(a * 5 + p.y * 1.3 + ph * 2) > 0.85) c.lerp(lichen, 0.4);
    return c;
  }));
  // branches into the crown
  for (let i = 0; i < t.branches; i++) {
    const a = (i / t.branches) * Math.PI * 2 + r() * 0.8, out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const s = top.clone().add(new THREE.Vector3(0, -r() * t.crown.r[1] * 0.5, 0));
    const e = new THREE.Vector3(...t.crown.c).addScaledVector(out, t.crown.r[0] * (0.55 + r() * 0.3)).add(new THREE.Vector3(0, t.crown.r[1] * (0.05 + r() * 0.35), 0));
    const c1 = s.clone().lerp(e, 0.4).add(new THREE.Vector3(0, 0.6, 0));
    const rr = t.radius * (0.38 + r() * 0.18);
    gs.push(tube(bezier(s, c1, c1.clone().lerp(e, 0.5), e, 8), (tt) => rr * (1 - 0.75 * tt), 6, () => bark.clone().multiplyScalar(0.92)));
  }
  return merge(gs);
}

// ---------------------------------------------------------------- palms
/** coconut palm: curved ringed trunk, a crown of drooping pinnate fronds, a few coconuts */
export function palmGeo(seed: number, o: { height: number; lean: number; fronds?: number; frondL?: number; young?: boolean }) {
  const r = rng(seed), gs: THREE.BufferGeometry[] = [], H = o.height, lean = o.lean;
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 16; i++) { const t = i / 16; pts.push(new THREE.Vector3(lean * Math.pow(t, 1.7), H * t, lean * 0.15 * Math.sin(t * 3))); }
  const trunkC = jitter("#8f7b64", r, 0.01, 0.05, 0.04), ringC = trunkC.clone().multiplyScalar(0.72);
  gs.push(tube(pts, (t) => 0.17 * (1 - 0.32 * t) * (1 + 0.5 * Math.exp(-t * 30)) * (o.height / 9) ** 0.5, 8, (t, a, p) => {
    const ring = Math.pow(0.5 + 0.5 * Math.sin(p.y * 9), 6);
    return trunkC.clone().lerp(ringC, ring * 0.8).multiplyScalar(0.95 + 0.05 * Math.sin(a * 3));
  }));
  const top = pts[pts.length - 1], nF = o.fronds ?? 12, Lf = o.frondL ?? 3.4 * (o.height / 9) ** 0.4;
  const greens = ["#4f8a36", "#5c963c", "#467e32", "#6a9e40"];
  for (let i = 0; i < nF; i++) {
    const yaw = (i / nF) * Math.PI * 2 + (r() - 0.5) * 0.4, dead = !o.young && i % 6 === 5;
    const droop = dead ? 1.4 : 0.35 + r() * 0.5 + (i % 2) * 0.15, L = Lf * (0.8 + r() * 0.3) * (dead ? 0.85 : 1);
    const base = dead ? col("#9a7a48") : jitter(greens[i % greens.length], r, 0.012, 0.05, 0.05), tip = dead ? col("#b89a60") : base.clone().lerp(col("#b8c45a"), 0.35);
    gs.push(frondGeo(r, { L, droop, rise: dead ? -0.2 : 0.3, leaflets: 22, leafletL: 0.55 * (L / 3.4), base, tip, roof: 0.45 }).rotateY(yaw).translate(top.x, top.y, top.z));
  }
  if (!o.young) for (let i = 0; i < 4; i++) {
    const a = r() * Math.PI * 2, s = new THREE.SphereGeometry(0.13, 8, 6);
    s.translate(top.x + Math.cos(a) * 0.2, top.y - 0.22 - r() * 0.1, top.z + Math.sin(a) * 0.2);
    gs.push(slimCol(s, jitter("#6a6a2a", r, 0.02, 0.1, 0.06)));
  }
  return merge(gs);
}
const slimCol = (g: THREE.BufferGeometry, c: C) => {
  const n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(a, 3));
  return g;
};

/** a pinnate frond in the +z direction: arched rib + leaflet pairs folded like a roof */
export function frondGeo(r: () => number, o: { L: number; droop: number; rise: number; leaflets: number; leafletL: number; base: C; tip: C; roof?: number; flat?: boolean; leafletW?: number }) {
  const rib = (s: number) => new THREE.Vector3(0, o.L * (o.rise * Math.sin(Math.PI * s * 0.8) - o.droop * s * s), o.L * s * (1 - 0.1 * s * s));
  const pos: number[] = [], cl: number[] = [], up = new THREE.Vector3(0, 1, 0);
  const push = (p: THREE.Vector3, c: C) => { pos.push(p.x, p.y, p.z); cl.push(c.r, c.g, c.b); };
  const T = new THREE.Vector3(), S = new THREE.Vector3(), D = new THREE.Vector3(), c = new THREE.Color();
  const w = o.leafletW ?? 0.07 * (o.L / 3);
  // rib ribbon
  for (let i = 0; i < 10; i++) {
    const s0 = i / 10, s1 = (i + 1) / 10, p0 = rib(s0), p1 = rib(s1);
    T.subVectors(p1, p0).normalize(); S.crossVectors(T, up).normalize().multiplyScalar(0.025 * (1 - s0 * 0.7));
    c.copy(o.base).multiplyScalar(0.8);
    push(p0.clone().sub(S), c); push(p0.clone().add(S), c); push(p1.clone().add(S), c);
    push(p0.clone().sub(S), c); push(p1.clone().add(S), c); push(p1.clone().sub(S), c);
  }
  const n = o.leaflets, roof = o.roof ?? 0.4;
  for (let k = 0; k < n; k++) {
    const s = 0.08 + (k / (n - 1)) * 0.9, p = rib(s);
    T.subVectors(rib(s + 0.01), p).normalize();
    S.crossVectors(T, up).normalize();
    const len = o.leafletL * Math.pow(Math.sin(Math.PI * clamp((s - 0.02) / 1.0)), 0.6) * (0.85 + r() * 0.3);
    c.copy(o.base).lerp(o.tip, s).multiplyScalar(0.9 + r() * 0.2);
    for (const side of [-1, 1]) {
      D.copy(S).multiplyScalar(side * Math.cos(roof)).add(new THREE.Vector3(0, o.flat ? 0.05 : -Math.sin(roof), 0)).addScaledVector(T, 0.45).normalize();
      const b0 = p.clone(), b1 = p.clone().addScaledVector(T, w), m = p.clone().addScaledVector(D, len * 0.45).addScaledVector(T, w * 1.2);
      const tip = p.clone().addScaledVector(D, len).addScaledVector(T, w * 0.6).add(new THREE.Vector3(0, -len * 0.12, 0));
      const cc = c.clone().multiplyScalar(side > 0 ? 1 : 0.94);
      push(b0, cc); push(b1, cc); push(m, cc);
      push(b0, cc); push(m, cc); push(tip, cc.clone().multiplyScalar(1.08));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(cl, 3));
  g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------- understory
/** a fern: arching fronds from one crown */
export function fernGeo(seed: number, size = 1) {
  const r = rng(seed), gs: THREE.BufferGeometry[] = [], n = 9 + Math.floor(r() * 4);
  const g0 = jitter(["#5a9a3e", "#4c8c38", "#68a444"][seed % 3], r, 0.015, 0.05, 0.04);
  for (let i = 0; i < n; i++) {
    const L = size * (0.7 + r() * 0.5), base = g0.clone().multiplyScalar(0.75), tip = g0.clone().lerp(col("#a8c860"), 0.25);
    const f = frondGeo(r, { L, droop: 0.55 + r() * 0.25, rise: 0.75 + r() * 0.3, leaflets: 14, leafletL: 0.2 * L, leafletW: 0.05 * L, base, tip, roof: 0.15, flat: true });
    f.rotateY((i / n) * Math.PI * 2 + (r() - 0.5) * 0.5);
    gs.push(f);
  }
  return merge(gs);
}
/** elephant-ear / banana-like plant: big glossy leaves on long stems */
export function broadleafGeo(seed: number, size = 1) {
  const r = rng(seed), gs: THREE.BufferGeometry[] = [], n = 4 + Math.floor(r() * 3);
  const g0 = jitter(["#2f6e3a", "#3a7a34", "#2c6644"][seed % 3], r, 0.015, 0.05, 0.04);
  for (let i = 0; i < n; i++) {
    const yaw = (i / n) * Math.PI * 2 + (r() - 0.5) * 0.6, h = size * (0.5 + r() * 0.7), out = size * (0.15 + r() * 0.3);
    const a = new THREE.Vector3(0, 0, 0), e = new THREE.Vector3(Math.sin(yaw) * out, h, Math.cos(yaw) * out);
    const stem = tube(bezier(a, new THREE.Vector3(0, h * 0.5, 0), e.clone().multiplyScalar(0.8), e, 6), (t) => 0.025 * size * (1 - 0.4 * t), 5, () => g0.clone().lerp(col("#8aa050"), 0.3));
    const L = size * (0.65 + r() * 0.35), leaf = leafBlade({ L, W: L * 0.75, n: 7, fold: 0.18, droop: 0.35, shape: "heart", base: g0.clone().multiplyScalar(0.85), tip: g0.clone().multiplyScalar(1.15), edge: 1.12 });
    leaf.rotateX(-(0.1 + r() * 0.35));
    leaf.rotateY(yaw);
    leaf.translate(e.x, e.y, e.z);
    gs.push(stem, leaf);
  }
  return merge(gs);
}
/** small sapling / shrub: a stem with a few leaf sprays */
export function shrubGeo(seed: number, size = 1) {
  const r = rng(seed), gs: THREE.BufferGeometry[] = [];
  const pal = ["#3f7a36", "#4a8a3a", "#356c34"];
  const n = 3 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, h = size * (0.5 + r() * 0.6), d = size * (0.1 + r() * 0.3);
    const p = new THREE.Vector3(Math.cos(a) * d, h, Math.sin(a) * d);
    gs.push(tube([new THREE.Vector3(0, 0, 0), p.clone().multiplyScalar(0.5).add(new THREE.Vector3(0, 0.1, 0)), p], (t) => 0.02 * size * (1 - 0.5 * t), 4, () => col("#5a4a3a")));
    const c = leafCluster(seed * 7 + i, { count: 9, L: 0.32 * size, W: 0.14 * size, up: 0.3, pal, droop: 0.25 });
    c.translate(p.x, p.y, p.z);
    gs.push(c);
  }
  return merge(gs);
}

// ---------------------------------------------------------------- blobs (far crowns, inner crown fill, rocks)
/** a lumpy smooth ball (unit radius), vertex-shaded darker underneath */
export function lumpGeo(seed: number, o: { lump?: number; seg?: [number, number]; colour: C; under?: number; top?: C }) {
  let s: THREE.BufferGeometry = new THREE.SphereGeometry(1, o.seg?.[0] ?? 14, o.seg?.[1] ?? 10);
  s.deleteAttribute("uv"); s.deleteAttribute("normal");
  s = mergeVertices(s);
  const p = s.attributes.position, v = new THREE.Vector3(), cl = new Float32Array(p.count * 3), L = o.lump ?? 0.18;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k = 1 + L * fbm(v.x * 1.6 + seed, v.z * 1.6 + v.y * 1.3, 3, seed);
    v.multiplyScalar(k);
    p.setXYZ(i, v.x, v.y, v.z);
    const sh = 1 - (o.under ?? 0.4) * clamp((0.35 - v.y) / 1.3);
    const c = o.top ? o.colour.clone().lerp(o.top, clamp(v.y * 0.8)) : o.colour.clone();
    cl.set([c.r * sh, c.g * sh, c.b * sh], i * 3);
  }
  s.setAttribute("color", new THREE.BufferAttribute(cl, 3));
  s.computeVertexNormals();
  return s;
}
/** cauliflower crown for far trees (island scale): 4-5 lumps, white vertex colour (tinted per instance) */
export function blobCrownGeo(seed: number) {
  const r = rng(seed), gs: THREE.BufferGeometry[] = [];
  const white = col("#ffffff");
  const parts: [number, number, number, number][] = [[0, 0.05, 0, 0.82]];
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + r(); parts.push([Math.cos(a) * 0.55, -0.12 + r() * 0.3, Math.sin(a) * 0.55, 0.5 + r() * 0.2]); }
  parts.forEach(([x, y, z, s], i) => {
    const g = lumpGeo(seed * 10 + i, { lump: 0.14, seg: [10, 7], colour: white, under: 0.5, top: col("#ffffff") });
    g.scale(s, s * 0.85, s).translate(x, y, z);
    gs.push(g);
  });
  return merge(gs);
}
/** a rock with moss on top */
export function rockGeo(seed: number) {
  const g = lumpGeo(seed, { lump: 0.32, seg: [10, 7], colour: col("#8a857a"), under: 0.35 });
  g.scale(1, 0.62, 1);
  const p = g.attributes.position, c = g.attributes.color as THREE.BufferAttribute, moss = col("#5c7a3a");
  for (let i = 0; i < p.count; i++) {
    const k = clamp((p.getY(i) - 0.15) * 2.2 + 0.3 * fbm(p.getX(i) * 2, p.getZ(i) * 2, 2, seed));
    c.setXYZ(i, c.getX(i) + (moss.r - c.getX(i)) * k, c.getY(i) + (moss.g - c.getY(i)) * k, c.getZ(i) + (moss.b - c.getZ(i)) * k);
  }
  return g;
}

/** a tuft of arching grass blades */
export function grassTuft(seed: number, size = 1, pal = ["#5f8e3a", "#76a042", "#4e7e34", "#88a046"]) {
  const r = rng(seed), pos: number[] = [], cl: number[] = [], n = 9 + Math.floor(r() * 6);
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, lean = 0.3 + r() * 0.6, h = size * (0.14 + r() * 0.2), w = 0.016 * size;
    const c = jitter(pal[Math.floor(r() * pal.length)], r, 0.01, 0.05, 0.05), dx = Math.cos(a), dz = Math.sin(a);
    const px = -dz * w, pz = dx * w, ox = (r() - 0.5) * 0.08 * size, oz = (r() - 0.5) * 0.08 * size;
    const P = (t: number): [number, number, number] => [ox + dx * lean * h * t * t, h * t * (1 - 0.25 * lean * t), oz + dz * lean * h * t * t];
    const [x0, y0, z0] = P(0), [x1, y1, z1] = P(0.55), [x2, y2, z2] = P(1);
    const d = c.clone().multiplyScalar(0.6), m = c.clone().multiplyScalar(0.9), tcol = c.clone().multiplyScalar(1.15);
    pos.push(x0 - px, y0, z0 - pz, x0 + px, y0, z0 + pz, x1 + px * 0.7, y1, z1 + pz * 0.7, x0 - px, y0, z0 - pz, x1 + px * 0.7, y1, z1 + pz * 0.7, x1 - px * 0.7, y1, z1 - pz * 0.7,
      x1 - px * 0.7, y1, z1 - pz * 0.7, x1 + px * 0.7, y1, z1 + pz * 0.7, x2, y2, z2);
    for (const k of [d, d, m, d, m, m, m, m, tcol]) cl.push(k.r, k.g, k.b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(cl, 3));
  g.computeVertexNormals();
  return g;
}
/** a small flat fallen leaf (forest-floor litter), white-ish: tinted per instance */
export const litterLeaf = () => memo("gh-litter", () => leafBlade({ L: 0.2, W: 0.1, n: 3, fold: 0.1, droop: -0.05, shape: "oval", base: col("#d8d0c0"), tip: col("#f0e8d8") }));
