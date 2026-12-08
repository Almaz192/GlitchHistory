// GH04 shots 6a-6c (agent C): August 1973, a sunny day on the mountain road — and ONE dark storm cloud.
//   6a-wide [chase, S6A2)  high side view from over the valley: the truck speeds along the road, the lone thunder cloud
//                          with its rain shaft rides right above it ("a storm cloud seemed to follow his truck")
//   6a-cab  [S6A2, out)    in the cab from the passenger dash: he looks back over his shoulder — terrified — the cloud
//                          is right behind through the rear window; he grips the wheel and floors it
//   6b-out  [out, pour)    parked; he steps out, relieved, exhales... the shadow slides over him, he looks up — the
//                          bolt hits his hat (5th mark burns in); dazed; then his hair catches fire: panic
//   6c-pour [pour, coworkers) he crawls back to the open door, grabs the red can off the seat, bows and pours the water
//                          over his head: steam, the fire dies; relief with tears
import React from "react";
import * as THREE from "three";
import type { Shot } from "../../engine/Stage";
import type { V3 } from "../../engine/camera";
import { Shots } from "../../engine";
import { exprTrack } from "../../cast3d/face2";
import { personPoint } from "../../cast3d/Person";
import { DIM, type Mats, type PoseInput } from "../../cast3d/rig";
import { clamp, lerp, lerp3, smooth } from "../../world/util";
import { sunAt } from "../../world/moods";
import { Bolt, Smoke, Sparks, Steam, StormCloud, strikeEnv, strikesEnv, strikeKick, PALETTES, type StormPalette } from "../../world/storm";
import {
  RoadWorld, SUN73, SUN_GRADE, Truck, TRUCK, Placed, RPOSE, Ranger, truckOnRoad, TW, TruckPose, SPOT, CabFill,
  stepDown, relieved, cower, crawl, kneelReachR, liftCan, sitWheel, sitPour, WaterCan, Pour, SPOUT,
} from "../../world/road";
import { AGE, RANGER, SCORCH, SHOCK_POSE } from "./cast";
import { SEG, W, TOTAL } from "./timeline";
import { shots3 } from "./shots3_truck";
import { shots5b } from "./shots5b_can";

const SUN_LOOK = { look: "day" as const, grade: SUN_GRADE, bloom: 0.4, ink: false };
const MOOD = { ...SUN73, sunDir: sunAt(165, 46), lightDir: sunAt(165, 50) };
const S0 = SCORCH.y1973, S1 = SCORCH.y1973 + 1;
const t = (f: number) => f / 30;
const blend = (base: PoseInput, top: PoseInput, w: number): PoseInput => [base as never, { pose: top as never, w }];

// ---------------------------------------------------------------- 6a: the chase (7 m/s, right lane)
const S6A2 = W.follow - 15;
const GLANCE = S6A2 + 3;                 // 6a-cab: the look back over his shoulder through the rear window
const LANE = 1.65, V = 7;
const x6 = (f: number) => 196 + (V * (f - SEG.chase)) / 30;
const pose6 = (f: number): TruckPose => {
  const x = x6(f), tp = truckOnRoad(x, LANE, x);
  tp.p = [tp.p[0], tp.p[1] + 0.012 * Math.sin(f * 1.1) + 0.007 * Math.sin(f * 2.7), tp.p[2]];
  return tp;
};
/** small flickers inside the cloud (no bolt reaches the ground in 6a) */
const FLICK = [SEG.chase + 14, SEG.chase + 37, SEG.chase + 55, SEG.chase + 83];
/** 6a-wide (r2): only two soft flickers, and a darker blue-black thunderhead with a bright cauliflower top */
const FLICK_W = [SEG.chase + 34, SEG.chase + 66];
const THUNDERHEAD: StormPalette = { ...PALETTES.day, cloudDark: "#0f1420", cloudMid: "#283244", cloudLit: "#e2e8ef", rain: "#4b5668" };
const cloudWide = (f: number): V3 => [lerp(0.8, -1.2, smooth(SEG.chase, S6A2, f)), 10.8, 9];
const TOWER: StormPalette = { ...THUNDERHEAD, cloudDark: "#4a5568", cloudMid: "#8f9bab", cloudLit: "#f6f8fb" };
const add3 = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const TruckAt: React.FC<{ tp: TruckPose; children?: React.ReactNode; door?: number }> = ({ tp, children, door = 0 }) => (
  <Placed p={tp.p} yaw={tp.yaw} pitch={tp.pitch}><Truck dist={tp.dist} door={door}>{children}</Truck></Placed>
);

