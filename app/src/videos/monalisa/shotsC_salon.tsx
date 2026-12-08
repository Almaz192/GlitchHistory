// Part C, shot 1 [SC.salon] (v2): "Before the theft, most visitors walked right past it,"
// Dissolve out of B's warm prison-door light into the 1910 Salon Carré under its skylight (light shafts): one slow
// crane down onto the north wall, where the small Mona Lisa hangs among big canvases. Visitors walk past it toward
// the camera: a man in a bowler YAWNS right in front of it, the lady behind him looks up at a big canvas instead.
// Dissolves into the newspapers over the roofs.
import React from "react";
import type { Shot } from "../../engine/Stage";
import { SalonCarre, SALON, lvGrade, pathCam } from "../../world/louvre";
import { Person } from "../../cast3d/Person";
import { MONA_POSES } from "../../cast3d/poses_mona";
import { MONA_EXPRS } from "../../cast3d/cast_mona";
import { Crowd, CrowdMember, person1911 } from "../../cast3d/crowd";
import type { PersonSpec } from "../../cast3d/spec";
import type { PoseDef } from "../../cast3d/rig";
import { BC, SC, ramp, bump, V3 } from "./shotsC_beats";

const Y = SALON.y;
const [S0, S1] = SC.salon;
const SPEED = 0.78 / 30;                  // rig WALK.speed per frame (feet do not slide)

// ---------------------------------------------------------------- people
const spec1911 = (seed: number, want: "m" | "w"): PersonSpec => {
  for (let s = seed; s < seed + 200; s++) { const p = person1911(s); if ((p.spec.id[0] === "w") === (want === "w")) return p.spec; }
  return person1911(seed).spec;
};
const YAWNER: PersonSpec = { ...spec1911(14, "m"), beard: undefined, hat: { kind: "bowler", color: "#2a2622", band: "#151311" }, face: { moustache: "brush", stubble: 0.1, eyeScale: 1.0 } };
const LADY: PersonSpec = spec1911(31, "w");
const THIRD: PersonSpec = { ...spec1911(57, "m"), beard: undefined, hat: { kind: "boater", color: "#d9c79a", band: "#2a2a2a" } };

/** yawn: eyes squeezed shut, brows up, mouth wide open */
const YAWN = { shut: 0.92, shutC: 0.55, browY: 0.08, browTilt: -0.3, browArch: 0.6, mouthO: 1.7, mouthW: 0.75, mouthC: -0.05 };
/** the head tips back while yawning */
const YAWN_ARM: PoseDef = { head: [-12, 0, 0], neck: [-5, 0, 0] };
const WALK_Z = -14.55;
/** x of a walker heading +x along the north wall, at x = xAt on frame fAt */
const walkX = (f: number, xAt: number, fAt: number) => xAt + SPEED * (f - fAt);
const YAWN0 = BC.walked - 6, YAWN1 = BC.past + 4;

const BG: CrowdMember[] = (() => {
  // a few far visitors: by the banquette, at the east wall, coming in from the gallery
  const spots: [number, number, number, boolean][] = [[6.2, -9.6, 40, false], [7.0, -8.4, 150, false], [12.8, -12.6, -30, false], [4.0, -12.8, 20, false], [14.2, -10.4, -100, true], [3.4, -9.2, 80, false], [11.6, -7.4, -160, true]];
  return spots.map(([x, z, yaw, walk], i) => {
    const g = person1911(300 + i * 7);
    const vel: V3 | undefined = walk ? [Math.sin((yaw * Math.PI) / 180) * 0.78, 0, Math.cos((yaw * Math.PI) / 180) * 0.78] : undefined;
    return { spec: g.spec, pos: [x, Y, z] as V3, yaw, act: walk ? "walk" : g.act === "parasol" ? "handsBack" : g.act, phase: (i * 0.37) % 1, vel };
  });
})();

// ---------------------------------------------------------------- camera
const MONA: V3 = [SALON.mona[0], SALON.mona[1], SALON.z0];
export const CAM_SALON = pathCam([
  { t: 0, pos: [13.0, Y + 3.2, -11.6], look: [9.2, Y + 2.3, -15.6], fov: 50 },
  { t: 1, pos: [13.7, Y + 1.5, -13.3], look: [8.5, Y + 1.65, -15.5], fov: 44 },
], S0, S1 - S0, { easeIn: false, easeOut: false });

// ---------------------------------------------------------------- the shot
export function salonShot(): Shot {
  return {
    id: "c1-salon1910", from: S0, to: S1, ink: false, look: "interior", bloom: 0.6, cam: CAM_SALON, xfade: 15, smooth: 12,
    grade: lvGrade("salon"),
    dof: { blur: (f) => 4.5 * ramp(f, S0 + 15, S0 + 50), focus: (f) => [walkX(f, MONA[0] + 0.5, BC.past - 6), Y + 1.3, WALK_Z] },
    scene: ({ f }) => {
      const t = f / 30;
      const yx = walkX(f, MONA[0] + 0.5, BC.past - 6);            // the yawner is right in front of it on "right past"
      const lx = yx - 1.3, tx = yx - 2.5;
      const yawn = bump(f, YAWN0, YAWN0 + 7, YAWN1 - 6, YAWN1 + 4);
      const lookUp = ramp(f, BC.visitors - 6, BC.visitors + 8);
      const look3 = ramp(f, BC.walked, BC.walked + 12);
      return (
        <>
          <SalonCarre era={0} mona="wall" glassBox={1} shafts={1} />
          <Person spec={YAWNER} pose={["walk", { pose: YAWN_ARM, w: yawn, mask: "head" }]} t={t}
            position={[yx, Y, WALK_Z]} rotationY={90} expr={[[MONA_EXPRS.bored, 1 - yawn], [YAWN, yawn]]} look={[-6 * (1 - yawn), 0]} />
          <Person spec={LADY} pose="walk" t={t + 0.4} position={[lx, Y, WALK_Z - 0.33]} rotationY={90}
            expr={[[MONA_EXPRS.bored, 1 - lookUp], [MONA_EXPRS.amazed, lookUp]]} look={[18 * lookUp, 26 * lookUp]} />
          <Person spec={THIRD} pose={["walk", { pose: MONA_POSES.handsBack, mask: "arms" }]} t={t + 0.7} position={[tx, Y, WALK_Z + 0.4]} rotationY={90}
            expr={[[MONA_EXPRS.bored, 1 - look3], [MONA_EXPRS.amazed, look3]]} look={[30 * look3, 22 * look3]} />
          <Crowd members={BG} t={t} cams={[[11, Y + 1.6, -11.8]]} />
        </>
      );
    },
  };
}
