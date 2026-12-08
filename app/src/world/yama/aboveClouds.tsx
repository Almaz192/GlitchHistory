// READY
// <AboveClouds>: the video 03 hook world (shots 1-2, and the name reveal 13): high above a sea of clouds at dawn, one
// grassy hilltop pokes out of it, and far away on the horizon two stylised atomic clouds rise, one on each side.
// The man stands on the hilltop at HILL_TOP facing +z (the camera comes from +z; the two clouds are behind him at -z).
//   <AboveClouds f={f} tL={0..1} tR={0..1} wind={0.6} />    (+ put <YamaPerson position={HILL_TOP} .../> next to it)
// Pieces: a sky dome (world/sky.tsx) in a pink-gold dawn mood, the key light from the low sun behind the camera on the
// right, a displaced "cloud sea" (radial mesh, lumpy cumulus tops lit warm, lavender in the valleys, fading into the
// horizon haze), soft billboard puffs around the hill and a few towers in the middle distance, the hill (radial
// height field, grass / rock vertex colours, rocks) with wind-swept grass blades, and the two <Mushroom>s.
// Render-safe: geometry and materials are built once (memo / useMemo); clock, wind, grass matrices, uniforms and the
// camera clip range are written during render.
import React, { useMemo } from "react";
import * as THREE from "three";
import { useStage } from "../../engine/context";
import { untone } from "../../engine/tone";
import { WorldLights } from "../lights";
import { MoodState, sunAt } from "../moods";
import { Clouds, CloudSpec, Sky } from "../sky";
import { clamp, fbm, memo, mixHex, NOISE_GLSL, rng, smooth, useCamRange, V3 } from "../util";
import { Mushroom } from "./mushroom";

// ---------------------------------------------------------------- layout
/** where the man stands (feet) */
export const HILL_TOP: V3 = [0, 34, 0];
/** the two far clouds: ground points (they rise out of the cloud sea) and their scale (MUSH_H x scale = 2 km tall) */
export const ABOVE_MUSH = { left: [-1650, -40, -14000] as V3, right: [1750, -40, -14600] as V3, scale: 20 };
/** dawn above the clouds: low sun behind the camera on the right, pink-gold horizon, soft blue zenith */
export const DAWN_ABOVE: MoodState = {
  sunDir: sunAt(150, 11), sunCol: "#ffd4b0", sunI: 2.9, hemiSky: "#b7c4e4", hemiGround: "#d6b8a8", hemiI: 1.05,
  fog: "#efd2c4", fogNear: 3000, fogFar: 70000, zenith: "#6f93cc", horizon: "#f6c4ad", haze: "#edd0c4", glow: "#ffb27a", glowI: 0.7,
  disc: "sun", discI: 8, stars: 0,
  water: { deep: "#1c5f86", mid: "#2b86a8", lagoon: "#3fc2c4", shallow: "#8fe3d2", foam: "#fff6e6", glint: 1 }, leafLift: 0.4,
};
/** the colour of the horizon line of the sky dome (what the cloud sea fades into) */
const horizonCol = (m: MoodState) => mixHex(m.horizon, m.haze, 0.74);

