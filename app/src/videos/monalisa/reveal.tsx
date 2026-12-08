// Video 02 ending (DOM overlay over the glass-case reflection of shot c5): "His name was ..." -> an encrypted two-line
// name boots up with a glitch (RGB split, tearing, scan bars), its scrambled characters lock one by one into
// VINCENZO / PERUGGIA, the padlock above clicks open, "1881–1925" decrypts under it; then the real 1909 Paris police
// photograph (public domain, assets/LICENSES.md: Bertillon card, profile + front) slides in under the name as an
// archive card (paper mount, photo corners, film grain, soft shadow, pencil caption "1909"). In the pause after
// "subscribe" the ALARM: red pulses, the card shudders, the frame goes red (AlarmOverlay) - the cut to 2025.
// Adapted from videos/onoda/reveal.tsx (copied, not imported). Pure functions of the frame; the Montserrat face and
// the photo hold the render until they are loaded.
import React, { useEffect, useState } from "react";
import { AbsoluteFill, Img, cancelRender, continueRender, delayRender, staticFile } from "remotion";
import { HAND } from "../../engine/fonts";
import { BC, clamp01, ramp } from "./shotsC_beats";

// ---------------------------------------------------------------- font (OFL, public/fonts/Montserrat-Variable.ttf)
const FONT = "GH Montserrat";
let fontReady = false;
let fontLoading: Promise<void> | null = null;
const loadFont = () => (fontLoading ??= (async () => {
  const face = new FontFace(FONT, `url(${staticFile("fonts/Montserrat-Variable.ttf")})`, { weight: "100 900" });
  await face.load();
  (document.fonts as unknown as Set<FontFace>).add(face);
  fontReady = true;
})());
function useRevealFont() {
  const [ok, setOk] = useState(fontReady);
  const [handle] = useState(() => (fontReady ? null : delayRender("reveal font")));
  useEffect(() => {
    if (ok) return;
    loadFont().then(() => { setOk(true); if (handle !== null) continueRender(handle); }).catch((e) => cancelRender(e));
  }, [ok, handle]);
  return ok;
}
export const PHOTO = "photos/peruggia_mugshot_1909.jpg";
/** the source card is 1788 x 1840; the two photographs (profile + front) sit in this rectangle (source px) */
const SRC = { w: 1788, h: 1840, x0: 135, y0: 358, x1: 1648, y1: 1252 };

// ---------------------------------------------------------------- timing (frames, all from the voice)
const LINES = ["VINCENZO", "PERUGGIA"];
const DATES = "1881–1925";
const R0 = BC.his;                           // "His name was": the encrypted lines boot
const LOCK0 = R0 + 12;                       // first letter locks
const LOCK1 = BC.peruggia - 1;               // last letter locks (both words readable as "Peruggia" is spoken)
const CLICK = BC.peruggia + 2;               // the padlock clicks open
const DATE0 = CLICK + 5, DATE1 = CLICK + 16;
const CARD0 = BC.peruggiaEnd + 1, CARD1 = CARD0 + 28;
const SWEEP0 = CARD1 + 6, SWEEP1 = SWEEP0 + 28;
const ALARM0 = BC.subscribeEnd + 1, ALARM1 = BC.cliff;   // the frame goes red in the pause after "subscribe"
export const REVEAL_TIMES = { R0, LOCK0, LOCK1, CLICK, DATE0, DATE1, CARD0, CARD1, ALARM0, ALARM1 };

// ---------------------------------------------------------------- layout (1080 x 1920)
const PAD_Y = 392, NAME_Y = [508, 612], RULE_Y = 676, DATE_Y = 708;
const PHOTO_W = 860, PHOTO_H = Math.round((860 * (SRC.y1 - SRC.y0)) / (SRC.x1 - SRC.x0)), MOUNT = 22, MOUNT_B = 82;
const CARD_W = PHOTO_W + 2 * MOUNT, CARD_H = PHOTO_H + MOUNT + MOUNT_B, CARD_TOP = 800;

