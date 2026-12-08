// Video 01 "Onoda" — shots 1-2, segment [0, SEG.years) (owner of this file + shots12_*.ts).
//   SHOT 1 HOOK [0, SEG.order): one continuous move from ~420 m over the morning sea to the island, down the canopy
//     chimney (leaves brush the lens), curving in to land on an extreme close-up of the OLD soldier (age 1, haunted,
//     rifle muzzle-up at port arms, perfectly still in deep shade); creeps in onto his eyes from "war … already ended".
//   SHOT 2 THE ORDER [SEG.order, SEG.years): keeps pushing into his right pupil (finishing with the fov) until the frame
//     is dark -> (cut inside the dark, a short black dip hides it) -> pulls back out of the SAME eye, now young (age 0),
//     looking at us -> the young soldier at attention and the OFFICER beside him, turned to him, on the moonlit beach;
//     slow orbit; the officer gives the order (stern, talking), on "promise" softens and puts his right hand on the
//     soldier's left shoulder (he glances at him); ends pushing into the beach lantern's flame until warm glow fills the
//     frame (-> shots34). Overlays: a 12-frame black dip hides the cut; a warm radial glow covers the last ~10 frames.
// Every beat is anchored to words (timeline.ts T.at). Shot ids: "s12-hook" [0, LAND), "s12-eyes" [LAND, CUT),
// "s12-beach" [CUT, SEG.years).
import React, { useMemo } from "react";
import * as THREE from "three";
import { AbsoluteFill } from "remotion";
import { Shots } from "../../engine/Stage";
import type { Shot } from "../../engine/Stage";
import type { V3 } from "../../engine/camera";
import { Person, PersonProps, eyeWorld, headWorld, personRig } from "../../cast3d/Person";
import { fk } from "../../cast3d/rig";
import type { Face } from "../../cast3d/face";
import { faceOf } from "../../cast3d/face";
import { HERO, OFFICER } from "../../cast3d/cast";
import { IslandWorld } from "../../world/IslandWorld";
import { ISLAND, ISLAND_SPOT } from "../../world/island";
import { JungleCanopy, JungleFloor } from "../../world/jungle";
import { blendMood, MOODS, moodGrade, MOOD_BLOOM } from "../../world/moods";
import { BEACH, beachY, NightBeach } from "../../world/beach";
import { KeroseneLamp } from "../../world/fire";
import { Prop } from "../../world/props";
import { DIVE, DIVE_JUNGLE } from "../../world/GhWorld";
import { SEG, T, TOTAL } from "./timeline";
import { add, CamOut, clamp01, hookDive, HookDive, len, lerp, logSpline, lsm, mix, nrm, onAxis, ramp, smooth, spline, sub, toV3 } from "./shots12_cam";

const at = T.at;

// ================================================================ beats (absolute frames)
export const B = {
  land: at("war") + 5,                 // the dive lands in front of his face
  eyes: at("already"),                 // creeping onto the eyes
  blink: at("ended") + 2,              // one slow blink, then the stare
  push: SEG.order,                     // "In 1944": push into the pupil
  cut: at("at") - 5,                    // frame fully dark -> beach (young eye), just before "at just twenty-two"
  reveal: at("philippines>"),          // two-shot established
  order: at("with"),                   // the officer speaks the order
  never: at("never"),                  // firm nod
  promise: at("promise"),              // softens, reaches for the shoulder
  hand: at("commander") + 4,           // hand lands on the shoulder
  come: at("come"),
  lantern: at("they"),                 // drift to the lantern
  end: SEG.years,
};

// ================================================================ shot 1: the old soldier in the jungle
const S = ISLAND_SPOT;
const W = (x: number, y: number, z: number): V3 => [S[0] + x, S[1] + y, S[2] + z];
const AX = [Math.cos(ISLAND.rot), Math.sin(ISLAND.rot)];
/** the old soldier: fixed pose (no breathing: perfectly still), staring straight into the lens */
export const OLD: PersonProps = {
  spec: HERO, age: 1, pose: "holdRifle", rifle: "hands", expr: "haunted", position: DIVE.soldier, rotationY: 0,
  t: 1.2, breathe: false, look: [0, 7], catchlight: 0.75,
};
const oldBlink = (f: number) => { const u = (f - B.blink) / 9; return u > 0 && u < 1 ? Math.sin(Math.PI * u) ** 0.8 : 0; };
// face geometry (static: he does not move)
const oEyeR = toV3(eyeWorld(OLD, -1, 0)), oEyeL = toV3(eyeWorld(OLD, 1, 0));
const oNormR = nrm(sub(toV3(eyeWorld(OLD, -1, 1)), oEyeR)), oNormL = nrm(sub(toV3(eyeWorld(OLD, 1, 1)), oEyeL));
const oMid = mix(oEyeR, oEyeL, 0.5), oAxis = nrm(add(oNormR, oNormL));
/** the pupil aim point: a little below / outside the centre, away from the highlights */
const pupilAim = (eye: V3, n: V3, right: V3): V3 => add(add(eye, right, 0.004), [0, -0.006, 0]);
const oRight = nrm(sub(oEyeL, oEyeR));
const oPupil = pupilAim(oEyeR, oNormR, oRight);
/** where the dive lands: on the face axis, at eye height */
const D_LAND = 1.55;
const oTarget = add(oMid, [0, -0.02, 0]);

