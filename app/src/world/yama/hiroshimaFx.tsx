// Video 03, shots 5-6 (owner: agent B) — the family-safe blast effects in Hiroshima:
//   <DustWave>: the shock wave as a rolling wall of dust (soft camera-facing puffs, back-to-front sorted every frame)
//               carrying leaves and papers, travelling along `dir` past `origin`; `front` = metres the wave front has
//               passed beyond origin (negative = still coming). No fire, no debris of buildings.
//   <Haze>:     drifting dust motes in the air after the wave.
// Render-safe: instance matrices / attributes are written during render; geometry and materials in useMemo.
import React, { useMemo } from "react";
import * as THREE from "three";
import { useStage } from "../../engine/context";
import { untone } from "../../engine/tone";
import { Dust } from "../louvre/air";
import { puffTex, rng, V3, clamp01 } from "./hiroshimaKit";

const puffMat = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, fog: false,
  uniforms: { map: { value: puffTex() }, uLit: { value: new THREE.Vector3(0.7, 0.6, 0.48) }, uDark: { value: new THREE.Vector3(0.35, 0.3, 0.24) }, uNear: { value: 0.5 } },
  vertexShader: `attribute vec4 aPuff; varying vec2 vUv; varying float vShade, vA;
    uniform float uNear;
    void main(){
      vec3 c = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
      float s = length(instanceMatrix[0].xyz);
      vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
      vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
      float a = aPuff.y; vec2 p = mat2(cos(a), -sin(a), sin(a), cos(a)) * position.xy;
      vec4 mv = viewMatrix * vec4(c + (right * p.x + up * p.y) * s, 1.0);
      gl_Position = projectionMatrix * mv;
      vUv = uv; vShade = aPuff.x;
      vA = aPuff.z * smoothstep(uNear * 0.3, uNear + s * 0.6, -mv.z);
    }`,
  fragmentShader: `uniform sampler2D map; uniform vec3 uLit, uDark; varying vec2 vUv; varying float vShade, vA;
    void main(){
      float t = texture2D(map, vUv).a;
      float a = t * vA;
      if (a < 0.004) discard;
      float k = clamp(vShade + (vUv.y - 0.5) * 0.5, 0.0, 1.0);
      gl_FragColor = vec4(mix(uDark, uLit, k), a);
    }`,
});

type PuffItem = { p: V3; s: number; shade: number; rot: number; a: number };
/** instanced, depth-sorted soft puffs (shared by the wave and the stand-in cloud) */
const Puffs: React.FC<{ items: PuffItem[]; lit: string; dark: string; near?: number; order?: number }> = ({ items, lit, dark, near = 0.5, order = 8 }) => {
  const st = useStage();
  const mat = useMemo(puffMat, []);
  const N = Math.max(1, items.length);
  const data = useMemo(() => {
    const geo = new THREE.PlaneGeometry(1, 1);
    const att = new THREE.InstancedBufferAttribute(new Float32Array(1200 * 4), 4);
    geo.setAttribute("aPuff", att);
    const mesh = new THREE.InstancedMesh(geo, mat, 1200);
    mesh.frustumCulled = false; mesh.renderOrder = order;
    return { mesh, att };
  }, [mat, order]);
  const cp = st.cam.pos;
  const idx = items.map((x, i) => [i, (x.p[0] - cp[0]) ** 2 + (x.p[1] - cp[1]) ** 2 + (x.p[2] - cp[2]) ** 2] as [number, number]).sort((a, b) => b[1] - a[1]);
  const M = new THREE.Matrix4();
  idx.forEach(([i], k) => {
    const x = items[i];
    M.makeScale(x.s, x.s, x.s).setPosition(x.p[0], x.p[1], x.p[2]);
    data.mesh.setMatrixAt(k, M);
    data.att.setXYZW(k, x.shade, x.rot, x.a, 0);
  });
  data.mesh.count = Math.min(1200, N);
  data.mesh.instanceMatrix.needsUpdate = true; data.att.needsUpdate = true;
  const l = untone(lit), d = untone(dark);
  (mat.uniforms.uLit.value as THREE.Vector3).set(l.r, l.g, l.b);
  (mat.uniforms.uDark.value as THREE.Vector3).set(d.r, d.g, d.b);
  mat.uniforms.uNear.value = near;
  return items.length ? <primitive object={data.mesh} dispose={null} /> : null;
};

