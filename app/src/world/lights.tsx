// <WorldLights>: the key light (sun / moon, world-fixed direction, soft shadows), hemisphere fill, scene background and
// linear fog from a mood (moods.ts). Everything is written DURING RENDER (render-safety rule, docs/BRIEF.md).
// The shadow box follows `target` and is `shadowSize` m half-wide: give it ~1.1 x the camera's height above the ground
// on high shots (the island needs ~450, the understory ~30) so the texels stay small where the camera looks.
import React, { useMemo } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { useSceneState } from "../engine/assets";
import { untone } from "../engine/tone";
import { MoodArg, moodOf } from "./moods";
import { V3 } from "./util";

export type WorldLightsProps = {
  mood: MoodArg;
  target: V3;                 // centre of the shadow box (what the camera looks at)
  shadowSize?: number;        // half-size of the shadow box, m (default 40)
  shadowMap?: number;         // shadow map size (default 4096)
  shadows?: boolean;          // default true
  fog?: boolean;              // default true
  keyScale?: number;          // multiplies the key intensity (e.g. 0 to kill the sun / moon)
  fillScale?: number;         // multiplies the hemisphere fill
};

/** Shadow box centre snapped to whole shadow-map texels IN LIGHT SPACE (the shadow camera's own x / y axes), so a box
 *  that follows a moving target (train, camera look point) slides by whole texels and the shadow edges do not crawl.
 *  (Snapping world x / y / z, as before 2026-12-07, only works for an axis-aligned light: the edges still shimmered.)
 *  `toLight`: direction from the target toward the light. */
export function snapToTexels(target: V3, toLight: V3, texel: number): V3 {
  const z = new THREE.Vector3(...toLight).normalize();
  const x = new THREE.Vector3(0, 1, 0).cross(z);
  if (x.lengthSq() < 1e-8) x.set(1, 0, 0); else x.normalize();
  const y = new THREE.Vector3().crossVectors(z, x);
  const t = new THREE.Vector3(...target);
  const a = Math.round(t.dot(x) / texel) * texel, b = Math.round(t.dot(y) / texel) * texel, c = t.dot(z);
  return [x.x * a + y.x * b + z.x * c, x.y * a + y.y * b + z.y * c, x.z * a + y.z * b + z.z * c];
}

export const WorldLights: React.FC<WorldLightsProps> = ({ mood, target, shadowSize = 40, shadowMap = 4096, shadows = true, fog = true, keyScale = 1, fillScale = 1 }) => {
  const { scene } = useThree();
  const m = moodOf(mood);
  const key = useMemo(() => {
    const l = new THREE.DirectionalLight();
    l.name = "gh-key";
    l.shadow.mapSize.set(shadowMap, shadowMap);
    l.shadow.radius = 2;
    return l;
  }, [shadowMap]);
  const hemi = useMemo(() => new THREE.HemisphereLight(), []);
  const S = shadowSize, D = S * 1.6 + 120;
  key.color.set(m.sunCol);
  key.intensity = m.sunI * keyScale;
  key.castShadow = shadows && m.sunI * keyScale > 0.01;
  // snap the box to whole texels (in light space) so the shadows do not crawl while the target moves
  const texel = (2 * S) / shadowMap;
  const L = m.lightDir ?? m.sunDir;
  const [tx, ty, tz] = snapToTexels(target, L, texel);
  key.position.set(tx + L[0] * D, ty + L[1] * D, tz + L[2] * D);
  key.target.position.set(tx, ty, tz);
  key.target.updateMatrixWorld();
  const sc = key.shadow.camera;
  if (sc.right !== S || sc.far !== 2 * D) { sc.left = -S; sc.right = S; sc.top = S; sc.bottom = -S; sc.near = 1; sc.far = 2 * D; sc.updateProjectionMatrix(); }
  key.shadow.bias = -0.00025;
  key.shadow.normalBias = texel * 1.2;
  hemi.color.set(m.hemiSky); hemi.groundColor.set(m.hemiGround); hemi.intensity = m.hemiI * fillScale;

  const fk = fog ? `${m.fog}|${m.fogNear.toFixed(2)}|${m.fogFar.toFixed(1)}` : "nofog";
  useSceneState(scene, `${m.haze}|${fk}`, () => ({
    background: untone(m.haze),
    fog: fog ? new THREE.Fog(untone(m.fog), m.fogNear, m.fogFar) : null,
    environmentIntensity: 0,
  }));
  return (
    <>
      <primitive object={key} dispose={null} />
      <primitive object={key.target} dispose={null} />
      <primitive object={hemi} dispose={null} />
    </>
  );
};