const DIVE_OPTS: HookDive = {
  start: W(-AX[0] * 700, 420, -AX[1] * 700),
  islandLook: W(AX[0] * 160, -25, AX[1] * 160),
  chimney: DIVE.chimney,
  subject: oTarget,
  heights: [[0, 420], [30, 118], [50, 33], [59, 14]],
  land: B.land, landDist: D_LAND, landElev: 3,
  fovLand: 34,
};
/** distance to the face after the landing, then into the pupil (ends with the fov, not the distance) */
const oDist = logSpline([[B.land, D_LAND], [B.eyes + 8, 1.2], [B.push, 1.06], [B.push + 12, 0.5], [B.push + 22, 0.2], [B.cut - 4, 0.14], [B.cut, 0.14]], 0, 0);
const oFov = spline([[B.land, 34], [B.eyes + 8, 30], [B.push, 29], [B.push + 12, 26], [B.push + 22, 18], [B.cut - 4, 6], [B.cut, 2.2]], 0, 0);

export function hookCam(f: number): CamOut & { cl: number } {
  const d = hookDive(DIVE_OPTS, f);
  if (f <= B.land) return d;
  const k = ramp(f, B.push + 2, B.push + 22);                  // face axis -> right-eye axis
  const landAxis = nrm(sub(d.pos, oTarget)), faceAxis = nrm(mix(landAxis, oAxis, ramp(f, B.land, B.eyes + 8)));
  const target = mix(oTarget, oPupil, k), axis = nrm(mix(faceAxis, oNormR, k));
  const c = onAxis(target, axis, oDist(f), oFov(f));
  return { ...c, cl: d.cl };
}
const diveK = (f: number) => smooth(30, 13, hookCam(f).pos[1] - S[1]);

/** soft light through the chimney onto his face + a faint cool bounce (readable on a phone, still deep shade) */
const FaceLight: React.FC<{ target: V3; k: number }> = ({ target, k }) => {
  const L = useMemo(() => {
    const key = new THREE.SpotLight("#fff0d2", 0, 7, 0.4, 0.85, 1.6);
    key.castShadow = false;
    const fill = new THREE.PointLight("#b9d6c0", 0, 4, 2);
    return { key, fill };
  }, []);
  L.key.intensity = 6 * k; L.key.position.set(target[0] + 1.3, target[1] + 2.3, target[2] + 1.2); L.key.target.position.set(...target);
  L.fill.intensity = 0.55 * k; L.fill.position.set(target[0] - 0.9, target[1] - 0.2, target[2] + 1.2);
  return (<><primitive object={L.key} dispose={null} /><primitive object={L.key.target} dispose={null} /><primitive object={L.fill} dispose={null} /></>);
};

