// <Rain>: falling streaks that do not strobe. Each streak is exactly as long as the distance a drop falls in one frame
// (a 360-degree shutter), so consecutive frames join into continuous motion instead of jumping specks; streak width
// is clamped to >= ~1.2 px with the opacity scaled by the real coverage (thin far drops fade instead of aliasing).
// `area`: a half-size box riding with the camera (default) or a fixed world box { center, size }.
// <RainCurtain>: a far wall of rain hanging under the storm (a soft streaky sheet that turns to face the camera
// around the vertical axis): "rain walking across the valley". Both are pure functions of the frame.
import React, { useMemo } from "react";
import * as THREE from "three";
import { useStage } from "../../engine/context";
import { NOISE_GLSL } from "../util";
import { UNTONE_GLSL } from "../../engine/tone";
import { lin3, paletteOf, srng, StormPalette, Tint, V3 } from "./env";

const rainMat = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide,
  uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
    uT: { value: 0 }, uAmt: { value: 1 }, uBox: { value: new THREE.Vector3(8, 6, 8) }, uC: { value: new THREE.Vector3() },
    uWind: { value: new THREE.Vector2(0.12, 0.04) }, uSpeed: { value: 9 }, uCol: { value: new THREE.Vector3(0.7, 0.75, 0.8) },
    uFlash: { value: 0 }, uFlashCol: { value: new THREE.Vector3(1, 1, 1) }, uFollow: { value: 1 },
  }]),
  vertexShader: /* glsl */ `
    #include <fog_pars_vertex>
    attribute vec4 aR; uniform float uT, uSpeed, uFollow; uniform vec3 uBox, uC; uniform vec2 uWind;
    varying float vA; varying float vU; varying float vX;
    const vec2 RES = vec2(1080.0, 1920.0);
    void main() {
      float sp = uSpeed * (0.85 + 0.3 * aR.w);
      vec3 dir = normalize(vec3(uWind.x, -1.0, uWind.y));
      vec3 vel = dir * sp;
      // wrapped position in the box (riding with the camera when uFollow = 1)
      vec3 B = uBox * 2.0;
      vec3 base = vec3(aR.x, aR.y, aR.z) * B + vel * uT;
      vec3 c = uC + (fract((base - uC * uFollow) / B) - 0.5) * B;
      // streak: from where the drop was one frame ago to where it is now
      vec3 p0 = c - vel / 30.0, p1 = c;
      vec4 v0 = viewMatrix * vec4(p0, 1.0), v1 = viewMatrix * vec4(p1, 1.0);
      float dz = -v1.z;
      bool off = v0.z > -0.4 || v1.z > -0.4;
      vec4 c0 = projectionMatrix * v0, c1 = projectionMatrix * v1;
      vec2 a = (c0.xy / c0.w * 0.5 + 0.5) * RES, b = (c1.xy / c1.w * 0.5 + 0.5) * RES;
      float wpx = 0.0035 * projectionMatrix[1][1] * 960.0 / max(dz, 0.1);
      float W = max(wpx, 1.2);
      vec2 d = b - a; float L = length(d); vec2 dr = L > 1e-3 ? d / L : vec2(0.0, -1.0); vec2 nr = vec2(-dr.y, dr.x);
      float t = position.y * 0.5 + 0.5;
      vec2 px = mix(a, b, t) + nr * position.x * (W * 0.5 + 0.75);
      float z = mix(c0.z / c0.w, c1.z / c1.w, t);
      gl_Position = off ? vec4(2.0, 2.0, 2.0, 1.0) : vec4(px / RES * 2.0 - 1.0, z, 1.0);
      vec4 mvPosition = v1;
      vA = min(1.0, wpx / 1.2) * smoothstep(0.4, 1.5, dz) * (0.55 + 0.45 * aR.w)
         * (1.0 - smoothstep(0.75, 1.0, max(abs(c.x - uC.x) / uBox.x, abs(c.z - uC.z) / uBox.z)));
      vU = t; vX = position.x * (W * 0.5 + 0.75) / (W * 0.5);
      #include <fog_vertex>
    }`,
  fragmentShader: /* glsl */ `
    #include <fog_pars_fragment>
    uniform float uAmt, uFlash; uniform vec3 uCol, uFlashCol; varying float vA; varying float vU; varying float vX;
    ${UNTONE_GLSL}
    void main() {
      float edge = 1.0 - smoothstep(0.6, 1.0 + 0.6, abs(vX));
      float a = vA * uAmt * 0.6 * edge * smoothstep(0.0, 0.25, vU) * (0.55 + 0.45 * vU);
      if (a < 0.003) discard;
      gl_FragColor = vec4(untoneNeutral(uCol) + uFlashCol * uFlash * 0.8, a);
      #include <fog_fragment>
    }`,
});

