// Video 02 "Mona Lisa" — part B helpers (owner: the shotsB agent): maths, grades, extra poses, people placed in odd
// frames (lying on a bed), and the small set pieces part B builds locally: a candle, a magnifier, Napoleon's bicorne
// (generic toy), the 1911 glass box carried by hand, a stepladder, the attic door and the trunk's keyhole.
// Render-safe: geometry / materials are created in useMemo or module caches, every per-frame value is set in render.
import React, { useMemo } from "react";
import * as THREE from "three";
import type { GradeParams } from "../../engine/grade";
import type { V3 } from "../../engine/camera";
import type { IK, Mats, PoseDef, PoseFn } from "../../cast3d/rig";
import { DIM } from "../../cast3d/rig";
import { Person, PersonProps, personPoint } from "../../cast3d/Person";
import type { PersonSpec } from "../../cast3d/spec";
import { Kit, kitMeshes } from "../../world/louvre/kit";

// ================================================================ maths
export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** 0..1 between frames a and b (linear) */
export const ramp = (f: number, a: number, b: number) => clamp01((f - a) / (b - a));
/** 0..1 between frames a and b (smoothstep) */
export const sramp = (f: number, a: number, b: number) => { const t = ramp(f, a, b); return t * t * (3 - 2 * t); };
/** up between a..b, down between c..d */
export const bump = (f: number, a: number, b: number, c: number, d: number) => sramp(f, a, b) * (1 - sramp(f, c, d));
export const mix3 = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const add3 = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const sub3 = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const len3 = (a: V3) => Math.hypot(a[0], a[1], a[2]);
export const nrm3 = (a: V3): V3 => { const l = len3(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const toV3 = (v: THREE.Vector3): V3 => [v.x, v.y, v.z];
/** yaw (degrees, Person rotationY) that turns a person at `from` to face `to` */
export const faceYaw = (from: V3, to: V3) => (Math.atan2(to[0] - from[0], to[2] - from[2]) * 180) / Math.PI;
/** knock jolt: decaying alternating shake after each hit frame (-1..1) */
export const jolts = (f: number, hits: number[], len = 8) => {
  let a = 0;
  for (const h of hits) { const n = f - h; if (n >= 0 && n < len) a += (n % 2 ? -1 : 1) * Math.pow(1 - n / len, 1.6); }
  return a;
};
/** a talking mouth: 0..1 open, irregular, only between f0 and f1 */
export const talk = (f: number, f0: number, f1: number, amp = 1) => {
  if (f < f0 || f > f1) return 0;
  const e = sramp(f, f0, f0 + 5) * (1 - sramp(f, f1 - 5, f1));
  return e * amp * (0.45 + 0.55 * Math.abs(Math.sin(f * 0.61) * Math.sin(f * 0.23 + 1.3)));
};

// ================================================================ grades
const ID = [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1];
const curve = (d: number[]) => ID.map((v, i) => +(v + (d[i] ?? 0)).toFixed(4));
/** memories and thoughts: warm sepia, lifted blacks, soft shoulder, heavy vignette */
export const SEPIA: GradeParams = {
  ky: curve([0.07, 0.05, 0.022, 0.0, -0.008, -0.02, -0.06]), sat: [0.2, 0.22, 0.18],
  tintS: [-0.035, 0.022], tintM: [-0.055, 0.03], tintH: [-0.04, 0.016], vig: [0.62, 0.22],
};
/** the attic at dusk with the candle: warm mids, cool shadows from the window */
export const ATTIC_GRADE: GradeParams = {
  ky: curve([0.016, 0.004, -0.012, -0.004, 0.016, 0.008, -0.01]), sat: [0.9, 1.08, 1.04],
  tintS: [0.03, -0.006], tintM: [-0.016, 0.01], tintH: [-0.026, 0.012], vig: [0.34, 0.3],
};
/** the hotel room in the evening after the dealers left: dimmer, bluer shadows */
export const HOTEL_EVE: GradeParams = {
  ky: curve([0.016, 0.0, -0.02, -0.02, 0.0, 0.0, -0.012]), sat: [0.86, 0.98, 1.0],
  tintS: [0.04, -0.004], tintM: [0.006, 0.0], tintH: [-0.02, 0.012], vig: [0.36, 0.3],
};

// ================================================================ poses (person space: +z forward, +x = the person's LEFT)
const feet = { hipL: [0, 0, 3] as V3, hipR: [0, 0, -3] as V3 };
const arm0 = { shL: [2, 0, 7] as V3, shR: [2, 0, -7] as V3, elL: -12, elR: -12 };
/** waving goodbye with the right hand, beside the head */
export const WAVE: PoseFn = (t) => {
  const s = Math.sin(2 * Math.PI * 2.1 * t);
  return { ...arm0, ...feet, spine: [-2, -5, 0], head: [-4, 6, 0], ikR: { hand: [-0.37, 1.06 + 0.012 * s, 0.1], pole: [-0.9, -0.2, -0.3], rot: [0, 0, -15 + 30 * s] } };
};
/** right hand flat on the heart (proud, "for Italy") — use as an "armR" layer */
export const HAND_CHEST: PoseDef = { ikR: { hand: [0.05, 0.84, 0.25], pole: [-0.8, 0.0, -0.4], rot: [0, -20, -80] } };
/** a polite little bow, hands at the sides */
export const BOW: PoseDef = { ...arm0, ...feet, spine: [14, 0, 0], neck: [6, 0, 0], head: [10, 0, 0] };
/** bending over a table / bed with a magnifier in the right hand, left hand on the knee-high edge */
export const MAGNIFY: PoseDef = {
  hipL: [-14, 0, 6], knL: 22, ftL: -8, hipR: [-14, 0, -6], knR: 22, ftR: -8, root: [0, -0.03, -0.04],
  spine: [30, 0, 0], neck: [0, 0, 0], head: [-6, 0, 0],
  ikR: { hand: [-0.06, 0.68, 0.46], pole: [-0.8, 0.0, -0.1], rot: [-40, 0, -20] },
  ikL: { hand: [0.2, 0.62, 0.36], pole: [0.8, 0.2, -0.1], rot: [-60, 0, 0] },
};
/** holding a panel by its sides (half width hx) in front, low enough to see the face above it */
export const holdPanel = (hx: number, y = 0.62, z = 0.27): PoseDef => ({
  ...feet, spine: [-2, 0, 0], head: [-2, 0, 0],
  ikL: { hand: [hx, y, z], pole: [0.9, 0.2, -0.3], rot: [0, 0, 80] },
  ikR: { hand: [-hx, y, z], pole: [-0.9, 0.2, -0.3], rot: [0, 0, -80] },
});
/** sitting on the floor, knees up, back against something (lean > 0: leaning back, relaxed) */
export const sitFloor = (lean = 1): PoseDef => ({
  root: [0, -0.38, -0.06], hipL: [-118, 0, 14], knL: 98, ftL: 18, hipR: [-118, 0, -14], knR: 98, ftR: 18,
  spine: [lerp(20, -6, lean), 0, 0], neck: [lerp(8, -2, lean), 0, 0], head: [lerp(14, -6, lean), 0, 0],
  ikL: { hand: [0.17, lerp(0.4, 0.42, lean), lerp(0.38, 0.32, lean)], pole: [0.7, 0.3, 0.0], rot: [-40, 0, 0] },
  ikR: { hand: [-0.17, lerp(0.4, 0.42, lean), lerp(0.38, 0.32, lean)], pole: [-0.7, 0.3, 0.0], rot: [-40, 0, 0] },
});
/** reclining on a bed / sitting up in it: legs straight forward with hip flex `flex` deg; hands on the belly */
export const inBed = (flex: number, hands = 1): PoseDef => ({
  hipL: [-flex, 0, 5], knL: 4, ftL: -10, hipR: [-flex, 0, -5], knR: 4, ftR: -10,
  ...(hands > 0.5 ? {
    ikL: { hand: [0.09, 0.62, 0.24], pole: [0.8, 0.4, -0.2], rot: [-70, 0, 0] },
    ikR: { hand: [-0.09, 0.6, 0.25], pole: [-0.8, 0.4, -0.2], rot: [-70, 0, 0] },
  } : { ...arm0, shL: [-14, 0, 22], shR: [-14, 0, -22], elL: -30, elR: -30 }),
});
/** carrying a big flat box (glass case) by its sides, half width hx, centre height y, forward z */
export const holdWide = (hx: number, y: number, z: number): PoseDef => ({
  ...feet, spine: [-3, 0, 0], neck: [-3, 0, 0], head: [-4, 0, 0],
  ikL: { hand: [hx, y, z], pole: [0.9, -0.2, -0.5], rot: [0, 0, 85] },
  ikR: { hand: [-hx, y, z], pole: [-0.9, -0.2, -0.5], rot: [0, 0, -85] },
});
/** hand up to shade the eyes from a bright light (right hand) */
export const SHADE_EYES: PoseDef = { ikR: { hand: [-0.13, 1.04, 0.33], pole: [-0.9, -0.3, -0.3], rot: [-80, 0, -20] } };

// ================================================================ a person in an arbitrary frame (lying / tilted)
/** a person whose root sits inside an outer transform: pivot (world) + tilt about the person's x (deg, + = lean back)
 *  + yaw (deg); `pivotLocal` is the pivot point in person space (the hips for lying down) */
export type Framed = { p: PersonProps; pivot: V3; pivotLocal: V3; tilt: number; yaw: number };
const _e = new THREE.Euler();
export const framedMatrix = (o: Framed) => new THREE.Matrix4()
  .compose(new THREE.Vector3(...o.pivot), new THREE.Quaternion().setFromEuler(_e.set((-o.tilt * Math.PI) / 180, (o.yaw * Math.PI) / 180, 0, "YXZ")), new THREE.Vector3(1, 1, 1))
  .multiply(new THREE.Matrix4().makeTranslation(-o.pivotLocal[0], -o.pivotLocal[1], -o.pivotLocal[2]));
/** world point of a person-space point on a bone of a framed person */
export const framedPoint = (o: Framed, bone: Parameters<typeof personPoint>[1], local: V3 = [0, 0, 0]): V3 =>
  toV3(personPoint({ ...o.p, position: [0, 0, 0], rotationY: 0 }, bone, local).applyMatrix4(framedMatrix(o)));
export const framedHead = (o: Framed): V3 => framedPoint(o, "head", [0, DIM.headC, 0]);
export const FramedPerson: React.FC<{ o: Framed }> = ({ o }) => (
  <group matrixAutoUpdate={false} matrix={framedMatrix(o)}>
    <Person {...o.p} position={[0, 0, 0]} rotationY={0} />
  </group>
);
/** world head centre of a normally placed person */
export const headOf = (p: PersonProps): V3 => toV3(personPoint(p, "head", [0, DIM.headC, 0]));
/** a world point in a person's space (for IK goals: reach a world point) */
export const toPersonSpace = (p: PersonProps, w: V3): V3 => {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(...(p.position ?? [0, 0, 0])), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ((p.rotationY ?? 0) * Math.PI) / 180), new THREE.Vector3().setScalar((p.scale ?? 1) * (p.spec.height ?? 1)));
  return toV3(new THREE.Vector3(...w).applyMatrix4(m.invert()));
};
export const ik = (hand: V3, pole: V3, rot?: V3): IK => ({ hand, pole, rot });

