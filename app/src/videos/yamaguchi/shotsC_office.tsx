// Video 03 "Yamaguchi" — part C, shots 8-11 inside the Nagasaki shipyard office (agent C):
//   c8-bureau  (xfade) "and on August ninth, covered in bandages, he went back to work.": the design section in the
//              morning sun; he walks in along the front aisle (his bandaged left side to us), the clerks at their desks
//              lift their heads one by one and follow him with their eyes; the camera drifts left with him
//   c9-tell    "He was telling his boss that one bomb had destroyed a whole city,": by the chief's desk he tells it,
//              one raised fist on "one bomb", both arms wide on "a whole city"; slow push in
//   c9-boss    "and his boss said he was crazy,": the chief at his desk, the big window behind him: a doubtful frown,
//              he waves it off and smirks on "crazy"
//   c10-flash  "when the window flashed white again.": both in one frame, the window behind them floods with a warm
//              white light (ramps up, holds, slowly fades: no flicker), the chief swivels round to it, the hero flinches
//              away shielding his face, the papers on the desk lift
//   c11-after  (after the harbour wide, shotsC_harbour) "and again, he survived.": the same office, dusty light through
//              the empty window frames, papers drifting down; the hero gets up from behind the desk, bandages loose,
//              alive; the stunned chief on the floor beside him
import React from "react";
import type { Shot } from "../../engine/Stage";
import type { V3 } from "../../engine/camera";
import { dolly } from "../../engine/camera";
import type { PoseDef, PoseInput } from "../../cast3d/rig";
import { WALK } from "../../cast3d/rig";
import { lvGrade } from "../../world/louvre/lights";
import { NB, NO, NagaBureau, NagaOffice } from "../../world/yama/nagasaki";
import { clamp, lerp, smooth } from "../../world/util";
import { BOSS_C, COLLEAGUES_C, CPerson, C_EXPRS, C_POSES, HERO_C, WORKERS_C, YAMA_EXPRS } from "./shotsC_cast";
import { CB } from "./shotsC_beats";

const D = 180 / Math.PI;
/** walking distance: starts at f0, eases to a stop over [s0, s1] (no foot slide with walk t = dist / speed) */
function walkDist(f: number, f0: number, s0: number, s1: number, speed = WALK.speed) {
  const v = speed / 30;
  if (f <= s0) return Math.max(0, f - f0) * v;
  const d = Math.min(f, s1) - s0, L = s1 - s0;
  return (s0 - f0) * v + v * (d - (d * d) / (2 * L));
}
/** talking mouth 0..1 */
const talk = (f: number, f0: number, f1: number) => (f < f0 || f > f1 ? 0 : smooth(f0, f0 + 4, f) * (1 - smooth(f1 - 4, f1, f)) * (0.45 + 0.55 * Math.abs(Math.sin(f * 0.61) * Math.sin(f * 0.23 + 1.3))));
const bump = (f: number, a: number, b: number, c: number, d: number) => smooth(a, b, f) * (1 - smooth(c, d, f));
const STAND_HEAD = 1.26;