const chaseWide: Shot = {
  id: "6a-wide", from: SEG.chase, to: S6A2, ...SUN_LOOK, smooth: 0, mblur: 0, xfade: 10,
  cam: [{
    f: SEG.chase, fov: 78,
    pos: (f) => TW(pose6(f), lerp3([0.15, 1.15, -7.7], [-0.25, 1.2, -7.5], smooth(SEG.chase, S6A2, f))),
    look: (f) => TW(pose6(f), [-0.06, 4.8, 2]),
  }],
  scene: ({ f, lf }) => {
    const tp = pose6(f);
    return (<>
      <RoadWorld mood={MOOD} wet={0} wind={0.4} shadowTarget={tp.p} shadowSize={30} mist={0.35} strikeTree={false} />
      <TruckAt tp={tp}>
        <Ranger position={TRUCK.driver} rotationY={90} t={t(f)} fill={1.0} age={AGE.y1973} scorch={S0} pose={blend(RPOSE.drive, RPOSE.driveTense, smooth(SEG.chase + 20, SEG.chase + 40, f))}
          expr2={exprTrack([[0, "worried"], [30, "terrified", 10]], lf)} look={[lerp(0, -40, smooth(SEG.chase + 8, SEG.chase + 18, f)) * (1 - smooth(SEG.chase + 30, SEG.chase + 40, f)), 4, 0]} />
      </TruckAt>
      <StormCloud position={TW(tp, cloudWide(f))} size={13} tint={THUNDERHEAD} rain={1} rainHeight={40} flash={0.16 * strikesEnv(f, FLICK_W)} seed={6} />
      {/* the towering cauliflower top: two smaller, sunlit puff clusters stacked on the dark base */}
      <StormCloud position={TW(tp, add3(cloudWide(f), [0.4, 3.2, 0.6]))} size={10.5} tint={TOWER} rain={0} seed={11} />
      <StormCloud position={TW(tp, add3(cloudWide(f), [-0.5, 6.4, 1.0]))} size={7.5} tint={TOWER} rain={0} seed={17} />
    </>);
  },
};

const chaseCab: Shot = {
  id: "6a-cab", from: S6A2, to: SEG.out, ...SUN_LOOK, smooth: 0, mblur: 0, xfade: 8,
  cam: [{
    f: S6A2, fov: 52,
    pos: (f) => TW(pose6(f), lerp3([0.56, 1.64, 0.52], [0.5, 1.66, 0.46], smooth(S6A2, SEG.out, f))),
    look: (f) => TW(pose6(f), [-0.6, 1.68, -0.4]),
  }],
  dof: { blur: 5, focus: (f) => TW(pose6(f), [-0.4, 1.62, -0.47]) },
  scene: ({ f, lf }) => {
    const tp = pose6(f);
    const back = smooth(S6A2, GLANCE + 9, f) * (1 - smooth(GLANCE + 13, GLANCE + 37, f));
    return (<>
      <RoadWorld mood={MOOD} wet={0} wind={0.4} shadowTarget={TW(tp, [0, 1.4, -0.4])} shadowSize={5} near={0.05} mist={0.35} strikeTree={false} keyScale={0.75} />
      <TruckAt tp={tp}>
        <Ranger position={TRUCK.driver} rotationY={90} t={t(f)} age={AGE.y1973} scorch={S0}
          pose={blend(RPOSE.driveTense, RPOSE.lookBack, back)}
          expr2={exprTrack([[0, "worried"], [GLANCE - S6A2 + 6, "terrified", 5]], lf)}
          look={[lerp(-6, -54, back), lerp(0, 6, back), 0]} />
        <CabFill i={1.0} color="#fff3e0" />
      </TruckAt>
      <StormCloud position={TW(tp, [-14, 0.8, -4.2])} size={12} tint="day" rain={0.6} rainHeight={7} flash={0.7 * strikesEnv(f, FLICK)} seed={6} />
    </>);
  },
};

