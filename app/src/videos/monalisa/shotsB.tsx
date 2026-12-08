// Video 02 "Mona Lisa" v2 — part B: scenes 4-6, segment [SEG.trunk, SEG.twist) (owner: the shotsB agent; helpers in
// shotsB_*.ts(x)). Storyboard rows 4-6 (videos/02-monalisa/shotlist_v2.md); v2 camera rules: one slow move per shot,
// engine smooth 12, dissolves between shots.
//   4 the trunk     (shotsB_attic)   dusk roofs -> the lit attic window -> (through the glass) the room, the trunk, the
//                                    false bottom, the Mona Lisa, his candle-lit smile
//   5 the trap      (shotsB_trip)    1913 train compartment, the Alps passing; Florence through the hotel window (painted
//                                    2.5D layers); dealer + director with the magnifier; evening: feet under the door,
//                                    the door shudders with the knocks, he jolts up; the door opens on two gendarmes
//   6 seven months  (shotsB_reason)  the cell: the door opens into warm light, he squints and walks out (bright, not white)
// Hand-offs: the first shot dissolves in from part A (xfade 12); part C dissolves in from the prison light (xfade 15).
// Every beat is anchored to words (timeline.ts T.at). No years are drawn here (shotsA overlays).
import React from "react";
import { AbsoluteFill, Audio, staticFile, useCurrentFrame } from "remotion";
import { Shots } from "../../engine/Stage";
import type { Shot } from "../../engine/Stage";
import { SEG, TOTAL } from "./timeline";
import { atticShots } from "./shotsB_attic";
import { tripShots } from "./shotsB_trip";
import { reasonShots } from "./shotsB_reason";

let CACHE: Shot[] | null = null;
/** the part-B shot table, tiling [SEG.trunk, SEG.twist) exactly (built on first use: the Alps read their terrain) */
export function shotsBShots(): Shot[] {
  if (CACHE) return CACHE;
  const list = [...atticShots(), ...tripShots(), ...reasonShots()];
  list.forEach((s, i) => {
    const prev = i ? list[i - 1].to : SEG.trunk;
    if (s.from !== prev || s.to <= s.from) throw new Error(`shotsB: ${s.id} [${s.from}, ${s.to}) does not follow ${i ? list[i - 1].id : "SEG.trunk"} (${prev})`);
  });
  if (list[list.length - 1].to !== SEG.twist) throw new Error(`shotsB: ends at ${list[list.length - 1].to}, not SEG.twist ${SEG.twist}`);
  CACHE = list;
  return list;
}

// ================================================================ test composition: full length, part B at its real frames
export const GH_MONA_B_FRAMES = TOTAL;
export const GhMonaB: React.FC = () => {
  const shots = shotsBShots();
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      {f >= SEG.trunk && f < SEG.twist ? <Shots shots={shots} /> : null}
      <Audio src={staticFile("audio/monalisa/voice.wav")} />
    </AbsoluteFill>
  );
};
