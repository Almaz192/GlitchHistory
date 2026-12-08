// Glitch History 01 "Onoda" — the whole video: shots 1-2 (shots12), 3-4 (shots34), 5 + name reveal + photo card
// (shots5), the global overlays (big year label, shot-4 line; the days counter was removed 2026-11-29) and the voice. Captions are a separate transparent
// composition (Gh01Captions); sound is mixed outside (the voice here is for previews).
import React from "react";
import { AbsoluteFill, Audio, staticFile } from "remotion";
import { Shots, Shot } from "../../engine/Stage";
import { shots12Shots } from "./shots12";
import { shots34Shots } from "./shots34";
import { shots5Shots } from "./shots5";
import { OnodaOverlays } from "./overlays";
import { OnodaCaptions } from "./Captions";
import { TOTAL } from "./timeline";

export const GH01_FRAMES = TOTAL;
export const GH01_SHOTS: Shot[] = [...shots12Shots(), ...shots34Shots(), ...shots5Shots()];

// the table must tile [0, TOTAL) without gaps or overlaps
GH01_SHOTS.forEach((s, i) => {
  const prev = i ? GH01_SHOTS[i - 1].to : 0;
  if (s.from !== prev || s.to <= s.from) throw new Error(`Gh01: shot ${s.id} [${s.from}, ${s.to}) does not follow ${i ? GH01_SHOTS[i - 1].id : "the start"} (${prev})`);
});
if (GH01_SHOTS[GH01_SHOTS.length - 1].to !== TOTAL) throw new Error(`Gh01: last shot ends at ${GH01_SHOTS[GH01_SHOTS.length - 1].to}, not ${TOTAL}`);

export const Gh01: React.FC<{ captions?: boolean; voice?: boolean }> = ({ captions = false, voice = true }) => (
  <AbsoluteFill style={{ background: "#000" }}>
    <Shots shots={GH01_SHOTS} overlay={() => (<>
      <OnodaOverlays />
      {captions ? <OnodaCaptions /> : null}
    </>)} />
    {voice ? <Audio src={staticFile("audio/onoda/voice.wav")} /> : null}
  </AbsoluteFill>
);

export const Gh01Captions: React.FC = () => <OnodaCaptions />;
