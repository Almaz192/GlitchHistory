// GH04 road (agent C): <RoadWorld> — the Blue Ridge mountain road world (layout.ts): terrain with the rock cut, the
// cliff and the valley, the asphalt ribbon, guard stones, roadside oaks / maples / poplars, the forest canopy on the
// slopes, mist sheets in the valley, lights, fog and (until the storm kit's <StormSky>/<BlueRidge> are passed in via
// `sky`) a plain painted sky. Render-safe: geometry memoised once per page; uniforms, colours, lights written in render.
import React, { useMemo } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { useStage } from "../../engine/context";
import { WorldLights } from "../lights";
import { Sky } from "../sky";
import { MoodState } from "../moods";
import { MATS as FMATS, rockGeo, setLeafLight } from "../foliage";
import { instanced, memo, NOISE_GLSL, setClock, useCamRange, V3 } from "../util";
import { envTex } from "../louvre/kit";
import { canopyLayout, roadGeo, roadTex, stoneLayout, strikeTreeBase, terrainGeo, treeLayout } from "./layout";
import { crownOf, farCrown, trunkOf, TREE_KINDS } from "./oak";

const MATS = () => memo("road-mats", () => ({
  ground: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0 }),
  road: new THREE.MeshStandardMaterial({ map: roadTex(), roughness: 0.9, metalness: 0, envMap: envTex("cool"), envMapIntensity: 0 }),
  stone: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 }),
}));

// ---------------------------------------------------------------- valley mist
const mistMat = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
  uniforms: { uCol: { value: new THREE.Color() }, uOp: { value: 0.6 }, uT: { value: 0 }, uSeed: { value: 0 } },
  vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: `uniform vec3 uCol; uniform float uOp, uT, uSeed; varying vec3 vW;
    ${NOISE_GLSL}
    void main(){
      vec2 q = vW.xz * 0.0045 + vec2(uT * 0.004, uSeed);
      float n = ghFbm(q) * 0.5 + 0.5;
      float a = (0.45 + 0.55 * smoothstep(0.2, 0.8, n)) * uOp;
      float d = length(vW - cameraPosition);
      a *= smoothstep(30.0, 160.0, d);                       // never a sheet right in front of the lens
      gl_FragColor = vec4(uCol, a);
    }`,
});
const Mist: React.FC<{ y: number; op: number; col: string; seed: number; f: number }> = ({ y, op, col, seed, f }) => {
  const m = useMemo(mistMat, []);
  m.uniforms.uCol.value.set(col); m.uniforms.uOp.value = op; m.uniforms.uT.value = f / 30; m.uniforms.uSeed.value = seed;
  return <mesh material={m} position={[0, y, 900]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}><planeGeometry args={[3200, 1900, 1, 1]} /></mesh>;
};

export type RoadWorldProps = {
  mood: MoodState;
  wet?: number;               // 0 dry .. 1 soaked (darker ground, glossy road)
  wind?: number;              // foliage sway 0..1
  shadowTarget?: V3;          // centre of the sun's shadow box (default: the camera's look point)
  shadowSize?: number;        // m (default 24)
  keyScale?: number;          // sun strength multiplier (a cloud overhead: < 1)
  fillScale?: number;
  near?: number; far?: number;
  sky?: React.ReactNode;      // storm-kit sky / ridges; default: the plain painted sky (placeholder)
  mist?: number;              // valley mist opacity (default 0.55)
  strikeTree?: boolean;       // the lone roadside oak of shot 3a (default true)
};

export const RoadWorld: React.FC<RoadWorldProps> = ({ mood, wet = 0, wind = 0.35, shadowTarget, shadowSize = 24, keyScale = 1, fillScale = 1, near = 0.1, far = 40000, sky, mist = 0.55, strikeTree = true }) => {
  const st = useStage();
  const { camera } = useThree();
  useCamRange(near, far);
  setClock(st.f, wind, wet);
  setLeafLight(mood.sunDir, mood.leafLift, camera);
  const M = MATS(), F = FMATS();
  M.ground.color.setScalar(1 - 0.28 * wet);
  M.road.color.setScalar(1 - 0.3 * wet);
  M.road.roughness = 0.9 - 0.55 * wet;
  M.road.envMapIntensity = 0.55 * wet;
  const meshes = useMemo(() => {
    const T = treeLayout(), byKind: { m: THREE.Matrix4[]; c: THREE.Color[] }[] = Array.from({ length: TREE_KINDS * 2 }, () => ({ m: [], c: [] }));
    T.forEach((t, i) => { const k = t.kind * 2 + (i % 2); byKind[k].m.push(t.m); byKind[k].c.push(t.tint); });
    const trees = byKind.flatMap((b, k) => b.m.length ? [
      instanced(trunkOf(Math.floor(k / 2), k), F.bark, b.m, undefined, [true, true]),
      instanced(crownOf(Math.floor(k / 2), k), F.crown, b.m, b.c, [true, true]),
    ] : []);
    const C = canopyLayout();
    const canopy = instanced(farCrown(), F.crown, C.map((c) => c.m), C.map((c) => c.c), [false, true]);
    const stones = instanced(rockGeo(31), M.stone, stoneLayout(), undefined, [true, true]);
    return { trees, canopy, stones };
  }, [F, M]);
  const oak = useMemo(() => {
    const p = strikeTreeBase(), m = new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 2.2, 0)), new THREE.Vector3(1.12, 1.12, 1.12));
    return [instanced(trunkOf(0, 99), F.bark, [m]), instanced(crownOf(0, 99), F.crown, [m], [new THREE.Color("#4a7230")])];
  }, [F]);
  return (
    <>
      <WorldLights mood={mood} target={shadowTarget ?? st.cam.look} shadowSize={shadowSize} shadowMap={4096} keyScale={keyScale} fillScale={fillScale} />
      {sky ?? <Sky mood={mood} />}
      <mesh geometry={terrainGeo()} material={M.ground} receiveShadow castShadow />
      <mesh geometry={roadGeo()} material={M.road} receiveShadow />
      <primitive object={meshes.stones} />
      {meshes.trees.map((m, i) => <primitive key={i} object={m} />)}
      <primitive object={meshes.canopy} />
      {strikeTree && oak.map((m, i) => <primitive key={`oak${i}`} object={m} />)}
      {mist > 0 && <>
        <Mist y={-222} op={mist} col={mood.fog} seed={1.3} f={st.f} />
        <Mist y={-196} op={mist * 0.6} col={mood.haze} seed={7.1} f={st.f} />
      </>}
    </>
  );
};
