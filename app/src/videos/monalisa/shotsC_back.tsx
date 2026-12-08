// Part C, shot 3 [SC.back] (v2, owner liked it in v1 - kept, re-anchored): "It came back as the most famous painting on
// Earth," - dissolve in on the painting hanging on its hooks again (1914). Two officials beside it, proud; three press
// photographers on tripods fire magnesium flash lamps (each burst is the light source, smoke rises); the camera pulls
// back along the wall and turns onto the crowd: gasping, amazed faces lit by the flashes.
import React from "react";
import { AbsoluteFill } from "remotion";
import * as THREE from "three";
import type { Shot } from "../../engine/Stage";
import { SalonCarre, SALON, lvGrade, pathCam } from "../../world/louvre";
import { Person } from "../../cast3d/Person";
import { MONA_EXPRS, DIRECTOR } from "../../cast3d/cast_mona";
import { Crowd, CrowdMember, person1911, gatherLayout } from "../../cast3d/crowd";
import { atHand } from "../../cast3d/props_mona";
import type { PersonSpec } from "../../cast3d/spec";
import type { PoseDef } from "../../cast3d/rig";
import { fk, stackRig } from "../../cast3d/rig";
import { BC, SC, ramp, lerp3, V3, yawTo } from "./shotsC_beats";
import { FlashBurst, FlashLamp, FLASH_TIP, PressCamera } from "./shotsC_props";

const Y = SALON.y;
const HOOKS_C: V3 = [SALON.mona[0], SALON.mona[1], SALON.z0];
const pick1911 = (seed: number, want: "m" | "w", extra: Partial<PersonSpec> = {}): PersonSpec => {
  for (let s = seed; s < seed + 300; s++) { const p = person1911(s); if ((p.spec.id[0] === "w") === (want === "w")) return { ...p.spec, ...extra, id: `${p.spec.id}-c` }; }
  return person1911(seed).spec;
};

// ---------------------------------------------------------------- c4: back on the hooks (1914)
const [K0, K1] = SC.back;
const OFFICIAL: PersonSpec = pick1911(410, "m", { beard: undefined, hat: undefined, hair: { kind: "crop", color: "#2a1e16" } });
const P_DIR: V3 = [8.12, Y, -15.5], P_OFF: V3 = [7.3, Y, -15.35];
/** presenting it with the left hand (it is to his left) */
const PRESENT: PoseDef = { spine: [-4, -6, 0], head: [-4, 0, 0], ikL: { hand: [0.5, 0.92, 0.1], pole: [0.9, 0.3, -0.5], rot: [0, 0, 70] }, ikR: { hand: [-0.05, 0.6, 0.22], pole: [-0.6, 0.6, -0.3], rot: [0, 0, 0] } };
/** hands folded in front */
const FOLDED: PoseDef = { spine: [-3, 0, 0], head: [-3, 0, 0], ikL: { hand: [0.04, 0.58, 0.23], pole: [0.6, 0.7, -0.4], rot: [0, 0, 0] }, ikR: { hand: [-0.04, 0.58, 0.23], pole: [-0.6, 0.7, -0.4], rot: [0, 0, 0] } };
/** photographer: right mitten on the camera box, left arm up with the flash lamp */
const SHOOT: PoseDef = { spine: [4, 0, 0], neck: [2, 0, 0], head: [0, 0, 0], ikR: { hand: [-0.06, 0.99, 0.33], pole: [-0.7, 0.2, -0.4], rot: [0, 0, -40] }, ikL: { hand: [0.34, 1.24, 0.06], pole: [0.9, 0.0, -0.4], rot: [0, 0, 20] } };

