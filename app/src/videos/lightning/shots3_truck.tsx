// GH04 shots 3a-3c (agent C): 1969, a summer downpour on the mountain road.
//   3a-drive  [road, S3A2)   he drives the dark-green park pickup, window open, calm; the camera leads the truck and
//                            looks back through the windshield at him (rain, wipers off, the valley on the left)
//   3a-tree   [S3A2, cab)    high chase view from behind-left: the lone oak by the road ahead; the bolt hits the oak
//                            (on "hit"), then an arc jumps from the oak into the open driver window ("came in")
//   3b-cab    [cab, cliff)   in the cab: shocked, soot; his eyebrows vanish in a puff of smoke ("eyebrows"), spiral
//                            eyes and his head drops onto the wheel ("knocked him out")
//   3c-cliff  [cliff, yard)  over the abyss looking back: the driverless truck rolls slowly to a stop with its front
//                            wheels on the cliff edge, pebbles fall; he jerks awake inside — shock
// STORM KIT (agent A) marks: STORM-SKY, STORM-RAIN, STORM-BOLT, STORM-SMOKE, STORM-SPARKS (phase 2 integration).
import React, { useMemo } from "react";
import * as THREE from "three";
import type { Shot } from "../../engine/Stage";
import type { V3 } from "../../engine/camera";
import { exprTrack } from "../../cast3d/face2";
import type { PoseInput } from "../../cast3d/rig";
import { clamp, lerp, lerp3, smooth, rng, instanced } from "../../world/util";
import { rockGeo } from "../../world/foliage";
import {
  RoadWorld, RAIN69, RAIN_GRADE, Truck, TRUCK, Placed, RPOSE, Ranger, truckOnRoad, TW, TruckPose, SPOT, ROAD, edgeD, roadPt, ry,
  roadFrame, groundY, PEBBLES, CabFill, Sky69, CabRain, flashOf, Strike, STRIKE_TREE, strikeTreeBase, crownTop,
} from "../../world/road";
import { AGE, SCORCH, RANGER } from "./cast";
import { personPoint } from "../../cast3d/Person";
import { DIM } from "../../cast3d/rig";
import { Bolt, Rain, Smoke, Sparks, strikeEnv, strikeKick } from "../../world/storm";
import { SEG, W } from "./timeline";

const RAIN_LOOK = { look: "day" as const, grade: RAIN_GRADE, bloom: 0.45, ink: false };
const SC0 = SCORCH.y1969, SC1 = SCORCH.y1969 + 1;
/** frame of the arc from the oak into the window ("came in through the open window") */
export const ARC = W.window - 28;
/** frame the bolt hits the oak ("hit") */
export const TREE_HIT = W.tree - 11;
const S3A2 = W.bolt - 12;

// ---------------------------------------------------------------- truck motion 3a / 3b (right lane, 5 m/s, slowing in 3b)
const LANE = 1.65;
const X_ARC = SPOT.tree - 0.6;                        // at ARC the oak trunk shows in the front part of the open driver window (3a-arc camera)
const v3 = (f: number) => 5 - 2.4 * smooth(SEG.cab, SEG.cliff, f);
const xRoad = (f: number) => {
  if (f <= SEG.cab) return X_ARC + (5 * (f - ARC)) / 30;
  let x = X_ARC + (5 * (SEG.cab - ARC)) / 30;
  for (let g = SEG.cab; g < f; g++) x += v3(g + 0.5) / 30 * Math.min(1, f - g);
  return x;
};
const pose3 = (f: number): TruckPose => {
  const x = xRoad(f), tp = truckOnRoad(x, LANE, x);
  tp.p = [tp.p[0], tp.p[1] + 0.012 * Math.sin(f * 0.9) + 0.008 * Math.sin(f * 2.3), tp.p[2]];   // road bumps
  return tp;
};
const TruckAt: React.FC<{ tp: TruckPose; children?: React.ReactNode; lamps?: number; door?: number }> = ({ tp, children, lamps = 1, door = 0 }) => (
  <Placed p={tp.p} yaw={tp.yaw} pitch={tp.pitch}><Truck dist={tp.dist} lamps={lamps} door={door}>{children}</Truck></Placed>
);
const t = (f: number) => f / 30;
const blend = (base: PoseInput, top: PoseInput, w: number): PoseInput => [base as never, { pose: top as never, w }];

