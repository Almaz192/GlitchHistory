// GhLouvre: test composition for the video-02 worlds (not part of the video). Capsules stand in for the cast.
//   0-150     salon 1911: crane from the skylight down the light shafts onto the Mona Lisa (1911 glass box)
//   150-420   the thief's way: painting -> service door -> back stairs -> the locked door's knob (lights cross-blend)
//   420-600   follow a man out of the passage through the side door into the sunny 1911 street (cart, car)
//   600-780   Morris column with WANTED posters, seasons summer -> autumn -> winter -> spring -> summer (posters age)
//   780-1080  street -> crane over the zinc roofs (Eiffel Tower far away) -> into the attic window -> the trunk
//   1080-1200 attic: trunk lid opens, false bottom lifts out, the cloth opens on the painting (morning -> dusk)
//   1200-1380 era time-lapse 1911 -> today: queue to the empty wall, salon hang pops away, glass case, crowd
//   1380-1470 the four empty hooks (painting gone)
//   1470-1650 2025 night gallery: red alarm beacons, dolly to the case, glass shatters
//   1650-1740 1911 queue: the line from the Grande Galerie into the Salon Carré to the empty wall
import React from "react";
import { Shots } from "../../engine/Stage";
import type { Shot } from "../../engine/Stage";
import { cameraAt, tween } from "../../engine/camera";
import { Dummy } from "../GhWorld";
import { lvGrade } from "./lights";
import { crowdSlots, queueSlots, SALON, SalonCarre } from "./salon";
import { BackStairs } from "./stairs";
import { exitPath, ParisStreet } from "./street";
import { ATTIC, ParisRoofs } from "./roofs";
import { NightGallery } from "./night";
import { PhoneGlow } from "./props";
import { eraPush, exitFollow, exitU, hooksPush, morrisArc, nightDolly, salonCrane, salonToDoor, streetToAttic, trunkHold } from "./paths";
import { clamp, sstep } from "./kit";

const Y = SALON.y;
const THIEF = { head: "#d8b07a", body: "#ece8dc" };   // white work coat

