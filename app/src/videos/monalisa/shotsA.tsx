// Video 02 "The Theft That Made the Mona Lisa Famous" — part A v2, segment [0, SEG.trunk) (owner of this file, the
// shotsA_* helpers and the global overlays.tsx). Scenes 1-3 of videos/02-monalisa/shotlist_v2.md, one slow camera move
// per shot, shots joined by dissolves (xfade), camera smoothing 12 (Shot.smooth):
//   a1-hook (shotsA_hook)        the side door, he walks out toward us, her eyes under the cloth, slow push into her face
//   a2-lift (shotsA_salon)       on a step stool he lifts the painting off its four hooks (side dolly, his face)
//   a3-door / a3-worker / a3-open (shotsA_stairs)  the locked SORTIE door: rattle, panic; a plumber comes down the steps
//                                with his keys, unlocks it, nods; the thief walks out into the street light
//   a4-empty / a4-painter / a4-hooks (shotsA_salon)  visitors pass the empty spot; the painter's shock; four empty hooks
//   a5-poet / a5-picasso (shotsA_police)  gendarmes lead the poet away; the young Picasso questioned (+ photo card)
//   a6-posters (shotsA_posters)  the WANTED column through the seasons (1912), a slow crane up to the dusk roofs
// Hand-off to part B at SEG.trunk: B's first shot dissolves in (xfade 12) over the rising crane.
// Test composition GhMonaA: the full video length with this segment at its real frames + the year overlay.
// inputProps { aFrames: [n, ...] } turns frame i of a render into frame aFrames[i] (contact stills in one session).
import React from "react";
import { AbsoluteFill, Audio, Freeze, getInputProps, staticFile, useCurrentFrame } from "remotion";
import { Shots } from "../../engine/Stage";
import type { Shot } from "../../engine/Stage";
import { SEG, TOTAL } from "./timeline";
import { MonaOverlays } from "./overlays";
import { hookShot } from "./shotsA_hook";
import { liftShot, emptyShot, painterShot, hooksShot } from "./shotsA_salon";
import { doorShot, workerShot, openShot } from "./shotsA_stairs";
import { poetShot, picassoShot } from "./shotsA_police";
import { postersShot } from "./shotsA_posters";
import { testShots } from "./shotsA_test";

export function shotsAShots(): Shot[] {
  const list = [hookShot, liftShot, doorShot, workerShot, openShot, emptyShot, painterShot, hooksShot, poetShot, picassoShot, postersShot];
  list.forEach((s, i) => {
    const prev = i ? list[i - 1].to : 0;
    if (s.from !== prev || s.to <= s.from) throw new Error(`shotsA: ${s.id} [${s.from}, ${s.to}) does not follow ${prev}`);
  });
  if (list[list.length - 1].to !== SEG.trunk) throw new Error(`shotsA: ends at ${list[list.length - 1].to}, not ${SEG.trunk}`);
  return list;
}

// ================================================================ test composition
export const GH_MONA_A_FRAMES = TOTAL;
const SHOTS = shotsAShots();
const IP = getInputProps() as { aFrames?: number[]; voice?: boolean; aTest?: boolean };
const Body: React.FC = () => (IP.aTest ? <Shots shots={testShots} /> : <Shots shots={SHOTS} overlay={() => <MonaOverlays />} />);
export const GhMonaA: React.FC = () => {
  const f = useCurrentFrame();
  if (IP.aFrames?.length) {
    const F = IP.aFrames[Math.min(f, IP.aFrames.length - 1)];
    return <AbsoluteFill style={{ background: "#000" }}><Freeze frame={F}><Body /></Freeze></AbsoluteFill>;
  }
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      <Body />
      {IP.voice ? <Audio src={staticFile("audio/monalisa/voice.wav")} /> : null}
    </AbsoluteFill>
  );
};
