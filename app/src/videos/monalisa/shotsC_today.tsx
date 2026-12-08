// Part C, shots 4-5 (v2): "so it wasn't the end, it was the beginning." / "And the man who made it famous? His name was
// Vincenzo Peruggia. Like if you would have kept it, and subscribe." + the alarm.
//   c5-morph [SC.morph]  dissolve in from the painting's side, facing the crowd; one slow sideways drift. The room
//               time-lapses to today (SalonCarre era 0 -> 1) while a wave runs from the front row back: every 1914
//               visitor pops into a tourist of today, phones up, faces lit by the gallery light and their screens;
//               a kid on a parent's shoulders waves, a couple takes a selfie
//   c5-glass [SC.glass]  dissolve to one slow push to the glass case. In the glass stands the thief in his 1911 coat
//               and cap, looking at us: a second render (the same smoothed camera, the man mirrored behind the glass
//               plane, black around him) screen-blended into the glass rectangle only. Then reveal.tsx (unlock, dates,
//               the 1909 police photo card); in the pause after "subscribe" the alarm turns the frame red (the cut to
//               the 2025 night gallery)
import React, { useMemo } from "react";
import * as THREE from "three";
import { AbsoluteFill } from "remotion";
import { useThree } from "@react-three/fiber";
import type { Shot } from "../../engine/Stage";
import { Stage } from "../../engine/Stage";
import { applyCamera, CamKey, CamState } from "../../engine/camera";
import { useSceneState, untone } from "../../engine";
import { SalonCarre, SALON, lvGrade, pathCam, PhoneGlow, LV_GRADES } from "../../world/louvre";
import { Person } from "../../cast3d/Person";
import { MONA_POSES, SIT_LEGS } from "../../cast3d/poses_mona";
import { MONA_EXPRS, THIEF } from "../../cast3d/cast_mona";
import { Crowd, CrowdMember, person1911, personModern, actProps, gatherLayout } from "../../cast3d/crowd";
import type { PersonSpec } from "../../cast3d/spec";
import type { ExprInput } from "../../cast3d/face";
import type { PoseDef } from "../../cast3d/rig";
import { Phone, phoneMatrix } from "../../cast3d/props_mona";
import type { GradeParams } from "../../engine/grade";
import { BC, SC, ramp, lin, lerp, lerp3, hash, V3 } from "./shotsC_beats";
import { EndOverlay, AlarmOverlay } from "./reveal";

const Y = SALON.y;
const [M0, M1] = SC.morph, [T0, T1] = SC.glass;
const SMOOTH = 12;
const ERA0 = BC.so + 4, ERA1 = BC.beginning + 10;
export const eraAt = (f: number) => { const u = lin(f, ERA0, ERA1); return u * u * (3 - 2 * u); };

// ---------------------------------------------------------------- cameras (one slow move each)
export const CAM_MORPH: CamKey[] = pathCam([
  { t: 0, pos: [10.45, Y + 1.6, -14.45], look: [9.35, Y + 1.36, -10.1], fov: 46 },
  { t: 1, pos: [9.8, Y + 1.56, -14.2], look: [8.9, Y + 1.36, -10.0], fov: 45 },
], M0, M1 - M0, { easeIn: false, easeOut: false });
const tt = (f: number) => (f - T0) / (T1 - T0);
export const CAM_GLASS: CamKey[] = pathCam([
  { t: 0, pos: [9.15, Y + 1.68, -12.55], look: [9.1, Y + 1.6, -15.03], fov: 45 },
  { t: tt(BC.his - 6), pos: [9.0, Y + 1.47, -13.42], look: [9.1, Y + 1.52, -15.03], fov: 44 },
  { t: 1, pos: [9.02, Y + 1.5, -13.72], look: [9.1, Y + 1.57, -15.03], fov: 43 },
], T0, T1 - T0, { easeIn: false, easeOut: false });

