// Particles for the storm kit: <Sparks> (a burst of hot streaks with gravity), <Smoke> / <Steam> (soft rising puffs),
// and <Flames> (camera-facing flame tongues that stay upright in the world; used by HairFire). Everything is a pure
// function of (frame - start): no state, no simulation, so any frame renders on its own (Remotion render-safe).
// The emitter `position` is in the PARENT's space (so a puff source can sit inside a moving group, e.g. a head bone);
// rise / gravity / wind are applied in world space. Sparks are drawn as screen-space capsules from where the spark was
// a frame ago to where it is now (built-in motion blur: no strobing dots), at least ~1.6 px wide.
import React, { useMemo } from "react";
import * as THREE from "three";
import { useStage } from "../../engine/context";
import { NOISE_GLSL } from "../util";
import { UNTONE_GLSL } from "../../engine/tone";
import { lin3, srng, V3 } from "./env";

const quadGeo = (n: number, seed: number, dim = 4) => {
  const q = new THREE.BufferGeometry();
  q.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  q.setIndex([0, 1, 2, 0, 2, 3]);
  const g = new THREE.InstancedBufferGeometry();
  g.index = q.index; g.setAttribute("position", q.attributes.position);
  const r = srng(seed), a = new Float32Array(n * dim);
  for (let i = 0; i < n * dim; i++) a[i] = r();
  for (let i = 0; i < n; i++) a[i * dim + 3] = (i + a[i * dim + 3] * 0.8) / n;   // w = evenly spread birth order
  g.setAttribute("aR", new THREE.InstancedBufferAttribute(a, dim));
  g.instanceCount = n;
  return g;
};

// ---------------------------------------------------------------- sparks
const sparkMat = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  uniforms: { uT: { value: 0 }, uO: { value: new THREE.Vector3() }, uSpeed: { value: 4 }, uLife: { value: 0.7 }, uSpawn: { value: 0.12 },
    uDir: { value: new THREE.Vector3(0, 1, 0) }, uCone: { value: 0.9 }, uG: { value: 9.8 }, uI: { value: 1 }, uScale: { value: 1 }, uW: { value: 1.8 } },
  vertexShader: /* glsl */ `
    attribute vec4 aR; uniform float uT, uSpeed, uLife, uSpawn, uCone, uG, uScale, uW; uniform vec3 uO, uDir;
    varying vec2 vPx; varying vec2 vA; varying vec2 vB; varying float vW; varying float vHeat;
    const vec2 RES = vec2(1080.0, 1920.0);
    vec3 at(float t, vec3 o, vec3 v) { return o + v * t + vec3(0.0, -0.5 * uG * uScale * t * t, 0.0); }
    void main() {
      float birth = aR.w * uSpawn, life = uLife * (0.45 + 0.75 * aR.y), age = uT - birth;
      vec3 o = (modelMatrix * vec4(uO, 1.0)).xyz;
      // direction: a cone around uDir
      float ph = aR.x * 6.2832, ct = mix(1.0, cos(uCone * 1.5708), aR.z), st = sqrt(1.0 - ct * ct);
      vec3 d = normalize(uDir); vec3 t1 = normalize(cross(d, abs(d.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0))); vec3 t2 = cross(d, t1);
      vec3 v = (d * ct + (t1 * cos(ph) + t2 * sin(ph)) * st) * uSpeed * uScale * (0.45 + 0.8 * aR.y);
      bool off = age < 0.0 || age > life;
      float a0 = max(age - 0.03, 0.0);
      vec4 va = viewMatrix * vec4(at(a0, o, v), 1.0), vb = viewMatrix * vec4(at(max(age, 0.0), o, v), 1.0);
      off = off || va.z > -0.05 || vb.z > -0.05;
      vec4 ca = projectionMatrix * va, cb = projectionMatrix * vb;
      vec2 pa = (ca.xy / ca.w * 0.5 + 0.5) * RES, pb = (cb.xy / cb.w * 0.5 + 0.5) * RES;
      float wpx = max(uW, 0.012 * uScale * projectionMatrix[1][1] * 960.0 / -vb.z);
      float R = wpx * 2.5 + 1.0;
      vec2 dd = pb - pa; float L = length(dd); vec2 dir = L > 1e-3 ? dd / L : vec2(0.0, 1.0); vec2 nr = vec2(-dir.y, dir.x);
      vec2 px = (position.x < 0.0 ? pa - dir * R : pb + dir * R) + nr * position.y * R;
      float z = position.x < 0.0 ? ca.z / ca.w : cb.z / cb.w;
      gl_Position = off ? vec4(2.0, 2.0, 2.0, 1.0) : vec4(px / RES * 2.0 - 1.0, z, 1.0);
      vPx = px; vA = pa; vB = pb; vW = wpx; vHeat = 1.0 - clamp(age / life, 0.0, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform float uI; varying vec2 vPx; varying vec2 vA; varying vec2 vB; varying float vW; varying float vHeat;
    void main() {
      vec2 ab = vB - vA; float t = clamp(dot(vPx - vA, ab) / max(dot(ab, ab), 1e-4), 0.0, 1.0);
      float d = length(vPx - (vA + ab * t));
      float core = 1.0 - smoothstep(vW * 0.5 - 0.7, vW * 0.5 + 0.7, d);
      float halo = exp(-d * d / (vW * vW * 2.5)) * 0.35;
      vec3 hot = mix(vec3(1.0, 0.32, 0.06), vec3(1.0, 0.9, 0.6), smoothstep(0.35, 0.9, vHeat));
      float k = (core + halo) * uI * (1.5 + 7.0 * vHeat * vHeat) * smoothstep(0.0, 0.15, vHeat) * min(1.0, vW / 1.6);
      gl_FragColor = vec4(hot * k, 1.0);
    }`,
});