// ================================================================ Napoleon (a generic toy in a bicorne, no likeness)
export const NAPOLEON: PersonSpec = {
  id: "bicorne", head: "#d8b08a", headShape: "round",
  face: { eyeScale: 0.98, browW: 1.15, stubble: 0 }, brow: "#3a2a1e",
  hair: { kind: "fringe", color: "#3a2a1e" },
  top: { kind: "coat", color: "#2c3550", sleeves: "long", inner: "#ece6d6", buttons: "#c9a24a", collar: true },
  bottom: { kind: "trousers", color: "#e6dfcf" }, shoes: { kind: "boots", color: "#17140f" },
  belt: "#e6dfcf", build: 1.02, height: 0.96, seed: 790,
};
/** the bicorne, worn sideways, for <Person attach>: put it on the head bone */
export const Bicorne: React.FC<{ M: Mats; color?: string }> = ({ M, color = "#1b1a1d" }) => {
  const g = useMemo(() => {
    const w = 0.9, h = 0.34, s = new THREE.Shape();
    s.moveTo(-w / 2, 0.02);
    s.quadraticCurveTo(-w * 0.34, h * 1.05, 0, h);
    s.quadraticCurveTo(w * 0.34, h * 1.05, w / 2, 0.02);
    s.quadraticCurveTo(0, h * 0.42, -w / 2, 0.02);
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.02, bevelSegments: 3, curveSegments: 24 });
    geo.translate(0, 0, -0.08);
    return geo;
  }, []);
  const mats = useMemo(() => ({
    felt: new THREE.MeshStandardMaterial({ color, roughness: 0.85 }),
    trim: new THREE.MeshStandardMaterial({ color: "#2a2724", roughness: 0.7 }),
  }), [color]);
  return (
    <group matrixAutoUpdate={false} matrix={M.head}>
      <mesh geometry={g} material={mats.felt} position={[0, DIM.headC + DIM.headR * 0.62, -0.01]} castShadow receiveShadow />
      {/* a plain dark cockade loop on the front (no colours, no insignia) */}
      <mesh material={mats.trim} position={[0.13, DIM.headC + DIM.headR * 0.62 + 0.17, 0.1]} rotation={[Math.PI / 2, 0, 0]} castShadow><cylinderGeometry args={[0.035, 0.035, 0.02, 16]} /></mesh>
    </group>
  );
};

