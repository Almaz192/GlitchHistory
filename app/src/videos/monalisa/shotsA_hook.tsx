// Part A, scene 1 HOOK [0, SEG.theft): a sunny 1911 morning outside the Louvre's side door. The doors swing open and a
// man in a white work smock walks out of the dark passage TOWARD the camera, glancing left and right; the camera backs
// away in front of him, then curves round to his left side and down to his chest: under the smock flap a gilt frame
// corner and the Mona Lisa's eyes peek out. He stops at the kerb and looks back at the door; the camera pushes into
// her face, he pulls the smock shut and the frame goes dark (-> the salon, out of the dark).
// Shot id "a1-hook". Camera = one continuous move (hookCam).
import React from "react";
import { AbsoluteFill } from "remotion";
import type { Shot } from "../../engine/Stage";
import type { V3 } from "../../engine/camera";
import { Person, PersonProps, headWorld, personPoint } from "../../cast3d/Person";
import { THIEF, MONA_EXPRS } from "../../cast3d/cast_mona";
import { ParisStreet, BackStairs, PARIS_MORNING } from "../../world/louvre";
import type { MoodState } from "../../world/moods";
import { SEG, T } from "./timeline";
import {
  CamOut, CamRange, CARRY_COAT, COAT_PAINT, CoatPainting, MONA_FACE_P, add, clamp01, curve, keyCam, lerp, mix, mixCam, nrm, onAxis, orbitPt, ramp,
  smooth, sub, toV3, tw, walkAt, WalkSpec,
} from "./shotsA_kit";

const at = T.at;

// ================================================================ beats
export const H = {
  doors: 6,                       // the side doors start to open
  out: at("man#1") + 4,           // he steps into the sunlight
  glanceL: at("walked#1") + 2,
  glanceR: at("louvre#1") + 2,
  mona: at("mona#1"),             // the camera starts round to his side
  peek: at("hidden#1"),           // the painting peeks from the smock
  stop: at("and#1") + 4,          // he stops at the kerb
  back: at("and#1") + 2,          // looks back at the door
  push: at("could"),              // slow push into her face (then the dissolve into the salon)
  shut: at("mona#2") + 2,         // he pulls the smock shut, dark
  end: SEG.theft,
};

// ================================================================ the world
/** morning sun from the front-right (east, low), so the façade, the doorway and his face are lit */
const MOOD: MoodState = { ...PARIS_MORNING, sunDir: nrm([0.42, 0.84, 0.5]), sunI: 3.1, hemiI: 1.15 };
const sideOpen = (f: number) => ramp(f, H.doors, H.doors + 20);

// ================================================================ the thief
export const HOOK_WALK: WalkSpec = {
  path: [[-0.28, 0, -1.6], [-0.24, 0, -0.2], [-0.18, 0.14, 0.3], [-0.05, 0.14, 1.4], [0.02, 0.14, 2.45]],
  dist: [[16, 0], [H.out, 1.25], [H.glanceR + 10, 2.25], [H.peek + 12, 3.15], [H.stop, 3.95], [H.stop + 12, 4.05]],
};
const look = (f: number): [number, number] => [
  tw(f, [[H.out - 10, 0], [H.glanceL, 36], [H.glanceL + 12, 32], [H.glanceR, -34], [H.glanceR + 10, -30], [H.mona + 4, -4], [H.peek + 20, 8], [H.stop - 6, 4], [H.back + 4, 70], [H.back + 24, 66], [H.push + 10, 14]]),
  tw(f, [[0, 0], [H.glanceL, 2], [H.peek + 10, -6], [H.stop, -2], [H.back + 4, 4], [H.push + 8, -10]]),
];
export function thiefHook(f: number): PersonProps {
  const wk = walkAt(HOOK_WALK, f);
  const nerv = 0.75 + 0.25 * smooth(H.back - 4, H.back + 8, f);
  return {
    spec: THIEF, position: wk.pos, rotationY: wk.yaw * (1 - smooth(H.stop - 20, H.stop, f)), t: f / 30,
    pose: [{ pose: "walk", t: wk.t }, { pose: "stand", w: 1 - wk.moving }, { pose: CARRY_COAT, mask: "arms" }],
    expr: [[MONA_EXPRS.nervous, nerv], [MONA_EXPRS.caught, 1 - nerv]],
    look: look(f), catchlight: 0.8,
    attach: (M) => <group matrixAutoUpdate={false} matrix={M.spine}><CoatPainting /></group>,
  };
}
/** her face on the panel under the cloth (world) and the panel's normal */
const tiltV = (v: V3): V3 => { const c = Math.cos(COAT_PAINT.tilt), s = Math.sin(COAT_PAINT.tilt); return [v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c]; };
const FACE_L: V3 = add([0, COAT_PAINT.y, COAT_PAINT.z], tiltV([MONA_FACE_P[0] * COAT_PAINT.scale, MONA_FACE_P[1] * COAT_PAINT.scale, 0.02]));
const FACE_N: V3 = tiltV([0, 0, 1]);
export function monaFace(p: PersonProps): { at: V3; n: V3 } {
  const a = toV3(personPoint(p, "spine", FACE_L));
  const b = toV3(personPoint(p, "spine", add(FACE_L, FACE_N)));
  return { at: a, n: nrm(sub(b, a)) };
}

