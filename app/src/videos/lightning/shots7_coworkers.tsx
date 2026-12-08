// GH04 shot 7 (agent D) "After that, people were afraid to stand next to him, and during storms, he sat away from his
// own family." Two beats, a soft crossfade between them:
// 7a (1973, outside the ranger station under a storm sky): he chats with three people (a fellow ranger, a woman
//    visitor, an older local); thunder rumbles with a far bolt over the ridge, they look up at the sky, then at HIM,
//    and back away from him step by step, watching him warily; he is left alone in the middle, sad, a tear. Camera:
//    a slow push from the group to his face.
// 7b (his home at night, a storm outside): the family (wife + three kids) huddled at one end of the living-room sofa
//    under the warm floor lamp, flinching at a flash; the other end of the sofa is empty, and through the kitchen
//    doorway behind it he sits alone at the kitchen table in the cold light, hat off (the scorched hat on the table),
//    looking at them, a tear. Camera: a slow push toward him over the empty seat.
import React from "react";
import type { Shot } from "../../engine/Stage";
import { dolly } from "../../engine/camera";
import { Person, CampaignHat } from "../../cast3d";
import type { PersonSpec } from "../../cast3d/spec";
import { POSES, WALK } from "../../cast3d/rig";
import type { PoseDef, PoseInput, V3 } from "../../cast3d/rig";
import { exprTrack } from "../../cast3d/face2";
import { StationLot, LOT } from "../../world/station/porch";
import { FamilyHome, HOME } from "../../world/station/home";
import { ST_GRADES, bump, smooth } from "../../world/station/kit";
import { strikeEnv, Bolt, Rain } from "../../world/storm";
import { RANGER, AGE, SCORCH } from "./cast";
import { SEG, W } from "./timeline";

const F0 = SEG.coworkers, F1 = SEG.trail;
/** 7a -> 7b: the home appears on "storms" */
const SPLIT = W.thundered;
const AGE73 = AGE.y1973;
/** after the 1973 strike (shot 6): one more mark than at its start */
const HAT7 = SCORCH.y1973 + 1;
const deg = (r: number) => (r * 180) / Math.PI;

// ================================================================ 7a: the people back away
const T7 = {
  thunder: W.coworkers - F0 - 12,    // far bolt + rumble, before "people"
  turn: W.coworkers - F0 + 3,        // eyes from the sky to him
  back: W.afraid - F0 - 4,           // they start stepping back (on "afraid")
  sad: W.walked - F0 - 2,
  tear: SPLIT - F0 - 24,
};
const THUNDER = F0 + T7.thunder;
/** the push in to his face starts ~1.2 s before the 7b crossfade */
const PUSH = SPLIT - 30;

type Extra = { id: string; spec: PersonSpec; at: [number, number]; dir: [number, number]; delay: number; speed: number; talk: [number, number] };
const CW: Extra[] = [
  {
    id: "cw-ranger", at: [-0.5, -0.45], dir: [-0.25, -1], delay: 0, speed: 0.95, talk: [9, 16],
    spec: {
      id: "cw-ranger", head: "#8d5a3c", faceStyle: "v2", face2: { blushCol: "#c8604a" }, brow: "#1e1410",
      hair: { kind: "crop", color: "#1c1410" }, hat: { kind: "campaign", color: "#7a5a3a", band: "#2a1c12" },
      top: { kind: "shirt", color: "#9ea48a", sleeves: "short", pockets: true, collar: true, buttons: "#6c6a58" },
      bottom: { kind: "trousers", color: "#3d4a33" }, shoes: { kind: "boots", color: "#3a2a1e", sole: "#1e1612" },
      belt: "#2e2218", build: 1.12, height: 1.02, seed: 731, age: 0.25,
    },
  },
  {
    id: "cw-visitor", at: [1.0, -0.5], dir: [0.25, -1], delay: 3, speed: 0.95, talk: [0, 8],
    spec: {
      id: "cw-visitor", head: "#f1c4a0", faceStyle: "v2", face2: { blushCol: "#ff7a6a", eyeScale: 1.06 }, brow: "#6a2e16",
      hair: { kind: "bun", color: "#8a3a1c" },
      top: { kind: "shirt", color: "#d98a3a", sleeves: "short", pattern: "seventies", collar: true },
      bottom: { kind: "flares", color: "#4a5a8a" }, shoes: { kind: "shoes", color: "#5a3a22" },
      build: 0.92, height: 0.95, seed: 732, age: 0.18,
    },
  },
  {
    id: "cw-local", at: [1.55, -1.2], dir: [0.08, -1], delay: 5, speed: 0.72, talk: [-1, -1],
    spec: {
      id: "cw-local", head: "#d99a6c", headShape: "egg", faceStyle: "v2", face2: { blushCol: "#e8705a" }, brow: "#8a8478",
      hair: { kind: "crop", color: "#8d8a84" }, hat: { kind: "ballCap", color: "#2f5a3a", band: "#e8e2d6" }, glasses: "#2a2420",
      top: { kind: "shirt", color: "#a33a2a", sleeves: "long", pockets: true, collar: true },
      bottom: { kind: "trousers", color: "#4a4038" }, shoes: { kind: "boots", color: "#4a3424" },
      build: 1.04, height: 1.0, seed: 733, age: 0.62,
    },
  },
];
const HX = LOT.hero[0], HZ = LOT.hero[2];

