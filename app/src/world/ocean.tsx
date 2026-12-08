// <Ocean>: stylised sea around the camera. A radial grid (fine under the lens, ~6 km out) rides with the camera; the
// waves are sampled in WORLD space (no swimming). Colour from the distance to the coast: pale shallows -> turquoise
// lagoon with coral blotches -> a broken white reef-foam ring -> deep blue; shore foam lines roll in and lap the sand.
// Fresnel sky reflection (same gradient as <Sky>), a sun / moon glint path with sparkles (HDR -> bloom), linear fog.
// shore: "island" uses islandD() (island.tsx); { p, n } is a straight coast through p with inland normal n (beaches).
import React, { useMemo } from "react";
import * as THREE from "three";
import { useStage } from "../engine/context";
import { untone } from "../engine/tone";
import { ISLAND_GLSL } from "./island";
import { MoodArg, moodOf } from "./moods";
import { SKY_GLSL, setSkyUniforms } from "./sky";
import { memo, NOISE_GLSL } from "./util";

const gridGeo = () => memo("gh-ocean-grid", () => {
  const rings: number[] = [0];
  let r = 0;
  while (r < 7000) { r = r * 1.05 + 0.3; rings.push(r); }
  const seg = 200, pos: number[] = [], idx: number[] = [];
  for (let i = 0; i < rings.length; i++) for (let k = 0; k < seg; k++) {
    const a = (k / seg) * Math.PI * 2 + (i % 2) * (Math.PI / seg);
    pos.push(Math.cos(a) * rings[i], 0, Math.sin(a) * rings[i]);
  }
  for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < seg; k++) {
    const a = i * seg + k, b = i * seg + ((k + 1) % seg), c = (i + 1) * seg + k, d = (i + 1) * seg + ((k + 1) % seg);
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
});

const COMMON = /* glsl */ `
uniform float uTime, uShoreMode, uAmp;
uniform vec2 uLineP, uLineN;
${NOISE_GLSL}
${ISLAND_GLSL}
float shoreD(vec2 p) {
  if (uShoreMode < 0.5) return islandD(p);
  vec2 t = vec2(-uLineN.y, uLineN.x);
  return dot(p - uLineP, uLineN) + 3.0 * ghNoise(vec2(dot(p, t) * 0.035, 0.5)) + 1.2 * ghNoise(vec2(dot(p, t) * 0.13, 3.1));
}
// sum of 4 travelling sines: (h, dh/dx, dh/dz)
vec3 waves(vec2 p, float t) {
  vec3 o = vec3(0.0);
  vec2 D[4]; float L[4]; float A[4];
  D[0] = normalize(vec2(0.8, 0.6)); L[0] = 27.0; A[0] = 0.22;
  D[1] = normalize(vec2(-0.3, 1.0)); L[1] = 13.0; A[1] = 0.1;
  D[2] = normalize(vec2(0.9, -0.4)); L[2] = 7.5; A[2] = 0.05;
  D[3] = normalize(vec2(0.25, 0.95)); L[3] = 4.1; A[3] = 0.022;
  for (int i = 0; i < 4; i++) {
    float k = 6.2831853 / L[i], w = sqrt(9.8 * k) * 0.8, ph = k * dot(D[i], p) - w * t + float(i) * 1.7;
    o.x += A[i] * sin(ph);
    o.yz += A[i] * k * cos(ph) * D[i];
  }
  return o;
}
float waveAmp(float d, float dist) { return uAmp * mix(0.3, 1.0, smoothstep(-1.0, -30.0, d)) * (1.0 - smoothstep(180.0, 700.0, dist)); }
`;

