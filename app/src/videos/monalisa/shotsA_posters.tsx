// Part A, scene 3 end, v2: a6-posters [PICASSO_END, SEG.trunk) — one slow continuous crane on a Paris street (the
// "attic street" of world/louvre roofs.tsx): a Morris column covered with WANTED posters of the painting while the
// seasons race by (leaves fall, snow - the year flips to 1912 - spring; the posters yellow), then the camera rises up
// the façade toward the roofs as dusk falls. Part B's first shot dissolves in over the last frames (xfade 12): no dark.
import React from "react";
import type { Shot } from "../../engine/Stage";
import type { V3 } from "../../engine/camera";
import { ParisRoofs, ATTIC, MorrisColumn, PlaneTrees, FallenLeaves, Snowfall, seasonMood, seasonAmounts, PARIS_DUSK, LV_GRADES } from "../../world/louvre";
import { SNOW } from "../../world/louvre/kit";
import { WorldLights } from "../../world/lights";
import { blendMood, lerpGrade } from "../../world/moods";
import { SEG, T } from "./timeline";
import { YEAR_1912 } from "./overlays";
import { PICASSO_END } from "./shotsA_police";
import { CamOut, CamRange, keyCam, mix, mono, nrm, ramp, smooth } from "./shotsA_kit";

const at = T.at;

// ================================================================ beats
export const S6 = {
  start: PICASSO_END,
  winter: YEAR_1912,               // snow, the year flips to 1912
  rise: at("years#1") + 12,        // the crane rises (slowly) up the façade, dusk falls
  end: SEG.trunk,
};

// ================================================================ the street (attic street: rows at z = 84 and 96)
const COL: V3 = [-2.3, 0, 91.4];
const W = ATTIC.window;
/** season value 0 summer .. 2 winter .. 3 spring */
const seasonAt = mono([[S6.start + 6, 0], [S6.winter - 2, 2.0], [S6.winter + 6, 2.1], [S6.rise + 14, 3.0]]);
/** dusk amount (the rise ends at dusk) */
const duskAt = (f: number) => ramp(f, S6.rise - 6, S6.end + 12);
const TREES = [{ at: [-11.5, 0, 93.6] as V3, yaw: 0.6, s: 1.0 }, { at: [7.5, 0, 93.8] as V3, yaw: 2.1, s: 0.95 }, { at: [17.5, 0, 86.4] as V3, yaw: 4.0, s: 1.05 }];
const LEAVES = [{ x: [-14, 12] as [number, number], z: [86.5, 95.5] as [number, number], y: 0, n: 1400 }];

// ================================================================ camera: one slow crane
const camA6 = keyCam([
  { f: S6.start, pos: [1.4, 1.9, 85.6], look: [-2.3, 2.45, 91.4], fov: 48 },
  { f: S6.rise, pos: [-0.4, 3.2, 85.9], look: [-2.1, 4.2, 92.4], fov: 48 },
  { f: S6.end + 12, pos: [-1.2, 8.6, 86.4], look: [-1.0, 19.6, 95.6], fov: 48 },
], { free0: true, free1: true });
export const postersCam = (f: number): CamOut => camA6(f);

// ================================================================ the shot
const Seasons: React.FC<{ f: number; cam: CamOut }> = ({ f, cam }) => {
  const s = seasonAt(f), a = seasonAmounts(s), dk = duskAt(f);
  SNOW.uSnow.value = a.snow;            // render-time: the shared snow-cover amount (roofs, road, column)
  const m0 = blendMood(seasonMood(s), PARIS_DUSK, dk);
  // a high sun into the narrow street by day, the low dusk sun raking the façade at the end
  const sd = nrm(mix(nrm([0.38, 0.86, -0.34]), PARIS_DUSK.sunDir, dk));
  const mood = { ...m0, sunDir: sd, lightDir: sd };
  const high = smooth(3, 12, cam.pos[1]);
  return (
    <>
      <WorldLights mood={mood} target={high > 0.5 ? [W[0], W[1] - 6, W[2]] : [COL[0], 0, COL[2] - 1]} shadowSize={12 + 28 * high} shadowMap={4096} />
      <ParisRoofs tod={dk} window={1} lamp={0} lights={false} />
      <MorrisColumn at={COL} yaw={Math.PI + 0.35} age={Math.min(0.95, s / 3)} />
      <PlaneTrees spots={TREES} season={s} />
      <FallenLeaves amount={a.leaves} areas={LEAVES} />
      <Snowfall amount={a.snow * 0.9} box={[24, 16, 24]} />
    </>
  );
};
export const postersShot: Shot = {
  id: "a6-posters", from: S6.start, to: S6.end, xfade: 12, smooth: 12, ink: false, look: "day", bloom: 0.5,
  cam: [{ f: S6.start, pos: (f) => camA6(f).pos, look: (f) => camA6(f).look, fov: (f) => camA6(f).fov }],
  grade: (f) => lerpGrade(lerpGrade(LV_GRADES.street, LV_GRADES.winter, seasonAmounts(seasonAt(f)).winter), LV_GRADES.dusk, duskAt(f)),
  dof: { blur: (f) => 4 * (1 - ramp(f, S6.rise, S6.rise + 20)), focus: (f) => camA6(f).look },
  scene: ({ f, cam }) => (
    <>
      <CamRange near={0.05} far={1800} />
      <Seasons f={f} cam={cam} />
    </>
  ),
};
