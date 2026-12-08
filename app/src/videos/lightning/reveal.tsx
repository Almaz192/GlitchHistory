// Glitch History 04 "Struck Seven Times" ending (shot 11): while the narrator says "His name was Roy Sullivan" an
// encrypted two-line name boots up with a glitch (RGB split, tearing, scan bars) over a dark stormy sky, its scrambled
// characters lock one by one into ROY (as "Roy" is spoken) and SULLIVAN (as "Sullivan" is spoken), the padlock above
// clicks open, "1912–1983" decrypts under it. Then the real photograph (public domain, National Park Service, see
// assets/LICENSES.md: the ranger holding his hat with the burned hole) slides in as a print on a paper mount (photo
// corners, film grain, soft shadow, pencil caption), pushes in very slowly and holds to the end.
// Adapted from videos/yamaguchi/reveal.tsx (copied, not imported). DOM only: the shot's 3D scene is an empty dark rig,
// the backdrop (storm gradient, drifting cloud banks, faint distant lightning glow) is drawn here. Pure functions of the
// frame; the Montserrat face and the photo hold the render until they are loaded.
import React, { useEffect, useState } from "react";
import { AbsoluteFill, Img, cancelRender, continueRender, delayRender, staticFile } from "remotion";
import type { Shot } from "../../engine/Stage";
import { LookRig } from "../../engine/rig";
import { HAND } from "../../engine/fonts";
import { SEG, T, TOTAL, VOICE_END } from "./timeline";

const at = T.at;
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const ramp = (f: number, a: number, b: number) => clamp01((f - a) / Math.max(1, b - a));

// ---------------------------------------------------------------- font (OFL, public/fonts/Montserrat-Variable.ttf)
const FONT = "GH04 Reveal Montserrat";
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
  const [handle] = useState(() => (fontReady ? null : delayRender("gh04 reveal font")));
  useEffect(() => {
    if (ok) return;
    loadFont().then(() => { setOk(true); if (handle !== null) continueRender(handle); }).catch((e) => cancelRender(e));
  }, [ok, handle]);
  return ok;
}

// ---------------------------------------------------------------- the photograph (source px 1412 x 2028)
const PHOTO = { file: "photos/gh04_hero.jpg", w: 1412, h: 2028, caption: "Ranger Roy Sullivan" };

// ---------------------------------------------------------------- timing (frames, all from the voice)
const LINES = ["ROY", "SULLIVAN"];
const DATES = "1912–1983";
const R0 = SEG.name + 8;                     // "His name was": the encrypted lines boot (shot 11 is already fading in; "His" starts here)
const LOCK_R0 = at("roy") - 1, LOCK_R1 = at("roy>") - 3;
const LOCK_S0 = at("sullivan") + 1, LOCK_S1 = VOICE_END - 3;
const CLICK = VOICE_END;                     // the padlock clicks open on the last syllable's end
const DATE0 = CLICK + 4, DATE1 = CLICK + 15;
const CARD0 = VOICE_END + 8, CARD_DUR = 28;  // the print slides in
const SWEEP0 = CARD0 + CARD_DUR + 6, SWEEP1 = SWEEP0 + 30;
export const REVEAL_TIMES = { R0, LOCK_R0, LOCK_R1, LOCK_S0, LOCK_S1, CLICK, DATE0, DATE1, CARD0, SWEEP0 };

