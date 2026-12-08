// GH04 shot 8 (agent A): "Number six hit him on a trail," — June 1976, a footpath along a forested Blue Ridge crest
// under a storm. Wide shot: the old ranger (5 scorch marks) walks toward us, glances up uneasily; a bolt drops
// out of the sky onto his hat (the 6th mark burns in): sparks, smoke, soot, he jolts, stops and sways, dazed.
// Slow push-in. Strike a few frames after the word "six".
import React from "react";
import { Shot, tween, V3 } from "../../engine";
import { Person, personPoint } from "../../cast3d/Person";
import { DIM, WALK } from "../../cast3d/rig";
import { exprTrack } from "../../cast3d/face2";
import { setClock } from "../../world/util";
import { BlueRidge, Bolt, Rain, Smoke, Sparks, StormLights, StormSky, strikeEnv, strikeKick } from "../../world/storm";
import { TrailSet, trailGround, trailX } from "../../world/storm/trail";
import { AGE, RANGER, SCORCH, SHOCK_POSE } from "./cast";
import { SEG, W } from "./timeline";

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const TINT = "day" as const;

const S0 = SEG.trail, S1 = SEG.pond, HIT = W.six + 8;
const Z_HIT = -3.2;                                  // where he is when it hits
const zAt = (f: number) => Z_HIT - (WALK.speed * Math.max(0, HIT - f)) / 30 + 0.1 * clamp01((f - HIT) / 6);
const posAt = (f: number): V3 => { const z = zAt(f), x = trailX(z); return [x, trailGround(x, z), z]; };
/** heading along the path (toward +z), turned a little toward the camera */
const rotAt = (f: number) => { const z = zAt(f); return (Math.atan2(trailX(z + 0.5) - trailX(z - 0.5), 1) * 180) / Math.PI + 10; };
const FACE: Parameters<typeof exprTrack>[0] = [
  [0, "calm"], [HIT - S0 - 14, "suspicious", 8], [HIT - S0, "shocked", 2], [HIT - S0 + 5, "dazed", 8],
];
const lookAt = (f: number): [number, number, number] => {
  const up = tween(f, [[HIT - 16, 0], [HIT - 6, 24], [HIT, 26], [HIT + 3, 10], [HIT + 14, 4]]);
  const yaw = tween(f, [[HIT - 16, 0], [HIT - 6, 10], [HIT + 4, -4]]);
  const sway = f > HIT + 4 ? 8 * Math.sin((f - HIT) * 0.17) * clamp01((f - HIT - 4) / 10) : 0;
  return [yaw + sway * 0.6, up, sway];
};
const stopW = (f: number) => clamp01((f - HIT) / 3);
const shockW = (f: number) => tween(f, [[HIT - 1, 0], [HIT + 1, 1], [HIT + 9, 0.65], [HIT + 24, 0.1]]);
const placed = (f: number) => ({
  spec: RANGER, t: f / 30, look: lookAt(f), age: AGE.y1977 - 0.02, position: posAt(f), rotationY: rotAt(f),
  pose: [{ pose: "walk", t: Math.min(f, HIT) / 30 }, { pose: "stand", w: stopW(f) }, { pose: SHOCK_POSE, w: shockW(f) }] as never,
});
const hatTop = (f: number): V3 => { const p = personPoint(placed(f), "head", [0, DIM.headC + 0.47, 0]); return [p.x, p.y, p.z]; };
const HIT_PT = hatTop(HIT);
const BOLT_TOP: V3 = [HIT_PT[0] - 5, HIT_PT[1] + 130, HIT_PT[2] - 50];
const P_HIT = posAt(HIT);
const CAM0: V3 = [P_HIT[0] + 1.4, P_HIT[1] + 1.55, P_HIT[2] + 7.2];
const CAM1: V3 = [P_HIT[0] + 1.0, P_HIT[1] + 1.5, P_HIT[2] + 5.6];
const LOOK0: V3 = [P_HIT[0] - 0.2, P_HIT[1] + 2.0, P_HIT[2] - 2];
const LOOK1: V3 = [P_HIT[0] - 0.15, P_HIT[1] + 1.75, P_HIT[2] - 1];

const shot8: Shot = {
  id: "8-trail", from: S0, to: S1, xfade: 10, bloom: 0.6,
  cam: [
    { f: S0, pos: CAM0, look: LOOK0, fov: 40 },
    { f: S0 + 2, dur: S1 - S0 - 2, pos: CAM1, look: LOOK1, fov: 40 },
  ],
  kicks: strikeKick(HIT, 0.55),
  dof: { blur: 5, focus: (f) => { const p = posAt(f); return [p[0], p[1] + 1.4, p[2]]; } },
  scene: ({ f, cam }) => {
    setClock(f, 0.8, 0.7);
    const e = strikeEnv(f, HIT);
    const p = placed(f);
    const head = personPoint(p, "head", [0, DIM.headC, 0]);
    const since = f - HIT;
    return (<>
      <StormSky tint={TINT} cover={0.8} flash={[{ dir: sub(BOLT_TOP, cam.pos), amount: e }]} fog={[120, 5000]} />
      <BlueRidge center={[0, P_HIT[1] + 1.6, 0]} tint={TINT} near={1300} base={P_HIT[1] - 420} crest={[-6, 0.4]} flash={e * 0.5} flashAt={HIT_PT} />
      <StormLights tint={TINT} target={P_HIT} shadowSize={14} keyScale={0.7} fillScale={1.3} flash={e * 0.4} flashDir={[0.15, 1, -0.3]} />
      <TrailSet tint={TINT} flash={e * 0.5} flashAt={HIT_PT} />
      <Person {...p} expr2={exprTrack(FACE, f - S0)} faceFx={{ soot: 0.6 * clamp01(since / 3) }}
        scorch={SCORCH.y1976 + clamp01((since + 1) / 4)} scorchHot={since >= 0 ? Math.exp(-since / 8) : 0} catchlight={0.6} fill={0.9} />
      <Bolt from={BOLT_TOP} to={HIT_PT} at={HIT} seed={23} light={10} lightAt={[HIT_PT[0] + 0.7, HIT_PT[1] + 1.4, HIT_PT[2] + 1.2]}
        width={2.4} worldWidth={0.01} glow={20} branches={4} over />
      <Sparks position={HIT_PT} start={HIT} count={60} speed={3} life={0.6} />
      <Smoke position={[head.x, head.y + 0.25, head.z]} start={HIT} duration={1.6} life={1.7} count={28} spread={0.25} rise={0.55}
        size={[0.07, 0.4]} glow={0.12} opacity={0.6} wind={[0.06, 0, 0.02]} />
      <Rain tint={TINT} amount={0.24} flash={e * 0.5} />
    </>);
  },
};

export function shots8(): Shot[] {
  return [shot8];
}
