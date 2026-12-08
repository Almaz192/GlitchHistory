// GH04 shot registry (owner: agent F). Every shots file written by the other agents is wired in HERE (one import +
// one entry); Gh04.tsx falls back to labelled placeholder shots for every entry that is `undefined`, so the video always
// assembles. Remotion cannot import a missing file, so an entry is switched on only once its file exists.
// Keys = the exported functions of the shots files (BUILD_BRIEF.md). Shot 11 (the name reveal) lives in reveal.tsx.
import type { Shot } from "../../engine/Stage";
import { shots1 } from "./shots1_hook";
import { shots2 } from "./shots2_tower";
import { shots3 } from "./shots3_truck";
import { shots4 } from "./shots4_yard";
import { shots5a } from "./shots5a_office";
import { shots5b } from "./shots5b_can";
import { shots6 } from "./shots6_chase";
import { shots7 } from "./shots7_coworkers";
import { shots8 } from "./shots8_trail";
import { shots9 } from "./shots9_pond";
import { shots10 } from "./shots10_storm";
import { shots10b } from "./shots10b_hats";

export type ShotsFn = () => Shot[];
export const SHOTS_FNS: Record<string, ShotsFn | undefined> = {
  shots1: shots1,    // shots1_hook.tsx      1a, 1b            (agent A)
  shots2: shots2,    // shots2_tower.tsx     2a, 2b, 2c        (agent B)
  shots3: shots3,    // shots3_truck.tsx     3a, 3b, 3c        (agent C)
  shots4: shots4,    // shots4_yard.tsx      4                 (agent D)
  shots5a: shots5a,   // shots5a_office.tsx   5a                (agent D)
  shots5b: shots5b,   // shots5b_can.tsx      5b                (agent C)
  shots6: shots6,    // shots6_chase.tsx     6a, 6b, 6c        (agent C)
  shots7: shots7,    // shots7_coworkers.tsx 7                 (agent D)
  shots8: shots8,    // shots8_trail.tsx     8                 (agent A)
  shots9: shots9,    // shots9_pond.tsx      9a, 9b            (agent B)
  shots10: shots10,   // shots10_storm.tsx    10a               (agent A)
  shots10b: shots10b,  // shots10b_hats.tsx    10b               (agent D)
};
