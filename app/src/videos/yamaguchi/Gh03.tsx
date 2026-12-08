// Glitch History 03 "Yamaguchi" — the whole video: hook (shotsA), Hiroshima (shotsB), train + Nagasaki (shotsC),
// rhyme + name reveal + the two real photos (shotsA_end), the global date label (overlays.tsx) and the voice.
// Captions are a separate transparent composition (Gh03Captions) and burned in for the preview.
import React from "react";
import { AbsoluteFill, Audio, staticFile } from "remotion";
import { Shots, Shot } from "../../engine/Stage";
import { shotsAHook } from "./shotsA";
import { shotsAEnd } from "./shotsA_end";
import { shotsBShots } from "./shotsB";
import { shotsCShots } from "./shotsC";
import { YamaOverlays } from "./overlays";
import { YamaCaptions } from "./Captions";
import { TOTAL } from "./timeline";

export const GH03_FRAMES = TOTAL;
export const CAM_SMOOTH = 12;               // every shot's camera is time-smoothed (engine camera.ts cameraSmooth)
export const GH03_SHOTS: Shot[] = [...shotsAHook(), ...shotsBShots(), ...shotsCShots(), ...shotsAEnd()]
  .map((s) => ({ ...s, smooth: s.smooth ?? CAM_SMOOTH }));

GH03_SHOTS.forEach((s, i) => {
  const prev = i ? GH03_SHOTS[i - 1].to : 0;
  if (s.from !== prev || s.to <= s.from) throw new Error(`Gh03: shot ${s.id} [${s.from}, ${s.to}) does not follow ${i ? GH03_SHOTS[i - 1].id : "the start"} (${prev})`);
});
if (GH03_SHOTS[GH03_SHOTS.length - 1].to !== TOTAL) throw new Error(`Gh03: last shot ends at ${GH03_SHOTS[GH03_SHOTS.length - 1].to}, not ${TOTAL}`);

export const Gh03: React.FC<{ captions?: boolean; voice?: boolean }> = ({ captions = false, voice = true }) => (
  <AbsoluteFill style={{ background: "#000" }}>
    <Shots shots={GH03_SHOTS} overlay={() => (<>
      <YamaOverlays />
      {captions ? <YamaCaptions /> : null}
    </>)} />
    {voice ? <Audio src={staticFile("audio/yamaguchi/voice.wav")} /> : null}
  </AbsoluteFill>
);
export const Gh03Captions: React.FC = () => <YamaCaptions />;
