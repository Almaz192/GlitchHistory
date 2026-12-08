// Shot 3 (b): "Then his own father and brother came to the island and called out to him through loudspeakers".
// Two Japanese civilians of the 1950s stand at the jungle edge where the village path enters the trees (+x, beyond
// the fire), at night: the only light is the kerosene lantern the FATHER holds up between them (warm, from below), the
// rest is dark jungle (owner 2026-11-29: no searchlight). FATHER: older, grey, glasses, dark overcoat, felt hat, one
// hand cupped at his mouth; BROTHER: light coat, a megaphone at his mouth. They call (mouths open on the words), the
// hero watches from the fire, then turns away. Beige-tone heads per the cast palette; no names anywhere.
// Render-safe: geometry / materials / lights created in useMemo, every matrix and value set during render.
import React, { useMemo } from "react";
import * as THREE from "three";
import type { V3 } from "../../engine/camera";
import { Person, personPoint, personRig } from "../../cast3d/Person";
import type { PersonProps } from "../../cast3d/Person";
import type { PersonSpec } from "../../cast3d/spec";
import { DIM, fk } from "../../cast3d/rig";
import * as P from "../../cast3d/parts";
import { KeroseneLamp } from "../../world/fire";
import { T } from "./timeline";
import { B, clamp01, ramp } from "./shots34_plan";

// ================================================================ presets (new, video 01 only)
/** the father, ~1959: older, greyed, glasses, dark overcoat (felt hat added below, the cast has no hat kind for it) */
export const FATHER: PersonSpec = {
  id: "father", head: "#c9a582", headOld: "#c2ab92", headShape: "egg",
  face: { stubble: 0.15, browW: 1.15, eyeScale: 0.95 }, brow: "#2b1e17", browOld: "#cfc8bd",
  hair: { kind: "crop", color: "#2a1f19", colorOld: "#c8c2b8" },
  top: { kind: "coat", color: "#4f4b46", sleeves: "long", inner: "#d9d3c5", buttons: "#262220" },
  bottom: { kind: "trousers", color: "#3f3c39" }, shoes: { kind: "shoes", color: "#2a2522" },
  glasses: "#2b2622", age: 0.78, seed: 611,
};
/** his younger brother: light coat over a white shirt, dark crop, a megaphone */
export const BROTHER: PersonSpec = {
  id: "brother", head: "#ddb089", headShape: "round", face: { eyeScale: 1.02 },
  hair: { kind: "crop", color: "#211813" },
  top: { kind: "coat", color: "#8a7656", sleeves: "long", inner: "#ece6d8", buttons: "#3a3026" },
  bottom: { kind: "trousers", color: "#4b4a4e" }, shoes: { kind: "shoes", color: "#2e2824" },
  age: 0.18, seed: 612,
};

// ================================================================ where / when
export const FAM = {
  father: [6.0, 0, -0.42] as V3, brother: [6.28, 0, 0.36] as V3,
  rot: -104,                                  // facing the clearing, a little toward the camera side (-z)
  in: B.inFire + 2, out: B.trick2 + 6,        // present while the camera can see the path
  mid: [6.14, 1.12, -0.03] as V3,             // camera target between their faces
};
/** "calling" strength: a swell on each word they shout */
const CALLS = ["father#1", "brother#1", "came#1", "island#3", "called#2", "out#1", "him#2", "through#1", "loudspeakers#1"].map((w) => T.at(w));
const callAt = (f: number, lag = 0) => { let c = 0; for (const w of CALLS) if (f >= w + lag - 1) c = Math.max(c, Math.exp(-(f - w - lag + 1) / 7)); return f > B.loud + 30 ? c * (1 - ramp(f, B.loud + 30, B.loud + 44)) : c; };

export function fatherProps(f: number): PersonProps {
  const c = callAt(f, 2);
  return {
    spec: FATHER, pose: "stand", t: f / 30 + 0.7, position: FAM.father, rotationY: FAM.rot + 4,
    expr: [["sad", 1 - 0.5 * c], ["surprised", 0.5 * c]], look: [-6, 4 + 6 * c], catchlight: 0.9,
    // right hand cupped at the mouth, left hand holding the lantern up between him and his son
    reachR: { hand: [-0.12, 1.1, 0.3], pole: [-0.6, 0.7, -0.2], rot: [0, 0, -20] },
    reachL: { hand: [0.27, 1.16, 0.34], pole: [0.7, 0.4, -0.3], rot: [0, 0, 0] },
  };
}
export function brotherProps(f: number): PersonProps {
  const c = callAt(f);
  return {
    spec: BROTHER, pose: "stand", t: f / 30 + 1.9, position: FAM.brother, rotationY: FAM.rot - 6,
    expr: [["determined", 1 - 0.5 * c], ["surprised", 0.5 * c]], look: [-4, 3 + 5 * c], catchlight: 0.9,
    reachL: { hand: [0.12, 1.02, 0.36], pole: [0.6, 0.5, -0.2], rot: [-80, 0, 0] },
  };
}

