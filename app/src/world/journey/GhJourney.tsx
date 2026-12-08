// GhJourney: test composition for the video-02 journey worlds (not part of the video). Capsules stand in for the cast.
//     0-150   newspapers over the Paris roofs (Aug 1911): rise through the flock, one sheet settles on the lens
//   150-240   prison corridor: a guard slams the cell door, the peephole cover swings
//   240-330   interrogation room: slow arc around the desk under the lamp
//   330-510   Alps 1913: the train comes out of the tunnel onto the viaduct, the camera rides along it
//   510-750   Florence 1913: over the roofs, through the hotel window to the bed; the silk comes off; knocks at the door
//   750-990   time flight: up from the viaduct, north along the valley, 1913 -> 1516, down to Leonardo's party
//   990-1110  the cell door opens into the light (the release)
//  1110-1170  extra: the viaduct from the side, train crossing (wide)
// Test-only inputProps: { jdbg: { snow: <snow line m> } } overrides the Alps snow line.
import React from "react";
import { orbit } from "../../engine/camera";
import { Shots } from "../../engine/Stage";
import type { Shot } from "../../engine/Stage";
import { AlpsWorld, eraGrade, eraMood } from "./alps";
import { railData, roadAt } from "./alpsTerrain";
import { HOTEL, HotelRoom } from "./florence";
import { InterrogationRoom, INTERRO } from "./interrogation";
import { JBLOOM, JGRADES, JMOODS, knockAt, sramp, V3 } from "./kit";
import { FlyingNewspapers, HeroNewspaper } from "./newspapers";
import { ParisRoofs } from "./paris";
import { splineCam, trainCam } from "./paths";
import { PrisonCell, PrisonCorridor, PRISON } from "./prison";
import { Stand } from "./placeholders";

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

// ---------------------------------------------------------------- 1. newspapers
const HERO_REST: V3 = [0, 34.6, 1.9];
const heroPose = (f: number): { at: V3; rot: V3 } => {
  const keys: [number, V3][] = [[0, [-15, 44, -16]], [50, [-8, 39.5, -7]], [90, [-2.2, 35.8, -0.6]], [118, HERO_REST]];
  let i = 0;
  while (i < keys.length - 2 && f >= keys[i + 1][0]) i++;
  const [fa, a] = keys[i], [fb, b] = keys[i + 1], u = Math.min(1, Math.max(0, (f - fa) / (fb - fa)));
  const at: V3 = f >= 118 ? HERO_REST : [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)];
  const t = f / 30, k = sramp(f, 60, 118);
  const rot: V3 = [lerp(Math.sin(t * 4.1) * 1.3 + 0.4, -0.06, k), lerp(t * 2.4, 0.04, k), lerp(Math.cos(t * 3.3) * 0.9, 0.03, k)];
  return { at, rot };
};
const news: Shot = {
  id: "j-news", from: 0, to: 150, ink: false, look: "golden", bloom: JBLOOM.paris, grade: JGRADES.paris,
  cam: splineCam({ pos: [[-4, 27, 34], [-2, 31, 18], [0, 34.4, 6.5], [0, 34.62, 3.35]], look: [[0, 38, -15], [0, 36.5, -8], [0, 34.8, -2], HERO_REST], f0: 0, f1: 140, fov: [[0, 50], [140, 38]] }),
  dof: { blur: (f) => 7 * sramp(f, 100, 140), focus: HERO_REST },
  scene: ({ f, cam }) => {
    const h = heroPose(f);
    return (
      <>
        <ParisRoofs />
        <FlyingNewspapers center={[0, 37, -14]} size={[46, 10, 30]} wind={[2.6, 0.25, 0.7]} count={60} keepOut={[{ at: cam.pos, r: 1.4 }, { at: h.at, r: 0.9 }]} />
        <HeroNewspaper at={h.at} rot={h.rot} variant={0} flutter={lerp(1, 0.25, sramp(f, 100, 140))} />
      </>
    );
  },
};

