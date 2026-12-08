// GH04 shot 9b (owner: agent B): a friendly toy black bear (round body, round ears, tan muzzle, shiny button eyes)
// with a four-legged walk cycle, a head that can turn / dip, and a trout it can carry in its mouth.
// Bear space: origin on the ground under the body centre, +z = forward (the head), size ~1.25 m long, 0.85 m high.
// Geometry / materials built once per page; the pose is computed during render.
import React from "react";
import * as THREE from "three";
import { memo, V3 } from "./kit";

export const BEAR = { stride: 0.55, period: 0.9, mouth: [0, 0.6, 0.86] as V3 };
const mats = () => memo("lk-bear-mats", () => ({
  fur: new THREE.MeshStandardMaterial({ color: "#2e2926", roughness: 0.88 }),
  furHi: new THREE.MeshStandardMaterial({ color: "#3c3530", roughness: 0.9 }),
  muzzle: new THREE.MeshStandardMaterial({ color: "#b58a62", roughness: 0.85 }),
  nose: new THREE.MeshStandardMaterial({ color: "#141212", roughness: 0.3 }),
  eye: new THREE.MeshStandardMaterial({ color: "#1e1510", roughness: 0.22 }),
  shine: new THREE.MeshStandardMaterial({ color: "#d8d2c8", roughness: 0.4 }),
  inEar: new THREE.MeshStandardMaterial({ color: "#5a4a40", roughness: 0.9 }),
  claw: new THREE.MeshStandardMaterial({ color: "#d8cdb8", roughness: 0.6 }),
}));
const geos = () => memo("lk-bear-geos", () => {
  const sph = (r: number, w = 24, h = 16) => new THREE.SphereGeometry(r, w, h);
  return { body: sph(1, 32, 22), head: sph(1, 28, 20), ball: sph(1, 16, 12), leg: new THREE.CapsuleGeometry(0.085, 0.26, 6, 14), ear: new THREE.SphereGeometry(1, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62) };
});

export type BearProps = {
  position: V3; yaw: number;        // yaw in degrees (0 = facing +z)
  walk: number;                     // walk cycle phase in cycles (advance with distance / BEAR.stride)
  moving?: number;                  // 0..1 how much the legs swing (0 = standing)
  headYaw?: number; headDip?: number; // degrees
  carry?: React.ReactNode;          // something in the mouth (mouth space: origin between the jaws, +x across)
};
export const Bear: React.FC<BearProps> = ({ position, yaw, walk, moving = 1, headYaw = 0, headDip = 0, carry }) => {
  const M = mats(), G = geos();
  const p = walk * Math.PI * 2;
  const bob = 0.025 * Math.abs(Math.sin(p)) * moving, roll = 0.04 * Math.sin(p) * moving;
  // diagonal pairs move together (walk): FL + BR, FR + BL
  const legs: { x: number; z: number; ph: number; front: boolean }[] = [
    { x: 0.2, z: 0.32, ph: 0, front: true }, { x: -0.2, z: 0.32, ph: Math.PI, front: true },
    { x: 0.21, z: -0.33, ph: Math.PI, front: false }, { x: -0.21, z: -0.33, ph: 0, front: false },
  ];
  const D2R = Math.PI / 180;
  return (
    <group position={position} rotation={[0, yaw * D2R, 0]}>
      <group position={[0, bob, 0]} rotation={[0, 0, roll]}>
        {/* body: a big soft egg, the shoulders a little higher (hump) */}
        <mesh geometry={G.body} material={M.fur} position={[0, 0.56, -0.02]} scale={[0.34, 0.32, 0.56]} castShadow receiveShadow />
        <mesh geometry={G.ball} material={M.fur} position={[0, 0.66, 0.24]} scale={[0.3, 0.27, 0.3]} castShadow />
        <mesh geometry={G.ball} material={M.furHi} position={[0, 0.5, -0.5]} scale={[0.07, 0.07, 0.06]} castShadow />
        {legs.map((l, i) => {
          const sw = Math.sin(walk * Math.PI * 2 + l.ph) * 26 * moving;
          const lift = Math.max(0, Math.cos(walk * Math.PI * 2 + l.ph)) * 0.04 * moving;
          return (
            <group key={i} position={[l.x, 0.44 + lift, l.z]} rotation={[sw * D2R, 0, 0]}>
              <mesh geometry={G.leg} material={M.fur} position={[0, -0.2, 0]} scale={[l.front ? 1.05 : 1.15, 1, l.front ? 1.05 : 1.2]} castShadow />
              <mesh geometry={G.ball} material={M.fur} position={[0, -0.38, 0.045]} scale={[0.1, 0.06, 0.13]} castShadow />
              {[-0.045, 0, 0.045].map((cx, k) => <mesh key={k} geometry={G.ball} material={M.claw} position={[cx, -0.405, 0.165]} scale={[0.012, 0.01, 0.022]} />)}
            </group>
          );
        })}
        {/* head on a short neck */}
        <group position={[0, 0.7, 0.5]} rotation={[headDip * D2R, headYaw * D2R, 0]}>
          <mesh geometry={G.head} material={M.fur} position={[0, 0.02, 0.12]} scale={[0.24, 0.22, 0.23]} castShadow />
          <mesh geometry={G.ball} material={M.muzzle} position={[0, -0.04, 0.3]} scale={[0.12, 0.095, 0.13]} castShadow />
          <mesh geometry={G.ball} material={M.nose} position={[0, 0.0, 0.42]} scale={[0.048, 0.036, 0.03]} />
          <mesh geometry={G.ball} material={M.nose} position={[0, -0.07, 0.385]} scale={[0.04, 0.008, 0.02]} />
          {[-1, 1].map((s) => (
            <group key={s}>
              <mesh geometry={G.ball} material={M.eye} position={[s * 0.1, 0.07, 0.303]} scale={0.033} />
              <mesh geometry={G.ball} material={M.shine} position={[s * 0.1 + 0.009, 0.082, 0.33]} scale={0.0055} />
              <group position={[s * 0.17, 0.2, 0.06]} rotation={[-0.2, 0, -s * 0.45]}>
                <mesh geometry={G.ball} material={M.fur} scale={[0.075, 0.075, 0.04]} castShadow />
                <mesh geometry={G.ball} material={M.inEar} position={[0, 0.005, 0.022]} scale={[0.045, 0.045, 0.02]} />
              </group>
            </group>
          ))}
          <group position={[0, -0.08, 0.36]}>{carry}</group>
        </group>
      </group>
    </group>
  );
};
/** world position of the bear's mouth (approximate: head unturned) */
export function bearMouth(position: V3, yaw: number, headDip = 0): V3 {
  const a = (yaw * Math.PI) / 180, d = (headDip * Math.PI) / 180;
  const fz = 0.5 + Math.cos(d) * 0.36, fy = 0.7 - 0.08 - Math.sin(d) * 0.36;
  return [position[0] + Math.sin(a) * fz, position[1] + fy, position[2] + Math.cos(a) * fz];
}