/** where an extra stands at local frame lf, his facing (deg), and his pose */
const wrap = (a: number) => ((a + 540) % 360) - 180;
function extraAt(c: Extra, lf: number) {
  const [x0, z0] = c.at;
  // they back away mostly AWAY FROM THE CAMERA (toward the station) and a little outward, so they stay in frame,
  // facing the camera / him the whole time; the walk cycle runs backwards, stride-matched
  const ml = Math.hypot(c.dir[0], c.dir[1]), mx = c.dir[0] / ml, mz = c.dir[1] / ml;
  const tw = Math.max(0, (lf - T7.back - c.delay) / 30), ramp = 0.3;
  const d = c.speed * (tw < ramp ? (tw * tw) / (2 * ramp) : tw - ramp / 2);
  const walkW = smooth(0, 6, (lf - T7.back - c.delay));
  const pos: V3 = [x0 + mx * d, 0, z0 + mz * d];
  const toHero = deg(Math.atan2(HX - pos[0], HZ - pos[2]));
  const backRot = deg(Math.atan2(-mx, -mz));
  const rot = toHero + wrap(backRot - toHero) * smooth(T7.back + c.delay - 4, T7.back + c.delay + 6, lf);
  const walk = POSES.walk(-d / WALK.speed);
  const guard: PoseDef = { spine: [-6, 0, 0], head: [-3, 0, 0] };
  const pose: PoseInput = ["stand", { pose: walk as PoseDef, w: walkW }, { pose: guard, w: 0.6 * walkW, mask: "upper" }];
  // looks: at him (talk) -> up at the sky (the rumble, over the ridge to the left) -> back at him, wary, while backing
  const up = bump(lf, T7.thunder + 2 + c.delay * 0.5, T7.thunder + 9 + c.delay * 0.5, T7.turn + c.delay * 0.5, T7.turn + 8 + c.delay * 0.5);
  const skyYaw = wrap(-rot - 25);
  const atHim = Math.max(-65, Math.min(65, wrap(toHero - rot)));
  const look: [number, number, number] = [
    up * Math.max(-60, Math.min(60, skyYaw)) + (1 - up) * atHim + 3 * Math.sin(lf / 9 + c.delay),
    -2 + 26 * up - 4 * walkW,
    0,
  ];
  const expr = exprTrack([[0, "content"], [T7.thunder + 2, "surprised", 4], [T7.thunder + 8, "worried", 6], [T7.turn + 4, "suspicious", 6], [T7.back + c.delay, "worried", 6]], lf);
  const talking = lf >= c.talk[0] && lf < c.talk[1] ? 1 : 0;
  const fx = talking ? { mouthO: 0.12 + 0.2 * Math.abs(Math.sin(lf * 0.85 + c.delay)) } : {};
  return { pos, rot, pose, look, expr, fx };
}