// ---------------------------------------------------------------- hand-placed people: a kid on shoulders, a selfie couple
const KID_PARENT = { spec: { ...personModern(731, 1).spec, id: "c5parent", height: 1, backpack: undefined } as PersonSpec, at: [8.75, Y, -11.0] as V3, yaw: 0, s: 1.05 };
KID_PARENT.yaw = (Math.atan2(9 - KID_PARENT.at[0], -15.45 - KID_PARENT.at[2]) * 180) / Math.PI;
const KID: PersonSpec = {
  id: "c5kid", head: "#e2bd94", headShape: "round", face: { eyeScale: 1.2, stubble: 0, blush: 0.3 }, brow: "#4a3626",
  hair: { kind: "fringe", color: "#5a4232" }, hat: { kind: "ballCap", color: "#b9604e", band: "#e8e2d6" },
  top: { kind: "tee", color: "#e8c24a", sleeves: "short" }, bottom: { kind: "shorts", color: "#3d4f6b" },
  shoes: { kind: "sneakers", color: "#e8e4dc", sole: "#efebe4" }, seed: 7920,
};
const KID_S = 0.58, KID_SEAT = 1.42;
/** sitting astride the parent's shoulders (legs hidden behind the big head), one arm waving */
const kidPose = (t: number): PoseDef => ({
  ...SIT_LEGS, spine: [-4, 0, 0], head: [-6, 0, 0],
  ikR: { hand: [-0.22 + 0.06 * Math.sin(t * 9), 1.16, 0.12], pole: [-0.8, 0.0, -0.3], rot: [0, 0, -70] },
  ikL: { hand: [0.12, 0.5, 0.2], pole: [0.6, 0.4, -0.2], rot: [0, 0, 0] },
});
const SELFIE_A: V3 = [9.55, Y, -11.75], SELFIE_B: V3 = [9.88, Y, -12.05];
const SELFIE_YAW = -135;
const SELFIE_SPEC = [{ ...personModern(744, 0).spec, id: "c5selfA", backpack: undefined }, { ...personModern(745, 0).spec, id: "c5selfB", backpack: undefined }] as PersonSpec[];
const SELFIE_ARM: PoseDef = { spine: [-2, -6, 0], ikR: { hand: [-0.28, 1.1, 0.3], pole: [-0.9, 0.2, -0.4], rot: [0, 0, 0] } };
const WAVE_UP: PoseDef = { ikL: { hand: [0.24, 1.12, 0.16], pole: [0.9, 0.1, -0.4], rot: [0, 0, 40] } };
const GRIN = { lidT: 0.12, lidB: 0.24, lidBC: 0.6, browY: 0.04, browTilt: -0.2, browArch: 0.5, mouthC: 0.65, mouthW: 0.9, mouthO: 0.3, blush: 0.4 };
const EXTRAS: V3[] = [KID_PARENT.at, SELFIE_A, SELFIE_B];
const EXTRA_SW = ERA0 + 16;            // they pop in with the front row of the wave

const Extras: React.FC<{ f: number; k: number }> = ({ f, k }) => {
  if (k < 0.002) return null;
  const t = f / 30;
  return (
    <>
      <group position={KID_PARENT.at} rotation={[0, (KID_PARENT.yaw * Math.PI) / 180, 0]} scale={KID_PARENT.s * k}>
        <Person spec={KID_PARENT.spec} pose={MONA_POSES.phoneUp} t={t} expr={[[MONA_EXPRS.amazed, 0.6], [GRIN, 0.4]]} look={[0, 6]}
          attach={(M) => <Phone matrix={phoneMatrix(M, "R")} screen="mona" />} />
        <Person spec={KID} pose={kidPose(t)} t={t + 0.5} position={[0, KID_SEAT - 0.22 * KID_S, -0.28]} scale={KID_S}
          expr={[[GRIN, 0.6], [MONA_EXPRS.amazed, 0.4]]} look={[0, 8]} />
      </group>
      <Person spec={SELFIE_SPEC[0]} pose={SELFIE_ARM} t={t} position={SELFIE_A} rotationY={SELFIE_YAW} scale={k}
        expr={GRIN} look={[-22, 8, -6]} attach={(M) => <Phone matrix={phoneMatrix(M, "R")} />} />
      <Person spec={SELFIE_SPEC[1]} pose={[MONA_POSES.handsBack, { pose: WAVE_UP, mask: "armL" }]} t={t + 0.7} position={SELFIE_B} rotationY={SELFIE_YAW + 6} scale={k}
        expr={GRIN} look={[-30, 8, -12]} />
    </>
  );
};

