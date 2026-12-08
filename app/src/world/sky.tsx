// Sky for every Onoda world: a painted gradient dome that rides with the camera (always inside the far plane), with a
// soft sun or a big stylised moon (HDR, so it blooms), a glow around it and a star field at night. Plus <Clouds>:
// soft painterly cumulus made of camera-facing puffs (instanced, depth-sorted every frame), lit warm on top and cool
// underneath from the mood; the camera may fly through them (puffs fade out near the lens).
import React, { useMemo } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { untone } from "../engine/tone";
import { useStage } from "../engine/context";
import { MoodArg, MoodState, moodOf } from "./moods";
import { fbm, memo, NOISE_GLSL, rng, V3 } from "./util";

const vec = (hex: string) => { const c = untone(hex); return new THREE.Vector3(c.r, c.g, c.b); };
const lin = (hex: string) => { const c = new THREE.Color(hex); return new THREE.Vector3(c.r, c.g, c.b); };

/** GLSL sky gradient shared with the ocean's reflections (uZen, uHor, uHaze, uGlowCol, uGlowI, uSunDir) */
export const SKY_GLSL = /* glsl */ `
vec3 ghSkyBase(vec3 d) {
  float h = d.y;
  vec3 c = mix(uHor, uZen, pow(smoothstep(-0.01, 0.7, h), 0.6));
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = max(mix(vec3(l), c, 1.3), 0.0);                       // keep the mid-sky clean (no grey between gold and blue)
  return mix(c, uHaze, smoothstep(0.06, -0.03, h));
}
vec3 ghGlow(vec3 d) { float g = max(dot(d, uSunDir), 0.0); return uGlowCol * uGlowI * (pow(g, 6.0) * 0.35 + pow(g, 48.0) * 0.5); }
vec3 ghSky(vec3 d) { return ghSkyBase(d) + ghGlow(d); }`;

export const skyUniforms = (m: MoodState) => ({
  uZen: vec(m.zenith), uHor: vec(m.horizon), uHaze: vec(m.haze), uGlowCol: lin(m.glow), uGlowI: m.glowI,
  uSunDir: new THREE.Vector3(...m.sunDir), uDiscCol: lin(m.disc === "moon" ? "#e8eeff" : "#fff2d0"), uDiscI: m.discI, uMoon: m.disc === "moon" ? 1 : 0, uDisc: m.disc === "none" ? 0 : 1,
});
/** write a mood into a material's sky uniforms (during render) */
export function setSkyUniforms(u: Record<string, THREE.IUniform>, m: MoodState) {
  const s = skyUniforms(m);
  for (const [k, v] of Object.entries(s)) { if (!u[k]) continue; if (v instanceof THREE.Vector3) (u[k].value as THREE.Vector3).copy(v); else u[k].value = v; }
}

