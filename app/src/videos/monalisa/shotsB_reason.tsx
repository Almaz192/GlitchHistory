// Video 02 v2 "Mona Lisa" — part B, scene 6 "seven months" [SEG.prison, SEG.twist) (owner: the shotsB agent).
// (v2: the interrogation / Italy / Napoleon / Leonardo beats are cut.)
//   b-prison  (xfade from the gendarmes at the door) the cell: he sits slumped on the floor; the door opens into warm
//             daylight, he lifts his head and squints, shades his eyes, gets up and walks toward the light; one slow
//             camera move; the frame ends bright but not white (part C dissolves in over 15 f)
import React from "react";
import { AbsoluteFill } from "remotion";
import type { Shot } from "../../engine/Stage";
import type { CamKey, V3 } from "../../engine/camera";
import { dolly } from "../../engine/camera";
import { Person, PersonProps } from "../../cast3d/Person";
import { THIEF_STREET } from "../../cast3d/cast_mona";
import type { PoseLayer } from "../../cast3d/rig";
import { WALK } from "../../cast3d/rig";
import type { Face } from "../../cast3d/face";
import { JBLOOM, JGRADES, JMOODS, PRISON, PrisonCell } from "../../world/journey";
import { SEG, T } from "./timeline";
import { SHADE_EYES, headOf, lerp, mix3, sitFloor, sramp } from "./shotsB_kit";

const at = T.at;

export const BR = {
  prison: SEG.prison,                // 1142
  open: at("thief") + 2,             // the cell door opens
  squint: at("served") + 4,
  stand: at("only") + 2,
  walk: at("seven") + 6,
  end: SEG.twist,                    // 1212
};
const CELL_AT: V3 = [0.22, 0, -1.5];
const SQUINT: Partial<Face> = { lidT: 0.52, lidB: 0.28, lidBC: 0.3, browY: -0.02, browTilt: 0.22, browArch: 0.2, mouthC: 0.06, mouthW: 0.5 };
const speed = WALK.speed / 30;
function prisoner(f: number): PersonProps {
  const up = sramp(f, BR.stand, BR.stand + 14);
  const head = sramp(f, BR.open + 6, BR.open + 16);
  const shade = sramp(f, BR.squint, BR.squint + 8) * (1 - sramp(f, BR.walk + 4, BR.walk + 14));
  const walking = sramp(f, BR.walk, BR.walk + 6);
  const d = Math.max(0, f - BR.walk) * speed * 0.8;
  const pos: V3 = [CELL_AT[0] + 0.03 * d, 0, CELL_AT[2] + 0.12 * up + d];
  const pose: PoseLayer[] = [
    { pose: sitFloor(0) }, { pose: "stand", w: up }, { pose: "walk", w: walking },
    { pose: SHADE_EYES, w: shade, mask: "armR" },
  ];
  return {
    spec: THIEF_STREET, position: pos, rotationY: 2, t: f / 30 + 1.4, pose, wear: 0.35, catchlight: 1.0,
    expr: [["tired", 1 - head], ["sad", 0.5 * (1 - head)], [SQUINT, head * (1 - 0.5 * walking)], ["relieved", 0.5 * walking]],
    look: [0, lerp(-22, 4, head)],
  };
}
const PHEAD = (f: number): V3 => headOf(prisoner(f));
const DOORC: V3 = [PRISON.cellDoor[0], 1.15, PRISON.cellDoor[2]];
const prisonCam: CamKey[] = [{
  f: BR.prison,
  pos: dolly([-0.66, 1.04, 0.42], [-0.72, 1.24, 1.02], BR.prison, BR.end),
  look: (f) => mix3(PHEAD(f), DOORC, 0.38 * sramp(f, BR.walk - 10, BR.end)),
  fov: 46,
}];
const prison: Shot = {
  id: "b-prison", from: BR.prison, to: BR.end, ink: false, look: "golden", cam: prisonCam, xfade: 12, smooth: 12,
  bloom: (f) => lerp(JBLOOM.cell, JBLOOM.release, sramp(f, BR.open, BR.open + 24)),
  grade: (f) => ({ from: JGRADES.cell, to: JGRADES.release, t: sramp(f, BR.open, BR.open + 24) }),
  dof: { blur: 4, focus: (f) => PHEAD(f) },
  scene: ({ f }) => (
    <>
      {/* dust 0: the cell's light-shaft volume produced NaN blocks with this camera (v1 check) */}
      <PrisonCell open={sramp(f, BR.open, BR.open + 28)} mood={JMOODS.release} dust={0} />
      <Person {...prisoner(f)} />
    </>
  ),
  overlay: ({ f }) => {
    const o = 0.5 * sramp(f, BR.end - 16, BR.end);
    return o > 0.001 ? <AbsoluteFill style={{ background: "#fff2dc", opacity: o }} /> : null;
  },
};

export const reasonShots = (): Shot[] => [prison];
