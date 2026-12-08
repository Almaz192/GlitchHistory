// Video 02 "Mona Lisa" v2, part C [SEG.twist, TOTAL): scene 7 (twist), 8 (name + reveal.tsx), 8b (2025).
// Owner of this file and shotsC_*.ts(x) + reveal.tsx: the part-C builder. Shots (shotsC_beats.ts SC), all smooth: 12,
// joined by dissolves (xfade 12-15) except the alarm cut into 2025:
//   c1-salon1910  dissolve from B's prison-door light: the 1910 salon under its skylight, visitors walk past, one yawns
//   c2-news       one slow glide over the Paris roofs, a flock of newspapers; two front pages settle in front of us
//   c4-back       (v1, liked) it hangs on its hooks again: officials, press photographers' flash lamps, gasping crowd
//   c5-morph      facing the crowd from the painting's side: 1914 visitors pop into today's tourists with phones
//   c5-glass      slow push to the glass: the 1911 thief in the reflection; the name unlocks, the 1909 police photo
//                 card; the alarm turns the frame red in the pause after "subscribe"
//   c6-night      (v1, liked) 2025 night gallery: two thieves in hi-vis vests, the crown case glass shatters, black
// Years are drawn by shotsA's overlays.tsx. Test composition: GhMonaC (full TOTAL length, only this segment drawn).
// Stills: videos/02-monalisa/stills/v2C_<frame>.png.
import React from "react";
import { Shots } from "../../engine/Stage";
import type { Shot } from "../../engine/Stage";
import { SEG, TOTAL } from "./timeline";
import { salonShot } from "./shotsC_salon";
import { newsShot } from "./shotsC_news";
import { backShot } from "./shotsC_back";
import { morphShot, glassShot } from "./shotsC_today";
import { nightShot } from "./shotsC_night";

export function shotsCShots(): Shot[] {
  const shots: Shot[] = [
    salonShot(),
    newsShot(),
    backShot(),
    morphShot(),
    glassShot(),
    nightShot(),
  ];
  // the table must tile [SEG.twist, TOTAL) exactly
  shots.forEach((s, i) => {
    const prev = i ? shots[i - 1].to : SEG.twist;
    if (s.from !== prev || s.to <= s.from) throw new Error(`shotsC: shot ${s.id} [${s.from}, ${s.to}) does not follow ${prev}`);
  });
  if (shots[shots.length - 1].to !== TOTAL) throw new Error(`shotsC: last shot ends at ${shots[shots.length - 1].to}, not ${TOTAL}`);
  return shots;
}

export const GH_MONA_C_FRAMES = TOTAL;
const SHOTS_C = shotsCShots();
/** test composition: the whole video length, only part C drawn (black before it) */
export const GhMonaC: React.FC = () => <Shots shots={SHOTS_C} />;
