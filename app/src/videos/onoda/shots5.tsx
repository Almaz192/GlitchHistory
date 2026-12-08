// Video 01 "Onoda", segment [SEG.lastOrder, TOTAL): shot 5 "the last order" + the rise into the night sky + the name
// unlock + the real photo card. One continuous shot (no cuts). Owner of this file: the shot-5 builder.
//   "So they found that commander"  - out of the dark leaves, behind the old soldier walking up the trail to the lamp
//   "an old man now selling books"   - round his shoulder onto the old commander (coat, old cap, book in the pocket)
//   "and he flew to the jungle"      - rifle to his side, salute; the old man nods
//   "to give one last order"         - the folded paper comes up and opens
//   "stop fighting"                  - he reads it (lips move); slow circle round the two men
//   "the soldier finally laid down his rifle" - he squats and lays it down; tilt down to it (counter freezes on "rifle")
//   "One promise kept him ..."       - riseCam: straight up through the canopy into the starry sky, island below
//   "His name was Hiroo Onoda."      - reveal.tsx (unlock), then the 1944 photo card until TOTAL (no fade to black)
// Test composition: GhOnoda5 (full TOTAL length, only this segment drawn). Stills tag "s5".
import React from "react";
import { AbsoluteFill } from "remotion";
import { cameraAt } from "../../engine/camera";
import { Shots } from "../../engine/Stage";
import type { Shot } from "../../engine/Stage";
import { diveMix } from "../../world/paths";
import { lampGrade } from "../../world/nightClearing";
import { MOOD_BLOOM } from "../../world/moods";
import { SEG, TOTAL } from "./timeline";
import { CAM5, focus5 } from "./shots5_cam";
import { Cast5 } from "./shots5_cast";
import { Glade5, GLADE5, LampFill, MoonFill } from "./shots5_glade";
import { EndOverlay } from "./reveal";
import { Ground5 } from "./shots5_ground";
import { RISE0 } from "./shots5_cam";
import { B5, ramp } from "./shots5_beats";

export function shots5Shots(): Shot[] {
  const camAt = (f: number) => cameraAt(CAM5, f);
  const low = (f: number) => diveMix(camAt(f).pos[1], GLADE5.center[1], 8, 3);   // 1 on the ground .. 0 above ~8 m
  return [{
    id: "s5-last-order", from: SEG.lastOrder, to: TOTAL, ink: false, look: "night", cam: CAM5,
    bloom: MOOD_BLOOM.night,
    grade: (f) => lampGrade(camAt(f).pos),
    dof: { blur: (f) => (4 + 2.5 * (1 - ramp(f, B5.oldMan - 6, B5.books))) * low(f) * (1 - ramp(f, RISE0 - 12, RISE0 + 6)), focus: focus5 },   // crisp ground for the rise
    scene: ({ f }) => (
      <>
        <Glade5 />
        <Ground5 />
        <MoonFill intensity={0.55 * (1 - ramp(f, B5.oldMan - 4, B5.books + 4))} target={camAt(f).look} from={[camAt(f).pos[0] + 1.5, camAt(f).pos[1] + 6, camAt(f).pos[2] + 4]} />
        <MoonFill intensity={3.2 * ramp(f, B5.rifle, B5.one + 20)} target={GLADE5.center} from={[GLADE5.center[0] + 3, GLADE5.center[1] + 30, GLADE5.center[2] + 6]} />
        <LampFill intensity={3.4 * ramp(f, B5.oldMan - 20, B5.oldMan + 10)} />
        {camAt(f).pos[1] - GLADE5.center[1] < 60 ? <Cast5 f={f} /> : null}
      </>
    ),
    // opens from the near-black of the end of shot 4 (its last frames turn off the fire into the dark jungle)
    overlay: ({ f, lf }) => (<>
      {lf < 14 ? <AbsoluteFill style={{ background: "#040a07", opacity: 0.6 * (1 - ramp(lf, 0, 13)) }} /> : null}
      <EndOverlay f={f} />
    </>),
  }];
}

export const GH_ONODA5_FRAMES = TOTAL;
const SHOTS5 = shots5Shots();
/** test composition: the whole video length, only shot 5 drawn (black before it) */
export const GhOnoda5: React.FC = () => <Shots shots={SHOTS5} />;
