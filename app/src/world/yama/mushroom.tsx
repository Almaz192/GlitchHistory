// READY
// <Mushroom>: a stylised atomic cloud seen from far away (video 03 "Yamaguchi"). Family-safe by design: no fireball
// close-up, no destruction, just a soft rising "cauliflower" cloud: camera-facing puffs (instanced, depth-sorted every
// frame) shaded as little spheres (wrap lighting from `sunDir`), warm peach-orange low down and early on, pale cream at
// the top. It grows with `t`: a small warm ball rises (t 0..0.15), pulls up a stem, opens into a rolling cap with a dust
// skirt at the ground (t 0.15..0.7), keeps widening and cooling to t = 1. A slow toroidal roll keeps it alive.
//
// API (stable; add, don't break):
//   <Mushroom t={0..1} scale={30} pos={[x, y, z]} />            scale = metres per unit; at scale 1 the full cloud is
//                                                               MUSH_H = 100 m tall (cap top), ~70 m wide
//   optional: time (s, boiling; default from t), sunDir (toward the light, world), haze + hazeAmt (far haze colour /
//   0..1, match the sky), opacity, seed, lean (cap drift along +x, in cloud heights), warm (0..1 base glow, default 1),
//   renderOrder (default -6: before world <Clouds> puffs, so nearer weather clouds draw over it), rotY (deg)
//   mushroomTop(t, scale) / mushroomSize(t, scale): world height of the cap top / { height, width } (for cameras)
// Render-safe: the mesh and material are made in useMemo, every matrix / attribute / uniform is written during render.
import React, { useEffect, useMemo } from "react";
import * as THREE from "three";
import { useStage } from "../../engine/context";
import { untone } from "../../engine/tone";
import { fbm, memo, rng } from "../util";

export type V3 = [number, number, number];
export const MUSH_H = 100;

