// Video 03 "Yamaguchi" — part B, the Hiroshima drafting bureau (owner: agent B):
//   b3-bureau   [SEG.bureau, BB.cal)  "In the summer of 1945, he was a young ship engineer from Nagasaki,": the bureau in
//               the morning sun (shafts, turning fans, clerks at their boards); slow crane down from the fan to the
//               hero, who rolls up his tanker drawing and lifts the roll.
//   b3-calendar [BB.cal, SEG.walk)     "on the last day of a work trip in Hiroshima.": close on the tear-off calendar, a
//               colleague tears off "5" (Sunday, red) -> "6" on "last day"; the camera pulls back: the other colleague
//               shuts his suitcase, the three turn to the room and bow goodbye.
//   b4-stamp    [W.stamp, SEG.turn)    "...his name stamp, the one Japanese workers used instead of a signature,": insert
//               on the window desk: the hanko by the red ink pad; a hand inks it and presses a round red seal onto the
//               signature line (the seal shows on "signature").
import React from "react";
import * as THREE from "three";
import type { Shot } from "../../engine/Stage";
import type { CamKey } from "../../engine/camera";
import { dolly } from "../../engine/camera";
import type { Mats } from "../../cast3d/rig";
import { HiroBureau, BUREAU, boardMatrix } from "../../world/yama/hiroshimaBureau";
import { Suitcase, carryMatrix, CASE, CalendarPad, CAL, BoardDrawing, DrawingRoll, rollOnBoard, ROLL_LEN, Hanko, HANKO, HANKO_REST, StampDesk, PAD, sealPoint } from "../../world/yama/hiroshimaProps";
import { SEG, W, T } from "./timeline";
import {
  BPerson, HERO, COLLEAGUE_GREY, COLLEAGUE_BLUE, OFFICE_WORKERS, YAMA_EXPRS, V3, lerp, sramp, clamp01, toPerson, toWorld, headAt,
  draft, BOW, CARRY_R, BUREAU_GRADE, Mix,
} from "./shotsB_kit";
import { bump, mix3, ramp } from "../../world/yama/hiroshimaKit";

const at = T.at;
export const BB = {
  start: SEG.bureau,             // 202 (xfade 12 from the hook)
  roll0: at("young") - 6,        // the roll starts
  roll1: at("nagasaki") + 2,
  cal: at("on#1") - 20,          // 300: calendar shot
  tear: at("last") - 8,          // 330: the page comes free
  shut: at("work") - 22,         // 338: lid closes
  bow: at("trip") + 6,           // 371
  walk: SEG.walk,                // 396
  stamp: W.stamp,                // 500
  press: W.signature - 8,        // 565: the stamp touches the paper
  end: SEG.turn,                 // 592
};

