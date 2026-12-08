// <Rain>: streaks falling in a box that rides with the camera (wraps around it, so any orbit / move works), slanted by
// the wind, warmed near a fire; plus splash rings on the ground. `amount` 0..1 fades it in and out (toggle in a shot).
// Pair it with setClock(f, wind, wet) for wet materials and the "rain" mood for the light.
import React, { useMemo } from "react";
import * as THREE from "three";
import { useStage } from "../engine/context";
import { rng, V3 } from "./util";

const rainMat = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, fog: true,
  uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
    uTime: { value: 0 }, uAmt: { value: 1 }, uBox: { value: new THREE.Vector3(9, 7, 9) }, uCam: { value: new THREE.Vector3() },
    uWind: { value: new THREE.Vector2(0.15, 0.05) }, uFire: { value: new THREE.Vector3(0, -100, 0) }, uFireI: { value: 0 },
    uCol: { value: new THREE.Color("#b8c4cc") }, uLen: { value: 0.36 },
  }]),
  vertexShader: `#include <fog_pars_vertex>
    attribute vec4 aR; uniform float uTime, uLen; uniform vec3 uBox, uCam; uniform vec2 uWind; uniform vec3 uFire;
    varying float vA, vU, vWarm;
    void main(){
      float speed = 8.5 + aR.w * 3.0;
      vec3 c;
      c.x = uCam.x + (fract(aR.x - uCam.x / (2.0 * uBox.x) + uWind.x * uTime * speed / (2.0 * uBox.x)) - 0.5) * 2.0 * uBox.x;
      c.z = uCam.z + (fract(aR.z - uCam.z / (2.0 * uBox.z) + uWind.y * uTime * speed / (2.0 * uBox.z)) - 0.5) * 2.0 * uBox.z;
      c.y = uCam.y + (fract(aR.y - uTime * speed / (2.0 * uBox.y) - uCam.y / (2.0 * uBox.y)) - 0.5) * 2.0 * uBox.y;
      vec3 dir = normalize(vec3(uWind.x, -1.0, uWind.y));
      vec3 toCam = normalize(cameraPosition - c);
      vec3 side = normalize(cross(dir, toCam)) * (0.0035 + 0.002 * aR.w);
      vec3 p = c + dir * position.y * uLen * (0.7 + aR.w * 0.6) + side * position.x;
      vec4 mvPosition = viewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * mvPosition;
      float d = length(cameraPosition - c);
      vA = smoothstep(0.35, 1.6, d) * (1.0 - smoothstep(uBox.x * 0.7, uBox.x, length(c.xz - uCam.xz))) * (0.5 + 0.5 * aR.w);
      vU = position.y + 0.5;
      vWarm = exp(-length(c - uFire) * 0.45);
      #include <fog_vertex>
    }`,
  fragmentShader: `#include <fog_pars_fragment>
    uniform float uAmt, uFireI; uniform vec3 uCol; varying float vA, vU, vWarm;
    void main(){
      float a = vA * uAmt * 0.3 * smoothstep(0.0, 0.4, vU) * smoothstep(1.0, 0.75, vU);
      if (a < 0.003) discard;
      vec3 c = mix(uCol, vec3(1.0, 0.6, 0.3) * 1.6, clamp(vWarm * uFireI, 0.0, 1.0));
      gl_FragColor = vec4(c, a);
      #include <fog_fragment>
    }`,
});
const splashMat = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, fog: true,
  uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uAmt: { value: 1 }, uCam: { value: new THREE.Vector3() }, uY: { value: 0 }, uCol: { value: new THREE.Color("#c8d2d8") } }]),
  vertexShader: `#include <fog_pars_vertex>
    attribute vec3 aS; uniform float uTime, uY; uniform vec3 uCam; varying vec2 vUv; varying float vL;
    void main(){
      float life = fract(uTime * (1.3 + aS.z * 0.6) + aS.z * 7.0);
      float cyc = floor(uTime * (1.3 + aS.z * 0.6) + aS.z * 7.0);
      vec2 o = vec2(fract(aS.x + cyc * 0.618), fract(aS.y + cyc * 0.382)) - 0.5;
      vec2 xz = uCam.xz + o * 12.0;
      float s = 0.05 + life * 0.16;
      vec3 p = vec3(xz.x + position.x * s, uY + 0.02, xz.y + position.y * s);
      vUv = uv; vL = life;
      vec4 mvPosition = viewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`,
  fragmentShader: `#include <fog_pars_fragment>
    uniform float uAmt; uniform vec3 uCol; varying vec2 vUv; varying float vL;
    void main(){ float r = length(vUv * 2.0 - 1.0); float ring = smoothstep(0.65, 0.85, r) * (1.0 - smoothstep(0.88, 1.0, r));
      float a = ring * (1.0 - vL) * uAmt * 0.5; if (a < 0.003) discard; gl_FragColor = vec4(uCol, a);
      #include <fog_fragment>
    }`,
});

