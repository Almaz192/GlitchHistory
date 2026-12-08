// GH04 shot 10a (agent A): "They say lightning never strikes the same place twice," — a sunset thunderstorm over the
// Blue Ridge seen from the porch of an old log cabin on the overlook ledge. The old ranger (all 7 scorch marks on his
// hat) stands at the porch corner, hands on hips, back to the rail; one big bolt cracks down in the far valley behind
// him; he doesn't even turn around, just glances toward it, calm -> smug. Slow push-in. A hanging lantern lights him.
import React from "react";
import { Shot, tween, V3 } from "../../engine";
import { Person, personPoint } from "../../cast3d/Person";
import { DIM } from "../../cast3d/rig";
import { exprTrack } from "../../cast3d/face2";
import { setClock } from "../../world/util";
import { BlueRidge, Bolt, Rain, RainCurtain, StormLights, StormSky, strikeEnv, strikeKick } from "../../world/storm";
import { Overlook, overlookGround } from "../../world/storm/overlook";
import { LogPorch } from "../../world/storm/porch";
import { PROUD_POSE, RANGER, SCORCH } from "./cast";
import { SEG, W } from "./timeline";

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const TINT = "sunset" as const;

const S0 = SEG.storm, S1 = SEG.hats, BOLT = W.twice - 14;
const FLOOR_Y = 0.62;
const PORCH_AT: V3 = [1.2, FLOOR_Y, -2.2];             // front-right corner of the porch (floor top)
const MAN: V3 = [PORCH_AT[0] + 0.22, FLOOR_Y, PORCH_AT[2] + 0.42];
const ROT = -22;                                       // facing the camera, a little toward screen-left (the storm side)
const B = { from: [-600, 1050, -3500] as V3, to: [-460, -240, -2300] as V3 };

/** a knowing lopsided smirk, one brow up */
const SMIRK = { lidT: 0.3, lidB: 0.16, lidBC: 0.6, browY: 0.04, browArch: 0.65, asymBrow: 0.14, mouthC: 0.9, mouthW: 1.0, mouthTilt: 0.16, mouthX: 0.04, blush: 0.45 };
const FACE: Parameters<typeof exprTrack>[0] = [
  [0, "calm"], [BOLT - S0 + 3, "suspicious", 6], [W.twice - S0 - 10, SMIRK, 10],
];
/** head: looking out calmly, a sideways glance toward the bolt (his right), then back to us */
const lookAt = (f: number): [number, number, number] => {
  const yaw = tween(f, [[S0, 8], [BOLT + 2, 8], [BOLT + 9, -30], [W.twice - 12, -26], [W.twice, 4]]);
  const up = tween(f, [[S0, 3], [BOLT + 9, 6], [W.twice, -2]]);
  const roll = tween(f, [[W.twice - 6, 0], [W.twice + 6, 5]]);
  return [yaw, up, roll];
};
const placed = (f: number) => ({
  spec: RANGER, t: f / 30, look: lookAt(f), age: 0.55, position: MAN, rotationY: ROT,
  pose: ["stand", { pose: PROUD_POSE, w: 1 }] as never,
});
const CAM0: V3 = [MAN[0] - 0.12, FLOOR_Y + 1.5, PORCH_AT[2] + 3.35];
const CAM1: V3 = [MAN[0] - 0.06, FLOOR_Y + 1.48, PORCH_AT[2] + 2.9];
const LOOK0: V3 = [MAN[0] - 2.1, FLOOR_Y + 1.1, PORCH_AT[2] - 30];
const LOOK1: V3 = [MAN[0] - 1.9, FLOOR_Y + 1.15, PORCH_AT[2] - 30];

const shot10a: Shot = {
  id: "10a-storm", from: S0, to: S1, xfade: 12, bloom: 0.7,
  cam: [
    { f: S0, pos: CAM0, look: LOOK0, fov: 50 },
    { f: S0 + 2, dur: S1 - S0 - 2, pos: CAM1, look: LOOK1, fov: 50 },
  ],
  kicks: strikeKick(BOLT, 0.25),
  dof: { blur: 4, focus: () => [MAN[0], MAN[1] + 1.5, MAN[2]] },
  scene: ({ f, cam }) => {
    setClock(f, 0.6, 0.5);
    const e = strikeEnv(f, BOLT);
    const p = placed(f);
    void personPoint; void DIM;
    return (<>
      <StormSky tint={TINT} cover={0.66} flash={[{ dir: sub(B.from, cam.pos), amount: e * 0.25 }]} fog={[150, 6000]} />
      <BlueRidge center={[0, 1.6, 0]} tint={TINT} near={900} base={-400} crest={[-11, 0.4]} fogY={-330} haze={7000} flash={e * 0.8} flashAt={B.to} />
      <StormLights tint={TINT} target={MAN} shadowSize={8} keyScale={1} fillScale={1.25} flash={e * 0.35} flashDir={[-0.2, 0.5, -1]} />
      <Overlook tint={TINT} wall={false} fog={[-375, 45]} flash={e * 0.6} flashAt={B.to} />
      <LogPorch position={PORCH_AT} groundAt={overlookGround} f={f} window={0.6} />
      <RainCurtain position={[1500, -380, -4600]} width={1500} height={2100} tint={TINT} opacity={0.3} flash={e * 0.4} seed={3} />
      <RainCurtain position={[-900 + (f - S0) * 0.8, -380, -3300]} width={900} height={1600} tint={TINT} opacity={0.22} flash={e * 0.4} seed={7} />
      <Bolt {...B} at={BOLT} seed={8} branches={6} light={0} width={3} glow={26} />
      <Person {...p} expr2={exprTrack(FACE, f - S0)} scorch={SCORCH.museum} catchlight={0.6} fill={1.0} fillColor="#e6eef8" />
      <Rain tint={TINT} amount={0.3} area={{ center: [PORCH_AT[0] - 1, 3, PORCH_AT[2] - 6.5], size: [7, 4.5, 4] }} count={5000} flash={e * 0.4} />
    </>);
  },
};

export function shots10(): Shot[] {
  return [shot10a];
}
