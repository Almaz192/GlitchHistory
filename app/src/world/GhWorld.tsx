// GhWorld: test composition for the Onoda worlds (not part of the video). Capsules stand in for the cast.
//   0-240    shot 1: high glide over the morning sea + canopy dive to the soldier in deep shade
//   240-390  shot 2: moonlit beach, slow orbit around two figures, lantern on the crates
//   390-690  shot 3: campfire glade, full 360 orbit; night -> dusk (village path in the gap) -> day -> rain -> night in the rain -> dry
//   690-930  shot 5: night glade with the lamp, rise straight up through the canopy to the night island
//   930-990  extra: the beach from the waterline (jungle edge, palms, boat, lantern)
import React from "react";
import { cameraAt, tween } from "../engine/camera";
import { Shots } from "../engine/Stage";
import type { Shot } from "../engine/Stage";
import { BEACH, NightBeach } from "./beach";
import { CAMP, campGrade, CampfireClearing } from "./campfire";
import { IslandWorld } from "./IslandWorld";
import { ISLAND, ISLAND_SPOT } from "./island";
import { JungleCanopy, JungleFloor, JungleOpts } from "./jungle";
import { blendMood, MOODS, moodGrade, MOOD_BLOOM } from "./moods";
import { LAMP_CLEARING, lampGrade, NightJungleClearing } from "./nightClearing";
import { diveCam, diveMix, orbitCam, riseCam } from "./paths";
import { V3 } from "./util";

const S = ISLAND_SPOT;
const W = (x: number, y: number, z: number): V3 => [S[0] + x, S[1] + y, S[2] + z];
/** the shot-1 patch: closed understory, a chimney at local (0, 2.6) for the dive, the soldier's spot kept free, sun holes
 *  (light shafts) behind him as seen from the chimney */
export const DIVE_JUNGLE: JungleOpts = { center: S, radius: 44, seed: 3, gap: 2.4, gapAt: [0, 2.6], keep: [[0, -0.2, 1.6]], holes: [[-3, -9], [2.5, -13], [-7, -16], [6, -7], [-11, -5], [9, 4]] };
/** world points of the dive: chimney ground, where the soldier stands, his eyes */
export const DIVE = { chimney: W(0, 0, 2.6), soldier: W(0, 0, -0.2), eyes: W(0, 1.42, -0.2) };

/** placeholder person: capsule body + round head (the real cast lives in src/cast3d) */
export const Dummy: React.FC<{ at: V3; head?: string; body?: string; rot?: number; scale?: number }> = ({ at, head = "#e0b23a", body = "#6b6a45", rot = 0, scale = 1 }) => (
  <group position={at} rotation={[0, rot, 0]} scale={scale}>
    <mesh position={[0, 0.62, 0]} castShadow receiveShadow><capsuleGeometry args={[0.24, 0.62, 6, 16]} /><meshStandardMaterial color={body} roughness={0.85} /></mesh>
    <mesh position={[0, 1.38, 0]} castShadow receiveShadow><sphereGeometry args={[0.3, 32, 20]} /><meshStandardMaterial color={head} roughness={0.6} /></mesh>
  </group>
);

// ---------------------------------------------------------------- shot 1: glide + dive
const AX = [Math.cos(ISLAND.rot), Math.sin(ISLAND.rot)];   // the island's long axis: approach along it so it fits 9:16
const DIVE_KEYS = diveCam({ ground: DIVE.chimney, subject: DIVE.eyes, f0: 0, f1: 195, f2: 240, start: W(-AX[0] * 700, 420, -AX[1] * 700), islandLook: W(AX[0] * 160, -25, AX[1] * 160) });
const diveK = (f: number) => diveMix(cameraAt(DIVE_KEYS, f).pos[1], S[1]);
const dive: Shot = {
  id: "dive", from: 0, to: 240, ink: false, look: "golden", cam: DIVE_KEYS, bloom: MOOD_BLOOM.morning,
  grade: (f) => moodGrade({ from: "morning", to: "shade", t: diveK(f) }),
  dof: { blur: (f) => 9 * diveK(f), focus: DIVE.eyes },
  scene: ({ f }) => {
    const k = diveK(f);
    return (
      <>
        <IslandWorld mood={blendMood(MOODS.morning, MOODS.shade, k)} />
        <JungleCanopy {...DIVE_JUNGLE} />
        <JungleFloor {...DIVE_JUNGLE} shafts={k} />
        <Dummy at={DIVE.soldier} />
      </>
    );
  },
};

