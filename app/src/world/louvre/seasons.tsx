// Seasons for the Paris street (season 0 summer -> 1 autumn -> 2 winter -> 3 spring -> 4 summer, continuous):
// sky / sun / fog moods (MoodState, so the island-world <Sky> and <WorldLights> are reused), plane trees (mottled
// bark, branches that read bare in winter, lumpy crowns that change colour and shrink away), fallen leaves on the
// pavement, falling snow and snow cover (kit SNOW uniform). All animated from the frame and the season value only.
import React, { useMemo } from "react";
import * as THREE from "three";
import { useStage } from "../../engine/context";
import { tube, lumpGeo, litterLeaf } from "../foliage";
import { blendMood, MoodState, sunAt } from "../moods";
import { clamp, GLSL_NOISE, lerp, MATS, memo, rng, SNOW, sstep, V3 } from "./kit";
import { mixHex } from "../util";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// ---------------------------------------------------------------- moods
const WATER = { deep: "#1c5f86", mid: "#2b86a8", lagoon: "#3fc2c4", shallow: "#8fe3d2", foam: "#fff6e6", glint: 1 };
/** warm 1911 morning: sun along the street from the east, a little behind the Louvre (its shadow covers the near half) */
export const PARIS_MORNING: MoodState = {
  sunDir: [0.62, 0.6, -0.5], sunCol: "#ffd9a8", sunI: 3.3, hemiSky: "#b4cce6", hemiGround: "#8a7a62", hemiI: 1.15,
  fog: "#dcdcd4", fogNear: 50, fogFar: 520, zenith: "#78aee2", horizon: "#f6e6c8", haze: "#e2ded2", glow: "#ffc890", glowI: 0.7,
  disc: "sun", discI: 8, stars: 0, water: WATER, leafLift: 0.45,
};
const SUMMER = PARIS_MORNING;
const AUTUMN: MoodState = { ...PARIS_MORNING, sunDir: [0.72, 0.4, -0.56], sunCol: "#ffbe80", sunI: 3.0, hemiSky: "#c4c0c4", hemiGround: "#7a5a3e", hemiI: 1.05, fog: "#e0cfb4", fogNear: 35, fogFar: 380, zenith: "#8aa6c4", horizon: "#f2d4a8", haze: "#e4d2b6", glow: "#ffb070", glowI: 0.9 };
const WINTER: MoodState = { ...PARIS_MORNING, sunDir: [0.5, 0.5, -0.7], sunCol: "#e4eaf0", sunI: 0.7, hemiSky: "#d4dbe4", hemiGround: "#9aa0a8", hemiI: 1.55, fog: "#cdd2d8", fogNear: 20, fogFar: 240, zenith: "#a8b2bc", horizon: "#d6dade", haze: "#ccd1d6", glow: "#e8eef4", glowI: 0.2, disc: "none", discI: 0 };
const SPRING: MoodState = { ...PARIS_MORNING, sunDir: [0.55, 0.66, -0.5], sunCol: "#fff0d8", sunI: 3.1, hemiSky: "#bcd8ee", hemiGround: "#8a8a6a", hemiI: 1.2, fog: "#dfe6e4", fogNear: 50, fogFar: 520, zenith: "#82bcec", horizon: "#f0eedc", haze: "#e0e6e2", glow: "#fff0c8", glowI: 0.5 };
/** dusk over the roofs (warm low sun, violet sky) */
export const PARIS_DUSK: MoodState = { ...PARIS_MORNING, sunDir: sunAt(-70, 7), sunCol: "#ff9a5a", sunI: 2.2, hemiSky: "#8c84b0", hemiGround: "#4a3a3a", hemiI: 0.8, fog: "#d4a48c", fogNear: 60, fogFar: 700, zenith: "#4c4a8a", horizon: "#ffb07a", haze: "#e2a890", glow: "#ff8c58", glowI: 1.3, discI: 6 };
const SEASONS = [SUMMER, AUTUMN, WINTER, SPRING, SUMMER];
/** mood for a season value (0..4, wraps) */
export const seasonMood = (s: number): MoodState => {
  const x = ((s % 4) + 4) % 4, i = Math.floor(x), t = sstep(0.25, 0.75, x - i);
  return blendMood(SEASONS[i], SEASONS[i + 1], t);
};
/** per-season amounts: leaf (crown) size, crown colour, fallen leaves, snow */
export function seasonAmounts(s: number) {
  const x = ((s % 4) + 4) % 4;
  // bump helpers around each season centre
  const near = (c: number, w = 0.75) => { let d = Math.abs(x - c); d = Math.min(d, 4 - d); return clamp(1 - d / w); };
  const autumn = near(1), winter = near(2, 0.7), spring = near(3, 0.8), summer = Math.max(near(0), near(4));
  const crown = clamp(1 - winter * 1.2 - autumn * 0.15 - spring * 0.45 + 0.0);
  const colour = autumn > 0.01 ? mixHex("#4e7a34", "#d8862e", autumn) : spring > 0.01 ? mixHex("#4e7a34", "#8cc04a", spring) : "#4e7a34";
  return { autumn, winter, spring, summer, crown, colour, leaves: clamp(autumn * 1.3 + winter * 0.2), snow: sstep(0.15, 0.8, winter) };
}

