// Louvre worlds — light rigs and grades. <LvLights> writes a key light (skylight sun / window sun / moon, soft shadows
// in a box around `target`), a hemisphere fill, a fixed set of point lights (lamps, beacons; the count must stay fixed
// within a shot or three recompiles), the scene background and fog — all DURING RENDER (render-safety rule).
// Grades (display-referred, engine/grade.ts) per place: use as the shot's `grade`.
import React, { useMemo } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { useSceneState } from "../../engine/assets";
import { untone } from "../../engine/tone";
import type { GradeParams } from "../../engine/grade";
import type { GradeArg } from "../../engine/post";
import { lerpGrade } from "../moods";
import { snapToTexels } from "../lights";
import { clamp, nrm, V3 } from "./kit";

export type PointSpec = { at: V3; col: string; I: number; dist?: number; decay?: number; shadow?: boolean };
export type LvLightsProps = {
  sun?: { dir: V3; col: string; I: number; target: V3; size: number; map?: number; shadows?: boolean; near?: number; far?: number };
  hemi: { sky: string; ground: string; I: number };
  bg: string;
  fog?: [string, number, number];
  points?: PointSpec[];
  scale?: number;          // multiplies every intensity (cross-blend two places during a continuous move)
  sceneFx?: boolean;       // write background + fog (default true; only one rig per shot should)
};

export const LvLights: React.FC<LvLightsProps> = ({ sun, hemi, bg, fog, points = [], scale = 1, sceneFx = true }) => {
  const { scene } = useThree();
  const map = sun?.map ?? 2048;
  const key = useMemo(() => {
    const l = new THREE.DirectionalLight();
    l.name = "lv-key";
    l.shadow.mapSize.set(map, map);
    l.shadow.radius = 3;
    return l;
  }, [map]);
  const hemiL = useMemo(() => new THREE.HemisphereLight(), []);
  const pts = useMemo(() => points.map((p) => {
    const l = new THREE.PointLight();
    if (p.shadow) { l.shadow.mapSize.set(512, 512); l.shadow.bias = -0.002; l.shadow.radius = 4; }
    return l;
  }), [points.length]); // eslint-disable-line react-hooks/exhaustive-deps
  if (sun) {
    const S = sun.size, d = nrm(sun.dir), D = sun.far ?? S * 3 + 40;
    const texel = (2 * S) / map;
    const t = snapToTexels(sun.target, d as V3, texel);   // light-space texel snap (no crawling shadow edges)
    key.color.set(sun.col); key.intensity = sun.I * scale;
    key.castShadow = (sun.shadows ?? true) && sun.I * scale > 0.01;
    key.position.set(t[0] + d[0] * D, t[1] + d[1] * D, t[2] + d[2] * D);
    key.target.position.set(...t); key.target.updateMatrixWorld();
    const sc = key.shadow.camera;
    if (sc.right !== S || sc.far !== 2 * D) { sc.left = -S; sc.right = S; sc.top = S; sc.bottom = -S; sc.near = sun.near ?? 1; sc.far = 2 * D; sc.updateProjectionMatrix(); }
    key.shadow.bias = -0.0003; key.shadow.normalBias = texel * 1.5;
  } else key.intensity = 0;
  hemiL.color.set(hemi.sky); hemiL.groundColor.set(hemi.ground); hemiL.intensity = hemi.I * scale;
  points.forEach((p, i) => {
    const l = pts[i];
    l.position.set(...p.at); l.color.set(p.col); l.intensity = Math.max(0, p.I * scale);
    l.distance = p.dist ?? 0; l.decay = p.decay ?? 2; l.castShadow = !!p.shadow && p.I * scale > 0.01;
  });
  const fk = fog ? `${fog[0]}|${fog[1].toFixed(2)}|${fog[2].toFixed(1)}` : "nofog";
  useSceneState(scene, sceneFx ? `${bg}|${fk}` : "off", () => (!sceneFx ? null : {
    background: untone(bg),
    fog: fog ? new THREE.Fog(untone(fog[0]), fog[1], fog[2]) : null,
    environmentIntensity: 0,
  }));
  return (
    <>
      <primitive object={key} dispose={null} />
      <primitive object={key.target} dispose={null} />
      <primitive object={hemiL} dispose={null} />
      {pts.map((l, i) => <primitive key={i} object={l} dispose={null} />)}
    </>
  );
};