// ================================================================ b3-bureau
const HP: V3 = [-0.04, 0, -2.7], HYAW = 90;
const rollAt = (f: number) => sramp(f, BB.roll0, BB.roll1);
const liftAt = (f: number) => sramp(f, BB.roll1 + 2, BB.roll1 + 18);
/** the roll's world matrix: on the board while rolling, then lifted to the chest */
function heroRoll(f: number): { m: THREE.Matrix4; r: number } {
  const r = 0.012 + 0.028 * Math.sqrt(rollAt(f));
  const onBoard = rollOnBoard(rollAt(f));
  const k = liftAt(f);
  if (k <= 0) return { m: onBoard, r };
  const held = new THREE.Matrix4().compose(new THREE.Vector3(...toWorld([0, 0.86, 0.34], HP, HYAW)), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, (HYAW * Math.PI) / 180, 0)), new THREE.Vector3(1, 1, 1));
  const pa = new THREE.Vector3(), qa = new THREE.Quaternion(), pb = new THREE.Vector3(), qb = new THREE.Quaternion(), s = new THREE.Vector3();
  onBoard.decompose(pa, qa, s); held.decompose(pb, qb, s);
  return { m: new THREE.Matrix4().compose(pa.lerp(pb, k), qa.slerp(qb, k), new THREE.Vector3(1, 1, 1)), r };
}
function heroAtBoard(f: number) {
  const { m, r } = heroRoll(f);
  const c = new THREE.Vector3().setFromMatrixPosition(m), ax = new THREE.Vector3(1, 0, 0).transformDirection(m);
  const grip = (s: number): V3 => toPerson([c.x + ax.x * s * ROLL_LEN * 0.36, c.y + r + 0.035, c.z + ax.z * s * ROLL_LEN * 0.36], HP, HYAW);
  const lean = lerp(16, 34, rollAt(f)) * (1 - liftAt(f)) + 4 * liftAt(f);
  const expr: Mix = [[YAMA_EXPRS.focused, 1 - liftAt(f)], [YAMA_EXPRS.calm, liftAt(f)]];
  return {
    spec: HERO, position: HP, rotationY: HYAW, t: f / 30, expr,
    pose: { spine: [lean, 0, 0] as V3, neck: [4, 0, 0] as V3, head: [lerp(16, 4, liftAt(f)), 0, 0] as V3, hipL: [0, 0, 3] as V3, hipR: [0, 0, -3] as V3 },
    reachL: { hand: grip(1), pole: [0.9, 0.2, -0.4] as V3, rot: [-60, 0, 0] as V3 },
    reachR: { hand: grip(-1), pole: [-0.9, 0.2, -0.4] as V3, rot: [-60, 0, 0] as V3 },
    look: [0, lerp(-6, 4, liftAt(f))] as [number, number],
  };
}
/** the clerks at the other boards (board i of BUREAU.boards, standing 0.67 m on its -x side) */
const CLERKS: { spec: (typeof OFFICE_WORKERS)[number]; board: number; seed: number }[] = [
  { spec: OFFICE_WORKERS[0], board: 0, seed: 1.3 }, { spec: OFFICE_WORKERS[2], board: 2, seed: 4.1 }, { spec: OFFICE_WORKERS[1], board: 1, seed: 2.2 },
];
const Clerks: React.FC<{ f: number }> = ({ f }) => (
  <>{CLERKS.map((c, i) => {
    const [bx, bz] = BUREAU.boards[c.board];
    return <BPerson key={i} spec={c.spec} position={[bx - 0.67, 0, bz]} rotationY={90} t={f / 30 + c.seed} pose={draft(0.56, 0.8, 16)} expr={YAMA_EXPRS.focused} look={[0, -8]} />;
  })}</>
);
const bureauCam: CamKey[] = [{
  f: BB.start,
  pos: dolly([3.3, 2.35, 0.55], [2.05, 1.3, -1.3], BB.start, BB.cal + 6),     // ends at his eye level: the face, not the crown
  look: dolly([0.05, 1.75, -2.9], [0.12, 1.02, -2.72], BB.start, BB.cal + 6),
  fov: (f) => lerp(50, 42, sramp(f, BB.start, BB.cal)),
}];
const bureau: Shot = {
  id: "b3-bureau", from: BB.start, to: BB.cal, look: "interior", ink: false, bloom: 0.6, xfade: 12, grade: BUREAU_GRADE,
  cam: bureauCam,
  dof: { blur: 5, focus: headAt(HP, -0.1) },
  scene: ({ f }) => {
    const roll = heroRoll(f);
    return (
      <>
        <HiroBureau shadowTarget={[0, 0.8, -2.0]} shadowSize={6.5} />
        <BoardDrawing roll={rollAt(f)} showRoll={false} />
        {rollAt(f) > 0.01 ? <DrawingRoll matrix={roll.m} r={roll.r} /> : null}
        <BPerson {...heroAtBoard(f)} />
        <Clerks f={f} />
        <Suitcase matrix={new THREE.Matrix4().compose(new THREE.Vector3(-0.72, CASE.D / 2, -2.2), new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0.4, 0, "YXZ")), new THREE.Vector3(1, 1, 1))} color="#6e4428" />
      </>
    );
  },
};