// ---------------------------------------------------------------- 6b + 6c: parked at the stop
const TP = truckOnRoad(SPOT.stop, 3.0, 0);
const HIT = W.struck2;
const FIRE = W.hair2 - 14;                 // the hair catches fire just before "hair"
const DOOR = (f: number) => 64 * smooth(SEG.out + 1, SEG.out + 11, f);
const CLOUD6: V3 = [3, 12, 1];           // truck space: above the cab, in view of the 6b camera
const cloudIn = (f: number): V3 => lerp3([-14, 12, -5], CLOUD6, smooth(SEG.out, HIT - 8, f));
type Beat = { pos: V3; rotY: number; pose: PoseInput };
/** 6b blocking (truck space): seated -> swings out -> steps down -> a step away, turning to the camera; staggers back on fire */
const OUT = { swing: SEG.out + 6, step: SEG.out + 14, down: SEG.out + 24, away: SEG.out + 36, look: HIT - 12 };
const beat6b = (f: number): Beat => {
  if (f < OUT.step) {
    const k = smooth(OUT.swing, OUT.step, f);
    return { pos: TRUCK.driver, rotY: lerp(90, 180, k), pose: RPOSE.drive };
  }
  if (f < OUT.down) {
    const k = smooth(OUT.step, OUT.down, f);
    return { pos: lerp3([-0.4, 0.3, -1.2], [-0.32, 0, -1.55], k), rotY: 180, pose: blend("stand", stepDown, 1 - k * 0.7) };
  }
  const k = smooth(OUT.down, OUT.away, f), back = smooth(FIRE + 6, SEG.pour, f);
  const p = lerp3(lerp3([-0.32, 0, -1.55], [-0.15, 0, -2.05], k), [-0.9, 0, -2.8], back);
  const shock = clamp(1 - Math.abs(f - HIT - 3) / 9) * (f >= HIT - 1 ? 1 : 0);
  const rel = smooth(OUT.away - 4, OUT.away + 4, f) * (1 - smooth(OUT.look, OUT.look + 6, f));
  const cow = smooth(FIRE + 2, FIRE + 10, f);
  return {
    pos: p, rotY: lerp(180, 234, k),
    pose: ["stand", { pose: stepDown, w: 0.3 * (1 - k) }, { pose: relieved, w: rel }, { pose: SHOCK_POSE, w: shock }, { pose: cower, w: cow }] as never,
  };
};
const look6b = (f: number): [number, number, number] => {
  const up = smooth(OUT.look, OUT.look + 6, f) * (1 - smooth(HIT + 2, HIT + 10, f));
  const sway = f > HIT + 4 && f < FIRE ? 7 * Math.sin((f - HIT) * 0.2) : 0;
  return [sway, lerp(lerp(0, -8, smooth(OUT.away - 4, OUT.away + 4, f)), 34, up), sway * 0.5];
};
const hatTop = (b: Beat, f: number): V3 => {
  const p = personPoint({ spec: RANGER, pose: b.pose, t: t(f), look: look6b(f), age: AGE.y1973, position: b.pos, rotationY: b.rotY }, "head", [0, DIM.headC + 0.47, 0]);
  return [p.x, p.y, p.z];
};
const HIT_PT = hatTop(beat6b(HIT), HIT);