// ================================================================ 3a-drive
const drive: Shot = {
  id: "3a-drive", from: SEG.road, to: S3A2, ...RAIN_LOOK, smooth: 0, mblur: 0,
  cam: [{
    f: SEG.road, fov: 30,
    pos: (f) => TW(pose3(f), lerp3([9.6, 3.5, -4.8], [7.6, 2.9, -3.7], smooth(SEG.road, S3A2 + 10, f))),
    look: (f) => TW(pose3(f), [0.1, 1.42, -0.4]),
  }],
  dof: { blur: 6, focus: (f) => TW(pose3(f), [-0.35, 1.62, -0.47]) },
  scene: ({ f, lf, cam }) => {
    const tp = pose3(f);
    return (<>
      <RoadWorld mood={RAIN69} wet={1} wind={0.7} shadowTarget={tp.p} shadowSize={14} sky={<Sky69 f={f} cam={cam.pos} />} />
      <Rain tint="day" amount={0.85} area={[9, 7, 9]} />
      <TruckAt tp={tp}>
        <Ranger position={TRUCK.driver} rotationY={90} t={t(f)} age={AGE.y1969} scorch={SC0} pose={RPOSE.drive}
          expr2={exprTrack([[0, "calm"], [44, "content", 14]], lf)} look={[4 * Math.sin(lf / 30), -2, 0]} />
        <CabFill i={0.9} />
      </TruckAt>
    </>);
  },
};

// ================================================================ the strike tree + strikes
const OAK = strikeTreeBase();
const OAK_TOP: V3 = [OAK[0] + 0.6, OAK[1] + crownTop(0) * 1.12 - 0.6, OAK[2]];
const SKY_TOP: V3 = [OAK_TOP[0] + 40, OAK_TOP[1] + 260, OAK_TOP[2] - 90];
/** the side flash leaves the trunk ~2.4 m up, on the road side */
const ARC_FROM: V3 = roadPt(SPOT.tree, STRIKE_TREE.d + 0.42, Math.max(OAK[1] + 0.8, ry(SPOT.tree) + 2.0));
/** the side flash's path inside the truck (truck space): in through the open window, a slight upward curve to the hat.
 *  Drawn as a chain of short storm-kit bolts so the generator's close-range refinement can't loop it into a scribble. */
const ARC_PATH: V3[] = [[0.42, 1.9, -1.32], [0.22, 2.0, -1.06], [0.02, 2.08, -0.82]];
const STRIKES3: Strike[] = [{ at: TREE_HIT, top: SKY_TOP }, { at: ARC, top: ARC_FROM, k: 0.8 }];
const hero3 = (f: number, pose: PoseInput) => ({ spec: RANGER, pose, t: t(f), look: [0, 0, 0] as [number, number, number], age: AGE.y1969, position: TRUCK.driver, rotationY: 90 });
/** where the arc lands: the left side of his hat crown (truck space) */
const ARC_TO_LOCAL: V3 = (() => { const p = personPoint(hero3(ARC, RPOSE.drive), "head", [0.14, DIM.headC + 0.36, 0.02]); return [p.x, p.y, p.z]; })();
const OakSmoke: React.FC<{ f: number }> = ({ f }) => (f < TREE_HIT ? null : <>
  <Smoke position={OAK_TOP} start={TREE_HIT} loop life={3.2} count={26} spread={1.1} rise={1.1} size={[0.5, 2.6]} opacity={0.5} glow={0.15} wind={[0.4, 0, 0.1]} />
  <Smoke position={[ARC_FROM[0], ARC_FROM[1] + 1.2, ARC_FROM[2]]} start={TREE_HIT + 4} loop life={2.2} count={12} spread={0.25} rise={0.8} size={[0.12, 0.7]} opacity={0.45} glow={0.3} wind={[0.3, 0, 0.1]} />
</>);
const camF = (f: number) => TW(pose3(f), [0, 0, 0]);

