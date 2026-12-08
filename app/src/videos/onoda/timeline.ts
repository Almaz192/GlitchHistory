// Video 01 "Onoda" timeline: every beat anchored to a word of the voiceover (videos/01-onoda/voice/words.json, take A,
// local faster-whisper timings). Frames are absolute at 30 fps. Anchor syntax (engine/words.ts): "word", "word#2",
// "word>" (end), "word#2>+3". Segment owners add their own beats in their own files from these anchors.
import WORDS from "../../../../videos/01-onoda/voice/words.json";
import { makeTimeline } from "../../engine/words";

export const FPS = 30;
export const T = makeTimeline(WORDS, FPS);
const at = T.at;

/** voice ends at 70.40 s; the name + photo card play after it */
export const VOICE_END = at("onoda>");
export const TAIL = 3.4 * FPS;                  // name lock-in + real photo card after "Onoda"
export const TOTAL = VOICE_END + Math.round(TAIL);

/** segment boundaries (absolute frames) — each segment is owned by one builder file */
export const SEG = {
  hook: 0,                         // shot 1: "This soldier kept fighting… already ended."   (owner: shots12.tsx)
  order: at("in#2"),               // shot 2: "In 1944, at just twenty-two … come back for him." (shots12.tsx)
  years: at("a#5") - 3,            // shot 3: "A year later the war was over …"                (shots34.tsx)
  traveler: at("in#5") - 3,        // shot 4: "In 1974 a young traveler …"                      (shots34.tsx)
  lastOrder: at("so#3") - 3,       // shot 5: "So they found that commander …" + name reveal    (shots5.tsx)
  name: at("his#6") - 6,           // "His name was Hiroo Onoda." — unlock reveal starts
  end: 0,
};
SEG.end = TOTAL;
