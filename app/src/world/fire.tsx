// Fire and lamps: <Campfire> (stylised flame tongues as camera-turning cards with a noise-driven shader, glowing coal
// bed, charred logs in a stone ring, rising embers, a wisp of smoke, flickering warm point light with soft shadows),
// <KeroseneLamp> (hurricane lantern: tin base, glowing glass globe with a little flame, wire guard, handle; warm light)
// and <Fireflies>. All emissive parts are HDR (> 2) so the engine bloom picks them up. Animated from the frame only.
import React, { useMemo } from "react";
import * as THREE from "three";
import { useStage } from "../engine/context";
import { lumpGeo, MATS, tube } from "./foliage";
import { clamp, instanced, jitter, mat4, memo, NOISE_GLSL, rng, V3, vnoise } from "./util";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// ---------------------------------------------------------------- flame shader
const flameMat = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
  uniforms: { uTime: { value: 0 }, uSeed: { value: 0 }, uI: { value: 1 }, uRain: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform float uTime, uSeed, uI, uRain; varying vec2 vUv;
    ${NOISE_GLSL}
    void main(){
      float y = vUv.y, x = vUv.x * 2.0 - 1.0;
      float t = uTime * (1.0 + uRain * 0.3);
      float n = ghNoise(vec2(x * 1.6 + uSeed * 7.0, y * 2.6 - t * 3.4));
      float n2 = ghNoise(vec2(x * 3.5 - uSeed * 3.0, y * 5.5 - t * 6.0));
      float xs = x + (n * 0.32 + n2 * 0.12) * y * 1.2 - sin(t * 1.7 + uSeed * 5.0) * 0.08 * y;
      float w = pow(sin(3.14159 * pow(clamp(y, 0.0, 1.0), 0.5)), 1.1) * pow(1.0 - y, 0.25) * 0.95;
      float d = abs(xs) / max(w, 0.001);
      float top = y + n2 * 0.12 + n * 0.08;
      float a = (1.0 - smoothstep(0.78, 1.0, d)) * (1.0 - smoothstep(0.8, 0.98, top)) * smoothstep(0.0, 0.06, y);
      if (a < 0.01) discard;
      float core = (1.0 - smoothstep(0.0, 0.62, d)) * (1.0 - smoothstep(0.35, 0.8, top));
      vec3 edge = vec3(1.0, 0.28, 0.06), mid = vec3(1.0, 0.56, 0.14), hot = vec3(1.0, 0.88, 0.52);
      vec3 c = mix(edge, mid, smoothstep(0.98, 0.55, d));
      c = mix(c, hot, core);
      gl_FragColor = vec4(c * uI * (2.2 + 3.8 * core), a * 0.96);
    }`,
});

const emberMat = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  uniforms: { uTime: { value: 0 }, uPx: { value: 1 }, uI: { value: 1 }, uH: { value: 2.6 }, uWind: { value: new THREE.Vector2() } },
  vertexShader: `attribute vec3 aE; uniform float uTime, uPx, uH; uniform vec2 uWind; varying float vA;
    void main(){
      float sp = 0.45 + aE.y * 0.5, life = fract(uTime * sp / uH + aE.x);
      float h = life * uH;
      float a = aE.z * 6.283 + uTime * (1.0 + aE.y);
      vec3 p = vec3(cos(a) * (0.08 + h * 0.18), h + 0.25, sin(a) * (0.08 + h * 0.18));
      p.xz += uWind * h * h * 0.35 + vec2(sin(uTime * 2.0 + aE.x * 30.0), cos(uTime * 1.7 + aE.z * 20.0)) * h * 0.08;
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * mv;
      vA = smoothstep(0.0, 0.08, life) * (1.0 - smoothstep(0.45, 1.0, life)) * (0.6 + 0.4 * sin(uTime * 13.0 + aE.x * 50.0));
      gl_PointSize = clamp(5.5 / -mv.z, 1.2, 7.0) * uPx * (0.7 + aE.y * 0.6);
    }`,
  fragmentShader: `uniform float uI; varying float vA;
    void main(){ vec2 p = gl_PointCoord * 2.0 - 1.0; float a = exp(-dot(p, p) * 2.5); gl_FragColor = vec4(vec3(1.0, 0.5, 0.15) * a * vA * uI * 5.0, 1.0); }`,
});

const coalMat = () => new THREE.ShaderMaterial({
  fog: false,
  uniforms: { uTime: { value: 0 }, uI: { value: 1 } },
  vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform float uTime, uI; varying vec3 vP; ${NOISE_GLSL}
    void main(){
      float r = length(vP.xz);
      float n = ghNoise(vP.xz * 9.0 + vec2(uTime * 0.3, 0.0)) * 0.5 + 0.5;
      float glow = smoothstep(0.45, 0.85, n) * (1.0 - smoothstep(0.2, 0.5, r)) * (0.75 + 0.25 * sin(uTime * 3.0 + n * 9.0));
      vec3 ash = vec3(0.06, 0.05, 0.045) + vec3(0.06) * smoothstep(0.3, 0.5, r);
      gl_FragColor = vec4(mix(ash, vec3(1.0, 0.32, 0.06) * 3.0 * uI, glow), 1.0);
    }`,
});

