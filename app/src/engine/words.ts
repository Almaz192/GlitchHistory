// Word timings -> frame anchors. Everything in a video is timed to words.json, so a new voice take never breaks the cut.
// Anchor grammar (case-insensitive, punctuation ignored):
//   42            frame 42
//   "@12.5"       12.5 s
//   "million"     start frame of the first "million"
//   "million#2"   start frame of the 2nd "million"
//   "million>"    end frame of the first "million"   ("million#2>" = end of the 2nd)
//   any of the above + "+6" / "-4"  frame offset, e.g. "million#2+6", "@3.2-2"

export type Word = { w: string; start: number; end: number };
export type WordsFile = { words: Word[] };
export type Anchor = number | string;
export type TimedWord = Word & { i: number; key: string; f0: number; f1: number };

export type Timeline = {
  fps: number;
  words: TimedWord[];
  /** anchor -> frame (throws on an unknown word, so a typo never silently lands at frame 0) */
  at: (a: Anchor) => number;
  /** index of the word being spoken at frame f (or the last one started), -1 before the first word */
  wordAt: (f: number) => number;
  /** last frame of the voice (end of the last word) */
  end: number;
};

/** lower case, letters and digits only ("Dollars." -> "dollars", "don't" -> "dont") */
export const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]/gu, "");

const ANCHOR = /^(?:@(-?\d+(?:\.\d+)?)|([^#>@]+?)(?:#(\d+))?(>)?)\s*([+-]\s*\d+)?$/;

export function makeTimeline(input: Word[] | WordsFile, fps: number): Timeline {
  const list = Array.isArray(input) ? input : input.words;
  const words: TimedWord[] = list.map((w, i) => ({ ...w, i, key: norm(w.w), f0: Math.round(w.start * fps), f1: Math.round(w.end * fps) }));
  const index = new Map<string, TimedWord[]>();
  for (const w of words) { const l = index.get(w.key); if (l) l.push(w); else index.set(w.key, [w]); }
  const at = (a: Anchor): number => {
    if (typeof a === "number") return a;
    const m = ANCHOR.exec(a.trim());
    if (!m) throw new Error(`words: bad anchor "${a}"`);
    const off = m[5] ? Number(m[5].replace(/\s/g, "")) : 0;
    if (m[1] !== undefined) return Math.round(Number(m[1]) * fps) + off;
    const key = norm(m[2]), n = m[3] ? Number(m[3]) : 1, l = index.get(key);
    if (!l || n < 1 || n > l.length) throw new Error(`words: "${a}" not found (${l ? l.length : 0} occurrence(s) of "${key}")`);
    const w = l[n - 1];
    return (m[4] ? w.f1 : w.f0) + off;
  };
  const wordAt = (f: number) => {
    let lo = 0, hi = words.length - 1, r = -1;
    while (lo <= hi) { const mid = (lo + hi) >> 1; if (words[mid].f0 <= f) { r = mid; lo = mid + 1; } else hi = mid - 1; }
    return r;
  };
  return { fps, words, at, wordAt, end: words.length ? words[words.length - 1].f1 : 0 };
}

export type EstimateOpts = {
  wps?: number;            // speaking rate, words per second (narration ~3.7)
  sentencePause?: number;  // s after . ! ?
  commaPause?: number;     // s after , ; : and dashes
  ellipsisPause?: number;  // s after ... or the ellipsis character
  lead?: number;           // s of silence before the first word
};

/** Provisional timings from plain text (no voice yet). Long words take longer (by letter count), the average rate
 *  stays at `wps`; pauses follow punctuation. Replace with the real words.json once the voice exists. */
export function estimateWords(text: string, o: EstimateOpts = {}): WordsFile {
  const { wps = 3.7, sentencePause = 0.35, commaPause = 0.15, ellipsisPause = 0.6, lead = 0.2 } = o;
  const toks = text.split(/\s+/).filter((t) => norm(t).length > 0);
  const weight = (t: string) => 0.55 + 0.45 * Math.min(3, norm(t).length / 4.7); // ~1 for an average English word
  const unit = 1 / wps;
  let t = lead;
  const words: Word[] = [];
  for (const w of toks) {
    const d = unit * weight(w);
    words.push({ w, start: +t.toFixed(3), end: +(t + d * 0.92).toFixed(3) });
    t += d;
    if (/(\.\.\.|…)["')\]]*$/.test(w)) t += ellipsisPause;
    else if (/[.!?]["')\]]*$/.test(w)) t += sentencePause;
    else if (/[,;:–—-]["')\]]*$/.test(w)) t += commaPause;
  }
  return { words };
}