// ---------------------------------------------------------------- the hill (radial height field)
const HILL_R = 95;
export function hillHeight(x: number, z: number) {
  const r = Math.hypot(x, z);
  const s = Math.pow(smooth(2.5, 66, r), 0.8);
  let h = 34 * (1 - s) - 34 * s;
  h += 2.6 * fbm(x / 13 + 3, z / 13 - 1, 3, 4) * smooth(5, 22, r);       // rough slopes
  h += 0.22 * fbm(x / 3.1, z / 3.1, 2, 9) * (1 - smooth(4, 10, r));     // gentle top
  return h;
}
const hillGeo = () => memo("yamaHill", () => {
  const NR = 90, NA = 160, pos: number[] = [], col: number[] = [], idx: number[] = [];
  const grass = new THREE.Color("#73884a"), grassD = new THREE.Color("#5d7140"), dry = new THREE.Color("#9a9561"), rock = new THREE.Color("#8d8478"), rockD = new THREE.Color("#6f675e");
  const c = new THREE.Color();
  for (let i = 0; i <= NR; i++) {
    const r = HILL_R * Math.pow(i / NR, 1.7);
    for (let j = 0; j <= NA; j++) {
      const a = (j / NA) * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r, y = hillHeight(x, z);
      pos.push(x, y, z);
      const e = 0.6, slope = Math.hypot(hillHeight(x + e, z) - hillHeight(x - e, z), hillHeight(x, z + e) - hillHeight(x, z - e)) / (2 * e);
      const n = fbm(x / 6, z / 6, 3, 21) * 0.5 + 0.5;
      c.copy(grass).lerp(grassD, n * 0.7).lerp(dry, clamp(fbm(x / 9 + 5, z / 9, 2, 3)) * 0.45);
      const rk = smooth(0.75, 1.25, slope + (n - 0.5) * 0.6);
      c.lerp(rock, rk).lerp(rockD, rk * (1 - n) * 0.6);
      col.push(c.r, c.g, c.b);
      if (i < NR && j < NA) { const A = i * (NA + 1) + j, B = A + NA + 1; idx.push(A, A + 1, B, A + 1, B + 1, B); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
});
const hillMat = () => memo("yamaHillMat", () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 }));
/** a few boulders on the slopes */
const ROCKS: [number, number, number, number][] = [[3.6, -2.4, 0.55, 0.4], [-4.2, -1.2, 0.4, 1.3], [5.5, 3.2, 0.7, 2.1], [-6.4, 4.4, 0.85, 0.7], [8.8, -5.5, 1.3, 2.8], [-9.5, -6.8, 1.1, 1.9], [1.8, 7.4, 0.5, 0.2], [-2.6, -8.6, 0.9, 1.1]];
const rockGeo = () => memo("yamaRock", () => {
  const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + 0.18 * fbm(x * 2 + 1, z * 2 + y, 2, 7); p.setXYZ(i, x * k, y * k * 0.62, z * k); }
  g.computeVertexNormals();
  return g;
});
const rockMat = () => memo("yamaRockMat", () => new THREE.MeshStandardMaterial({ color: "#8a8175", roughness: 0.95 }));

// ---------------------------------------------------------------- grass blades (instanced, bent by the wind every frame)
const BLADES = 2200;
const bladeGeo = () => memo("yamaBlade", () => {
  const g = new THREE.PlaneGeometry(0.05, 0.34, 1, 3);
  g.translate(0, 0.17, 0);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = 1 - y / 0.34; p.setX(i, p.getX(i) * (0.15 + 0.85 * k)); p.setZ(i, 0.04 * (y / 0.34) ** 2); }
  g.computeVertexNormals();
  return g;
});
const bladeList = () => memo("yamaBladeList", () => {
  const R = rng(17), L: { x: number; z: number; y: number; s: number; yaw: number; ph: number; c: THREE.Color }[] = [];
  const g1 = new THREE.Color("#7f9650"), g2 = new THREE.Color("#5f7640"), g3 = new THREE.Color("#a3a064");
  while (L.length < BLADES) {
    const r = 0.5 + Math.pow(R(), 0.8) * 14, a = R() * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.hypot(x - HILL_TOP[0], z - HILL_TOP[2]) < 0.35) continue;      // keep his feet clear
    const c = g1.clone().lerp(g2, R()).lerp(g3, R() * R() * 0.6);
    L.push({ x, z, y: hillHeight(x, z) - 0.02, s: 0.6 + R() * 0.9, yaw: R() * Math.PI * 2, ph: R() * 6.28, c });
  }
  return L;
});
const Grass: React.FC<{ t: number; wind: number; windDir: [number, number] }> = ({ t, wind, windDir }) => {
  const data = useMemo(() => {
    const list = bladeList();
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide });
    const mesh = new THREE.InstancedMesh(bladeGeo(), mat, list.length);
    list.forEach((b, i) => mesh.setColorAt(i, b.c));
    mesh.instanceColor!.needsUpdate = true;
    mesh.castShadow = false; mesh.receiveShadow = true; mesh.frustumCulled = false;
    return { list, mesh };
  }, []);
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), qb = new THREE.Quaternion(), e = new THREE.Euler(), ax = new THREE.Vector3(-windDir[1], 0, windDir[0]);
  data.list.forEach((b, i) => {
    const bend = wind * (0.32 + 0.16 * Math.sin(t * 2.3 + b.ph + b.x * 0.4) + 0.08 * Math.sin(t * 5.1 + b.ph * 2));
    q.setFromEuler(e.set(0, b.yaw, 0)); qb.setFromAxisAngle(ax, bend + 0.1);
    M.compose(new THREE.Vector3(b.x, b.y, b.z), qb.multiply(q), new THREE.Vector3(b.s, b.s, b.s));
    data.mesh.setMatrixAt(i, M);
  });
  data.mesh.instanceMatrix.needsUpdate = true;
  return <primitive object={data.mesh} dispose={null} />;
};