const heroA = (lf: number) => {
  const up = bump(lf, T7.thunder + 2, T7.thunder + 8, T7.turn, T7.turn + 8);
  const slump = smooth(T7.sad, T7.sad + 14, lf);
  // talk to the visitor (his left) then to the ranger (his right); after the rumble follow the people backing off
  const chat = lf < 8 ? 52 : -50;
  const chatW = 1 - smooth(T7.thunder, T7.thunder + 4, lf);
  const follow = smooth(T7.turn, T7.turn + 10, lf);
  const look: [number, number, number] = [
    chatW * chat + follow * (-48 + 96 * smooth(T7.back + 4, T7.back + 26, lf)) * (1 - 0.85 * smooth(PUSH - F0 - 4, PUSH - F0 + 14, lf)),
    2 + 24 * up - 10 * slump,
    3 * slump,
  ];
  const pose: PoseInput = ["stand", { pose: { spine: [7, 0, 0], neck: [3, 0, 0], shL: [4, 0, 4], shR: [4, 0, -4] } as PoseDef, w: slump, mask: "upper" }];
  const expr = exprTrack([[0, "content"], [T7.thunder + 2, "surprised", 4], [T7.thunder + 9, "worried", 6], [T7.back, "worried", 4], [T7.sad, "sad", 10]], lf);
  const tears = smooth(T7.tear, T7.tear + 18, lf);
  const talking = lf < 7 || (lf >= 16 && lf < T7.thunder) ? 1 : 0;
  const fx: Record<string, number> = { wet: 0.4 + 0.6 * smooth(T7.sad, T7.tear, lf), tears: 0.65 * tears };
  if (talking) fx.mouthO = 0.12 + 0.18 * Math.abs(Math.sin(lf * 0.8));
  if (lf < T7.sad) fx.wet = 0;
  return { look, pose, expr, fx };
};

const lotShot: Shot = {
  id: "d7a-lot", from: F0, to: SPLIT, ink: false, xfade: 12, smooth: 12, fov: 44, grade: ST_GRADES.porch,
  bloom: (f) => 0.35 + 0.3 * strikeEnv(f, THUNDER),
  cam: [{
    f: F0,
    // a slow drift on the group (wide / medium) while they back off; the push to his face only in the last ~1.2 s
    pos: (f) => (f < PUSH ? dolly([0.62, 1.6, 5.6], [0.5, 1.56, 5.15], F0 - 6, PUSH + 20)(f) : dolly(dolly([0.62, 1.6, 5.6], [0.5, 1.56, 5.15], F0 - 6, PUSH + 20)(PUSH), [0.32, 1.3, 3.05], PUSH, SPLIT + 14)(f)),
    look: (f) => (f < PUSH ? dolly([0.45, 1.0, -0.9], [0.42, 1.02, -0.9], F0 - 6, PUSH + 20)(f) : dolly(dolly([0.45, 1.0, -0.9], [0.42, 1.02, -0.9], F0 - 6, PUSH + 20)(PUSH), [0.26, 1.2, 0.05], PUSH, SPLIT + 14)(f)),
    fov: (f) => 46 - 6 * smooth(PUSH, SPLIT + 14, f),
  }],
  dof: { blur: (f) => 1.2 + 3.8 * smooth(PUSH, SPLIT + 10, f), focus: () => [HX, 1.25, HZ] },
  scene: ({ f, lf }) => {
    const env = strikeEnv(f, THUNDER);
    const h = heroA(lf);
    return (
      <>
        <StationLot f={f} flash={0.45 * env} />
        <Bolt from={[-210, 620, -1150]} to={[-150, 30, -880]} at={THUNDER} seed={77} branches={3} light={0} width={2.2} intensity={0.8} />
        <Person spec={RANGER} position={LOT.hero} rotationY={4} t={f / 30} age={AGE73}
          pose={h.pose} look={h.look} expr2={h.expr} faceFx={h.fx} scorch={HAT7} fill={0.7} />
        {CW.map((c) => {
          const e = extraAt(c, lf);
          return <Person key={c.id} spec={c.spec} position={e.pos} rotationY={e.rot} t={f / 30 + c.delay} pose={e.pose} look={e.look} expr2={e.expr} faceFx={e.fx} />;
        })}
      </>
    );
  },
};