// ================================================================ 3a-tree: the bolt hits the oak ahead ("hit a tree")
const S3A3 = ARC - 14;
const treeShot: Shot = {
  id: "3a-tree", from: S3A2, to: S3A3, ...RAIN_LOOK, smooth: 0, mblur: 0, xfade: 10,
  cam: [{
    f: S3A2, fov: 64,
    pos: (f) => TW(pose3(f), lerp3([-12.5, 3.1, 3.0], [-11.5, 2.9, 2.8], smooth(S3A2, S3A3, f))),
    look: (f) => TW(pose3(f), lerp3([9, 7.4, -5.6], [5.5, 6.6, -4.8], smooth(S3A2, S3A3, f))),
  }],
  kicks: strikeKick(TREE_HIT, 0.4),
  scene: ({ f, lf, cam }) => {
    const tp = pose3(f), e = flashOf(f, STRIKES3);
    return (<>
      <RoadWorld mood={RAIN69} wet={1} wind={0.75} shadowTarget={tp.p} shadowSize={22} fillScale={1 + 1.1 * e}
        sky={<Sky69 f={f} cam={cam.pos} strikes={STRIKES3} />} />
      <TruckAt tp={tp}>
        <Ranger position={TRUCK.driver} rotationY={90} t={t(f)} age={AGE.y1969} scorch={SC0} pose={RPOSE.drive}
          expr2={exprTrack([[0, "content"], [TREE_HIT - S3A2 + 2, "surprised", 5]], lf)}
          look={f < TREE_HIT ? [0, -2, 0] : [lerp(0, 30, smooth(TREE_HIT, TREE_HIT + 8, f)), 4, 0]} />
        <CabFill i={0.9} />
      </TruckAt>
      <Bolt from={SKY_TOP} to={OAK_TOP} at={TREE_HIT} seed={31} branches={6} light={320} lightAt={[OAK_TOP[0], OAK_TOP[1] - 2, OAK_TOP[2] + 4]} width={4.2} worldWidth={0.16} glow={56} intensity={1.3} />
      <Sparks position={OAK_TOP} start={TREE_HIT} count={90} speed={6} life={0.9} scale={2.2} />
      <OakSmoke f={f} />
      <Rain tint="day" amount={0.9} flash={e * 0.6} area={[10, 8, 10]} />
    </>);
  },
};