// ---------------------------------------------------------------- helpers
const hash = (a: number, b: number) => {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const GLYPHS = "ABCDEFGHJKLMNPQRSTUVWXYZ0123456789#%&@$*+=/<>";
const DIGITS = "0123456789#/";
const LETTERS = LINES.join("").length;
const easeOut5 = (x: number) => 1 - Math.pow(1 - clamp01(x), 5);
const easeOutBack = (x: number) => { const c = 1.9, u = clamp01(x) - 1; return 1 + (c + 1) * u * u * u + c * u * u; };
/** overall glitch strength: the boot, two hiccups during the decrypt, the unlock pulse */
const glitchAt = (f: number) => {
  let g = 0;
  if (f >= R0 && f < R0 + 10) g = Math.max(g, 1 - (f - R0) / 10);
  for (const s of [R0 + 21, R0 + 29]) if (f >= s && f < s + 3) g = Math.max(g, 0.55 - 0.15 * (f - s));
  if (f >= CLICK - 1 && f < CLICK + 3) g = Math.max(g, 0.5 - 0.12 * (f - CLICK + 1));
  if (f >= ALARM0) g = Math.max(g, 0.25 + 0.5 * clamp01((f - ALARM0) / (ALARM1 - ALARM0)) * (hash(3, f) < 0.5 ? 1 : 0.4));
  return g;
};
const mixHex = (a: string, b: string, t: number) => {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const x = p(a), y = p(b), k = clamp01(t);
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * k)).join(",")})`;
};
const split = (s: number, a = 0.75) => (s < 0.2 ? "none" : `${-s}px 0 rgba(255,46,96,${a}), ${s}px 0 rgba(46,214,255,${a})`);

// ---------------------------------------------------------------- one character cell (final glyph reserves the width)
const Cell: React.FC<{ ch: string; f: number; i: number; lock: number; appear: number; set: string; cool: string; warm: string; glow: string }> = ({ ch, f, i, lock, appear, set, cool, warm, glow }) => {
  if (ch === " ") return <span style={{ display: "inline-block", width: "0.42em" }} />;
  const shown = f >= appear && !(f < appear + 4 && hash(i, f) < 0.45);
  const locked = f >= lock;
  let glyph = ch;
  if (!locked) {
    const near = clamp01((f - (lock - 9)) / 9);
    const step = near > 0 ? 3 : 2;
    glyph = hash(i * 7 + 3, Math.floor(f / step)) < near * 0.55 ? ch : set[Math.floor(hash(i * 13 + 1, Math.floor(f / step)) * set.length)];
  }
  const since = f - lock;
  const flash = locked ? Math.max(0, 1 - since / 7) : 0;
  const sp = locked ? 6 * flash * flash : 2.2 + 1.6 * hash(i, Math.floor(f / 2));
  const style: React.CSSProperties = {
    position: "absolute", left: -20, right: -20, top: 0, textAlign: "center",
    color: locked ? mixHex(warm, "#ffffff", flash) : cool,
    opacity: shown ? (locked ? 1 : 0.82) : 0,
    textShadow: [split(sp, locked ? 0.6 * flash : 0.7), locked ? `0 0 ${10 + 22 * flash}px ${glow}` : "0 0 14px rgba(120,200,255,0.35)"].filter((x) => x !== "none").join(", "),
    transform: `translateY(${locked ? 0 : (hash(i + 50, Math.floor(f / 3)) - 0.5) * 3}px) scale(${1 + 0.1 * flash})`,
  };
  return (
    <span style={{ position: "relative", display: "inline-block", margin: "0 0.055em" }}>
      <span style={{ color: "transparent" }}>{ch}</span>
      <span style={style}>{glyph}</span>
    </span>
  );
};

// ---------------------------------------------------------------- padlock (thin line icon, shackle lifts and swings open)
const Padlock: React.FC<{ f: number }> = ({ f }) => {
  const appear = ramp(f, R0 + 2, R0 + 8) * (f < R0 + 8 && hash(77, f) < 0.4 ? 0.3 : 1);
  const open = f >= CLICK;
  const lift = open ? -10 * easeOut5((f - CLICK) / 4) : 0;
  const swing = open ? -24 * easeOutBack((f - CLICK - 1) / 8) : 0;
  const shake = f >= CLICK - 4 && f < CLICK ? (hash(5, f) - 0.5) * 4 : 0;
  const col = open ? "#f4ecdc" : "#bfe3ff";
  const ring = open ? clamp01((f - CLICK) / 14) : -1;
  const dim = 1 - 0.3 * ramp(f, CLICK + 18, CLICK + 40);
  const g = glitchAt(f);
  const ghost = (dx: number, c: string, o: number) => (
    <g transform={`translate(${dx} 0)`} opacity={o} stroke={c}>
      <path d="M20 37 V25 a12 12 0 0 1 24 0 V37" transform={`translate(0 ${lift}) rotate(${swing} 20 37)`} />
      <rect x="10" y="37" width="44" height="36" rx="8" />
    </g>
  );
  return (
    <div style={{ position: "absolute", left: 540 - 48, top: PAD_Y - 60, width: 96, height: 120, opacity: appear * dim, transform: `translateX(${shake}px) scale(1.35)`, transformOrigin: "50% 60%" }}>
      {ring >= 0 && ring < 1 && (
        <div style={{ position: "absolute", left: 48 - (24 + 66 * ring), top: 74 - (24 + 66 * ring), width: 2 * (24 + 66 * ring), height: 2 * (24 + 66 * ring), borderRadius: "50%", border: `2px solid rgba(255,236,206,${0.75 * (1 - ring)})`, boxShadow: `0 0 24px rgba(255,220,170,${0.5 * (1 - ring)})` }} />
      )}
      <svg width={96} height={120} viewBox="-16 -8 96 120" style={{ position: "absolute", left: 0, top: 0, overflow: "visible", filter: `drop-shadow(0 0 ${open ? 10 + 14 * clamp01(1 - (f - CLICK) / 10) : 8}px ${open ? "rgba(255,220,170,0.55)" : "rgba(120,200,255,0.45)"})` }}>
        <g fill="none" strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round">
          {!open && ghost(-2.5 - 6 * g, "#ff2e60", 0.55)}
          {!open && ghost(2.5 + 6 * g, "#2ed6ff", 0.55)}
          <g stroke={col}>
            <path d="M20 37 V25 a12 12 0 0 1 24 0 V37" transform={`translate(0 ${lift}) rotate(${swing} 20 37)`} />
            <rect x="10" y="37" width="44" height="36" rx="8" fill={open ? "rgba(255,236,206,0.10)" : "rgba(160,215,255,0.08)"} />
            <circle cx="32" cy="52" r="4" fill={col} stroke="none" />
            <path d="M32 55 V62" />
          </g>
        </g>
      </svg>
    </div>
  );
};

// ---------------------------------------------------------------- the name lines (two words, one after the other)
const lineLocks = (() => {
  let k = 0;
  return LINES.map((w) => w.split("").map(() => { const n = k++; return Math.round(LOCK0 + (n * (LOCK1 - LOCK0)) / (LETTERS - 1) + (n % 3 === 1 ? 1 : 0)); }));
})();
const NameLines: React.FC<{ f: number }> = ({ f }) => {
  const g = glitchAt(f);
  const jx = g > 0 ? (hash(9, f) - 0.5) * 34 * g : 0;
  return (
    <>
      {LINES.map((word, li) => {
        const letters = word.split("");
        const line = (
          <div style={{ fontFamily: FONT, fontWeight: 660, fontSize: 104, lineHeight: 1, whiteSpace: "nowrap", textAlign: "center" }}>
            {letters.map((ch, i) => (
              <Cell key={i} ch={ch} f={f} i={i + li * 20} lock={lineLocks[li][i]} appear={R0 + 2 + li * 3 + Math.round(i * 0.7)} set={GLYPHS}
                cool="#a9d8ff" warm="#f4ecdc" glow="rgba(255,214,160,0.32)" />
            ))}
          </div>
        );
        const tears = g > 0.25 ? [0, 1].map((k) => {
          const a = 18 + 50 * hash(k + 20 + li * 7, f), b = Math.min(96, a + 8 + 16 * hash(k + 30 + li * 7, f));
          return <div key={k} style={{ position: "absolute", left: 0, right: 0, top: 0, clipPath: `inset(${a}% 0 ${100 - b}% 0)`, transform: `translateX(${(hash(k + 40 + li * 7, f) - 0.5) * 90 * g}px)`, opacity: 0.9 }}>{line}</div>;
        }) : null;
        return (
          <div key={li} style={{ position: "absolute", left: 0, width: 1080, top: NAME_Y[li] - 54, height: 108, transform: `translateX(${jx * (li ? -0.7 : 1)}px)` }}>
            <div style={{ position: "absolute", left: 0, right: 0, top: 0, opacity: g > 0.25 ? 0.75 : 1 }}>{line}</div>
            {tears}
          </div>
        );
      })}
    </>
  );
};

/** thin scan bars and a progress rule while it decrypts; the rule stays as a hairline under the name */
const Rule: React.FC<{ f: number }> = ({ f }) => {
  const prog = clamp01((f - LOCK0 + 4) / (LOCK1 - LOCK0 + 4));
  const done = f >= CLICK;
  const w = 440 * (done ? 1 : prog);
  const a = ramp(f, R0 + 4, R0 + 10) * (done ? 0.5 : 0.75);
  const col = done ? "255,236,206" : "150,215,255";
  return (
    <>
      <div style={{ position: "absolute", left: 540 - w / 2, top: RULE_Y, width: w, height: 2, opacity: a, background: `linear-gradient(90deg, rgba(${col},0), rgba(${col},1) 30%, rgba(${col},1) 70%, rgba(${col},0))` }} />
      {!done && f >= R0 + 4 && <div style={{ position: "absolute", left: 540 + w / 2 - 4, top: RULE_Y - 3, width: 8, height: 8, borderRadius: 4, background: "#dff3ff", boxShadow: "0 0 12px 3px rgba(120,210,255,0.8)", opacity: a }} />}
      {!done && f >= R0 && [0, 1, 2].map((k) => {
        if (hash(k + 60, Math.floor(f / 2)) < 0.55) return null;
        const bw = 120 + 420 * hash(k + 70, Math.floor(f / 2)), bx = 540 - bw / 2 + (hash(k + 80, Math.floor(f / 2)) - 0.5) * 300;
        const by = NAME_Y[0] - 70 + 240 * hash(k + 90, Math.floor(f / 2));
        return <div key={k} style={{ position: "absolute", left: bx, top: by, width: bw, height: k === 0 ? 3 : 1.5, background: "rgba(150,220,255,0.5)", boxShadow: "0 0 8px rgba(120,210,255,0.6)", mixBlendMode: "screen" }} />;
      })}
    </>
  );
};

const Dates: React.FC<{ f: number }> = ({ f }) => {
  if (f < DATE0) return null;
  const ch = DATES.split("");
  return (
    <div style={{ position: "absolute", left: 0, width: 1080, top: DATE_Y, textAlign: "center", fontFamily: FONT, fontWeight: 500, fontSize: 36, lineHeight: 1, opacity: 0.92 }}>
      {ch.map((c, i) => (
        <span key={i} style={{ margin: "0 0.12em", display: "inline-block" }}>
          <Cell ch={c} f={f} i={i + 40} lock={DATE0 + 2 + Math.round((i * (DATE1 - DATE0 - 2)) / (ch.length - 1))} appear={DATE0 + Math.round(i * 0.5)} set={DIGITS}
            cool="#a9d8ff" warm="#e9dfcc" glow="rgba(255,214,160,0.18)" />
        </span>
      ))}
    </div>
  );
};

// ---------------------------------------------------------------- the archive card
const PK = PHOTO_W / (SRC.x1 - SRC.x0);   // display px per source px
const PhotoCard: React.FC<{ f: number }> = ({ f }) => {
  const u = (f - CARD0) / (CARD1 - CARD0);
  const p = easeOut5(u);
  const rest = clamp01((f - CARD1) / (ALARM1 - CARD1));
  const al = f >= ALARM0 ? clamp01((f - ALARM0) / (ALARM1 - ALARM0)) : 0;
  const dy = (1 - p) * 1180 - 6 * rest + (al > 0 ? (hash(11, f) - 0.5) * 14 * al : 0);
  const rot = -2.4 - 10 * (1 - p) + 0.4 * rest + (al > 0 ? (hash(12, f) - 0.5) * 1.6 * al : 0);
  const sc = 1.06 - 0.06 * p;
  const sh = 1 - p;                                     // shadow: long and soft while it is "lifted", tight when it lands
  const grainSeed = Math.floor(f / 2) % 97;
  const sweep = clamp01((f - SWEEP0) / (SWEEP1 - SWEEP0));
  const visible = f >= CARD0;
  return (
    <div style={{
      position: "absolute", left: 540 - CARD_W / 2, top: CARD_TOP, width: CARD_W, height: CARD_H, opacity: visible ? 1 : 0,
      transform: `translateY(${dy}px) rotate(${rot}deg) scale(${sc})`, transformOrigin: "50% 70%",
      background: "linear-gradient(160deg, #f3ead6 0%, #ece0c6 55%, #e2d3b4 100%)", borderRadius: 3,
      boxShadow: `0 ${26 + 60 * sh}px ${50 + 70 * sh}px rgba(0,0,0,${0.55 - 0.15 * sh}), 0 ${6 + 14 * sh}px ${14 + 20 * sh}px rgba(0,0,0,0.35), inset 0 0 40px rgba(140,105,60,0.22)`,
    }}>
      {/* paper fibres */}
      <svg width={CARD_W} height={CARD_H} style={{ position: "absolute", left: 0, top: 0, opacity: 0.32, mixBlendMode: "multiply" }}>
        <filter id="gh2paper"><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves={3} seed={7} /><feColorMatrix type="matrix" values="0 0 0 0 0.55  0 0 0 0 0.45  0 0 0 0 0.32  0 0 0 0.55 0" /></filter>
        <rect width={CARD_W} height={CARD_H} filter="url(#gh2paper)" />
      </svg>
      {/* the photograph */}
      <div style={{ position: "absolute", left: MOUNT, top: MOUNT, width: PHOTO_W, height: PHOTO_H, overflow: "hidden", background: "#2a2622", boxShadow: "0 1px 2px rgba(60,40,20,0.5)" }}>
        <Img src={staticFile(PHOTO)} style={{ position: "absolute", left: -SRC.x0 * PK, top: -SRC.y0 * PK, width: SRC.w * PK, height: SRC.h * PK, maxWidth: "none", filter: "grayscale(0.9) sepia(0.3) contrast(1.08) brightness(1.04)" }} />
        <svg width={PHOTO_W} height={PHOTO_H} style={{ position: "absolute", left: 0, top: 0, mixBlendMode: "overlay", opacity: 0.55 }}>
          <filter id={`gh2grain${grainSeed}`}><feTurbulence type="fractalNoise" baseFrequency="0.95" numOctaves={2} seed={grainSeed} stitchTiles="stitch" /><feColorMatrix type="saturate" values="0" /></filter>
          <rect width={PHOTO_W} height={PHOTO_H} filter={`url(#gh2grain${grainSeed})`} />
        </svg>
        <div style={{ position: "absolute", inset: 0, background: "radial-gradient(ellipse 70% 62% at 50% 46%, rgba(0,0,0,0) 55%, rgba(40,26,12,0.42) 100%)" }} />
        <div style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, rgba(255,240,210,0.06), rgba(80,50,20,0.10))" }} />
        {sweep > 0 && sweep < 1 && (
          <div style={{ position: "absolute", top: -60, bottom: -60, width: 160, left: -200 + (PHOTO_W + 400) * sweep, transform: "rotate(14deg)", background: "linear-gradient(90deg, rgba(255,248,230,0), rgba(255,248,230,0.20), rgba(255,248,230,0))", mixBlendMode: "screen" }} />
        )}
      </div>
      {/* photo corners */}
      {[[0, 0, 0], [1, 0, 90], [1, 1, 180], [0, 1, 270]].map(([cx, cy, r], i) => (
        <svg key={i} width={34} height={34} viewBox="0 0 34 34" style={{ position: "absolute", left: MOUNT - 9 + cx * (PHOTO_W - 16), top: MOUNT - 9 + cy * (PHOTO_H - 16), transform: `rotate(${r}deg)` }}>
          <path d="M0 0 H34 L0 34 Z" fill="#2b2420" opacity={0.88} />
          <path d="M3 3 H26 L3 26 Z" fill="none" stroke="rgba(255,255,255,0.08)" />
        </svg>
      ))}
      {/* pencil caption */}
      <div style={{ position: "absolute", left: 0, right: 0, top: MOUNT + PHOTO_H + 16, textAlign: "center", fontFamily: HAND, fontSize: 44, color: "#4a3a2c", opacity: 0.85, transform: "rotate(-1.5deg)", letterSpacing: "0.04em" }}>Paris, 1909</div>
    </div>
  );
};