// Lens blur caveat: postprocessing's EffectPass copies camera.near/far into its depth uniforms only when the composer is
// built, while <IslandWorld> moves the near plane every frame (nearFor(clearance): 3 m high up -> 0.04 m at the face).
// In a continuous render the DOF would then read wrong depths and defocus everything. So: NO lens blur during the dive
// (crisp all the way), and the close-up part is its own shot from the landing on (near is a constant 0.04 there), so
// its composer is built with the right near/far; its blur fades in only once the ECU has settled.
const hookScene: Shot["scene"] = ({ f }) => {
  const k = diveK(f);
  return (
    <>
      <IslandWorld mood={blendMood(MOODS.morning, MOODS.shade, k)} />
      <JungleCanopy {...DIVE_JUNGLE} />
      <JungleFloor {...DIVE_JUNGLE} shafts={k} />
      <FaceLight target={oTarget} k={smooth(14, 4, hookCam(f).pos[1] - S[1])} />
      <Person {...OLD} blink={oldBlink(f)} />
    </>
  );
};
const hookCamKeys: Shot["cam"] = [{ f: 0, pos: (f) => hookCam(f).pos, look: (f) => hookCam(f).look, fov: (f) => hookCam(f).fov }];
const hook: Shot = {
  id: "s12-hook", from: 0, to: B.land, ink: false, look: "golden", bloom: (f) => lerp(MOOD_BLOOM.morning, MOOD_BLOOM.shade, diveK(f)),
  cam: hookCamKeys, grade: (f) => moodGrade({ from: "morning", to: "shade", t: diveK(f) }),
  scene: hookScene,
};
const eyes: Shot = {
  id: "s12-eyes", from: B.land, to: B.cut, ink: false, look: "golden", bloom: MOOD_BLOOM.shade,
  cam: hookCamKeys, grade: moodGrade("shade"),
  dof: { blur: (f) => 7 * ramp(f, B.land + 4, B.eyes + 6) * smooth(B.push + 10, B.push - 2, f), focus: oTarget },
  scene: hookScene,
  overlay: ({ f }) => <Dip f={f} />,
};

// ================================================================ shot 2: the order, moonlit beach 1944
// Staging: the young soldier stands at attention, eyes front (his face to the camera); the officer stands at his left,
// turned toward him, and gives the order; on "promise" he puts his right hand on the soldier's left shoulder and the
// soldier glances at him. Their big heads keep them ~0.74 m apart (the toy arm reaches ~0.4 m). The lantern stands on
// crates at the front-left: it lights both faces; the moon over the sea behind them rims them.
const st = BEACH.stand;
/** the whole staging is turned by YAW so the moon over the sea sits behind the pair in the orbit's frames */
const YAW = 12;
const yawR = (YAW * Math.PI) / 180;
/** a staging point (local x, z around BEACH.stand) on the sand, turned by YAW */
const onSand = (x: number, z: number, dy = 0): V3 => {
  const wx = st[0] + x * Math.cos(yawR) + z * Math.sin(yawR), wz = st[2] - x * Math.sin(yawR) + z * Math.cos(yawR);
  return [wx, beachY(wx, wz) + dy, wz];
};
const A_POS = onSand(-0.36, 0.0), O_POS = onSand(0.3, 0.1);
const A_ROT = 6 + YAW, O_ROT = -50 + YAW;
const talk = (f: number, f0: number, f1: number, amp = 1) => {
  if (f < f0 || f > f1) return 0;
  const e = smooth(f0, f0 + 6, f) * smooth(f1, f1 - 6, f);
  return e * amp * (0.5 + 0.5 * Math.abs(Math.sin(f * 0.55) * Math.sin(f * 0.23 + 1.3)));
};
const withMouth = (e: Parameters<typeof faceOf>[0], open: number): Partial<Face> => { const fc = faceOf(e); fc.mouthO = Math.max(fc.mouthO, open * 0.32); fc.mouthW = fc.mouthW * (1 - open * 0.2); return fc; };