// ================================================================ 3a-arc: from the passenger side; the arc jumps from the oak in through the open window
const arcShot: Shot = {
  id: "3a-arc", from: S3A3, to: SEG.cab, ...RAIN_LOOK, smooth: 0, mblur: 0, xfade: 8,
  cam: [{
    f: S3A3, fov: 58,
    pos: (f) => TW(pose3(f), lerp3([0.78, 1.8, 0.7], [0.7, 1.74, 0.62], smooth(S3A3, SEG.cab, f))),
    look: (f) => TW(pose3(f), lerp3([-0.45, 1.68, -1.3], [-0.42, 1.62, -1.2], smooth(S3A3, SEG.cab, f))),
  }],
  kicks: strikeKick(ARC, 0.6),
  dof: { blur: 4, focus: (f) => TW(pose3(f), [-0.4, 1.62, -0.47]) },
  scene: ({ f, lf, cam }) => {
    const tp = pose3(f), e = flashOf(f, STRIKES3), after = f >= ARC;
    const jolt = smooth(ARC - 1, ARC + 3, f) * (1 - 0.4 * smooth(ARC + 8, ARC + 30, f));
    const to = TW(tp, ARC_TO_LOCAL);
    return (<>
      <RoadWorld mood={RAIN69} wet={1} wind={0.75} shadowTarget={TW(tp, [0, 1.4, -0.4])} shadowSize={6} near={0.05} fillScale={1 + 0.8 * e}
        sky={<Sky69 f={f} cam={cam.pos} strikes={STRIKES3} />} />
      <TruckAt tp={tp}>
        <Ranger position={TRUCK.driver} rotationY={90} t={t(f)} age={AGE.y1969} scorch={after ? SC0 + clamp((f - ARC) / 4) : SC0} scorchHot={after ? Math.exp(-(f - ARC) / 8) : 0}
          pose={after ? blend(RPOSE.drive, RPOSE.wake, jolt) : RPOSE.drive}
          expr2={exprTrack([[0, "worried"], [ARC - S3A3 - 1, "shocked", 2]], lf)}
          faceFx={after ? { soot: smooth(ARC, ARC + 3, f) } : undefined}
          look={[lerp(-14, -4, smooth(ARC, ARC + 6, f)), lerp(-2, 6, jolt), 0]} />
        <CabFill i={0.9} />
        <Sparks position={ARC_TO_LOCAL} start={ARC} count={34} speed={1.3} life={0.45} scale={0.5} dir={[0, 1, -1]} cone={0.6} />
        <Smoke position={[ARC_TO_LOCAL[0], ARC_TO_LOCAL[1] + 0.1, ARC_TO_LOCAL[2]]} start={ARC} duration={1.6} life={1.4} count={18} spread={0.18} rise={0.45} size={[0.05, 0.3]} opacity={0.55} glow={0.15} wind={[-0.4, 0, 0]} />
      </TruckAt>
      {/* the charge still crackling on the trunk before it jumps */}
      <Sparks position={ARC_FROM} start={S3A3 + 2} count={14} speed={1.4} life={0.4} />
      <Sparks position={ARC_FROM} start={ARC - 6} count={18} speed={1.6} life={0.4} seed={9} />
      <OakSmoke f={f} />
      {(() => {
        const pts = [ARC_FROM, ...ARC_PATH.map((q) => TW(tp, q)), to];
        return pts.slice(1).map((b, i) => (
          <Bolt key={i} from={pts[i]} to={b} at={ARC} seed={71 + i * 5} branches={i === 1 || i === 2 ? 1 : 0} detail={3}
            light={i === 1 ? 16 : 0} lightAt={TW(tp, [0.15, 1.95, -0.95])} width={2.8} worldWidth={0.025} glow={26} />));
      })()}
      <pointLight position={TW(tp, [0.0, 2.0, -1.4])} color="#cfe0ff" intensity={6 * strikeEnv(f, ARC)} distance={4} decay={2} />
      <CabRain tp={tp} flash={e * 0.6} />
    </>);
  },
};

