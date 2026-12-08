// GH04 shots 9a-9b (owner: agent B): 1977, a forest pond in the Blue Ridge, a June storm. World: world/lookout/pond
// (he stands on the grass bank at the origin facing the water, -z; the woods and a thicket behind-left of him).
//   9a  [SEG.pond, SEG.bear)  "and number seven hit him while he was fishing,": front-left 3/4, medium — he has just
//       lifted a brook trout out of the water (content, proud), the bolt hits the top of his hat (STRIKE at "hit"):
//       jolt, sparks, then dazed with soot, smoke from the hat; hat scorch 6 -> 7.
//   9b  [SEG.bear, SEG.storm) "and then a bear came to steal his fish.": wider, low — smoking and dazed, the rod drooping
//       to his left, the trout hanging by the bank; a friendly black bear trots out of the thicket behind him, takes
//       the trout off the line ("steal") and turns back to the woods with it; he comes to and watches it, annoyed.
//       Nobody touches the bear.
import React from "react";
import * as THREE from "three";
import type { Shot } from "../../engine/Stage";
import type { CamKey } from "../../engine/camera";
import { exprTrack } from "../../cast3d/face2";
import type { Face2 } from "../../cast3d/face2";
import { Person } from "../../cast3d/Person";
import type { PoseLayer } from "../../cast3d/rig";
import { SEG, T } from "./timeline";
import { RANGER, AGE, SCORCH } from "./cast";
import { PondWorld, pondY, POND } from "../../world/lookout/pond";
import { HeroLight } from "../../world/lookout/heroLight";
import { Bear, BEAR, bearMouth } from "../../world/lookout/bear";
import { FishingRod, Trout, rodPoints } from "../../world/lookout/props";
import { FISH_HOLD, FISH_LEFT, FISH_RAISE_LEFT, JOLT_TRUNK, JOLT_LEGS } from "../../world/lookout/poses";
import { headPt, hatTop, bonePt } from "../../world/lookout/blocking";
import { POND_GRADE, sramp, bump, lerp, mix3, V3, clamp01, Path } from "../../world/lookout/kit";
import { Bolt, Sparks, Smoke, strikeEnv, strikeKick } from "../../world/storm";

const at = T.at;
export const B9 = {
  pond: SEG.pond, hit: at("hit#9"), bear: SEG.bear, steal: at("steal"), end: SEG.storm,
};
const AGE77 = AGE.y1977;
const H: V3 = [POND.spot[0], pondY(POND.spot[0], POND.spot[2]), POND.spot[2]];   // at the water's edge
const YAW = 160;                                   // facing the water (-z), turned a little toward +x
const HAND_R: V3 = [0, -0.045, 0.004];             // hand centre in hand-bone space

type Hero = { pose: PoseLayer[]; t: number; expr2: ReturnType<typeof exprTrack>; faceFx?: Partial<Face2>; look: [number, number, number?]; scorch: number; scorchHot: number };
const placed = (h: Hero) => ({ spec: RANGER, age: AGE77, pose: h.pose, t: h.t, position: H, rotationY: YAW, look: h.look });
const HeroP: React.FC<Hero> = (h) => <Person spec={RANGER} age={AGE77} position={H} rotationY={YAW} {...h} fxFrame={Math.round(h.t * 30)} />;
const hands = (h: Hero) => { const p = placed(h); return { R: bonePt(p, "haR", HAND_R), L: bonePt(p, "haL", HAND_R) }; };

