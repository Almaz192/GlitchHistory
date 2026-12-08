// Glitch History 03 "Yamaguchi" ending (DOM overlay over shot 13, the man on the hilltop between the two far clouds):
// "His name was ..." -> an encrypted two-line name boots up with a glitch (RGB split, tearing, scan bars), its
// scrambled characters lock one by one into TSUTOMU (as "Tsutomu" is spoken) and YAMAGUCHI (as "Yamaguchi" is spoken),
// the padlock above clicks open, "1916–2010" decrypts under it. Then the two real 1945 photographs (public domain,
// assets/LICENSES.md) slide in under the name as two prints side by side, the first one, then the second (paper
// mount, photo corners, film grain, soft shadow, pencil captions "Hiroshima, August 6" / "Nagasaki, August 9"), and
// hold to the end. The Hiroshima print is cropped above the archive number in its bottom-right corner.
// Adapted from videos/monalisa/reveal.tsx (copied, not imported). Pure functions of the frame; the Montserrat face and
// the photos hold the render until they are loaded.
import React, { useEffect, useState } from "react";
import { AbsoluteFill, Img, cancelRender, continueRender, delayRender, staticFile } from "remotion";
import { HAND } from "../../engine/fonts";
import { SEG, T, VOICE_END } from "./timeline";

const at = T.at;
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const ramp = (f: number, a: number, b: number) => clamp01((f - a) / Math.max(1, b - a));

// ---------------------------------------------------------------- font (OFL, public/fonts/Montserrat-Variable.ttf)
const FONT = "GH Yama Montserrat";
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
  const [handle] = useState(() => (fontReady ? null : delayRender("yama reveal font")));
  useEffect(() => {
    if (ok) return;
    loadFont().then(() => { setOk(true); if (handle !== null) continueRender(handle); }).catch((e) => cancelRender(e));
  }, [ok, handle]);
  return ok;
}

// ---------------------------------------------------------------- the two photographs (source px; both shown at one aspect)
type Src = { file: string; w: number; h: number; x0: number; y0: number; x1: number; y1: number; caption: string };
const ASPECT = 1358 / 1520;   // w / h of the Hiroshima crop (above the archive number "58189 A.C" at y > ~1540)
export const PHOTOS: Src[] = [
  { file: "photos/hiroshima_cloud_1945.jpg", w: 1358, h: 1600, x0: 0, y0: 0, x1: 1358, y1: 1520, caption: "Hiroshima, August 6" },
  { file: "photos/nagasaki_cloud_1945.jpg", w: 1340, h: 1600, x0: 0, y0: 42, x1: 1340, y1: 42 + Math.round(1340 / ASPECT), caption: "Nagasaki, August 9" },
];

// ---------------------------------------------------------------- timing (frames, all from the voice)
const LINES = ["TSUTOMU", "YAMAGUCHI"];
const DATES = "1916–2010";
const R0 = SEG.name + 1;                     // "His name was": the encrypted lines boot (shot 13 starts)
const LOCK0 = R0 + 12;                       // first letter of TSUTOMU locks
const LOCK_T1 = at("tsutomu>") - 2;          // TSUTOMU readable as "Tsutomu" ends
const LOCK_Y0 = at("yamaguchi") + 1;         // YAMAGUCHI locks while it is spoken
const LOCK1 = VOICE_END - 3;
const CLICK = VOICE_END;                     // the padlock clicks open on the last syllable's end
const DATE0 = CLICK + 4, DATE1 = CLICK + 15;
const CARD = [VOICE_END + 8, VOICE_END + 20];   // the two prints start sliding in (first, then second)
const CARD_DUR = 26;
const SWEEP0 = CARD[1] + CARD_DUR + 6, SWEEP1 = SWEEP0 + 30;
export const REVEAL_TIMES = { R0, LOCK0, LOCK_T1, LOCK_Y0, LOCK1, CLICK, DATE0, DATE1, CARD, SWEEP0 };