// ================================================================ 7b: the family, and him alone in the kitchen
const FL7 = W.sat - 8;                 // a flash at the living-room window (the family flinches)
type Fam = { id: string; spec: PersonSpec; x: number; z?: number; floor?: boolean; stand?: boolean };
const kid = (id: string, height: number, seed: number, o: Partial<PersonSpec>): PersonSpec => ({
  id, head: "#f0b48c", faceStyle: "v2", face2: { blushCol: "#ff7060", eyeScale: 1.12 }, brow: "#5a3620",
  top: { kind: "tee", color: "#e8c040", sleeves: "short" }, bottom: { kind: "trousers", color: "#4a6a9c" },
  shoes: { kind: "sneakers", color: "#d8d0c0", sole: "#7a2a22" }, build: 0.95, height, seed, age: 0, ...o,
});
const FAMILY: Fam[] = [
  { id: "kid-girl", x: 0.36, z: 1.62, stand: true, spec: kid("kid-girl", 0.8, 741, { hair: { kind: "long", color: "#6a3a1c" }, top: { kind: "tee", color: "#e8c040", sleeves: "short" }, bottom: { kind: "flares", color: "#4a6a9c" } }) },
  {
    id: "wife", x: 0.78,
    spec: {
      id: "wife", head: "#f2bc94", faceStyle: "v2", face2: { blushCol: "#ff6f63", eyeScale: 1.05 }, brow: "#5a2a16",
      hair: { kind: "long", color: "#7a3418" },
      top: { kind: "shirt", color: "#6f8a3a", sleeves: "long", pattern: "seventies", collar: true },
      bottom: { kind: "trousers", color: "#7a4a2a" }, shoes: { kind: "shoes", color: "#4a3020" },
      build: 0.95, height: 0.97, seed: 740, age: 0.36,
    },
  },
  { id: "kid-boy", x: 0.43, spec: kid("kid-boy", 0.72, 742, { hair: { kind: "crop", color: "#5a3a1e" }, top: { kind: "tee", color: "#c84a32", sleeves: "short", pattern: "stripes" }, bottom: { kind: "shorts", color: "#5a6a3a" } }) },
  { id: "kid-small", x: 1.12, spec: kid("kid-small", 0.62, 743, { hair: { kind: "fringe", color: "#8a5a2a" }, top: { kind: "tee", color: "#f2ece0", sleeves: "short" }, overalls: "#5a7aa8" }) },
];
const SOFA_Z = HOME.sofa.z - 0.06, SEAT = HOME.sofa.seat;   // the sofa faces -z (the doorway)
const SIT: PoseDef = { root: [0, -0.22, -0.02], hipL: [-86, 0, 9], knL: 88, ftL: -2, hipR: [-86, 0, -9], knR: 88, ftR: -2, spine: [6, 0, 0], shL: [2, 0, 7], shR: [2, 0, -7], elL: -20, elR: -20 };
const lf7 = FL7 - SPLIT;

function famAt(m: Fam, lf: number, i: number) {
  const s = m.spec.height ?? 1;
  const flinch = bump(lf, lf7, lf7 + 2, lf7 + 8, lf7 + 22);
  const y = m.floor || m.stand ? 0 : SEAT * (1 - s);
  let pose: PoseInput;
  if (m.stand) {
    // the older girl stands behind the sofa, pressed close behind her mother and brother
    pose = ["stand", { pose: { spine: [8, 0, 0], neck: [4, 0, 0] } as PoseDef, w: 0.5 + 0.5 * flinch, mask: "upper" }];
  } else if (m.floor) {
    pose = [POSES.sitFire as PoseDef, { pose: { spine: [24, 0, 0], neck: [6, 0, 0] } as PoseDef, w: flinch, mask: "upper" }];
  } else if (m.id === "wife") {
    // arms round the two kids beside her (hands on their far shoulders' backs, outside their heads)
    const hug: PoseDef = { ...SIT, spine: [8, 0, 0], ikL: { hand: [0.3, 0.47, -0.06], pole: [0.6, 0.5, -0.4], rot: [0, 0, 40] }, ikR: { hand: [-0.3, 0.48, -0.06], pole: [-0.6, 0.5, -0.4], rot: [0, 0, -40] } };
    pose = [hug];
  } else {
    pose = [SIT, { pose: { spine: [14, 0, m.id === "kid-girl" ? -6 : 6], neck: [4, 0, 0] } as PoseDef, w: 0.4 + 0.6 * flinch, mask: "upper" }];
  }
  // looks: nervously up at the ceiling / the window behind them on each rumble; the boy glances back at his father
  const glance = m.id === "kid-boy" ? bump(lf, lf7 + 16, lf7 + 24, lf7 + 40, lf7 + 50) : 0;
  const look: [number, number, number] = [
    (m.id === "wife" ? -8 : 10 * Math.sin(i * 2.1)) + 4 * Math.sin(lf / 13 + i) - 8 * glance,
    6 + 16 * flinch - 6 * glance,
    (m.id === "kid-girl" ? -8 : m.id === "kid-boy" ? 8 : 0) * (1 - glance),
  ];
  const expr = m.id === "wife"
    ? exprTrack([[0, "worried"], [lf7, "terrified", 3], [lf7 + 18, "worried", 10]], lf)
    : exprTrack([[0, "worried"], [lf7, "wince", 2], [lf7 + 16, "worried", 8]], lf);
  return { pos: [m.x, y, m.z ?? SOFA_Z] as V3, pose, look, expr, rot: 180 };
}

