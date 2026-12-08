// Video 03 "Yamaguchi" — part C, shot 11a (agent C) "The second bomb hit Nagasaki, again three kilometers away,":
//   c11-harbour  (xfade) over the shipyard on the west bank of Nagasaki harbour on a clear morning, looking north up
//                the bay (the sheds and the crane below, the town on the slopes); the cloud (agent A's <Mushroom>,
//                fading in during the crossfade, never popping) rises beyond the northern hills, 3 km away; slow glide
import React from "react";
import type { Shot } from "../../engine/Stage";
import { dolly } from "../../engine/camera";
import { Mushroom } from "../../world/yama/mushroom";
import { HARBOUR, HARBOUR_GRADE, HARBOUR_MORNING, NagasakiHarbour } from "../../world/yama/nagasakiHarbour";
import { clamp, smooth } from "../../world/util";
import { CB } from "./shotsC_beats";

/** the cloud is already rising when the shot opens (the office flashed 1.5 s before), ~0.2 on "hit", ~0.55 at the end */
const C0 = CB.harbour - 2;
export const cloudT = (f: number) => 0.55 * Math.pow(clamp((f - C0) / (CB.after + 12 - C0)), 0.8);
const harbourShot: Shot = {
  id: "c11-harbour", from: CB.harbour, to: CB.after, ink: false, look: "day", grade: HARBOUR_GRADE, bloom: 0.5, xfade: 12, smooth: 12,
  cam: [{ f: CB.harbour, fov: 46, pos: dolly([-540, 80, 430], [-520, 88, 350], CB.harbour - 10, CB.after + 20), look: dolly([-175, 540, -3300], [-165, 590, -3300], CB.harbour - 10, CB.after + 20) }],
  scene: ({ f }) => {
    const t = cloudT(f);
    return (
      <>
        <NagasakiHarbour shadowTarget={[-330, 20, -300]} shadowSize={700} />
        {f >= C0 ? (
          <Mushroom t={t} scale={20} pos={HARBOUR.cloud} sunDir={HARBOUR_MORNING.sunDir} haze={HARBOUR_MORNING.haze} hazeAmt={0.3}
            opacity={smooth(C0, C0 + 12, f)} warm={1 - 0.5 * smooth(CB.hit, CB.after, f)} />
        ) : null}
      </>
    );
  },
};
export const harbourShots = (): Shot[] => [harbourShot];