const out6b: Shot = {
  id: "6b-out", from: SEG.out, to: SEG.pour, ...SUN_LOOK, smooth: 0, mblur: 0, xfade: 8,
  cam: [{
    f: SEG.out, fov: 54,
    pos: (f) => TW(TP, lerp3([-3.6, 0.85, -4.5], [-3.15, 0.9, -4.05], smooth(SEG.out, SEG.pour, f))),
    look: (f) => TW(TP, lerp3([-0.35, 1.7, -1.6], [-0.4, 2.05, -2.2], smooth(SEG.out, HIT, f))),
  }],
  kicks: strikeKick(HIT, 0.7),
  dof: { blur: 5, focus: (f) => TW(TP, beat6b(f).pos) },
  scene: ({ f, lf }) => {
    const b = beat6b(f), e = strikeEnv(f, HIT), since = f - HIT;
    const shade = smooth(OUT.look - 10, OUT.look + 2, f);
    const fire = smooth(FIRE, FIRE + 8, f);
    return (<>
      <RoadWorld mood={MOOD} wet={0} wind={0.4 + 0.4 * shade} shadowTarget={TW(TP, [-0.3, 1, -2])} shadowSize={9} keyScale={lerp(1, 0.38, shade) + 0.8 * e} fillScale={lerp(1, 0.8, shade) + 1.2 * e} mist={0.35} strikeTree={false} />
      <Placed p={TP.p} yaw={TP.yaw} pitch={TP.pitch}>
        <Truck door={DOOR(f)}>
          <Ranger position={b.pos} rotationY={b.rotY} t={t(f)} age={AGE.y1973} pose={b.pose} look={look6b(f)}
            expr2={exprTrack([[0, "worried"], [OUT.down - SEG.out, "calm", 6], [OUT.away - SEG.out - 2, "content", 6], [OUT.look - SEG.out, "surprised", 4],
              [OUT.look - SEG.out + 6, "terrified", 4], [HIT - SEG.out, "shocked", 2], [HIT - SEG.out + 5, "dazed", 6], [FIRE - SEG.out + 3, "terrified", 4]], lf)}
            faceFx={since >= 0 ? { soot: 0.25 + 0.5 * clamp(since / 3) } : { soot: 0.25 }}
            scorch={S0 + (since >= 0 ? clamp((since + 1) / 4) : 0)} scorchHot={since >= 0 ? Math.exp(-since / 8) : 0}
            hairFire={fire} catchlight={0.6} />
          <Sparks position={HIT_PT} start={HIT} count={70} speed={3} life={0.6} />
          <Smoke position={[HIT_PT[0], HIT_PT[1] - 0.2, HIT_PT[2]]} start={HIT} duration={2} life={1.6} count={24} spread={0.25} rise={0.5} size={[0.07, 0.4]} glow={0.12} opacity={0.6} />
        </Truck>
      </Placed>
      <pointLight position={TW(TP, [-2.6, 2.2, -4.6])} color="#ffe9d0" intensity={0.9} decay={0} distance={0} />
      <StormCloud position={TW(TP, cloudIn(f))} size={40} tint="day" flash={e} rain={0.22 * shade} rainHeight={23} seed={6} />
      <Bolt from={TW(TP, [HIT_PT[0] + 2.5, CLOUD6[1], HIT_PT[2] - 1.5])} to={TW(TP, HIT_PT)} at={HIT} seed={44} branches={4} light={9}
        lightAt={TW(TP, [HIT_PT[0] + 1, HIT_PT[1] + 1.2, HIT_PT[2] - 1])} width={2.8} worldWidth={0.03} glow={28} over />
    </>);
  },
};

