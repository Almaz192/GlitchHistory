// Glitch History 03 "Yamaguchi" timeline: every beat anchored to a word of the voiceover
// (videos/03-yamaguchi/voice/words.json: Jacob, take v1 body + the v2 hook, 55.0 s; local faster-whisper timings).
// Absolute frames at 30 fps. Shot numbers follow videos/03-yamaguchi/shotlist.md.
import WORDS from "../../../../videos/03-yamaguchi/voice/words.json";
import { makeTimeline } from "../../engine/words";

export const FPS = 30;
export const T = makeTimeline(WORDS, FPS);
const at = T.at;

export const VOICE_END = at("yamaguchi>");
export const TAIL = 100;                          // the two real photos hold after the name
export const TOTAL = VOICE_END + TAIL;

/** shot beats (absolute frames). Owners: hook (1-2) + rhyme/name (12-13) -> shotsA.tsx (+ reveal.tsx),
 *  Hiroshima (3-6) -> shotsB.tsx, train + Nagasaki (7-11) -> shotsC.tsx */
export const SEG = {
  hook: 0,                         // 1 "Only two atomic bombs have ever been used in war,"
  oneMan: at("and#1") - 4,         // 2 "and only one man is officially known to have survived both of them."
  bureau: at("in#2") - 6,          // 3 "In the summer of nineteen forty-five, he was a young ship engineer from Nagasaki, on the last day of a work trip in Hiroshima."
  walk: at("walking") - 8,         // 4 "He was walking to the train station when he realized he had forgotten his name stamp, the one Japanese workers used instead of a signature,"
  turn: at("so#1") - 4,            // 5 "so he turned back, and the sky flashed white."
  bomb: at("bomb#1") - 6,          // 6 "The bomb went off three kilometers away, knocked him down and burned the left side of his body, but he was alive."
  train: at("next") - 6,           // 7 "The next day he took the train home to Nagasaki,"
  ninth: at("august") - 6,         // 8 "and on August ninth, covered in bandages, he went back to work."
  boss: at("telling") - 8,         // 9 "He was telling his boss that one bomb had destroyed a whole city, and his boss said he was crazy,"
  window: at("window") - 8,        // 10 "when the window flashed white again."
  second: at("second#1") - 6,      // 11 "The second bomb hit Nagasaki, again three kilometers away, and again, he survived."
  rhyme: at("forgotten#2") - 8,    // 12 "One forgotten stamp sent him back into the first one, and the train home took him to the second."
  name: at("name#2") - 10,         // 13 "His name was Tsutomu Yamaguchi." + the two real photos
  end: 0,
};
SEG.end = TOTAL;

/** word beats inside shots */
export const W = {
  stamp: at("stamp#1"), signature: at("signature"), flash1: at("flashed#1"), white1: at("white#1"),
  knocked: at("knocked"), burned: at("burned"), alive: at("alive"),
  bandages: at("bandages"), destroyed: at("destroyed"), crazy: at("crazy"), flash2: at("flashed#2"),
  hit: at("hit"), survived2: at("survived#2"), stamp2: at("stamp#2"), trainHome: at("train#3"),
  yamaguchi: at("yamaguchi"),
};
