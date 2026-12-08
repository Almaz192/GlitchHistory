// Glitch History 04 "Struck Seven Times" timeline: every beat anchored to a word of the voiceover
// (videos/04-lightning/voice/words.json: Jacob v2, 66.8 s, local faster-whisper timings). Absolute frames at 30 fps.
// Shot numbers follow videos/04-lightning/shotlist.md. Owners per shot: see that file.
import WORDS from "../../../../videos/04-lightning/voice/words.json";
import { makeTimeline } from "../../engine/words";

export const FPS = 30;
export const T = makeTimeline(WORDS, FPS);
const at = T.at;

export const VOICE_END = at("sullivan>");
export const TAIL = 105;                         // the real photo holds after the name
export const TOTAL = VOICE_END + TAIL;

/** shot starts (absolute frames); each shot ends where the next one starts. Voice v2 (owner's wording fixes). */
export const SEG = {
  hook: 0,                       // 1a "Your odds of being struck by lightning are about one in fifteen thousand,"
  oneMan: at("and#1") - 4,       // 1b "and one man was hit seven times."
  tower: at("in#2") - 6,         // 2a "In 1942, a young park ranger in Virginia hid from a storm in a fire tower with no lightning rod."
  towerHit: at("lightning#3") - 6, // 2b "Lightning hit the tower, so he ran outside,"
  ground: at("and#2") - 4,       // 2c "and a few steps later, it hit him and burned a hole through his shoe."
  road: at("twentyseven") - 6,   // 3a "Twenty-seven years later, he was driving his truck when lightning hit a tree by the road and came in through the open window."
  cab: at("it#2") - 6,           // 3b "It burned off his eyebrows and knocked him out,"
  cliff: at("and#6") - 4,        // 3c "and the truck rolled to a stop at the edge of a cliff."
  yard: at("the#6") - 4,         // 4  "The next summer, lightning hit him again, right in his front yard."
  office: at("two") - 6,         // 5a "Two years later, it hit him even indoors and set his hair on fire,"
  can: at("so#2") - 4,           // 5b "so he started carrying a can of water in his truck, in case his hair caught fire again."
  chase: at("in#9") - 4,         // 6a "In 1973, a storm cloud seemed to follow his truck,"
  out: at("and#8") - 4,          // 6b "and the moment he got out, lightning hit him again and set his hair on fire,"
  pour: at("so#3") - 4,          // 6c "so he crawled back and poured that water over his head."
  coworkers: at("after") - 6,    // 7  "After that, people were afraid to stand next to him, and during storms, he sat away from his own family."
  trail: at("number#1") - 6,     // 8  "Number six hit him on a trail,"
  pond: at("and#12") - 2,        // 9a "and number seven hit him while he was fishing,"
  bear: at("and#13") - 4,        // 9b "and then a bear came to steal his fish."
  storm: at("they") - 6,         // 10a "They say lightning never strikes the same place twice,"
  hats: at("but") - 6,           // 10b "but it hit him seven times."
  name: at("his#13") - 8,        // 11 "His name was Roy Sullivan." + the real photo
  end: 0,
};
SEG.end = TOTAL;

/** word beats inside shots (strike moments land on these words). Keys kept from v1 where the beat is the same. */
export const W = {
  fifteen: at("fifteen"), seven1: at("seven#1"), times: at("times#1"),
  noRod: at("rod"), towerHit: at("hit#2"), ran: at("ran"), hitHim: at("hit#3"), shoe: at("shoe"),
  driving: at("driving"), bolt: at("lightning#4"), tree: at("tree"), window: at("window"), eyebrows: at("eyebrows"), knocked: at("knocked"), rolled: at("rolled"), cliff: at("cliff"),
  found: at("hit#5"), yard: at("yard"), indoors: at("indoors"), fire2: at("fire#2"), can: at("can"), truck3: at("truck#3"), inCase: at("case"),
  cloud: at("cloud"), follow: at("follow"), moment: at("moment"), struck2: at("hit#7"), hair2: at("hair#3"), crawled: at("crawled"), poured: at("poured"),
  coworkers: at("people"), afraid: at("afraid"), walked: at("stand"), thundered: at("storms"), sat: at("sat"), family: at("family"),
  six: at("six"), trail: at("trail"), seven2: at("seven#2"), fishing: at("fishing"), bear: at("bear"), fish: at("fish"),
  never: at("never"), twice: at("twice"), kept: at("but"), finding: at("seven#3"),
  name: at("name"), roy: at("roy"),
};
