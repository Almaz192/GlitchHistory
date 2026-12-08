// Air in the light: <Shafts> — soft volumetric-looking beams from a rectangular opening (skylight, window) along the
// sun direction (crossed additive slices with soft edges and ray streaks), <Dust> — motes drifting in a box that only
// sparkle where they are inside the beam. Both animated from the Stage frame only.
import React, { useMemo } from "react";
import * as THREE from "three";
import { useStage } from "../../engine/context";
import { GLSL_NOISE, memo, nrm, rng, V3 } from "./kit";

const shaftMat = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
  uniforms: { uI: { value: 1 }, uCol: { value: new THREE.Color("#ffe6b8") }, uTime: { value: 0 } },
  vertexShader: `attribute vec3 aS; varying vec3 vS; void main(){ vS = aS; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform float uI, uTime; uniform vec3 uCol; varying vec3 vS;
    ${GLSL_NOISE}
    void main(){
      float edge = smoothstep(0.0, 0.18, vS.x) * smoothstep(1.0, 0.82, vS.x);
      float len = smoothstep(0.0, 0.08, vS.z) * (1.0 - smoothstep(0.55, 1.0, vS.z)) * (1.0 - 0.35 * vS.z);
      float streak = 0.55 + 0.45 * ghNoise(vec2(vS.x * 9.0 + vS.y * 3.0, uTime * 0.05));
      float a = edge * len * streak * uI * 0.05;
      gl_FragColor = vec4(uCol * a, 1.0);
    }`,
});

