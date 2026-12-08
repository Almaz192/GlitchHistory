// Part A in the Salon Carré (floor y = 7), v2 (slow single moves, dissolves between shots):
//   a2-lift   [SEG.theft, LIFT_END)   one calm side dolly: on a step stool, the man in the white work coat glances
//             round nervously, then lifts the frame up off its hooks; the top tips toward him, four hooks show behind
//             it; he glances at us. (Enters by a dissolve from the hook's push into her face.)
//   a4-empty  [SEG.chase, EMPTY_END)  slow push to the empty spot (paler patch, four hooks); visitors stroll past.
//   a4-painter[EMPTY_END, PAINTER_END) the painter at his easel looks up - shock (slow push on his face).
//   a4-hooks  [PAINTER_END, HOOKS_END) over his shoulder, a slow push to the four empty hooks.
import React from "react";
import type { Shot } from "../../engine/Stage";
import type { V3 } from "../../engine/camera";
import { Person, PersonProps } from "../../cast3d/Person";
import type { PersonSpec } from "../../cast3d/spec";
import { THIEF, PAINTER, GENDARMES, MONA_EXPRS } from "../../cast3d/cast_mona";
import { person1911 } from "../../cast3d/crowd";
import { MONA_POSES } from "../../cast3d/poses_mona";
import { Easel, Palette, Brush, atHand } from "../../cast3d/props_mona";
import { SalonCarre, SALON, MonaLisa, MONA_H, lvGrade } from "../../world/louvre";
import { SEG, T } from "./timeline";
import { CamOut, CamRange, StepStool, STOOL_H, add, clamp01, keyCam, ramp, toLocal, tw, walkAt, WalkSpec } from "./shotsA_kit";

const at = T.at;
const Y = SALON.y;
const camKeys = (c: (f: number) => CamOut, f0: number): Shot["cam"] => [{ f: f0, pos: (f) => c(f).pos, look: (f) => c(f).look, fov: (f) => c(f).fov }];

// ================================================================ a2-lift
export const LIFT = {
  start: SEG.theft,
  glance: at("white") - 4,         // "a man in a WHITE work coat": a nervous glance round
  up: at("lifted") + 6,            // lift up off the hooks
  off: at("off#1") - 6,            // the top tips toward him: four hooks show
  look: at("wall#1") - 2,          // glance at us
  end: 0,
};
LIFT.end = at("but#1") - 7;
export const LIFT_END = LIFT.end;
const STOOL: V3 = [9.0, Y, -15.47];
const WALL_AT: V3 = [SALON.mona[0], SALON.mona[1], SALON.z0 + 0.1];
const FRAME_B = 0.11, HALF_H = MONA_H / 2 + FRAME_B;
const liftOffset = (f: number): V3 => [0, 0.1 * ramp(f, LIFT.up, LIFT.up + 16) - 0.12 * ramp(f, LIFT.look, LIFT.end + 12), 0.06 * ramp(f, LIFT.off, LIFT.off + 16)];
const liftTilt = (f: number) => -0.2 * ramp(f, LIFT.off, LIFT.off + 18);
const paintingAt = (f: number): V3 => add(WALL_AT, liftOffset(f));
/** the lifted painting, rotated about its bottom bar */
const LiftedMona: React.FC<{ f: number }> = ({ f }) => {
  const c = paintingAt(f);
  return (
    <group position={[c[0], c[1] - HALF_H, c[2]]} rotation={[liftTilt(f), 0, 0]}>
      <MonaLisa at={[0, HALF_H, 0]} />
    </group>
  );
};
const ON_STOOL: V3 = [STOOL[0], Y + STOOL_H, STOOL[2]];
/** on the stool facing the wall, hands under the frame's bottom corners */
export function thiefLift(f: number): PersonProps {
  const base: PersonProps = { spec: THIEF, position: ON_STOOL, rotationY: 180, t: f / 30 };
  const c = paintingAt(f), yb = c[1] - HALF_H - 0.03, zb = c[2] + 0.04;
  const back = ramp(f, LIFT.off, LIFT.off + 16);
  const hand = (s: number): V3 => toLocal(base, [c[0] + s * 0.27, yb, zb]);
  const strain = Math.sin(Math.PI * clamp01((f - LIFT.up) / 20));
  const glance = ramp(f, LIFT.look - 4, LIFT.look + 8);
  return {
    ...base,
    pose: { spine: [2 - 7 * back, 0, 0], neck: [-4, 0, 0], head: [-6, 0, 0], hipL: [0, 0, 3], hipR: [0, 0, -3] },
    reachL: { hand: hand(-1), pole: [0.8, -0.5, -0.4], rot: [-60, 0, 0] },
    reachR: { hand: hand(1), pole: [-0.8, -0.5, -0.4], rot: [-60, 0, 0] },
    expr: [[MONA_EXPRS.nervous, 0.5 + 0.5 * glance], [MONA_EXPRS.focused, 0.6 * (1 - glance)], ["determined", strain * 0.7]],
    look: [tw(f, [[LIFT.start, -24], [LIFT.glance, -62], [LIFT.glance + 18, -56], [LIFT.up - 4, -30], [LIFT.look - 4, -30], [LIFT.look + 8, -66]]), tw(f, [[LIFT.start, 10], [LIFT.glance, -4], [LIFT.up, 14], [LIFT.look + 8, -6]])],
    catchlight: 0.8,
  };
}
/** one calm side dolly (slightly in and toward his profile) */
const camLift = keyCam([
  { f: LIFT.start, pos: [11.45, 8.6, -15.66], look: [9.0, 8.95, -15.58], fov: 42 },
  { f: LIFT.end + 12, pos: [11.1, 8.68, -15.7], look: [9.0, 8.95, -15.6], fov: 40 },
], { free0: true, free1: true });
export const liftShot: Shot = {
  id: "a2-lift", from: LIFT.start, to: LIFT.end, xfade: 12, smooth: 12, ink: false, look: "interior", bloom: 0.55,
  cam: camKeys(camLift, LIFT.start),
  grade: lvGrade("salon"),
  dof: { blur: 5, focus: (f) => camLift(f).look },
  scene: ({ f }) => (
    <>
      <CamRange near={0.03} far={300} />
      <SalonCarre mona="gone" />
      <StepStool at={STOOL} />
      <LiftedMona f={f} />
      <Person {...thiefLift(f)} />
    </>
  ),
};

