// Part C beats (scenes 7-8 + the 2025 cliffhanger): every frame comes from a word of the voice (timeline.ts T.at),
// never raw seconds. Shot boundaries of shotsC.tsx and the small animation helpers shared by the shotsC_* files.
import { SEG, T, TOTAL, VOICE_END } from "./timeline";

const at = T.at;
// voice v2 (63 s, 2026-11-30): "And here's the strange part", the queue line and "Today millions line up" are gone
export const BC = {
  start: SEG.twist,                // out of B's warm prison-door light (dissolve) into the 1910 Salon Carré
  before: at("before"),            // "Before the theft," (year label 1910 by overlays)
  visitors: at("visitors"),        // "most visitors walked right past it,"
  walked: at("walked#2"),
  past: at("past"),
  but: at("but#3"),                // "but for two years it was in newspapers all over the world."
  years: at("years#2"),
  newspapers: at("newspapers"),
  all: at("all#2"),
  world: at("world"),
  worldEnd: at("world>"),
  came: at("came"),                // "It came back as the most famous painting on Earth," (back on the hooks, flashes)
  most: at("most#2"),
  famous: at("famous#2"),
  painting: at("painting#3"),
  earth: at("earth"),
  so: at("so#2"),                  // "so it wasn't the end, it was the beginning." (the crowd morphs to today)
  endW: at("end#2"),
  beginning: at("beginning"),
  andMan: at("and#6"),             // "And the man who made it famous?" (slow push to the glass: his reflection)
  man: at("man#3"),
  madeFamous: at("famous#3"),
  his: at("his#3"),                // "His name was Vincenzo Peruggia." (reveal.tsx)
  vincenzo: at("vincenzo"),
  peruggia: at("peruggia"),
  peruggiaEnd: at("peruggia>"),
  like: at("like#2"),              // "Like if you would have kept it, and subscribe." (v3 voice: like#1 = "dressed just like")
  subscribeEnd: at("subscribe>"),  // then the pause: the alarm, the frame goes red
  cliff: SEG.cliff,
  wait: at("wait"),                // "Wait... in 2025, the Louvre was robbed again, in just seven minutes."
  in2025: at("in#8"),
  louvre: at("louvre#2"),
  robbed: at("robbed"),
  again: at("again"),
  seven: at("seven#2"),
  voiceEnd: VOICE_END,
  end: TOTAL,
};

/** shot boundaries (absolute frames, [from, to)); joined by dissolves (xfade), except the alarm cut into 2025 */
export const SC = {
  salon: [BC.start, BC.but - 2] as const,         // 1910 salon under the skylight: visitors walk past, one yawns
  news: [BC.but - 2, BC.came - 6] as const,       // newspapers over the Paris roofs, two editions settle in front of us
  back: [BC.came - 6, BC.so - 2] as const,        // it is back on the hooks: flashes, the crowd gasps (v1, liked)
  morph: [BC.so - 2, SEG.name] as const,          // facing the crowd: 1914 -> today's tourists with phones
  glass: [SEG.name, BC.cliff] as const,           // slow push to the glass -> reflection -> name -> card -> alarm
  night: [BC.cliff, BC.end] as const,             // 2025 night gallery, the glass shatters, black
};

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
/** linear ramp 0 -> 1 between frames a and b */
export const lin = (f: number, a: number, b: number) => clamp01((f - a) / (b - a));
/** smoothstep ramp 0 -> 1 between frames a and b */
export const ramp = (f: number, a: number, b: number) => { const t = lin(f, a, b); return t * t * (3 - 2 * t); };
/** a bump: up over [a, b], hold, down over [c, d] */
export const bump = (f: number, a: number, b: number, c: number, d: number) => ramp(f, a, b) * (1 - ramp(f, c, d));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export type V3 = [number, number, number];
export const lerp3 = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
/** deterministic hash 0..1 */
export const hash = (a: number, b: number) => {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/** heading in degrees (Person rotationY) to face from a toward b on the floor */
export const yawTo = (a: V3, b: V3) => (Math.atan2(b[0] - a[0], b[2] - a[2]) * 180) / Math.PI;
