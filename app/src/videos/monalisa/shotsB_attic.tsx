// Video 02 v2 "Mona Lisa" — part B, scene 4 "the trunk" [SEG.trunk, SEG.trap) (owner: the shotsB agent).
// Two shots, each ONE slow continuous move (v2 camera rules: engine smooth 12, glides >= 40 f, dissolves):
//   b-roofs  (xfade 12 from part A's dusk roofs) above the zinc roofs at dusk, gliding slowly to the lit dormer window
//   b-trunk  (xfade 14 = "through the glass") inside the tiny room: from the back corner (the window glowing behind him,
//            the man kneeling at the trunk by a candle) slowly down beside the trunk: the lid, the false bottom, the
//            Mona Lisa in the candle light, his proud smile
import React from "react";
import type { Shot } from "../../engine/Stage";
import type { CamKey, V3 } from "../../engine/camera";
import { dolly } from "../../engine/camera";
import { Person, PersonProps } from "../../cast3d/Person";
import { MONA_EXPRS, THIEF_STREET } from "../../cast3d/cast_mona";
import { openTrunk } from "../../cast3d/poses_mona";
import type { PoseDef } from "../../cast3d/rig";
import type { Face } from "../../cast3d/face";
import { ATTIC, ParisRoofs } from "../../world/louvre";
import { SEG, T } from "./timeline";
import { ATTIC_GRADE, Candle, bump, headOf, lerp, mix3, sramp } from "./shotsB_kit";

const at = T.at;
const F = ATTIC.floorY, TR = ATTIC.trunk, WIN = ATTIC.window;

// ================================================================ beats (absolute frames)
export const BA = {
  start: SEG.trunk,                  // 749, xfade 12 from part A
  inside: at("tiny") - 10,           // xfade 14 through the window glass
  glance: at("room") + 2,            // a nervous glance
  lid: at("hidden#2") + 3,           // the lid opens
  board: at("with#2") + 2,           // the false bottom lifts
  end: SEG.trap,                     // 908
};

// ================================================================ b-roofs: the dusk roofs to the lit attic window
const ROOF_A: V3 = [-3.8, F + 2.4, 85.2], ROOF_B: V3 = [WIN[0] + 0.05, WIN[1] + 0.12, WIN[2] - 1.05];
const roofs: Shot = {
  id: "b-roofs", from: BA.start, to: BA.inside, ink: false, look: "golden", bloom: 0.7, xfade: 12, smooth: 12,
  cam: [{ f: BA.start, pos: dolly(ROOF_A, ROOF_B, BA.start - 10, BA.inside + 16, (u) => u * u * (3 - 2 * u)), look: (f) => mix3([WIN[0], WIN[1] - 0.2, WIN[2] + 2], [WIN[0], WIN[1] - 0.25, WIN[2] + 3.2], sramp(f, BA.start, BA.inside + 14)), fov: (f) => lerp(42, 46, sramp(f, BA.start, BA.inside + 14)) }],
  scene: ({ f }) => (
    <>
      <ParisRoofs tod={0.97} lamp={1} lid={0} panel={0} cloth={0.06} />
      <Candle at={CANDLE_AT} k={1} f={f} I={4.2} shadow={false} />
    </>
  ),
};