// ================================================================ b3-calendar
const GP: V3 = [-4.17, 0, 4.4];                    // grey colleague at the calendar
const BP: V3 = [-1.86, 0, 4.15];                   // blue colleague at the desk end
const HP2: V3 = [-3.3, 0, 3.5];                    // the hero, waiting with his case and the roll
const SC: V3 = [BUREAU.packDesk.at[0] + 0.55, BUREAU.packDesk.top, BUREAU.packDesk.at[2]];   // blue's suitcase on the desk
const tearT = (f: number) => sramp(f, BB.cal + 16, BB.tear) * 0.32 + sramp(f, BB.tear, BB.tear + 24) * 0.68;
/** the "5" page: peeled from its binding, pulled, then dropped to the floor */
function pageMatrix(f: number): THREE.Matrix4 | null {
  const t = tearT(f);
  if (t <= 0) return null;
  const c = BUREAU.calendar, top = new THREE.Vector3(c[0], c[1] + CAL.h / 2, c[2] - 0.012);
  const peel = sramp(t, 0, 0.32), fly = clamp01((t - 0.32) / 0.68);
  const pivot = top.clone().add(new THREE.Vector3(0.2 * fly, -1.3 * fly * fly - 0.25 * fly, -0.38 * fly));
  pivot.y = Math.max(pivot.y, CAL.h * (1 - fly) * 0.0 + 0.012);
  const flat = sramp(fly, 0.75, 1);
  // + = the bottom edge lifts toward the room (-z); flat on the floor face up at +90 deg
  const rx = lerp(peel * 1.0 + fly * 1.2, Math.PI / 2, flat), rz = fly * 1.1 * (1 - flat) + 0.5 * flat;
  const m = new THREE.Matrix4().compose(pivot, new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, Math.PI, rz)), new THREE.Vector3(1, 1, 1));
  return m.multiply(new THREE.Matrix4().makeTranslation(0, -CAL.h / 2, 0));
}
const pageCorner = (f: number): V3 => {
  const m = pageMatrix(f);
  const c = BUREAU.calendar;
  const v = new THREE.Vector3(-CAL.w * 0.4, -CAL.h * 0.38, 0.0);
  if (!m) return [c[0] + CAL.w * 0.4, c[1] - CAL.h * 0.38, c[2] - 0.03];
  return v.applyMatrix4(m).toArray() as V3;
};
function greyAt(f: number) {
  const reach = sramp(f, BB.cal + 2, BB.cal + 16) * (1 - sramp(f, BB.tear + 6, BB.tear + 18));
  const turn = sramp(f, BB.tear + 10, BB.tear + 28), yaw = lerp(-90, -180, turn);   // turns to the room right after the tear
  const corner = toPerson(add(pageCorner(f), [0.0, 0.0, -0.04]), GP, -90);
  const rest: V3 = [0.24, 0.5, 0.05];
  const hand = mix3(rest, corner, reach);
  const bow = bump(f, BB.bow + 4, BB.bow + 11, BB.bow + 17, BB.bow + 25);
  return {
    spec: COLLEAGUE_GREY, position: GP, rotationY: yaw, t: f / 30 + 0.7,
    pose: [{ pose: BOW(bow) }, { pose: CARRY_R, mask: "armR" as const }],
    reachL: reach > 0.01 ? { hand, pole: [0.9, -0.4, -0.3] as V3, rot: [-30, 0, 60] as V3 } : undefined,
    look: [lerp(4, -8, turn) + 10 * reach, 10 * reach - 6 * bow] as [number, number],
    expr: [[YAMA_EXPRS.focused, 1 - turn], [YAMA_EXPRS.friendly, turn]] as Mix,
    attach: (M: Mats) => <Suitcase matrix={carryMatrix(M.haR)} color="#5e4a3a" />,
  };
}
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
/** the blue colleague's suitcase lid 1 -> 0 and where his hands are */
const lidAt = (f: number) => 1 - sramp(f, BB.shut, BB.shut + 12);
const liftCase = (f: number) => sramp(f, BB.shut + 20, BB.shut + 28);
const caseYaw = 90;
function lidEdge(f: number, s: number): V3 {
  const a = -lidAt(f) * 1.95, h = CASE.T / 2, D = CASE.D;
  const y = h + (h * Math.cos(a) - D * Math.sin(a)), z = -D / 2 + (h * Math.sin(a) + D * Math.cos(a));
  const local = new THREE.Vector3(s * 0.12, y + 0.02, z).applyAxisAngle(new THREE.Vector3(0, 1, 0), (caseYaw * Math.PI) / 180);
  return [SC[0] + local.x, SC[1] + local.y, SC[2] + local.z];
}
function blueAt(f: number) {
  const onLid = sramp(f, BB.shut - 8, BB.shut);
  const turn = sramp(f, BB.bow - 12, BB.bow + 4), yaw = lerp(-90, -170, turn);
  const bow = bump(f, BB.bow + 5, BB.bow + 12, BB.bow + 18, BB.bow + 26);
  const pack = (s: number): V3 => toPerson([SC[0] + 0.05 * Math.sin(f * 0.3 + s), SC[1] + 0.06, SC[2] + s * 0.1], BP, -90);
  const goal = (s: number): V3 => mix3(pack(s), toPerson(lidEdge(f, s), BP, -90), onLid);
  const holding = liftCase(f) > 0.5;
  const handsOn = 1 - sramp(f, BB.shut + 16, BB.shut + 22);
  return {
    spec: COLLEAGUE_BLUE, position: BP, rotationY: yaw, t: f / 30 + 1.9,
    pose: holding ? [{ pose: BOW(bow) }, { pose: CARRY_R, mask: "armR" as const }] : { ...BOW(0), spine: [24, 0, 0] as V3, head: [14, 0, 0] as V3 },
    reachL: !holding && handsOn > 0.02 ? { hand: goal(1), pole: [0.8, 0.3, -0.3] as V3, rot: [-50, 0, 0] as V3 } : undefined,
    reachR: !holding && handsOn > 0.02 ? { hand: goal(-1), pole: [-0.8, 0.3, -0.3] as V3, rot: [-50, 0, 0] as V3 } : undefined,
    expr: [[YAMA_EXPRS.focused, 1 - turn], [YAMA_EXPRS.friendly, turn]] as Mix,
    look: [0, -4 * bow] as [number, number],
    attach: holding ? (M: Mats) => <Suitcase matrix={carryMatrix(M.haR)} color="#7a4a2a" /> : undefined,
  };
}
function heroWaits(f: number) {
  const bow = bump(f, BB.bow + 4, BB.bow + 11, BB.bow + 17, BB.bow + 25);
  const lookGrey = sramp(f, BB.cal + 10, BB.cal + 24) * (1 - sramp(f, BB.shut - 4, BB.shut + 6));
  const lookBlue = sramp(f, BB.shut - 4, BB.shut + 6) * (1 - sramp(f, BB.bow - 10, BB.bow));
  return {
    spec: HERO, position: HP2, rotationY: 175, t: f / 30 + 3.3,
    pose: [{ pose: BOW(bow) }, { pose: CARRY_R, mask: "armR" as const }, { pose: { shL: [-14, 0, 10] as V3, elL: -70 }, mask: "armL" as const }],
    look: [-55 * lookGrey + 50 * lookBlue, 4 - 6 * bow] as [number, number],
    expr: [[YAMA_EXPRS.calm, 1 - sramp(f, BB.tear, BB.tear + 10)], [YAMA_EXPRS.friendly, sramp(f, BB.tear, BB.tear + 10)]] as Mix,
    attach: (M: Mats) => (
      <>
        <Suitcase matrix={carryMatrix(M.haR)} color="#6e4428" />
        <DrawingRoll matrix={M.haL.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(0, -0.05, 0.02), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, Math.PI / 2)), new THREE.Vector3(1, 1, 1)))} r={0.04} />
      </>
    ),
  };
}
/** from the left of the calendar (grey stays out of frame, only his hand comes in), pulling back and up over the
 *  drafting board to the three of them bowing to the room */
