// Gh04A: agent A's test composition. Default: shots 1a/1b (hook), 8 (trail), 10a (sunset storm) on their REAL frame
// ranges (black elsewhere). inputProps { kit: true }: the storm-kit sheet frames 0..KIT.length-1 (STORM_KIT.md).
import React from "react";
import * as THREE from "three";
import { getInputProps } from "remotion";
import { Shots, Shot } from "../../engine";
import { Person } from "../../cast3d/Person";
import { BlueRidge, Bolt, RainCurtain, Rain, Smoke, Sparks, StormCloud, StormLights, StormSky, strikeEnv, Tint } from "../../world/storm";
import { RANGER } from "./cast";
import { TOTAL } from "./timeline";
import { shots1 } from "./shots1_hook";
import { shots8 } from "./shots8_trail";
import { shots10 } from "./shots10_storm";

export const GH04A_FRAMES = TOTAL;

const Ground: React.FC<{ color?: string; y?: number }> = ({ color = "#4c5a3e", y = 0 }) => (
  <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, y, 0]} receiveShadow>
    <circleGeometry args={[120, 48]} /><meshStandardMaterial color={color} roughness={1} />
  </mesh>
);

// ---------------------------------------------------------------- kit sheet
const vista = (i: number, tint: Tint, at: number, extra?: (f: number) => React.ReactNode): Shot => ({
  id: `kit${i}`, from: i, to: i + 1, bloom: 0.6,
  cam: [{ f: i, pos: [0, 2, 0], look: [0, 40, -400], fov: 45 }],
  scene: ({ f }) => {
    const e = strikeEnv(f, at);
    return (<>
      <StormSky tint={tint} flash={[{ dir: [0.25, 0.35, -1], amount: e }]} />
      <BlueRidge center={[0, 2, 0]} tint={tint} flash={e * 0.8} flashAt={[900, -300, -3600]} />
      <RainCurtain position={[-1400, -420, -4200]} width={1500} height={1500} tint={tint} flash={e} />
      <Bolt from={[1400, 1700, -5200]} to={[900, -250, -3600]} at={at} seed={3 + i} light={0} />
      {extra?.(f)}
    </>);
  },
});
const near = (i: number, at: number): Shot => ({
  id: `kitn${i}`, from: i, to: i + 1, bloom: 0.6,
  cam: [{ f: i, pos: [0, 1.6, 9], look: [0, 3.2, 0], fov: 40 }],
  scene: ({ f }) => {
    const e = strikeEnv(f, at);
    return (<>
      <StormSky tint="day" flash={[{ dir: [0, 1, -0.4], amount: e }]} fog={[30, 900]} />
      <BlueRidge center={[0, 1.6, 0]} tint="day" />
      <StormLights tint="day" target={[0, 0, 0]} flash={e} />
      <Ground />
      <Bolt from={[6, 120, -60]} to={[0, 0, 0]} at={at} seed={7} light={30} />
      <Sparks position={[0, 0.05, 0]} start={at} count={70} />
      <Smoke position={[0, 0.05, 0]} start={at} duration={1.5} glow={1} />
      <Rain tint="day" flash={e} />
    </>);
  },
});
const hat = (i: number, scorch: number, fire = 0, hot = 0): Shot => ({
  id: `kith${i}`, from: i, to: i + 1, bloom: 0.4,
  cam: [{ f: i, pos: [0.9, 1.75, 2.2], look: [0, 1.45, 0], fov: 30 }],
  scene: ({ f }) => (<>
    <StormSky tint="day" fog={[30, 900]} />
    <BlueRidge center={[0, 1.6, 0]} tint="day" />
    <StormLights tint="day" target={[0, 1, 0]} keyScale={1.4} fillScale={1.3} />
    <Ground />
    <Person spec={RANGER} pose="stand" t={1.2} age={0.45} rotationY={18} expr2={fire ? "terrified" : "calm"} faceFx={fire ? { soot: 0.6 } : undefined}
      scorch={scorch} scorchHot={hot} hairFire={fire || undefined} fxFrame={f} />
  </>),
});
const rainClose: Shot = {
  id: "kitrain", from: 12, to: 13, bloom: 0.4,
  cam: [{ f: 12, pos: [0, 1.6, 6], look: [0, 1.4, 0], fov: 40 }],
  scene: ({ f }) => (<>
    <StormSky tint="dusk" fog={[20, 400]} />
    <BlueRidge center={[0, 1.6, 0]} tint="dusk" />
    <StormLights tint="dusk" />
    <Ground color="#38402e" />
    <Rain tint="dusk" />
    <StormCloud position={[30, 60, -160]} size={90} tint="dusk" f={f} />
  </>),
};
export const KIT: Shot[] = [
  vista(0, "day", -6),
  vista(1, "dusk", -5),
  vista(2, "sunset", -3, (f) => <StormCloud position={[-300, 380, -1600]} size={420} tint="sunset" f={f} rain={0.35} rainHeight={700} />),
  near(3, 4), near(4, 4), near(5, 2), near(6, -2),
  hat(7, 0), hat(8, 3), hat(9, 7, 0, 0), hat(10, 6.6, 0, 1), hat(11, 4, 1),
  rainClose,
];

const kitMode = () => !!(getInputProps() as { kit?: boolean }).kit;
export const Gh04A: React.FC = () => {
  if (kitMode()) return <Shots shots={KIT} background="#000" />;
  const shots = [...shots1(), ...shots8(), ...shots10()].map((s) => ({ ...s, smooth: s.smooth ?? 12 }));
  return <Shots shots={shots} background="#000" />;
};
void THREE;
