// Video 03 "Yamaguchi" — part B, the riverside street in Hiroshima (owner: agent B). World axes: hiroshimaRiver.tsx
// (x along the river: -x = toward the station, +x = back toward the shipyard; the river at z < -3; the blast is far
// ACROSS the river, behind-left of him as he walks back: BLAST_DIR).
//   b4-street [SEG.walk, W.stamp)   "He was walking to the train station when he realized he had forgotten his name stamp":
//             side view from the river, the three walk with suitcases toward the station (-x), a tram passes behind;
//             he slows, stops, pats his pockets with his right hand ("oh no"), the colleagues stop and look back.
//   b5-turn   [SEG.turn, SEG.bomb)  "so he turned back, and the sky flashed white.": he waves them on, turns round
//             (through facing us), walks back alone (+x); the camera glides round to his front-right; on "flashed" the
//             sky over the river behind him floods with cream light (glare just above his shoulder, a hard second light,
//             long shadows toward us), he flinches away from it — toward the camera — the right hand up as a visor.
//   b6-cloud  [SEG.bomb, BR.wave)   "The bomb went off three kilometers away,": from the street side, low: he stands in
//             front (3/4), behind him the river, the far bank, the city and the hills, and over them the cloud rises.
//   b6-wave   [BR.wave, BR.alive)   "knocked him down and burned": the wall of dust, leaves and papers rolls in from the
//             river (his left), tears the suitcase from his hand and throws him down (W.knocked), facing us.
//   b6-alive  [BR.alive, SEG.train) "the left side of his body, but he was alive.": the dust settles; he sits up, torn
//             left sleeve, reddened left arm and cheek, looks at his arm, lifts his head, breathing hard — alive.
import React from "react";
import * as THREE from "three";
import type { Shot } from "../../engine/Stage";
import type { CamKey } from "../../engine/camera";
import { dolly, crane } from "../../engine/camera";
import type { Mats, PoseLayer } from "../../cast3d/rig";
import { fk } from "../../cast3d/rig";
import { personRig } from "../../cast3d/Person";
import { HiroRiver } from "../../world/yama/hiroshimaRiver";
import { DustWave, Haze } from "../../world/yama/hiroshimaFx";
import { Mushroom, mushroomTop } from "../../world/yama/mushroom";
import { Suitcase, carryMatrix } from "../../world/yama/hiroshimaProps";
import { BLAST_DIR, HIRO_SUN, bump, mix3, nrm3 } from "../../world/yama/hiroshimaKit";
import { SEG, W, T } from "./timeline";
import {
  BPerson, HERO, HERO_BURNED, COLLEAGUE_GREY, COLLEAGUE_BLUE, YAMA_EXPRS, V3, lerp, sramp, clamp01, headAt, walkDist,
  CARRY_R, CARRY_L, PAT_R, WAVE_R, FLINCH, HIT, LIE, sitUp, STREET_GRADE, FLASH_GRADE, DUST_GRADE, gradeMix, Mix,
} from "./shotsB_kit";

const at = T.at;
export const BR = {
  walk: SEG.walk,              // 396
  stop0: at("realized") - 4,   // 449: he slows
  stop1: at("realized") + 8,   // 461: stopped
  stamp: W.stamp,              // 500 (the insert)
  turn: SEG.turn,              // 592
  flash: W.flash1,             // 656
  bomb: SEG.bomb,              // 692
  wave: W.knocked - 8,         // 752
  knocked: W.knocked,          // 760
  burned: W.burned,            // 787
  alive: W.knocked + 48,       // 808
  aliveW: W.alive,             // 847
  end: SEG.train,              // 866
};
const Z_HERO = -1.0, Z_GREY = -0.32, Z_BLUE = 0.32;
const WALK_SPEED = 0.78, F0 = BR.walk - 16;
const X0 = 2.75;
const xHeroWalk = (f: number) => X0 - walkDist(f, F0, BR.stop0, BR.stop1, WALK_SPEED);
const X_STOP = xHeroWalk(BR.stop1 + 1);
/** colleagues: walk on two more steps, stop, turn back toward him */
const colStop = [BR.stop1 + 14, BR.stop1 + 8];
const colX0 = [X0 - 0.42, X0 - 0.18];
const xCol = (i: number, f: number) => colX0[i] - walkDist(f, F0, colStop[i] - 12, colStop[i], WALK_SPEED);
/** after shot 5's wave-on they walk off toward the station again */
const colOff = (i: number) => BR.turn + 22 + i * 4;
const xColAll = (i: number, f: number) => xCol(i, f) - (f > colOff(i) ? walkDist(f, colOff(i), 10_000, 10_001, WALK_SPEED) : 0);
const walkT = (d: number) => d / WALK_SPEED;          // seconds of walk cycle for a distance (no foot slide)
const CASE_COL = "#6e4428";

