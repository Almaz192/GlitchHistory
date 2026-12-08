// Glitch History 03 "Yamaguchi" — part A, the ending [SEG.rhyme, TOTAL):
//   12 "One forgotten stamp sent him back into the first one, and the train home took him to the second."
//     e12-stamp  the rhyme: the same insert as shot 4 (agent B's b4-stamp scene, replayed with the press on "STAMP"),
//                closer: the inked hanko comes down and leaves the round red seal; a slow push in to the seal.
//     e12-coast  (dissolve on "and the train home") the dark steam train along the coast seen from over the sea; the
//                camera cranes up and back: behind the hills, far away at the left and right edges of the frame, the
//                two clouds (the left one first, the right one second, as in the hook), the line of the train between.
//   13 "His name was Tsutomu Yamaguchi." + the two real photos
//     e13-name   (xfade) back above the clouds: the man on the hilltop between the two far clouds, a slow push in as
//                in shot 2; reveal.tsx unlocks his name, then the two prints slide in and hold to TOTAL.
// World: world/yama/aboveClouds.tsx (hook world), world/yama/trainCoast.tsx + train.tsx (agent C), the bureau stamp
// scene from shotsB_bureau.tsx (agent B, imported). Every camera is one slow continuous move.
import React from "react";
import type { Shot, ShotCtx } from "../../engine/Stage";
import type { CamKey, V3 } from "../../engine/camera";
import { AboveClouds, HILL_TOP, ABOVE_WIND_YAW } from "../../world/yama/aboveClouds";
import { Mushroom } from "../../world/yama/mushroom";
import { YamaTrain } from "../../world/yama/train";
import { COAST, DAWN, DAWN_GRADE, YamaCoast } from "../../world/yama/trainCoast";
import { StampDesk, Hanko, HANKO, sealPoint } from "../../world/yama/hiroshimaProps";
import { YamaPerson, HERO, YAMA_EXPRS, YAMA_POSES } from "../../cast3d/cast_yama";
import { BB, stampShots } from "./shotsB_bureau";
import { BUREAU_GRADE } from "./shotsB_kit";
import { HOOK_GRADE } from "./shotsA";
import { YamaReveal } from "./reveal";
import { SEG, TOTAL, W } from "./timeline";

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const ramp = (f: number, a: number, b: number) => clamp01((f - a) / (b - a));
const sstep = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const add3 = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

// ================================================================ beats
export const END = {
  rhyme: SEG.rhyme,              // 1420 (xfade from shot 11)
  press: W.stamp2,               // 1438 "STAMP": the seal touches the paper
  coast: W.trainHome - 16,       // 1495: dissolve to the train ("and the train home")
  name: SEG.name,                // 1581 (xfade back above the clouds)
  end: TOTAL,
};

// ================================================================ e12-stamp: the rhyme of the shot 4 insert
// Agent B's b4-stamp scene is a pure function of its frame: replay it with B's press frame landing on "stamp".
const B_STAMP = stampShots().find((s) => s.id === "b4-stamp");
const toB = (f: number) => f - END.press + BB.press;
const SEAL = sealPoint();
const stampScene = (c: ShotCtx) => B_STAMP
  ? B_STAMP.scene({ ...c, f: toB(c.f) })
  : (<>
    <StampDesk seal={ramp(c.f, END.press + 5, END.press + 8)} />
    <Hanko position={[SEAL[0], SEAL[1] + 0.002 + 0.12 * (1 - sstep(ramp(c.f, END.press - 14, END.press))) + 0.12 * sstep(ramp(c.f, END.press + 6, END.press + 16)), SEAL[2]]} inked={1} />
  </>);
void HANKO;
const stampShot: Shot = {
  id: "e12-stamp", from: END.rhyme, to: END.coast, look: "interior", ink: false, bloom: 0.5, xfade: 12, grade: BUREAU_GRADE,
  cam: [
    { f: END.rhyme, pos: add3(SEAL, [0.1, 0.33, -0.44]), look: add3(SEAL, [0, 0.07, 0]), fov: 32 },
    { f: END.rhyme + 2, dur: END.coast + 14 - END.rhyme - 2, pos: add3(SEAL, [0.06, 0.24, -0.31]), look: add3(SEAL, [0, 0.035, 0]), fov: 29 },
  ],
  dof: { blur: 6, focus: () => SEAL },
  scene: stampScene,
};

