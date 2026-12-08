// Glitch History 04 "Struck Seven Times": the global on-screen overlay (DOM, on top of every shot): the hook number
// "1 in 15,000" big at the top while the narrator says "one in fifteen thousand" (it rises in softly at "fifteen", gone
// just after the "one man" cut), then the YEAR labels top-centre in the channel style (DM Serif Display, no
// letter-spacing, soft dark shadow) exactly as in GH03: 1942 / 1969 / 1970 / 1972 / 1973 / 1976 / 1977. Labels fade
// (with a small rise) in and out, neighbours cross-fade, never a pop. No label in 1a/1b, 7, 10, 11.
// Pure functions of the frame; the font holds the render (delayRender) until it is loaded.
import React, { useEffect, useState } from "react";
import { AbsoluteFill, cancelRender, continueRender, delayRender, staticFile, useCurrentFrame } from "remotion";
import { SEG, W } from "./timeline";

// ================================================================ font
export const GH04_OV_FONT = "GH04 DM Serif Display";
let fontReady = false;
let fontLoading: Promise<void> | null = null;
function loadFont(): Promise<void> {
  if (!fontLoading) {
    const face = new FontFace(GH04_OV_FONT, `url(${staticFile("fonts/DMSerifDisplay-Regular.ttf")})`);
    fontLoading = face.load().then((f) => { (document.fonts as unknown as Set<FontFace>).add(f); fontReady = true; });
  }
  return fontLoading;
}
function useFont() {
  const [ok, setOk] = useState(fontReady);
  const [handle] = useState(() => (fontReady ? null : delayRender("gh04 overlay font")));
  useEffect(() => {
    if (ok) return;
    loadFont().then(() => { setOk(true); if (handle !== null) continueRender(handle); }).catch((e) => cancelRender(e));
  }, [ok, handle]);
  return ok;
}

// ================================================================ the labels (absolute frames)
const IN = 9, OUT = 9;                                  // fade lengths (frames)
type Label = { text: string; a: number; b: number; size: number; hold: boolean };
/** hold = the next label follows right away: cross-fade (fade out starts at b); else fade out ENDS at b */
export const LABELS: Label[] = [
  { text: "1 in 15,000", a: W.fifteen, b: SEG.oneMan + 10, size: 150, hold: false },
  { text: "1942", a: SEG.tower, b: SEG.road, size: 116, hold: true },
  { text: "1969", a: SEG.road, b: SEG.yard, size: 116, hold: true },
  { text: "1970", a: SEG.yard, b: SEG.office, size: 116, hold: true },
  { text: "1972", a: SEG.office, b: SEG.chase, size: 116, hold: true },
  { text: "1973", a: SEG.chase, b: SEG.coworkers, size: 116, hold: false },
  { text: "1976", a: SEG.trail, b: SEG.pond, size: 116, hold: true },
  { text: "1977", a: SEG.pond, b: SEG.storm, size: 116, hold: false },
];

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const ease = (u: number) => { const x = clamp01(u); return x * x * (3 - 2 * x); };
/** fade-in start, fade-in end, fade-out start, fade-out end */
export const labelWindow = (l: Label): [number, number, number, number] => {
  const o0 = l.hold ? l.b : l.b - OUT, o1 = l.hold ? l.b + OUT : l.b;
  return [l.a, l.a + IN, o0, o1];
};
/** visibility 0..1 and vertical offset (px) of a label at frame f */
export const labelState = (l: Label, f: number): { o: number; y: number } => {
  const [i0, i1, o0, o1] = labelWindow(l);
  const ki = ease((f - i0) / (i1 - i0)), ko = ease((f - o0) / (o1 - o0));
  return { o: ki * (1 - ko), y: 22 * (1 - ki) - 14 * ko };
};

// ================================================================ layout (px at 1080x1920; captions sit at y ~1460)
const CENTER_Y = 268, COLOR = "#f6efe2";
const SHADOW = "0 3px 18px rgba(0,0,0,0.55), 0 1px 4px rgba(0,0,0,0.6)";

/** the labels at the current frame (Gh04 puts them above every shot) */
export const Gh04Overlays: React.FC = () => {
  const f = useCurrentFrame();
  const ok = useFont();
  if (!ok) return null;
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {LABELS.map((l) => {
        const { o, y } = labelState(l, f);
        if (o <= 0.002) return null;
        return (
          <div key={l.text} style={{
            position: "absolute", left: 0, right: 0, top: CENTER_Y - l.size * 0.5 + y, height: l.size * 1.1, opacity: o,
            fontFamily: GH04_OV_FONT, fontWeight: 400, color: COLOR, whiteSpace: "nowrap", letterSpacing: 0,
            fontSize: l.size, lineHeight: 1, textAlign: "center", textShadow: SHADOW,
          }}>{l.text}</div>
        );
      })}
    </AbsoluteFill>
  );
};