/** beams through the opening rect [x0, x1, z0, z1] at height y, travelling along -dir down to floorY */
export const Shafts: React.FC<{ rect: [number, number, number, number]; y: number; dir: V3; floorY: number; I?: number; color?: string; slices?: number; win?: { x0: number; x1: number; y0: number; y1: number; z: number } }> = ({ rect, y, dir, floorY, I = 1, color = "#ffe6b8", slices = 7, win }) => {
  const st = useStage();
  const geo = useMemo(() => {
    const d = nrm(dir), L = (y - floorY) / Math.max(0.05, d[1]);
    const [x0, x1, z0, z1] = rect, pos: number[] = [], s: number[] = [], idx: number[] = [];
    const quad = (a: V3, b: V3, c: V3, e: V3, sa: V3, sb: V3, sc: V3, se: V3) => {
      const o = pos.length / 3;
      pos.push(...a, ...b, ...c, ...e); s.push(...sa, ...sb, ...sc, ...se);
      idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
    };
    const down = (p: V3): V3 => [p[0] - d[0] * L, p[1] - d[1] * L, p[2] - d[2] * L];
    if (win) {
      // a vertical window in the plane z = win.z: each point travels along -dir until it reaches the floor
      const fall = (p: V3): V3 => { const l = (p[1] - floorY) / Math.max(0.05, d[1]); return [p[0] - d[0] * l, floorY, p[2] - d[2] * l]; };
      for (let i = 0; i < slices; i++) {
        const t = (i + 0.5) / slices, x = win.x0 + (win.x1 - win.x0) * t, yy = win.y0 + (win.y1 - win.y0) * t;
        const a: V3 = [x, win.y1, win.z], b: V3 = [x, win.y0, win.z];
        quad(a, b, fall(b), fall(a), [0, t, 0], [1, t, 0], [1, t, 1], [0, t, 1]);
        const c: V3 = [win.x0, yy, win.z], e: V3 = [win.x1, yy, win.z];
        quad(c, e, fall(e), fall(c), [0, t + 0.37, 0], [1, t + 0.37, 0], [1, t + 0.37, 1], [0, t + 0.37, 1]);
      }
    } else for (let i = 0; i < slices; i++) {
      const t = (i + 0.5) / slices, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
      // slice at constant x (spans z), and at constant z (spans x)
      const a: V3 = [x, y, z0], b: V3 = [x, y, z1];
      quad(a, b, down(b), down(a), [0, t, 0], [1, t, 0], [1, t, 1], [0, t, 1]);
      const c: V3 = [x0, y, z], e: V3 = [x1, y, z];
      quad(c, e, down(e), down(c), [0, t + 0.37, 0], [1, t + 0.37, 0], [1, t + 0.37, 1], [0, t + 0.37, 1]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("aS", new THREE.Float32BufferAttribute(s, 3));
    g.setIndex(idx);
    return g;
  }, [rect, y, dir, floorY, slices, win?.x0, win?.x1, win?.y0, win?.y1, win?.z]); // eslint-disable-line react-hooks/exhaustive-deps
  const mat = useMemo(shaftMat, []);
  mat.uniforms.uI.value = I; mat.uniforms.uTime.value = st.f / 30; (mat.uniforms.uCol.value as THREE.Color).set(color);
  return <mesh geometry={geo} material={mat} renderOrder={9} frustumCulled={false} />;
};

const dustMat = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  uniforms: { uTime: { value: 0 }, uPx: { value: 1 }, uI: { value: 1 }, uSize: { value: new THREE.Vector3(6, 6, 6) }, uRect: { value: new THREE.Vector4() }, uY: { value: 0 }, uDir: { value: new THREE.Vector3(0, 1, 0) }, uMask: { value: 1 }, uCol: { value: new THREE.Color("#fff0d0") } },
  vertexShader: `attribute vec3 aR; uniform float uTime, uPx, uY, uMask; uniform vec3 uSize, uDir; uniform vec4 uRect; varying float vA;
    void main(){
      vec3 p = (aR - 0.5) * uSize;
      p += vec3(sin(uTime * 0.21 + aR.x * 40.0), sin(uTime * 0.13 + aR.y * 30.0) - uTime * 0.02, cos(uTime * 0.17 + aR.z * 50.0)) * 0.35;
      p = mod(p + uSize * 0.5, uSize) - uSize * 0.5;
      vec4 wp = modelMatrix * vec4(p, 1.0);
      // inside the beam? trace back along the sun direction to the opening plane
      float k = (uY - wp.y) / max(uDir.y, 0.05);
      vec2 q = wp.xz + uDir.xz * k;
      float inB = step(uRect.x, q.x) * step(q.x, uRect.y) * step(uRect.z, q.y) * step(q.y, uRect.w);
      vec4 mv = viewMatrix * wp;
      gl_Position = projectionMatrix * mv;
      vA = mix(0.12, 1.0, mix(1.0, inB, uMask)) * (0.5 + 0.5 * sin(uTime * 2.0 + aR.x * 90.0));
      gl_PointSize = clamp(3.2 / -mv.z, 0.6, 3.5) * uPx;
    }`,
  fragmentShader: `uniform float uI; uniform vec3 uCol; varying float vA;
    void main(){ vec2 p = gl_PointCoord * 2.0 - 1.0; float a = exp(-dot(p, p) * 3.0); gl_FragColor = vec4(uCol * a * vA * uI * 0.9, 1.0); }`,
});
const dustGeo = (n: number) => memo(`lv-dust-${n}`, () => {
  const r = rng(n), a = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i++) a[i] = r();
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute("aR", new THREE.BufferAttribute(a, 3));
  return g;
});
/** dust motes in a box (centre, size); with `beam` they glow only inside the light from the opening */
export const Dust: React.FC<{ center: V3; size: V3; I?: number; n?: number; beam?: { rect: [number, number, number, number]; y: number; dir: V3 }; color?: string }> = ({ center, size, I = 1, n = 900, beam, color = "#fff0d0" }) => {
  const st = useStage();
  const mat = useMemo(dustMat, []);
  const u = mat.uniforms;
  u.uTime.value = st.f / 30; u.uPx.value = st.pxH / 1920; u.uI.value = I; (u.uSize.value as THREE.Vector3).set(...size); (u.uCol.value as THREE.Color).set(color);
  if (beam) { (u.uRect.value as THREE.Vector4).set(beam.rect[0], beam.rect[1], beam.rect[2], beam.rect[3]); u.uY.value = beam.y; (u.uDir.value as THREE.Vector3).set(...nrm(beam.dir)); u.uMask.value = 1; } else u.uMask.value = 0;
  return <points geometry={dustGeo(n)} material={mat} position={center} renderOrder={10} frustumCulled={false} />;
};