export type MushroomProps = {
  t: number;
  scale?: number;
  pos?: V3;
  time?: number;
  sunDir?: V3;
  haze?: string;
  hazeAmt?: number;
  opacity?: number;
  seed?: number;
  lean?: number;
  warm?: number;
  renderOrder?: number;
  rotY?: number;
};

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const sm = (a: number, b: number, x: number) => { const k = clamp01((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const easeOut = (x: number) => 1 - Math.pow(1 - clamp01(x), 2.2);

// ---------------------------------------------------------------- growth curves (units of MUSH_H)
function shape(t: number) {
  const e = easeOut(t);
  const capY = 0.1 + 0.68 * e;                  // cap (ring) centre
  const capR = 0.035 + 0.15 * e;                // ring major radius
  const tubeR = 0.05 + 0.105 * e;               // ring tube radius
  const stemTop = capY - tubeR * 0.55;
  const stemR = 0.026 + 0.022 * sm(0.05, 0.6, t);
  const skirtR = 0.03 + 0.2 * easeOut((t - 0.08) / 0.92);
  const collar = sm(0.42, 0.85, t);
  return { e, capY, capR, tubeR, stemTop, stemR, skirtR, collar };
}
/** world height of the cap top (metres above pos) */
export const mushroomTop = (t: number, scale = 1) => { const s = shape(t); return (s.capY + s.tubeR * 1.15) * MUSH_H * scale; };
/** overall size in metres */
export const mushroomSize = (t: number, scale = 1) => { const s = shape(t); return { height: mushroomTop(t, scale), width: 2 * (s.capR + s.tubeR) * MUSH_H * scale }; };

// ---------------------------------------------------------------- puffs (built once per seed)
type Puff = { part: 0 | 1 | 2 | 3; a: number; b: number; r: number; h: number; s: number; rot: number; al: number; sp: number };
const puffList = (seed: number) => memo(`yamaMush:${seed}`, () => {
  const R = rng(seed * 31 + 7), L: Puff[] = [];
  // 0 stem: h along the stem 0..1
  for (let i = 0; i < 46; i++) L.push({ part: 0, a: R() * Math.PI * 2, b: 0, r: Math.sqrt(R()), h: (i + R()) / 46, s: 0.8 + R() * 0.5, rot: R() * 6.28, al: 0.7 + R() * 0.3, sp: 0.5 + R() });
  // 1 cap: a around the axis, b around the tube (0 = outer equator, +pi/2 = top), plus a filled dome over the centre
  for (let i = 0; i < 96; i++) {
    const b = -0.9 * Math.PI + R() * 1.8 * Math.PI;
    L.push({ part: 1, a: R() * Math.PI * 2, b, r: 0.55 + R() * 0.45, h: 0, s: 0.85 + R() * 0.45, rot: R() * 6.28, al: 0.75 + R() * 0.25, sp: 0.6 + R() * 0.8 });
  }
  for (let i = 0; i < 26; i++) L.push({ part: 1, a: R() * Math.PI * 2, b: Math.PI / 2 + (R() - 0.5) * 0.5, r: R() * 0.6, h: 1, s: 0.9 + R() * 0.4, rot: R() * 6.28, al: 0.8 + R() * 0.2, sp: 0.4 + R() * 0.6 });
  // 2 base skirt (dust ring)
  for (let i = 0; i < 40; i++) L.push({ part: 2, a: R() * Math.PI * 2, b: 0, r: 0.35 + R() * 0.65, h: R(), s: 0.8 + R() * 0.6, rot: R() * 6.28, al: 0.55 + R() * 0.3, sp: 0.3 + R() * 0.5 });
  // 3 collar ring part way up the stem
  for (let i = 0; i < 22; i++) L.push({ part: 3, a: (i / 22) * Math.PI * 2 + R() * 0.2, b: R() * 6.28, r: 0.6 + R() * 0.4, h: 0, s: 0.8 + R() * 0.4, rot: R() * 6.28, al: 0.6 + R() * 0.3, sp: 0.5 + R() * 0.5 });
  return L;
});

/** soft lumpy puff: R = density (alpha), G = small-scale bumps (shading detail) */
const puffTex = () => memo("yamaMushPuff", () => {
  const S = 160, data = new Uint8Array(S * S * 4), r = rng(11);
  const blobs: [number, number, number][] = [[0, 0, 0.62]];
  for (let i = 0; i < 9; i++) { const a = r() * Math.PI * 2, d = 0.3 + r() * 0.22; blobs.push([Math.cos(a) * d, Math.sin(a) * d, 0.22 + r() * 0.14]); }
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const u = (i / (S - 1)) * 2 - 1, v = 1 - (j / (S - 1)) * 2;
    let d = 0;
    for (const [x, y, rr] of blobs) d = Math.max(d, 1 - Math.hypot(u - x, v - y) / rr);
    const n = fbm(u * 4 + 3, v * 4 - 2, 4, 5);
    const a = sm(0.0, 0.35, d + n * 0.18) * (1 - sm(0.9, 1.0, Math.hypot(u, v)));
    const bump = clamp01(0.5 + n * 0.9 + d * 0.3);
    data.set([Math.round(a * 255), Math.round(bump * 255), 0, 255], (j * S + i) * 4);
  }
  const tx = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  tx.flipY = false; tx.magFilter = THREE.LinearFilter; tx.minFilter = THREE.LinearMipmapLinearFilter; tx.generateMipmaps = true;
  tx.colorSpace = THREE.NoColorSpace; tx.needsUpdate = true;
  return tx;
});

const mushMat = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, fog: false,
  uniforms: {
    map: { value: puffTex() }, uSun: { value: new THREE.Vector3(0, 1, 0) },
    uPale: { value: new THREE.Vector3() }, uMid: { value: new THREE.Vector3() }, uWarm: { value: new THREE.Vector3() }, uGlow: { value: new THREE.Vector3() },
    uShadow: { value: new THREE.Vector3() }, uShadowW: { value: new THREE.Vector3() }, uHaze: { value: new THREE.Vector3() }, uHazeAmt: { value: 0 }, uOpacity: { value: 1 },
  },
  vertexShader: /* glsl */ `
    attribute vec4 aPuff;   // warmth, rotation, alpha, height fraction
    uniform vec3 uSun;
    varying vec2 vUv; varying vec2 vP; varying vec4 vPuff; varying vec3 vSunV;
    void main(){
      vec3 c = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
      float s = length(instanceMatrix[0].xyz);
      vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
      vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
      float a = aPuff.y; vec2 p = mat2(cos(a), -sin(a), sin(a), cos(a)) * position.xy;
      gl_Position = projectionMatrix * viewMatrix * vec4(c + (right * p.x + up * p.y) * s, 1.0);
      vUv = uv; vP = p * 2.0; vPuff = aPuff;
      vSunV = normalize((viewMatrix * vec4(uSun, 0.0)).xyz);
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D map; uniform vec3 uPale, uMid, uWarm, uGlow, uShadow, uShadowW, uHaze; uniform float uHazeAmt, uOpacity;
    varying vec2 vUv; varying vec2 vP; varying vec4 vPuff; varying vec3 vSunV;
    void main(){
      vec4 tx = texture2D(map, vUv);
      float a = tx.r * vPuff.z * uOpacity;
      if (a < 0.004) discard;
      float r2 = dot(vP, vP);
      vec3 n = normalize(vec3(vP * 0.95 + (tx.g - 0.5) * 0.55, sqrt(max(0.05, 1.0 - min(r2, 1.0)))));
      float lit = clamp(dot(n, vSunV) * 0.62 + 0.45, 0.0, 1.0);
      lit = lit * lit * (3.0 - 2.0 * lit);
      float w = vPuff.x, h = vPuff.w;
      vec3 litCol = mix(mix(uMid, uPale, smoothstep(0.25, 0.9, h)), uWarm, clamp(w, 0.0, 1.0));
      litCol += uGlow * max(w - 1.0, 0.0);
      vec3 shCol = mix(uShadow, uShadowW, clamp(w * 0.8, 0.0, 1.0));
      vec3 c = mix(shCol, litCol, lit);
      c *= 0.9 + 0.2 * tx.g;
      c = mix(c, uHaze, uHazeAmt * (0.55 + 0.45 * (1.0 - h)));
      gl_FragColor = vec4(c, a);
    }`,
});

