// Glitch History 02 "Mona Lisa" captions — the channel style from Onoda: Montserrat ExtraBold 64, warm white, thin black
// stroke, soft dark shadow, a quick fade + tiny rise. Groups/timings: tools/captions/make_captions.py with the manual
// grouping videos/02-monalisa/captions/groups.txt. Hidden while the name unlocks ("His name was Vincenzo Peruggia":
// the series rule — the name is shown only by the unlock animation); back for the call to action and the 2025 cliff.
import React, { useEffect, useState } from "react";
import { AbsoluteFill, continueRender, delayRender, staticFile, useCurrentFrame } from "remotion";
import CAPS from "../../../../videos/02-monalisa/captions/captions.json";
import { REVEAL_TIMES } from "./reveal";

const FAMILY = "GhCaption";
let loaded: Promise<void> | null = null;
const loadFont = () => loaded ??= new FontFace(FAMILY, `url(${staticFile("fonts/Montserrat-Variable.ttf")})`, { weight: "100 900" })
  .load().then((f) => { (document.fonts as unknown as { add: (x: FontFace) => void }).add(f); });

const CAP = { size: 64, centerY: 1460, stroke: 3, weight: 800 };
const SHADOW = "0px 3px 6px rgba(0,0,0,0.9), 2px 5px 14px rgba(0,0,0,0.75), 0px 0px 3px rgba(0,0,0,0.8)";
type Group = { text: string; f0: number; f1: number };
const HIDE0 = REVEAL_TIMES.R0 - 2, HIDE1 = REVEAL_TIMES.CARD0;   // the unlock: "His name was" … "Peruggia"
const GROUPS = (CAPS as { groups: Group[] }).groups.filter((g) => g.f1 <= HIDE0 || g.f0 >= HIDE1);

export const MonaCaptions: React.FC = () => {
  const f = useCurrentFrame();
  const [ready, setReady] = useState(false);
  const [handle] = useState(() => delayRender("caption font"));
  useEffect(() => { loadFont().then(() => { setReady(true); continueRender(handle); }); }, [handle]);
  if (!ready) return null;
  if (f >= HIDE0 && f < HIDE1) return null;
  const g = GROUPS.find((x) => f >= x.f0 && f < x.f1);
  if (!g) return null;
  const t = f - g.f0, a = [0.35, 0.75, 1][t] ?? 1, rise = [6, 2, 0][t] ?? 0;
  const { size, centerY, stroke, weight } = CAP;
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <div style={{
        position: "absolute", left: 0, right: 0, top: centerY - size * 0.62 + rise, textAlign: "center", whiteSpace: "nowrap",
        opacity: a, fontFamily: FAMILY, fontWeight: weight, fontSize: size, lineHeight: 1.2, color: "#fbf7ef",
        WebkitTextStroke: `${stroke * 2}px #0b0906`, paintOrder: "stroke fill", textShadow: SHADOW,
      }}>{g.text}</div>
    </AbsoluteFill>
  );
};