// ================================================================ b-trunk: inside — the lid, the false bottom, the painting
const CANDLE_AT: V3 = [-1.28, F, 98.02];
const KNEEL: V3 = [-1.75, F, 97.75];
/** the lid's front edge (world) for a lid value 0..1 */
const lidEdge = (lid: number): V3 => {
  const a = 1.95 * lid;
  return [TR[0], F + 0.6 + 0.74 * Math.sin(a), 98.92 - 0.74 * Math.cos(a)];
};
const boardY = (panel: number) => F + lerp(0.17, 0.91, sramp(panel, 0, 0.45));
const lidAt = (f: number) => sramp(f, BA.lid, BA.lid + 18);
const panelAt = (f: number) => sramp(f, BA.board, BA.board + 12) * 0.45 + sramp(f, BA.board + 12, BA.board + 20) * 0.55;
const toK = (w: V3): V3 => [w[0] - KNEEL[0], w[1] - KNEEL[1], w[2] - KNEEL[2]];
/** wrist goals (person space): on the lid, following its edge, down to the false bottom, up with it */
function kneelHands(f: number): { y: number; z: number; lean: number } {
  const REST = { y: 0.67, z: 0.42 };
  const lid = lidAt(f), pan = panelAt(f);
  let y = REST.y, z = REST.z, lean = 0.15;
  if (f >= BA.lid - 6 && f < BA.board - 8) {
    const e = toK(lidEdge(Math.min(lid, 0.22)));
    const k = sramp(f, BA.lid - 6, BA.lid) * (1 - sramp(f, BA.lid + 10, BA.lid + 19));
    y = lerp(REST.y, e[1], k); z = lerp(REST.z, e[2] - 0.02, k);
    y = lerp(y, 0.6, sramp(f, BA.lid + 10, BA.lid + 19));
    lean = 0.15 + 0.3 * k;
  }
  if (f >= BA.board - 8) {
    const down = sramp(f, BA.board - 8, BA.board);
    const by = Math.min(boardY(Math.min(pan, 0.45)), F + 0.86) - F + 0.025;
    const rel = sramp(f, BA.board + 11, BA.board + 19);
    y = lerp(lerp(0.6, by, down), 0.62, rel); z = lerp(lerp(0.42, 0.46, down), 0.42, rel);
    lean = lerp(0.15 + 0.85 * down * (1 - sramp(f, BA.board + 1, BA.board + 10)), 0.25, rel);
  }
  return { y, z, lean };
}
function kneelerAt(f: number): PersonProps {
  const h = kneelHands(f);
  const glance = bump(f, BA.glance, BA.glance + 8, BA.glance + 20, BA.glance + 30);
  const reveal = sramp(f, BA.board + 6, BA.board + 16);
  const smile = sramp(f, BA.board + 16, BA.board + 26);
  const pose: PoseDef = { ...openTrunk(0.5), spine: [lerp(12, 40, h.lean), 0, 0], neck: [lerp(-8, 2, h.lean), 0, 0], head: [lerp(-4, 8, h.lean), 0, 0] };
  const expr: [Partial<Face>, number][] = [
    [MONA_EXPRS.nervous, 1 - sramp(f, BA.lid - 10, BA.lid) * 0.8],
    [MONA_EXPRS.focused, sramp(f, BA.lid - 10, BA.lid) * (1 - reveal)],
    [MONA_EXPRS.amazed, reveal * (1 - smile)],
    [MONA_EXPRS.proud, smile],
  ];
  return {
    spec: THIEF_STREET, pose, position: KNEEL, rotationY: 0, t: f / 30 + 3.1,
    reachL: { hand: [0.19, h.y, h.z], pole: [0.8, 0.5, -0.1], rot: [-30, 0, 0] },
    reachR: { hand: [-0.19, h.y, h.z], pole: [-0.8, 0.5, -0.1], rot: [-30, 0, 0] },
    look: [50 * glance + 28 * smile, -14 + 16 * glance - 16 * reveal + 22 * smile],
    expr, catchlight: 0.9,
  };
}
const KHEAD = (f: number): V3 => headOf(kneelerAt(f));
const PAINT: V3 = [TR[0], F + 0.1, TR[2]];
// one slow move: the back corner (room + window) down beside the trunk, ending over the painting with his face
const TR_A: V3 = [0.3, F + 2.02, 99.3], TR_B: V3 = [-0.52, F + 1.74, 98.82];
const trunkCam: CamKey[] = [{
  f: BA.inside,
  pos: dolly(TR_A, TR_B, BA.inside, BA.board + 4),
  look: (f) => mix3([-1.72, F + 0.92, 97.6], [-1.86, F + 0.5, 98.3], sramp(f, BA.inside + 10, BA.board + 4)),
  fov: (f) => lerp(58, 48, sramp(f, BA.inside, BA.board + 4)),
}];
const trunk: Shot = {
  id: "b-trunk", from: BA.inside, to: BA.end, ink: false, look: "interior", bloom: 0.75, xfade: 14, smooth: 12, cam: trunkCam,
  grade: ATTIC_GRADE,
  dof: { blur: (f) => lerp(4, 7, sramp(f, BA.lid, BA.board)), focus: (f) => (f < BA.board + 4 ? KHEAD(f) : mix3(PAINT, KHEAD(f), 0.45)) },
  scene: ({ f }) => (
    <>
      <ParisRoofs field={false} tod={0.97} lamp={1} lid={lidAt(f)} panel={panelAt(f)} cloth={0.06} />
      <Candle at={CANDLE_AT} k={1} f={f} I={4.2} />
      <pointLight position={[WIN[0], F + 1.45, WIN[2] + 0.55]} color="#ffb8a0" intensity={3.2} distance={5.5} decay={1.6} />
      <Person {...kneelerAt(f)} />
    </>
  ),
};

export const atticShots = (): Shot[] => [roofs, trunk];