export type SparksProps = {
  position: V3;              // burst origin (parent space)
  start: number;             // frame of the burst (usually the strike frame)
  f?: number;
  count?: number;            // default 60
  speed?: number;            // m/s (default 4)
  life?: number;             // s (default 0.7)
  dir?: V3;                  // main direction (default up); cone = spread (0..1, 1 = hemisphere)
  cone?: number;
  scale?: number;            // world scale (gravity / speed / width), default 1
  intensity?: number;
  seed?: number;
};
/** a burst of hot sparks at frame `start` */
export const Sparks: React.FC<SparksProps> = (p) => {
  const st = useStage();
  const n = p.count ?? 60;
  const mesh = useMemo(() => { const m = new THREE.Mesh(quadGeo(n, p.seed ?? 5), sparkMat()); m.frustumCulled = false; m.renderOrder = 25; return m; }, [n, p.seed]);
  const u = (mesh.material as THREE.ShaderMaterial).uniforms;
  const t = ((p.f ?? st.f) - p.start) / 30;
  u.uT.value = t; (u.uO.value as THREE.Vector3).set(...p.position); u.uSpeed.value = p.speed ?? 4; u.uLife.value = p.life ?? 0.7;
  (u.uDir.value as THREE.Vector3).set(...(p.dir ?? [0, 1, 0])); u.uCone.value = p.cone ?? 0.95; u.uScale.value = p.scale ?? 1; u.uI.value = p.intensity ?? 1;
  mesh.visible = t >= 0 && t < (p.life ?? 0.7) * 1.25 + 0.15;
  return <primitive object={mesh} dispose={null} />;
};

// ---------------------------------------------------------------- puffs (smoke, steam)
const puffMat = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide,
  uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
    uT: { value: 0 }, uDur: { value: 1 }, uLife: { value: 2 }, uO: { value: new THREE.Vector3() }, uSpread: { value: 0.1 },
    uRise: { value: 0.6 }, uWind: { value: new THREE.Vector3(0.15, 0, 0.05) }, uS0: { value: 0.12 }, uS1: { value: 0.7 },
    uDark: { value: new THREE.Vector3() }, uLight: { value: new THREE.Vector3() }, uOp: { value: 0.7 }, uScale: { value: 1 },
    uGlow: { value: new THREE.Vector3() }, uGlowI: { value: 0 }, uLoop: { value: 0 },
  }]),
  vertexShader: /* glsl */ `
    #include <fog_pars_vertex>
    attribute vec4 aR; uniform float uT, uDur, uLife, uSpread, uRise, uS0, uS1, uOp, uScale, uLoop; uniform vec3 uO, uWind;
    varying vec2 vUv; varying float vA; varying float vSeed; varying float vAge;
    void main() {
      float birth = aR.w * uDur, life = uLife * (0.7 + 0.6 * aR.y), age = uT - birth;
      if (uLoop > 0.5) age = mod(uT + aR.w * life, life);
      float k = age / life;
      vec3 o = (modelMatrix * vec4(uO, 1.0)).xyz;
      float ph = aR.x * 6.2832;
      vec3 off = vec3(cos(ph), 0.0, sin(ph)) * uSpread * uScale * sqrt(aR.z);
      float rise = uRise * uScale * life * (1.0 - exp(-age / life * 2.2)) / 2.2 * 2.0;
      vec3 c = o + off * (1.0 + k * 1.5) + vec3(0.0, rise, 0.0) + uWind * uScale * age * age * 0.5
        + vec3(sin(age * 1.7 + ph * 3.0), 0.0, cos(age * 1.3 + ph * 2.0)) * 0.06 * uScale * k;
      float s = (uS0 + (uS1 - uS0) * (1.0 - exp(-k * 2.5))) * uScale * (0.75 + 0.5 * aR.z);
      float a = ph + age * (aR.y - 0.5) * 0.8;
      vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a)) * position.xy;
      vec4 mvPosition = viewMatrix * vec4(c, 1.0);
      mvPosition.xy += q * s;
      gl_Position = projectionMatrix * mvPosition;
      bool off2 = age < 0.0 || age > life;
      if (off2) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      vUv = position.xy * 0.5 + 0.5; vSeed = aR.x * 17.0 + aR.z * 5.0; vAge = age;
      vA = uOp * smoothstep(0.0, 0.12, k) * pow(clamp(1.0 - k, 0.0, 1.0), 1.4);
      #include <fog_vertex>
    }`,
  fragmentShader: /* glsl */ `
    #include <fog_pars_fragment>
    uniform vec3 uDark, uLight, uGlow; uniform float uGlowI;
    varying vec2 vUv; varying float vA; varying float vSeed; varying float vAge;
    ${NOISE_GLSL}
    ${UNTONE_GLSL}
    void main() {
      vec2 p = vUv * 2.0 - 1.0;
      float n = ghNoise(p * 1.8 + vec2(vSeed, vAge * 0.4)) * 0.5 + ghNoise(p * 4.0 + vec2(vSeed * 1.7, -vAge * 0.6)) * 0.25;
      float d = length(p) + n * 0.35;
      float a = (1.0 - smoothstep(0.35, 0.95, d)) * vA;
      if (a < 0.004) discard;
      vec3 c = mix(uDark, uLight, clamp(0.5 + p.y * 0.45 + n * 0.4, 0.0, 1.0));
      gl_FragColor = vec4(untoneNeutral(c) + uGlow * uGlowI * (1.0 - smoothstep(0.0, 0.9, d)), a);
      #include <fog_fragment>
    }`,
});