// ================================================================ 3b-cab
const B = { brows: W.eyebrows - 2, ko: W.knocked, rest: W.knocked + 14 };
const cab: Shot = {
  id: "3b-cab", from: SEG.cab, to: SEG.cliff, ...RAIN_LOOK, smooth: 0, mblur: 0, xfade: 10,
  cam: [{
    f: SEG.cab, fov: 50,
    pos: (f) => TW(pose3(f), lerp3([0.5, 1.82, 0.98], [0.42, 1.5, 0.86], smooth(B.ko - 6, B.rest + 6, f))),
    look: (f) => TW(pose3(f), lerp3([-0.38, 1.58, -0.47], [-0.12, 1.42, -0.5], smooth(B.ko - 6, B.rest + 6, f))),
  }],
  dof: { blur: 9, focus: (f) => TW(pose3(f), lerp3([-0.3, 1.62, -0.47], [-0.1, 1.5, -0.5], smooth(B.ko, B.rest, f))) },
  scene: ({ f, lf, cam }) => {
    const tp = pose3(f);
    const ko = smooth(B.ko, B.rest, f);
    return (<>
      <RoadWorld mood={RAIN69} wet={1} wind={0.7} shadowTarget={TW(tp, [0, 1.4, -0.4])} shadowSize={4} near={0.05} sky={<Sky69 f={f} cam={cam.pos} />} />
      <CabRain tp={tp} />
      <TruckAt tp={tp}>
        <Ranger position={TRUCK.driver} rotationY={90} t={t(f)} age={AGE.y1969}
          pose={blend(RPOSE.wake, RPOSE.slump, ko)}
          expr2={exprTrack([[0, "shocked"], [B.brows - SEG.cab + 4, "surprised", 6], [B.ko - SEG.cab - 2, "dazed", 8]], lf)}
          faceFx={{ soot: 1, browHide: smooth(B.brows, B.brows + 6, f) }}
          scorch={SC1} scorchHot={Math.exp(-(f - ARC) / 8)}
          look={[lerp(-8, -6, ko), lerp(2, -4, ko), 0]}
          attach={(M) => (<group key="brows">
            {[1, -1].map((s) => { const p = new THREE.Vector3(s * 0.11, DIM.headC + 0.1, 0.29).applyMatrix4(M.head); return (
              <Smoke key={s} position={[p.x, p.y, p.z]} start={B.brows} duration={0.5} life={1.1} count={7} spread={0.04} rise={0.35} size={[0.035, 0.16]} opacity={0.7} glow={0.5} wind={[0, 0.05, 0.05]} seed={s > 0 ? 3 : 8} />); })}
            {(() => { const p = new THREE.Vector3(0, DIM.headC + 0.1, 0.3).applyMatrix4(M.head); return <Sparks position={[p.x, p.y, p.z]} start={B.brows} count={16} speed={0.9} life={0.35} scale={0.5} />; })()}
          </group>)} />
        <CabFill at={[0.3, 1.95, 0.4]} i={1.4} />
      </TruckAt>
    </>);
  },
};

// ================================================================ 3c-cliff
const C = { stop: W.rolled + 18, wake: W.rolled + 27 };
const CX = SPOT.cliff;
/** final truck pose: front axle on the lip of the cliff, nose turned 40 deg toward the valley */
const cliffEnd = (() => {
  const xF = CX + 1.0, dF = edgeD(CX + 1.0) - 0.42, F = roadPt(xF, dF, ry(xF));
  const fr = roadFrame(xF), yaw = fr.yaw - 0.7;
  const h = [Math.cos(yaw), -Math.sin(yaw)];
  const c: V3 = [F[0] - TRUCK.axleF * h[0], 0, F[2] - TRUCK.axleF * h[1]];
  c[1] = Math.min(ry(xF), groundY(CX - 1.5, edgeD(CX) - 2.5)) - 0.03;
  return { p: c, yaw, F };
})();
const cliffStart = (() => {
  const x = CX - 4.2, fr = roadFrame(x, LANE + 0.9);
  return { p: fr.p, yaw: fr.yaw - 0.32 };
})();
const pose3c = (f: number): TruckPose => {
  const k = clamp((f - (SEG.cliff - 4)) / (C.stop - (SEG.cliff - 4)));
  const u = 1 - (1 - k) * (1 - k);                                       // ease out: rolls in, stops
  const p = lerp3(cliffStart.p, cliffEnd.p, u);
  const settle = f > C.stop ? 0.012 * Math.sin((f - C.stop) * 0.55) * Math.exp(-(f - C.stop) / 9) : 0;
  return { p, yaw: lerp(cliffStart.yaw, cliffEnd.yaw, smooth(0, 1, u)), pitch: -0.012 * u + settle, dist: u * 3.2 };
};
/** pebbles at the lip in front of the front tyres: they fall from C.stop - 6 on */
const Pebbles: React.FC<{ f: number }> = ({ f }) => {
  const m = useMemo(() => { const g = rockGeo(55); const mesh = instanced(g, new THREE.MeshStandardMaterial({ color: "#6e6a62", roughness: 0.9 }), PEBBLES.map(() => new THREE.Matrix4())); return mesh; }, []);
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  PEBBLES.forEach((pb, i) => {
    const t0 = C.stop - 8 + pb.t0, a = Math.max(0, (f - t0) / 30);
    const d0 = edgeD(pb.x) + pb.dl * 0.3 - 0.05;
    const p = roadPt(pb.x, d0 + 0.35 * a + 0.1 * a * a, ry(pb.x) - 0.1 + 0.18 * Math.min(a, 0.05) * 0 - 4.9 * a * a);
    e.set(a * 7 + i, a * 5, a * 3);
    M.compose(new THREE.Vector3(...p), q.setFromEuler(e), new THREE.Vector3(pb.s, pb.s, pb.s));
    m.setMatrixAt(i, M);
  });
  m.instanceMatrix.needsUpdate = true;
  void rng;
  return <primitive object={m} />;
};

