// GH04 shots 1a + 1b (agent A): the hook.
// 1a "Your odds of being struck by lightning are about one in fifteen thousand," — a summer thunderstorm over the Blue
//    Ridge seen from an overlook: storm deck, rain walking across the valley, a far bolt early, a big one on "fifteen";
//    slow push out over the stone wall. The top ~25 % stays calm sky (the "1 in 15,000" title is an overlay).
// 1b "and one man was hit seven times." — the ranger at the overlook wall (1970s, 5 scorch marks) hears thunder,
//    looks up: calm -> "not again?!" (annoyed); on "seven" the bolt hits his hat: sparks, smoke from under the hat,
//    the 6th scorch mark burns in, he jolts and goes dazed with soot on his face.
import React from "react";
import { Shot, tween, V3 } from "../../engine";
import { Person, personPoint } from "../../cast3d/Person";
import { DIM } from "../../cast3d/rig";
import { exprTrack } from "../../cast3d/face2";
import { setClock } from "../../world/util";
import { BlueRidge, Bolt, PALETTES, Rain, RainCurtain, Smoke, Sparks, StormLights, StormSky, strikeEnv, strikeKick } from "../../world/storm";
import type { StormPalette } from "../../world/storm";
import { Overlook, overlookGround, WALL_Z } from "../../world/storm/overlook";
import { RANGER, SHOCK_POSE } from "./cast";
import { SEG, W } from "./timeline";

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** the hook's storm: the day palette pushed darker and moodier (near-black deck, a pale band low on the horizon) */
const TINT: StormPalette = {
  ...PALETTES.day,
  zen: "#151a24", hor: "#64717f", haze: "#5f6d7e", cloudDark: "#10141c", cloudLit: "#8a97a8", cloudMid: "#29313d",
  glow: "#ffe6c4", glowI: 0.35, glowDir: [0.28, 0.07, -0.96],
  ridgeNear: "#22383a", ridgeFar: "#5e7189", forest: "#2c4530", valleyFog: "#6f7d8e",
  light: "#dce3ee", lightI: 1.25, hemiSky: "#8f9cb1", hemiGround: "#3a4034", hemiI: 1.0, rain: "#9eabbb",
};

// ---------------------------------------------------------------- 1a: the storm over the mountains
const A0 = SEG.hook, A1 = SEG.oneMan;
const FAR_BOLT = A0 + 7, BIG_BOLT = W.fifteen;
const B1 = { from: [760, 1500, -4300] as V3, to: [500, -245, -3000] as V3 };
const B2 = { from: [-260, 1250, -2600] as V3, to: [-120, -215, -1500] as V3 };

const shot1a: Shot = {
  id: "1a-storm", from: A0, to: A1, bloom: 0.65,
  cam: [
    // from behind the overlook's stone wall (foreground, stays in frame), a slow push toward it
    { f: A0, pos: [0.55, 1.45, -2.4], look: [-0.6, -34, -400], fov: 50 },
    { f: A0 + 2, dur: A1 - A0 - 2, pos: [0.4, 1.56, -2.95], look: [-0.7, -40, -400], fov: 50 },
  ],
  kicks: strikeKick(BIG_BOLT, 0.35),
  scene: ({ f, cam }) => {
    setClock(f, 0.7, 0.6);
    const e1 = strikeEnv(f, FAR_BOLT) * 0.55, e2 = strikeEnv(f, BIG_BOLT), e = Math.max(e1, e2);
    return (<>
      <StormSky tint={TINT} cover={0.72} flash={[{ dir: sub(B1.from, cam.pos), amount: e1 }, { dir: sub(B2.from, cam.pos), amount: e2 * 1.1 }]} fog={[150, 6000]} />
      <BlueRidge center={[0, 1.6, 0]} tint={TINT} near={900} base={-400} crest={[-11, 0.4]} fogY={-330} haze={7000} flash={e * 0.9} flashAt={e2 > e1 ? B2.to : B1.to} />
      <StormLights tint={TINT} target={[0, 0, 0]} shadowSize={30} flash={e * 0.6} flashDir={[-0.3, 0.6, -1]} />
      <Overlook tint={TINT} fog={[-375, 45]} flash={e} flashAt={e2 > e1 ? B2.to : B1.to} />
      {/* rain walking across the valley */}
      <RainCurtain position={[-760 + (f - A0) * 5, -380, -2600]} width={800} height={1500} tint={TINT} opacity={0.34} flash={e * 0.4} seed={2} />
      <RainCurtain position={[300 + (f - A0) * 7, -380, -5200]} width={1500} height={2300} tint={TINT} opacity={0.3} flash={e * 0.4} seed={5} />
      <Bolt {...B1} at={FAR_BOLT} seed={11} branches={3} light={0} width={2} glow={18} intensity={0.75} />
      <Bolt {...B2} at={BIG_BOLT} seed={4} branches={7} light={0} width={3.4} glow={44} />
      <Rain tint={TINT} amount={0.2} flash={e * 0.5} />
    </>);
  },
};