// ---------------------------------------------------------------- the hero across shots 4-6
const TURN0 = BR.turn + 22, TURN1 = TURN0 + 16;       // turns round (through facing the river / camera)
const BACK0 = TURN1 - 2;                              // walks back toward the shipyard (+x)
const xBack = (f: number) => X_STOP + walkDist(f, BACK0, BR.flash, BR.flash + 9, WALK_SPEED);
const X_FLASH = xBack(BR.flash + 12);
const flashK = (f: number) => sramp(f, BR.flash - 4, BR.flash + 6) * (1 - 0.18 * sramp(f, BR.flash + 16, BR.bomb + 4));
/** horizontal bearing toward the blast, the wave's travel (away from it) and the matching yaws (deg) */
const BH: V3 = nrm3([BLAST_DIR[0], 0, BLAST_DIR[2]]);
const PDIR: V3 = [-BH[0], 0, -BH[2]];
const yawOf = (v: V3) => ((Math.atan2(v[0], v[2]) * 180) / Math.PI + 360) % 360;
const YAW_BLAST = yawOf(BH);                                  // ~211.5: facing the blast
const WIND_YAW = yawOf(PDIR);
const FALL = 0.62;                                            // metres he is thrown along PDIR
const HERO_W: V3 = [X_FLASH, 0, Z_HERO];
const fallK = (f: number) => sramp(f, BR.knocked + 2, BR.knocked + 15);
const LIE_AT: V3 = [HERO_W[0] + PDIR[0] * FALL, 0, HERO_W[2] + PDIR[2] * FALL];
const caseOn = (M: Mats) => <Suitcase matrix={carryMatrix(M.haL)} color={CASE_COL} />;