// ================================================================ c8-bureau
const HERO_Z = NB.aisleZ;
/** walking, the shirt tail (agent A's skinned hem) lets the thigh poke through at full stride: walk without it here */
const HERO_WALK = { ...HERO_C, yama: { ...HERO_C.yama, hem: false } };
const HX0 = 1.85;
const heroX8 = (f: number) => HX0 - walkDist(f, CB.ninth - 6, 10_000, 10_001);
/** the clerks: [spec, col index, row index, reaction delay] */
const CLERKS = [
  { spec: WORKERS_C[0], c: 1, r: 0, d: 6 },
  { spec: COLLEAGUES_C[0], c: 2, r: 0, d: 0 },
  { spec: WORKERS_C[1], c: 3, r: 0, d: 3 },
  { spec: COLLEAGUES_C[1], c: 1, r: 1, d: 10 },
  { spec: WORKERS_C[2], c: 2, r: 1, d: 5 },
  { spec: WORKERS_C[3], c: 0, r: 2, d: 13 },
];
const bureauShot: Shot = {
  id: "c8-bureau", from: CB.ninth, to: CB.tell, ink: false, look: "interior", grade: lvGrade("salon"), bloom: 0.55, xfade: 12, smooth: 12, fov: 44,
  cam: [{
    f: CB.ninth, fov: 44,
    pos: dolly([0.6, 1.32, 4.6], [-1.2, 1.3, 4.35], CB.ninth - 10, CB.tell + 20),
    look: dolly([0.5, 0.98, -0.6], [-1.0, 0.96, -0.75], CB.ninth - 10, CB.tell + 20),
  }],
  scene: ({ f }) => {
    const t = f / 30, hx = heroX8(f), dist = HX0 - hx;
    const nod = bump(f, CB.look + 14, CB.look + 22, CB.look + 30, CB.look + 40);
    return (
      <>
        <NagaBureau f={f} />
        <CPerson spec={HERO_WALK} bandaged position={[hx, 0, HERO_Z]} rotationY={-90} t={t}
          pose={{ pose: "walk", t: dist / WALK.speed }} expr={[[YAMA_EXPRS.calm, 0.6], [C_EXPRS.distant, 0.4]]}
          look={[0, -3 - 9 * nod, 0]} />
        {CLERKS.map(({ spec, c, r, d }, i) => {
          const x = NB.cols[c], z = NB.rows[r];
          const up = smooth(CB.look + d, CB.look + d + 11, f);
          const yaw = clamp(Math.atan2(hx - x, HERO_Z - z) * D, -65, 65);
          const pitch = Math.atan2(STAND_HEAD - 1.0, Math.hypot(hx - x, HERO_Z - z)) * D;
          return (
            <CPerson key={i} spec={spec} hat={false} position={[x, 0, z]} rotationY={0} t={t + i * 0.7}
              pose={[C_POSES.deskWork, { pose: C_POSES.deskUp, w: up }]}
              expr={[[C_EXPRS.working, 1 - up], [C_EXPRS.worried, up]]}
              look={[yaw * up, pitch * up, 0]} />
          );
        })}
      </>
    );
  },
};

// ================================================================ the chief's office: the people
const HERO_O = NO.hero, BOSS_O = NO.boss;
const HERO_YAW = 60;                           // his body: toward the chief, opened up to the front
/** the hero by the desk (shots 9-10): explaining, "one bomb", "a whole city", then the flash: look, flinch, shield */
const heroOffice = (f: number) => {
  const one = bump(f, CB.one, CB.one + 10, CB.one + 28, CB.one + 38);
  const city = bump(f, CB.city - 4, CB.city + 10, CB.window - 4, CB.window + 14);
  const sh = smooth(CB.flash + 3, CB.flash + 12, f);
  const pose: PoseInput = [
    C_POSES.explain,
    { pose: C_POSES.oneBomb, w: one, mask: "armR" },
    { pose: C_POSES.wholeCity, w: city, mask: "arms" },
    { pose: C_POSES.shield, w: sh, mask: "upper" },
  ];
  const look0: [number, number, number] = [38, -7, 0];
  const toWin = bump(f, CB.flash - 1, CB.flash + 4, CB.flash + 6, CB.flash + 14);
  const flinch = smooth(CB.flash + 5, CB.flash + 16, f);
  const look: [number, number, number] = [look0[0] + 8 * toWin - 70 * flinch, look0[1] + 6 * toWin - 8 * flinch, -6 * flinch];
  const tk = talk(f, CB.tell + 4, CB.boss - 6);
  const shock = smooth(CB.flash, CB.flash + 5, f);
  const expr: [Partial<typeof C_EXPRS.urgent>, number][] = [[{ ...C_EXPRS.urgent, mouthO: 0.08 + 0.42 * tk }, 1 - shock], [YAMA_EXPRS.squint, shock]];
  return { pose, look, expr };
};
const SIT_SHIELD_L: PoseDef = { ikL: { hand: [0.12, 0.98, 0.3], pole: [0.8, 0, -0.4], rot: [0, 0, 70] } };
/** the chief (shots 9-10): listening, doubt, the wave-off and the smirk, then the flash: swivels round to the window */
const bossOffice = (f: number) => {
  const wave = bump(f, CB.crazy - 12, CB.crazy - 4, CB.crazy + 12, CB.crazy + 20);
  const turn = smooth(CB.flash + 1, CB.flash + 14, f);
  const pose: PoseInput = [C_POSES.bossSit, { pose: C_POSES.waveOff, w: wave, mask: "armR" }, { pose: SIT_SHIELD_L, w: smooth(CB.flash + 4, CB.flash + 14, f), mask: "armL" }];
  const doubt = smooth(CB.boss - 20, CB.boss + 8, f), smirk = smooth(CB.crazy - 2, CB.crazy + 8, f) * (1 - smooth(CB.flash, CB.flash + 4, f));
  const stun = smooth(CB.flash, CB.flash + 4, f);
  const expr: [Partial<typeof C_EXPRS.doubt>, number][] = [
    [YAMA_EXPRS.calm, Math.max(0, 1 - doubt - stun)], [C_EXPRS.doubt, Math.max(0, doubt - smirk) * (1 - stun)], [C_EXPRS.smirk, smirk], [C_EXPRS.stunned, stun],
  ];
  const look: [number, number, number] = [lerp(-42, 22, turn) + 10 * wave * Math.sin(f * 0.35), lerp(9, 7, turn), lerp(3 * doubt, 0, turn)];
  return { pose, expr, look, rotY: 10 * turn, shake: 0 };
};
/** the flash 0..1: ramps up just before "flashed", holds, then slowly fades to a warm glow (no flicker) */
export const flashAt = (f: number) => {
  if (f < CB.flash - 4) return 0;
  const up = smooth(CB.flash - 4, CB.flash + 2, f), down = smooth(CB.flash + 9, CB.flash + 44, f);
  return up * (1 - 0.65 * down);
};
const OfficeCast: React.FC<{ f: number }> = ({ f }) => {
  const t = f / 30, h = heroOffice(f), b = bossOffice(f);
  return (
    <>
      <CPerson spec={HERO_C} bandaged position={HERO_O} rotationY={HERO_YAW} t={t} pose={h.pose} expr={h.expr} look={h.look} />
      <CPerson spec={BOSS_C} position={BOSS_O} rotationY={b.rotY} t={t + 1.3} pose={b.pose} expr={b.expr} look={b.look} />
    </>
  );
};
const headOf = (p: V3, dy: number): V3 => [p[0], p[1] + dy, p[2]];
const OFFICE_GRADE = lvGrade("salon");

