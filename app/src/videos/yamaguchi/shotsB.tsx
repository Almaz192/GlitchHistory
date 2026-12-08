// Glitch History 03 "Yamaguchi" — part B (owner: agent B): shots 3-6, Hiroshima, 6 August 1945.
// Contract: shotsBShots() tiles [SEG.bureau, SEG.train) exactly:
//   b3-bureau, b3-calendar (shotsB_bureau.tsx) -> b4-street (shotsB_river.tsx) -> b4-stamp insert (shotsB_bureau.tsx)
//   -> b5-turn, b6-cloud, b6-wave, b6-alive (shotsB_river.tsx). Worlds: world/yama/hiroshima*.tsx.
import type { Shot } from "../../engine/Stage";
import { bureauShots, stampShots } from "./shotsB_bureau";
import { streetShots, riverShots } from "./shotsB_river";

export function shotsBShots(): Shot[] {
  return [...bureauShots(), ...streetShots(), ...stampShots(), ...riverShots()];
}
