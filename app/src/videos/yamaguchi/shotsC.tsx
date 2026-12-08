// Video 03 "Yamaguchi" — part C (agent C): shots 7-11, the train home and Nagasaki, tiling [SEG.train, SEG.rhyme).
//   7  shotsC_train    c7-coast, c7-cabin
//   8  shotsC_office   c8-bureau
//   9  shotsC_office   c9-tell, c9-boss
//   10 shotsC_office   c10-flash
//   11 shotsC_harbour  c11-harbour, then shotsC_office c11-after
import type { Shot } from "../../engine/Stage";
import { trainShots } from "./shotsC_train";
import { officeShots } from "./shotsC_office";
import { harbourShots } from "./shotsC_harbour";

export function shotsCShots(): Shot[] {
  const o = officeShots();
  return [...trainShots(), o.bureau, o.tell, o.boss, o.flash, ...harbourShots(), o.after];
}