type Photog = { spec: PersonSpec; at: V3; yaw: number; flashes: number[] };
// the closing view looks from the wall into the crowd; people are staggered in depth along it so every face shows
const END_POS: V3 = [10.75, Y + 1.8, -15.55], END_LOOK: V3 = [9.4, Y + 1.2, -12.4];
const axisAt = (d: number, side: number): V3 => {
  const fx = END_LOOK[0] - END_POS[0], fz = END_LOOK[2] - END_POS[2], l = Math.hypot(fx, fz), ux = fx / l, uz = fz / l;
  return [END_POS[0] + ux * d - uz * side, Y, END_POS[2] + uz * d + ux * side];   // side > 0 = screen right
};
const PHOTOGS: Photog[] = ([
  { spec: pick1911(510, "m", { beard: undefined }), at: axisAt(2.9, -0.55), yaw: 0, flashes: [BC.came + 1, BC.famous - 2, BC.earth - 2] },
  { spec: pick1911(530, "m", { beard: undefined, hat: { kind: "flatCap", color: "#4b423a", band: "#3a322b" } }), at: axisAt(2.1, 0.08), yaw: 0, flashes: [BC.came - 1, BC.painting, K1 - 6] },
  { spec: pick1911(550, "m", { beard: undefined, hat: { kind: "boater", color: "#d9c79a", band: "#3a2e4a" } }), at: axisAt(2.6, 0.62), yaw: 0, flashes: [BC.most, BC.painting + 9, BC.earth + 7] },
] as Photog[]).map((p) => ({ ...p, yaw: yawTo(p.at, HOOKS_C) }));
const ALL_FLASHES = PHOTOGS.flatMap((p) => p.flashes);
/** world point of a photographer's flash trough (from the solved pose) */
const flashTip = (p: Photog) => {
  const M = fk(stackRig(SHOOT, 0));
  const L = atHand(M, "L").multiply(new THREE.Matrix4().makeTranslation(...FLASH_TIP));
  const root = new THREE.Matrix4().compose(new THREE.Vector3(...p.at), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (p.yaw * Math.PI) / 180), new THREE.Vector3().setScalar(p.spec.height ?? 1));
  const v = new THREE.Vector3().setFromMatrixPosition(root.multiply(L));
  return [v.x, v.y, v.z] as V3;
};
const TIPS = PHOTOGS.map(flashTip);

/** the 1914 crowd behind the photographers (lite) + a few full faces near the right end of the arc */
const CROWD14_ALL: CrowdMember[] = gatherLayout([9, 0, -16], 52, person1911, { rMin: 3.6, rMax: 8.4, dir: 0, arc: 140, minGap: 0.6, seed: 33 })
  .map((m) => ({ ...m, pos: [m.pos[0], Y, m.pos[2]] as V3, act: m.act === "parasol" ? "handsBack" : m.act }));
const GASPERS: { spec: PersonSpec; at: V3 }[] = [
  { spec: pick1911(610, "w"), at: axisAt(3.8, 0.12) },
  { spec: pick1911(620, "m", { beard: undefined }), at: axisAt(4.4, -0.62) },
  { spec: pick1911(630, "w"), at: axisAt(4.6, 0.72) },
  { spec: pick1911(640, "m", { beard: undefined }), at: axisAt(5.3, 0.05) },
  { spec: pick1911(650, "w"), at: axisAt(5.6, -0.9) },
];
const GASP = { eyeW: 1.12, eyeH: 1.2, lidT: 0.0, hl: 1.12, browY: 0.09, browTilt: -0.2, browArch: 0.6, mouthO: 1.0, mouthW: 0.34, mouthC: 0.05, blush: 0.2 };
const HANDS_UP: PoseDef = { spine: [-6, 0, 0], head: [-6, 0, 0], ikL: { hand: [0.14, 0.95, 0.26], pole: [0.7, 0.0, -0.4], rot: [0, 0, 40] }, ikR: { hand: [-0.14, 0.95, 0.26], pole: [-0.7, 0.0, -0.4], rot: [0, 0, -40] } };