// ---------------------------------------------------------------- 6c: crawl back, grab the can, douse the fire
// (r2) two shots. 6c-a [pour, C6): camera low and 3/4 in FRONT of him on the driver side (the open door stays out of
// frame, the truck is behind him): he crawls toward us along the truck with the hat still burning, kneels at the
// doorway, reaches up to his right and grabs the can off the seat, scoots back and sits against the rear wheel.
// 6c-b [C6, coworkers): medium 3/4-profile from the rear-left: bowed over his knees he holds the can up over the hat
// and pours: a bright stream onto the crown, a big burst of steam, the fire dies; he leans back against the tyre,
// turns toward us and cries with relief, the can in his lap.
const C6 = W.poured - 2;
const P = { reach: W.crawled, grab: W.crawled + 5, sit: W.crawled + 6, raise: W.poured - 2, pour: W.poured + 8, out: W.poured + 22, relief: W.poured + 28 };
const CRAWL0: V3 = [-2.4, 0, -1.95];
const KNEEL: V3 = [-0.84, 0, -1.46];
const SIT: V3 = [-1.46, 0, -1.6];
const SEAT_GRIP: V3 = [-0.5, TRUCK.seatTop + 0.3 + 0.09, -0.9];        // the can's handle where it sits on the seat (truck space)
const beat6c = (f: number): Beat => {
  if (f < P.sit) {
    const k = smooth(SEG.pour - 10, P.reach + 2, f), kr = smooth(P.reach - 8, P.reach + 6, f);
    return {
      pos: lerp3(CRAWL0, KNEEL, k), rotY: lerp(84, 135, kr),
      pose: ["stand", { pose: crawl(t(f) * 1.5) as never, w: 1 - kr }, { pose: kneelReachR, w: kr }] as never,
    };
  }
  if (f < P.raise) {
    const s = smooth(P.sit, P.raise, f);
    return {
      pos: lerp3(KNEEL, SIT, s), rotY: lerp(135, 148, s),
      pose: ["stand", { pose: kneelReachR, w: 1 - s }, { pose: sitWheel(0), w: s }] as never,
    };
  }
  const up = smooth(P.raise, P.pour - 1, f), r = smooth(P.out, P.out + 16, f);
  return {
    pos: SIT, rotY: 148,
    pose: ["stand", { pose: sitWheel(0), w: 1 - up }, { pose: sitPour, w: up * (1 - r) }, { pose: sitWheel(1), w: r }] as never,
  };
};
const grip = (M: Mats): V3 => {
  const a = new THREE.Vector3(0, -0.045, 0.004).applyMatrix4(M.haL), b = new THREE.Vector3(0, -0.045, 0.004).applyMatrix4(M.haR);
  return a.add(b).multiplyScalar(0.5).toArray() as V3;
};
const gripR = (M: Mats): V3 => new THREE.Vector3(0, -0.045, 0.004).applyMatrix4(M.haR).toArray() as V3;
/** truck-space point -> the ranger's person space at beat b */
const toPerson = (b: Beat, p: V3): V3 => {
  const a = (-b.rotY * Math.PI) / 180, x = p[0] - b.pos[0], z = p[2] - b.pos[2];
  return [x * Math.cos(a) + z * Math.sin(a), p[1] - b.pos[1], -x * Math.sin(a) + z * Math.cos(a)];
};
/** how the can sits in his hands: 0 = hanging by the handle, 1 = held up by the body and tipped forward (pouring) */
const holdAt = (f: number) => smooth(P.raise, P.pour - 2, f) * (1 - smooth(P.out, P.out + 16, f));
const tiltAt = (f: number) => 72 * smooth(P.pour - 4, P.pour + 1, f) * (1 - smooth(P.out - 2, P.out + 10, f));
const pourAmt = (f: number) => smooth(P.pour - 1, P.pour + 3, f) * (1 - smooth(P.out - 3, P.out + 1, f));

