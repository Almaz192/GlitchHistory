// Part A, scene 2 end, v2: the locked door at the foot of the back stairs, staged to READ (owner, v1: "unclear it's a
// door or where he is"). Three calm shots joined by dissolves:
//   a3-door    [LIFT_END, WORKER_IN)  wide from the stairs side: the landing, the panelled door with its brass knob, an
//              enamel SORTIE sign above it, its frosted panel lit from the street passage. He hurries to it, rattles
//              the knob (the door shakes) - locked - and looks back over his shoulder, panicking.
//   a3-worker  [WORKER_IN, OPEN_IN)  a plumber in overalls comes down the last steps toward us, key ring raised, friendly.
//   a3-open    [OPEN_IN, SEG.chase)  side view at the door: the thief has stepped aside; the plumber unlocks it, the door
//              swings away into the bright passage, he nods; the thief nods back, relieved, and walks out into the
//              street light (the next shot dissolves in over it - no white flash).
import React from "react";
import type { Shot } from "../../engine/Stage";
import type { V3 } from "../../engine/camera";
import { Person, PersonProps } from "../../cast3d/Person";
import { THIEF, WORKER, MONA_EXPRS } from "../../cast3d/cast_mona";
import { MONA_POSES } from "../../cast3d/poses_mona";
import { ToolBag, atHand } from "../../cast3d/props_mona";
import { BackStairs, STAIRS, Plaque, lvGrade } from "../../world/louvre";
import { SEG, T } from "./timeline";
import { LIFT_END } from "./shotsA_salon";
import { CamOut, CamRange, CARRY_COAT, CoatPainting, HeldKey, add, clamp01, keyCam, mix, ramp, smooth, toLocal, tw, walkAt, WalkSpec } from "./shotsA_kit";

const at = T.at;
const camKeys = (c: (f: number) => CamOut, f0: number): Shot["cam"] => [{ f: f0, pos: (f) => c(f).pos, look: (f) => c(f).look, fov: (f) => c(f).fov }];

// ================================================================ beats
export const S3 = {
  start: LIFT_END,
  grab: at("door#1") - 2,          // his hand on the knob
  locked: at("locked") - 6,        // rattle: locked
  panic: at("locked") + 8,         // looks back over his shoulder
  worker: at("so#1") - 2,          // cut: the plumber comes down the steps
  aside: at("opened") - 4,         // the thief steps aside
  open: at("opened") - 6,          // cut (from the passage): the door swings away
  swing: at("opened") - 8,         // the door swings away
  nod: at("it#2") + 2,             // the plumber nods
  relief: at("for#1"),             // the thief nods back
  go: at("him#1"),                 // he walks out into the light
  end: SEG.chase,
};
export const WORKER_IN = S3.worker, OPEN_IN = S3.open;

// ================================================================ the door (stairs.tsx: hinge at the +x edge, swings into the passage)
const D = STAIRS.door;
const HINGE: V3 = [D.x + D.w / 2, 0, D.z];
const KNOB: V3 = [HINGE[0] - 0.1, 1.0, D.z - 0.1];
const doorOpen = (f: number) => 0.92 * ramp(f, S3.swing, S3.swing + 20)
  + 0.006 * Math.sin(f * 2.3) * smooth(S3.locked, S3.locked + 3, f) * (1 - smooth(S3.panic + 2, S3.panic + 8, f));

