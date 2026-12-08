// Video 03 "Yamaguchi" — part C, shot 7 (agent C) "The next day he took the train home to Nagasaki,":
//   c7-coast  dawn on the coast line: the dark steam train comes along the shore toward us, the low sun over the sea
//             behind it, the plume lit warm; the camera drifts with it (one slow move)
//   c7-cabin  (xfade) inside the coach: he sits by the open window, bandaged (left forearm, left cheek), looking out
//             at the sea; the sun on his face, the coach rocks a little; slow push toward him
import React from "react";
import * as THREE from "three";
import type { Shot } from "../../engine/Stage";
import type { V3 } from "../../engine/camera";
import { dolly } from "../../engine/camera";
import { sunAt } from "../../world/moods";
import { lerp, smooth } from "../../world/util";
import { YamaTrain } from "../../world/yama/train";
import { COAST, DAWN, DAWN_GRADE, YamaCoast } from "../../world/yama/trainCoast";
import { CABIN, YamaCabin } from "../../world/yama/trainCabin";
import { CPerson, C_POSES, HERO_C, YAMA_EXPRS } from "./shotsC_cast";
import { CB } from "./shotsC_beats";

// ================================================================ c7-coast
const trainS = (f: number) => -13 + 0.34 * (f - CB.coast);
/** the sun low over the sea right behind the coming train (in frame), so the plume glows */
const DAWN_OUT = { ...DAWN, sunDir: sunAt(254, 5), lightDir: sunAt(250, 9) };
const coastShot: Shot = {
  // no Gaussian camera smoothing here: the camera rides with the train, and the smoothing window is clamped to the
  // shot, which would make it lag behind the train at the shot ends (the keys are eased glides already)
  id: "c7-coast", from: CB.coast, to: CB.cabin, ink: false, look: "golden", grade: DAWN_GRADE, bloom: 0.65, smooth: 0,
  cam: [{
    f: CB.coast, fov: 34,
    pos: dolly([19, 5.9, -10.5], [19.6, 5.7, -9.4], CB.coast, CB.cabin + 14),
    look: (f) => [trainS(f) - 5, 5.6, 2],
  }],
  scene: ({ f }) => (
    <>
      <YamaCoast mood={DAWN_OUT} shadowTarget={[trainS(f) - 10, COAST.trackY, 0]} shadowSize={34} />
      <group position={[0, COAST.trackY, 0]}><YamaTrain f={f} sAt={trainS} cars={4} lamp={0.7} /></group>
    </>
  ),
};

// ================================================================ c7-cabin
/** the sun for the window view: low over the sea, a little ahead of the coach */
const DAWN_IN = { ...DAWN, sunDir: sunAt(158, 6), lightDir: sunAt(158, 13), sunI: 2.7, hemiI: 0.8 };
const coachX = (f: number) => 60 + 0.2 * (f - CB.cabin);
const floorY = COAST.trackY + CABIN.floorAbove;
const rock = (f: number) => 0.006 * Math.sin(f * 0.8) + 0.004 * Math.sin(f * 2.1 + 1);
/** coach space -> world at frame f */
const W = (p: V3, f: number): V3 => [p[0] + coachX(f), p[1] + floorY + rock(f), p[2]];
const heroAt = CABIN.heroSeat;
const cabinShot: Shot = {
  id: "c7-cabin", from: CB.cabin, to: CB.ninth, ink: false, look: "golden", grade: DAWN_GRADE, bloom: 0.6, xfade: 12, smooth: 0,
  cam: [{
    f: CB.cabin, fov: 44,
    pos: (f) => W([lerp(1.3, 1.08, smooth(CB.cabin - 6, CB.ninth + 14, f)), 1.2, lerp(-0.12, -0.02, smooth(CB.cabin, CB.ninth, f))], f),
    look: (f) => W([-0.62, 1.0, 1.0], f),
  }],
  dof: { blur: 5, focus: (f) => W([-0.74, 1.04, 0.84], f) },
  scene: ({ f }) => {
    const t = f / 30;
    const glance = smooth(CB.cabin + 4, CB.cabin + 30, f);
    return (
      <>
        <YamaCoast mood={DAWN_IN} shadowTarget={W([0, 1, 0.6], f)} shadowSize={4} near={0.04} />
        <group position={W([0, 0, 0], f)}>
          <YamaCabin />
          <SunBounce at={[-0.22, 1.12, 1.16]} />
          <CPerson spec={HERO_C} bandaged position={heroAt} rotationY={90} t={t + 0.4}
            pose={C_POSES.trainSit} expr={YAMA_EXPRS.pensive}
            look={[lerp(-16, -28, glance), lerp(-2, -5, glance), 3]} catchlight={0.9} />
        </group>
      </>
    );
  },
};

/** warm bounce of the low sun from the window frame and sill onto the face (its source: the sunlit window) */
const SunBounce: React.FC<{ at: V3 }> = ({ at }) => {
  const l = React.useMemo(() => new THREE.PointLight("#ffc596", 1.5, 3.0, 2), []);
  return <primitive object={l} position={at} />;
};

export const trainShots = (): Shot[] => [coastShot, cabinShot];
