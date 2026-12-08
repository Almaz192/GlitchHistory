// Glitch History captions (own calmer style, not Generations'): Montserrat ExtraBold 64, white, thin black stroke, soft
// dark shadow, a quick fade + tiny rise instead of a pop. Groups/timings from tools/captions/make_captions.py
// (manual grouping videos/01-onoda/captions/groups.txt). Hidden from the name reveal on (the series rule: the name is
// shown only by the unlock animation). Transparent composition -> PNG sequence -> alpha .mov overlay.
import React, { useEffect, useState } from "react";
import { AbsoluteFill, continueRender, delayRender, staticFile, useCurrentFrame } from "remotion";
import CAPS from "../../../../videos/01-onoda/captions/captions.json";
import { SEG } from "./timeline";

const FAMILY = "GhCaption";
let loaded: Promise<void> | null = null;
const loadFont = () => loaded ??= new FontFace(FAMILY, `url(${staticFile("fonts/Montserrat-Variable.ttf")})`, { weight: "100 900" })
  .load().then((f) => { (document.fonts as unknown as { add: (x: FontFace) => void }).add(f); });

export const GH_CAPTION = { size: 64, centerY: 1460, stroke: 3, weight: 800 };
const SHADOW = "0px 3px 6px rgba(0,0,0,0.9), 2px 5px 14px rgba(0,0,0,0.75), 0px 0px 3px rgba(0,0,0,0.8)";
type Groups = { groups: { text: string; f0: number; f1: number }[] };
const GROUPS = (CAPS as Groups).groups.filter((g) => g.f0 < SEG.name);

export const OnodaCaptions: React.FC = () => {
  const f = useCurrentFrame();
  const [ready, setReady] = useState(false);
  const [handle] = useState(() => delayRender("caption font"));
  useEffect(() => { loadFont().then(() => { setReady(true); continueRender(handle); }); }, [handle]);
  if (!ready) return null;
  const g = GROUPS.find((x) => f >= x.f0 && f < Math.min(x.f1, SEG.name));
  if (!g) return null;
  const t = f - g.f0, a = [0.35, 0.75, 1][t] ?? 1, rise = [6, 2, 0][t] ?? 0;
  const { size, centerY, stroke, weight } = GH_CAPTION;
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