const Scene6c: React.FC<{ f: number; lf: number }> = ({ f, lf }) => {
  const b = beat6c(f), tl = t(f);
  const fire = 1 - smooth(P.pour + 2, P.pour + 12, f);
  const held = f >= P.grab;
  const tilt = tiltAt(f), hold = holdAt(f);
  return (<>
    <RoadWorld mood={MOOD} wet={0} wind={0.5} shadowTarget={TW(TP, [-1.4, 0.6, -2])} shadowSize={8} keyScale={0.5 + 0.4 * smooth(P.out, SEG.coworkers, f)} fillScale={0.9} mist={0.35} strikeTree={false} />
    <pointLight position={TW(TP, [-0.2, 1.7, -3.9])} color="#ffe9d0" intensity={0.9} decay={0} distance={0} />
    <Placed p={TP.p} yaw={TP.yaw} pitch={TP.pitch}>
      <Truck door={76}>
        {!held && <group position={SEAT_GRIP}><WaterCan /></group>}
        <Ranger position={b.pos} rotationY={b.rotY} t={tl} age={AGE.y1973} pose={b.pose} scorch={S1} fill={1.15}
          look={[-12 * Math.max(smooth(P.reach - 6, P.reach + 4, f) * (1 - smooth(P.sit, P.sit + 12, f)), hold), lerp(lerp(22, 10, smooth(P.reach - 6, P.reach + 4, f)), lerp(4, 2, hold), smooth(P.sit, P.sit + 12, f)), 0]}
          expr2={exprTrack([[0, "terrified"], [P.reach - SEG.pour, "determined", 5], [P.pour - SEG.pour, "wince", 4], [P.out - SEG.pour - 2, "sobHappy", 8]], lf)}
          faceFx={{ soot: 0.75 }} hairFire={fire} catchlight={0.6}
          attach={(M) => {
            if (!held) return null;
            const hand = lerp3(gripR(M), grip(M), smooth(P.sit + 2, P.sit + 14, f));
            const g = new THREE.Vector3(...(f < P.grab + 4 ? lerp3(toPerson(b, SEAT_GRIP), hand, smooth(P.grab, P.grab + 4, f)) : hand));
            // held up by its base in both hands, then tipped forward over the bowed head (pivot at the hands)
            const rot = new THREE.Euler((tilt * Math.PI) / 180, (Math.PI / 2) * hold, 0, "YXZ");
            if (hold > 0) g.lerp(new THREE.Vector3(...gripR(M)).add(new THREE.Vector3(0, 0.26, 0)), hold);
            const off = new THREE.Vector3(0, 0, 0);
            const sp = new THREE.Vector3(...SPOUT).applyEuler(rot).add(g);
            // onto the right side of the crown, just above the brim; the runoff leaves the brim's right edge
            const target = new THREE.Vector3(-0.2, DIM.headC + 0.2, 0.06).applyMatrix4(M.head);
            const brimR = new THREE.Vector3(-0.46, DIM.headC + 0.04, 0.1).applyMatrix4(M.head);
            const brimF = new THREE.Vector3(-0.2, DIM.headC + 0.02, 0.44).applyMatrix4(M.head);
            const head = new THREE.Vector3(0, DIM.headC + 0.1, 0).applyMatrix4(M.head);
            return (<group key="can">
              <group position={g.toArray() as V3} rotation={rot}><group position={off.toArray() as V3}><WaterCan /></group></group>
              <Pour from={sp.toArray() as V3} to={target.toArray() as V3} amount={1.4 * pourAmt(f)} t={tl} splash={1.8} />
              {/* the water running off the brim edges down to the gravel */}
              <Pour from={brimR.toArray() as V3} to={[brimR.x, 0.03, brimR.z]} amount={0.45 * pourAmt(f - 2)} t={tl + 0.3} splash={1.4} />
              <Pour from={brimF.toArray() as V3} to={[brimF.x, 0.03, brimF.z]} amount={0.3 * pourAmt(f - 3)} t={tl + 0.6} splash={1.2} />
              <Steam position={head.toArray() as V3} start={P.pour + 2} duration={1.5} life={1.3} count={48} spread={0.36} rise={1.2} size={[0.12, 0.7]} opacity={0.8} />
            </group>);
          }} />
      </Truck>
    </Placed>
  </>);
};
const crawl6c: Shot = {
  id: "6c-crawl", from: SEG.pour, to: SEG.coworkers, ...SUN_LOOK, smooth: 0, mblur: 0, xfade: 8,
  cam: [{
    f: SEG.pour, fov: 48,
    pos: (f) => TW(TP, lerp3([-0.02, 0.66, -4.75], [-0.3, 0.8, -4.1], smooth(SEG.pour, SEG.coworkers, f))),
    look: (f) => TW(TP, lerp3([-1.2, 0.55, -1.6], [-1.48, 0.76, -1.56], smooth(SEG.pour, SEG.coworkers, f))),
  }],
  dof: { blur: 3, focus: (f) => TW(TP, [beat6c(f).pos[0], 0.7, beat6c(f).pos[2]]) },
  scene: ({ f, lf }) => <Scene6c f={f} lf={lf} />,
};

export const shots6 = (): Shot[] => [chaseWide, chaseCab, out6b, crawl6c];
export const GH04C_FRAMES = TOTAL;
/** agent C test composition: shots 3a-3c, 5b, 6a-6c at their absolute frames (other frames black) */
export const Gh04C: React.FC = () => <Shots shots={[...shots3(), ...shots5b(), ...shots6()]} />;