const skyMat = () => new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false,
  uniforms: {
    uZen: { value: new THREE.Vector3() }, uHor: { value: new THREE.Vector3() }, uHaze: { value: new THREE.Vector3() },
    uGlowCol: { value: new THREE.Vector3() }, uGlowI: { value: 0 }, uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uDiscCol: { value: new THREE.Vector3() }, uDiscI: { value: 0 }, uMoon: { value: 0 }, uDisc: { value: 1 }, uDiscSize: { value: 1 },
    uFogCol: { value: new THREE.Vector3() }, uFogMix: { value: 0 },
  },
  vertexShader: `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform vec3 uZen, uHor, uHaze, uGlowCol, uSunDir, uDiscCol, uFogCol; uniform float uGlowI, uDiscI, uMoon, uDisc, uDiscSize, uFogMix; varying vec3 vDir;
    ${NOISE_GLSL}
    ${SKY_GLSL}
    void main(){
      vec3 d = normalize(vDir);
      vec3 c = ghSkyBase(d);
      c = mix(c, uFogCol, uFogMix * (1.0 - smoothstep(0.15, 0.7, d.y)));
      c += ghGlow(d) * (1.0 - 0.6 * uFogMix);
      // disc in a tangent frame around the sun / moon
      vec3 t1 = normalize(cross(uSunDir, abs(uSunDir.y) > 0.95 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0)));
      vec3 t2 = cross(uSunDir, t1);
      float R = mix(0.012, 0.028, uMoon) * uDiscSize;      // angular radius (rad)
      vec2 q = vec2(dot(d, t1), dot(d, t2)) / R;
      float front = step(0.0, dot(d, uSunDir));
      float r = length(q);
      float disc = (1.0 - smoothstep(0.93, 1.0, r)) * front * uDisc;
      vec3 dc = uDiscCol;
      if (uMoon > 0.5) {
        float mare = ghFbm(q * 1.7 + 3.0) * 0.5 + 0.5;
        dc *= mix(1.0, 0.72, smoothstep(0.5, 0.72, mare)) * (0.86 + 0.14 * (1.0 - r * r));
      }
      c = mix(c, dc * uDiscI, disc);
      // halo just outside the disc
      c += uDiscCol * uDisc * front * uDiscI * 0.05 * exp(-max(r - 1.0, 0.0) * mix(1.2, 0.9, uMoon)) * (1.0 - disc);
      gl_FragColor = vec4(c, 1.0);
    }`,
});

const starGeo = (n: number) => memo(`stars-${n}`, () => {
  const r = rng(77), pos = new Float32Array(n * 3), att = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const u = r() * 2 - 1, a = r() * Math.PI * 2, s = Math.sqrt(1 - u * u);
    const y = Math.abs(u) * 0.98 + 0.02;   // upper hemisphere
    pos.set([Math.cos(a) * s, y, Math.sin(a) * s], i * 3);
    const big = r();
    att.set([big < 0.94 ? 0.6 + r() * 0.8 : 1.6 + r() * 1.6, r() * 6.28], i * 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("aStar", new THREE.BufferAttribute(att, 2));
  return g;
});
const starMat = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  uniforms: { uR: { value: 900 }, uAmt: { value: 1 }, uPx: { value: 1 }, uTime: { value: 0 } },
  vertexShader: `attribute vec2 aStar; uniform float uR, uPx, uTime; varying float vB;
    void main(){
      vec4 mv = modelViewMatrix * vec4(position * uR, 1.0);
      gl_Position = projectionMatrix * mv;
      float tw = 0.75 + 0.25 * sin(uTime * 2.2 + aStar.y * 7.0);
      vB = aStar.x * tw * smoothstep(0.02, 0.25, position.y);
      gl_PointSize = (1.6 + aStar.x * 1.6) * uPx;
    }`,
  fragmentShader: `uniform float uAmt; varying float vB;
    void main(){ vec2 p = gl_PointCoord * 2.0 - 1.0; float a = exp(-dot(p, p) * 3.2); gl_FragColor = vec4(vec3(0.85, 0.9, 1.0) * vB * a * uAmt * 1.6, 1.0); }`,
});

export type SkyProps = { mood: MoodArg; discSize?: number; stars?: number };
/** sky dome around the camera (radius 0.9 x camera.far) */
export const Sky: React.FC<SkyProps> = ({ mood, discSize = 1, stars }) => {
  const st = useStage();
  const { camera } = useThree();
  const m = moodOf(mood);
  const mat = useMemo(skyMat, []);
  const sMat = useMemo(starMat, []);
  const R = (camera as THREE.PerspectiveCamera).far * 0.9;
  setSkyUniforms(mat.uniforms, m);
  mat.uniforms.uDiscSize.value = discSize;
  const fc = untone(m.fog);
  (mat.uniforms.uFogCol.value as THREE.Vector3).set(fc.r, fc.g, fc.b);
  mat.uniforms.uFogMix.value = Math.min(1, Math.max(0, 1 - (m.fogFar - 60) / 900));
  const amt = stars ?? m.stars;
  sMat.uniforms.uR.value = R * 0.97; sMat.uniforms.uAmt.value = amt; sMat.uniforms.uPx.value = st.pxH / 1920; sMat.uniforms.uTime.value = st.f / 30;
  const p = st.cam.pos;
  return (
    <group position={p}>
      <mesh material={mat} renderOrder={-10} frustumCulled={false} scale={R}><sphereGeometry args={[1, 48, 24]} /></mesh>
      {amt > 0.01 ? <points geometry={starGeo(2600)} material={sMat} renderOrder={-9} frustumCulled={false} /> : null}
    </group>
  );
};

