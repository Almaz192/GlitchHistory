// GH04 road (agent C): the storm kit (world/storm, agent A) dressed for the mountain road. <Sky69> goes into
// <RoadWorld sky>: the slate storm deck + the layered Blue Ridge beyond the valley, flashing toward each strike.
// <CabRain>: rain boxes around (not inside) the truck cab for the in-cab shots. All set during render.
import React from "react";
import type { V3 } from "../util";
import { BlueRidge, Rain, StormSky, strikeEnv } from "../storm";
import type { TruckPose } from "./stage";
import { TW } from "./stage";

export type Strike = { at: number; top: V3; k?: number };
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** max flash envelope of a list of strikes at frame f */
export const flashOf = (f: number, strikes: Strike[]) => strikes.reduce((m, s) => Math.max(m, strikeEnv(f, s.at) * (s.k ?? 1)), 0);

/** storm deck + Blue Ridge for the road (pass into <RoadWorld sky>) */
export const Sky69: React.FC<{ f: number; cam: V3; strikes?: Strike[]; cover?: number; ridge?: number }> = ({ f, cam, strikes = [], cover = 0.86, ridge = 1 }) => {
  const fl = strikes.slice(0, 4).map((s) => ({ dir: sub(s.top, cam), amount: strikeEnv(f, s.at) * (s.k ?? 1) }));
  const e = flashOf(f, strikes);
  const hit = strikes.find((s) => strikeEnv(f, s.at) > 0);
  return (<>
    <StormSky tint="day" cover={cover} flash={fl} />
    {ridge > 0 && <BlueRidge center={[0, 2, 0]} tint="day" near={1500} far={14000} base={-330} crest={[-2.6, 0.7]} flash={e * 0.6} flashAt={hit?.top ?? [0, 0, 2000]} />}
  </>);
};
/** rain outside the cab: in front of the windshield and beside both doors (fixed boxes riding with the truck) */
export const CabRain: React.FC<{ tp: TruckPose; flash?: number; amount?: number }> = ({ tp, flash = 0, amount = 1 }) => (<>
  <Rain tint="day" amount={amount} flash={flash} area={{ center: TW(tp, [7.2, 2.2, 0]), size: [4, 3.5, 6] }} count={7000} seed={3} />
  <Rain tint="day" amount={amount} flash={flash} area={{ center: TW(tp, [0, 2.2, -5.4]), size: [5, 3.5, 3.6] }} count={5000} seed={5} />
  <Rain tint="day" amount={amount} flash={flash} area={{ center: TW(tp, [0, 2.2, 5.4]), size: [5, 3.5, 3.6] }} count={5000} seed={7} />
</>);