function heroStreet(f: number) {
  const d = walkDist(f, F0, BR.stop0, BR.stop1, WALK_SPEED);
  const stopK = sramp(f, BR.stop0, BR.stop1 + 4);
  const patK = sramp(f, BR.stop1 + 2, BR.stop1 + 10);
  const real = sramp(f, BR.stop0 + 2, BR.stop1);
  const pose: PoseLayer[] = [{ pose: "walk", t: walkT(d) }, { pose: "stand", w: stopK }, { pose: CARRY_L, mask: "armL" }, { pose: PAT_R, w: patK, t: f / 30 }];
  return {
    spec: HERO, position: [xHeroWalk(f), 0, Z_HERO] as V3, rotationY: 270, t: f / 30, pose,
    expr: [[YAMA_EXPRS.calm, 1 - real], [YAMA_EXPRS.realize, real]] as Mix,
    look: [0, -10 * patK] as [number, number], wind: 0.25, windYaw: 90,
    attach: caseOn,
  };
}
function heroTurn(f: number) {
  // wave the colleagues on, turn round, walk back toward the shipyard, the flash: stop, flinch away from the light
  const wave = bump(f, BR.turn + 2, BR.turn + 8, TURN0 - 4, TURN0 + 2);
  const yaw = lerp(270, 90, sramp(f, TURN0, TURN1));
  const walking = f >= BACK0;
  const d = walkDist(f, BACK0, BR.flash, BR.flash + 9, WALK_SPEED);
  const walkW = (walking ? 1 : 0) * (1 - sramp(f, BR.flash + 2, BR.flash + 10));
  const shield = sramp(f, BR.flash + 1, BR.flash + 9);
  const pose: PoseLayer[] = [{ pose: "stand" }, { pose: "walk", t: walkT(d), w: walkW }, { pose: CARRY_L, mask: "armL" }, { pose: WAVE_R, w: wave, t: f / 30 }, { pose: FLINCH, w: shield, mask: "upper" }];
  const fl = flashK(f);
  return {
    spec: HERO, position: [walking ? xBack(f) : X_STOP, 0, Z_HERO] as V3, rotationY: yaw, t: f / 30 + 0.4, pose,
    expr: [[YAMA_EXPRS.realize, 0.4 * (1 - sramp(f, TURN0, TURN1))], [YAMA_EXPRS.calm, 0.6 * (1 - fl)], [YAMA_EXPRS.squint, fl]] as Mix,
    look: [-22 * shield, -6 * shield] as [number, number], wind: 0.25 + 0.3 * fl, windYaw: WIND_YAW,
    attach: caseOn,
  };
}
function colleague(i: number, f: number) {
  const spec = i === 0 ? COLLEAGUE_GREY : COLLEAGUE_BLUE, z = i === 0 ? Z_GREY : Z_BLUE;
  const d = walkDist(f, F0, colStop[i] - 12, colStop[i], WALK_SPEED);
  const stopK = sramp(f, colStop[i] - 12, colStop[i] + 2);
  const back = sramp(f, colStop[i] + 2, colStop[i] + 16) * (1 - sramp(f, colOff(i) - 10, colOff(i)));
  const off = f > colOff(i) - 2;
  const d2 = off ? walkDist(f, colOff(i), 10_000, 10_001, WALK_SPEED) : 0;
  const nod = bump(f, BR.turn + 8, BR.turn + 12, BR.turn + 15, BR.turn + 20);
  const pose: PoseLayer[] = off
    ? [{ pose: "walk", t: walkT(d2) + i * 0.3 }, { pose: CARRY_R, mask: "armR" }]
    : [{ pose: "walk", t: walkT(d) + i * 0.3 }, { pose: "stand", w: stopK }, { pose: CARRY_R, mask: "armR" }];
  return {
    spec, position: [xColAll(i, f), 0, z] as V3, rotationY: lerp(270, 155, back), t: f / 30 + i, pose,
    expr: (back > 0.3 ? YAMA_EXPRS.friendly : YAMA_EXPRS.calm), look: [lerp(0, 20, back), -12 * nod] as [number, number],
    wind: 0.2, windYaw: 90,
    attach: (M: Mats) => <Suitcase matrix={carryMatrix(M.haR)} color={i === 0 ? "#5e4a3a" : "#7a4a2a"} />,
  };
}
/** standing at the flash spot (6a/6b): the visor hand comes down, he lifts his head and half turns toward the light
 *  (his left side to the blast); the wave hits that side, spins him round and throws him on his back, feet toward the
 *  blast. Yaw grows = he turns to his left. */
const YAW_6 = 104;
function heroBlast(f: number) {
  const lift = sramp(f, BR.bomb + 6, BR.bomb + 36), toLight = sramp(f, BR.bomb + 16, BR.wave);
  const hit = sramp(f, BR.knocked - 2, BR.knocked + 3), fall = fallK(f);
  const spin = sramp(f, BR.knocked, BR.knocked + 14);
  const yaw = lerp(90, YAW_6, toLight) + (YAW_BLAST - YAW_6) * spin;
  const pose: PoseLayer[] = [{ pose: "stand" }, { pose: CARRY_L, mask: "armL", w: 1 - hit }, { pose: FLINCH, w: (1 - lift) * (1 - hit), mask: "upper" }, { pose: HIT, w: hit * (1 - fall) }, { pose: LIE, w: fall }];
  const pos = mix3(HERO_W, LIE_AT, sramp(f, BR.knocked, BR.knocked + 16));
  const stir = bump(f, BR.burned - 4, BR.burned + 4, BR.burned + 14, BR.burned + 24);
  return {
    spec: HERO_BURNED, injuryK: sramp(f, BR.burned - 8, BR.burned + 10), position: pos, rotationY: yaw, t: f / 30 + 0.4, pose,
    expr: [[YAMA_EXPRS.squint, (1 - lift) * (1 - hit)], [YAMA_EXPRS.dazed, lift * (1 - hit)], [YAMA_EXPRS.squint, hit * (1 - stir)], [YAMA_EXPRS.pain, stir]] as Mix,
    look: [lerp(-22, 16, lift) * (1 - hit), lerp(-6, 8, lift) * (1 - hit) + 16 * stir] as [number, number],
    wind: clamp01(sramp(f, BR.knocked - 8, BR.knocked) * (1 - sramp(f, BR.knocked + 20, BR.knocked + 40))) + 0.2, windYaw: WIND_YAW,
    attach: (M: Mats) => (f < BR.knocked ? caseOn(M) : null),
  };
}
/** the suitcase is torn out of his hand at the hit (BR.knocked): it leaves the hand exactly where the hand holds it on
 *  that frame (same rig as the drawn person), tumbles once away from him (his left, toward the river) and lands flat */