// ---------------------------------------------------------------- shot 2: night beach
const B0 = 240;
const st = BEACH.stand;
const beach: Shot = {
  id: "beach", from: B0, to: B0 + 150, ink: false, look: "night", grade: moodGrade("moon"), bloom: MOOD_BLOOM.moon,
  cam: orbitCam({ center: st, radius: 5.4, height: 1.9, lookH: 1.25, a0: -22, a1: 14, f0: B0, f1: B0 + 150, ease: true }),
  dof: { blur: 6, focus: [st[0], st[1] + 1.2, st[2]] },
  scene: () => (
    <>
      <NightBeach />
      <Dummy at={[st[0] - 0.6, st[1], st[2]]} rot={Math.PI / 2} />
      <Dummy at={[st[0] + 0.65, st[1], st[2] - 0.1]} rot={-Math.PI / 2} head="#3d74d6" body="#4d5560" />
    </>
  ),
};

// ---------------------------------------------------------------- shot 3: campfire orbit, time + rain inside the shot
const C0 = 390;
const tod = (f: number) => tween(f - C0, [[0, 0], [50, 0], [100, 1], [158, 1], [185, 2], [240, 2], [275, 0]]);
const rain = (f: number) => tween(f - C0, [[0, 0], [190, 0], [212, 1], [280, 1], [298, 0]]);
const seat = (i: number, dy = -0.35): V3 => [CAMP.seats[i].at[0], CAMP.seats[i].at[1] + dy, CAMP.seats[i].at[2]];
const camp: Shot = {
  id: "camp", from: C0, to: C0 + 300, ink: false, look: "night", bloom: MOOD_BLOOM.campfire,
  cam: orbitCam({ center: CAMP.fire, radius: 2.9, height: 1.85, lookH: 0.5, a0: 102, a1: 462, f0: C0, f1: C0 + 300 }),
  grade: (f) => campGrade(tod(f), rain(f)),
  dof: { blur: 5, focus: [0, 0.7, 0] },
  scene: ({ f }) => (
    <>
      <CampfireClearing tod={tod(f)} rain={rain(f)} wind={0.3} />
      <Dummy at={seat(0)} rot={CAMP.seats[0].faceFire} />
      <Dummy at={seat(1)} rot={CAMP.seats[1].faceFire} head="#5fb04a" body="#5a6040" />
      <Dummy at={seat(2)} rot={CAMP.seats[2].faceFire} head="#e07aa0" body="#5a6040" />
    </>
  ),
};

// ---------------------------------------------------------------- shot 5: lamp glade + rise
const L0 = 690;
const LC = LAMP_CLEARING.center;
const RISE_KEYS = riseCam({ from: [LC[0] + 1.5, LC[1] + 1.7, LC[2] + 3.3], lookStart: [LC[0] - 0.2, LC[1] + 0.8, LC[2] - 0.8], column: LC, f0: L0, hold: 45, f1: L0 + 200, f2: L0 + 240 });
const lamp: Shot = {
  id: "lamp", from: L0, to: L0 + 240, ink: false, look: "night", bloom: MOOD_BLOOM.night, cam: RISE_KEYS,
  grade: (f) => lampGrade(cameraAt(RISE_KEYS, f).pos),
  dof: { blur: (f) => 7 * diveMix(cameraAt(RISE_KEYS, f).pos[1], LC[1], 8, 3), focus: [LC[0] - 0.2, LC[1] + 1.2, LC[2] - 0.6] },
  scene: () => (
    <>
      <NightJungleClearing />
      <Dummy at={[LC[0] - 0.6, LC[1], LC[2] - 1.5]} rot={0.5} />
      <Dummy at={[LC[0] + 0.95, LC[1], LC[2] + 0.6]} rot={Math.PI + 0.5} head="#7f9fd8" body="#3e3a36" />
    </>
  ),
};

// ---------------------------------------------------------------- extra: the beach seen from the waterline (jungle edge, boat, lantern)
const E0 = 930;
const beachLand: Shot = {
  id: "beach-land", from: E0, to: E0 + 60, ink: false, look: "night", grade: moodGrade("moon"), bloom: MOOD_BLOOM.moon,
  cam: [{ f: E0, pos: [st[0] + 2.2, st[1] + 1.2, st[2] - 7.5], look: [st[0] - 0.6, st[1] + 2.2, st[2] + 6], fov: 46, push: 0.15 }],
  scene: () => (
    <>
      <NightBeach />
      <Dummy at={[st[0] - 0.6, st[1], st[2]]} rot={Math.PI / 2} />
      <Dummy at={[st[0] + 0.65, st[1], st[2] - 0.1]} rot={-Math.PI / 2} head="#3d74d6" body="#4d5560" />
    </>
  ),
};

const SHOTS: Shot[] = [dive, beach, camp, lamp, beachLand];
export const GH_WORLD_FRAMES = 990;
export const GhWorld: React.FC = () => <Shots shots={SHOTS} />;
