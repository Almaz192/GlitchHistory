// Glitch History 03 "Yamaguchi": the global on-screen overlay (DOM, on top of every shot of the final composition): the
// DATE, big and centred at the top in the channel style (DM Serif Display, no letter-spacing, soft dark shadow), as the
// year in videos 01-02. Each change flips (the old date slides up and out, the new one rises in over 6 frames) with a
// quiet 2-3 frame RGB split. The dates follow the events in frame:
//   none in the hook · "August 6, 1945" from "In the summer of nineteen forty-five" (shots 3-6) · "August 7" at "The NEXT
//   day" (shot 7, the train) · "August 9" at "on AUGUST ninth" (shots 8-11) · out at the rhyme (shot 12) and stays out.
// Everything is a pure function of the frame; the font holds the render (delayRender) until loaded.
import React, { useEffect, useState } from "react";
import { AbsoluteFill, cancelRender, continueRender, delayRender, staticFile, useCurrentFrame } from "remotion";
import { SEG, T } from "./timeline";

const at = T.at;

// ================================================================ font
export const YAMA_OV_FONT = "GH Yama DM Serif Display";
let fontReady = false;
let fontLoading: Promise<void> | null = null;
function loadFont(): Promise<void> {
  if (!fontLoading) {
    const face = new FontFace(YAMA_OV_FONT, `url(${staticFile("fonts/DMSerifDisplay-Regular.ttf")})`);
    fontLoading = face.load().then((f) => { (document.fonts as unknown as Set<FontFace>).add(f); fontReady = true; });
  }
  return fontLoading;
}
function useFont() {
  const [ok, setOk] = useState(fontReady);
  const [handle] = useState(() => (fontReady ? null : delayRender("yama overlay font")));
  useEffect(() => {
    if (ok) return;
    loadFont().then(() => { setOk(true); if (handle !== null) continueRender(handle); }).catch((e) => cancelRender(e));
  }, [ok, handle]);
  return ok;
}

// ================================================================ the dates (absolute frames)
export const DATE_KEYS: [number, string | null][] = [
  [SEG.bureau + 6, "August 6, 1945"],   // "In the summer of 1945" (the bureau, the street, the flash)
  [SEG.train, "August 7"],              // "The next day he took the train home"
  [at("august") - 2, "August 9"],       // "and on August ninth"
  [SEG.rhyme, null],                    // the rhyme, the name and the photos: no date
];
/** the date shown at frame f (null = none) */
export const dateAt = (f: number): string | null => {
  let d: string | null = null;
  for (const [k, v] of DATE_KEYS) { if (k > f) break; d = v; }
  return d;
};

// ================================================================ layout (px at 1080x1920; captions sit at y ~1460)
const L = { centerY: 268, size: 116, color: "#f6efe2" };
const SHADOW = "0 3px 18px rgba(0,0,0,0.55), 0 1px 4px rgba(0,0,0,0.6)";
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const ramp = (f: number, a: number, b: number) => clamp01((f - a) / Math.max(1, b - a));
const ease = (u: number) => { const x = clamp01(u); return x * x * (3 - 2 * x); };

/** text with an optional faint RGB split (g 0..1) */
const Split: React.FC<{ g: number; style: React.CSSProperties; children: React.ReactNode }> = ({ g, style, children }) => {
  if (g <= 0.01) return <div style={{ ...style, textShadow: SHADOW }}>{children}</div>;
  const dx = 2.5 + 3 * g;
  const layer = (color: string, x: number, key: string) => (
    <div key={key} style={{ ...style, position: "absolute", left: 0, right: 0, top: 0, color, transform: `translateX(${x}px)`, mixBlendMode: "screen", opacity: g }}>{children}</div>
  );
  return (
    <div style={{ ...style, position: "relative" }}>
      <div style={{ ...style, textShadow: SHADOW }}>{children}</div>
      {layer("rgba(255,80,70,0.55)", dx, "r")}
      {layer("rgba(80,220,255,0.55)", -dx, "c")}
    </div>
  );
};

/** the change at or before f: [frame, previous date, new date] */
function lastChange(f: number): [number, string | null, string | null] {
  let c: [number, string | null, string | null] = [-1e9, null, null];
  let prev: string | null = null;
  for (const [k, v] of DATE_KEYS) { if (k > f) break; c = [k, prev, v]; prev = v; }
  return c;
}

// ================================================================ the overlay
/** the date label at the current frame (Gh03 puts it above every shot) */
export const YamaOverlays: React.FC = () => {
  const f = useCurrentFrame();
  const ok = useFont();
  if (!ok) return null;
  const [fc, prev, cur] = lastChange(f);
  const k = ease(ramp(f, fc, fc + 6));
  const H = L.size * 0.62;                          // flip travel
  const g = f - fc >= 0 && f - fc < 3 ? 0.7 * (1 - (f - fc) / 3) : 0;
  const style: React.CSSProperties = { fontFamily: YAMA_OV_FONT, fontWeight: 400, color: L.color, whiteSpace: "nowrap", letterSpacing: 0, fontSize: L.size, lineHeight: 1, textAlign: "center" };
  const outY = prev !== null && prev !== cur && k < 1;
  if (cur === null && !outY) return null;
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <div style={{ position: "absolute", left: 0, right: 0, top: L.centerY - L.size * 0.5, height: L.size * 1.1, overflow: "visible" }}>
        {outY && (
          <div style={{ position: "absolute", left: 0, right: 0, top: 0, transform: `translateY(${-H * k}px)`, opacity: 1 - k }}>
            <Split g={0} style={style}>{prev}</Split>
          </div>
        )}
        {cur !== null && (
          <div style={{ position: "absolute", left: 0, right: 0, top: 0, transform: `translateY(${H * (1 - k)}px)`, opacity: k }}>
            <Split g={g} style={style}>{cur}</Split>
          </div>
        )}
      </div>
    </AbsoluteFill>
  );
};