const _root = (pos: V3, yaw: number, s: number) => new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (yaw * Math.PI) / 180), new THREE.Vector3(s, s, s));
const CASE_REL = (() => {
  const p = heroBlast(BR.knocked);
  return _root(p.position, p.rotationY, HERO_BURNED.height ?? 1).multiply(carryMatrix(fk(personRig(p)).haL));
})();
const LEFT_6: V3 = [Math.cos((YAW_6 * Math.PI) / 180), 0, -Math.sin((YAW_6 * Math.PI) / 180)];   // his left at the hit
const CASE_LAND: V3 = [HERO_W[0] + LEFT_6[0] * 1.1 + PDIR[0] * 0.1, 0, HERO_W[2] + LEFT_6[2] * 1.1 + PDIR[2] * 0.1];   // clear of his feet
const caseMatrix = (f: number) => {
  const u = sramp(f, BR.knocked, BR.knocked + 12);
  const p0 = new THREE.Vector3(), q0 = new THREE.Quaternion(), s0 = new THREE.Vector3();
  CASE_REL.decompose(p0, q0, s0);
  const q1 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ((YAW_6 + 60) * Math.PI) / 180);
  const axis = new THREE.Vector3(PDIR[2], 0, -PDIR[0]).normalize();
  const q = new THREE.Quaternion().setFromAxisAngle(axis, 2 * Math.PI * u).multiply(q0.clone().slerp(q1, u));
  const p = p0.clone().lerp(new THREE.Vector3(...CASE_LAND), u);
  p.y += 0.3 * Math.sin(Math.PI * u);
  return new THREE.Matrix4().compose(p, q, s0);
};
const FlyingCase: React.FC<{ f: number }> = ({ f }) => (f >= BR.knocked ? <Suitcase matrix={caseMatrix(f)} color={CASE_COL} /> : null);
function heroAlive(f: number) {
  const sit = sramp(f, BR.alive + 4, BR.alive + 28);
  const lookArm = bump(f, BR.alive + 24, BR.alive + 30, BR.aliveW - 6, BR.aliveW + 2);
  const up = sramp(f, BR.aliveW - 6, BR.aliveW + 4);
  const pose: PoseLayer[] = [{ pose: LIE }, { pose: sitUp(1), w: sit, t: f / 30 }];
  return {
    spec: HERO_BURNED, injuryK: 1, position: LIE_AT, rotationY: YAW_BLAST, t: f / 30 + 0.4, pose, breathe: false,
    expr: [[YAMA_EXPRS.pain, 1 - up], [YAMA_EXPRS.alive, up]] as Mix,
    look: [lerp(0, 12, lookArm), lerp(10, -30, lookArm) + 6 * up] as [number, number], wind: 0.15, windYaw: WIND_YAW,
  };
}

// ---------------------------------------------------------------- shots
const STREET_TRAM = (f: number) => 13 - 0.2 * (f - BR.walk);
const streetCam: CamKey[] = [
  // tracking from the river a little ahead of them (faces 3/4), then settling closer, ahead-right of where he stops
  { f: BR.walk, pos: (f) => [xHeroWalk(f) - 2.3, 1.18, -6.4], look: (f) => [xHeroWalk(f) - 0.5, 1.02, Z_HERO + 0.3], fov: 34 },
  { f: BR.stop0 - 6, dur: 44, pos: [X_STOP - 1.75, 1.2, -4.7], look: [X_STOP - 0.3, 1.1, Z_HERO + 0.25], fov: 36 },
];
const street: Shot = {
  id: "b4-street", from: BR.walk, to: BR.stamp, look: "day", ink: false, bloom: 0.45, xfade: 12, grade: STREET_GRADE,
  cam: streetCam,
  dof: { blur: 4, focus: (f) => headAt([f < BR.stop1 ? xHeroWalk(f) : X_STOP, 0, Z_HERO]) },
  scene: ({ f }) => (
    <>
      <HiroRiver f={f} tramX={STREET_TRAM(f)} shadowTarget={[X_STOP, 0.8, Z_HERO + 1]} shadowSize={9} />
      <BPerson {...heroStreet(f)} />
      <BPerson {...colleague(0, f)} />
      <BPerson {...colleague(1, f)} />
    </>
  ),
};