// ---------------------------------------------------------------- clouds
/** soft eroded puff: R = density (flat base, noisy wisps), G = how lit (top / upper-left bright) */
const puffTex = () => memo("gh-puff", () => {
  const S = 192, data = new Uint8Array(S * S * 4), r = rng(5);
  const blobs: [number, number, number][] = [];
  for (let i = 0; i < 14; i++) { const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 0.42; blobs.push([Math.cos(a) * d, Math.sin(a) * d * 0.55 + 0.05, 0.22 + r() * 0.2]); }
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const u = (i / (S - 1)) * 2 - 1, v = 1 - (j / (S - 1)) * 2;
    let d = 0;
    for (const [x, y, rr] of blobs) d += Math.exp(-((u - x) ** 2 + (v - y) ** 2) / (rr * rr));
    d *= smoothstepJS(-0.6, -0.15, v) * (1 - smoothstepJS(0.75, 1.0, Math.hypot(u, v * 1.1)));
    const n = fbm(u * 3.2 + 7, v * 3.2, 4, 3);
    const a = smoothstepJS(0.3, 0.95, d + n * 0.38) * 0.84 + smoothstepJS(0.15, 0.4, d + n * 0.5) * 0.1;
    const lit = Math.min(1, Math.max(0, 0.5 + v * 0.7 - u * 0.15 + n * 0.35));
    data.set([Math.round(a * 255), Math.round(lit * 255), 0, 255], (j * S + i) * 4);
  }
  const t = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  t.flipY = false; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true;
  return t;
});
const smoothstepJS = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export type CloudSpec = { at: V3; size: number; puffs?: number; flat?: number };
const cloudMat = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, fog: false,
  uniforms: { map: { value: puffTex() }, uLit: { value: new THREE.Vector3() }, uDark: { value: new THREE.Vector3() }, uHaze: { value: new THREE.Vector3() }, uFogFar: { value: 3000 }, uOpacity: { value: 1 } },
  vertexShader: `attribute vec3 aPuff; varying vec2 vUv; varying float vShade, vA, vFar;
    uniform float uFogFar;
    void main(){
      vec3 c = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
      float s = length(instanceMatrix[0].xyz);
      vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
      vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
      float a = aPuff.y; vec2 p = mat2(cos(a), -sin(a), sin(a), cos(a)) * position.xy;
      vec4 mv = viewMatrix * vec4(c + (right * p.x + up * p.y) * s, 1.0);
      gl_Position = projectionMatrix * mv;
      vUv = uv; vShade = aPuff.x;
      float d = -mv.z;
      vA = aPuff.z * smoothstep(s * 0.1, s * 0.8, d);
      vFar = smoothstep(uFogFar * 0.25, uFogFar * 1.1, d);
    }`,
  fragmentShader: `uniform sampler2D map; uniform vec3 uLit, uDark, uHaze; uniform float uOpacity; varying vec2 vUv; varying float vShade, vA, vFar;
    void main(){
      vec4 t = texture2D(map, vUv);
      float a = t.r * vA * uOpacity;
      if (a < 0.004) discard;
      float k = clamp(vShade * 0.95 + (t.g - 0.5) * 0.8, 0.0, 1.0);
      k = k * k * (3.0 - 2.0 * k);
      vec3 c = mix(uDark, uLit, k);
      c = mix(c, uHaze, vFar * 0.7);
      gl_FragColor = vec4(c, a);
    }`,
});

