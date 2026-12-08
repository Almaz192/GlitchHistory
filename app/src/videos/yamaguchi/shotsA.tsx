// Glitch History 03 "Yamaguchi" — part A, the hook (shots 1-2) [0, SEG.bureau):
//   1 "Only two atomic bombs have ever been used in war," — high above a sea of clouds at dawn; a slow glide toward the
//     horizon, where two stylised atomic clouds rise far away: the left one first (on "two"), then the right one.
//   2 "and only one man is officially known to have survived both of them." — the camera comes down out of the sky to a
//     grassy hilltop poking out of the clouds: one man stands there between the two far clouds, facing us, calm, the
//     wind in his shirt and the grass; a slow push in to his face.
// One continuous crane over both shots (no cut): the camera path is one key list smoothed over the whole hook
// (Gaussian sigma 12, camera.ts cameraSmooth) and both shots read it with their own smoothing off (smooth: 0), so the
// boundary at SEG.oneMan is invisible. World: world/yama/aboveClouds.tsx. Cast: cast3d/cast_yama.ts (HERO).
import React from "react";
import type { Shot } from "../../engine/Stage";
import { cameraSmooth, CamKey, CamState } from "../../engine/camera";
import { GH_GRADES } from "../../world/moods";
import { AboveClouds, HILL_TOP, ABOVE_WIND_YAW } from "../../world/yama/aboveClouds";
import { YamaPerson, HERO, YAMA_EXPRS, YAMA_POSES } from "../../cast3d/cast_yama";
import { SEG, T } from "./timeline";

const at = T.at;
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const ramp = (f: number, a: number, b: number) => clamp01((f - a) / (b - a));

// ================================================================ beats
export const HOOK = {
  cloudL: at("two") - 3,            // the left cloud starts on "two"
  cloudR: at("bombs") + 2,          // the right one on "bombs"
  oneMan: SEG.oneMan,
  end: SEG.bureau,
};
/** growth of the two far clouds at frame f (also used by the name reveal, held near full) */
export const hookClouds = (f: number) => ({ tL: Math.pow(ramp(f, HOOK.cloudL, HOOK.cloudL + 215), 0.85), tR: Math.pow(ramp(f, HOOK.cloudR, HOOK.cloudR + 215), 0.85) });

// ================================================================ the camera (one crane over both shots)
// Positions glide along one key list (cameraSmooth). The aim is NOT a lerp of look points (a far horizon point lerped
// to a near face swings the frame): it is a blend of two directions, "level toward the far clouds" and "at his face",
// so the man rises into the frame from below as the camera comes down, with both far clouds kept above him.
type V3 = [number, number, number];
const FACE: V3 = [HILL_TOP[0], HILL_TOP[1] + 1.27, HILL_TOP[2]];
const AIM_FAR: V3 = [0, -420, -14000];               // a hair below the horizon, between the two clouds
const AIM_FACE: V3 = [0, FACE[1] - 0.28, 0];
const KEYS: CamKey[] = [
  { f: 0, pos: [14, 232, 560], look: AIM_FAR, fov: 36 },
  { f: 4, dur: 118, pos: [0, 40.5, 50], look: AIM_FAR, fov: 33 },               // down out of the sky to the hilltop
  { f: 118, dur: 82, pos: [0, FACE[1] - 0.12, 5.4], look: AIM_FAR, fov: 30 },  // in toward him
  { f: 192, dur: 50, pos: [0, FACE[1] - 0.16, 3.9], look: AIM_FAR, fov: 29 },  // the last slow push to his face
];
const HI = HOOK.end + 40;   // keep gliding while the next shot fades in
const sstep = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
const norm3 = (v: V3): V3 => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const sub3 = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const hookCam = (f: number): CamState => {
  const c = cameraSmooth(KEYS, f, undefined, 12, 0, HI);
  const p = c.pos as V3;
  const w = sstep((f - 98) / 92);
  const a = norm3(sub3(AIM_FAR, p)), b = norm3(sub3(AIM_FACE, p));
  const d = norm3([a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w, a[2] + (b[2] - a[2]) * w]);
  const L = Math.max(4, Math.hypot(...sub3(AIM_FACE, p)));
  return { ...c, look: [p[0] + d[0] * L, p[1] + d[1] * L, p[2] + d[2] * L] };
};

/** the morning grade, a little less saturated (warm dawn light on the skin) */
export const HOOK_GRADE = { ...GH_GRADES.morning, sat: [0.96, 0.98, 0.98] as [number, number, number] };

// ================================================================ the man
const heroAt = (f: number) => ({
  spec: HERO, position: HILL_TOP, rotationY: 0, t: f / 30,
  pose: YAMA_POSES.standCalm, expr: YAMA_EXPRS.serene, look: [2, 3] as [number, number], catchlight: 0.75,
  wind: 0.65, windYaw: ABOVE_WIND_YAW,
});

const scene = (f: number) => {
  const c = hookClouds(f);
  return (
    <>
      <AboveClouds f={f} tL={c.tL} tR={c.tR} wind={0.6} />
      <YamaPerson {...heroAt(f)} />
    </>
  );
};
const camFn = { pos: (f: number) => hookCam(f).pos, look: (f: number) => hookCam(f).look, fov: (f: number) => hookCam(f).fov };

export function shotsAHook(): Shot[] {
  const base = { look: "golden" as const, ink: false, bloom: 0.5, smooth: 0, grade: HOOK_GRADE };
  return [
    {
      ...base, id: "a1-clouds", from: 0, to: HOOK.oneMan,
      cam: [{ f: 0, ...camFn }],
      scene: ({ f }) => scene(f),
    },
    {
      ...base, id: "a2-man", from: HOOK.oneMan, to: HOOK.end,
      cam: [{ f: HOOK.oneMan, ...camFn }],
      dof: { blur: (f) => 7 * ramp(f, 150, 196), focus: () => FACE },
      scene: ({ f }) => scene(f),
    },
  ];
}