const END: TruckPose = { p: cliffEnd.p, yaw: cliffEnd.yaw, pitch: 0, dist: 0 };
const Cliff3: React.FC<{ f: number; lf: number; cam: V3; face?: boolean }> = ({ f, lf, cam }) => {
  const tp = pose3c(f);
  const wake = smooth(C.wake, C.wake + 6, f);
  return (<>
    <RoadWorld mood={RAIN69} wet={1} wind={0.7} shadowTarget={cliffEnd.p} shadowSize={16} sky={<Sky69 f={f} cam={cam} />} />
    <TruckAt tp={tp} lamps={1}>
      <Ranger position={TRUCK.driver} rotationY={90} t={t(f)} age={AGE.y1969} scorch={SC1}
        pose={blend(RPOSE.slump, RPOSE.wake, wake)}
        expr2={exprTrack([[0, "dazed"], [C.wake - SEG.cliff, "shocked", 4], [C.wake - SEG.cliff + 12, "terrified", 8]], lf)}
        faceFx={{ soot: 1, browHide: 1 }} fill={1.2}
        look={[lerp(-6, 50, wake), lerp(-4, -4, wake), 0]} />
      <CabFill i={1.8} />
    </TruckAt>
    <Pebbles f={f} />
    <Rain tint="day" amount={0.85} area={[9, 9, 9]} />
  </>);
};
/** 3c: one low 3/4 view from just past the lip, looking back along the cliff edge: the driverless truck rolls in and
 *  stops with its front wheels on the edge, pebbles drop into the misty valley below; through the side window he
 *  wakes from dazed into shock. */
const cliff: Shot = {
  id: "3c-cliff", from: SEG.cliff, to: SEG.yard, ...RAIN_LOOK, smooth: 0, mblur: 0, xfade: 10,
  cam: [{
    f: SEG.cliff, fov: 56,
    pos: (f) => TW(END, lerp3([3.4, 1.0, -5.6], [2.6, 1.25, -4.6], smooth(SEG.cliff, SEG.yard, f))),
    look: (f) => TW(END, lerp3([2.2, 0.3, 1.2], [0.4, 1.3, -0.3], smooth(C.wake - 8, C.wake + 12, f))),
  }],
  dof: { blur: 3, focus: () => TW(END, [0.2, 1.4, -0.4]) },
  scene: ({ f, lf, cam }) => (<>
    <Cliff3 f={f} lf={lf} cam={cam.pos} />
    <pointLight position={[cam.pos[0], cam.pos[1] + 2.5, cam.pos[2]]} color="#c9d3df" intensity={0.6} decay={0} distance={0} />
  </>),
};
export const shots3 = (): Shot[] => [drive, treeShot, arcShot, cab, cliff];