// ================================================================ local props
/** a candle stub on a saucer; k 0..1 grows the flame and its light (flicker from f) */
export const Candle: React.FC<{ at: V3; k: number; f: number; I?: number; shadow?: boolean }> = ({ at, k, f, I = 3.2, shadow = true }) => {
  const parts = useMemo(() => {
    const kit = new Kit();
    kit.cyl("brass", 0.07, 0.075, 0.012, [0, 0.006, 0], "#b8903e", { seg: 20 });
    kit.add("brass", new THREE.TorusGeometry(0.03, 0.006, 6, 14, Math.PI), "#b8903e", new THREE.Matrix4().makeTranslation(0.085, 0.012, 0).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)));
    kit.cyl("satin", 0.024, 0.024, 0.085, [0, 0.055, 0], "#efe6d0", { seg: 14 });
    kit.cyl("matte", 0.0028, 0.0028, 0.014, [0, 0.104, 0], "#1a1410", { seg: 5 });
    const meshes = kitMeshes(kit.build(), "warm");
    const flame = new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffb25a").multiplyScalar(7) });
    const core = new THREE.MeshBasicMaterial({ color: new THREE.Color("#fff0c8").multiplyScalar(9) });
    const light = new THREE.PointLight("#ffae5e", 0, 5.5, 2);
    light.castShadow = shadow; light.shadow.mapSize.set(512, 512); light.shadow.bias = -0.004; light.shadow.radius = 5; light.shadow.camera.near = 0.03;
    return { meshes, flame, core, light };
  }, [shadow]);
  const fl = 0.86 + 0.09 * Math.sin(f * 0.83) * Math.sin(f * 0.31 + 1.7) + 0.05 * Math.sin(f * 2.1);
  const kk = clamp01(k);
  parts.light.intensity = I * kk * fl;
  parts.light.castShadow = shadow && kk > 0.02;
  const sway = 0.006 * Math.sin(f * 0.37) + 0.004 * Math.sin(f * 1.3);
  return (
    <group position={at}>
      {parts.meshes.map((m, i) => <primitive key={i} object={m} />)}
      {kk > 0.01 ? <>
        <mesh material={parts.flame} position={[sway, 0.128, 0]} scale={[kk, kk * (1.0 + 0.12 * fl), kk]}><sphereGeometry args={[0.011, 12, 10]} /></mesh>
        <mesh material={parts.flame} position={[sway * 1.5, 0.142, 0]} scale={[kk * 0.7, kk * 1.9 * fl, kk * 0.7]}><sphereGeometry args={[0.009, 10, 8]} /></mesh>
        <mesh material={parts.core} position={[sway * 0.5, 0.12, 0]} scale={[kk, kk, kk]}><sphereGeometry args={[0.005, 8, 6]} /></mesh>
      </> : null}
      <primitive object={parts.light} position={[sway, 0.16, 0]} />
    </group>
  );
};