/** flicker 0.75..1.1 from the frame (smooth noise, a few frequencies) */
export const flicker = (f: number, seed = 0) => 0.92 + 0.1 * vnoise(f * 0.21, seed) + 0.06 * vnoise(f * 0.57, seed + 3) + 0.03 * Math.sin(f * 1.9 + seed);

const fireParts = () => memo("gh-fire-parts", () => {
  const r = rng(12), M = MATS();
  // stone ring
  const stones: THREE.Matrix4[] = [], scol: THREE.Color[] = [];
  for (let i = 0; i < 15; i++) {
    const a = (i / 15) * Math.PI * 2 + r() * 0.15, s = 0.085 + r() * 0.045;
    stones.push(mat4([Math.cos(a) * 0.56, s * 0.3, Math.sin(a) * 0.56], [0, r() * 6, 0], [s * 1.35, s * 0.9, s * 1.1]));
    scol.push(jitter("#8a8478", r, 0, 0.02, 0.08));
  }
  const stoneMesh = instanced(lumpGeo(4, { lump: 0.22, seg: [14, 9], colour: new THREE.Color("#7a756c"), under: 0.55 }), M.bark, stones, scol);
  // charred logs leaning into a cone
  const logs: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3, out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const p0 = out.clone().multiplyScalar(0.48).setY(0.06), p1 = out.clone().multiplyScalar(0.06).setY(0.32);
    logs.push(tube([p0, p0.clone().lerp(p1, 0.5), p1], () => 0.05 + r() * 0.01, 12, (t) => new THREE.Color("#4a3a2c").lerp(new THREE.Color("#141010"), clamp(t * 1.6)), true));
  }
  const logMesh = new THREE.Mesh(mergeGeometries(logs.map((g) => g.toNonIndexed()), false)!, M.bark);
  logMesh.castShadow = false; logMesh.receiveShadow = true;
  return { stoneMesh, logMesh };
});

