// Gh04D: agent D's test composition — shots 4, 5a, 7a/7b, 10b on the real timeline (frames outside them show the
// nearest of these shots). Crossfades are kept only where two of these shots are adjacent.
import React from "react";
import { Shots } from "../../engine";
import type { Shot } from "../../engine/Stage";
import { shots4 } from "./shots4_yard";
import { shots5a } from "./shots5a_office";
import { shots7 } from "./shots7_coworkers";
import { shots10b } from "./shots10b_hats";
import { TOTAL } from "./timeline";

const all = (): Shot[] => {
  const list = [...shots4(), ...shots5a(), ...shots7(), ...shots10b()];
  return list.map((s, i) => (i > 0 && list[i - 1].to === s.from ? s : { ...s, xfade: undefined }));
};
export const GH04_D_FRAMES = TOTAL;
export const Gh04D: React.FC = () => <Shots shots={all()} background="#000" />;