// ---------------------------------------------------------------- the shock wave
export type DustWaveProps = {
  origin: V3;          // a point on the ground the wave passes (the hero)
  dir: V3;             // horizontal travel direction (unit)
  front: number;       // metres the front is past the origin along dir
  width?: number;      // lateral half-width (m)
  amount?: number;     // overall opacity 0..1
  lit?: string; dark?: string;
  seed?: number;
  near?: number;       // how far the puffs reach to the camera side (-lat) of the origin (m)
};
export const DustWave: React.FC<DustWaveProps> = ({ origin, dir, front, width = 26, amount = 1, lit = "#c9ad86", dark = "#7a6448", seed = 7, near = 2.5 }) => {
  const st = useStage();
  const base = useMemo(() => {
    const r = rng(seed), list: { u: number; l: number; h: number; s: number; rot: number; ph: number }[] = [];
    for (let i = 0; i < 520; i++) {
      const u = Math.pow(r(), 1.6);                    // 0 = at the front, 1 = far behind it
      // lateral offset: from `near` metres on the camera side (the side view looks along +lat) to `width` beyond
      list.push({ u, l: -near + Math.pow(r(), 0.8) * (width + near), h: Math.pow(r(), 1.8) * (2 + 6 * u), s: 1.2 + r() * 1.8 + u * 3.5, rot: r() * 6.28, ph: r() * 10 });
    }
    return list;
  }, [seed, width, near]);
  const lat: V3 = [-dir[2], 0, dir[0]];
  const t = st.f / 30, band = 14;
  const items: PuffItem[] = [];
  for (const b of base) {
    const along = front - b.u * band + Math.sin(t * 1.7 + b.ph) * 0.4 - b.h * 0.25;   // the top leans back
    // thin in front of the subject (l < 1), denser behind it: the figure stays readable through the wall
    const a = amount * (0.34 + 0.26 * (1 - b.u)) * (1 - 0.6 * b.u * b.u) * (b.l < 1 ? 0.3 + 0.7 * clamp01((b.l + near) / (near + 1)) * 0.5 : 1);
    if (a < 0.01) continue;
    items.push({
      p: [origin[0] + dir[0] * along + lat[0] * b.l, origin[1] + b.h + b.s * 0.3, origin[2] + dir[2] * along + lat[2] * b.l],
      s: b.s, shade: clamp01(0.25 + b.h / 7), rot: b.rot + t * (0.4 + b.u), a,
    });
  }
  return (
    <>
      <Puffs items={items} lit={lit} dark={dark} near={0.6} />
      <Flyers origin={origin} dir={dir} front={front} width={width} amount={amount} seed={seed + 1} />
    </>
  );
};

/** leaves and papers riding the front: tumbling quads, ahead of / inside the dust */
const Flyers: React.FC<{ origin: V3; dir: V3; front: number; width: number; amount: number; seed: number }> = ({ origin, dir, front, width, amount, seed }) => {
  const st = useStage();
  const n = 160;
  const data = useMemo(() => {
    const r = rng(seed), list: { u: number; l: number; h: number; spin: V3; ph: number; kind: number; s: number }[] = [];
    for (let i = 0; i < n; i++) list.push({ u: r() * 1.1 - 0.15, l: -3.5 + r() * (width * 0.7 + 3.5), h: 0.2 + Math.pow(r(), 1.5) * 4, spin: [r() * 6, r() * 6, r() * 6], ph: r() * 10, kind: r() < 0.22 ? 2 : r() < 0.6 ? 0 : 1, s: 0.08 + r() * 0.08 });
    const geo = new THREE.PlaneGeometry(1, 1);
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide });
    const mesh = new THREE.InstancedMesh(geo, mat, n);
    mesh.frustumCulled = false; mesh.castShadow = false;
    const cols = ["#4e6e38", "#8a6a34", "#efe9da"].map((c) => new THREE.Color(c));
    list.forEach((x, i) => mesh.setColorAt(i, cols[x.kind]));
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    return { list, mesh };
  }, [seed, width]);
  const t = st.f / 30, lat: V3 = [-dir[2], 0, dir[0]];
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), P = new THREE.Vector3();
  data.list.forEach((x, i) => {
    const along = front - x.u * 9;
    const vis = amount > 0.02 && along > -40 ? 1 : 0;
    const bob = Math.sin(t * 3 + x.ph) * 0.5;
    P.set(origin[0] + dir[0] * along + lat[0] * x.l, origin[1] + x.h + bob, origin[2] + dir[2] * along + lat[2] * x.l);
    E.set(x.spin[0] * t + x.ph, x.spin[1] * t, x.spin[2] * t);
    const sc = x.kind === 2 ? x.s * 2.2 : x.s;
    S.set(sc * vis, (x.kind === 2 ? sc * 1.35 : sc * 0.6) * vis, 1);
    data.mesh.setMatrixAt(i, M.compose(P, Q.setFromEuler(E), S));
  });
  data.mesh.instanceMatrix.needsUpdate = true;
  return <primitive object={data.mesh} dispose={null} />;
};

/** dust motes hanging in the air after the wave (around `center`) */
export const Haze: React.FC<{ center: V3; I?: number }> = ({ center, I = 1 }) => <Dust center={center} size={[14, 5, 14]} n={1400} I={0.55 * I} color="#e8cfa4" />;