/** a field of clouds; specs in world metres. Colours from the mood (lit = sun-tinted white, dark = sky-tinted) */
export const Clouds: React.FC<{ mood: MoodArg; clouds: CloudSpec[]; seed?: number; opacity?: number }> = ({ mood, clouds, seed = 1, opacity = 1 }) => {
  const st = useStage();
  const m = moodOf(mood);
  const mat = useMemo(cloudMat, []);
  const data = useMemo(() => {
    const r = rng(seed), list: { p: V3; s: number; shade: number; rot: number; a: number; c: V3; R: number }[] = [];
    for (const c of clouds) {
      const n = c.puffs ?? Math.round(10 + c.size / 12), flat = c.flat ?? 0.35;
      for (let i = 0; i < n; i++) {
        const a = r() * Math.PI * 2, d = Math.sqrt(r()) * c.size * 0.5, h = (r() - 0.3) * c.size * flat;
        const y = c.at[1] + h * (1 - (d / (c.size * 0.5)) * 0.6);
        const s = c.size * (0.38 + r() * 0.3) * (1 - (d / c.size) * 0.5);
        list.push({ p: [c.at[0] + Math.cos(a) * d, y, c.at[2] + Math.sin(a) * d * 0.8], s, shade: (y - c.at[1]) / (c.size * flat) + 0.45, rot: (r() - 0.5) * 0.4, a: 0.62 + r() * 0.25, c: c.at, R: c.size * 0.5 });
      }
    }
    const geo = new THREE.PlaneGeometry(1, 1);
    const att = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 3), 3);
    geo.setAttribute("aPuff", att);
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    mesh.frustumCulled = false; mesh.renderOrder = -5;
    return { list, mesh, att };
  }, [clouds, seed, mat]);
  // back-to-front every frame (soft puffs blend in order)
  const cp = st.cam.pos;
  const order = data.list.map((x, i) => [i, (x.p[0] - cp[0]) ** 2 + (x.p[1] - cp[1]) ** 2 + (x.p[2] - cp[2]) ** 2] as [number, number]).sort((a, b) => b[1] - a[1]);
  const M = new THREE.Matrix4();
  order.forEach(([i], k) => {
    const x = data.list[i];
    M.makeScale(x.s, x.s, x.s).setPosition(x.p[0], x.p[1], x.p[2]);
    data.mesh.setMatrixAt(k, M);
    const ox = x.p[0] - x.c[0], oy = x.p[1] - x.c[1], oz = x.p[2] - x.c[2], ol = Math.hypot(ox, oy, oz) || 1;
    const sunSide = (ox * m.sunDir[0] + oy * m.sunDir[1] + oz * m.sunDir[2]) / ol;
    data.att.setXYZ(k, Math.min(1.2, Math.max(-0.2, x.shade * 0.55 + sunSide * 0.45 * Math.min(1, ol / x.R) + 0.1)), x.rot, x.a);
  });
  data.mesh.instanceMatrix.needsUpdate = true; data.att.needsUpdate = true;
  const lit = new THREE.Color(m.sunCol).lerp(new THREE.Color("#ffffff"), 0.45).multiplyScalar(Math.min(1.25, 0.35 + m.sunI * 0.3));
  const dark = new THREE.Color(m.zenith).lerp(new THREE.Color(m.haze), 0.45).lerp(new THREE.Color(m.hemiSky), 0.25).multiplyScalar(0.9);
  const ul = untone(lit), ud = untone(dark), uh = untone(m.haze);
  (mat.uniforms.uLit.value as THREE.Vector3).set(ul.r, ul.g, ul.b);
  (mat.uniforms.uDark.value as THREE.Vector3).set(ud.r, ud.g, ud.b);
  (mat.uniforms.uHaze.value as THREE.Vector3).set(uh.r, uh.g, uh.b);
  mat.uniforms.uFogFar.value = m.fogFar;
  mat.uniforms.uOpacity.value = opacity;
  return <primitive object={data.mesh} dispose={null} />;
};
