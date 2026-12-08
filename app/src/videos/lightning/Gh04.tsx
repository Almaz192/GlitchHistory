// Glitch History 04 "Struck Seven Times" — the whole video: shots of agents A/B/C/D via shots_index.ts (placeholders for
// the ones not built yet), shot 11 (the name unlock + the real NPS photo, reveal.tsx), the global year/hook labels
// (overlays.tsx) and the voice. Captions are a separate transparent composition (Gh04Captions), burned in for the preview.
import React from "react";
import { AbsoluteFill, Audio, staticFile } from "remotion";
import { Shots, Shot } from "../../engine/Stage";
import { placeholderShot } from "./placeholder";
import { nameShot } from "./reveal";
import { SHOTS_FNS } from "./shots_index";
import { Gh04Overlays } from "./overlays";
import { Gh04Captions as CaptionsLayer } from "./Captions";
import { SEG, TOTAL } from "./timeline";

export const GH04_FRAMES = TOTAL;
export const CAM_SMOOTH = 12;               // every shot's camera is time-smoothed (engine camera.ts cameraSmooth)

type SegKey = Exclude<keyof typeof SEG, "end">;
/** registry key -> the shots it must cover: [placeholder label, SEG key of its start]; it ends where the next piece starts */
const PIECES: [string, [string, SegKey][]][] = [
  ["shots1", [["1a hook", "hook"], ["1b one man hit 7x", "oneMan"]]],
  ["shots2", [["2a 1942 tower", "tower"], ["2b tower hit", "towerHit"], ["2c hit on the ground", "ground"]]],
  ["shots3", [["3a 1969 truck window", "road"], ["3b eyebrows", "cab"], ["3c cliff", "cliff"]]],
  ["shots4", [["4 1970 front yard", "yard"]]],
  ["shots5a", [["5a 1972 office, hair on fire", "office"]]],
  ["shots5b", [["5b can of water", "can"]]],
  ["shots6", [["6a 1973 cloud follows", "chase"], ["6b steps out, struck", "out"], ["6c pours the water", "pour"]]],
  ["shots7", [["7 coworkers walk away", "coworkers"]]],
  ["shots8", [["8 1976 trail", "trail"]]],
  ["shots9", [["9a 1977 pond", "pond"], ["9b the bear", "bear"]]],
  ["shots10", [["10a lightning never twice", "storm"]]],
  ["shots10b", [["10b the hat in the case", "hats"]]],
];
const COLORS = ["#26303f", "#2f3a2e", "#3a2f33", "#2d3844"];

/** the shots of one registry entry: the real file if it is wired in, else placeholders over exactly its SEG ranges */
function piece(i: number): Shot[] {
  const [key, parts] = PIECES[i];
  const fn = SHOTS_FNS[key];
  if (fn) return fn();
  const nextStart = i + 1 < PIECES.length ? SEG[PIECES[i + 1][1][0][1]] : SEG.name;
  return parts.map(([label, sk], j) => {
    const from = SEG[sk], to = j + 1 < parts.length ? SEG[parts[j + 1][1]] : nextStart;
    return placeholderShot(`ph-${key}-${sk}`, from, to, `${label}  (placeholder, ${key})`, COLORS[(i + j) % COLORS.length]);
  });
}

export const GH04_SHOTS: Shot[] = [...PIECES.flatMap((_, i) => piece(i)), nameShot()]
  .map((s) => ({ ...s, smooth: s.smooth ?? CAM_SMOOTH }));

/** names of the registry entries still using placeholders (for the QA log) */
export const GH04_MISSING = PIECES.map(([k]) => k).filter((k) => !SHOTS_FNS[k]);

GH04_SHOTS.forEach((s, i) => {
  const prev = i ? GH04_SHOTS[i - 1].to : 0;
  if (s.from !== prev || s.to <= s.from) throw new Error(`Gh04: shot ${s.id} [${s.from}, ${s.to}) does not follow ${i ? GH04_SHOTS[i - 1].id : "the start"} (${prev})`);
});
if (GH04_SHOTS[GH04_SHOTS.length - 1].to !== TOTAL) throw new Error(`Gh04: last shot ends at ${GH04_SHOTS[GH04_SHOTS.length - 1].to}, not ${TOTAL}`);

export const Gh04: React.FC<{ captions?: boolean; voice?: boolean }> = ({ captions = false, voice = true }) => (
  <AbsoluteFill style={{ background: "#000" }}>
    <Shots shots={GH04_SHOTS} overlay={() => (<>
      <Gh04Overlays />
      {captions ? <CaptionsLayer /> : null}
    </>)} />
    {voice ? <Audio src={staticFile("audio/lightning/voice.wav")} /> : null}
  </AbsoluteFill>
);
export const Gh04Captions: React.FC = () => <CaptionsLayer />;