export type CampfireProps = {
  at: V3;
  intensity?: number;      // 0..1.5 (default 1): flame size and light
  light?: number;          // point light intensity multiplier (default 1)
  shadows?: boolean;       // point-light shadows (default true)
  rain?: number;           // 0..1: lower, more nervous flames, steam-grey smoke
  wind?: [number, number]; // xz lean of flames and embers
  smoke?: number;          // 0..1 smoke opacity (default 0.5)
};
/** the campfire with its light. Light falls off with inverse square (decay 2); ~3 m readable radius at intensity 1 */
export const Campfire: React.FC<CampfireProps> = ({ at, intensity = 1, light = 1, shadows = true, rain = 0, wind = [0.15, 0.05], smoke = 0.5 }) => {
  const st = useStage();
  const t = st.f / 30;
  const parts = useMemo(() => { const p = fireParts(); return { stone: p.stoneMesh.clone(), log: p.logMesh.clone() }; }, []);
  const tongues = useMemo(() => {
    const r = rng(3);
    return Array.from({ length: 7 }, (_, i) => ({ mat: flameMat(), seed: r() * 10, off: [(r() - 0.5) * 0.28, (r() - 0.5) * 0.28] as [number, number], h: i === 0 ? 1.25 : 0.55 + r() * 0.55, w: i === 0 ? 0.62 : 0.3 + r() * 0.28 }));
  }, []);
  const ember = useMemo(() => {
    const n = 70, r = rng(9), a = new Float32Array(n * 3), pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([r(), r(), r()], i * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aE", new THREE.BufferAttribute(a, 3));
    const p = new THREE.Points(g, emberMat()); p.frustumCulled = false; p.renderOrder = 8;
    return p;
  }, []);
  const coal = useMemo(() => coalMat(), []);
  const pl = useMemo(() => {
    const l = new THREE.PointLight("#ff8a3c", 1, 0, 2);
    l.shadow.mapSize.set(512, 512); l.shadow.bias = -0.004; l.shadow.normalBias = 0.03; l.shadow.radius = 4;
    l.shadow.camera.near = 0.15; l.shadow.camera.far = 25;
    return l;
  }, []);
  const fl = flicker(st.f), I = intensity * (1 - rain * 0.25);
  pl.intensity = 26 * light * I * fl;
  pl.castShadow = shadows;
  pl.position.set(Math.sin(t * 7.3) * 0.04, 0.55 + 0.05 * fl, Math.cos(t * 6.1) * 0.04);
  // flame cards turn to the camera around y; drawn back to front
  const cam = st.cam.pos, yaw = Math.atan2(cam[0] - at[0], cam[2] - at[2]);
  const order = tongues.map((tg, i) => {
    const dx = at[0] + tg.off[0] - cam[0], dz = at[2] + tg.off[1] - cam[2];
    return [i, dx * dx + dz * dz] as [number, number];
  }).sort((a, b) => b[1] - a[1]);
  const lean = Math.atan2(Math.hypot(...wind), 1) * 0.6;
  const em = ember.material as THREE.ShaderMaterial;
  em.uniforms.uTime.value = t; em.uniforms.uPx.value = st.pxH / 1920; em.uniforms.uI.value = I; (em.uniforms.uWind.value as THREE.Vector2).set(...wind);
  coal.uniforms.uTime.value = t; coal.uniforms.uI.value = I;
  return (
    <group position={at}>
      <primitive object={parts.stone} dispose={null} />
      <primitive object={parts.log} dispose={null} />
      <mesh material={coal} position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow><circleGeometry args={[0.5, 32]} /></mesh>
      <primitive object={pl} dispose={null} />
      {order.map(([i], k) => {
        const tg = tongues[i], s = I * (1 - rain * 0.2) * (0.92 + 0.12 * Math.sin(t * 3 + tg.seed));
        tg.mat.uniforms.uTime.value = t + tg.seed; tg.mat.uniforms.uSeed.value = tg.seed; tg.mat.uniforms.uI.value = Math.min(1.2, 0.8 + I * 0.3); tg.mat.uniforms.uRain.value = rain;
        return (
          <group key={i} position={[tg.off[0], 0.1, tg.off[1]]} rotation={[0, yaw, 0]}>
            <group rotation={[0, 0, -wind[0] * lean * 2]}>
              <mesh material={tg.mat} renderOrder={10 + k} position={[0, (tg.h * s) / 2, 0]} scale={[tg.w * s, tg.h * s, 1]} frustumCulled={false}><planeGeometry args={[1, 1]} /></mesh>
            </group>
          </group>
        );
      })}
      <primitive object={ember} dispose={null} />
      {smoke > 0.01 ? <Smoke amount={smoke * (1 + rain * 0.6)} t={t} cam={cam} at={at} /> : null}
    </group>
  );
};

// soft smoke puffs rising from the fire (camera-facing, cycling)
const smokeMat = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, fog: true,
  uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uA: { value: 0.3 }, uCol: { value: new THREE.Color("#8a8a8a") } }]),
  vertexShader: `#include <fog_pars_vertex>
    varying vec2 vUv; void main(){ vUv = uv; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
    }`,
  fragmentShader: `#include <fog_pars_fragment>
    uniform float uA; uniform vec3 uCol; varying vec2 vUv; ${NOISE_GLSL}
    void main(){ vec2 p = vUv * 2.0 - 1.0; float n = ghNoise(vUv * 3.0) * 0.25; float a = (1.0 - smoothstep(0.2, 1.0, length(p) + n)) * uA; gl_FragColor = vec4(uCol, a);
    #include <fog_fragment>
    }`,
});
const Smoke: React.FC<{ amount: number; t: number; cam: V3; at: V3 }> = ({ amount, t, cam, at }) => {
  const mats = useMemo(() => Array.from({ length: 6 }, () => smokeMat()), []);
  const yaw = Math.atan2(cam[0] - at[0], cam[2] - at[2]);
  return (
    <>
      {mats.map((m, i) => {
        const life = ((t * 0.18 + i / 6) % 1), h = 0.9 + life * 3.2, s = 0.4 + life * 1.4;
        m.uniforms.uA.value = amount * 0.22 * Math.sin(Math.PI * life);
        return <mesh key={i} material={m} position={[Math.sin(t * 0.5 + i) * 0.2 + life * 0.5, h, Math.cos(t * 0.4 + i) * 0.2]} rotation={[0, yaw, i]} scale={s} renderOrder={9} frustumCulled={false}><planeGeometry args={[1, 1]} /></mesh>;
      })}
    </>
  );
};