// ================================================================ a4: the empty spot, the painter, four hooks
export const S4 = {
  start: SEG.chase,
  painter: at("until") - 3,        // the painter at his easel
  found: at("found"),              // he looks up: shock
  hooks: at("four#1") + 1,         // over his shoulder: four empty hooks
  end: at("the#10") - 1,           // -> the police (v3 voice: one more "the" before it)
};
export const EMPTY_END = S4.painter, PAINTER_END = S4.hooks, HOOKS_END = S4.end;
const VISITORS: { spec: PersonSpec; w: WalkSpec }[] = [3, 12, 21].map((seed, i) => {
  const lr = i % 2 ? 1 : -1, z = -14.55 + i * 0.12, t0 = S4.start - 250 + i * 22;
  return { spec: person1911(seed).spec, w: { path: [[9 - lr * 6.5, Y, z], [9 + lr * 6.5, Y, z + 0.2]] as V3[], dist: [[t0, 0], [t0 + 480, 13]] as [number, number][], speed: 0.78 } };
});
/** "Nobody noticed for a whole day": a museum guard in uniform strolls past the empty spot, yawning, not looking */
const GUARD: PersonSpec = {
  ...GENDARMES[0], id: "museumGuard", head: "#cfa47a", headShape: "wide", face: { moustache: "brush", stubble: 0.15 },
  hat: { kind: "kepi", color: "#2c3346", band: "#a08a5a", peak: "#15171c" },
  top: { kind: "uniform", color: "#2f3850", sleeves: "long", collar: true, buttons: "#c8a858" },
  bottom: { kind: "trousers", color: "#262c3c" }, build: 1.1, seed: 791,
};
const GUARD_WALK: WalkSpec = { path: [[10.25, Y, -13.75], [6.5, Y, -13.6]], dist: [[S4.start - 12, 0], [S4.painter + 14, 1.95]], speed: 0.78 };
const YAWN = at("whole") - 6;
function guardA4(f: number): PersonProps {
  const wk = walkAt(GUARD_WALK, f);
  const yawn = Math.sin(Math.PI * clamp01((f - YAWN) / 30));
  return {
    spec: GUARD, position: wk.pos, rotationY: wk.yaw, t: f / 30,
    pose: [{ pose: "walk", t: wk.t }, { pose: MONA_POSES.handsBack, mask: "arms" }],
    expr: [[MONA_EXPRS.bored, 1 - yawn], [{ shut: 1, shutC: 0.6, mouthO: 1, mouthW: 0.42, browY: 0.04, browTilt: -0.2 }, yawn]],
    look: [tw(f, [[S4.start, 42], [YAWN, 34], [YAWN + 30, 46]]), tw(f, [[S4.start, -2], [YAWN + 4, 10], [YAWN + 26, -2]])],
    catchlight: 0.8,
  };
}
const EASEL: V3 = [9.15, Y, -12.75];
const PAINTER_AT: V3 = [9.25, Y, -12.05];
function painterA4(f: number): PersonProps {
  const shock = ramp(f, S4.found - 2, S4.found + 8);
  return {
    spec: PAINTER, position: PAINTER_AT, rotationY: 188, t: f / 30,
    pose: [MONA_POSES.paint, { pose: MONA_POSES.shocked, w: shock }],
    expr: [["gentle", 1 - shock], [MONA_EXPRS.shocked, shock]],
    look: [tw(f, [[S4.painter, -10], [S4.found - 8, -6], [S4.found + 2, 4]]), tw(f, [[S4.painter, -14], [S4.found - 8, -12], [S4.found + 2, 16]])],
    blink: f > S4.found ? 0 : undefined,
    attach: (M) => <><Palette matrix={atHand(M, "L", [0.0, 0.0, 0.03])} /><group matrixAutoUpdate={false} matrix={M.haR}><Brush /></group></>,
  };
}
const HOOK_C: V3 = [WALL_AT[0], WALL_AT[1] + 0.15, SALON.z0 + 0.06];
const camEmpty = keyCam([
  { f: S4.start, pos: [9.95, 8.62, -9.4], look: [9.1, 8.75, -16], fov: 46 },
  { f: S4.painter + 12, pos: [9.55, 8.62, -9.95], look: [8.95, 8.75, -16], fov: 45 },
], { free0: true, free1: true });
const camPainter = keyCam([
  { f: S4.painter, pos: [8.28, 8.62, -14.25], look: [9.25, 8.34, -12.0], fov: 42 },
  { f: S4.hooks + 12, pos: [8.5, 8.52, -13.85], look: [9.25, 8.3, -12.05], fov: 38 },
], { free0: true, free1: true });
const camHooks = keyCam([
  { f: S4.hooks, pos: [9.68, 8.85, -11.55], look: [9.0, 9.1, -15.95], fov: 40 },
  { f: S4.end + 12, pos: [9.25, 9.0, -13.1], look: [9.0, 9.12, -15.95], fov: 38 },
], { free0: true, free1: true });
/** a whole day: the skylight light slowly fades from day toward evening */
const dayLight = (f: number) => 1 - 0.5 * ramp(f, S4.start, S4.painter + 12);
const A4Scene: React.FC<{ f: number; visitors?: boolean; painter?: boolean; day?: boolean; guard?: boolean }> = ({ f, visitors, painter, day, guard }) => (
  <>
    <CamRange near={0.03} far={300} />
    <SalonCarre mona="gone" lightScale={day ? dayLight(f) : 1} />
    {visitors ? VISITORS.map((v, i) => {
      const wk = walkAt(v.w, f);
      return <Person key={i} spec={v.spec} position={wk.pos} rotationY={wk.yaw} t={f / 30 + i} pose={[{ pose: "walk", t: wk.t }]} expr={MONA_EXPRS.bored} look={[0, -4]} />;
    }) : null}
    {guard ? <Person {...guardA4(f)} /> : null}
    {painter ? <><Easel position={EASEL} rotation={[0, Math.PI + 0.14, 0]} /><Person {...painterA4(f)} /></> : null}
  </>
);
const common = { ink: false, look: "interior" as const, bloom: 0.55, smooth: 12, grade: lvGrade("salon") };
export const emptyShot: Shot = {
  ...common, id: "a4-empty", from: S4.start, to: S4.painter, xfade: 12, cam: camKeys(camEmpty, S4.start),
  grade: (f: number) => lvGrade("salon", "dusk", 0.6 * ramp(f, S4.start, S4.painter + 12)),
  dof: { blur: 3, focus: (f) => add(walkAt(GUARD_WALK, f).pos, [0, 1.25, 0]) }, scene: ({ f }) => <A4Scene f={f} day guard />,
};
export const painterShot: Shot = {
  ...common, id: "a4-painter", from: S4.painter, to: S4.hooks, xfade: 12, cam: camKeys(camPainter, S4.painter),
  dof: { blur: 6, focus: (f) => camPainter(f).look }, scene: ({ f }) => <A4Scene f={f} painter />,
};
export const hooksShot: Shot = {
  ...common, id: "a4-hooks", from: S4.hooks, to: S4.end, xfade: 10, cam: camKeys(camHooks, S4.hooks),
  dof: { blur: 6, focus: HOOK_C }, scene: ({ f }) => <A4Scene f={f} painter />,
};