// ================================================================ c9-tell
const tellShot: Shot = {
  id: "c9-tell", from: CB.tell, to: CB.boss, ink: false, look: "interior", grade: OFFICE_GRADE, bloom: 0.5, xfade: 10, smooth: 12, fov: 46,
  cam: [{
    f: CB.tell, fov: 46,
    pos: dolly([1.05, 1.32, 0.48], [0.74, 1.3, 0.18], CB.tell - 10, CB.boss + 20),
    look: dolly([-1.12, 1.02, -1.08], [-1.12, 1.06, -1.1], CB.tell - 10, CB.boss + 20),
  }],
  dof: { blur: 6, focus: headOf(HERO_O, STAND_HEAD) },
  scene: ({ f }) => (
    <>
      <NagaOffice f={f} />
      <OfficeCast f={f} />
    </>
  ),
};

// ================================================================ c9-boss
const bossShot: Shot = {
  id: "c9-boss", from: CB.boss, to: CB.window, ink: false, look: "interior", grade: OFFICE_GRADE, bloom: 0.5, xfade: 10, smooth: 12, fov: 42,
  cam: [{
    f: CB.boss, fov: 42,
    pos: dolly([-1.22, 1.2, 0.78], [-1.05, 1.17, 0.5], CB.boss - 10, CB.window + 20),
    look: dolly([0.02, 0.98, -1.74], [0.04, 0.99, -1.76], CB.boss - 10, CB.window + 20),
  }],
  dof: { blur: 7, focus: headOf(BOSS_O, 1.02) },
  scene: ({ f }) => (
    <>
      <NagaOffice f={f} />
      <OfficeCast f={f} />
    </>
  ),
};