/** a reading magnifier (brass ring, glass, dark handle); local origin at the grip, lens along +y */
export const Magnifier: React.FC<{ matrix: THREE.Matrix4 }> = ({ matrix }) => {
  const m = useMemo(() => {
    const kit = new Kit();
    kit.add("brass", new THREE.TorusGeometry(0.055, 0.007, 8, 28), "#c8a24e", new THREE.Matrix4().makeTranslation(0, 0.13, 0));
    kit.cyl("satin", 0.009, 0.011, 0.085, [0, 0.035, 0], "#2a1a12", { seg: 10 });
    kit.cyl("brass", 0.011, 0.011, 0.012, [0, 0.074, 0], "#c8a24e", { seg: 10 });
    return { meshes: kitMeshes(kit.build(), "warm"), glass: new THREE.MeshStandardMaterial({ color: "#dfeee8", transparent: true, opacity: 0.22, roughness: 0.03, metalness: 0.1, depthWrite: false, side: THREE.DoubleSide }) };
  }, []);
  return (
    <group matrixAutoUpdate={false} matrix={matrix}>
      {m.meshes.map((x, i) => <primitive key={i} object={x} />)}
      <mesh material={m.glass} position={[0, 0.13, 0]} renderOrder={6}><circleGeometry args={[0.051, 28]} /></mesh>
    </group>
  );
};