// ---------------------------------------------------------------- grades
const ID = [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1];
const curve = (d: number[]) => ID.map((v, i) => +(v + (d[i] ?? 0)).toFixed(4));
export type LvGradeName = "salon" | "modern" | "stair" | "street" | "roofs" | "dusk" | "attic" | "night" | "winter";
/** matte toe, soft shoulder, gentle warm tints — same family as video 01 (world/moods.ts GH_GRADES) */
export const LV_GRADES: Record<LvGradeName, GradeParams> = {
  salon:  { ky: curve([0.02, 0.012, 0.002, 0.008, 0.016, 0.006, -0.012]), sat: [0.96, 1.06, 1.02], tintS: [0.02, 0.006], tintM: [-0.01, 0.006], tintH: [-0.02, 0.01], vig: [0.26, 0.38] },
  modern: { ky: curve([0.018, 0.01, 0.0, 0.006, 0.014, 0.006, -0.01]), sat: [0.94, 1.02, 1.0], tintS: [0.024, -0.004], tintM: [0.0, 0.0], tintH: [-0.008, 0.004], vig: [0.22, 0.4] },
  stair:  { ky: curve([0.024, 0.012, -0.004, -0.006, 0.006, 0.004, -0.012]), sat: [0.86, 0.94, 0.98], tintS: [0.018, -0.012], tintM: [0.004, -0.004], tintH: [-0.016, 0.008], vig: [0.36, 0.3] },
  street: { ky: curve([0.022, 0.012, 0.0, 0.008, 0.016, 0.006, -0.012]), sat: [0.98, 1.08, 1.02], tintS: [0.024, -0.002], tintM: [-0.008, 0.005], tintH: [-0.02, 0.01], vig: [0.2, 0.42] },
  roofs:  { ky: curve([0.026, 0.016, 0.004, 0.008, 0.014, 0.004, -0.012]), sat: [0.94, 1.04, 1.0], tintS: [0.028, 0.0], tintM: [-0.008, 0.004], tintH: [-0.02, 0.012], vig: [0.22, 0.4] },
  dusk:   { ky: curve([0.02, 0.006, -0.008, 0.002, 0.018, 0.008, -0.012]), sat: [0.96, 1.1, 1.08], tintS: [0.036, 0.012], tintM: [-0.012, 0.012], tintH: [-0.022, 0.016], vig: [0.28, 0.36] },
  attic:  { ky: curve([0.024, 0.012, 0.0, 0.006, 0.016, 0.006, -0.012]), sat: [0.94, 1.06, 1.02], tintS: [0.02, 0.008], tintM: [-0.012, 0.008], tintH: [-0.02, 0.012], vig: [0.3, 0.34] },
  night:  { ky: curve([0.016, 0.0, -0.016, -0.014, 0.004, 0.004, -0.012]), sat: [0.9, 1.04, 1.04], tintS: [0.04, -0.004], tintM: [0.01, 0.004], tintH: [-0.01, 0.012], vig: [0.38, 0.28] },
  winter: { ky: curve([0.03, 0.02, 0.006, 0.006, 0.01, 0.002, -0.014]), sat: [0.86, 0.92, 0.94], tintS: [0.03, -0.006], tintM: [0.01, -0.004], tintH: [-0.004, 0.0], vig: [0.24, 0.38] },
};
/** a place grade, or a blend of two (t 0..1) */
export const lvGrade = (a: LvGradeName, b?: LvGradeName, t = 0): GradeArg => (b ? lerpGrade(LV_GRADES[a], LV_GRADES[b], clamp(t)) : LV_GRADES[a]);