// ---------------------------------------------------------------- plane trees
const barkColour = (p: THREE.Vector3) => {
  // plane-tree camouflage bark: cream / olive / grey patches
  const n = Math.sin(p.x * 7.1 + p.y * 3.3) * Math.sin(p.z * 6.7 - p.y * 2.9) + Math.sin(p.y * 5.3 + p.x * 2.1) * 0.5;
  return new THREE.Color(n > 0.35 ? "#d8d0b0" : n > -0.2 ? "#9a9a78" : "#6e6a58");
};
const treeGeos = () => memo("lv-planetree", () => {
  const r = rng(21), wood: THREE.BufferGeometry[] = [], crowns: THREE.BufferGeometry[] = [], cen: number[] = [];
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  wood.push(tube([v(0, 0, 0), v(0.05, 2, 0), v(-0.05, 4.2, 0.05), v(0, 5.2, 0)], (t) => 0.24 - t * 0.08 + (t < 0.05 ? 0.06 : 0), 10, (_t, _a, p) => barkColour(p)));
  const tips: THREE.Vector3[] = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + r() * 0.5, out = 1.8 + r() * 1.2, up = 3.2 + r() * 1.6;
    const p0 = v(0, 4.6 + r() * 0.5, 0), p1 = v(Math.cos(a) * out * 0.45, p0.y + up * 0.45, Math.sin(a) * out * 0.45), p2 = v(Math.cos(a) * out, p0.y + up, Math.sin(a) * out);
    wood.push(tube([p0, p1, p2], (t) => 0.13 * (1 - t * 0.7), 7, (_t, _a, p) => barkColour(p)));
    for (let j = 0; j < 3; j++) {
      const b = a + (r() - 0.5) * 1.6, q0 = p1.clone().lerp(p2, 0.3 + j * 0.25), q1 = q0.clone().add(v(Math.cos(b) * (0.9 + r() * 0.7), 0.5 + r() * 0.9, Math.sin(b) * (0.9 + r() * 0.7)));
      wood.push(tube([q0, q0.clone().lerp(q1, 0.5).add(v(0, 0.15, 0)), q1], (t) => 0.05 * (1 - t * 0.7), 5, (_t, _a, p) => barkColour(p)));
      tips.push(q1);
    }
    tips.push(p2);
  }
  tips.forEach((t, i) => {
    const s = 1.1 + r() * 0.7;
    const g = lumpGeo(300 + i, { lump: 0.2, seg: [16, 11], colour: new THREE.Color("#ffffff"), under: 0.5, top: new THREE.Color("#ffffff") });
    g.scale(s, s * 0.8, s).translate(t.x, t.y + 0.2, t.z);
    const n = g.attributes.position.count;
    for (let k = 0; k < n; k++) cen.push(t.x, t.y + 0.2, t.z);
    crowns.push(g.index ? g.toNonIndexed() : g);
  });
  const cg = mergeGeometries(crowns.map((g) => { const o = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(o.attributes)) if (!["position", "normal", "color"].includes(k)) o.deleteAttribute(k); return o; }), false)!;
  // centres (aC) must follow the same (non-indexed) vertex order
  const cenArr = new Float32Array(cg.attributes.position.count * 3);
  let o = 0;
  for (let i = 0; i < crowns.length; i++) { const n = crowns[i].index ? crowns[i].index!.count : crowns[i].attributes.position.count; const t = tips[i]; for (let k = 0; k < n; k++) cenArr.set([t.x, t.y + 0.2, t.z], (o + k) * 3); o += n; }
  cg.setAttribute("aC", new THREE.BufferAttribute(cenArr, 3));
  const wg = mergeGeometries(wood.map((g) => (g.index ? g.toNonIndexed() : g)), false)!;
  return { wood: wg, crown: cg };
});
const crownMat = () => {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, color: "#4e7a34" });
  const u = { uCrown: { value: 1 }, uTime: { value: 0 } };
  m.userData.u = u;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", `#include <common>
      attribute vec3 aC; uniform float uCrown, uTime; varying vec3 vLP;`).replace("#include <begin_vertex>", `#include <begin_vertex>
      vLP = position;
      transformed = aC + (transformed - aC) * uCrown;
      transformed.x += sin(uTime * 1.3 + aC.y + aC.x) * 0.03 * position.y * 0.1;`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vLP;
      ${GLSL_NOISE}`).replace("#include <color_fragment>", `#include <color_fragment>
      {
        vec3 q = vLP * 2.2;
        float lc = (ghNoise(q.xz + q.y) + ghNoise(q.zy * 1.3 + 4.0)) * 0.5;
        diffuseColor.rgb *= 0.8 + 0.45 * lc;
      }`);
  };
  m.customProgramCacheKey = () => "lv-crown";
  return m;
};
export const PlaneTrees: React.FC<{ spots: { at: V3; yaw: number; s: number }[]; season: number }> = ({ spots, season }) => {
  const st = useStage();
  const g = treeGeos();
  const a = seasonAmounts(season);
  const wood = useMemo(() => {
    const m = new THREE.InstancedMesh(g.wood, MATS("street").matte, spots.length);
    m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
    return m;
  }, [g, spots.length]);
  const crown = useMemo(() => {
    const m = new THREE.InstancedMesh(g.crown, crownMat(), spots.length);
    m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
    return m;
  }, [g, spots.length]);
  const mm = useMemo(() => new THREE.Matrix4(), []);
  spots.forEach((p, i) => {
    mm.compose(new THREE.Vector3(...p.at), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.yaw), new THREE.Vector3(p.s, p.s, p.s));
    wood.setMatrixAt(i, mm); crown.setMatrixAt(i, mm);
  });
  wood.instanceMatrix.needsUpdate = true; crown.instanceMatrix.needsUpdate = true;
  const cm = crown.material as THREE.MeshStandardMaterial;
  cm.color.set(a.colour);
  cm.userData.u.uCrown.value = Math.max(0.001, a.crown);
  cm.userData.u.uTime.value = st.f / 30;
  crown.visible = a.crown > 0.01;
  return <><primitive object={wood} /><primitive object={crown} /></>;
};