// ---------------------------------------------------------------- the crowd: 1914 -> today
// a dense band behind the curved barrier, inside what the tall 9:16 frame sees from the camera path
const SLOTS = gatherLayout([9, 0, -15.45], 74, (s) => ({ spec: person1911(s).spec, act: "stand" as const }), { rMin: 3.75, rMax: 9.6, dir: 2, arc: 62, minGap: 0.58, seed: 51 })
  .map((m) => ({ at: [m.pos[0], Y, m.pos[2]] as V3, yaw: (m.yaw * Math.PI) / 180 }))
  .filter((m) => EXTRAS.every((e) => Math.hypot(e[0] - m.at[0], e[2] - m.at[2]) > 0.6));
const LOD_CAMS: V3[] = [[10.4, Y + 1.6, -14.4], [9.3, Y + 1.55, -14.05], [8.3, Y + 2.2, -14.1]];
type Pair = { old: CrowdMember; now: CrowdMember; sw: number; full: boolean };
const PAIRS: Pair[] = (() => {
  const base = SLOTS.map((s, i) => {
    const o = person1911(900 + i * 3), m = personModern(700 + i * 5, 0.85);
    const pos: V3 = [s.at[0], Y, s.at[2]], yaw = (s.yaw * 180) / Math.PI;
    const old: CrowdMember = { spec: o.spec, pos, yaw, act: o.act === "parasol" ? "handsBack" : o.act, phase: hash(i, 3) };
    const now: CrowdMember = { spec: m.spec, pos, yaw, act: m.act, phase: hash(i, 4), screen: "mona" };
    const d = Math.min(...LOD_CAMS.map((c) => Math.hypot(pos[0] - c[0], pos[2] - c[2])));
    return { old, now, d, back: Math.hypot(pos[0] - 9, pos[2] + 15.4) };
  });
  const nearest = [...base].sort((a, b) => a.d - b.d).slice(0, 10);
  const maxBack = Math.max(...base.map((b) => b.back)), minBack = Math.min(...base.map((b) => b.back));
  // the wave runs from the front row (near the camera) to the back
  return base.map((b, i) => ({ old: b.old, now: b.now, full: nearest.includes(b), sw: Math.round(lerp(ERA0 + 10, ERA1 - 6, (b.back - minBack) / (maxBack - minBack)) + (hash(i, 9) - 0.5) * 6) }));
})();
const LITE = PAIRS.filter((p) => !p.full), FULL = PAIRS.filter((p) => p.full);
const backOut = (x: number) => { const c = 1.7, u = Math.min(1, Math.max(0, x)) - 1; return 1 + (c + 1) * u * u * u + c * u * u; };
const oldK = (f: number, sw: number) => 1 - lin(f, sw - 4, sw);
const newK = (f: number, sw: number) => backOut(lin(f, sw - 1, sw + 6));

const CrowdMorph: React.FC<{ f: number }> = ({ f }) => {
  const t = f / 30;
  const olds = LITE.map((p) => ({ ...p.old, scale: Math.max(1e-3, oldK(f, p.sw)) }));
  const nows = LITE.map((p) => ({ ...p.now, scale: Math.max(1e-3, newK(f, p.sw)) }));
  const anyOld = f < ERA1, anyNew = f > ERA0;
  return (
    <>
      {anyOld ? <Crowd members={olds} t={t} cams={LOD_CAMS} sway={2} /> : null}
      {anyNew ? <Crowd members={nows} t={t} cams={LOD_CAMS} sway={2} /> : null}
      {FULL.map((p, i) => {
        const ko = oldK(f, p.sw), kn = newK(f, p.sw);
        const m = ko > 0.001 ? p.old : p.now, k = ko > 0.001 ? ko : kn;
        if (k < 0.002) return null;
        const a = actProps(m, t);
        const expr: ExprInput = ko > 0.001 ? [[MONA_EXPRS.amazed, 0.6], ["gentle", 0.4]] : i % 3 === 0 ? MONA_EXPRS.amazed : "gentle";
        return <Person key={`${i}:${ko > 0.001 ? "o" : "n"}`} spec={m.spec} {...a} expr={expr} position={m.pos} rotationY={m.yaw + 2 * Math.sin(t * 0.55 + m.phase * 40)} scale={k} />;
      })}
    </>
  );
};