// ---------------------------------------------------------------- 9a
function hero9a(f: number): Hero {
  const l = f - B9.hit;
  const jolt = sramp(l, 0, 2) * (1 - sramp(l, 8, 15)), daze = sramp(l, 8, 20);
  return {
    pose: [{ pose: FISH_HOLD }, { pose: FISH_LEFT, w: daze * 0.6 }, { pose: JOLT_TRUNK, w: jolt, mask: "trunk" }, { pose: JOLT_LEGS, w: jolt, mask: "legs" }],
    t: f / 30,
    expr2: exprTrack([[0, "proud"], [B9.hit - B9.pond, "shocked", 2], [B9.hit - B9.pond + 8, "dazed", 8]], f - B9.pond),
    faceFx: { soot: sramp(l, 1, 5) },
    look: l < 0 ? [14 + 3 * Math.sin(f / 13), 4, 0] : [lerp(14, 4, daze) + 5 * Math.sin(l / 10) * daze, lerp(4, -6, daze) + 10 * jolt, 7 * Math.sin(l / 12) * daze],
    scorch: SCORCH.y1977 + clamp01(l / 4), scorchHot: l < 0 ? 0 : 1 - sramp(l, 8, 60),
  };
}
const H9A_HIT = hero9a(B9.hit);
const HAT9 = hatTop(placed(H9A_HIT));
const hatSmoke = (h: Hero): V3 => { const p = hatTop(placed(h)); return [p[0], p[1] - 0.06, p[2]]; };
/** the trout on its line: hook point below the rod tip, swinging a little */
function hook9a(f: number, tip: V3): V3 {
  const l = f - B9.pond, sw = 0.05 * Math.sin(l / 6) + (f >= B9.hit ? 0.06 * Math.sin((f - B9.hit) / 3) * Math.exp(-(f - B9.hit) / 18) : 0);
  return [tip[0] + sw, tip[1] - 0.95, tip[2] + 0.5 * sw];
}
const cam9a: CamKey[] = [
  { f: B9.pond, pos: [5.4, 1.22, -5.1], look: [0.08, 0.92, -1.95], fov: 40 },
  { f: B9.pond + 2, dur: 60, pos: [5.1, 1.2, -4.9], look: [0.08, 0.92, -1.95], fov: 40 },
];
const shot9a: Shot = {
  id: "9a", from: B9.pond, to: B9.bear, look: "day", ink: false, smooth: 12, grade: POND_GRADE, xfade: 12,
  cam: cam9a, kicks: strikeKick(B9.hit),
  bloom: (f) => 0.45 + 0.6 * strikeEnv(f, B9.hit),
  dof: { blur: 6, focus: (f) => headPt(placed(hero9a(f))) },
  scene: ({ f, cam }) => {
    const h = hero9a(f), { R, L } = hands(h), tip = rodPoints(R, L)[6], hk = hook9a(f, tip), env = strikeEnv(f, B9.hit);
    return (<>
      <PondWorld shadowTarget={[H[0], 0.8, H[2] - 0.6]} shadowSize={4} flash={env} flashAt={HAT9} />
      <HeroP {...h} />
      <HeroLight target={mix3(headPt(placed(h)), H, 0.25)} cam={cam.pos as V3} k={1.0} color="#ffdcbc" />
      <FishingRod handR={R} handL={L} hook={hk} />
      <Trout position={hk} t={f / 30} wiggle={f < B9.hit ? 0.8 : 0.4} rotation={[0, 0.6 + 0.3 * Math.sin(f / 9), 0]} />
      <Bolt from={[-30, 240, 70]} to={HAT9} at={B9.hit} seed={77} light={420} over />
      <Sparks position={HAT9} start={B9.hit} count={55} />
      <Smoke position={hatSmoke(h)} start={B9.hit + 1} loop size={[0.06, 0.32]} rise={0.5} count={24} glow={0.5} />
    </>);
  },
};

