// GH04 shot 4 (agent D) "The next summer, lightning hit him again, right in his front yard."
// 1970, a sunny summer afternoon in his front yard: white clapboard house with a porch, lawn, the wooden pole with its
// grey transformer by the country road, ridges in haze. He stands on the lawn, content; the cloud deck rolls in and
// the sun goes, he looks up (worried). On "hit" the bolt lands on the TRANSFORMER and a spark jumps from it to his left
// shoulder: jolt (arms up, shocked), soot + dazed; then "not again?!" — fists on hips, an annoyed glare up at the sky.
// Camera: slow push from the wide yard (pole + transformer + house + storm) to a medium shot of his face.
import React from "react";
import type { Shot } from "../../engine/Stage";
import { dolly } from "../../engine/camera";
import { Person, personPoint } from "../../cast3d/Person";
import type { PoseInput } from "../../cast3d/rig";
import { exprTrack } from "../../cast3d/face2";
import { FrontYard, YARD } from "../../world/station/yard";
import { ST_GRADES, bump, smooth, clamp } from "../../world/station/kit";
import { lerpGrade } from "../../world/moods";
import { strikeEnv, strikeKick, Bolt, Sparks, Smoke, Rain } from "../../world/storm";
import { RANGER, PROUD_POSE, SHOCK_POSE, AGE, SCORCH } from "./cast";
import { SEG, W } from "./timeline";

const F0 = SEG.yard, F1 = SEG.office;
/** the strike lands on "hit" */
export const YARD_STRIKE = W.found;
const S = YARD_STRIKE - F0;                 // shot-local strike frame
const AGE70 = (AGE.y1969 + AGE.y1973) / 2;
/** hat scorch marks: SCORCH.y1970 before the strike, one more from the strike on (agent A: <Person scorch>) */
export const yardScorch = (f: number) => SCORCH.y1970 + (f >= YARD_STRIKE ? 1 : 0);
const HERO_ROT = 12;

const heroAt = (lf: number) => {
  const jolt = bump(lf, S, S + 3, S + 9, S + 18);
  const hips = smooth(S + 24, S + 34, lf);
  const pose: PoseInput = ["stand", { pose: PROUD_POSE, w: Math.max(0.65 * (1 - smooth(8, 22, lf)), hips), mask: "arms" }, { pose: SHOCK_POSE, w: jolt, mask: "upper" }];
  // looks: around the yard -> up at the sky (the deck rolls over from behind the camera) -> the jolt -> up-left at the
  // pole and the sky, glaring
  const up = smooth(14, 26, lf) * (1 - smooth(S, S + 3, lf));
  const glare = smooth(S + 26, S + 38, lf);
  const look: [number, number, number] = [
    6 * Math.sin(lf / 17) * (1 - up) - 8 * up + 26 * glare,
    2 + 24 * up + 8 * jolt + 16 * glare,
    -6 * jolt + 4 * glare,
  ];
  const expr = exprTrack([[0, "content"], [16, "worried", 10], [S, "shocked", 3], [S + 10, "dazed", 8], [S + 28, "annoyed", 10]], lf);
  const soot = 0.6 * smooth(S, S + 4, lf);
  return { pose, look, expr, soot };
};

const yardShot: Shot = {
  id: "d4-yard", from: F0, to: F1, ink: false, xfade: 12, smooth: 12, fov: 52, kicks: strikeKick(YARD_STRIKE, 0.45),
  grade: (f) => lerpGrade(ST_GRADES.sun, ST_GRADES.storm, smooth(F0 + 10, F0 + S - 4, f)),
  bloom: (f) => 0.4 + 0.5 * strikeEnv(f, YARD_STRIKE),
  cam: [{
    f: F0,
    pos: dolly([2.1, 1.3, 8.8], [0.5, 1.12, 4.1], F0 - 6, F1 + 16),
    look: dolly([-1.2, 3.25, -1.6], [-0.7, 1.42, -0.2], F0 - 6, F1 + 16),
    fov: (f) => 56 - 12 * smooth(F0, F1, f),
  }],
  dof: { blur: (f) => 4 * smooth(F0 + S, F1, f), focus: () => [YARD.hero[0], 1.3, YARD.hero[2]] },
  scene: ({ f, lf }) => {
    const h = heroAt(lf);
    const env = strikeEnv(f, YARD_STRIKE);
    const storm = smooth(F0 + 8, F0 + S - 2, f);
    const placed = { spec: RANGER, position: YARD.hero, rotationY: HERO_ROT, t: f / 30, age: AGE70, pose: h.pose, look: h.look };
    const sh = personPoint(placed, "shR", [0, 0.04, 0.02]);
    const hatTop = personPoint(placed, "head", [0, 0.29 + 0.45, 0]);
    const shoulder: [number, number, number] = [sh.x, sh.y, sh.z];
    const rainAmt = smooth(YARD_STRIKE + 2, YARD_STRIKE + 30, f);
    return (
      <>
        <FrontYard f={f} storm={storm} stormRoll={clamp(0.15 + 0.85 * storm)} flash={env} />
        <Person spec={RANGER} position={YARD.hero} rotationY={HERO_ROT} t={f / 30} age={AGE70}
          pose={h.pose} look={h.look} expr2={h.expr} faceFx={{ soot: h.soot }}
          scorch={yardScorch(f)} scorchHot={f >= YARD_STRIKE ? Math.exp(-(f - YARD_STRIKE) / 8) : 0} fill={0.45} />
        {/* a soft warm fill from the camera side on his face (keeps the apricot skin once the sun is gone); short reach */}
        <pointLight position={[YARD.hero[0] + 0.6, 1.6, YARD.hero[2] + 1.15]} color="#ffe4c4" intensity={0.4 + 2.2 * storm} distance={2.6} decay={2} />
        {/* the bolt on the transformer, then a spark arc from the transformer to his right shoulder */}
        <Bolt from={[-9, 62, -38]} to={YARD.strikePoint} at={YARD_STRIKE} seed={88} branches={2} detail={10} light={500} lightAt={[-2.2, 7.4, -0.6]} />
        <Bolt from={YARD.strikePoint} to={shoulder} at={YARD_STRIKE + 1} seed={7} branches={1} width={2.2} glow={18} light={60} lightAt={[shoulder[0] - 0.4, shoulder[1] + 0.6, shoulder[2] + 0.4]} />
        <Sparks position={YARD.transformer} start={YARD_STRIKE} count={70} speed={4.5} />
        <Sparks position={shoulder} start={YARD_STRIKE + 1} count={40} speed={2.2} life={0.5} scale={0.6} />
        <Smoke position={[YARD.transformer[0], YARD.transformer[1] + 0.3, YARD.transformer[2]]} start={YARD_STRIKE + 1} duration={3} glow={0.5} loop />
        <Smoke position={[hatTop.x, hatTop.y, hatTop.z]} start={YARD_STRIKE + 1} duration={1.2} size={[0.06, 0.35]} count={14} />
        {rainAmt > 0 ? <Rain tint="day" amount={0.55 * rainAmt} flash={env} /> : null}
      </>
    );
  },
};

export function shots4(): Shot[] { return [yardShot]; }