export type RainProps = {
  area?: V3 | { center: V3; size: V3 };   // half-size box around the camera (default [8, 6, 8]) or a fixed world box
  f?: number;
  amount?: number;          // 0..1 (default 1)
  count?: number;           // default 9000
  wind?: [number, number];  // slant (x, z per unit fall), default [0.12, 0.04]
  speed?: number;           // m/s (default 9)
  tint?: Tint | StormPalette;
  color?: string;           // overrides the palette rain colour
  flash?: number;           // lightning brightening (strikeEnv)
  seed?: number;
};
/** see header */
export const Rain: React.FC<RainProps> = (p) => {
  const st = useStage();
  const n = p.count ?? 9000;
  const mesh = useMemo(() => {
    const q = new THREE.BufferGeometry();
    q.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    q.setIndex([0, 1, 2, 0, 2, 3]);
    const g = new THREE.InstancedBufferGeometry();
    g.index = q.index; g.setAttribute("position", q.attributes.position);
    const r = srng(p.seed ?? 21), a = new Float32Array(n * 4);
    for (let i = 0; i < n * 4; i++) a[i] = r();
    g.setAttribute("aR", new THREE.InstancedBufferAttribute(a, 4));
    g.instanceCount = n;
    const m = new THREE.Mesh(g, rainMat()); m.frustumCulled = false; m.renderOrder = 20;
    return m;
  }, [n, p.seed]);
  const u = (mesh.material as THREE.ShaderMaterial).uniforms;
  const fixed = p.area && !Array.isArray(p.area) ? p.area as { center: V3; size: V3 } : null;
  u.uT.value = (p.f ?? st.f) / 30; u.uAmt.value = p.amount ?? 1; u.uSpeed.value = p.speed ?? 9;
  (u.uBox.value as THREE.Vector3).set(...(fixed ? fixed.size : (p.area as V3 | undefined) ?? [8, 6, 8]));
  (u.uC.value as THREE.Vector3).set(...(fixed ? fixed.center : st.cam.pos));
  u.uFollow.value = fixed ? 0 : 1;
  (u.uWind.value as THREE.Vector2).set(...(p.wind ?? [0.12, 0.04]));
  const pal = paletteOf(p.tint ?? "day");
  lin3(p.color ?? pal.rain, u.uCol.value); lin3(pal.flash, u.uFlashCol.value); u.uFlash.value = p.flash ?? 0;
  mesh.visible = (p.amount ?? 1) > 0.005;
  return <primitive object={mesh} dispose={null} />;
};

// ---------------------------------------------------------------- far rain curtain
const curtainMat = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
  uniforms: { uT: { value: 0 }, uCol: { value: new THREE.Vector3() }, uOp: { value: 0.5 }, uSeed: { value: 0 }, uSlant: { value: 0.15 },
    uFlash: { value: 0 }, uFlashCol: { value: new THREE.Vector3(1, 1, 1) }, uW: { value: 1000 }, uH: { value: 1000 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform float uT, uOp, uSeed, uSlant, uFlash, uW, uH; uniform vec3 uCol, uFlashCol; varying vec2 vUv;
    ${NOISE_GLSL}
    ${UNTONE_GLSL}
    void main() {
      vec2 p = vUv;
      float x = p.x + (1.0 - p.y) * uSlant;
      // soft vertical streaks (wide on screen at this distance: no aliasing), slowly sliding down
      float s = ghNoise(vec2(x * uW / 22.0 + uSeed, p.y * uH / 260.0 + uT * 0.55)) * 0.5 + ghNoise(vec2(x * uW / 9.0 - uSeed, p.y * uH / 120.0 + uT * 0.9)) * 0.3;
      float body = ghNoise(vec2(x * 2.2 + uSeed, uT * 0.05)) * 0.5 + 0.5;
      float a = uOp * (0.55 + 0.45 * s) * smoothstep(0.0, 0.25, p.y) * smoothstep(1.0, 0.75, p.y)
              * smoothstep(0.0, 0.18, p.x) * smoothstep(1.0, 0.82, p.x) * (0.55 + 0.6 * body);
      if (a < 0.003) discard;
      gl_FragColor = vec4(untoneNeutral(uCol * (0.92 + 0.16 * s)) + uFlashCol * uFlash * 0.5, a);
    }`,
});
export type RainCurtainProps = {
  position: V3;              // bottom centre (on the valley floor), world
  width: number; height: number;   // m
  f?: number;
  opacity?: number;          // default 0.5
  slant?: number;            // default 0.15
  tint?: Tint | StormPalette; color?: string;
  flash?: number;
  seed?: number;
};
/** a far sheet of falling rain under a storm cloud (turns to face the camera around y) */
export const RainCurtain: React.FC<RainCurtainProps> = (p) => {
  const st = useStage();
  const mesh = useMemo(() => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), curtainMat()); m.frustumCulled = false; m.renderOrder = -4; return m; }, []);
  const u = (mesh.material as THREE.ShaderMaterial).uniforms;
  const pal = paletteOf(p.tint ?? "day");
  u.uT.value = (p.f ?? st.f) / 30; lin3(p.color ?? pal.rain, u.uCol.value); u.uOp.value = p.opacity ?? 0.5; u.uSeed.value = (p.seed ?? 1) * 13.7;
  u.uSlant.value = p.slant ?? 0.15; u.uFlash.value = p.flash ?? 0; lin3(pal.flash, u.uFlashCol.value); u.uW.value = p.width; u.uH.value = p.height;
  const ry = Math.atan2(st.cam.pos[0] - p.position[0], st.cam.pos[2] - p.position[2]);
  mesh.position.set(p.position[0], p.position[1] + p.height / 2, p.position[2]);
  mesh.rotation.set(0, ry, 0);
  mesh.scale.set(p.width, p.height, 1);
  return <primitive object={mesh} dispose={null} />;
};