// ================================================================ c10-flash
const flashShot: Shot = {
  id: "c10-flash", from: CB.window, to: CB.harbour, ink: false, look: "interior", grade: OFFICE_GRADE, xfade: 10, smooth: 12, fov: 50,
  bloom: (f) => 0.5 + 0.45 * flashAt(f),
  cam: [{
    f: CB.window, fov: 50,
    pos: dolly([-0.86, 1.32, 2.1], [-0.82, 1.28, 1.68], CB.window - 10, CB.harbour + 20),
    look: dolly([-0.62, 1.12, -1.4], [-0.6, 1.13, -1.45], CB.window - 10, CB.harbour + 20),
  }],
  dof: { blur: 3, focus: [-0.5, 1.1, -1.3] },
  scene: ({ f }) => (
    <>
      <NagaOffice f={f} flash={flashAt(f)} lift={smooth(CB.flash + 2, CB.flash + 40, f)} />
      <OfficeCast f={f} />
    </>
  ),
};

// ================================================================ c11-after
const HERO_A: V3 = [-1.08, 0, -1.95], BOSS_A: V3 = [0.05, 0, -2.0];
/** on one knee behind the desk end, the left hand on the desk top (the desk is to his left-front) */
const RISE_L: PoseDef = {
  root: [0, -0.215, -0.05], spine: [10, 0, 0], head: [-8, 0, 0],
  hipR: [-86, 0, -8], knR: 88, ftR: -2, hipL: [-4, 0, 6], knL: 92, ftL: -8,
  ikL: { hand: [0.3, 0.55, 0.42], pole: [0.8, 0.3, -0.2], rot: [-80, 0, 0] },
  ikR: { hand: [-0.13, 0.37, 0.27], pole: [-0.6, 0.6, 0.0], rot: [0, 0, 0] },
};
const STAND_L: PoseDef = {
  hipL: [0, 0, 3], hipR: [0, 0, -3], spine: [3, 0, 0], head: [-2, 0, 0], shR: [2, 0, -8], elR: -14,
  ikL: { hand: [0.3, 0.58, 0.4], pole: [0.8, 0.3, -0.2], rot: [-80, 0, 0] },
};
const afterShot: Shot = {
  id: "c11-after", from: CB.after, to: CB.end, ink: false, look: "interior", grade: lvGrade("attic"), bloom: 0.6, xfade: 12, smooth: 12, fov: 50,
  cam: [{
    f: CB.after, fov: 50,
    pos: dolly([-0.5, 0.92, 1.8], [-0.55, 0.98, 1.45], CB.after - 10, CB.end + 20),
    look: dolly([-0.44, 0.74, -1.9], [-0.48, 0.84, -1.92], CB.after - 10, CB.end + 20),
  }],
  dof: { blur: 4, focus: (f) => [HERO_A[0], lerp(0.7, 1.2, smooth(CB.after + 20, CB.survived, f)), HERO_A[2]] },
  scene: ({ f }) => {
    const t = f / 30;
    const lift = smooth(CB.after + 6, CB.after + 18, f);             // lifts his head
    const kneel = smooth(CB.after + 16, CB.after + 32, f);           // up on one knee, hand on the desk
    const stand = smooth(CB.survived - 26, CB.survived - 4, f);      // stands
    const alive = smooth(CB.survived - 4, CB.survived + 10, f);
    const bossLook = smooth(CB.after + 26, CB.after + 44, f);
    return (
      <>
        <NagaOffice f={f} damage airT={(f - CB.after) / 30} shadowTarget={[-0.4, 0.7, -1.4]} />
        <CPerson spec={HERO_C} bandaged loose={1} position={HERO_A} rotationY={12} t={t}
          pose={[C_POSES.crouch, { pose: RISE_L, w: kneel }, { pose: STAND_L, w: stand }]}
          expr={[[C_EXPRS.stunned, 1 - alive], [YAMA_EXPRS.alive, 0.6 * alive], [YAMA_EXPRS.dazed, 0.4 * alive]]}
          look={[lerp(0, 18, kneel) * (1 - stand), 22 * lift * (1 - kneel) + lerp(6, 0, stand), 0]} />
        <CPerson spec={BOSS_C} position={BOSS_A} rotationY={-8} t={t + 0.6} pose={C_POSES.floorSit}
          expr={C_EXPRS.stunned} look={[-34 * bossLook, 6 + 10 * bossLook * (1 - stand) + 16 * stand, 0]} />
      </>
    );
  },
};

export const officeShots = (): { bureau: Shot; tell: Shot; boss: Shot; flash: Shot; after: Shot } =>
  ({ bureau: bureauShot, tell: tellShot, boss: bossShot, flash: flashShot, after: afterShot });