// ---------------------------------------------------------------- 2. prison corridor: the door slams
const SLAM = 184;
const doorOpen = (f: number) => {
  const close = 1 - sramp(f, 162, SLAM);
  return f < SLAM ? close : Math.max(0, Math.sin((f - SLAM) * 0.9) * 0.012 * Math.exp(-(f - SLAM) * 0.25));
};
const corridor: Shot = {
  id: "j-door", from: 150, to: 240, ink: false, look: "night", bloom: JBLOOM.corridor, grade: JGRADES.corridor,
  cam: [{ f: 150, pos: [0.85, 1.05, -2.5], look: [-1.3, 1.15, -6.1], fov: 46, push: 0.12 }],
  kicks: [[SLAM, 2.6]],
  dof: { blur: 5, focus: [-1.4, 1.1, -6] },
  scene: ({ f }) => (
    <>
      <PrisonCorridor door={doorOpen(f)} peep={sramp(f, 205, 216)} shake={f >= SLAM && f < SLAM + 6 ? ((f - SLAM) % 2 ? -1 : 1) * (1 - (f - SLAM) / 6) : 0} />
      <Stand at={[-0.62, 0, -7.05]} rot={-Math.PI / 2} head="#c99a6e" body="#2e3a52" legs="#22283a" hat="kepi" hatCol="#1e2638" />
    </>
  ),
};

// ---------------------------------------------------------------- 3. interrogation room
const ic: V3 = [0, 0.95, -0.35];
const interro: Shot = {
  id: "j-interro", from: 240, to: 330, ink: false, look: "night", bloom: JBLOOM.lamp, grade: JGRADES.lamp,
  cam: [{ f: 240, pos: orbit(ic, 2.15, 0.5, 40, 78, 240, 330), look: ic, fov: 42 }],
  dof: { blur: 6, focus: ic },
  scene: () => (
    <>
      <InterrogationRoom lamp={1} />
      <Stand at={[INTERRO.seats[0][0], 0, INTERRO.seats[0][2]]} rot={0} sit head="#b5875a" body="#3a4050" legs="#2a2e38" />
      <Stand at={[INTERRO.seats[1][0], 0, INTERRO.seats[1][2]]} rot={Math.PI} sit head="#e0b88c" body="#5a4a3a" legs="#3a3028" />
    </>
  ),
};

// ---------------------------------------------------------------- 4. the train over the viaduct
const trainS = (f: number) => railData().sA + 6 + (f - 330) * 0.42;
const train: Shot = {
  id: "j-train", from: 330, to: 510, ink: false, look: "day", bloom: JBLOOM.alps, grade: JGRADES.alps,
  cam: trainCam({ sAt: trainS, f0: 330, f1: 510, back: [-34, 8], side: [40, 20], up: [4, 8], lookBack: [2, 9], fov: [48, 44] }),
  scene: ({ cam }) => <AlpsWorld era={0} train={{ sAt: trainS }} shadowTarget={cam.look} />,
};

// ---------------------------------------------------------------- 5. Florence: through the window, the silk, the knock
const W = HOTEL.windowCentre, PNT = HOTEL.painting;
const KNOCKS = [722, 730, 738];
const hotel: Shot = {
  id: "j-hotel", from: 510, to: 750, ink: false, look: "golden", bloom: JBLOOM.florence, grade: JGRADES.florence,
  cam: [
    ...splineCam({
      pos: [[-38, 22, 150], [-14, 12, 64], [W[0], 3.0, 14], [W[0], 1.95, 3.4], [0.5, 1.62, 0.9]],
      look: [[-70, 30, 300], [-30, 4, 150], [W[0], 1.6, 0], [0.5, 1.0, -0.6], [PNT[0], PNT[1], PNT[2] + 0.05]],
      f0: 510, f1: 650, fov: [[510, 46], [650, 40]],
    }),
    { f: 712, dur: 26, pos: [0.25, 1.6, 0.75], look: [-2.3, 1.05, HOTEL.door.z], fov: 42 },
  ],
  dof: { blur: (f) => 6 * sramp(f, 610, 650), focus: (f) => (f < 712 ? PNT : [-2.3, 1.0, HOTEL.door.z]) },
  scene: ({ f }) => (
    <>
      <HotelRoom silk={sramp(f, 652, 712)} knock={knockAt(f, KNOCKS)} feet={sramp(f, 712, 724)} />
      <Stand at={[-0.62, 0, -0.85]} rot={Math.PI / 2} head="#e0b88c" body="#e8e4da" legs="#3a3a40" />
    </>
  ),
};