// ================================================================ e12-coast: the train home between the two far clouds
/** the loco front along +x (moves left to right, toward the right cloud = the second) */
/** C's dawn, a touch brighter on the land (the low sun is behind the camera, over the sea) */
const DAWN_LAND = { ...DAWN, sunI: 3.1, hemiI: 1.25, fogNear: 60, fogFar: 1500 };
const trainS = (f: number) => -6 + 0.34 * (f - END.coast);
/** the two far clouds behind the hills (world: track along x at z 0, sea toward +z, hills toward -z) */
const FAR = { left: [-1450, -20, -7400] as V3, right: [1500, -20, -7600] as V3, scale: 16 };
type Ang = { pos: V3; pitch: number; yaw: number; fov: number };
const C0: Ang = { pos: [-4, 12, 110], pitch: 1.2, yaw: -3, fov: 34 };
const C1: Ang = { pos: [0, 92, 420], pitch: -3.2, yaw: 0, fov: 40 };
/** crane up and back: the distance grows geometrically (a steady pull-out), eased at both ends */
const coastAng = (f: number): Ang => {
  const k = sstep(ramp(f, END.coast, END.name + 14));
  const z = C0.pos[2] * Math.pow(C1.pos[2] / C0.pos[2], k), u = (z - C0.pos[2]) / (C1.pos[2] - C0.pos[2]);
  return { pos: [lerp(C0.pos[0], C1.pos[0], u), lerp(C0.pos[1], C1.pos[1], u), z], pitch: lerp(C0.pitch, C1.pitch, u), yaw: lerp(C0.yaw, C1.yaw, k), fov: lerp(C0.fov, C1.fov, u) };
};
/** the look point 1 km ahead along (yaw, pitch), looking toward -z */
const aheadOf = (a: Ang): V3 => {
  const p = (a.pitch * Math.PI) / 180, y = (a.yaw * Math.PI) / 180;
  return [a.pos[0] + 1000 * Math.sin(y) * Math.cos(p), a.pos[1] + 1000 * Math.sin(p), a.pos[2] - 1000 * Math.cos(y) * Math.cos(p)];
};
const coastShot: Shot = {
  id: "e12-coast", from: END.coast, to: END.name, look: "golden", ink: false, bloom: 0.6, xfade: 14, grade: DAWN_GRADE,
  cam: [{ f: END.coast, pos: (f) => coastAng(f).pos, look: (f) => aheadOf(coastAng(f)), fov: (f) => coastAng(f).fov }],
  scene: ({ f }) => (
    <>
      <YamaCoast mood={DAWN_LAND} shadowTarget={[trainS(f) - 25, COAST.trackY, 0]} shadowSize={60} near={0.5} far={16000} />
      <group position={[0, COAST.trackY, 0]}><YamaTrain f={f} sAt={trainS} cars={4} lamp={0.5} /></group>
      <Mushroom t={0.97} scale={FAR.scale} pos={FAR.left} time={f / 30} sunDir={DAWN.sunDir} haze={DAWN.haze} hazeAmt={0.42} seed={11} lean={0.04} />
      <Mushroom t={0.95} scale={FAR.scale * 0.94} pos={FAR.right} time={f / 30 + 3} sunDir={DAWN.sunDir} haze={DAWN.haze} hazeAmt={0.44} seed={12} lean={0.05} rotY={70} />
    </>
  ),
};

// ================================================================ e13-name: back on the hilltop, the name, the photos
const FACE: V3 = [HILL_TOP[0], HILL_TOP[1] + 1.27, HILL_TOP[2]];
const NAME_KEYS: CamKey[] = [
  { f: END.name, pos: [0, FACE[1] + 0.22, 8.4], look: [0, FACE[1] + 0.22 - 10, -1000], fov: 29 },
  { f: END.name + 2, dur: END.end - END.name + 10, pos: [0, FACE[1] + 0.2, 6.8], look: [0, FACE[1] + 0.2 - 10, -1000], fov: 29 },
];
const nameShot: Shot = {
  id: "e13-name", from: END.name, to: END.end, look: "golden", ink: false, bloom: 0.5, xfade: 14, grade: HOOK_GRADE,
  cam: NAME_KEYS,
  dof: { blur: 5, focus: () => FACE },
  scene: ({ f }) => (
    <>
      <AboveClouds f={f} tL={1} tR={1} mushTime={f / 30} wind={0.6} />
      <YamaPerson spec={HERO} position={HILL_TOP} rotationY={0} t={f / 30} pose={YAMA_POSES.standCalm} expr={YAMA_EXPRS.serene}
        look={[0, 2]} catchlight={0.75} wind={0.65} windYaw={ABOVE_WIND_YAW} />
    </>
  ),
  overlay: ({ f }) => <YamaReveal f={f} />,
};

export function shotsAEnd(): Shot[] {
  return [stampShot, coastShot, nameShot];
}