export type PuffProps = {
  position: V3;              // source (parent space)
  start: number;             // frame the source starts
  f?: number;
  duration?: number;         // emission seconds (default 2.5)
  life?: number;             // one puff's life, s (default 1.8)
  count?: number;            // puffs over the duration (default 28)
  spread?: number;           // source radius, m (default 0.1)
  rise?: number;             // m/s (default 0.6)
  wind?: V3;                 // drift acceleration m/s^2 (default [0.15, 0, 0.05])
  size?: [number, number];   // puff radius at birth / at the end, m (default [0.1, 0.55])
  color?: [string, string];  // shadow / lit colours
  opacity?: number;
  scale?: number;            // world scale of everything (default 1)
  glow?: number;             // ember glow from below (HDR), e.g. fresh smoke from a burn
  loop?: boolean;            // endless smouldering: every puff recycles (duration / start ignored except start)
  seed?: number;
};
const Puffs: React.FC<PuffProps & { defaults: Required<Pick<PuffProps, "color" | "size" | "rise" | "life" | "opacity">> }> = (p) => {
  const st = useStage();
  const n = p.count ?? 28;
  const mesh = useMemo(() => { const m = new THREE.Mesh(quadGeo(n, p.seed ?? 9), puffMat()); m.frustumCulled = false; m.renderOrder = 22; return m; }, [n, p.seed]);
  const u = (mesh.material as THREE.ShaderMaterial).uniforms;
  const t = ((p.f ?? st.f) - p.start) / 30;
  const dur = p.duration ?? 2.5, life = p.life ?? p.defaults.life;
  u.uT.value = t; u.uDur.value = dur; u.uLife.value = life; (u.uO.value as THREE.Vector3).set(...p.position);
  u.uSpread.value = p.spread ?? 0.1; u.uRise.value = p.rise ?? p.defaults.rise; (u.uWind.value as THREE.Vector3).set(...(p.wind ?? [0.15, 0, 0.05]));
  const sz = p.size ?? p.defaults.size; u.uS0.value = sz[0]; u.uS1.value = sz[1];
  const col = p.color ?? p.defaults.color; lin3(col[0], u.uDark.value); lin3(col[1], u.uLight.value);
  u.uOp.value = p.opacity ?? p.defaults.opacity; u.uScale.value = p.scale ?? 1;
  (u.uGlow.value as THREE.Vector3).set(1, 0.42, 0.12); u.uGlowI.value = p.glow ?? 0; u.uLoop.value = p.loop ? 1 : 0;
  mesh.visible = (p.loop ? t >= 0 : t >= 0 && t < dur + life * 1.4) && (p.opacity ?? 1) > 0.005;
  return <primitive object={mesh} dispose={null} />;
};
/** grey-brown smoke rising from a burn (hat, hair, a struck tree, a shoe) */
export const Smoke: React.FC<PuffProps> = (p) => <Puffs {...p} defaults={{ color: ["#2e2e30", "#9a9a98"], size: [0.08, 0.5], rise: 0.55, life: 1.9, opacity: 0.6 }} />;
/** white steam (water poured on burning hair, rain on hot metal): rises faster, fades sooner */
export const Steam: React.FC<PuffProps> = (p) => <Puffs {...p} defaults={{ color: ["#aeb6bc", "#f4f6f8"], size: [0.07, 0.42], rise: 0.9, life: 1.1, opacity: 0.55 }} />;