// ================================================================ the camera
/** A: on the façade, pushing in while the doors open */
const camDoor = keyCam([
  { f: 0, pos: [2.1, 0.8, 8.2], look: [-0.25, 2.0, 0], fov: 44 },
  { f: H.out - 8, pos: [1.15, 1.02, 5.3], look: [-0.22, 1.35, 0.0], fov: 40 },
], { free1: true });
/** B: offsets from his feet (he walks along +z): in front, then round to his LEFT side (+x) */
const camRel = keyCam([
  { f: H.out - 10, pos: [0.6, 1.15, 3.9], look: [0, 1.07, 0], fov: 36 },
  { f: H.mona, pos: [0.9, 1.08, 3.0], look: [0, 1.04, 0], fov: 34 },
  { f: H.peek + 10, pos: [1.75, 1.08, 1.75], look: [0, 1.1, 0.1], fov: 36 },
  { f: H.stop - 2, pos: [2.1, 1.06, 1.0], look: [0, 1.08, 0.1], fov: 36 },
  { f: H.push, pos: [2.05, 1.04, 1.05], look: [0, 1.04, 0.12], fov: 36 },
], { free0: true });
function camWalk(f: number): CamOut {
  const root = thiefHook(f).position as V3, c = camRel(f);
  return { pos: add(root, c.pos), look: add(root, c.look), fov: c.fov };
}
/** C: push into her face (ends with the lens, not the distance) */
const cDist = curve([[H.push, 2.3], [H.end + 12, 0.5]]);
const cFov = curve([[H.push, 36], [H.end + 12, 26]]);
function camPush(f: number): CamOut {
  const p = thiefHook(Math.min(f, H.end)), mf = monaFace(p);
  const w = camWalk(H.push), axis0 = nrm(sub(w.pos, mf.at));
  const axis = nrm(mix(axis0, nrm(add(mf.n, [0.35, 0.08, 0])), ramp(f, H.push, H.end + 6)));
  return onAxis(mf.at, axis, cDist(f), cFov(f));
}
export function hookCam(f: number): CamOut {
  if (f < H.out + 20) return mixCam(camDoor(f), camWalk(f), ramp(f, H.out - 18, H.out + 20));
  if (f < H.push) return camWalk(f);
  return mixCam(camWalk(f), camPush(f), ramp(f, H.push, H.push + 30));
}

// ================================================================ the shot
export const HookDark: React.FC<{ f: number }> = ({ f }) => {
  const a = smooth(H.end - 14, H.end - 1, f);
  return a > 0.001 ? <AbsoluteFill style={{ background: "#000", opacity: a }} /> : null;
};
export const hookShot: Shot = {
  id: "a1-hook", from: 0, to: H.end, ink: false, look: "day", bloom: 0.5, smooth: 12,
  cam: [{ f: 0, pos: (f) => hookCam(f).pos, look: (f) => hookCam(f).look, fov: (f) => hookCam(f).fov }],
  grade: { from: "day", to: "golden", t: 0.35 },
  dof: { blur: (f) => lerp(3, 7, ramp(f, H.out, H.peek)) * (1 - 0.4 * ramp(f, H.push + 20, H.end)), focus: (f) => hookCam(f).look },
  scene: ({ f }) => (
    <>
      <CamRange near={f > H.push ? 0.02 : 0.05} far={900} />
      <ParisStreet season={0} mood={MOOD} cart={-16 + f * 0.05} car={30 - f * 0.12} />
      <BackStairs doorOpen={0} knob="on" sideOpen={sideOpen(f)} lights={false} beam={0} sceneFx={false} />
      <Person {...thiefHook(f)} />
    </>
  ),
};
void clamp01;
