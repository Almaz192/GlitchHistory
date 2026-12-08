// Part C, shot 6 [SC.night]: "Wait... in 2025, the Louvre was robbed again, in just seven minutes." + black.
// Out of the red alarm frame: the 2025 night gallery, red beacons flashing (each one a light in frame), the crown in
// its lit case. Two thieves in hi-vis vests and dark helmets hurry in from the far end toward the case (faceless, no
// weapons); the camera dollies low toward the case; on "robbed again" the first one strikes the far pane with his
// gloved hand and the glass bursts toward us (shake); he reaches in, the other one keeps watch; fade to black.
import React from "react";
import { AbsoluteFill } from "remotion";
import type { Shot } from "../../engine/Stage";
import { NightGallery, NIGHT, lvGrade, pathCam } from "../../world/louvre";
import { Person } from "../../cast3d/Person";
import { THIEVES_2025 } from "../../cast3d/cast_mona";
import type { PoseDef } from "../../cast3d/rig";
import { BC, SC, ramp, lin, lerp, V3 } from "./shotsC_beats";

const [N0, N1] = SC.night;
const O = NIGHT.origin, C = NIGHT.cases[NIGHT.hero], CD = NIGHT.caseSize[2];
export const IMPACT_F = BC.robbed + 3;
const IMPACT: V3 = [C[0] + 0.25, C[1] + 0.12, C[2] - CD / 2];          // low on the far pane
const HURRY = 1.45;                                                    // walk cycle speed-up (stride follows)
const STEP = (0.78 * HURRY) / 30;                                      // metres per frame
const A_END: V3 = [C[0] + 0.3, O[1], C[2] - CD / 2 - 0.37];            // the striker stops at the far pane
const B_END: V3 = [C[0] + 0.95, O[1], C[2] - CD / 2 - 0.7];           // the lookout beside him
const ARRIVE = BC.louvre - 4;
/** distance still to walk (smooth stop over the last ~0.5 m) */
const toGo = (f: number) => {
  const d = Math.max(0, ARRIVE - f) * STEP;
  return d < 0.5 ? 0.5 * (d / 0.5) ** 2 : d - 0.25;
};

/** strike: the right mitten draws back and up, then drives into the pane */
const STRIKE_UP: PoseDef = { spine: [-4, 8, 0], head: [6, 0, 0], ikR: { hand: [-0.2, 1.12, 0.12], pole: [-0.8, 0.0, -0.4], rot: [0, 0, -60] } };
const STRIKE_HIT: PoseDef = { spine: [10, -4, 0], head: [10, 0, 0], ikR: { hand: [-0.08, 1.02, 0.4], pole: [-0.8, 0.0, -0.4], rot: [0, 0, -80] } };
const REACH_IN: PoseDef = { spine: [14, 0, 0], head: [14, 0, 0], ikR: { hand: [-0.12, 1.1, 0.42], pole: [-0.8, 0.2, -0.4], rot: [0, 0, -80] }, ikL: { hand: [0.1, 1.06, 0.36], pole: [0.8, 0.2, -0.4], rot: [0, 0, 70] } };

export const CAM_NIGHT = pathCam([
  { t: 0, pos: [C[0] + 3.0, 2.1, C[2] + 7.0], look: [C[0] - 0.5, 1.3, C[2] - 4.0], fov: 48 },
  { t: lin(BC.in2025, N0, N1), pos: [C[0] + 2.5, 2.0, C[2] + 5.2], look: [C[0] - 0.1, 1.25, C[2] - 2.6], fov: 46 },
  { t: lin(IMPACT_F - 6, N0, N1), pos: [C[0] + 2.0, 1.88, C[2] + 3.9], look: [C[0] + 0.2, 1.2, C[2] - 1.4], fov: 45 },
  { t: 1, pos: [C[0] + 1.8, 1.82, C[2] + 3.4], look: [C[0] + 0.2, 1.18, C[2] - 1.2], fov: 44 },
], N0, N1 - N0, { easeIn: false, easeOut: true });

export function nightShot(): Shot {
  return {
    id: "c6-night", from: N0, to: N1, ink: false, look: "night", bloom: 0.85, cam: CAM_NIGHT, smooth: 12,
    grade: lvGrade("night"),
    kicks: [[IMPACT_F, 2.4], [IMPACT_F + 3, 1.0]],
    dof: { blur: (f) => lerp(2, 4, ramp(f, BC.in2025, IMPACT_F)), focus: [C[0] + 0.4, 1.25, C[2] - 0.6] },
    scene: ({ f }) => {
      const t = f / 30, g = toGo(f);
      const up = ramp(f, IMPACT_F - 16, IMPACT_F - 5), hit = ramp(f, IMPACT_F - 4, IMPACT_F), reach = ramp(f, IMPACT_F + 14, IMPACT_F + 34);
      const look = Math.sin((f - IMPACT_F) * 0.12) * 50 * ramp(f, IMPACT_F - 30, IMPACT_F);
      const stop = 1 - ramp(f, ARRIVE - 8, ARRIVE);
      return (
        <>
          <NightGallery alarm={1} shatter={f < IMPACT_F ? 0 : Math.min(1, (f - IMPACT_F) / 36)} impact={IMPACT} />
          <Person spec={THIEVES_2025[0]} catchlight={0.9}
            pose={[{ pose: "walk", w: stop }, { pose: STRIKE_UP, w: up * (1 - hit), mask: "upper" }, { pose: STRIKE_HIT, w: hit * (1 - reach), mask: "upper" }, { pose: REACH_IN, w: reach, mask: "upper" }]}
            t={t * HURRY} position={[A_END[0], O[1], A_END[2] - g]} rotationY={0} />
          <Person spec={THIEVES_2025[1]} catchlight={0.9}
            pose={[{ pose: "walk", w: stop }]} t={t * HURRY + 0.4}
            position={[B_END[0], O[1], B_END[2] - g * 1.05]} rotationY={6} look={[look, 0]} />
        </>
      );
    },
    overlay: ({ f }) => {
      const red = 0.75 * (1 - ramp(f, N0, N0 + 16));
      const black = ramp(f, BC.voiceEnd + 4, N1 - 6);
      return (
        <>
          {red > 0.001 ? <AbsoluteFill style={{ background: "#ff1a10", mixBlendMode: "multiply", opacity: red }} /> : null}
          {black > 0.001 ? <AbsoluteFill style={{ background: "#000", opacity: black }} /> : null}
        </>
      );
    },
  };
}
