// Glitch History 04 "Struck Seven Times" captions — the channel style (as GH01-03): Montserrat ExtraBold 64, warm white,
// thin black stroke, soft dark shadow, a quick fade + tiny rise. Groups are built here from the voice timings
// (videos/04-lightning/voice/words.json via timeline.ts): clause by clause (break after , and .), a clause longer than
// MAX_CH characters is split into balanced parts. Hidden from "His name was" on: the series rule, the name is shown
// only by the unlock animation and the reveal (real photo).
import React, { useEffect, useState } from "react";
import { AbsoluteFill, continueRender, delayRender, staticFile, useCurrentFrame } from "remotion";
import { SEG, T } from "./timeline";

const FAMILY = "GhCaption";
let loaded: Promise<void> | null = null;
const loadFont = () => loaded ??= new FontFace(FAMILY, `url(${staticFile("fonts/Montserrat-Variable.ttf")})`, { weight: "100 900" })
  .load().then((f) => { (document.fonts as unknown as { add: (x: FontFace) => void }).add(f); });

const CAP = { size: 64, centerY: 1460, stroke: 3, weight: 800 };
const SHADOW = "0px 3px 6px rgba(0,0,0,0.9), 2px 5px 14px rgba(0,0,0,0.75), 0px 0px 3px rgba(0,0,0,0.8)";
const MAX_CH = 26;
export type Group = { text: string; f0: number; f1: number };
const HIDE0 = SEG.name;   // hidden from the name unlock on (the reveal shows the name + the real photo)

/** balanced split of a clause (list of words) into the fewest parts of <= MAX_CH characters */
function splitClause(ws: number[]): number[][] {
  const len = (a: number, b: number) => ws.slice(a, b).map((i) => T.words[i].w).join(" ").length;
  const n = ws.length;
  for (let k = 1; k <= n; k++) {
    // try all ways to cut into k parts, keep the one with the smallest longest part (ties: later first part is longer)
    let best: number[] | null = null, bestMax = Infinity;
    const rec = (start: number, left: number, cuts: number[]) => {
      if (left === 1) {
        const all = [...cuts, n];
        let m = 0, p = 0;
        for (const c of all) { m = Math.max(m, len(p, c)); p = c; }
        if (m < bestMax) { bestMax = m; best = all; }
        return;
      }
      for (let c = start + 1; c <= n - left + 1; c++) rec(c, left - 1, [...cuts, c]);
    };
    rec(0, k, []);
    if (best && bestMax <= MAX_CH) { const out: number[][] = []; let p = 0; for (const c of best as number[]) { out.push(ws.slice(p, c)); p = c; } return out; }
  }
  return ws.map((w) => [w]);
}

export function buildGroups(): Group[] {
  const clauses: number[][] = [];
  let cur: number[] = [];
  T.words.forEach((w, i) => { cur.push(i); if (/[,.!?;:]$/.test(w.w)) { clauses.push(cur); cur = []; } });
  if (cur.length) clauses.push(cur);
  const parts = clauses.flatMap(splitClause);
  return parts.map((p, gi) => {
    const first = T.words[p[0]], last = T.words[p[p.length - 1]];
    const next = parts[gi + 1] ? T.words[parts[gi + 1][0]].f0 : Infinity;
    const lastEnd = last.f1 + 6;
    const f1 = Math.min(HIDE0, next - last.f1 <= 14 ? next : lastEnd);   // hold to the next group; across a pause end shortly after the words
    return { text: p.map((i) => T.words[i].w).join(" "), f0: first.f0, f1 };
  }).filter((g) => g.f0 < HIDE0);
}
export const GROUPS = buildGroups();

export const Gh04Captions: React.FC = () => {
  const f = useCurrentFrame();
  const [ready, setReady] = useState(false);
  const [handle] = useState(() => delayRender("caption font"));
  useEffect(() => { loadFont().then(() => { setReady(true); continueRender(handle); }); }, [handle]);
  if (!ready) return null;
  if (f >= HIDE0) return null;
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
