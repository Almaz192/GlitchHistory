// Video 02 "Mona Lisa": the global on-screen overlay (DOM, on top of every shot of the final composition): the YEAR,
// big and centred at the top (DM Serif Display 122 px, no letter-spacing, soft dark shadow), as in video 01. Each change
// flips (the old year slides up and out, the new one rises in over 5 frames) with a quiet 2-3 frame RGB split.
// The years follow the events in frame (owner's rule: a year on screen always matches what is shown):
//   v2 (voice 63 s): 1911 from frame 2 · 1912 at the snow on the WANTED column ("two YEARS") · 1913 at "In 1913" ·
//   1914 at "the thief SERVED" (prison, released 1914) · 1910 at "Before the theft" · 1911 at "NEWSPAPERS" · 1914 at
//   "It CAME back" · hidden from "it was the BEGINNING" (today: no year) · 2025 at "in 2025" · out with the final black.
// Everything is a pure function of the frame; the font holds the render (delayRender) until loaded.
import React, { useEffect, useState } from "react";
import { AbsoluteFill, cancelRender, continueRender, delayRender, staticFile, useCurrentFrame } from "remotion";
import { T, TOTAL } from "./timeline";

const at = T.at;

// ================================================================ font
export const MONA_OV_FONT = "GH Mona DM Serif Display";
let fontReady = false;
let fontLoading: Promise<void> | null = null;
function loadFont(): Promise<void> {
  if (!fontLoading) {
    const face = new FontFace(MONA_OV_FONT, `url(${staticFile("fonts/DMSerifDisplay-Regular.ttf")})`);
    fontLoading = face.load().then((f) => { (document.fonts as unknown as Set<FontFace>).add(f); fontReady = true; });
  }
  return fontLoading;
}
function useFont() {
  const [ok, setOk] = useState(fontReady);
  const [handle] = useState(() => (fontReady ? null : delayRender("mona overlay font")));
  useEffect(() => {
    if (ok) return;
    loadFont().then(() => { setOk(true); if (handle !== null) continueRender(handle); }).catch((e) => cancelRender(e));
  }, [ok, handle]);
  return ok;
}

// ================================================================ the years (absolute frames)
/** the 1912 beat: winter on the WANTED column in part A (shotsA_posters uses the same anchor) */
export const YEAR_1912 = at("years#1") + 6;
export const YEAR_KEYS: [number, number | null][] = [
  [2, 1911],
  [YEAR_1912, 1912],
  [at("1913#1") - 3, 1913],
  [at("served") - 4, 1914],          // prison, released 1914
  [at("before") - 2, 1910],          // "Before the theft": the 1910 salon
  [at("newspapers") - 6, 1911],      // the theft is news
  [at("came") - 2, 1914],            // "It came back"
  [at("beginning") - 4, null],       // "it was the beginning" -> today: no year
  [at("2025#1") - 5, 2025],
];
const END_OUT = TOTAL - 14;          // the final black
/** the year shown at frame f (null = none) */
export const yearAt = (f: number): number | null => {
  let y: number | null = null;
  for (const [k, v] of YEAR_KEYS) { if (k > f) break; y = v; }
  return f >= END_OUT ? null : y;
};

// ================================================================ layout (px at 1080x1920; captions sit at y ~1460)
const L = { centerY: 268, size: 122, color: "#f6efe2" };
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

/** the change at or before f: [frame, previous year, new year] */
function lastChange(f: number): [number, number | null, number | null] {
  let c: [number, number | null, number | null] = [-1e9, null, null];
  let prev: number | null = null;
  for (const [k, v] of YEAR_KEYS) { if (k > f) break; c = [k, prev, v]; prev = v; }
  if (f >= END_OUT && END_OUT >= c[0]) c = [END_OUT, prev, null];
  return c;
}

// ================================================================ the overlay
/** the year label at the current frame (put it last in the final composition, above every shot) */
export const MonaOverlays: React.FC = () => {
  const f = useCurrentFrame();
  const ok = useFont();
  if (!ok) return null;
  const [fc, prev, cur] = lastChange(f);
  const k = ease(ramp(f, fc, fc + 6));
  const H = L.size * 0.62;                          // flip travel
  const g = f - fc >= 0 && f - fc < 3 ? 0.7 * (1 - (f - fc) / 3) : 0;
  const style: React.CSSProperties = { fontFamily: MONA_OV_FONT, fontWeight: 400, color: L.color, whiteSpace: "nowrap", letterSpacing: 0, fontSize: L.size, lineHeight: 1, textAlign: "center" };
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