// ---------------------------------------------------------------- fallen leaves
const leafMat = () => {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
  const u = { uAmt: { value: 1 } };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uAmt = u.uAmt;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", `#include <common>
      uniform float uAmt;`).replace("#include <begin_vertex>", `#include <begin_vertex>
      transformed *= uAmt;`);
  };
  m.userData.u = u;
  m.customProgramCacheKey = () => "lv-leaf";
  return m;
};
/** leaves scattered in a box area on the ground [x0, x1, z0, z1] at height y (ground can be 2 heights: kerb) */
export const FallenLeaves: React.FC<{ areas: { x: [number, number]; z: [number, number]; y: number; n: number }[]; amount: number }> = ({ areas, amount }) => {
  const mesh = useMemo(() => {
    const geo = litterLeaf().clone();
    geo.scale(0.9, 0.9, 0.9);
    const total = areas.reduce((a, b) => a + b.n, 0), r = rng(5);
    const m = new THREE.InstancedMesh(geo, leafMat(), total);
    const mm = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color();
    const pal = ["#d8862e", "#c0602a", "#e0aa40", "#9a5a2a", "#b8742e"];
    let i = 0;
    for (const a of areas) for (let k = 0; k < a.n; k++) {
      e.set(-Math.PI / 2 + (r() - 0.5) * 0.4, r() * Math.PI * 2, (r() - 0.5) * 0.4, "YXZ");
      mm.compose(new THREE.Vector3(lerp(a.x[0], a.x[1], r()), a.y + 0.012 + r() * 0.01, lerp(a.z[0], a.z[1], Math.pow(r(), 1.6))), q.setFromEuler(e), new THREE.Vector3(1, 1, 1));
      m.setMatrixAt(i, mm); m.setColorAt(i, c.set(pal[Math.floor(r() * pal.length)])); i++;
    }
    m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.receiveShadow = true; m.frustumCulled = false;
    return m;
  }, [areas]);
  (mesh.material as THREE.Material).userData.u.uAmt.value = Math.max(0.001, amount);
  mesh.visible = amount > 0.01;
  return <primitive object={mesh} />;
};

// ---------------------------------------------------------------- falling snow
const snowMat = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, fog: false,
  uniforms: { uTime: { value: 0 }, uPx: { value: 1 }, uAmt: { value: 0 }, uBox: { value: new THREE.Vector3(30, 18, 30) }, uCam: { value: new THREE.Vector3() } },
  vertexShader: `attribute vec3 aR; uniform float uTime, uPx, uAmt; uniform vec3 uBox, uCam; varying float vA;
    void main(){
      vec3 p = aR * uBox;
      p.y -= uTime * (0.7 + aR.x * 0.5);
      p.x += sin(uTime * 0.7 + aR.z * 30.0) * 0.6 + uTime * 0.25;
      p.z += cos(uTime * 0.5 + aR.x * 20.0) * 0.5;
      p = mod(p - uCam + uBox * 0.5, uBox) - uBox * 0.5 + uCam;
      vec4 mv = viewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * mv;
      vA = step(aR.y, uAmt);
      gl_PointSize = clamp(14.0 / -mv.z, 1.0, 12.0) * uPx;
    }`,
  fragmentShader: `varying float vA; void main(){ vec2 p = gl_PointCoord * 2.0 - 1.0; float a = (1.0 - smoothstep(0.4, 1.0, length(p))) * vA; if (a < 0.02) discard; gl_FragColor = vec4(vec3(0.97), a * 0.9); }`,
});
export const Snowfall: React.FC<{ amount: number; n?: number; box?: V3 }> = ({ amount, n = 5000, box = [30, 18, 30] }) => {
  const st = useStage();
  const geo = useMemo(() => {
    const r = rng(77), a = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) a[i] = r();
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute("aR", new THREE.BufferAttribute(a, 3));
    return g;
  }, [n]);
  const mat = useMemo(snowMat, []);
  const u = mat.uniforms;
  u.uTime.value = st.f / 30; u.uPx.value = st.pxH / 1920; u.uAmt.value = amount; (u.uBox.value as THREE.Vector3).set(...box); (u.uCam.value as THREE.Vector3).set(...st.cam.pos);
  if (amount < 0.01) return null;
  return <points geometry={geo} material={mat} frustumCulled={false} renderOrder={11} />;
};
/** write the shared snow-cover amount (call once per render from the location root) */
export const setSnow = (v: number) => { SNOW.uSnow.value = v; };