// ---------------------------------------------------------------- light on the faces
const SCREEN_LIGHTS = 8;
/** points just in front of the near faces holding phones (world), computed once */
const SCREEN_AT: { at: V3; sw: number }[] = (() => {
  const near = FULL.filter((p) => p.now.act === "phoneUp" || p.now.act === "phoneUpL").map((p) => ({ m: p.now, sw: p.sw }));
  const list = [{ m: { pos: KID_PARENT.at, yaw: KID_PARENT.yaw, act: "phoneUp" }, sw: EXTRA_SW }, { m: { pos: SELFIE_A, yaw: SELFIE_YAW + 30, act: "phoneUp" }, sw: EXTRA_SW }, ...near];
  return list.slice(0, SCREEN_LIGHTS).map(({ m, sw }) => {
    const side = m.act === "phoneUpL" ? 1 : -1, a = (m.yaw * Math.PI) / 180, lx = 0.18 * side, lz = 0.32;
    return { at: [m.pos[0] + lx * Math.cos(a) + lz * Math.sin(a), Y + 1.22, m.pos[2] - lx * Math.sin(a) + lz * Math.cos(a)] as V3, sw };
  });
})();
const FaceLights: React.FC<{ f: number }> = ({ f }) => {
  const fill = useMemo(() => { const l = new THREE.DirectionalLight(); l.castShadow = false; return l; }, []);
  const k = ramp(f, ERA0 + 10, ERA1);
  fill.color.set("#f6efe4"); fill.intensity = 1.6 * k;
  fill.position.set(9, Y + 6.5, -16.5); fill.target.position.set(9, Y + 1.2, -9); fill.target.updateMatrixWorld();
  return (
    <>
      <primitive object={fill} dispose={null} />
      <primitive object={fill.target} dispose={null} />
      {Array.from({ length: SCREEN_LIGHTS }, (_, i) => {
        const s = SCREEN_AT[i];
        return <pointLight key={i} position={s ? s.at : [0, -50, 0]} color="#d6e4ff" intensity={s ? 1.4 * lin(f, s.sw, s.sw + 8) : 0} distance={1.3} decay={2} />;
      })}
    </>
  );
};
/** today's room a little brighter than the museum grade (the night look belongs to 2025 only) */
const MG = LV_GRADES.modern;
const TODAY_GRADE: GradeParams = { ...MG, ky: MG.ky.map((v, i) => +(v + [0, 0.02, 0.045, 0.055, 0.04, 0.018, 0][i]).toFixed(4)) };

/** the 1911 thief: dark overcoat, flat cap (as he walked out of the Louvre in the opening shot) */
export const THIEF_COAT: PersonSpec = {
  ...THIEF, id: "thiefCoat",
  top: { kind: "coat", color: "#5e5246", sleeves: "long", inner: "#e2dac8", buttons: "#1d1915" },
  bottom: { kind: "trousers", color: "#2f2a26" },
};
export const GLASS = { c: [SALON.mona[0], SALON.mona[1], SALON.z0 + 0.975] as V3, hw: 0.575, hh: 0.675 };
const REAL_AT: V3 = [9.3, Y, -13.8];                                    // where he would stand: at our shoulder
const MIRROR_AT: V3 = [REAL_AT[0], Y, 2 * GLASS.c[2] - REAL_AT[2]];     // his image behind the glass plane
const GHOST_SCALE = 1.3;                                                // a little larger than life: the apparition
const REFL0 = BC.man - 4, REFL1 = BC.madeFamous + 6;