const vecOf = (hex: string) => { const c = untone(hex); return new THREE.Vector3(c.r, c.g, c.b); };
const COL = { pale: "#f6f0e7", mid: "#dcc4b0", warm: "#ec9658", glow: "#ffb36a", shadow: "#7b7183", shadowW: "#9c6650" };

export const Mushroom: React.FC<MushroomProps> = ({ t, scale = 1, pos = [0, 0, 0], time, sunDir = [-0.45, 0.6, 0.66], haze = "#d9c6c0", hazeAmt = 0, opacity = 1, seed = 1, lean = 0, warm = 1, renderOrder = -6, rotY = 0 }) => {
  const st = useStage();
  const mat = useMemo(mushMat, []);
  const list = puffList(seed);
  const data = useMemo(() => {
    const geo = new THREE.PlaneGeometry(1, 1);
    const att = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 4), 4);
    geo.setAttribute("aPuff", att);
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    mesh.frustumCulled = false;
    return { geo, mesh, att, local: new Float32Array(list.length * 3), size: new Float32Array(list.length), puff: new Float32Array(list.length * 4) };
  }, [list, mat]);
  useEffect(() => () => { data.geo.dispose(); mat.dispose(); }, [data, mat]);

  const T = clamp01(t);
  const H = MUSH_H * scale, s = shape(T), tm = time ?? T * 9;
  const fade = sm(0.0, 0.045, T) * opacity;
  const cool = sm(0.04, 0.55, T);                       // early warm glow cools off
  const ry = (rotY * Math.PI) / 180, cr = Math.cos(ry), sr = Math.sin(ry);
  // ---- place every puff (cloud space, metres)
  list.forEach((p, i) => {
    let x = 0, y = 0, z = 0, size = 0, warmth = 0, hf = 0, al = p.al;
    if (p.part === 0) {          // stem: a column, flared at the base, widening into the cap
      const yy = p.h * s.stemTop, top = sm(0.75, 1.0, p.h), base = Math.pow(1 - p.h, 4);
      const rad = s.stemR * (1 + 0.7 * base + 1.5 * top * top) * (0.25 + 0.75 * p.r);
      const a = p.a + tm * 0.05 * p.sp;
      x = Math.cos(a) * rad; z = Math.sin(a) * rad; y = yy + Math.sin(tm * 0.7 * p.sp + p.a) * 0.006;
      size = s.stemR * (1.8 + 1.5 * top + 0.8 * base) * p.s;
      warmth = 0.15 + 0.7 * (1 - p.h) * (1 - p.h); hf = (yy / (s.capY + s.tubeR));
      al *= sm(0.02, 0.12, T) * (p.h < 0.98 ? 1 : 0.8);
    } else if (p.part === 1) {   // cap: rolling ring + dome
      const a = p.a + tm * 0.03 * p.sp;
      if (p.h > 0.5) {           // dome over the centre
        const rr = p.r * (s.capR + s.tubeR * 0.3);
        x = Math.cos(a) * rr; z = Math.sin(a) * rr; y = s.capY + s.tubeR * (0.75 + 0.15 * (1 - p.r));
        size = s.tubeR * 1.35 * p.s;
      } else {
        const b = p.b - tm * 0.16 * p.sp;     // toroidal circulation: up the middle, out and down the rim
        const rt = s.tubeR * p.r;
        const R0 = s.capR + Math.cos(b) * rt;
        x = Math.cos(a) * R0; z = Math.sin(a) * R0; y = s.capY + Math.sin(b) * rt * 0.85;
        size = s.tubeR * (0.9 + 0.35 * (1 - p.r)) * p.s;
      }
      warmth = 0.12 * (1 - sm(s.capY - s.tubeR, s.capY + s.tubeR, y)); hf = 0.75 + 0.25 * sm(s.capY - s.tubeR, s.capY + s.tubeR, y);
      x += lean * (y / Math.max(0.2, s.capY)) * 1.0;
    } else if (p.part === 2) {   // dust skirt at the ground
      const a = p.a + tm * 0.02 * p.sp, rr = s.skirtR * p.r;
      x = Math.cos(a) * rr; z = Math.sin(a) * rr; y = 0.012 + p.h * 0.035 * (0.5 + s.e);
      size = (0.035 + 0.07 * s.e) * p.s * (0.7 + 0.5 * p.r);
      warmth = 0.75; hf = 0.0; al *= sm(0.06, 0.25, T) * 0.85;
    } else {                     // collar
      const yc = s.capY * 0.5, a = p.a + tm * 0.04;
      const rr = (s.stemR * 1.3 + 0.05 * s.collar) * p.r, b = p.b - tm * 0.2;
      x = Math.cos(a) * (rr + Math.cos(b) * 0.012); z = Math.sin(a) * (rr + Math.cos(b) * 0.012); y = yc + Math.sin(b) * 0.012;
      size = (0.025 + 0.045 * s.collar) * p.s;
      warmth = 0.3; hf = 0.45; al *= s.collar;
      x += lean * (y / Math.max(0.2, s.capY));
    }
    // early fireball: everything starts warm and glowing, then cools
    warmth = warmth * warm * (0.55 + 0.45 * (1 - cool)) + (1 - cool) * 0.9 * warm;
    const lx = (x * cr - z * sr) * H, lz = (x * sr + z * cr) * H;
    data.local[i * 3] = lx; data.local[i * 3 + 1] = y * H; data.local[i * 3 + 2] = lz;
    data.size[i] = size * H;
    data.puff.set([warmth, p.rot + tm * 0.05 * (p.sp - 0.9), al * fade, hf], i * 4);
  });
  // ---- back to front from this frame's camera
  const cp = st.cam.pos;
  const order = list.map((_, i) => [i, (data.local[i * 3] + pos[0] - cp[0]) ** 2 + (data.local[i * 3 + 1] + pos[1] - cp[1]) ** 2 + (data.local[i * 3 + 2] + pos[2] - cp[2]) ** 2] as [number, number]).sort((a, b) => b[1] - a[1]);
  const M = new THREE.Matrix4();
  order.forEach(([i], k) => {
    const sz = data.size[i];
    M.makeScale(sz, sz, sz).setPosition(data.local[i * 3], data.local[i * 3 + 1], data.local[i * 3 + 2]);
    data.mesh.setMatrixAt(k, M);
    data.att.setXYZW(k, data.puff[i * 4], data.puff[i * 4 + 1], data.puff[i * 4 + 2], data.puff[i * 4 + 3]);
  });
  data.mesh.instanceMatrix.needsUpdate = true; data.att.needsUpdate = true;
  data.mesh.count = T > 0.0005 ? list.length : 0;
  data.mesh.renderOrder = renderOrder;
  data.mesh.position.set(pos[0], pos[1], pos[2]);
  const u = mat.uniforms;
  (u.uSun.value as THREE.Vector3).set(...sunDir).normalize();
  (u.uPale.value as THREE.Vector3).copy(vecOf(COL.pale)); (u.uMid.value as THREE.Vector3).copy(vecOf(COL.mid));
  (u.uWarm.value as THREE.Vector3).copy(vecOf(COL.warm)); (u.uGlow.value as THREE.Vector3).copy(vecOf(COL.glow));
  (u.uShadow.value as THREE.Vector3).copy(vecOf(COL.shadow)); (u.uShadowW.value as THREE.Vector3).copy(vecOf(COL.shadowW));
  (u.uHaze.value as THREE.Vector3).copy(vecOf(haze)); u.uHazeAmt.value = clamp01(hazeAmt); u.uOpacity.value = 1;
  return <primitive object={data.mesh} dispose={null} />;
};