export type RainProps = {
  amount: number;          // 0..1
  wind?: [number, number]; // slant (x, z per unit fall)
  box?: V3;                // half-size of the rain box around the camera (default 9, 7, 9)
  count?: number;          // streaks (default 5000)
  ground?: number;         // world y of the ground for splashes (omit = no splashes)
  fire?: V3;               // warm the drops near this point (campfire)
  fireI?: number;
};
export const Rain: React.FC<RainProps> = ({ amount, wind = [0.12, 0.04], box = [8, 6, 8], count = 11000, ground, fire, fireI = 1 }) => {
  const st = useStage();
  const parts = useMemo(() => {
    const r = rng(17), g = new THREE.InstancedBufferGeometry();
    const quad = new THREE.PlaneGeometry(1, 1);
    g.index = quad.index; g.setAttribute("position", quad.attributes.position); g.setAttribute("uv", quad.attributes.uv);
    const a = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) a.set([r(), r(), r(), r()], i * 4);
    g.setAttribute("aR", new THREE.InstancedBufferAttribute(a, 4));
    g.instanceCount = count;
    const mesh = new THREE.Mesh(g, rainMat()); mesh.frustumCulled = false; mesh.renderOrder = 20;
    const sg = new THREE.InstancedBufferGeometry(), sq = new THREE.PlaneGeometry(1, 1);
    sg.index = sq.index; sg.setAttribute("position", sq.attributes.position); sg.setAttribute("uv", sq.attributes.uv);
    const n = 260, b = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) b.set([r(), r(), r()], i * 3);
    sg.setAttribute("aS", new THREE.InstancedBufferAttribute(b, 3));
    sg.instanceCount = n;
    const splash = new THREE.Mesh(sg, splashMat()); splash.frustumCulled = false; splash.renderOrder = 19;
    return { mesh, splash };
  }, [count]);
  const m = parts.mesh.material as THREE.ShaderMaterial, sm = parts.splash.material as THREE.ShaderMaterial;
  const t = st.f / 30, c = st.cam.pos;
  m.uniforms.uTime.value = t; m.uniforms.uAmt.value = amount; (m.uniforms.uBox.value as THREE.Vector3).set(...box);
  (m.uniforms.uCam.value as THREE.Vector3).set(...c); (m.uniforms.uWind.value as THREE.Vector2).set(...wind);
  if (fire) (m.uniforms.uFire.value as THREE.Vector3).set(fire[0], fire[1] + 0.6, fire[2]);
  m.uniforms.uFireI.value = fire ? fireI : 0;
  sm.uniforms.uTime.value = t; sm.uniforms.uAmt.value = amount; (sm.uniforms.uCam.value as THREE.Vector3).set(...c); sm.uniforms.uY.value = ground ?? 0;
  parts.mesh.visible = amount > 0.005;
  parts.splash.visible = amount > 0.005 && ground !== undefined;
  return (
    <>
      <primitive object={parts.mesh} dispose={null} />
      <primitive object={parts.splash} dispose={null} />
    </>
  );
};