const ReflectionWorld: React.FC = () => {
  const { scene } = useThree();
  useSceneState(scene, "c5-refl", () => ({ background: untone("#000000"), fog: null, environmentIntensity: 0 }));
  const L = useMemo(() => {
    const key = new THREE.DirectionalLight(), fill = new THREE.HemisphereLight(), rim = new THREE.DirectionalLight();
    return { key, fill, rim };
  }, []);
  // the room behind us: soft skylight from above / in front of him, a cool fill, a warm rim from the case lamp
  L.key.color.set("#f2eee6"); L.key.intensity = 2.0; L.key.position.set(MIRROR_AT[0] - 1.5, Y + 6, MIRROR_AT[2] + 5); L.key.target.position.set(...MIRROR_AT); L.key.target.updateMatrixWorld();
  L.fill.color.set("#dfe6f0"); L.fill.groundColor.set("#2a2c34"); L.fill.intensity = 0.9;
  L.rim.color.set("#ffd9a8"); L.rim.intensity = 1.6; L.rim.position.set(MIRROR_AT[0] + 3, Y + 3, MIRROR_AT[2] - 4); L.rim.target.position.set(...MIRROR_AT); L.rim.target.updateMatrixWorld();
  const phones = useMemo(() => Array.from({ length: 9 }, (_, i) => [7.2 + 3.6 * hash(i, 41), Y + 1.45 + 0.35 * hash(i, 42), MIRROR_AT[2] - 1.6 - 2.4 * hash(i, 43)] as V3), []);
  return (
    <>
      {Object.entries(L).map(([k, l]) => <primitive key={k} object={l} dispose={null} />)}
      <primitive object={L.key.target} dispose={null} />
      <primitive object={L.rim.target} dispose={null} />
      <Person spec={THIEF_COAT} pose={MONA_POSES.handsBack} t={0} position={MIRROR_AT} rotationY={-6} scale={GHOST_SCALE} expr={[[MONA_EXPRS.proud, 0.55], [MONA_EXPRS.innocent, 0.45]]} look={[8, 2]} blink={0} shadows={false} />
      {phones.map((p, i) => <PhoneGlow key={i} at={p} yaw={Math.PI} scale={1.1} />)}
    </>
  );
};
const _cam = new THREE.PerspectiveCamera(40, 1080 / 1920, 0.1, 100), _v = new THREE.Vector3();
const glassPoly = (c: CamState) => {
  applyCamera(_cam, c); _cam.updateProjectionMatrix();
  const pts = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([sx, sy]) => {
    _v.set(GLASS.c[0] + sx * GLASS.hw, GLASS.c[1] + sy * GLASS.hh, GLASS.c[2]).project(_cam);
    return `${((_v.x * 0.5 + 0.5) * 100).toFixed(2)}% ${((0.5 - _v.y * 0.5) * 100).toFixed(2)}%`;
  });
  return `polygon(${pts.join(", ")})`;
};
const REFL_SHOT: Shot = {
  id: "c5-reflection", from: T0, to: T1, ink: false, look: "interior", cam: CAM_GLASS, bloom: 0.3, smooth: SMOOTH,
  grade: lvGrade("modern"), dof: { blur: 2.5, focus: [MIRROR_AT[0], Y + 1.25 * GHOST_SCALE, MIRROR_AT[2]] },
  scene: () => <ReflectionWorld />,
};
const Reflection: React.FC<{ f: number; cam: CamState }> = ({ f, cam }) => {
  const k = ramp(f, REFL0, REFL1) * (1 - 0.25 * ramp(f, BC.his, BC.his + 20));
  if (f < REFL0 || k < 0.002) return null;
  return (
    <AbsoluteFill style={{ mixBlendMode: "screen", opacity: 0.72 * k, clipPath: glassPoly(cam), filter: "brightness(0.85) saturate(1.1) contrast(1.1)" }}>
      <Stage shot={REFL_SHOT} />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- the shot
export function morphShot(): Shot {
  return {
    id: "c5-morph", from: M0, to: M1, ink: false, look: "interior", bloom: 0.5, cam: CAM_MORPH, xfade: 12, smooth: SMOOTH,
    grade: (f) => ({ from: LV_GRADES.salon, to: TODAY_GRADE, t: ramp(f, ERA0 + 20, ERA1) }),
    dof: { blur: 3, focus: [9.3, Y + 1.3, -11.6] },
    scene: ({ f }) => (
      <>
        <SalonCarre era={eraAt(f)} mona="wall" glassBox={1} plaque={eraAt(f) < 0.3} lightScale={lerp(1, 1.4, eraAt(f))} />
        <FaceLights f={f} />
        <CrowdMorph f={f} />
        <Extras f={f} k={newK(f, EXTRA_SW)} />
      </>
    ),
  };
}

export function glassShot(): Shot {
  return {
    id: "c5-glass", from: T0, to: T1, ink: false, look: "interior", bloom: 0.5, cam: CAM_GLASS, xfade: 12, smooth: SMOOTH,
    grade: TODAY_GRADE,
    dof: { blur: (f) => 3 - 2 * ramp(f, BC.his - 10, BC.his + 10), focus: [GLASS.c[0], GLASS.c[1] - 0.3, GLASS.c[2]] },
    scene: ({ f }) => (
      <>
        <SalonCarre era={1} mona="wall" glassBox={1} plaque={false} lightScale={1.4} />
        <FaceLights f={f} />
      </>
    ),
    overlay: ({ f, cam }) => (
      <>
        <Reflection f={f} cam={cam} />
        <EndOverlay f={f} />
        <AlarmOverlay f={f} />
      </>
    ),
  };
}