// ================================================================ props: felt hat, megaphone
const R0 = DIM.headR;
const D2R = Math.PI / 180;
/** world matrix of a person's head centre (head bone space at headC, scaled to the head shape) */
function headMatrix(p: PersonProps) {
  const rig = personRig(p), M = fk(rig);
  const root = new THREE.Matrix4().compose(new THREE.Vector3(...(p.position ?? [0, 0, 0])),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (p.rotationY ?? 0) * D2R), new THREE.Vector3().setScalar((p.scale ?? 1) * (p.spec.height ?? 1)));
  const s = P.SHAPE[p.spec.headShape ?? "round"];
  return root.multiply(M.head).multiply(new THREE.Matrix4().compose(new THREE.Vector3(0, DIM.headC, 0), new THREE.Quaternion(), new THREE.Vector3(...s)));
}
const hatGeos = () => ({
  crown: P.lathe("fedoraCrown", [[R0 * 0.86, R0 * 0.52], [R0 * 0.87, R0 * 0.68], [R0 * 0.82, R0 * 0.96], [R0 * 0.62, R0 * 1.1], [R0 * 0.34, R0 * 1.06], [0, R0 * 1.09]], 1, 1, 40),
  band: P.lathe("fedoraBand", [[R0 * 0.865, R0 * 0.53], [R0 * 0.885, R0 * 0.53], [R0 * 0.885, R0 * 0.66], [R0 * 0.872, R0 * 0.665]], 1, 1, 40),
  brim: P.lathe("fedoraBrim", [[R0 * 0.8, R0 * 0.52], [R0 * 1.2, R0 * 0.5], [R0 * 1.5, R0 * 0.56], [R0 * 1.52, R0 * 0.585], [R0 * 1.2, R0 * 0.53], [R0 * 0.8, R0 * 0.555]], 1, 1, 40),
});
const megaGeos = () => ({
  horn: P.lathe("megaHorn", [[0.03, 0], [0.034, 0.05], [0.07, 0.2], [0.13, 0.34], [0.135, 0.35], [0.125, 0.35], [0.064, 0.2], [0.026, 0.05]], 1, 1, 32),
  rim: P.lathe("megaRim", [[0.13, 0.335], [0.142, 0.345], [0.142, 0.36], [0.128, 0.36]], 1, 1, 32),
  grip: P.rbox(0.035, 0.11, 0.045, 0.012),
});

export const Family: React.FC<{ f: number }> = ({ f }) => {
  const mats = useMemo(() => ({
    hat: new THREE.MeshStandardMaterial({ color: "#3d3933", roughness: 0.85, side: THREE.DoubleSide }),
    band: new THREE.MeshStandardMaterial({ color: "#1f1c19", roughness: 0.8 }),
    horn: new THREE.MeshStandardMaterial({ color: "#d9d3c4", roughness: 0.55, side: THREE.DoubleSide }),
    rim: new THREE.MeshStandardMaterial({ color: "#7a2e26", roughness: 0.6 }),
    grip: new THREE.MeshStandardMaterial({ color: "#2b2724", roughness: 0.6 }),
  }), []);
  const hg = useMemo(hatGeos, []), mg = useMemo(megaGeos, []);
  if (f < FAM.in || f >= FAM.out) return null;
  const fp = fatherProps(f), bp = brotherProps(f);
  // the lantern hangs from the father's left hand (its handle top is ~0.35 m above its base)
  const hand = personPoint(fp, "haL", [0, -0.045, 0.004]);
  const lampAt: V3 = [hand.x, hand.y - 0.33, hand.z];
  const hat = headMatrix(fp), head = headMatrix(bp);
  // megaphone: in front of the brother's mouth along the head's forward axis (head space z), horn axis = +z
  // turned a little to his left (away from the lens) so his face still shows beside it
  const mega = head.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(R0 * 0.22, -R0 * 0.32, R0 * 0.78), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 + 0.12, 0, 0.0)).premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.5)), new THREE.Vector3(1, 1, 1)));
  return (
    <>
      <Person {...fp} />
      <Person {...bp} />
      <group matrixAutoUpdate={false} matrix={hat}>
        <mesh geometry={hg.crown} material={mats.hat} castShadow receiveShadow />
        <mesh geometry={hg.band} material={mats.band} castShadow />
        <mesh geometry={hg.brim} material={mats.hat} castShadow receiveShadow />
      </group>
      <group matrixAutoUpdate={false} matrix={mega}>
        <mesh geometry={mg.horn} material={mats.horn} castShadow receiveShadow />
        <mesh geometry={mg.rim} material={mats.rim} castShadow />
        <mesh geometry={mg.grip} material={mats.grip} position={[0, 0.08, -0.05]} castShadow />
      </group>
      <KeroseneLamp at={lampAt} rot={0.4} intensity={1} light={3.2} />
    </>
  );
};
export const familyCall = (f: number) => clamp01(callAt(f));
