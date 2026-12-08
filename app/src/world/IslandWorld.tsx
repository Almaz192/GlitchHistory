// <IslandWorld>: everything around the island in one element (sky, clouds, sea, island, lights, clip range), for shot 1
// (golden morning, gliding down from ~400 m) and the end of shot 5 (night, rising back up). Put the jungle patch
// (<JungleCanopy>/<JungleFloor> at ISLAND_SPOT) and the cast next to it.
import React from "react";
import { useStage } from "../engine/context";
import { Island, islandHeight, ISLAND_SPOT } from "./island";
import { WorldLights } from "./lights";
import { MoodArg, moodOf } from "./moods";
import { Ocean } from "./ocean";
import { Clouds, CloudSpec, Sky } from "./sky";
import { clamp, lerp3, nearFor, setClock, smooth, useCamRange, V3 } from "./util";
import { setLeafLight } from "./foliage";
import { useThree } from "@react-three/fiber";

/** a cloud field for the morning approach: some puffs on the glide path (the camera passes them), the rest far out */
export const MORNING_CLOUDS: CloudSpec[] = [
  { at: [-430, 240, 330], size: 60 }, { at: [-300, 185, 150], size: 50 }, { at: [-200, 150, 290], size: 55 },
  { at: [-560, 300, 30], size: 110 }, { at: [-90, 230, 340], size: 70 }, { at: [260, 260, -180], size: 150 },
  { at: [520, 300, -420], size: 260 }, { at: [900, 320, -60], size: 300 }, { at: [700, 340, -900], size: 380 },
  { at: [-200, 300, -700], size: 260 }, { at: [1500, 380, -700], size: 460 }, { at: [400, 400, -1700], size: 520 },
  { at: [-900, 360, -400], size: 360 }, { at: [1200, 360, 600], size: 320 },
];
export const NIGHT_CLOUDS: CloudSpec[] = [
  { at: [700, 300, -900], size: 240, flat: 0.25 }, { at: [-900, 280, -700], size: 260, flat: 0.25 }, { at: [1400, 340, -1900], size: 420, flat: 0.25 },
  { at: [-1700, 360, -1500], size: 380, flat: 0.25 }, { at: [-300, 260, 900], size: 300, flat: 0.25 },
];

export type IslandWorldProps = {
  mood: MoodArg;
  clouds?: CloudSpec[];
  wind?: number;
  shadowTarget?: V3;        // default: the jungle spot
  far?: number;             // camera far (default 9000)
};
/** the camera's height above the island ground (drives near plane and shadow box) */
export const clearanceAt = (p: V3) => p[1] - Math.max(0, islandHeight(p[0], p[2]));

export const IslandWorld: React.FC<IslandWorldProps> = ({ mood, clouds = MORNING_CLOUDS, wind = 0.35, shadowTarget, far = 9000 }) => {
  const st = useStage();
  const { camera } = useThree();
  const m = moodOf(mood);
  const cl = clearanceAt(st.cam.pos);
  useCamRange(nearFor(cl), far);
  setClock(st.f, wind, 0);
  setLeafLight(m.sunDir, m.leafLift, camera);
  // shadow box: tight in the jungle, the whole island from high up; centred between the spot and what the camera sees
  const S = clamp(cl * 1.25, 34, 520);
  const t = shadowTarget ?? lerp3(ISLAND_SPOT, [st.cam.look[0], ISLAND_SPOT[1], st.cam.look[2]], smooth(40, 300, cl));
  return (
    <>
      <WorldLights mood={m} target={t} shadowSize={S} />
      <Sky mood={m} />
      {clouds.length ? <Clouds mood={m} clouds={clouds} /> : null}
      <Ocean mood={m} />
      <Island />
    </>
  );
};