const oceanMat = () => new THREE.ShaderMaterial({
  uniforms: {
    uTime: { value: 0 }, uShoreMode: { value: 0 }, uAmp: { value: 1 }, uLineP: { value: new THREE.Vector2() }, uLineN: { value: new THREE.Vector2(0, -1) },
    uZen: { value: new THREE.Vector3() }, uHor: { value: new THREE.Vector3() }, uHaze: { value: new THREE.Vector3() },
    uGlowCol: { value: new THREE.Vector3() }, uGlowI: { value: 0 }, uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uSunCol: { value: new THREE.Vector3(1, 1, 1) }, uShiny: { value: 300 }, uPathW: { value: 0.07 }, uGlint: { value: 1 }, uReef: { value: 1 },
    uDeep: { value: new THREE.Vector3() }, uMid: { value: new THREE.Vector3() }, uLagoon: { value: new THREE.Vector3() },
    uShallow: { value: new THREE.Vector3() }, uFoam: { value: new THREE.Vector3() },
    uFogCol: { value: new THREE.Vector3() }, uFogNear: { value: 100 }, uFogFar: { value: 3000 },
  },
  vertexShader: `${COMMON}
    varying vec3 vW;
    void main(){
      vec4 w = modelMatrix * vec4(position, 1.0);
      float d = shoreD(w.xz), dist = length(w.xz - cameraPosition.xz);
      w.y += waves(w.xz, uTime).x * waveAmp(d, dist);
      vW = w.xyz;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: `${COMMON}
    uniform vec3 uZen, uHor, uHaze, uGlowCol, uSunDir, uSunCol, uDeep, uMid, uLagoon, uShallow, uFoam, uFogCol;
    uniform float uGlowI, uShiny, uGlint, uFogNear, uFogFar, uReef, uPathW;
    varying vec3 vW;
    ${SKY_GLSL}
    void main(){
      vec2 p = vW.xz;
      float t = uTime, fd = length(vW - cameraPosition);
      float d = shoreD(p), s = -d;                       // s: metres out from the coast
      vec3 wv = waves(p, t) * waveAmp(d, fd);
      vec3 N = normalize(vec3(-wv.y, 1.0, -wv.z));
      // small ripples (fade with distance: no shimmer from high up)
      float rf = 1.0 - smoothstep(30.0, 260.0, fd);
      vec2 q = p * 0.7 + t * vec2(0.25, 0.18);
      float e = 0.15, n0 = ghNoise(q), nx = ghNoise(q + vec2(e, 0.0)), nz = ghNoise(q + vec2(0.0, e));
      N = normalize(N + vec3(n0 - nx, 0.0, n0 - nz) * 0.9 * rf);
      vec3 V = normalize(cameraPosition - vW);
      // body colour from the distance to the coast
      float reefD = (46.0 + 16.0 * ghFbm(p / 70.0)) * uReef;
      vec3 body = mix(uShallow, uLagoon, smoothstep(0.0, 12.0, s));
      body = mix(body, uMid, smoothstep(reefD - 4.0, reefD + 5.0, s));
      body = mix(body, uDeep, smoothstep(reefD + 12.0, reefD + 160.0, s));
      float coral = smoothstep(0.1, 0.55, ghFbm(p / 11.0)) * smoothstep(8.0, 20.0, s) * (1.0 - smoothstep(reefD - 3.0, reefD + 2.0, s));
      body = mix(body, body * vec3(0.62, 0.8, 0.82), coral * 0.75 * uReef);
      float ndl = max(dot(N, uSunDir), 0.0);
      body *= 0.88 + 0.2 * ndl;
      // fresnel reflection of the sky
      vec3 R = reflect(-V, N); R.y = abs(R.y);
      float fr = 0.03 + 0.97 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
      vec3 col = mix(body, ghSky(R), clamp(fr, 0.0, 0.8));
      // glitter path toward the sun / moon: a tall narrow band in reflected-azimuth space (reads from any height),
      // dappled by sparkles (fine near the lens, broad far away), plus the true wave highlight near the camera
      vec3 R0 = reflect(-V, vec3(0.0, 1.0, 0.0));
      float daz = acos(clamp(dot(normalize(R0.xz + 1e-5), normalize(uSunDir.xz + 1e-5)), -1.0, 1.0));
      float del = R0.y - uSunDir.y;
      float path = exp(-daz * daz / (uPathW * uPathW)) * exp(-del * del / 0.07);
      float nearW = 1.0 - smoothstep(50.0, 300.0, fd);
      float sN = smoothstep(0.5, 0.85, ghNoise(p * 1.9 + t * vec2(1.1, -0.7)) * ghNoise(p * 0.7 - t * vec2(0.3, 0.5)) * 2.0);
      float sF = smoothstep(0.25, 0.8, ghNoise(p * vec2(0.09, 0.05) + t * vec2(0.06, -0.04)) * 0.6 + ghNoise(p * 0.21 - t * 0.05) * 0.5);
      float spark = mix(sF, sN, nearW);
      float rs = max(dot(R, uSunDir), 0.0);
      col += uSunCol * uGlint * (path * (0.22 + 2.4 * spark) + pow(rs, uShiny) * (0.4 + 2.6 * sN) * nearW);
      // foam: rim on the sand, rolling lines, the reef ring
      float rim = 1.0 - smoothstep(0.0, 1.2 + 0.7 * ghNoise(p * 0.45) + fd * 0.004, s);
      float lines = smoothstep(0.8, 0.97, sin(s * 1.25 - t * 1.5 + ghNoise(p * 0.12) * 2.5)) * (1.0 - smoothstep(1.5, 10.0, s)) * (1.0 - smoothstep(80.0, 260.0, fd));
      float brk = smoothstep(-0.25, 0.45, ghNoise(p * 0.8 + t * 0.2));
      float reefF = (1.0 - smoothstep(0.0, 3.0 + fd * 0.003, abs(s - reefD - 3.0))) * smoothstep(-0.15, 0.5, ghNoise(p * 0.22 + vec2(t * 0.12, 0.0))) * uReef;
      float foam = clamp(max(rim * (0.75 + 0.25 * brk), lines * brk) + reefF * 0.9, 0.0, 1.0);
      col = mix(col, uFoam * (0.82 + 0.25 * ndl), foam);
      // fog (linear, like THREE.Fog)
      col = mix(col, uFogCol, clamp((fd - uFogNear) / (uFogFar - uFogNear), 0.0, 1.0));
      gl_FragColor = vec4(col, 1.0);
    }`,
});

export type OceanProps = {
  mood: MoodArg;
  shore?: "island" | { p: [number, number]; n: [number, number] };
  amp?: number;          // wave height multiplier (default 1)
  reef?: boolean;        // reef ring + lagoon (default: true for the island, false for a straight shore)
  fog?: boolean;         // default true
};
const v3 = (c: THREE.Color, out: THREE.Vector3) => out.set(c.r, c.g, c.b);

export const Ocean: React.FC<OceanProps> = ({ mood, shore = "island", amp = 1, reef, fog = true }) => {
  const st = useStage();
  const m = moodOf(mood);
  const mat = useMemo(oceanMat, []);
  const u = mat.uniforms;
  u.uTime.value = st.f / 30;
  u.uAmp.value = amp;
  if (shore === "island") u.uShoreMode.value = 0;
  else { u.uShoreMode.value = 1; (u.uLineP.value as THREE.Vector2).set(...shore.p); (u.uLineN.value as THREE.Vector2).set(...shore.n).normalize(); }
  u.uReef.value = (reef ?? shore === "island") ? 1 : 0;
  setSkyUniforms(u, m);
  const w = m.water;
  v3(untone(w.deep), u.uDeep.value); v3(untone(w.mid), u.uMid.value); v3(untone(w.lagoon), u.uLagoon.value);
  v3(untone(w.shallow), u.uShallow.value); v3(untone(w.foam), u.uFoam.value);
  const sc = new THREE.Color(m.sunCol).multiplyScalar(m.disc === "moon" ? 1.4 : 1.6);
  v3(sc, u.uSunCol.value);
  u.uShiny.value = m.disc === "moon" ? 110 : 320;
  u.uPathW.value = m.disc === "moon" ? 0.055 : 0.09;
  u.uGlint.value = m.disc === "none" ? 0 : w.glint;
  v3(untone(m.fog), u.uFogCol.value);
  u.uFogNear.value = fog ? m.fogNear : 1e6; u.uFogFar.value = fog ? m.fogFar : 2e6;
  const p = st.cam.pos;
  return <mesh geometry={gridGeo()} material={mat} position={[p[0], 0, p[2]]} frustumCulled={false} receiveShadow={false} />;
};