// ---------------------------------------------------------------- A: salon crane
const A0 = 0, A1 = 150;
const salonHook: Shot = {
  id: "salon-hook", from: A0, to: A1, ink: false, look: "interior", grade: lvGrade("salon"), bloom: 0.5,
  cam: salonCrane(A0, A1 - A0),
  dof: { blur: (f) => 6 * sstep(A0 + 90, A1, f), focus: [9, Y + 1.95, -15.9] },
  scene: () => <SalonCarre glassBox={1} />,
};
// ---------------------------------------------------------------- B: salon -> stairs -> knob
const B0 = 150, B1 = 420;
const BK = salonToDoor(B0, B1 - B0);
const inStairs = (f: number) => sstep(2.8, 1.2, cameraAt(BK, f).pos[0]);
const toStairs: Shot = {
  id: "to-stairs", from: B0, to: B1, ink: false, look: "interior", bloom: 0.6, cam: BK,
  grade: (f) => lvGrade("salon", "stair", inStairs(f)),
  scene: ({ f }) => {
    const k = inStairs(f);
    return (
      <>
        <SalonCarre mona="gone" serviceDoor={1} lightScale={1 - k} sceneFx={k < 0.5} gallery={k < 0.9} />
        <BackStairs doorOpen={0} knob="on" sideOpen={0.15} lightScale={k} sceneFx={k >= 0.5} />
      </>
    );
  },
};
// ---------------------------------------------------------------- C: exit into the street
const C0 = 420, C1 = 600;
const CK = exitFollow(C0, C1 - C0);
const outside = (f: number) => sstep(-1.0, 1.5, cameraAt(CK, f).pos[2]);
const exitShot: Shot = {
  id: "exit", from: C0, to: C1, ink: false, look: "day", bloom: 0.5, cam: CK,
  grade: (f) => lvGrade("stair", "street", outside(f)),
  scene: ({ f }) => {
    const k = outside(f), p = exitPath(exitU(f, C0, C1 - C0)), p2 = exitPath(exitU(f + 2, C0, C1 - C0));
    return (
      <>
        <ParisStreet season={0} cart={-14 + (f - C0) * 0.045} car={26 - (f - C0) * 0.09} fillScale={0.3 + 0.7 * k} />
        <BackStairs doorOpen={1} knob="floor" sideOpen={1} beam={0} lightScale={1 - 0.8 * k} sceneFx={false} />
        <Dummy at={p} rot={Math.atan2(p2[0] - p[0], p2[2] - p[2] + 1e-6)} head={THIEF.head} body={THIEF.body} />
      </>
    );
  },
};
// ---------------------------------------------------------------- D: posters through the seasons
const D0 = 600, D1 = 780;
const seasonAt = (f: number) => tween(f, [[D0 + 10, 0], [D1 - 10, 4]], (u) => u);
const posters: Shot = {
  id: "posters", from: D0, to: D1, ink: false, look: "day", bloom: 0.5, cam: morrisArc(D0, D1 - D0),
  grade: (f) => { const s = seasonAt(f) % 4; return lvGrade("street", "winter", clamp(1 - Math.abs(s - 2) / 0.8)); },
  scene: ({ f }) => <ParisStreet season={seasonAt(f)} posterAge={clamp((f - D0) / (D1 - D0)) * 0.95} />,
};
// ---------------------------------------------------------------- E: street -> roofs -> attic
const E0 = 780, E1 = 1080;
const toAttic: Shot = {
  id: "to-attic", from: E0, to: E1, ink: false, look: "day", bloom: 0.5, cam: streetToAttic(E0, E1 - E0),
  grade: (f) => lvGrade("roofs", "attic", sstep(E1 - 60, E1 - 20, f)),
  scene: () => (
    <>
      <ParisStreet season={0} cart={4} lights={false} sky={false} />
      <ParisRoofs tod={0} window={1} />
    </>
  ),
};
// ---------------------------------------------------------------- F: the trunk
const F0 = 1080, F1 = 1200;
const trunk: Shot = {
  id: "trunk", from: F0, to: F1, ink: false, look: "interior", bloom: 0.6, cam: trunkHold(F0, F1 - F0),
  grade: (f) => lvGrade("attic", "dusk", sstep(F0 + 60, F1, f) * 0.6),
  dof: { blur: 5, focus: [ATTIC.trunk[0], ATTIC.trunk[1] + 0.2, ATTIC.trunk[2]] },
  scene: ({ f }) => (
    <ParisRoofs field={false} tod={sstep(F0 + 50, F1, f) * 0.85} lid={sstep(F0, F0 + 30, f)} panel={sstep(F0 + 30, F0 + 70, f)} cloth={1 - sstep(F0 + 75, F0 + 110, f) * 0.95} />
  ),
};
// ---------------------------------------------------------------- G: era time-lapse
const G0 = 1200, G1 = 1380;
const eraAt = (f: number) => tween(f, [[G0 + 15, 0], [G1 - 15, 1]], (u) => u);
const QUEUE = queueSlots(26, 0.7, 0.2);
const CROWD = crowdSlots(34);
const HEADS = ["#d8b07a", "#c89a6a", "#e2c49a", "#b8875a", "#d6b48c", "#c8a078"];
const era: Shot = {
  id: "era", from: G0, to: G1, ink: false, look: "interior", bloom: 0.55, cam: eraPush(G0, G1 - G0),
  grade: (f) => lvGrade("salon", "modern", sstep(0.5, 0.9, eraAt(f))),
  scene: ({ f }) => {
    const e = eraAt(f);
    return (
      <>
        <SalonCarre era={e} mona={e < 0.026 ? "gone" : "wall"} shafts={1} />
        {e < 0.026 ? QUEUE.map((q, i) => <Dummy key={i} at={q.at} rot={q.yaw} head={HEADS[i % 6]} body={i % 3 ? "#3a3a44" : "#5a4a3a"} />) : null}
        {e > 0.86 ? CROWD.map((q, i) => (
          <group key={i}>
            <Dummy at={q.at} rot={q.yaw} head={HEADS[i % 6]} body={["#3a5a8a", "#8a3a3a", "#2e2e34", "#6a7a5a"][i % 4]} />
            {i % 2 === 0 ? <PhoneGlow at={[q.at[0] + Math.sin(q.yaw) * 0.32, q.at[1] + 1.62, q.at[2] + Math.cos(q.yaw) * 0.32]} yaw={q.yaw} /> : null}
          </group>
        )) : null}
      </>
    );
  },
};
// ---------------------------------------------------------------- H: hooks
const H0 = 1380, H1 = 1470;
const hooks: Shot = {
  id: "hooks", from: H0, to: H1, ink: false, look: "interior", grade: lvGrade("salon"), bloom: 0.5, cam: hooksPush(H0, H1 - H0),
  dof: { blur: 7, focus: [9, Y + 2.0, -15.95] },
  scene: () => <SalonCarre mona="gone" />,
};
// ---------------------------------------------------------------- I: night gallery
const I0 = 1470, I1 = 1650;
const night: Shot = {
  id: "night", from: I0, to: I1, ink: false, look: "night", grade: lvGrade("night"), bloom: 0.8, cam: nightDolly(I0, I1 - I0),
  scene: ({ f }) => <NightGallery alarm={sstep(I0, I0 + 20, f)} shatter={clamp((f - (I1 - 55)) / 45)} />,
};

// ---------------------------------------------------------------- J: the queue to the empty wall (1911)
const J0 = 1650, J1 = 1740;
const QUEUE_LONG = queueSlots(70, 0.68, 0.2, 0.16, 9);
const queue: Shot = {
  id: "queue", from: J0, to: J1, ink: false, look: "interior", grade: lvGrade("salon"), bloom: 0.5,
  cam: [{ f: J0, pos: [30, Y + 2.4, -6.4], look: [14, Y + 1.6, -9.6], fov: 50, track: [-0.03, 0, 0] }],
  scene: () => (
    <>
      <SalonCarre mona="gone" />
      {QUEUE_LONG.map((q, i) => <Dummy key={i} at={q.at} rot={q.yaw} head={HEADS[i % 6]} body={["#3a3a44", "#5a4a3a", "#2e3440", "#4a3a3a"][i % 4]} />)}
    </>
  ),
};

const SHOTS: Shot[] = [salonHook, toStairs, exitShot, posters, toAttic, trunk, era, hooks, night, queue];
export const GH_LOUVRE_FRAMES = J1;
export const GhLouvre: React.FC = () => <Shots shots={SHOTS} />;