/** lite crowd minus the places of the full people */
const CROWD14 = CROWD14_ALL.filter((m) => [...PHOTOGS.map((p) => p.at), ...GASPERS.map((g) => g.at)].every((q) => Math.hypot(q[0] - m.pos[0], q[2] - m.pos[2]) > 0.62));
const END_FOCUS: V3 = (() => { const a = axisAt(2.3, 0); return [a[0], Y + 1.3, a[2]]; })();

export const CAM_BACK = pathCam([
  { t: 0, pos: [9.5, Y + 1.98, -14.8], look: [9.0, Y + 1.98, -16], fov: 46 },
  { t: 0.3, pos: [11.2, Y + 1.75, -14.8], look: [8.2, Y + 1.7, -15.7], fov: 46 },
  { t: 0.62, pos: [11.5, Y + 1.75, -15.35], look: [9.3, Y + 1.35, -13.0], fov: 46 },
  { t: 1, pos: END_POS, look: END_LOOK, fov: 48 },
], K0, K1 - K0, { easeIn: false, easeOut: false });

export function backShot(): Shot {
  const flashAll = (f: number) => ALL_FLASHES.reduce((m, t) => Math.max(m, f >= t ? Math.exp(-(f - t) / 1.7) : 0), 0);
  return {
    id: "c4-back", from: K0, to: K1, ink: false, look: "interior", bloom: 0.7, cam: CAM_BACK, xfade: 12, smooth: 12,
    grade: lvGrade("salon"),
    dof: { blur: (f) => 4 * ramp(f, K0 + 10, K0 + 30), focus: (f) => lerp3([9.0, Y + 1.9, -15.9], END_FOCUS, ramp(f, K0 + 30, K1 - 20)) },
    scene: ({ f }) => {
      const t = f / 30;
      const gasp = ramp(f, BC.came + 4, BC.came + 12);
      return (
        <>
          <SalonCarre era={0} mona="wall" glassBox={1} />
          <Person spec={DIRECTOR} pose={PRESENT} t={t} position={P_DIR} rotationY={yawTo(P_DIR, [9.4, Y, -12])} expr={MONA_EXPRS.proud} look={[-6, 4]} />
          <Person spec={OFFICIAL} pose={FOLDED} t={t + 0.8} position={P_OFF} rotationY={yawTo(P_OFF, [8.8, Y, -12])} expr={[[MONA_EXPRS.proud, 0.7], ["gentle", 0.3]]} />
          {PHOTOGS.map((p, i) => (
            <group key={i}>
              <Person spec={p.spec} pose={SHOOT} t={t + i} position={p.at} rotationY={p.yaw} expr={[[MONA_EXPRS.focused, 0.6], [MONA_EXPRS.amazed, 0.4]]}
                attach={(M) => <FlashLamp matrix={atHand(M, "L")} />} />
              <PressCamera position={[p.at[0] + Math.sin((p.yaw * Math.PI) / 180) * 0.45, Y, p.at[2] + Math.cos((p.yaw * Math.PI) / 180) * 0.45]} yaw={p.yaw} />
              <FlashBurst id={`ph${i}`} at={TIPS[i]} f={f} times={p.flashes} power={1} />
            </group>
          ))}
          {GASPERS.map((g, i) => (
            <Person key={i} spec={g.spec} pose={["stand", { pose: HANDS_UP, w: gasp * (i % 2 ? 1 : 0.0), mask: "arms" }]} t={t + i * 0.7} position={g.at}
              rotationY={yawTo(g.at, HOOKS_C)} expr={[[GASP, gasp], [MONA_EXPRS.bored, 1 - gasp]]} look={[0, 10]} />
          ))}
          <Crowd members={CROWD14} t={t} cams={[[11.0, Y + 1.6, -14.6], [10.4, Y + 1.4, -15.4]]} />
        </>
      );
    },
    // each flash lifts the whole frame a little (an event, not a transition)
    overlay: ({ f }) => {
      const w = 0.22 * flashAll(f);
      return w > 0.001 ? <AbsoluteFill style={{ background: "#fffdf6", opacity: w }} /> : null;
    },
  };
}