// ---------------------------------------------------------------- kerosene hurricane lamp
const lampParts = () => memo("gh-lamp", () => {
  const tin = new THREE.MeshStandardMaterial({ color: "#7a2e22", roughness: 0.55, metalness: 0.35 });
  const metal = new THREE.MeshStandardMaterial({ color: "#3a3430", roughness: 0.5, metalness: 0.6 });
  const L = (pts: [number, number][], seg = 24) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
  const base = L([[0, 0], [0.085, 0], [0.095, 0.015], [0.095, 0.055], [0.07, 0.07], [0.045, 0.075], [0, 0.075]]);
  const cap = L([[0, 0.26], [0.03, 0.26], [0.075, 0.235], [0.08, 0.225], [0.05, 0.215], [0, 0.215]]);
  const chimney = L([[0.025, 0.215], [0.028, 0.27], [0.02, 0.29], [0, 0.29]], 12);
  const globeGeo = L([[0.035, 0.075], [0.058, 0.1], [0.068, 0.14], [0.058, 0.185], [0.035, 0.215]], 24);
  const guard: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4, c = Math.cos(a), s = Math.sin(a);
    guard.push(tube([[0.07, 0.07], [0.085, 0.14], [0.072, 0.22]].map(([r, y]) => new THREE.Vector3(c * r, y, s * r)), () => 0.004, 4, () => new THREE.Color("#3a3430")));
  }
  const handle = tube(Array.from({ length: 9 }, (_, i) => { const a = (i / 8) * Math.PI; return new THREE.Vector3(Math.cos(a) * 0.085, 0.26 + Math.sin(a) * 0.09, 0); }), () => 0.004, 4, () => new THREE.Color("#3a3430"));
  return { tin, metal, base, cap, chimney, globeGeo, guard, handle };
});
const globeMat = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, fog: false,
  uniforms: { uI: { value: 1 } },
  vertexShader: `varying vec3 vN, vV, vP; void main(){ vP = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `uniform float uI; varying vec3 vN, vV, vP;
    void main(){ float f = abs(dot(normalize(vN), normalize(vV))); float h = smoothstep(0.075, 0.2, vP.y);
      vec3 c = mix(vec3(1.0, 0.62, 0.22), vec3(1.0, 0.85, 0.55), f) * (2.4 + 2.6 * f * (1.0 - abs(h - 0.4))) * uI;
      gl_FragColor = vec4(c, 0.55 + 0.4 * f); }`,
});
export type LampProps = { at: V3; rot?: number; intensity?: number; light?: number; shadows?: boolean; scale?: number };
/** a kerosene hurricane lamp (~0.35 m tall) standing at `at` (its base), warm flickering light */
export const KeroseneLamp: React.FC<LampProps> = ({ at, rot = 0, intensity = 1, light = 1, shadows = true, scale = 1 }) => {
  const st = useStage();
  const P = lampParts();
  const gm = useMemo(globeMat, []);
  const fm = useMemo(flameMat, []);
  const guard = useMemo(() => mergeGeometries([...P.guard, P.handle].map((g) => g.toNonIndexed()), false)!, [P]);
  const pl = useMemo(() => {
    const l = new THREE.PointLight("#ffa04a", 1, 0, 2);
    l.shadow.mapSize.set(512, 512); l.shadow.bias = -0.003; l.shadow.normalBias = 0.02; l.shadow.radius = 5;
    l.shadow.camera.near = 0.12; l.shadow.camera.far = 25;
    return l;
  }, []);
  const fl = 0.96 + 0.04 * (flicker(st.f, 7) - 0.92) / 0.2;
  pl.intensity = 7 * light * intensity * fl * scale * scale;
  pl.castShadow = shadows;
  gm.uniforms.uI.value = intensity * fl;
  fm.uniforms.uTime.value = st.f / 30; fm.uniforms.uSeed.value = 2; fm.uniforms.uI.value = 1.3 * intensity;
  const yaw = Math.atan2(st.cam.pos[0] - at[0], st.cam.pos[2] - at[2]) - rot;
  return (
    <group position={at} rotation={[0, rot, 0]} scale={scale}>
      <mesh geometry={P.base} material={P.tin} receiveShadow />
      <mesh geometry={P.cap} material={P.tin} castShadow />
      <mesh geometry={P.chimney} material={P.metal} castShadow />
      <mesh geometry={guard} material={MATS().bark} castShadow />
      <mesh geometry={P.globeGeo} material={gm} renderOrder={12} />
      <mesh material={fm} position={[0, 0.125, 0]} rotation={[0, yaw, 0]} scale={[0.028, 0.06, 1]} renderOrder={13}><planeGeometry args={[1, 1]} /></mesh>
      <group position={[0, 0.14, 0]}><primitive object={pl} dispose={null} /></group>
    </group>
  );
};

// ---------------------------------------------------------------- fireflies
const flyMat = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  uniforms: { uTime: { value: 0 }, uPx: { value: 1 }, uI: { value: 1 } },
  vertexShader: `attribute vec4 aF; uniform float uTime, uPx; varying float vA;
    void main(){
      float t = uTime;
      vec3 p = position + vec3(sin(t * (0.3 + aF.x * 0.4) + aF.y * 20.0), sin(t * (0.25 + aF.z * 0.3) + aF.x * 13.0) * 0.5, cos(t * (0.27 + aF.y * 0.3) + aF.z * 17.0)) * (0.6 + aF.w);
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * mv;
      float blink = smoothstep(0.55, 0.95, sin(t * (1.1 + aF.w) + aF.x * 40.0) * 0.5 + 0.5);
      vA = blink;
      gl_PointSize = clamp(14.0 / -mv.z, 1.5, 9.0) * uPx;
    }`,
  fragmentShader: `uniform float uI; varying float vA;
    void main(){ vec2 p = gl_PointCoord * 2.0 - 1.0; float d = dot(p, p); float a = exp(-d * 4.0) + exp(-d * 30.0); gl_FragColor = vec4(vec3(0.75, 1.0, 0.35) * a * vA * uI * 4.0, 1.0); }`,
});
/** fireflies drifting in a box: centre, half-size [x, y, z], count */
export const Fireflies: React.FC<{ at: V3; size?: V3; count?: number; intensity?: number; seed?: number }> = ({ at, size = [8, 1.5, 8], count = 60, intensity = 1, seed = 1 }) => {
  const st = useStage();
  const pts = useMemo(() => {
    const r = rng(seed), pos = new Float32Array(count * 3), a = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) { pos.set([(r() * 2 - 1) * size[0], r() * size[1] * 2, (r() * 2 - 1) * size[2]], i * 3); a.set([r(), r(), r(), r()], i * 4); }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aF", new THREE.BufferAttribute(a, 4));
    const p = new THREE.Points(g, flyMat()); p.frustumCulled = false; p.renderOrder = 7;
    return p;
  }, [count, seed, size[0], size[1], size[2]]); // eslint-disable-line react-hooks/exhaustive-deps
  const m = pts.material as THREE.ShaderMaterial;
  m.uniforms.uTime.value = st.f / 30; m.uniforms.uPx.value = st.pxH / 1920; m.uniforms.uI.value = intensity;
  return <primitive object={pts} position={at} dispose={null} />;
};
