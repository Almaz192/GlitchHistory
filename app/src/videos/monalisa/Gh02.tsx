// Glitch History 02 "Mona Lisa" — the whole video: scenes 1-3 (shotsA), 4-6 (shotsB), 7-8 + name reveal + 2025 cliff
// (shotsC), the global year label (overlays.tsx) and the voice. Captions are a separate transparent composition
// (Gh02Captions); sound is mixed outside (the voice here is for previews).
import React from "react";
import { AbsoluteFill, Audio, staticFile } from "remotion";
import { Shots, Shot } from "../../engine/Stage";
import { shotsAShots } from "./shotsA";
import { shotsBShots } from "./shotsB";
import { shotsCShots } from "./shotsC";
import { MonaOverlays } from "./overlays";
import { MonaCaptions } from "./Captions";
import { TOTAL } from "./timeline";

export const GH02_FRAMES = TOTAL;
// v2 (owner 2026-11-30: "the camera is not smooth, mechanical"): every shot's camera is time-smoothed (engine
// camera.ts cameraSmooth, Gaussian sigma in frames) unless the shot sets its own `smooth` (0 = raw keys).
export const CAM_SMOOTH = 12;
export const GH02_SHOTS: Shot[] = [...shotsAShots(), ...shotsBShots(), ...shotsCShots()]
  .map((s) => ({ ...s, smooth: s.smooth ?? CAM_SMOOTH }));

// the table must tile [0, TOTAL) without gaps or overlaps
GH02_SHOTS.forEach((s, i) => {
  const prev = i ? GH02_SHOTS[i - 1].to : 0;
  if (s.from !== prev || s.to <= s.from) throw new Error(`Gh02: shot ${s.id} [${s.from}, ${s.to}) does not follow ${i ? GH02_SHOTS[i - 1].id : "the start"} (${prev})`);
});
if (GH02_SHOTS[GH02_SHOTS.length - 1].to !== TOTAL) throw new Error(`Gh02: last shot ends at ${GH02_SHOTS[GH02_SHOTS.length - 1].to}, not ${TOTAL}`);

export const Gh02: React.FC<{ captions?: boolean; voice?: boolean }> = ({ captions = false, voice = true }) => (
  <AbsoluteFill style={{ background: "#000" }}>
    <Shots shots={GH02_SHOTS} overlay={() => (<>
      <MonaOverlays />
      {captions ? <MonaCaptions /> : null}
    </>)} />
    {voice ? <Audio src={staticFile("audio/monalisa/voice.wav")} /> : null}
  </AbsoluteFill>
);

export const Gh02Captions: React.FC = () => <MonaCaptions />;