// ================================================================ people
const THIEF_AT: V3 = [0.55, 0, -6.2];
const ASIDE: V3 = [-0.55, 0, -6.72];
const IN_WALK: WalkSpec = { path: [[1.0, 0, -7.7], [0.75, 0, -6.75], THIEF_AT], dist: [[S3.start - 20, 0], [S3.grab, 1.6]], speed: 0.85 };
const OUT_WALK: WalkSpec = { path: [ASIDE, [-0.3, 0, -6.1], [-0.2, 0, -5.4], [-0.2, 0, -4.2], [-0.2, 0, -2.0]], dist: [[S3.go - 2, 0], [S3.end + 40, 4.2]], speed: 0.8 };
export function thiefA3(f: number): PersonProps {
  let pos: V3, yaw: number, wt = 0, mv = 0;
  if (f < S3.aside) { const wk = walkAt(IN_WALK, f); pos = wk.pos; yaw = (wk.d > 1.5 ? wk.yaw * (1 - ramp(f, S3.grab - 8, S3.grab)) : wk.yaw) + 50 * ramp(f, S3.panic - 4, S3.panic + 8); wt = wk.t; mv = wk.moving; }
  else if (f < S3.go) { const k = ramp(f, S3.aside, S3.aside + 16); pos = mix(THIEF_AT, ASIDE, k); yaw = 75 * k; wt = 0; mv = 0.5 * Math.sin(Math.PI * k); }
  else { const wk = walkAt(OUT_WALK, f); pos = wk.pos; yaw = 75 + (wk.yaw - 75) * ramp(f, S3.go, S3.go + 10); wt = wk.t; mv = wk.moving; }
  const base: PersonProps = { spec: THIEF, position: pos, rotationY: yaw, t: f / 30 };
  const k = toLocal(base, KNOB);
  const onKnob = ramp(f, S3.grab - 4, S3.grab + 2) * (1 - ramp(f, S3.aside - 4, S3.aside + 4));
  const rattle = smooth(S3.locked, S3.locked + 2, f) * (1 - smooth(S3.panic, S3.panic + 6, f));
  const jig: V3 = [0, -0.02 * Math.abs(Math.sin(f * 1.7)) * rattle, 0.012 * Math.sin(f * 2.3) * rattle];
  const rest: V3 = [-0.2, 0.68, 0.22];
  const scared = smooth(S3.locked + 2, S3.panic, f) * (1 - smooth(S3.relief - 4, S3.relief + 6, f));
  const relief = smooth(S3.relief - 4, S3.relief + 6, f);
  const nod = Math.sin(Math.PI * clamp01((f - S3.relief) / 12));
  return {
    ...base,
    pose: [{ pose: "walk", t: wt }, { pose: "stand", w: 1 - mv }, { pose: CARRY_COAT, mask: "arms" }],
    reachR: onKnob > 0.01 ? { hand: add(mix(rest, k, onKnob), jig), pole: [-0.8, -0.2, -0.3], rot: [0, 0, -40 * onKnob] } : undefined,
    expr: [[MONA_EXPRS.nervous, Math.max(0.05, 1 - scared - relief)], [MONA_EXPRS.caught, scared], ["relieved", relief * 0.55], [MONA_EXPRS.innocent, relief * 0.45]],
    look: [
      tw(f, [[S3.start, 0], [S3.locked, -4], [S3.panic, 96], [S3.panic + 16, 88], [S3.worker, 80], [S3.aside, 30], [S3.open, -10], [S3.go, 0]]),
      tw(f, [[S3.start, -6], [S3.locked, -8], [S3.panic, 2], [S3.open, 0]]) - 12 * nod,
    ],
    catchlight: 0.85,
    attach: (M) => <group matrixAutoUpdate={false} matrix={M.spine}><CoatPainting /></group>,
  };
}
/** the plumber: down the last steps of the lower flight, to the door, key, the door swings away */
const WORKER_WALK: WalkSpec = { path: [[-0.5, 0.18, -8.25], [-0.4, 0.0, -7.85], [-0.05, 0, -6.75], [0.1, 0, -6.28]], dist: [[S3.worker - 12, 0], [S3.swing - 5, 2.07]], speed: 0.95 };
/** what the a3-worker shot shows: him coming down the lower flight toward us (he reaches the door across the cut) */
const STAIRS_WALK: WalkSpec = { path: [[-0.66, 2.1, -11.35], [-0.6, 0.0, -7.95]], dist: [[S3.worker - 50, 0], [S3.open + 14, 1.75]], speed: 0.8 };
export function workerA3(f: number, onStairs = false): PersonProps {
  const wk = walkAt(onStairs ? STAIRS_WALK : WORKER_WALK, f);
  const back = ramp(f, S3.swing + 6, S3.swing + 18);
  const base: PersonProps = { spec: WORKER, position: add(wk.pos, [0.16 * back, 0, -0.08 * back]), rotationY: wk.d > 2.4 ? wk.yaw * (1 - ramp(f, S3.open - 10, S3.open)) + 10 * ramp(f, S3.open - 10, S3.open) : wk.yaw, t: f / 30 };
  const keyhole = toLocal(base, [KNOB[0], 0.95, D.z - 0.06]);
  const raise = ramp(f, S3.worker, S3.worker + 12) * (1 - ramp(f, S3.swing - 12, S3.swing - 4));
  const unlock = ramp(f, S3.swing - 10, S3.swing - 2) * (1 - ramp(f, S3.swing + 6, S3.swing + 16));
  const nod = Math.sin(Math.PI * clamp01((f - S3.nod) / 12));
  const hand: V3 = unlock > 0.01 ? mix([0.18, 0.62, 0.22], keyhole, unlock) : [0.24, 0.62 + 0.32 * raise, 0.2 + 0.08 * raise];
  return {
    ...base,
    pose: [{ pose: "walk", t: wk.t }, { pose: "stand", w: 1 - wk.moving }, { pose: MONA_POSES.carryBag, mask: "armR" }],
    reachL: { hand, pole: [0.8, -0.2, -0.3], rot: [0, 0, 30] },
    expr: MONA_EXPRS.friendly,
    look: [tw(f, [[S3.worker, -8], [S3.open, 10], [S3.nod - 4, 64], [S3.nod + 14, 50]]), tw(f, [[S3.worker, -6], [S3.open, -8], [S3.nod, -6]]) - 12 * nod],
    catchlight: 0.8,
    attach: (M) => <><ToolBag matrix={atHand(M, "R")} /><HeldKey M={M} side="L" turn={1.2 * ramp(f, S3.swing - 6, S3.swing)} /></>,
  };
}