// ---------------------------------------------------------------- everything after "His name was"
export const EndOverlay: React.FC<{ f: number }> = ({ f }) => {
  const ok = useRevealFont();
  if (!ok || f < R0) return null;
  const veil = ramp(f, R0, R0 + 16);
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <div style={{ position: "absolute", inset: 0, opacity: veil * 0.42, background: "linear-gradient(180deg, rgba(4,6,14,0.9) 0%, rgba(4,6,14,0.55) 45%, rgba(4,6,14,0.75) 100%)" }} />
      <div style={{ position: "absolute", inset: 0, opacity: veil, background: `radial-gradient(ellipse 680px 360px at 540px ${(NAME_Y[0] + NAME_Y[1]) / 2}px, rgba(4,8,22,0.62), rgba(4,8,22,0) 72%)` }} />
      <Padlock f={f} />
      <NameLines f={f} />
      <Rule f={f} />
      <Dates f={f} />
      <PhotoCard f={f} />
    </AbsoluteFill>
  );
};

/** the alarm in the pause after "subscribe": red pulses (a siren light), scan tearing, the whole frame turning red */
export const AlarmOverlay: React.FC<{ f: number }> = ({ f }) => {
  if (f < ALARM0) return null;
  const k = clamp01((f - ALARM0) / (ALARM1 - ALARM0));
  const pulse = 0.5 + 0.5 * Math.sin(((f - ALARM0) / 30) * Math.PI * 2 * 2.2 - Math.PI / 2);
  const red = 0.25 + 0.55 * k * k + 0.18 * pulse;
  const bars = [0, 1, 2, 3].map((i) => {
    if (hash(i + 200, Math.floor(f / 2)) < 0.5) return null;
    const y = 1920 * hash(i + 210, Math.floor(f / 2)), h = 6 + 40 * hash(i + 220, Math.floor(f / 2));
    return <div key={i} style={{ position: "absolute", left: 0, right: 0, top: y, height: h, background: "rgba(255,40,30,0.35)", mixBlendMode: "screen", transform: `translateX(${(hash(i + 230, f) - 0.5) * 60}px)` }} />;
  });
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <div style={{ position: "absolute", inset: 0, background: "#ff1a10", mixBlendMode: "multiply", opacity: Math.min(0.92, red) }} />
      <div style={{ position: "absolute", inset: 0, background: `radial-gradient(ellipse 900px 700px at ${540 + 380 * Math.sin(f * 0.35)}px 300px, rgba(255,60,40,${0.45 * pulse}), rgba(255,0,0,0) 70%)`, mixBlendMode: "screen" }} />
      {bars}
      <div style={{ position: "absolute", inset: 0, background: "#ff2a18", opacity: 0.55 * clamp01((f - (ALARM1 - 4)) / 4), mixBlendMode: "screen" }} />
    </AbsoluteFill>
  );
};
