// <StormCloud>: ONE dark thunder cloud you can place and move (e.g. a cloud that follows a truck): a cluster of soft
// camera-facing puffs (seeded layout, sorted back-to-front each frame), dark flat belly, lighter churning top, slow
// boiling motion from the frame, an inner glow when it flashes, and an optional rain shaft hanging under it.
import React, { useMemo } from "react";
import * as THREE from "three";
import { useStage } from "../../engine/context";
import { NOISE_GLSL } from "../util";
import { UNTONE_GLSL } from "../../engine/tone";
import { lin3, paletteOf, srng, StormPalette, Tint, V3 } from "./env";
import { RainCurtain } from "./rain";

const cloudMat = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, fog: false,
  uniforms: { uT: { value: 0 }, uDark: { value: new THREE.Vector3() }, uLit: { value: new THREE.Vector3() }, uHaze: { value: new THREE.Vector3() },
    uFlash: { value: 0 }, uFlashCol: { value: new THREE.Vector3(1, 1, 1) }, uOp: { value: 1 }, uHazeK: { value: 0 } },
  vertexShader: /* glsl */ `
    attribute vec4 aP; attribute vec2 aS;   // aP = centre (local) + radius; aS = (shade 0 belly..1 top, seed)
    uniform float uT; varying vec2 vUv; varying float vShade; varying float vSeed;
    void main() {
      vec3 c = (modelMatrix * vec4(aP.xyz, 1.0)).xyz;
      float s = aP.w * length(modelMatrix[0].xyz) * (1.0 + 0.06 * sin(uT * 0.7 + aS.y * 9.0));
      float a = aS.y * 6.2832 + uT * 0.05 * (aS.y - 0.5);
      vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a)) * position.xy;
      vec4 mv = viewMatrix * vec4(c, 1.0); mv.xy += q * s;
      gl_Position = projectionMatrix * mv;
      vUv = position.xy * 0.5 + 0.5; vShade = aS.x; vSeed = aS.y * 31.0;
    }`,
  fragmentShader: /* glsl */ `
    uniform float uT, uFlash, uOp, uHazeK; uniform vec3 uDark, uLit, uHaze, uFlashCol;
    varying vec2 vUv; varying float vShade; varying float vSeed;
    ${NOISE_GLSL}
    ${UNTONE_GLSL}
    void main() {
      vec2 p = vUv * 2.0 - 1.0;
      float n = ghNoise(p * 2.0 + vec2(vSeed, uT * 0.08)) * 0.55 + ghNoise(p * 4.3 + vec2(-vSeed, uT * 0.13)) * 0.3;
      float d = length(p * vec2(1.0, 1.0 + 0.25 * step(p.y, 0.0))) + n * 0.32;
      float a = (1.0 - smoothstep(0.45, 0.98, d)) * uOp;
      if (a < 0.004) discard;
      float k = clamp(vShade * 0.8 + p.y * 0.35 + n * 0.45, 0.0, 1.0);
      vec3 c = mix(uDark, uLit, k * k * (3.0 - 2.0 * k));
      c = mix(c, uHaze, uHazeK);
      vec3 o = untoneNeutral(c) + uFlashCol * uFlash * (1.0 - smoothstep(0.0, 1.0, d)) * (1.2 - vShade * 0.6) * 1.6;
      gl_FragColor = vec4(o, a);
    }`,
});

export type StormCloudProps = {
  position: V3;              // centre of the cloud base (world); animate it from the caller for a following cloud
  f?: number;
  size?: number;             // width in m (default 60)
  tint?: Tint | StormPalette;
  flash?: number;            // inner glow (strikeEnv)
  rain?: number;             // opacity of the rain shaft under it (0 = none, default 0.45)
  rainHeight?: number;       // m down to the ground (default 120)
  haze?: number;             // 0..1 mix toward the palette haze (far clouds)
  seed?: number;
};
/** see header */
export const StormCloud: React.FC<StormCloudProps> = (p) => {
  const st = useStage();
  const size = p.size ?? 60, seed = p.seed ?? 4;
  const data = useMemo(() => {
    const r = srng(seed), list: { p: V3; s: number; sh: number; sd: number }[] = [];
    // flat dark base layer + rounded towers on top
    for (let i = 0; i < 26; i++) { const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 0.46; list.push({ p: [Math.cos(a) * d, 0.02 + r() * 0.06, Math.sin(a) * d * 0.7], s: 0.2 + r() * 0.12, sh: 0.05 + r() * 0.1, sd: r() }); }
    for (let i = 0; i < 22; i++) { const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 0.34; const h = 0.12 + r() * 0.3 * (1 - d * 1.5); list.push({ p: [Math.cos(a) * d, h, Math.sin(a) * d * 0.7], s: 0.16 + r() * 0.12, sh: 0.35 + h * 1.6, sd: r() }); }
    const g = new THREE.InstancedBufferGeometry();
    const q = new THREE.PlaneGeometry(2, 2);
    g.index = q.index; g.setAttribute("position", q.attributes.position);
    const aP = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 4), 4), aS = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 2), 2);
    g.setAttribute("aP", aP); g.setAttribute("aS", aS); g.instanceCount = list.length;
    const mesh = new THREE.Mesh(g, cloudMat()); mesh.frustumCulled = false; mesh.renderOrder = -3;
    return { list, mesh, aP, aS };
  }, [seed]);
  // back-to-front order for this frame's camera (in world units: scale by size)
  const c = st.cam.pos, P = p.position;
  const order = data.list.map((x, i) => [i, (P[0] + x.p[0] * size - c[0]) ** 2 + (P[1] + x.p[1] * size - c[1]) ** 2 + (P[2] + x.p[2] * size - c[2]) ** 2] as [number, number]).sort((a, b) => b[1] - a[1]);
  order.forEach(([i], k) => { const x = data.list[i]; data.aP.setXYZW(k, x.p[0], x.p[1], x.p[2], x.s); data.aS.setXY(k, Math.min(1, x.sh), x.sd); });
  data.aP.needsUpdate = true; data.aS.needsUpdate = true;
  const pal = paletteOf(p.tint ?? "day");
  const u = (data.mesh.material as THREE.ShaderMaterial).uniforms;
  u.uT.value = (p.f ?? st.f) / 30; lin3(pal.cloudDark, u.uDark.value); lin3(pal.cloudLit, u.uLit.value); lin3(pal.haze, u.uHaze.value);
  lin3(pal.flash, u.uFlashCol.value); u.uFlash.value = p.flash ?? 0; u.uHazeK.value = p.haze ?? 0;
  data.mesh.position.set(...P); data.mesh.scale.setScalar(size);
  const rain = p.rain ?? 0.45;
  return (
    <>
      <primitive object={data.mesh} dispose={null} />
      {rain > 0 && <RainCurtain position={[P[0], P[1] - (p.rainHeight ?? 120), P[2]]} width={size * 0.7} height={(p.rainHeight ?? 120) + size * 0.05}
        f={p.f} opacity={rain} tint={p.tint} flash={p.flash} seed={seed} />}
    </>
  );
};
