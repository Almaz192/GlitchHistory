// Shot 5 beats: every frame of the segment comes from a word of the voice (timeline.ts T.at), never raw seconds.
// Plus the small animation helpers shared by the shot-5 files (monotone spline over [frame, value] keys, ramps).
import { SEG, T, TOTAL, VOICE_END } from "./timeline";
import { DAYS_FREEZE } from "./overlays";

const at = T.at;
export const B5 = {
  start: SEG.lastOrder,          // "So they found that commander" (shot 5 opens from the dark jungle)
  oldMan: at("an#2"),            // "an old man now selling books" -> the officer is revealed
  books: at("books"),
  flew: at("flew"),              // "and he flew to the jungle" -> the soldier salutes
  give: at("give"),              // "to give one last order" -> the paper comes out
  order: at("order#3"),
  stop: at("stop#2"),            // "stop fighting" -> he reads it
  fighting: at("fighting#2>"),
  soldier: at("soldier#2"),      // "and the soldier finally laid down his rifle"
  laid: at("laid"),
  rifle: DAYS_FREEZE,            // "rifle": it lies on the ground; the days counter freezes here (overlays.tsx anchor)
  one: at("one#3"),              // "One promise kept him in that jungle ..." -> rise through the canopy
  years: at("years#2"),
  home: at("home>"),
  name: SEG.name,                // "His name was ..." -> the unlock starts
  hiroo: at("hiroo"),
  onoda: at("onoda"),            // the name must be fully readable here
  voiceEnd: VOICE_END,
  end: TOTAL,
};

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
/** smoothstep ramp 0 -> 1 between frames a and b */
export const ramp = (f: number, a: number, b: number) => { const x = clamp01((f - a) / Math.max(1e-6, b - a)); return x * x * (3 - 2 * x); };
/** smootherstep ramp */
export const ramp5 = (f: number, a: number, b: number) => { const x = clamp01((f - a) / Math.max(1e-6, b - a)); return x * x * x * (x * (6 * x - 15) + 10); };
export const easeOut = (x: number) => 1 - Math.pow(1 - clamp01(x), 3);

/** monotone cubic (Fritsch-Carlson) through [frame, value] keys: smooth velocity through every key, no overshoot;
 *  the end slope is 0 (settles), the start slope is the first secant unless `s0` is given */
export function spline(f: number, keys: [number, number][], s0?: number): number {
  const n = keys.length;
  if (n === 1 || f <= keys[0][0]) return keys[0][1];
  if (f >= keys[n - 1][0]) return keys[n - 1][1];
  const h: number[] = [], d: number[] = [];
  for (let i = 0; i < n - 1; i++) { h[i] = keys[i + 1][0] - keys[i][0]; d[i] = (keys[i + 1][1] - keys[i][1]) / h[i]; }
  const m: number[] = new Array(n);
  m[0] = s0 ?? d[0]; m[n - 1] = 0;
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] * d[i] <= 0) m[i] = 0;
    else { const w1 = 2 * h[i] + h[i - 1], w2 = h[i] + 2 * h[i - 1]; m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]); }
  }
  let i = 0;
  while (i < n - 2 && f >= keys[i + 1][0]) i++;
  const t = (f - keys[i][0]) / h[i], t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * keys[i][1] + (t3 - 2 * t2 + t) * h[i] * m[i] + (-2 * t3 + 3 * t2) * keys[i + 1][1] + (t3 - t2) * h[i] * m[i + 1];
}