// ---------------------------------------------------------------- flames
const flameMat = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
  uniforms: { uT: { value: 0 }, uAmt: { value: 1 }, uScale: { value: 1 }, uH: { value: 0.16 }, uW: { value: 0.07 } },
  vertexShader: /* glsl */ `
    attribute vec4 aR; attribute vec3 aP; uniform float uT, uAmt, uScale, uH, uW;
    varying vec2 vUv; varying float vSeed;
    ${NOISE_GLSL}
    void main() {
      vec3 c = (modelMatrix * vec4(aP, 1.0)).xyz;
      float fl = 0.75 + 0.35 * ghNoise(vec2(uT * 3.1 + aR.x * 40.0, aR.y * 9.0));
      float h = uH * uScale * uAmt * (0.7 + 0.6 * aR.z) * fl, w = uW * uScale * sqrt(uAmt) * (0.8 + 0.4 * aR.y);
      vec4 mv = viewMatrix * vec4(c, 1.0);
      vec3 up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz + vec3(0.0, 0.0001, 0.0));
      vec2 u2 = normalize(up.xy + vec2(0.0, 1e-4)); vec2 r2 = vec2(u2.y, -u2.x);
      float lean = sin(uT * 2.3 + aR.x * 20.0) * 0.18;
      vec2 off = r2 * position.x * w + u2 * (position.y * 0.5 + 0.5) * h + r2 * lean * (position.y * 0.5 + 0.5) * h;
      mv.xy += off; mv.z += 0.02 * uScale;
      gl_Position = projectionMatrix * mv;
      vUv = position.xy * 0.5 + 0.5; vSeed = aR.x * 13.0;
    }`,
  fragmentShader: /* glsl */ `
    uniform float uT, uAmt; varying vec2 vUv; varying float vSeed;
    ${NOISE_GLSL}
    void main() {
      float y = vUv.y, x = vUv.x * 2.0 - 1.0;
      float n = ghNoise(vec2(x * 1.6 + vSeed, y * 2.6 - uT * 3.6)), n2 = ghNoise(vec2(x * 3.5 - vSeed, y * 5.5 - uT * 6.0));
      float xs = x + (n * 0.32 + n2 * 0.12) * y;
      float w = pow(sin(3.14159 * pow(clamp(y, 0.0, 1.0), 0.5)), 1.1) * pow(1.0 - y, 0.25) * 0.95;
      float d = abs(xs) / max(w, 0.001), top = y + n2 * 0.12 + n * 0.08;
      float a = (1.0 - smoothstep(0.72, 1.0, d)) * (1.0 - smoothstep(0.78, 0.98, top)) * smoothstep(0.0, 0.1, y);
      if (a < 0.01) discard;
      float core = (1.0 - smoothstep(0.0, 0.6, d)) * (1.0 - smoothstep(0.3, 0.75, top));
      vec3 c = mix(vec3(1.0, 0.3, 0.06), vec3(1.0, 0.58, 0.16), smoothstep(0.98, 0.5, d));
      c = mix(c, vec3(1.0, 0.9, 0.55), core);
      gl_FragColor = vec4(c * (2.4 + 3.6 * core), a * 0.95 * clamp(uAmt * 1.5, 0.0, 1.0));
    }`,
});
export type FlamesProps = { points: V3[]; f: number; amount: number; scale?: number; height?: number; width?: number; seed?: number };
/** little upright flame tongues at points (parent space) */
export const Flames: React.FC<FlamesProps> = (p) => {
  const key = p.points.map((x) => x.map((v) => v.toFixed(3)).join(",")).join("|");
  const mesh = useMemo(() => {
    const g = quadGeo(p.points.length, p.seed ?? 3);
    g.setAttribute("aP", new THREE.InstancedBufferAttribute(new Float32Array(p.points.flat()), 3));
    const m = new THREE.Mesh(g, flameMat()); m.frustumCulled = false; m.renderOrder = 24; return m;
  }, [key, p.seed]); // eslint-disable-line react-hooks/exhaustive-deps
  const u = (mesh.material as THREE.ShaderMaterial).uniforms;
  u.uT.value = p.f / 30; u.uAmt.value = Math.max(0, p.amount); u.uScale.value = p.scale ?? 1; u.uH.value = p.height ?? 0.16; u.uW.value = p.width ?? 0.07;
  mesh.visible = p.amount > 0.01;
  return <primitive object={mesh} dispose={null} />;
};