// ---------------------------------------------------------------- layout (1080 x 1920)
const PAD_Y = 360, NAME_Y = [474, 578], RULE_Y = 642, DATE_Y = 670;
// the two prints flank his head (as the two far clouds flank him in the hook): left = the first, right = the second
const PHOTO_W = 306, PHOTO_H = Math.round(PHOTO_W / ASPECT), MOUNT = 12, MOUNT_B = 54;
const CARD_W = PHOTO_W + 2 * MOUNT, CARD_H = PHOTO_H + MOUNT + MOUNT_B, CARD_TOP = 852;
const CARD_X = [20, 1080 - 20 - CARD_W];
const CARD_ROT = [-2.4, 2.0];

// ---------------------------------------------------------------- helpers
const hash = (a: number, b: number) => {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const GLYPHS = "ABCDEFGHJKLMNPQRSTUVWXYZ0123456789#%&@$*+=/<>";
const DIGITS = "0123456789#/";
const easeOut5 = (x: number) => 1 - Math.pow(1 - clamp01(x), 5);
const easeOutBack = (x: number) => { const c = 1.9, u = clamp01(x) - 1; return 1 + (c + 1) * u * u * u + c * u * u; };
/** overall glitch strength: the boot, two hiccups during the decrypt, the unlock pulse */
const glitchAt = (f: number) => {
  let g = 0;
  if (f >= R0 && f < R0 + 10) g = Math.max(g, 1 - (f - R0) / 10);
  for (const s of [R0 + 21, LOCK_Y0 - 2]) if (f >= s && f < s + 3) g = Math.max(g, 0.55 - 0.15 * (f - s));
  if (f >= CLICK - 1 && f < CLICK + 3) g = Math.max(g, 0.5 - 0.12 * (f - CLICK + 1));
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
    textShadow: [split(sp, locked ? 0.6 * flash : 0.7), locked ? `0 0 ${10 + 22 * flash}px ${glow}` : "0 0 14px rgba(120,200,255,0.35)", "0 2px 10px rgba(6,8,20,0.55)"].filter((x) => x !== "none").join(", "),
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
      <svg width={96} height={120} viewBox="-16 -8 96 120" style={{ position: "absolute", left: 0, top: 0, overflow: "visible", filter: `drop-shadow(0 0 ${open ? 10 + 14 * clamp01(1 - (f - CLICK) / 10) : 8}px ${open ? "rgba(255,220,170,0.55)" : "rgba(120,200,255,0.45)"}) drop-shadow(0 2px 6px rgba(6,8,20,0.5))` }}>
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

// ---------------------------------------------------------------- the name lines (each word locks while it is spoken)
const lineLocks = LINES.map((w, li) => {
  const a = li ? LOCK_Y0 : LOCK0, b = li ? LOCK1 : LOCK_T1, n = w.length;
  return w.split("").map((_, i) => Math.round(a + (i * (b - a)) / Math.max(1, n - 1) + (i % 3 === 1 ? 1 : 0)));
});
const NameLines: React.FC<{ f: number }> = ({ f }) => {
  const g = glitchAt(f);
  const jx = g > 0 ? (hash(9, f) - 0.5) * 34 * g : 0;
  return (
    <>
      {LINES.map((word, li) => {
        const letters = word.split("");
        const line = (
          <div style={{ fontFamily: FONT, fontWeight: 660, fontSize: 100, lineHeight: 1, whiteSpace: "nowrap", textAlign: "center" }}>
            {letters.map((ch, i) => (
              <Cell key={i} ch={ch} f={f} i={i + li * 20} lock={lineLocks[li][i]} appear={R0 + 2 + li * 3 + Math.round(i * 0.7)} set={GLYPHS}
                cool="#a9d8ff" warm="#f6efe2" glow="rgba(255,214,160,0.32)" />
            ))}
          </div>
        );
        const tears = g > 0.25 ? [0, 1].map((k) => {
          const a = 18 + 50 * hash(k + 20 + li * 7, f), b = Math.min(96, a + 8 + 16 * hash(k + 30 + li * 7, f));
          return <div key={k} style={{ position: "absolute", left: 0, right: 0, top: 0, clipPath: `inset(${a}% 0 ${100 - b}% 0)`, transform: `translateX(${(hash(k + 40 + li * 7, f) - 0.5) * 90 * g}px)`, opacity: 0.9 }}>{line}</div>;
        }) : null;
        return (
          <div key={li} style={{ position: "absolute", left: 0, width: 1080, top: NAME_Y[li] - 52, height: 104, transform: `translateX(${jx * (li ? -0.7 : 1)}px)` }}>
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
  const a = ramp(f, R0 + 4, R0 + 10) * (done ? 0.55 : 0.75);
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
    <div style={{ position: "absolute", left: 0, width: 1080, top: DATE_Y, textAlign: "center", fontFamily: FONT, fontWeight: 500, fontSize: 36, lineHeight: 1, opacity: 0.95 }}>
      {ch.map((c, i) => (
        <span key={i} style={{ margin: "0 0.12em", display: "inline-block" }}>
          <Cell ch={c} f={f} i={i + 40} lock={DATE0 + 2 + Math.round((i * (DATE1 - DATE0 - 2)) / (ch.length - 1))} appear={DATE0 + Math.round(i * 0.5)} set={DIGITS}
            cool="#a9d8ff" warm="#efe6d4" glow="rgba(255,214,160,0.18)" />
        </span>
      ))}
    </div>
  );
};

// ---------------------------------------------------------------- one print (photo on a paper mount, pencil caption)
const Print: React.FC<{ f: number; k: number }> = ({ f, k }) => {
  const src = PHOTOS[k];
  const c0 = CARD[k];
  if (f < c0) return null;
  const p = easeOut5((f - c0) / CARD_DUR);
  const rest = clamp01((f - c0 - CARD_DUR) / 90);
  const side = k ? 1 : -1;
  const dx = (1 - p) * 560 * side, dy = (1 - p) * 240 - 5 * rest;
  const rot = CARD_ROT[k] + side * 12 * (1 - p) - side * 0.3 * rest;
  const sc = 1.06 - 0.06 * p;
  const sh = 1 - p;                                     // shadow: long and soft while it is "lifted", tight when it lands
  const grainSeed = (Math.floor(f / 2) + k * 31) % 97;
  const sweep = clamp01((f - SWEEP0 - k * 8) / (SWEEP1 - SWEEP0));
  const kx = PHOTO_W / (src.x1 - src.x0);              // display px per source px
  const id = `gh3${k}`;
  return (
    <div style={{
      position: "absolute", left: CARD_X[k], top: CARD_TOP, width: CARD_W, height: CARD_H,
      transform: `translate(${dx}px, ${dy}px) rotate(${rot}deg) scale(${sc})`, transformOrigin: "50% 70%",
      background: "linear-gradient(160deg, #f4ecd9 0%, #ede2c9 55%, #e3d5b7 100%)", borderRadius: 3,
      boxShadow: `0 ${22 + 56 * sh}px ${44 + 66 * sh}px rgba(0,0,0,${0.55 - 0.15 * sh}), 0 ${6 + 12 * sh}px ${12 + 18 * sh}px rgba(0,0,0,0.35), inset 0 0 34px rgba(140,105,60,0.2)`,
    }}>
      {/* paper fibres */}
      <svg width={CARD_W} height={CARD_H} style={{ position: "absolute", left: 0, top: 0, opacity: 0.3, mixBlendMode: "multiply" }}>
        <filter id={`${id}paper`}><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves={3} seed={7 + k} /><feColorMatrix type="matrix" values="0 0 0 0 0.55  0 0 0 0 0.45  0 0 0 0 0.32  0 0 0 0.55 0" /></filter>
        <rect width={CARD_W} height={CARD_H} filter={`url(#${id}paper)`} />
      </svg>
      {/* the photograph */}
      <div style={{ position: "absolute", left: MOUNT, top: MOUNT, width: PHOTO_W, height: PHOTO_H, overflow: "hidden", background: "#2a2622", boxShadow: "0 1px 2px rgba(60,40,20,0.5)" }}>
        <Img src={staticFile(src.file)} style={{ position: "absolute", left: -src.x0 * kx, top: -src.y0 * kx, width: src.w * kx, height: src.h * kx, maxWidth: "none", filter: "grayscale(1) sepia(0.22) contrast(1.06) brightness(1.03)" }} />
        <svg width={PHOTO_W} height={PHOTO_H} style={{ position: "absolute", left: 0, top: 0, mixBlendMode: "overlay", opacity: 0.5 }}>
          <filter id={`${id}grain${grainSeed}`}><feTurbulence type="fractalNoise" baseFrequency="0.95" numOctaves={2} seed={grainSeed} stitchTiles="stitch" /><feColorMatrix type="saturate" values="0" /></filter>
          <rect width={PHOTO_W} height={PHOTO_H} filter={`url(#${id}grain${grainSeed})`} />
        </svg>
        <div style={{ position: "absolute", inset: 0, background: "radial-gradient(ellipse 72% 64% at 50% 46%, rgba(0,0,0,0) 55%, rgba(40,26,12,0.38) 100%)" }} />
        <div style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, rgba(255,240,210,0.06), rgba(80,50,20,0.10))" }} />
        {sweep > 0 && sweep < 1 && (
          <div style={{ position: "absolute", top: -60, bottom: -60, width: 130, left: -170 + (PHOTO_W + 340) * sweep, transform: "rotate(14deg)", background: "linear-gradient(90deg, rgba(255,248,230,0), rgba(255,248,230,0.18), rgba(255,248,230,0))", mixBlendMode: "screen" }} />
        )}
      </div>
      {/* photo corners */}
      {[[0, 0, 0], [1, 0, 90], [1, 1, 180], [0, 1, 270]].map(([cx, cy, r], i) => (
        <svg key={i} width={24} height={24} viewBox="0 0 34 34" style={{ position: "absolute", left: MOUNT - 6 + cx * (PHOTO_W - 12), top: MOUNT - 6 + cy * (PHOTO_H - 12), transform: `rotate(${r}deg)` }}>
          <path d="M0 0 H34 L0 34 Z" fill="#2b2420" opacity={0.88} />
          <path d="M3 3 H26 L3 26 Z" fill="none" stroke="rgba(255,255,255,0.08)" />
        </svg>
      ))}
      {/* pencil caption */}
      <div style={{ position: "absolute", left: 0, right: 0, top: MOUNT + PHOTO_H + 11, textAlign: "center", fontFamily: HAND, fontSize: 31, color: "#4a3a2c", opacity: 0.88, transform: `rotate(${k ? 1.2 : -1.2}deg)`, whiteSpace: "nowrap" }}>{src.caption}</div>
    </div>
  );
};

// ---------------------------------------------------------------- everything after "His name was"
export const YamaReveal: React.FC<{ f: number }> = ({ f }) => {
  const ok = useRevealFont();
  if (!ok || f < R0) return null;
  const veil = ramp(f, R0, R0 + 16);
  const deep = ramp(f, CARD[0], CARD[1] + CARD_DUR);     // the scene dims a little more under the prints
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <div style={{ position: "absolute", inset: 0, opacity: veil * (0.4 + 0.12 * deep), background: "linear-gradient(180deg, rgba(10,10,24,0.85) 0%, rgba(10,10,24,0.5) 40%, rgba(10,10,24,0.7) 100%)" }} />
      <div style={{ position: "absolute", inset: 0, opacity: veil, background: `radial-gradient(ellipse 640px 330px at 540px ${(NAME_Y[0] + NAME_Y[1]) / 2}px, rgba(10,10,28,0.55), rgba(10,10,28,0) 72%)` }} />
      <Padlock f={f} />
      <NameLines f={f} />
      <Rule f={f} />
      <Dates f={f} />
      <Print f={f} k={0} />
      <Print f={f} k={1} />
    </AbsoluteFill>
  );
};