/** the young soldier on frame f */
export function youngAt(f: number): PersonProps {
  const glance = ramp(f, B.hand - 6, B.hand + 12) - 0.55 * ramp(f, B.come + 8, B.come + 24);
  const nod = Math.sin(Math.PI * clamp01((f - (at("surrender>") + 2)) / 13));
  const moved = smooth(B.hand, B.come + 10, f) * 0.35;
  const firm = smooth(B.order, B.never, f);
  return {
    spec: HERO, age: 0, pose: "attention", rifle: "back", position: A_POS, rotationY: A_ROT, t: f / 30,
    look: [lerp(-6, 24, glance), 3 - 8 * nod + 3 * glance], catchlight: 0.9,
    expr: [["determined", 0.5 + 0.5 * firm - moved], ["neutral", 0.5 * (1 - firm)], ["proud", moved]],
    blink: f < B.cut + 40 ? 0 : undefined,
  };
}
const YOUNG0 = youngAt(B.cut);
/** the officer on frame f (right hand: rest -> the soldier's left shoulder) */
export function officerAt(f: number): PersonProps {
  const soften = ramp(f, B.promise - 2, B.promise + 16);
  const nod = Math.sin(Math.PI * clamp01((f - B.never) / 12));
  const open = talk(f, B.order, at("surrender>"), 1) + talk(f, B.promise + 18, at("him>") - 2, 0.8);
  const expr = withMouth([["stern", 1 - soften], ["proud", 0.55 * soften], ["gentle", 0.45 * soften]], open);
  const reach = reachOf(f);
  return {
    spec: OFFICER, position: O_POS, rotationY: O_ROT, t: f / 30 + 0.7, catchlight: 0.9, expr,
    look: [-14 + 17 * reach.k, -5 - 7 * nod + 2 * reach.k],
    pose: ["attention", { pose: "handOnShoulder", mask: "upper", w: reach.k }], reachR: reach.ik,
  };
}
const rootM = (p: PersonProps) => new THREE.Matrix4().compose(new THREE.Vector3(...(p.position ?? [0, 0, 0])), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ((p.rotationY ?? 0) * Math.PI) / 180), new THREE.Vector3().setScalar((p.scale ?? 1) * (p.spec.height ?? 1)));
const toLocal = (p: PersonProps, w: V3): V3 => toV3(new THREE.Vector3(...w).applyMatrix4(rootM(p).invert()));
const toWorld = (p: PersonProps, l: V3): V3 => toV3(new THREE.Vector3(...l).applyMatrix4(rootM(p)));
const O_BASE: PersonProps = { spec: OFFICER, pose: "attention", position: O_POS, rotationY: O_ROT, t: 0, breathe: false };
const O_REST = toV3(new THREE.Vector3().setFromMatrixPosition(fk(personRig(O_BASE)).haR));
/** top / outside of the soldier's left shoulder (his shoulder bone space), in the officer's person space */
export const A_SHOULDER = (() => {
  const r = fk(personRig({ ...YOUNG0, breathe: false }));
  return toLocal(O_BASE, toWorld(YOUNG0, toV3(new THREE.Vector3(0.035, 0.06, 0.0).applyMatrix4(r.shL))));
})();
function reachOf(f: number) {
  const k = ramp(f, B.promise + 2, B.hand);
  const lift = Math.sin(Math.PI * k) * 0.08;
  const goal = add(mix(O_REST, A_SHOULDER, k), [0, lift, 0.05 * Math.sin(Math.PI * k)]);
  return { k, ik: { hand: goal, pole: [-0.5, -0.1, -0.25] as V3, rot: [0, 0, -25 * k] as V3 } };
}

// ---------------------------------------------------------------- beach camera
const yEyeR = toV3(eyeWorld(YOUNG0, -1, 0)), yEyeL = toV3(eyeWorld(YOUNG0, 1, 0));
const yNormR = nrm(sub(toV3(eyeWorld(YOUNG0, -1, 1)), yEyeR));
const yPupil = pupilAim(yEyeR, yNormR, nrm(sub(yEyeL, yEyeR)));
const yFace: V3 = add(mix(yEyeR, yEyeL, 0.5), [0, -0.07, 0]);
const yAxis = nrm(add(yNormR, nrm(sub(toV3(eyeWorld(YOUNG0, 1, 1)), yEyeL))));
const hA = toV3(headWorld(YOUNG0)), hO = toV3(headWorld(officerAt(B.cut)));
const PAIR: V3 = add(mix(hA, hO, 0.5), [0, -0.16, 0]);
const LANTERN_AT: V3 = onSand(-1.3, 0.75, 0.98);
const FLAME: V3 = add(LANTERN_AT, [0, 0.125, 0]);
const orbitA = (f: number) => YAW + spline([[B.cut, -12], [B.reveal, -24], [B.never, -18], [B.promise, -13], [B.hand, -10], [B.lantern, -8], [B.end, -7]])(f);
const beachD = logSpline([[B.cut, 0.14], [B.cut + 12, 0.15], [at("twenty-two>"), 0.32], [at("spy"), 0.9], [B.reveal, 4.6], [B.promise, 4.3], [B.hand + 16, 3.9], [B.lantern, 3.8]], 0, 0);
const beachFov = spline([[B.cut, 2.2], [B.cut + 18, 22], [at("spy"), 30], [B.reveal, 34], [B.lantern, 34]], 0, 0);
const orbitDir = (a: number, el: number): V3 => { const r = (a * Math.PI) / 180, e = (el * Math.PI) / 180; return [Math.sin(r) * Math.cos(e), Math.sin(e), Math.cos(r) * Math.cos(e)]; };

