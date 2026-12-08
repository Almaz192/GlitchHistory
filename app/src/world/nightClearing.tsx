// <NightJungleClearing> (shot 5): night jungle glade on the island (same plateau as the shot-1 dive, ISLAND_SPOT), a
// kerosene lamp glowing on an old stump, fireflies, moonlight leaking through the canopy hole. The camera can rise
// straight up out of the glade, through the leaves (stray sprays in the chimney brush the lens), into the starry sky
// with the moonlit island and sea far below (riseCam in paths.ts). The light and haze switch from the jungle night to
// the high night by the camera's height (no seams).
import React from "react";
import * as THREE from "three";
import { useStage } from "../engine/context";
import type { GradeArg } from "../engine/post";
import { MATS, tube } from "./foliage";
import { Fireflies, KeroseneLamp } from "./fire";
import { ISLAND_SPOT } from "./island";
import { IslandWorld, clearanceAt, NIGHT_CLOUDS } from "./IslandWorld";
import { floorY, jungleLayout, JungleCanopy, JungleFloor, JungleOpts } from "./jungle";
import { blendMood, GH_GRADES, lerpGrade, MoodArg, MOODS } from "./moods";
import { memo, smooth, V3 } from "./util";

const C = ISLAND_SPOT;
export const LAMP_JUNGLE: JungleOpts = { center: C, radius: 44, seed: 5, clearing: 5.5, gap: 2.2, gapAt: [0, 0], palms: 8, keep: [[0, -0.45, 0.6]] };
const L = jungleLayout(LAMP_JUNGLE);
const STUMP_H = 0.42;
/** world points of the glade: the lamp (its base on the stump), the stump, the glade centre (ground) */
export const LAMP_CLEARING = {
  center: [C[0], C[1] + floorY(L, 0, 0), C[2]] as V3,
  stump: [C[0], C[1] + floorY(L, 0, -0.45), C[2] - 0.45] as V3,
  lamp: [C[0], C[1] + floorY(L, 0, -0.45) + STUMP_H, C[2] - 0.45] as V3,
};
/** 0 in the glade .. 1 high above the island: drives the mood / grade blend */
export const riseMix = (camPos: V3) => smooth(16, 90, clearanceAt(camPos));
export const lampGrade = (camPos: V3): GradeArg => lerpGrade(GH_GRADES.night, GH_GRADES.nightHigh, riseMix(camPos));

const stumpGeo = () => memo("gh-stump", () => {
  const pts = [0, 0.5, 1].map((t) => new THREE.Vector3(0, t * STUMP_H, 0));
  return tube(pts, (t, a) => 0.22 * (1 + 0.35 * Math.exp(-t * 6) * Math.pow(Math.abs(Math.cos(a * 2.5)), 3)) * (1 - 0.1 * t), 12,
    (t, a) => new THREE.Color("#6e5a48").multiplyScalar(0.85 + 0.15 * Math.sin(a * 9)).lerp(new THREE.Color("#4a6030"), Math.max(0, 0.5 - t) * 0.6), true);
});

export type NightJungleClearingProps = {
  mood?: MoodArg;          // override (default: night in the glade -> nightHigh above, by camera height)
  lamp?: number;           // lamp brightness 0..1.5 (default 1); 0 = no lamp
  fireflies?: number;      // 0..1 (default 0.8)
};
export const NightJungleClearing: React.FC<NightJungleClearingProps> = ({ mood, lamp = 1, fireflies = 0.8 }) => {
  const st = useStage();
  const k = riseMix(st.cam.pos);
  const m = mood ?? blendMood(MOODS.night, MOODS.nightHigh, k);
  return (
    <>
      <IslandWorld mood={m} clouds={NIGHT_CLOUDS} wind={0.25} />
      <JungleCanopy {...LAMP_JUNGLE} />
      <JungleFloor {...LAMP_JUNGLE} shafts={0} />
      <mesh geometry={stumpGeo()} material={MATS().bark} position={LAMP_CLEARING.stump} receiveShadow />
      {lamp > 0 ? <KeroseneLamp at={LAMP_CLEARING.lamp} intensity={lamp} rot={0.4} /> : null}
      {fireflies > 0.01 ? <Fireflies at={[C[0], C[1] + 0.3, C[2]]} size={[10, 2.2, 10]} count={70} intensity={fireflies * (1 - k)} seed={4} /> : null}
    </>
  );
};