// ================================================================ cameras (one slow move per shot)
const camDoor = keyCam([
  { f: S3.start, pos: [1.32, 1.98, -8.7], look: [0.0, 1.38, -5.85], fov: 46 },
  { f: S3.worker + 12, pos: [1.25, 1.9, -8.25], look: [0.0, 1.35, -5.85], fov: 45 },
], { free0: true, free1: true });
const camWorkerK = keyCam([
  { f: S3.worker, pos: [-0.68, 1.35, -7.0], look: [-0.6, 1.6, -9.6], fov: 44 },
  { f: S3.open + 10, pos: [-0.7, 1.33, -7.15], look: [-0.6, 1.4, -8.9], fov: 44 },
], { free0: true, free1: true });
/** follows the plumber's face as he comes down the last step and across to the door */
const camWorker = (f: number): CamOut => {
  const k = camWorkerK(f), w = walkAt(STAIRS_WALK, f).pos;
  return { ...k, look: mix(k.look, [w[0], w[1] + 1.2, w[2]], 0.5) };
};
const camOpen = keyCam([
  { f: S3.open, pos: [-0.5, 1.45, -3.95], look: [-0.15, 1.28, -6.25], fov: 44 },
  { f: S3.end + 12, pos: [-0.3, 1.45, -3.05], look: [-0.2, 1.3, -5.6], fov: 44 },
], { free0: true, free1: true });

const StairsScene: React.FC<{ f: number; stairs?: boolean }> = ({ f, stairs }) => (
  <>
    {stairs ? <pointLight position={[D.x, 1.55, D.z - 0.35]} color="#ffe6c0" intensity={3.2} distance={7} decay={1.6} /> : null}
    <CamRange near={0.03} far={120} />
    <BackStairs doorOpen={Math.max(0, doorOpen(f))} knob="on" sideOpen={1} beam={1} />
    <Plaque at={[D.x, 2.42, D.z - 0.07]} yaw={Math.PI} text="SORTIE" w={0.46} h={0.13} plate="#24365e" ink="#f1ede2" />
    <Person {...thiefA3(f)} />
    <Person {...workerA3(f, stairs)} />
  </>
);
const common = { ink: false, look: "interior" as const, smooth: 12, scene: ({ f }: { f: number }) => <StairsScene f={f} /> };
export const doorShot: Shot = {
  ...common, id: "a3-door", from: S3.start, to: S3.worker, xfade: 12, bloom: 0.6, cam: camKeys(camDoor, S3.start),
  grade: lvGrade("stair"), dof: { blur: 4, focus: [0.3, 1.2, -6.0] },
};
export const workerShot: Shot = {
  ...common, id: "a3-worker", from: S3.worker, to: S3.open, xfade: 12, bloom: 0.6, cam: camKeys(camWorker, S3.worker),
  grade: lvGrade("stair"), dof: { blur: 5, focus: (f) => add(walkAt(STAIRS_WALK, f).pos, [0, 1.25, 0]) },
  scene: ({ f }) => <StairsScene f={f} stairs />,
};
export const openShot: Shot = {
  ...common, id: "a3-open", from: S3.open, to: S3.end, xfade: 10, bloom: (f) => 0.6 + 0.4 * ramp(f, S3.swing, S3.end), cam: camKeys(camOpen, S3.open),
  grade: (f) => lvGrade("stair", "street", 0.45 * ramp(f, S3.swing, S3.end + 12)), dof: { blur: 4, focus: (f) => camOpen(f).look },
};
