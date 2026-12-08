// GH04 road (agent C): helpers shared by the truck shots — the ranger at an age / scorch count, truck motion along
// the road (position integrated from a speed curve), truck-space <-> world, a soft cab fill light.
import React, { useMemo } from "react";
import * as THREE from "three";
import { Person, PersonProps } from "../../cast3d/Person";
import { RANGER } from "../../videos/lightning/cast";
import { roadFrame, ry, roadPt, rcD, ryD } from "./layout";
import { truckToWorld } from "./truck";
import type { V3 } from "../util";

/** the hero with the hat scorch count (the storm kit adds `scorch` to <Person>; passed through untyped until then) */
/** the ranger; a warm face fill rides with the head by default (storm kit `fill`, 0.9) so the face never goes dark brown */
export const Ranger: React.FC<Omit<PersonProps, "spec"> & { scorch?: number }> = ({ scorch, fill = 0.9, ...p }) => {
  const extra = (scorch === undefined ? {} : { scorch }) as object;
  return <Person spec={RANGER} fill={fill} {...p} {...extra} />;
};

export type TruckPose = { p: V3; yaw: number; pitch: number; dist: number };
/** truck pose on the road at x, lane offset d, plus an extra yaw (rad) and the distance driven for the wheels */
export const truckOnRoad = (x: number, d: number, dist: number, yawAdd = 0): TruckPose => {
  const fr = roadFrame(x, d);
  return { p: fr.p, yaw: fr.yaw + yawAdd, pitch: fr.pitch, dist };
};
/** distance along x travelled by frame f, for a speed curve v(f) in m/s (integrated per frame from f0) */
export function integrate(v: (f: number) => number, f0: number, f: number) {
  let s = 0;
  const n = Math.floor(f - f0);
  for (let i = 0; i < n; i++) s += v(f0 + i + 0.5) / 30;
  s += (v(f0 + n + 0.5) / 30) * (f - f0 - n);
  return s;
}
/** truck space -> world for a pose */
export const TW = (tp: TruckPose, local: V3): V3 => truckToWorld(tp.p, tp.yaw, tp.pitch, local);
/** heading-aware road point for the camera (x, d at the road height + h) */
export const camRoad = (x: number, d: number, h: number): V3 => roadPt(x, d, ry(x) + h);
export { rcD, ryD };

/** a soft light inside the cab (daylight through the windows); in truck space */
export const CabFill: React.FC<{ at?: V3; color?: string; i?: number; dist?: number }> = ({ at = [0.2, 1.9, 0.3], color = "#dfe8f2", i = 1.2, dist = 3.5 }) => {
  const l = useMemo(() => new THREE.PointLight(color, i, dist, 1.6), [color, i, dist]);
  l.intensity = i;
  return <primitive object={l} position={at} />;
};