const HERO_B: PoseDef = {
  root: [0, -0.22, -0.02], hipL: [-86, 0, 9], knL: 88, ftL: -2, hipR: [-86, 0, -9], knR: 88, ftR: -2,
  spine: [6, 0, 0], neck: [0, 0, 0], head: [0, 0, 0],
  ikL: { hand: [0.14, 0.55, 0.33], pole: [0.6, 0.3, 0], rot: [-70, 0, 0] },
  ikR: { hand: [-0.14, 0.55, 0.33], pole: [-0.6, 0.3, 0], rot: [-70, 0, 0] },
};
const heroB = (lf: number) => {
  const flinch = bump(lf, lf7 + 1, lf7 + 4, lf7 + 8, lf7 + 18);
  const look: [number, number, number] = [18 + 2 * Math.sin(lf / 15) - 10 * flinch, 2 + 6 * flinch, 4];
  const expr = exprTrack([[0, "sad"], [lf7 + 2, "worried", 4], [lf7 + 14, "sad", 10]], lf);
  return { look, expr, fx: { wet: 1, tears: 0.45 + 0.35 * smooth(lf7 + 14, lf7 + 40, lf) } };
};

const homeShot: Shot = {
  id: "d7b-home", from: SPLIT, to: F1, ink: false, xfade: 14, smooth: 12, fov: 58, grade: ST_GRADES.home,
  bloom: (f) => 0.55 + 0.3 * strikeEnv(f, FL7),
  cam: [{
    f: SPLIT,
    pos: dolly([1.2, 1.95, -5.7], [1.2, 1.93, -5.5], SPLIT - 14, F1 + 12),
    look: dolly([1.2, 0.6, 0], [1.2, 0.62, 0], SPLIT - 14, F1 + 12),
  }],
  dof: { blur: 1.5, focus: () => [HOME.hero[0], 1.0, HOME.hero[2]] },
  scene: ({ f, lf }) => {
    const env = strikeEnv(f, FL7);
    const h = heroB(lf);
    const T = HOME.table;
    return (
      <>
        <FamilyHome f={f} flash={env} />
        <Rain area={{ center: [(HOME.win.x0 + HOME.win.x1) / 2, 1.4, 4.1], size: [0.9, 1.4, 0.45] }} tint="night" flash={env} />
        {FAMILY.map((m, i) => {
          const e = famAt(m, lf, i);
          return <Person key={m.id} spec={m.spec} position={e.pos} rotationY={e.rot} t={f / 30 + i * 0.7} pose={e.pose} look={e.look} expr2={e.expr} catchlight={0.8} fill={0.5} />;
        })}
        <Person spec={RANGER} position={HOME.hero} rotationY={200} t={f / 30} age={AGE73} hat={false}
          pose={[HERO_B]} look={h.look} expr2={h.expr} faceFx={h.fx} catchlight={0.8} fill={0.9} />
        {/* the scorched hat on the kitchen table, brim flat on the top */}
        <CampaignHat spec={RANGER} scorch={HAT7} position={[0.93, T.top + 0.004 - 0.16, -3.0]} rotation={[0, Math.PI - 0.7, 0]} />
      </>
    );
  },
};

export function shots7(): Shot[] { return [lotShot, homeShot]; }