// ---------------------------------------------------------------- layout (1080 x 1920)
const PAD_Y = 322, NAME_Y = [468, 600], RULE_Y = 678, DATE_Y = 706;
const PH_W = 590, PH_H = Math.round((PH_W * PHOTO.h) / PHOTO.w), MOUNT = 12, MOUNT_B = 58;
const CARD_W = PH_W + 2 * MOUNT, CARD_H = PH_H + MOUNT + MOUNT_B, CARD_TOP = 792, CARD_X = (1080 - CARD_W) / 2;
const CARD_ROT = -1.4;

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
  for (const s of [R0 + 21, LOCK_S0 - 2]) if (f >= s && f < s + 3) g = Math.max(g, 0.55 - 0.15 * (f - s));
  if (f >= CLICK - 1 && f < CLICK + 3) g = Math.max(g, 0.5 - 0.12 * (f - CLICK + 1));
  return g;
};
const mixHex = (a: string, b: string, t: number) => {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const x = p(a), y = p(b), k = clamp01(t);
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * k)).join(",")})`;
};
const split = (s: number, a = 0.75) => (s < 0.2 ? "none" : `${-s}px 0 rgba(255,46,96,${a}), ${s}px 0 rgba(46,214,255,${a})`);

// ---------------------------------------------------------------- the stormy backdrop (opaque DOM: the shot's own canvas is just a dark rig)
// faint distant lightning: [frame, x (px), strength 0..1]; rise 2 frames, soft decay ~12 frames, never brighter than a glow
const GLOWS: [number, number, number][] = [[SEG.name + 20, 760, 0.8], [SEG.name + 47, 280, 0.55], [SEG.name + 74, 700, 0.7], [SEG.name + 83, 560, 0.4], [SEG.name + 128, 330, 0.75], [SEG.name + 171, 800, 0.6]];
const glowAt = (f: number): [number, number][] => GLOWS.map(([f0, x, s]): [number, number] => {
  const d = f - f0;
  const k = d < 0 ? 0 : d < 2 ? (d + 1) / 3 : Math.exp(-(d - 2) / 5);
  return [x, s * k];
});
const StormBackdrop: React.FC<{ f: number }> = ({ f }) => {
  const t = f - SEG.name;
  const glows = glowAt(f);
  const lit = Math.max(...glows.map((g) => g[1]));
  const drift = (a: number) => Math.sin(t / 130 + a);
  return (
    <div style={{ position: "absolute", inset: 0, overflow: "hidden", background: "linear-gradient(180deg, #070b16 0%, #101a2c 34%, #16233a 52%, #0c1220 78%, #060810 100%)" }}>
      {/* slow drifting cloud banks */}
      <svg width={1080} height={1920} style={{ position: "absolute", left: 0, top: 0, opacity: 0.5 + 0.18 * lit, mixBlendMode: "screen", WebkitMaskImage: "linear-gradient(180deg, #000 0%, #000 38%, rgba(0,0,0,0.25) 70%, rgba(0,0,0,0.08) 100%)", maskImage: "linear-gradient(180deg, #000 0%, #000 38%, rgba(0,0,0,0.25) 70%, rgba(0,0,0,0.08) 100%)" }}>
        <filter id="gh04clouds" x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency="0.0032 0.0105" numOctaves={4} seed={11} />
          <feColorMatrix type="matrix" values="0 0 0 0 0.20  0 0 0 0 0.30  0 0 0 0 0.46  0 0 0 2.1 -0.82" />
        </filter>
        <rect x={-60 + 30 * drift(0)} y={-40} width={1200} height={2000} filter="url(#gh04clouds)" />
      </svg>
      <div style={{ position: "absolute", inset: 0, background: "radial-gradient(ellipse 900px 520px at 540px 300px, rgba(8,12,24,0.0), rgba(4,6,14,0.55) 100%)" }} />
      {/* faint distant lightning glows behind the cloud deck */}
      {glows.map(([x, s], i) => s > 0.01 && (
        <div key={i} style={{ position: "absolute", left: x - 520, top: 120 + (i % 3) * 70, width: 1040, height: 760, opacity: 0.34 * s, background: "radial-gradient(ellipse 50% 50% at 50% 50%, rgba(170,205,255,0.95), rgba(110,150,225,0.35) 45%, rgba(80,110,190,0) 78%)" }} />
      ))}
      <div style={{ position: "absolute", inset: 0, background: "radial-gradient(ellipse 80% 70% at 50% 46%, rgba(0,0,0,0) 52%, rgba(2,3,8,0.7) 100%)" }} />
    </div>
  );
};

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
  const a = li ? LOCK_S0 : LOCK_R0, b = li ? LOCK_S1 : LOCK_R1, n = w.length;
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
          <div style={{ fontFamily: FONT, fontWeight: 660, fontSize: 118, lineHeight: 1, whiteSpace: "nowrap", textAlign: "center" }}>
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
          <div key={li} style={{ position: "absolute", left: 0, width: 1080, top: NAME_Y[li] - 60, height: 120, transform: `translateX(${jx * (li ? -0.7 : 1)}px)` }}>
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
  const prog = clamp01((f - LOCK_R0 + 4) / (LOCK_S1 - LOCK_R0 + 4));
  const done = f >= CLICK;
  const w = 520 * (done ? 1 : prog);
  const a = ramp(f, R0 + 4, R0 + 10) * (done ? 0.55 : 0.75);
  const col = done ? "255,236,206" : "150,215,255";
  return (
    <>
      <div style={{ position: "absolute", left: 540 - w / 2, top: RULE_Y, width: w, height: 2, opacity: a, background: `linear-gradient(90deg, rgba(${col},0), rgba(${col},1) 30%, rgba(${col},1) 70%, rgba(${col},0))` }} />
      {!done && f >= R0 + 4 && <div style={{ position: "absolute", left: 540 + w / 2 - 4, top: RULE_Y - 3, width: 8, height: 8, borderRadius: 4, background: "#dff3ff", boxShadow: "0 0 12px 3px rgba(120,210,255,0.8)", opacity: a }} />}
      {!done && f >= R0 && [0, 1, 2].map((k) => {
        if (hash(k + 60, Math.floor(f / 2)) < 0.55) return null;
        const bw = 120 + 420 * hash(k + 70, Math.floor(f / 2)), bx = 540 - bw / 2 + (hash(k + 80, Math.floor(f / 2)) - 0.5) * 300;
        const by = NAME_Y[0] - 80 + 260 * hash(k + 90, Math.floor(f / 2));
        return <div key={k} style={{ position: "absolute", left: bx, top: by, width: bw, height: k === 0 ? 3 : 1.5, background: "rgba(150,220,255,0.5)", boxShadow: "0 0 8px rgba(120,210,255,0.6)", mixBlendMode: "screen" }} />;
      })}
    </>
  );
};

const Dates: React.FC<{ f: number }> = ({ f }) => {
  if (f < DATE0) return null;
  const ch = DATES.split("");
  return (
    <div style={{ position: "absolute", left: 0, width: 1080, top: DATE_Y, textAlign: "center", fontFamily: FONT, fontWeight: 500, fontSize: 38, lineHeight: 1, opacity: 0.95 }}>
      {ch.map((c, i) => (
        <span key={i} style={{ margin: "0 0.12em", display: "inline-block" }}>
          <Cell ch={c} f={f} i={i + 40} lock={DATE0 + 2 + Math.round((i * (DATE1 - DATE0 - 2)) / (ch.length - 1))} appear={DATE0 + Math.round(i * 0.5)} set={DIGITS}
            cool="#a9d8ff" warm="#efe6d4" glow="rgba(255,214,160,0.18)" />
        </span>
      ))}
    </div>
  );
};

// ---------------------------------------------------------------- the print (photo on a paper mount, pencil caption)
const Print: React.FC<{ f: number }> = ({ f }) => {
  if (f < CARD0) return null;
  const p = easeOut5((f - CARD0) / CARD_DUR);
  const rest = clamp01((f - CARD0 - CARD_DUR) / (TOTAL - CARD0 - CARD_DUR));   // slow push over the hold
  const dy = (1 - p) * 420 - 8 * rest;
  const rot = CARD_ROT + 10 * (1 - p) + 0.5 * rest;
  const sc = 1.05 - 0.05 * p + 0.045 * rest;
  const sh = 1 - p;                                     // shadow: long and soft while it is "lifted", tight when it lands
  const grainSeed = Math.floor(f / 2) % 97;
  const sweep = clamp01((f - SWEEP0) / (SWEEP1 - SWEEP0));
  const kx = PH_W / PHOTO.w;
  return (
    <div style={{
      position: "absolute", left: CARD_X, top: CARD_TOP, width: CARD_W, height: CARD_H, opacity: ramp(f, CARD0, CARD0 + 6),
      transform: `translate(0px, ${dy}px) rotate(${rot}deg) scale(${sc})`, transformOrigin: "50% 40%",
      background: "linear-gradient(160deg, #f4ecd9 0%, #ede2c9 55%, #e3d5b7 100%)", borderRadius: 3,
      boxShadow: `0 ${22 + 56 * sh}px ${44 + 66 * sh}px rgba(0,0,0,${0.6 - 0.15 * sh}), 0 ${6 + 12 * sh}px ${12 + 18 * sh}px rgba(0,0,0,0.4), inset 0 0 34px rgba(140,105,60,0.2)`,
    }}>
      {/* paper fibres */}
      <svg width={CARD_W} height={CARD_H} style={{ position: "absolute", left: 0, top: 0, opacity: 0.3, mixBlendMode: "multiply" }}>
        <filter id="gh04paper"><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves={3} seed={7} /><feColorMatrix type="matrix" values="0 0 0 0 0.55  0 0 0 0 0.45  0 0 0 0 0.32  0 0 0 0.55 0" /></filter>
        <rect width={CARD_W} height={CARD_H} filter="url(#gh04paper)" />
      </svg>
      {/* the photograph */}
      <div style={{ position: "absolute", left: MOUNT, top: MOUNT, width: PH_W, height: PH_H, overflow: "hidden", background: "#2a2622", boxShadow: "0 1px 2px rgba(60,40,20,0.5)" }}>
        <Img src={staticFile(PHOTO.file)} style={{ position: "absolute", left: 0, top: 0, width: PHOTO.w * kx, height: PHOTO.h * kx, maxWidth: "none", filter: "grayscale(1) sepia(0.2) contrast(1.05) brightness(1.02)" }} />
        <svg width={PH_W} height={PH_H} style={{ position: "absolute", left: 0, top: 0, mixBlendMode: "overlay", opacity: 0.45 }}>
          <filter id={`gh04grain${grainSeed}`}><feTurbulence type="fractalNoise" baseFrequency="0.95" numOctaves={2} seed={grainSeed} stitchTiles="stitch" /><feColorMatrix type="saturate" values="0" /></filter>
          <rect width={PH_W} height={PH_H} filter={`url(#gh04grain${grainSeed})`} />
        </svg>
        <div style={{ position: "absolute", inset: 0, background: "radial-gradient(ellipse 74% 66% at 50% 46%, rgba(0,0,0,0) 55%, rgba(40,26,12,0.36) 100%)" }} />
        <div style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, rgba(255,240,210,0.06), rgba(80,50,20,0.10))" }} />
        {sweep > 0 && sweep < 1 && (
          <div style={{ position: "absolute", top: -60, bottom: -60, width: 130, left: -170 + (PH_W + 340) * sweep, transform: "rotate(14deg)", background: "linear-gradient(90deg, rgba(255,248,230,0), rgba(255,248,230,0.18), rgba(255,248,230,0))", mixBlendMode: "screen" }} />
        )}
      </div>
      {/* photo corners */}
      {[[0, 0, 0], [1, 0, 90], [1, 1, 180], [0, 1, 270]].map(([cx, cy, r], i) => (
        <svg key={i} width={24} height={24} viewBox="0 0 34 34" style={{ position: "absolute", left: MOUNT - 6 + cx * (PH_W - 12), top: MOUNT - 6 + cy * (PH_H - 12), transform: `rotate(${r}deg)` }}>
          <path d="M0 0 H34 L0 34 Z" fill="#2b2420" opacity={0.88} />
          <path d="M3 3 H26 L3 26 Z" fill="none" stroke="rgba(255,255,255,0.08)" />
        </svg>
      ))}
      {/* pencil caption */}
      <div style={{ position: "absolute", left: 0, right: 0, top: MOUNT + PH_H + 12, textAlign: "center", fontFamily: HAND, fontSize: 34, color: "#4a3a2c", opacity: 0.88, transform: "rotate(-0.8deg)", whiteSpace: "nowrap" }}>{PHOTO.caption}</div>
    </div>
  );
};