// ---------------------------------------------------------------- 1b: "and one man was hit seven times"
const B0 = SEG.oneMan, B9 = SEG.tower, HIT = W.seven1;
const MAN: V3 = [0.2, overlookGround(0.2, WALL_Z + 1.3), WALL_Z + 1.3];
const ROT = 22;
const AGE = 0.45;
/** face: calm -> hears thunder, looks up -> "not again?!" -> shocked flash -> dazed */
const FACE: Parameters<typeof exprTrack>[0] = [
  [0, "calm"], [10, "suspicious", 8], [20, "annoyed", 7], [HIT - B0, "shocked", 2], [HIT - B0 + 5, "dazed", 8],
];
const lookAt = (f: number): [number, number, number] => {
  const up = tween(f, [[B0 + 6, 0], [B0 + 18, 30], [HIT, 33], [HIT + 3, 14], [HIT + 14, 8]]);
  const yaw = tween(f, [[B0 + 6, 6], [B0 + 18, -8], [HIT, -10], [HIT + 6, 4]]);
  const sway = f > HIT + 4 ? 7 * Math.sin((f - HIT) * 0.18) * clamp01((f - HIT - 4) / 10) : 0;
  return [yaw + sway * 0.6, up, sway];
};
const shockW = (f: number) => tween(f, [[HIT - 1, 0], [HIT + 1, 1], [HIT + 8, 0.6], [HIT + 22, 0]]);
const placed = (f: number) => ({ spec: RANGER, pose: ["stand", { pose: SHOCK_POSE, w: shockW(f) }] as never, t: f / 30, look: lookAt(f), age: AGE, position: MAN, rotationY: ROT });
const hatTop = (f: number): V3 => { const p = personPoint(placed(f), "head", [0, DIM.headC + 0.47, 0]); return [p.x, p.y, p.z]; };
const HIT_PT = hatTop(HIT);
const BOLT_TOP: V3 = [HIT_PT[0] + 9, HIT_PT[1] + 95, HIT_PT[2] - 30];

const shot1b: Shot = {
  id: "1b-hit", from: B0, to: B9, xfade: 10, bloom: 0.6,
  cam: [
    { f: B0, pos: [MAN[0] + 0.55, MAN[1] + 1.05, MAN[2] + 3.6], look: [MAN[0] - 0.05, MAN[1] + 1.38, MAN[2]], fov: 34, push: 0.22 },
    { f: HIT - 4, dur: 30, pos: [MAN[0] + 0.45, MAN[1] + 1.15, MAN[2] + 2.75], look: [MAN[0] - 0.05, MAN[1] + 1.42, MAN[2]], fov: 34 },
  ],
  kicks: strikeKick(HIT, 0.7),
  dof: { blur: 9, focus: () => [MAN[0], MAN[1] + 1.45, MAN[2]] },
  scene: ({ f, cam }) => {
    setClock(f, 0.7, 0.6);
    const e = strikeEnv(f, HIT);
    const p = placed(f);
    const head = personPoint(p, "head", [0, DIM.headC, 0]);
    const since = f - HIT;
    return (<>
      <StormSky tint={TINT} cover={0.75} flash={[{ dir: sub(BOLT_TOP, cam.pos), amount: e }]} fog={[150, 6000]} />
      <BlueRidge center={[0, 1.6, 0]} tint={TINT} near={900} base={-400} crest={[-11, 0.4]} flash={e * 0.5} flashAt={[0, -200, -1500]} />
      <StormLights tint={TINT} target={MAN} shadowSize={8} keyScale={1.15} fillScale={1.15} flash={e * 0.35} flashDir={[0.1, 1, 0.3]} />
      <Overlook tint={TINT} flash={e * 0.4} flashAt={MAN} />
      <RainCurtain position={[-1300, -380, -3400]} width={1100} height={1700} tint={TINT} opacity={0.3} flash={e * 0.4} seed={2} />
      <Person {...p} expr2={exprTrack(FACE, f - B0)} faceFx={{ soot: 0.55 * clamp01(since / 3) }}
        scorch={5 + clamp01((since + 1) / 4)} scorchHot={since >= 0 ? Math.exp(-since / 8) : 0} catchlight={0.6} fill={0.9} />
      <Bolt from={BOLT_TOP} to={HIT_PT} at={HIT} seed={21} light={7} lightAt={[MAN[0] + 0.8, MAN[1] + 2.6, MAN[2] + 1.6]} width={2.4} worldWidth={0.007} glow={18} branches={3} over />
      <Sparks position={HIT_PT} start={HIT} count={70} speed={3.2} life={0.6} />
      <Smoke position={[head.x, head.y + 0.25, head.z]} start={HIT} duration={2.2} life={1.8} count={30} spread={0.25} rise={0.55} size={[0.07, 0.42]} glow={0.12} opacity={0.62} wind={[0.05, 0, 0.02]} />
      <Rain tint={TINT} amount={0.22} flash={e * 0.5} />
    </>);
  },
};

export function shots1(): Shot[] {
  return [shot1a, shot1b];
}
