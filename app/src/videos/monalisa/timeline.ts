// Glitch History 02 "Mona Lisa" timeline: every beat anchored to a word of the voiceover
// (videos/02-monalisa/voice/words.json, Jacob v1, local faster-whisper timings). Absolute frames at 30 fps.
import WORDS from "../../../../videos/02-monalisa/voice/words.json";
import { makeTimeline } from "../../engine/words";

export const FPS = 30;
export const T = makeTimeline(WORDS, FPS);
const at = T.at;

export const VOICE_END = at("minutes>");
export const TAIL = 45;                          // the 2025 shatter + black after the last word
export const TOTAL = VOICE_END + TAIL;

/** segments (absolute frames), v2 (owner 2026-11-30: ~64 s, the voice cut from the approved take; old_v1/ keeps v1)
 *  owners: scenes 1-3 -> shotsA.tsx (+ overlays.tsx), 4-6 -> shotsB.tsx, 7-8 -> shotsC.tsx (+ reveal.tsx) */
export const SEG = {
  hook: 0,                         // 1 "In 1911, a man walked out of the Louvre … the end of the Mona Lisa."
  theft: at("man#2") - 8,          // 2 "A man in a white work coat, lifted the painting off the wall, but the door was locked, so a passing worker simply opened it for him."
  chase: at("nobody") - 4,         // 3 "Nobody noticed … four empty hooks on the wall. The police arrested a famous poet and even questioned a young Pablo Picasso, and for two years the trail went cold."
  trunk: at("all#1") - 4,          // 4 "All that time, the painting was in a tiny room in Paris, hidden in a trunk with a false bottom."
  trap: at("in#6") - 4,            // 5 "In 1913 he took it to Florence to sell it, but the art dealer brought a museum director, and a few hours later the police knocked on his door."
  prison: at("and#5") - 4,         // 6 "and the thief served only seven months."
  twist: at("before") - 4,         // 7 "Before the theft, most visitors walked right past it, but for two years it was in newspapers all over the world. It came back … it was the beginning."
  name: at("and#6") - 4,           // 8 "And the man who made it famous? His name was Vincenzo Peruggia. Like if you would have kept it, and subscribe."
  cliff: at("wait") - 20,          // 8b alarm in the pause, "Wait… in 2025, the Louvre was robbed again, in just seven minutes."
  end: 0,
};
SEG.end = TOTAL;