const calCam: CamKey[] = [{
  f: BB.cal,
  pos: dolly([-5.12, 1.28, 3.1], [-2.95, 2.15, -0.1], BB.cal + 22, SEG.walk + 4),
  look: dolly([-4.6, 1.26, 4.86], [-2.95, 0.98, 4.0], BB.cal + 22, SEG.walk + 4),
  fov: (f) => lerp(24, 60, sramp(f, BB.cal + 22, SEG.walk + 4)),
}];
const calendar: Shot = {
  id: "b3-calendar", from: BB.cal, to: SEG.walk, look: "interior", ink: false, bloom: 0.55, xfade: 10, grade: BUREAU_GRADE,
  cam: calCam,
  dof: { blur: (f) => lerp(6, 3, sramp(f, BB.cal + 22, SEG.walk)), focus: (f) => mix3([-4.5, 1.3, 4.86], headAt(HP2), sramp(f, BB.tear + 2, BB.shut + 10)) },
  scene: ({ f }) => (
    <>
      <HiroBureau shadowTarget={[-3.2, 1, 3.4]} shadowSize={6} shafts={0.6} />
      <CalendarPad page={pageMatrix(f)} />
      <BPerson {...greyAt(f)} />
      <BPerson {...blueAt(f)} />
      <BPerson {...heroWaits(f)} />
      {liftCase(f) <= 0.5 ? <Suitcase position={SC} rotation={[0, (caseYaw * Math.PI) / 180, 0]} lid={lidAt(f)} color="#7a4a2a" /> : null}
    </>
  ),
};