// ---------------------------------------------------------------- the cloud sea (radial displaced mesh, own shader)
const SEA_R = 60000;
const seaGeo = () => memo("yamaSea", () => {
  const NR = 170, NA = 200, k = Math.log(SEA_R / 10 + 1) / NR, pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= NR; i++) {
    const r = 10 * (Math.exp(k * i) - 1);
    for (let j = 0; j <= NA; j++) { const a = (j / NA) * Math.PI * 2; pos.push(Math.cos(a) * r, 0, Math.sin(a) * r); if (i < NR && j < NA) { const A = i * (NA + 1) + j, B = A + NA + 1; idx.push(A, A + 1, B, A + 1, B + 1, B); } }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), SEA_R);
  return g;
});
const SEA_GLSL = /* glsl */ `
${NOISE_GLSL}
uniform float uTime;
float seaH(vec2 p) {
  float r = length(p);
  vec2 q = p + vec2(uTime * 1.2, uTime * 0.5);
  float big = ghFbm(q / 420.0) * 0.5 + 0.5;
  float lumps = ghFbm(q / 95.0 + 7.0) * 0.5 + 0.5;
  float fine = ghFbm(q / 28.0 + 3.0);
  float near = 1.0 - smoothstep(2500.0, 9000.0, r);
  float h = 26.0 * pow(big, 1.6) + 12.0 * pow(lumps, 1.4) * (0.35 + 0.65 * near) + 2.2 * fine * (1.0 - smoothstep(600.0, 2500.0, r));
  return h - 14.0;
}`;
const seaMat = () => memo("yamaSeaMat", () => new THREE.ShaderMaterial({
  fog: false,
  uniforms: {
    uTime: { value: 0 }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uLit: { value: new THREE.Vector3() }, uMid: { value: new THREE.Vector3() },
    uShade: { value: new THREE.Vector3() }, uHor: { value: new THREE.Vector3() }, uFogD: { value: 26000 }, uCam: { value: new THREE.Vector3() },
  },
  vertexShader: /* glsl */ `
    ${SEA_GLSL}
    varying vec3 vW; varying vec3 vN; varying float vH;
    void main() {
      vec2 p = position.xz;
      float r = length(p), e = max(1.5, r * 0.012);
      float h = seaH(p);
      float hx = seaH(p + vec2(e, 0.0)) - seaH(p - vec2(e, 0.0)), hz = seaH(p + vec2(0.0, e)) - seaH(p - vec2(0.0, e));
      vN = normalize(vec3(-hx, 2.0 * e, -hz));
      vH = h;
      vec4 w = modelMatrix * vec4(p.x, h, p.y, 1.0);
      vW = w.xyz;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: /* glsl */ `
    ${NOISE_GLSL}
    uniform vec3 uSun, uLit, uMid, uShade, uHor, uCam; uniform float uFogD;
    varying vec3 vW; varying vec3 vN; varying float vH;
    void main() {
      vec3 n = normalize(vN);
      float d = distance(vW, uCam);
      float det = ghFbm(vW.xz / 9.0) * (1.0 - smoothstep(150.0, 900.0, d));
      float wrap = clamp(dot(n, uSun) * 0.6 + 0.45 + det * 0.12, 0.0, 1.0);
      float ao = smoothstep(-12.0, 20.0, vH);
      vec3 c = mix(uShade, uMid, smoothstep(0.1, 0.55, wrap * (0.55 + 0.45 * ao)));
      c = mix(c, uLit, smoothstep(0.5, 0.95, wrap) * (0.6 + 0.4 * ao));
      c *= 0.96 + 0.08 * det;
      float f = 1.0 - exp(-pow(d / uFogD, 1.25));
      c = mix(c, uHor, clamp(f, 0.0, 1.0));
      gl_FragColor = vec4(c, 1.0);
    }`,
}));

// ---------------------------------------------------------------- soft puffs: round the hill foot + a few towers
const HILL_PUFFS: CloudSpec[] = (() => {
  const R = rng(3), L: CloudSpec[] = [];
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2 + R() * 0.3, r = 52 + R() * 26; L.push({ at: [Math.cos(a) * r, 2 + R() * 6, Math.sin(a) * r], size: 38 + R() * 30, puffs: 14, flat: 0.28 }); }
  return L;
})();
const TOWERS: CloudSpec[] = [
  { at: [-620, 40, -1400], size: 360, flat: 0.45 }, { at: [1500, 30, -2600], size: 520, flat: 0.4 }, { at: [-1800, 30, -3800], size: 700, flat: 0.35 },
  { at: [760, 20, -700], size: 220, flat: 0.4 }, { at: [2600, 40, -6200], size: 1100, flat: 0.3 }, { at: [-3200, 30, -7400], size: 1200, flat: 0.3 },
  { at: [-260, 25, 380], size: 200, flat: 0.4 }, { at: [700, 20, 900], size: 320, flat: 0.4 },
];

export type AboveCloudsProps = {
  f: number;
  tL?: number; tR?: number;     // growth of the left / right far cloud (0 = none)
  mushTime?: number;            // boiling time of the far clouds (s, default f / 30)
  wind?: number;                // 0..1 grass sway (default 0.55)
  mood?: MoodState;
  near?: number;                // camera near plane (default from the camera's distance to the hilltop)
  shadowSize?: number;          // default 22
};
/** wind blows toward +x / -z a little (across the hilltop, from his right) */
export const ABOVE_WIND_YAW = 110;

export const AboveClouds: React.FC<AboveCloudsProps> = ({ f, tL = 0, tR = 0, mushTime, wind = 0.55, mood = DAWN_ABOVE, near, shadowSize = 22 }) => {
  const st = useStage();
  const m = mood;
  const cp = st.cam.pos;
  const dTop = Math.hypot(cp[0] - HILL_TOP[0], cp[1] - HILL_TOP[1] - 1.2, cp[2] - HILL_TOP[2]);
  useCamRange(near ?? clamp(dTop * 0.03, 0.12, 4), 90000);
  const sea = seaMat();
  const u = sea.uniforms, hc = untone(horizonCol(m));
  const v3 = (hex: string, k = 1) => { const c = untone(hex); return new THREE.Vector3(c.r * k, c.g * k, c.b * k); };
  u.uTime.value = f / 30;
  (u.uSun.value as THREE.Vector3).set(...m.sunDir);
  (u.uLit.value as THREE.Vector3).copy(v3(mixHex(m.sunCol, "#ffffff", 0.62)));
  (u.uMid.value as THREE.Vector3).copy(v3(mixHex("#f2dcd6", m.horizon, 0.3)));
  (u.uShade.value as THREE.Vector3).copy(v3("#a9a6c6"));
  (u.uHor.value as THREE.Vector3).set(hc.r, hc.g, hc.b);
  (u.uCam.value as THREE.Vector3).set(...cp);
  const yaw = (ABOVE_WIND_YAW * Math.PI) / 180;
  const mt = mushTime ?? f / 30;
  const haze = horizonCol(m);
  return (
    <>
      <WorldLights mood={m} target={[HILL_TOP[0], HILL_TOP[1] + 0.8, HILL_TOP[2]]} shadowSize={shadowSize} fog={false} />
      <Sky mood={m} />
      <mesh geometry={seaGeo()} material={sea} frustumCulled={false} />
      <mesh geometry={hillGeo()} material={hillMat()} receiveShadow castShadow />
      {ROCKS.map(([x, z, s, r], i) => <mesh key={i} geometry={rockGeo()} material={rockMat()} position={[x, hillHeight(x, z) + s * 0.15, z]} rotation={[0, r, 0]} scale={s} castShadow receiveShadow />)}
      <Grass t={f / 30} wind={wind} windDir={[Math.sin(yaw), Math.cos(yaw)]} />
      {tL > 0 && <Mushroom t={tL} scale={ABOVE_MUSH.scale} pos={ABOVE_MUSH.left} time={mt} sunDir={m.sunDir} haze={haze} hazeAmt={0.32} seed={11} lean={0.04} />}
      {tR > 0 && <Mushroom t={tR} scale={ABOVE_MUSH.scale * 0.94} pos={ABOVE_MUSH.right} time={mt + 3} sunDir={m.sunDir} haze={haze} hazeAmt={0.34} seed={12} lean={0.05} rotY={70} />}
      <Clouds mood={m} clouds={TOWERS} seed={5} />
      <Clouds mood={m} clouds={HILL_PUFFS} seed={9} />
    </>
  );
};