// ---------------------------------------------------------------- 9b
// Camera low over the water, front-left of him (bearing 200 from his spot: his face 3/4). He stays dazed, holding the
// rod up to his left; the trout (bright, a little bigger) dangles on the line beside him over the grass. The bear comes
// from behind the bushes (back right of frame) straight toward us, stops with its mouth at the trout, takes it (the
// line snaps), turns and walks off away from us, staying in frame. He looks round at it (tug), then back to us: annoyed.
const SQUINT = { lidT: 0.42, lidB: 0.12, pupil: 0.85, browY: 0.02, browTilt: 0.1, browArch: 0.3, mouthC: -0.25, mouthW: 0.75, mouthWob: 0.4, blush: 0 };
const GRAB = B9.steal + 1, TURN0 = GRAB + 5, TURN1 = TURN0 + 12;
function hero9b(f: number): Hero {
  const l = f - B9.bear;
  const tug = sramp(f, GRAB - 1, GRAB + 6), back = sramp(f, B9.end - 16, B9.end - 6);
  const yaw = lerp(5 * Math.sin(l / 10) * (1 - tug), 55, tug * (1 - back)) + 24 * back;
  return {
    pose: [{ pose: FISH_RAISE_LEFT }], t: f / 30,
    expr2: exprTrack([[0, "dazed"], [16, { ...SQUINT }, 10], [GRAB - B9.bear - 1, "surprised", 3], [GRAB - B9.bear + 5, "annoyed", 6]], l),
    faceFx: { soot: 1 },
    look: [yaw, lerp(-4 + 3 * Math.sin(l / 9), 2, tug) - 2 * back, 6 * Math.sin(l / 12) * (1 - tug)],
    scorch: SCORCH.y1977 + 1, scorchHot: 0.35 * (1 - sramp(l, 0, 50)),
  };
}
const H9B = hero9b(B9.bear);
const HANDS9B = hands(H9B);
const TIP9B = rodPoints(HANDS9B.R, HANDS9B.L, 2.1, 0.1)[6];
const FISH_S = 1.35, HOOK9B: V3 = [TIP9B[0], H[1] + 0.72, TIP9B[2]];         // the trout's head; it hangs ~0.4 m below
// camera axes: F (camera -> scene), R (screen right)
const CB = (200 * Math.PI) / 180, F9: V3 = [-Math.sin(CB), 0, -Math.cos(CB)], R9: V3 = [-F9[2], 0, F9[0]];
const off = (p: V3, f: number, r: number): V3 => [p[0] + F9[0] * f + R9[0] * r, p[1], p[2] + F9[2] * f + R9[2] * r];
// the bear: mouth meets the trout's mid-body (head dipped DIP deg) with the bear facing us (-F)
const DIP = 24, REACH = 0.5 + Math.cos((DIP * Math.PI) / 180) * 0.36;
const B_STOP = off(HOOK9B, REACH, 0), B_MID = off(HOOK9B, 2.0, 0.15), B_START = off(HOOK9B, 4.2, 1.5);
const BEAR_PATH = new Path([[B_START[0], 0, B_START[2]], [B_MID[0], 0, B_MID[2]], [B_STOP[0], 0, B_STOP[2]]]);
// the trout across the bear's jaws, broad side forward, belly down (head to the bear's left)
const CARRY_Q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, -1, 0)));
const FACE_US = (Math.atan2(-F9[0], -F9[2]) * 180) / Math.PI;
function bear9b(f: number) {
  const walkEnd = GRAB - 5, f0 = B9.bear - 6;
  const u = clamp01((f - f0) / (walkEnd - f0));
  const d = BEAR_PATH.length * (u < 0.75 ? u * 0.85 / 0.75 : 0.85 + 0.15 * (1 - (1 - (u - 0.75) / 0.25) ** 2));   // steady, soft stop
  let pos = BEAR_PATH.at(d);
  let yaw = u < 1 ? BEAR_PATH.yaw(d) : FACE_US;
  yaw = lerp(yaw, FACE_US, sramp(f, walkEnd - 8, walkEnd));
  let moving = 1 - sramp(f, walkEnd - 5, walkEnd), walk = d / BEAR.stride;
  const turn = sramp(f, TURN0, TURN1);
  yaw += 180 * turn;                                                     // turns round (away from us) ...
  if (f > TURN0) { moving = Math.max(moving, 0.85 * sramp(f, TURN0, TURN0 + 4)); walk += (f - TURN0) / 20; }
  if (f > TURN1 - 4) { const away = ((f - (TURN1 - 4)) / 30) * 0.9; pos = off(pos, away, 0); }   // ... and walks off, deeper
  pos = [pos[0], pondY(pos[0], pos[2]), pos[2]];
  const dip = DIP * bump(f, GRAB - 9, GRAB - 3, GRAB + 3, GRAB + 9) + 6;
  return { pos, yaw, moving, walk, dip };
}
// framing: him + the trout / bear side by side, him ~44% of frame height; low over the water (water <= ~20%)
const MID9: V3 = off(mix3(H, HOOK9B, 0.5), 0, 0);
const CAM9B = off([MID9[0], 0, MID9[2]], -6.4, -0.05), LOOK9B: V3 = [MID9[0], H[1] + 0.98, MID9[2]];
const cam9b: CamKey[] = [
  { f: B9.bear, pos: [CAM9B[0], H[1] + 0.52, CAM9B[2]], look: LOOK9B, fov: 36 },
  { f: B9.bear + 2, dur: 54, pos: [...off(CAM9B, 0.35, 0).slice(0, 1), H[1] + 0.52, off(CAM9B, 0.35, 0)[2]] as V3, look: LOOK9B, fov: 36 },
];
const shot9b: Shot = {
  id: "9b", from: B9.bear, to: B9.end, look: "day", ink: false, smooth: 12, grade: POND_GRADE, xfade: 10, bloom: 0.45,
  cam: cam9b,
  dof: { blur: 2, focus: () => mix3(headPt(placed(H9B)), HOOK9B, 0.4) },
  scene: ({ f, cam }) => {
    const h = hero9b(f), b = bear9b(f), held = f >= GRAB;
    const swing = 0.025 * Math.sin((f - B9.bear) / 7);
    const hook: V3 = [HOOK9B[0] + swing * R9[0], HOOK9B[1], HOOK9B[2] + swing * R9[2]];
    const mouth = bearMouth(b.pos, b.yaw, b.dip);
    const pull = held ? sramp(f, GRAB, GRAB + 4) : 0;
    const lineEnd: V3 | null = f < GRAB + 4 ? mix3(hook, mouth, pull) : null;     // the line snaps as the bear backs off
    return (<>
      <PondWorld shadowTarget={[MID9[0], 0.6, MID9[2] + 0.4]} shadowSize={4} />
      <HeroP {...h} />
      <HeroLight target={mix3(headPt(placed(h)), H, 0.25)} cam={cam.pos as V3} k={1.0} color="#ffdcbc" />
      <FishingRod handR={HANDS9B.R} handL={HANDS9B.L} bend={0.1} hook={lineEnd} />
      {!held && <Trout position={hook} t={f / 30} wiggle={0.7} scale={FISH_S} bright rotation={[0, (CB - Math.PI / 2) + 0.35 * Math.sin(f / 8), 0]} />}
      <Bear position={b.pos} yaw={b.yaw} walk={b.walk} moving={b.moving} headDip={b.dip}
        carry={held ? <Trout position={[-0.15 * FISH_S, -0.03, 0.02]} quaternion={CARRY_Q} scale={FISH_S} bright t={f / 30} wiggle={0.35} /> : null} />
      <Smoke position={hatSmoke(h)} start={B9.hit + 1} loop size={[0.05, 0.28]} rise={0.45} count={20} opacity={0.45} />
    </>);
  },
};

export function shots9(): Shot[] {
  return [shot9a, shot9b];
}