const X_E = X_FLASH;
/** b5 ends at his front-right (street side, 50 deg off his front): he walks toward us, behind him over the river the
 *  sky floods with light (the glare just above his shoulder), long shadows run toward us, he flinches toward the lens */
const CAM5_DIR: V3 = [Math.sin((40 * Math.PI) / 180), 0, Math.cos((40 * Math.PI) / 180)];
const CAM5_END: V3 = [X_E + CAM5_DIR[0] * 4.4, 0.9, Z_HERO + CAM5_DIR[2] * 4.4];
const turnCam: CamKey[] = [{
  f: BR.turn,
  pos: crane([X_STOP + 0.1, 1.2, -5.4], [X_STOP + 4.2, 1.1, -4.6], CAM5_END, BR.turn + 8, BR.flash + 8),   // a wide arc round him
  look: dolly([X_STOP - 0.4, 1.02, Z_HERO + 0.2], [X_E, 1.62, Z_HERO], BR.turn + 8, BR.flash + 8),
  fov: (f) => lerp(36, 46, sramp(f, BR.turn + 8, BR.flash + 8)),
}];
const turn: Shot = {
  id: "b5-turn", from: BR.turn, to: BR.bomb, look: "day", ink: false, xfade: 12,
  bloom: (f) => 0.45 + 0.5 * flashK(f),
  grade: (f) => gradeMix(STREET_GRADE, FLASH_GRADE, flashK(f)),
  cam: turnCam,
  dof: { blur: 4, focus: (f) => headAt([f < BACK0 ? X_STOP : xBack(f), 0, Z_HERO]) },
  scene: ({ f }) => (
    <>
      <HiroRiver f={f} flash={flashK(f)} shadowTarget={[X_E + 2, 0.8, Z_HERO + 1.5]} shadowSize={8} />
      <BPerson {...heroTurn(f)} />
      <BPerson {...colleague(0, f)} />
      <BPerson {...colleague(1, f)} />
    </>
  ),
};

/** the cloud 3 km away along the blast bearing, beyond the far bank, the city and the hills (agent A's <Mushroom>) */
const CLOUD_AT: V3 = [HERO_W[0] + BH[0] * 3000, 0, HERO_W[2] + BH[2] * 3000];
const cloudT = (f: number) => 0.3 + 0.24 * sramp(f, BR.bomb - 20, BR.wave + 30);
const CLOUD_SCALE = 960 / mushroomTop(cloudT(BR.wave), 1);
/** low on the street side, 9 m from him on the far side of the bearing: he stands big in the lower half (3/4 front,
 *  head turned toward us), behind him the river and the far bank, the cloud above the hills */
const CAM6A: V3 = [HERO_W[0] - BH[0] * 9, 2.2, HERO_W[2] - BH[2] * 9];
/** a point 100 m ahead along the bearing, `up` degrees above the camera's level */
const look6 = (c: V3, up: number): V3 => [c[0] + BH[0] * 100, c[1] + 100 * Math.tan((up * Math.PI) / 180), c[2] + BH[2] * 100];
const CAM6A_END: V3 = [CAM6A[0] + BH[0] * 0.8, 2.4, CAM6A[2] + BH[2] * 0.8];
const cloudCam: CamKey[] = [{
  f: BR.bomb,
  pos: dolly(CAM6A, CAM6A_END, BR.bomb, BR.wave + 12),
  look: dolly(look6(CAM6A, 2.3), look6(CAM6A_END, 2.6), BR.bomb, BR.wave + 12),
  fov: 50,
}];
const cloud: Shot = {
  id: "b6-cloud", from: BR.bomb, to: BR.wave, look: "day", ink: false, bloom: 0.5, xfade: 12,
  grade: gradeMix(STREET_GRADE, DUST_GRADE, 0.25),
  cam: cloudCam,
  dof: { blur: 2, focus: () => headAt(HERO_W) },
  scene: ({ f }) => (
    <>
      <HiroRiver f={f} flash={0.06 * (1 - sramp(f, BR.bomb, BR.bomb + 20))} dust={0.12} shadowTarget={[HERO_W[0], 1, HERO_W[2] + 2]} shadowSize={9} />
      <Mushroom t={cloudT(f)} scale={CLOUD_SCALE} pos={CLOUD_AT} sunDir={HIRO_SUN} haze="#dfe3e0" hazeAmt={0.3} />
      <BPerson {...heroBlast(f)} />
    </>
  ),
};