// ---------------------------------------------------------------- 6. the time flight 1913 -> 1516
const era = (f: number) => sramp(f, 792, 905);
const flightTrain = (f: number) => railData().sA + 30 + (f - 750) * 0.42;
const partyS = (f: number) => 560 + (f - 750) * 0.045;
const makeFlight = (): Shot => {
const PE = roadAt(partyS(990)), PT = PE.t, PR: V3 = [-PT[2], 0, PT[0]];
return {
  id: "j-flight", from: 750, to: 990, ink: false, look: "golden", bloom: (f) => lerp(JBLOOM.alps, JBLOOM.renaissance, era(f)),
  grade: (f) => eraGrade(era(f)),
  cam: splineCam({
    pos: [[95, 128, 60], [10, 1250, 420], [-300, 2050, -420], [PE.p[0] - PT[0] * 180 - PR[0] * 90, PE.p[1] + 160, PE.p[2] - PT[2] * 180 - PR[2] * 90], [PE.p[0] - PT[0] * 21 + PR[0] * 1.6, PE.p[1] + 3.4, PE.p[2] - PT[2] * 21 + PR[2] * 1.6]],
    look: [[0, 72, -10], [-650, 650, -500], [-420, 250, -1500], [PE.p[0] + PT[0] * 60, PE.p[1], PE.p[2] + PT[2] * 60], [PE.p[0] + PT[0] * 40, PE.p[1] + 1.2, PE.p[2] + PT[2] * 40]],
    f0: 750, f1: 985, fov: [[750, 46], [850, 52], [935, 48], [985, 40]],
  }),
  dof: { blur: (f) => 4 * sramp(f, 950, 985), focus: (f) => roadAt(partyS(f) - 5.6).p },
  scene: ({ f }) => {
    const e = era(f), s = partyS(f);
    return <AlpsWorld era={e} mood={eraMood(e)} train={e < 0.999 ? { sAt: flightTrain, steam: 1 - e } : null} party={{ s, walk: s - 560 }} cloudDrift={[e * 500, 0, -e * 300]} />;
  },
};
};

// ---------------------------------------------------------------- 7. the release
const release: Shot = {
  id: "j-release", from: 990, to: 1110, ink: false, look: "golden", bloom: (f) => lerp(JBLOOM.cell, JBLOOM.release, sramp(f, 1010, 1060)),
  grade: (f) => ({ from: JGRADES.cell, to: JGRADES.release, t: sramp(f, 1010, 1060) }),
  cam: [{ f: 990, pos: [-0.35, 0.95, -1.7], look: [PRISON.cellDoor[0], 1.15, 2.4], fov: 48, push: 0.07 }],
  dof: { blur: 3, focus: [-0.12, 1.3, 1.45] },
  scene: ({ f }) => (
    <>
      <PrisonCell open={sramp(f, 1012, 1064)} mood={JMOODS.release} />
      <Stand at={[-0.12, 0, 1.45]} rot={0} head="#d9b48a" body="#6a6a62" legs="#4a4a44" />
    </>
  ),
};

// ---------------------------------------------------------------- 8. extra: the viaduct from the side (wide), train on it
const vistaS = (f: number) => railData().sA + 20 + (f - 1110) * 0.42;
const vista: Shot = {
  id: "j-vista", from: 1110, to: 1170, ink: false, look: "day", bloom: JBLOOM.alps, grade: JGRADES.alps,
  cam: [{ f: 1110, pos: [170, 235, 330], look: [-5, 55, -10], fov: 40, push: 0.05 }],
  scene: () => <AlpsWorld era={0} train={{ sAt: vistaS }} shadowTarget={[0, 60, 0]} />,
};

// built on first use (the flight path reads the terrain: no heavy work at import time for other compositions)
let SHOTS: Shot[] | null = null;
export const GH_JOURNEY_FRAMES = 1170;
export const GhJourney: React.FC = () => {
  SHOTS ??= [news, corridor, interro, train, hotel, makeFlight(), release, vista];
  return <Shots shots={SHOTS} />;
};