// ================================================================ b4-stamp (insert)
const SP: V3 = [4.47, 0, -3.36], SYAW = 180;            // the stamper stands on the room side of the window desk
const HANKO_LIFT = 0.16;
/** the hanko's world transform (face centre + up axis) along its little journey */
function hankoPath(f: number): { p: V3; tilt: number; held: boolean; inked: number } {
  const g0 = BB.stamp + 26, g1 = g0 + 8;                 // grab
  const pad0 = g1 + 8, pad1 = pad0 + 8;                  // dab on the pad
  const mv1 = BB.press - 2;                              // over the seal spot
  const sp = sealPoint();
  const rest: V3 = HANKO_REST.at;
  if (f < g1) return { p: rest, tilt: 1, held: f >= g0, inked: 0 };
  const padTop: V3 = [PAD.at[0], PAD.at[1] + 0.026, PAD.at[2]];
  const lifted = (p: V3): V3 => [p[0], p[1] + HANKO_LIFT, p[2]];
  let p: V3, tilt = 1 - sramp(f, g1, g1 + 8);
  if (f < pad0) p = mix3(mix3(rest, lifted(rest), sramp(f, g1, g1 + 5)), lifted(padTop), sramp(f, g1 + 3, pad0));
  else if (f < pad1) p = mix3(lifted(padTop), padTop, bump(f, pad0, pad0 + 3, pad0 + 5, pad1));
  else if (f < mv1) p = mix3(lifted(padTop), lifted([sp[0], sp[1], sp[2]]), sramp(f, pad1, mv1));
  else p = mix3(lifted([sp[0], sp[1], sp[2]]), [sp[0], sp[1] + 0.001, sp[2]], bump(f, mv1, BB.press, BB.press + 6, BB.press + 13));
  return { p, tilt, held: true, inked: sramp(f, pad0 + 2, pad0 + 4) };
}
const hankoMatrix = (f: number) => {
  const h = hankoPath(f);
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(HANKO_REST.rot[0] * h.tilt, HANKO_REST.rot[1], HANKO_REST.rot[2] * h.tilt));
  return new THREE.Matrix4().compose(new THREE.Vector3(...h.p), q, new THREE.Vector3(1, 1, 1));
};
function stamper(f: number) {
  const h = hankoPath(f);
  const top = new THREE.Vector3(0, HANKO.h + 0.045, 0).applyMatrix4(hankoMatrix(f));
  const restHand: V3 = [-0.2, 0.62, 0.42];
  const reachK = sramp(f, BB.stamp + 14, BB.stamp + 26);
  const hand = h.held ? toPerson(top.toArray() as V3, SP, SYAW) : mix3(restHand, toPerson(top.toArray() as V3, SP, SYAW), reachK);
  return {
    spec: HERO, position: SP, rotationY: SYAW, t: f / 30,
    pose: { spine: [14, 0, 0] as V3, neck: [4, 0, 0] as V3, head: [4, 0, 0] as V3, hipL: [0, 0, 3] as V3, hipR: [0, 0, -3] as V3, shL: [6, 0, 8] as V3, elL: -20 },
    reachR: { hand, pole: [-0.9, 0.5, -0.2] as V3, rot: [0, 0, 0] as V3 },
    expr: YAMA_EXPRS.focused,
  };
}
/** the insert, from the window side looking down at the form: the pad and the hanko on the left, the dashed seal circle
 *  on the right; his hand comes in from the far side, so nothing passes between the lens and the paper */
const stampCam: CamKey[] = [{
  f: BB.stamp,
  pos: dolly([4.6, 1.26, -4.6], [4.59, 1.12, -4.5], BB.stamp, BB.end),
  look: dolly([4.66, 0.62, -3.97], [4.58, 0.62, -3.9], BB.stamp, BB.end),
  fov: (f) => lerp(40, 35, sramp(f, BB.stamp, BB.end)),
}];
const stamp: Shot = {
  id: "b4-stamp", from: BB.stamp, to: BB.end, look: "interior", ink: false, bloom: 0.5, xfade: 12, grade: BUREAU_GRADE,
  cam: stampCam,
  dof: { blur: 7, focus: () => sealPoint() },
  scene: ({ f }) => {
    const h = hankoPath(f);
    return (
      <>
        <HiroBureau shadowTarget={[4.5, 0.6, -3.9]} shadowSize={2.5} shafts={0.5} />
        <StampDesk seal={sramp(f, BB.press + 6, BB.press + 9)} />
        <Hanko matrix={hankoMatrix(f)} inked={h.inked} />
        <BPerson {...stamper(f)} />
      </>
    );
  },
};

export const bureauShots = (): Shot[] => [bureau, calendar];
export const stampShots = (): Shot[] => [stamp];
void ramp;
