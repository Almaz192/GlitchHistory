// Video 01 "Onoda": the global on-screen overlays (DOM, on top of every shot of the final composition).
//   1. The YEAR, big and centred at the top (DM Serif Display ~120 px, no tracking, soft dark shadow). The years follow
//      the true events (coordinator 2026-11-29): 1944 from "1944" (shot 2); 1945 at "the war was over" and through the
//      papers; a quick tick 1946 ... 1958; 1959 for the father and brother (the 1959 search); the time-lapse runs 1960
//      -> 1972 so "two of his men were shot" lands on 1972 (the second man); HIDDEN while the "DECLARED DEAD"
//      newspaper is on screen (the paper carries its own small "1959"); 1973 on the village path at dusk; 1974 from
//      "In 1974" through shots 4-5. Each change flips: the old year slides up and out, the new one rises in, with a
//      faint 2-3 frame RGB split ("Glitch History", kept quiet).
//   (The shot-4 on-screen line was removed by the owner, 2026-11-29: no text there.)
// The owner dropped the "days since the war ended" counter (2026-11-29). The day curve stays internal: it drives the
// years (and the hero's age in shots34), and DAYS_FREEZE (= "rifle") is still exported for shots5.
// Everything is a pure function of the frame. The font is loaded here with delayRender (the engine only preloads
// Luckiest Guy / Patrick Hand); licence: public/fonts/DMSerifDisplay-OFL.txt, assets/LICENSES.md.
import React, { useEffect, useState } from "react";
import { AbsoluteFill, cancelRender, continueRender, delayRender, staticFile, useCurrentFrame } from "remotion";
import { SEG, T } from "./timeline";

const at = T.at;

// ================================================================ font
export const OV_FONT = "GH DM Serif Display";
let fontReady = false;
let fontLoading: Promise<void> | null = null;
export function loadOverlayFont(): Promise<void> {
  if (!fontLoading) {
    const face = new FontFace(OV_FONT, `url(${staticFile("fonts/DMSerifDisplay-Regular.ttf")})`);
    fontLoading = face.load().then((f) => { (document.fonts as unknown as Set<FontFace>).add(f); fontReady = true; });
  }
  return fontLoading;
}
/** true once the overlay font is usable (holds the render until then); also used by in-world canvas text (newspaper) */
export function useOverlayFont() {
  const [ok, setOk] = useState(fontReady);
  const [handle] = useState(() => (fontReady ? null : delayRender("overlay font")));
  useEffect(() => {
    if (ok) return;
    loadOverlayFont().then(() => { setOk(true); if (handle !== null) continueRender(handle); }).catch((e) => cancelRender(e));
  }, [ok, handle]);
  return ok;
}

// ================================================================ dates (internal day curve: years, the hero's age)
const DAY_MS = 86400000;
/** the war's official end (2 Sep 1945, UTC): day 0 */
export const WAR_END = Date.UTC(1945, 8, 2);
export const DAYS_FOUND = 10398;      // 20 Feb 1974: the traveler finds him (shot 4)
export const DAYS_SURRENDER = 10416;  // 10 Mar 1974: he lays down his rifle (shot 5)
export const dayDate = (d: number) => new Date(WAR_END + Math.floor(d) * DAY_MS);
export const dayYear = (d: number) => dayDate(d).getUTCFullYear();

// ================================================================ anchors (absolute frames; exported for the shots)
export const OV = {
  yearIn: at("1944") - 2,               // "In 1944": the year appears (shot 2)
  over: at("over#1"),                   // "… over": 1945, time starts running
  found: at("1974#1>") + 14,            // 20 Feb 1974
  tickFrom: at("flew#1"),               // shot 5: the last 18 days
  out: at("twentynine#2"),              // the year fades out before the name reveal (SEG.name)
  newsHide0: at("japan#1") - 28,        // no year label while the newspaper (dated 1959) is on screen ...
  newsHide1: at("around#1") + 22,       // ... until the camera is down at the village path
};
/** 10 Mar 1974 is reached here ("… laid down his RIFLE"); shots5 tilts down to the rifle on it */
export const DAYS_FREEZE = at("rifle#1");

/** day keys [frame, days]: slow first, racing through the 50s-60s, a breath on 1959 ("declared him dead") */
const DAY_KEYS: [number, number][] = [
  [OV.over, 0],
  [at("papers#1"), 9],
  [at("trick#1>"), 112],          // still 1945 while he reads and burns the paper
  [at("father#1") - 2, 4880],     // a quick tick 1946 ... 1958 -> Jan 1959
  [at("trick#2>"), 5200],         // 1959 through the father-and-brother search
  [at("trick#2>") + 8, 5240],     // 1960: the time-lapse starts
  [at("two#1") - 5, 9625],        // 1972 from "two of his men were shot" (the second man, 1972)
  [at("shot#1") - 6, 9900],       // Oct 1972 on "SHOT"
  [at("around#1") + 22, 10000],   // (hidden over the newspaper) 1973 on the village path
  [at("believed#1"), 10200],
  [at("1974#1"), 10349],          // 1 Jan 1974 on "1974"
  [OV.found, DAYS_FOUND],
  [OV.tickFrom, DAYS_FOUND],
  [DAYS_FREEZE, DAYS_SURRENDER],
];

