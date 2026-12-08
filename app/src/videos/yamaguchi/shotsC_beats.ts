// Video 03 "Yamaguchi" — part C beats (agent C): the shot boundaries of shots 7-11 inside [SEG.train, SEG.rhyme).
import { SEG, T, W } from "./timeline";

const at = T.at;
export const CB = {
  coast: SEG.train,              // 866  7 "The next day he took the train" — the train on the coast at dawn
  cabin: at("home") - 2,         // 903  "home to Nagasaki," — inside the coach (xfade)
  ninth: SEG.ninth,              // 944  8 "and on August ninth, covered in bandages, he went back to work." — the bureau
  enter: SEG.ninth + 4,          //      he steps in through the door
  look: W.bandages - 6,          // 987  colleagues lift their heads
  tell: SEG.boss,                // 1045 9 "He was telling his boss that one bomb had destroyed a whole city,"
  one: at("bomb#2") - 12,        // 1078 "one bomb": a raised hand
  city: at("whole#1") - 6,       //      "a whole city": arms sweep wide
  boss: at("said#1") - 14,       // 1153 "and his boss said he was crazy," — the boss's face (xfade)
  crazy: W.crazy,                // 1180 the wave-off + smirk
  window: SEG.window,            // 1201 10 "when the window flashed white again."
  flash: W.flash2,               // 1217 the window floods with light
  harbour: SEG.second,           // 1261 11 "The second bomb hit Nagasaki, again three kilometers away," — the harbour wide
  hit: W.hit,                    // 1285 the cloud starts to rise beyond the hills
  after: at("away#2") - 6,       //      "and again, he survived." — the office after the blast (xfade)
  survived: W.survived2,         // 1400 he is up, alive
  end: SEG.rhyme,                // 1420
};