const V6: V3 = nrm3([-PDIR[2], 0, PDIR[0]]);       // side view across the wave's path: in front of him, a little left
const waveFront = (f: number) => (f - BR.knocked) * 0.55;
const dustK = (f: number) => sramp(f, BR.knocked - 4, BR.knocked + 14);
const waveCam: CamKey[] = [{
  f: BR.wave,
  pos: dolly([HERO_W[0] - V6[0] * 5.6, 1.05, HERO_W[2] - V6[2] * 5.6], [HERO_W[0] - V6[0] * 5.2 + PDIR[0] * 0.35, 0.95, HERO_W[2] - V6[2] * 5.2 + PDIR[2] * 0.35], BR.wave, BR.alive),
  look: dolly([HERO_W[0] + PDIR[0] * 0.2, 0.85, HERO_W[2] + PDIR[2] * 0.2], [LIE_AT[0] + PDIR[0] * 0.2, 0.45, LIE_AT[2] + PDIR[2] * 0.2], BR.wave + 8, BR.knocked + 30),
  fov: 44,
}];
const wave: Shot = {
  id: "b6-wave", from: BR.wave, to: BR.alive, look: "day", ink: false, bloom: 0.45, xfade: 8,
  kicks: [[BR.knocked, 1.4], [BR.knocked + 4, 0.7]],
  grade: (f) => gradeMix(gradeMix(STREET_GRADE, DUST_GRADE, 0.25), DUST_GRADE, dustK(f)),
  cam: waveCam,
  dof: { blur: 3, focus: (f) => mix3(headAt(HERO_W), [LIE_AT[0], 0.35, LIE_AT[2]], fallK(f)) },
  scene: ({ f }) => (
    <>
      <HiroRiver f={f} dust={dustK(f) * 0.85 + 0.12} shadowTarget={[HERO_W[0], 0.6, HERO_W[2]]} shadowSize={8} />
      <DustWave origin={HERO_W} dir={PDIR} front={waveFront(f)} amount={1 - sramp(f, BR.knocked + 18, BR.alive)} />
      <BPerson {...heroBlast(f)} />
      <FlyingCase f={f} />
    </>
  ),
};

/** 45 deg on from the wave camera: in front of him and to his right; the burned left arm rests out toward the lens */
const LEFT_FRONT: V3 = nrm3([BH[0] - V6[0], 0, BH[2] - V6[2]]);
const sitHead = (f: number): V3 => mix3([LIE_AT[0] + PDIR[0] * 0.55, 0.32, LIE_AT[2] + PDIR[2] * 0.55], [LIE_AT[0] + BH[0] * 0.08, 0.86, LIE_AT[2] + BH[2] * 0.08], sramp(f, BR.alive + 4, BR.alive + 28));
const aliveCam: CamKey[] = [{
  f: BR.alive,
  pos: dolly([LIE_AT[0] + LEFT_FRONT[0] * 3.0, 0.72, LIE_AT[2] + LEFT_FRONT[2] * 3.0], [LIE_AT[0] + LEFT_FRONT[0] * 2.5, 0.92, LIE_AT[2] + LEFT_FRONT[2] * 2.5], BR.alive, BR.end + 10),
  look: (f) => sitHead(f - 4),
  fov: 40,
}];
const alive: Shot = {
  id: "b6-alive", from: BR.alive, to: BR.end, look: "day", ink: false, bloom: 0.45, xfade: 14,
  grade: DUST_GRADE,
  cam: aliveCam,
  dof: { blur: 6, focus: (f) => sitHead(f) },
  scene: ({ f }) => (
    <>
      <HiroRiver f={f} dust={lerp(0.97, 0.75, sramp(f, BR.alive, BR.end))} shadowTarget={[LIE_AT[0], 0.5, LIE_AT[2]]} shadowSize={6} />
      <Haze center={[LIE_AT[0], 1.6, LIE_AT[2]]} I={1 - 0.4 * sramp(f, BR.alive, BR.end)} />
      <BPerson {...heroAlive(f)} />
      <Suitcase matrix={caseMatrix(BR.knocked + 12)} color={CASE_COL} />
    </>
  ),
};

export const streetShots = (): Shot[] => [street];
export const riverShots = (): Shot[] => [turn, cloud, wave, alive];