/** the 1911 protective glass box (as the Louvre's: W x H x D, wooden case, glass front), centred at the origin, the
 *  open back toward -z */
export const GLASS_BOX = { W: 0.93, H: 1.19, D: 0.2 };
export const GlassBoxHeld: React.FC<{ matrix?: THREE.Matrix4; position?: V3; rotationY?: number }> = ({ matrix, position, rotationY = 0 }) => {
  const m = useMemo(() => {
    const { W, H, D } = GLASS_BOX, t = 0.045, c = "#2a1a10", kit = new Kit();
    kit.box("matte", [W, t, D], [0, H / 2 - t / 2, 0], c, { r: 0.008 });
    kit.box("matte", [W, t, D], [0, -H / 2 + t / 2, 0], c, { r: 0.008 });
    kit.box("matte", [t, H, D], [W / 2 - t / 2, 0, 0], c, { r: 0.008 });
    kit.box("matte", [t, H, D], [-W / 2 + t / 2, 0, 0], c, { r: 0.008 });
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) kit.cyl("brass", 0.012, 0.012, 0.01, [sx * (W / 2 - t / 2), sy * (H / 2 - t / 2), D / 2 + 0.005], "#c8a050", { rot: [Math.PI / 2, 0, 0], seg: 10 });
    const glass = new THREE.MeshStandardMaterial({ color: "#e8f4f0", transparent: true, opacity: 0.16, roughness: 0.03, metalness: 0.1, depthWrite: false, side: THREE.DoubleSide });
    return { meshes: kitMeshes(kit.build(), "warm"), glass };
  }, []);
  const inner = (
    <>
      {m.meshes.map((x, i) => <primitive key={i} object={x} />)}
      <mesh material={m.glass} position={[0, 0, GLASS_BOX.D / 2 - 0.012]} renderOrder={5}><planeGeometry args={[GLASS_BOX.W - 0.06, GLASS_BOX.H - 0.06]} /></mesh>
    </>
  );
  return matrix ? <group matrixAutoUpdate={false} matrix={matrix}>{inner}</group> : <group position={position} rotation={[0, (rotationY * Math.PI) / 180, 0]}>{inner}</group>;
};

