// Shot 5 location: the night lamp glade (same parts as world/nightClearing.tsx: island, sky, sea, jungle patch on
// ISLAND_SPOT, a kerosene lamp on a stump, fireflies) but with a narrow TRAIL cut in from +z so the old soldier can
// walk through the jungle into the glade, a wider glade (room for the orbit), the lamp moved behind the soldier (it
// lights the old man's face; LampFill adds its warm bounce on the camera side), and a few big dark leaves at the start
// of the trail that the camera pushes through (the shot opens from darkness). The rise uses the same canopy chimney
// (gap 2.2 m over the glade centre) as riseCam.
// Coordinates: G5(x, z) = world point on the glade floor at local (x, z) from the glade centre.
import React, { useMemo } from "react";
import * as THREE from "three";
import { useStage } from "../../engine/context";
import { ISLAND_SPOT } from "../../world/island";
import { IslandWorld, NIGHT_CLOUDS } from "../../world/IslandWorld";
import { floorY, jungleLayout, JungleCanopy, JungleFloor, JungleOpts } from "../../world/jungle";
import { LAMP_JUNGLE, riseMix } from "../../world/nightClearing";
import { blendMood, MOODS } from "../../world/moods";
import { Fireflies, KeroseneLamp } from "../../world/fire";
import { broadleafGeo, MATS, tube } from "../../world/foliage";
import { instanced, mat4, memo, V3 } from "../../world/util";

const C = ISLAND_SPOT;
/** the people and props on the glade floor (local x, z from the glade centre) */
export const SPOT5 = {
  hero: [0.05, 0.55] as [number, number],        // where the old soldier stops (faces -z, the officer)
  officer: [-0.05, -0.6] as [number, number],    // the old commander (faces +z, the soldier)
  stump: [-0.8, 1.2] as [number, number],        // lamp stump, at the soldier's back-left: lights the old man's face
};
const STUMP_H = 0.42;
export const G5_JUNGLE: JungleOpts = {
  ...LAMP_JUNGLE, clearing: 4.6, path: { dir: Math.PI / 2, width: 1.8 },
  keep: [[SPOT5.stump[0], SPOT5.stump[1], 0.65], [SPOT5.officer[0], SPOT5.officer[1], 0.6], [SPOT5.hero[0], SPOT5.hero[1], 0.6]],
};
const L = jungleLayout(G5_JUNGLE);
/** local floor height at (x, z) */
export const floor5 = (x: number, z: number) => floorY(L, x, z);
/** world point at local (x, y above the floor, z) */
export const G5 = (x: number, y: number, z: number): V3 => [C[0] + x, C[1] + floor5(x, z) + y, C[2] + z];
/** glade centre on the floor (riseCam column) and the lamp */
export const GLADE5 = {
  center: G5(0, 0, 0),
  lamp: G5(SPOT5.stump[0], STUMP_H, SPOT5.stump[1]),
};

const stumpGeo = () => memo("gh5-stump", () => {
  const pts = [0, 0.5, 1].map((t) => new THREE.Vector3(0, t * STUMP_H, 0));
  return tube(pts, (t, a) => 0.22 * (1 + 0.35 * Math.exp(-t * 6) * Math.pow(Math.abs(Math.cos(a * 2.5)), 3)) * (1 - 0.1 * t), 12,
    (t, a) => new THREE.Color("#6e5a48").multiplyScalar(0.85 + 0.15 * Math.sin(a * 9)).lerp(new THREE.Color("#4a6030"), Math.max(0, 0.5 - t) * 0.6), true);
});

/** big dark elephant-ear leaves at the mouth of the trail, right where the camera starts (it pushes through them) */
const CURTAIN: [number, number, number, number, number][] = [   // local x, z, yaw, size, seed
  [1.05, 6.9, 0.4, 1.55, 11], [-0.2, 7.0, 2.2, 1.45, 12], [0.55, 7.7, 1.1, 1.6, 13], [1.25, 5.9, 2.8, 1.2, 14], [-0.85, 5.7, 0.9, 1.25, 15],
];
const curtainMesh = () => memo("gh5-curtain", () => {
  const g = new THREE.Group();
  CURTAIN.forEach(([x, z, yaw, s, seed]) => {
    const m = instanced(broadleafGeo(seed, s), MATS().plant, [mat4([x, floor5(x, z) - 0.05, z], [0, yaw, 0], 1)], [new THREE.Color("#7aa070")]);
    g.add(m);
  });
  g.position.set(C[0], C[1], C[2]);
  return g;
});

export const Glade5: React.FC<{ lamp?: number }> = ({ lamp = 1 }) => {
  const st = useStage();
  const k = riseMix(st.cam.pos);
  const m = blendMood(MOODS.night, MOODS.nightHigh, k);
  const curtain = useMemo(() => curtainMesh().clone(), []);
  return (
    <>
      <IslandWorld mood={m} clouds={NIGHT_CLOUDS} wind={0.25} />
      <JungleCanopy {...G5_JUNGLE} />
      <JungleFloor {...G5_JUNGLE} shafts={0} />
      <primitive object={curtain} dispose={null} />
      <mesh geometry={stumpGeo()} material={MATS().bark} position={G5(SPOT5.stump[0], -0.02, SPOT5.stump[1])} receiveShadow />
      <KeroseneLamp at={GLADE5.lamp} intensity={lamp} rot={0.4} />
      <Fireflies at={[C[0], C[1] + 0.3, C[2]]} size={[9, 2.2, 9]} count={70} intensity={0.8 * (1 - k)} seed={4} />
    </>
  );
};

/** warm bounce of the lamp on the camera side of the orbit (the lamp itself glows behind the two men) */
export const LampFill: React.FC<{ intensity: number }> = ({ intensity }) => {
  const st = useStage();
  const l = useMemo(() => { const p = new THREE.PointLight("#ffa858", 0, 0, 2); p.castShadow = false; return p; }, []);
  l.intensity = intensity * (0.97 + 0.03 * Math.sin(st.f * 0.9));
  const p = G5(2.0, 1.4, -0.35);
  l.position.set(p[0], p[1], p[2]);
  return <primitive object={l} dispose={null} />;
};

/** a faint cool moon fill from behind the camera while it tracks behind the walking soldier (his back reads as a
 *  shape against the dark trail instead of a black hole); no shadows */
export const MoonFill: React.FC<{ intensity: number; target: V3; from: V3 }> = ({ intensity, target, from }) => {
  const l = useMemo(() => { const d = new THREE.DirectionalLight("#8fa6e0", 0); d.castShadow = false; return d; }, []);
  l.intensity = intensity;
  l.position.set(...from);
  l.target.position.set(...target);
  return intensity > 0.001 ? (<><primitive object={l} dispose={null} /><primitive object={l.target} dispose={null} /></>) : null;
};