export function beachCam(f: number): CamOut {
  const d = beachD(f);
  const target = mix(mix(yPupil, yFace, lsm(0.25, 0.9, d)), PAIR, lsm(1.0, 3.8, d));
  const axis = nrm(mix(mix(yNormR, yAxis, lsm(0.25, 0.9, d)), orbitDir(orbitA(f), 5), lsm(0.6, 2.8, d)));
  const c = onAxis(target, axis, d, beachFov(f));
  // end: drift to the lantern and push into its flame until the glow fills the frame
  if (f < B.lantern - 4) return c;
  const k = ramp(f, B.lantern, B.end - 1), rel = sub(c.pos, FLAME), d0 = len(rel);
  const dir = nrm(mix(nrm(rel), nrm(mix(nrm(rel), [-0.2, 0.15, 1], 0.5)), k));
  const pos = add(FLAME, dir, Math.exp(lerp(Math.log(d0), Math.log(0.09), k)));
  const look = mix(c.look, FLAME, ramp(f, B.lantern - 4, B.lantern + 13));
  return { pos, look, fov: lerp(c.fov, 12, ramp(f, B.lantern + 8, B.end - 1)) };
}

const BeachProps: React.FC<{ glow: number }> = ({ glow }) => {
  const b = BEACH.boat, L = LANTERN_AT;
  return (
    <>
      <Prop name="boat" at={[b[0] - 0.9, b[1] - 0.14, b[2] - 0.6]} rot={0.35} tilt={[0.0, 0.09]} />
      <Prop name="oar" at={[-2.2, beachY(-2.2, -1.9) + 0.03, -1.9]} rot={1.3} tilt={[0, 0.03]} />
      <Prop name="crate" seed={1} at={onSand(-1.3, 0.75)} rot={-0.35 + yawR} />
      <Prop name="crate" seed={3} at={onSand(-1.28, 0.77, 0.49)} rot={-0.2 + yawR} />
      <Prop name="crate" seed={2} at={onSand(1.55, -0.7)} rot={-0.15} />
      <Prop name="crate" seed={4} at={onSand(2.0, -1.5)} rot={0.8} />
      <Prop name="crate" seed={5} at={onSand(1.6, -0.75, 0.49)} rot={0.05} />
      <Prop name="sitlog" seed={5} at={onSand(2.3, 1.2, -0.05)} rot={-0.5} />
      <KeroseneLamp at={L} intensity={1 + glow * 0.5} light={1.35} rot={-0.3} />
    </>
  );
};
/** cool moon-bounce fill from the sand in front, so the faces read (the moon itself is behind them) */
const BeachFill: React.FC = () => {
  const l = useMemo(() => new THREE.PointLight("#9fb4e6", 0, 9, 1.6), []);
  l.intensity = 1.6; l.position.set(...onSand(1.5, 2.4, 1.1));
  return <primitive object={l} dispose={null} />;
};

const beach: Shot = {
  id: "s12-beach", from: B.cut, to: B.end, ink: false, look: "night", bloom: (f) => lerp(MOOD_BLOOM.moon, 1.1, ramp(f, B.end - 20, B.end)),
  cam: [{ f: B.cut, pos: (f) => beachCam(f).pos, look: (f) => beachCam(f).look, fov: (f) => beachCam(f).fov }],
  grade: (f) => moodGrade({ from: "moon", to: "campfire", t: ramp(f, B.lantern + 6, B.end) }),
  dof: { blur: (f) => 6 * smooth(0.5, 2.5, beachD(f)) * (1 - ramp(f, B.lantern + 10, B.end - 8)), focus: (f) => beachCam(f).look },
  scene: ({ f }) => (
    <>
      <NightBeach props={false} />
      <BeachProps glow={ramp(f, B.end - 14, B.end)} />
      <BeachFill />
      <Person {...youngAt(f)} />
      <Person {...officerAt(f)} />
    </>
  ),
  overlay: ({ f }) => (<><Dip f={f} /><Glow f={f} /></>),
};

// ---------------------------------------------------------------- overlays: the black dip at the cut, the warm glow at the end
const Dip: React.FC<{ f: number }> = ({ f }) => {
  const a = smooth(B.cut - 6, B.cut - 1, f) * smooth(B.cut + 6, B.cut + 1, f);
  return a > 0.001 ? <AbsoluteFill style={{ background: "#000", opacity: a }} /> : null;
};
const Glow: React.FC<{ f: number }> = ({ f }) => {
  const a = smooth(B.end - 12, B.end - 1, f);
  return a > 0.001 ? <AbsoluteFill style={{ background: "radial-gradient(circle at 50% 50%, #fff2c8 0%, #ffb253 45%, #e8752a 100%)", opacity: a }} /> : null;
};

// ================================================================ exports
export function shots12Shots(): Shot[] { return [hook, eyes, beach]; }

/** test composition: full video length, this segment at its real frames */
export const GH_ONODA12_FRAMES = TOTAL;
export const GhOnoda12: React.FC = () => <Shots shots={shots12Shots()} />;