/** a wooden stepladder: its top step (height h) centred at the origin's x/z, front = +z */
export const StepLadder: React.FC<{ at: V3; rotationY?: number; h?: number }> = ({ at, rotationY = 0, h = 1.0 }) => {
  const meshes = useMemo(() => {
    const kit = new Kit(), w = "#9a7650", d = "#7a5a3a", sp = 0.42;
    for (const sx of [-1, 1]) {
      kit.rod("satin", [sx * sp / 2, 0, 0.34], [sx * sp / 2 * 0.86, h, 0.02], 0.022, w, 8);
      kit.rod("satin", [sx * sp / 2, 0, -0.38], [sx * sp / 2 * 0.86, h, -0.04], 0.02, d, 8);
    }
    for (let i = 1; i <= 3; i++) { const t = i / 4; kit.box("satin", [sp * (1 - 0.14 * t), 0.03, 0.12], [0, h * t, 0.34 - 0.32 * t], w, { r: 0.006 }); }
    kit.box("satin", [sp * 0.95, 0.04, 0.3], [0, h + 0.02, -0.01], w, { r: 0.008 });
    return kitMeshes(kit.build(), "warm");
  }, [h]);
  return <group position={at} rotation={[0, (rotationY * Math.PI) / 180, 0]}>{meshes.map((m, i) => <primitive key={i} object={m} />)}</group>;
};

/** a closed plank door with a casing, flat against a wall (local origin: bottom centre on the wall, front = +z) */
export const WallDoor: React.FC<{ at: V3; rotationY: number; w?: number; h?: number; jolt?: number }> = ({ at, rotationY, w = 0.74, h = 1.88, jolt = 0 }) => {
  const meshes = useMemo(() => {
    const kit = new Kit(), wood = "#6e4c30", dark = "#4e3420", cas = "#e6dcc4";
    kit.box("satin", [w + 0.18, 0.1, 0.03], [0, h + 0.05, 0.015], cas, { r: 0.008 });
    for (const sx of [-1, 1]) kit.box("satin", [0.09, h + 0.05, 0.03], [sx * (w / 2 + 0.045), (h + 0.05) / 2, 0.015], cas, { r: 0.008 });
    kit.box("matte", [w, h, 0.012], [0, h / 2, 0.006], "#2a1e16");
    return { frame: kitMeshes(kit.build(), "warm"), leaf: (() => {
      const k2 = new Kit();
      k2.box("satin", [w - 0.02, h - 0.02, 0.04], [0, h / 2, 0.035], wood, { r: 0.01 });
      for (const y of [0.45, 1.35]) k2.box("satin", [w - 0.22, y < 1 ? 0.6 : 0.7, 0.014], [0, y, 0.058], dark, { r: 0.006 });
      k2.sphere("brass", 0.028, [w / 2 - 0.09, 0.98, 0.075], "#c9a24a");
      k2.box("brass", [0.04, 0.12, 0.01], [w / 2 - 0.09, 0.93, 0.058], "#b08a40");
      return kitMeshes(k2.build(), "warm");
    })() };
  }, [w, h]);
  return (
    <group position={at} rotation={[0, (rotationY * Math.PI) / 180, 0]}>
      {meshes.frame.map((m, i) => <primitive key={i} object={m} />)}
      <group position={[jolt * 0.003, 0, jolt * 0.004]}>{meshes.leaf.map((m, i) => <primitive key={i} object={m} />)}</group>
    </group>
  );
};

/** a black keyhole (circle + slot) on a surface facing +z */
export const Keyhole: React.FC<{ at: V3; rotationY?: number; s?: number }> = ({ at, rotationY = 0, s = 1 }) => {
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color: "#020101" }), []);
  const g = useMemo(() => {
    const sh = new THREE.Shape();
    sh.absarc(0, 0.006, 0.0085, -Math.PI * 0.32, Math.PI * 1.32, false);
    sh.lineTo(-0.0055, -0.016); sh.lineTo(0.0055, -0.016);
    return new THREE.ShapeGeometry(sh, 24);
  }, []);
  return <mesh geometry={g} material={mat} position={at} rotation={[0, (rotationY * Math.PI) / 180, 0]} scale={s} />;
};