// ---------------------------------------------------------------- everything of shot 11
export const Gh04Reveal: React.FC<{ f: number }> = ({ f }) => {
  const ok = useRevealFont();
  if (!ok) return null;
  const deep = ramp(f, CARD0, CARD0 + CARD_DUR);          // the sky dims a little more under the print
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <StormBackdrop f={f} />
      <div style={{ position: "absolute", inset: 0, opacity: 0.18 * deep, background: "#02030a" }} />
      <div style={{ position: "absolute", inset: 0, background: `radial-gradient(ellipse 700px 380px at 540px ${(NAME_Y[0] + NAME_Y[1]) / 2}px, rgba(6,9,22,0.5), rgba(6,9,22,0) 72%)` }} />
      <Padlock f={f} />
      <NameLines f={f} />
      <Rule f={f} />
      <Dates f={f} />
      <Print f={f} />
    </AbsoluteFill>
  );
};

/** shot 11: "His name was Roy Sullivan." + the real photo, to the end of the video */
export function nameShot(): Shot {
  return {
    id: "s11-name", from: SEG.name, to: TOTAL, look: "night", bloom: 0, xfade: 10,
    cam: [{ f: SEG.name, pos: [0, 1, 5], look: [0, 1, 0], fov: 40 }],
    scene: () => <LookRig look="night" bg="#070b16" />,
    overlay: ({ f }) => <Gh04Reveal f={f} />,
  };
}