/** monotone cubic (Fritsch-Carlson) through [x, y] keys: no overshoot, time never runs backwards */
export function monoCubic(keys: [number, number][]) {
  const n = keys.length, xs = keys.map((k) => k[0]), ys = keys.map((k) => k[1]);
  const d = xs.slice(0, -1).map((x, i) => (ys[i + 1] - ys[i]) / Math.max(1e-9, xs[i + 1] - x));
  const m = xs.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2));
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
    if (s > 9) { const t = 3 / Math.sqrt(s); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
  }
  return (x: number) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0;
    while (x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i], t = (x - xs[i]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
  };
}
const dayCurve = monoCubic(DAY_KEYS);
/** whole days since 2 Sep 1945 at frame f (0 before "over", 10,416 from DAYS_FREEZE on) */
export const daysAt = (f: number) => (f >= DAYS_FREEZE ? DAYS_SURRENDER : Math.max(0, Math.floor(dayCurve(f) + 1e-6)));
/** continuous days (ageing in the shots) */
export const daysSmooth = (f: number) => dayCurve(f);
/** the year shown at frame f (null = none) */
export const yearAt = (f: number): number | null => (f < OV.yearIn ? null : f < OV.over ? 1944 : dayYear(daysAt(f)));

// ================================================================ layout (px at 1080x1920; captions sit at y ~1460)
export const OV_LAYOUT = {
  yearCenterY: 268,       // the year block is centred here (top of the frame)
  yearSize: 122,
  color: "#f6efe2",
  accent: "#f2c48c",
};

// ================================================================ helpers
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const ramp = (f: number, a: number, b: number) => clamp01((f - a) / Math.max(1, b - a));
const ease = (u: number) => { const x = clamp01(u); return x * x * (3 - 2 * x); };
/** glitch strength at f from event frames (each kicks a short decaying burst of `len` frames) */
export function glitchAt(f: number, events: number[], len = 4, amp = 1) {
  let g = 0;
  for (const e of events) { const k = f - e; if (k >= 0 && k < len) g = Math.max(g, amp * (1 - k / len)); }
  return g;
}
/** frames at which the shown year changes */
const yearChanges = (() => {
  const out: number[] = [];
  let prev = yearAt(OV.yearIn);
  for (let f = OV.yearIn + 1; f < OV.out + 30; f++) { const y = yearAt(f); if (y !== prev) out.push(f); prev = y; }
  return out;
})();
/** the last change at or before f (for the flip) */
const lastChange = (f: number) => { let c = -1e9; for (const x of yearChanges) { if (x > f) break; c = x; } return c; };

const SHADOW = "0 3px 18px rgba(0,0,0,0.55), 0 1px 4px rgba(0,0,0,0.6)";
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

// ================================================================ the overlays
/** all global overlays at the current frame (put it last in the final composition, above every shot) */
export const OnodaOverlays: React.FC = () => {
  const f = useCurrentFrame();
  const ok = useOverlayFont();
  if (!ok) return null;
  const L = OV_LAYOUT;
  const font: React.CSSProperties = { fontFamily: OV_FONT, fontWeight: 400, color: L.color, whiteSpace: "nowrap", letterSpacing: 0 };

  // ---- year: flip on each change (old slides up and out, new rises in over 5 frames)
  const year = yearAt(f);
  const hide = ramp(f, OV.newsHide0, OV.newsHide0 + 6) * (1 - ramp(f, OV.newsHide1 - 6, OV.newsHide1));
  const yearA = year === null ? 0 : ramp(f, OV.yearIn, OV.yearIn + 10) * (1 - ramp(f, OV.out, OV.out + 18)) * (1 - hide);
  const fc = lastChange(f), k = ease(ramp(f, fc, fc + 5));
  const prev = fc > 0 ? yearAt(fc - 1) : null;
  const gYear = glitchAt(f, [fc], 3, 0.7) + glitchAt(f, [OV.yearIn], 5, 0.8);
  const yStyle: React.CSSProperties = { ...font, fontSize: L.yearSize, lineHeight: 1, textAlign: "center" };
  const H = L.yearSize * 0.62;   // flip travel

  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {yearA > 0.001 && year !== null && (
        <div style={{ position: "absolute", left: 0, right: 0, top: L.yearCenterY - L.yearSize * 0.5, height: L.yearSize * 1.1, opacity: yearA, overflow: "visible" }}>
          {prev !== null && prev !== year && k < 1 && (
            <div style={{ position: "absolute", left: 0, right: 0, top: 0, transform: `translateY(${-H * k}px)`, opacity: 1 - k }}>
              <Split g={0} style={yStyle}>{prev}</Split>
            </div>
          )}
          <div style={{ position: "absolute", left: 0, right: 0, top: 0, transform: `translateY(${H * (1 - k)}px)`, opacity: k }}>
            <Split g={Math.min(1, gYear)} style={yStyle}>{year}</Split>
          </div>
        </div>
      )}
    </AbsoluteFill>
  );
};

/** for QA / the report: the year and the day count at a frame */
export const overlayState = (f: number) => ({ year: yearAt(f), days: daysAt(f), date: dayDate(daysAt(f)).toISOString().slice(0, 10) });
/** nothing is drawn after this frame */
export const OVERLAYS_END = Math.min(SEG.name, OV.out + 18);
