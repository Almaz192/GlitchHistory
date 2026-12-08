// Placeholder cast for the journey worlds (the real 3D cast comes from src/cast3d): a round single-colour head on a soft
// capsule body (~2.5 heads tall), optional hat / beard, standing, walking (leg swing + bob) or seated; and a mule.
import React from "react";
import * as THREE from "three";
import { Geo, JM, V3 } from "./kit";
import { memo } from "../util";

export type Hat = "cap" | "bowler" | "beret" | "kepi" | null;
export type StandProps = {
  at: V3; rot?: number; head?: string; body?: string; legs?: string; hat?: Hat; hatCol?: string; beard?: boolean;
  sit?: boolean; walk?: number;      // walk phase in radians (advance ~ distance * 3.2)
  scale?: number;
};
const headGeo = () => memo("jph-head", () => new THREE.SphereGeometry(0.3, 32, 20));
const bodyGeo = () => memo("jph-body", () => new THREE.CapsuleGeometry(0.24, 0.42, 6, 16));
const legGeo = () => memo("jph-leg", () => { const g = new THREE.CapsuleGeometry(0.085, 0.32, 4, 10); g.translate(0, -0.25, 0); return g; });
const hatGeo = (h: Exclude<Hat, null>) => memo(`jph-hat-${h}`, () => {
  const G = new Geo(), c = "#ffffff";
  if (h === "bowler") { G.sphere(0.27, [0, 0.02, 0], c, [1, 0.8, 1]); G.cyl(0.4, 0.4, 0.03, [0, 0, 0], c, [0, 0, 0], 24); }
  if (h === "cap") { G.sphere(0.31, [0, 0.0, 0], c, [1, 0.55, 1]); G.box(0.36, 0.03, 0.22, [0, -0.03, 0.27], c, [0.15, 0, 0], 0.012); }
  if (h === "beret") { G.sphere(0.33, [0, 0.03, -0.03], c, [1.05, 0.38, 1.05]); }
  if (h === "kepi") { G.cyl(0.25, 0.28, 0.22, [0, 0.06, 0], c, [0.1, 0, 0], 20); G.box(0.32, 0.025, 0.18, [0, -0.04, 0.26], c, [0.2, 0, 0], 0.01); }
  return G.build();
});
const beardGeo = () => memo("jph-beard", () => new Geo().sphere(0.2, [0, -0.17, 0.17], "#ffffff", [1.05, 1.1, 0.7]).build());

export const Stand: React.FC<StandProps> = ({ at, rot = 0, head = "#d9b48a", body = "#5a5f6a", legs = "#3a3a40", hat = null, hatCol = "#2a2826", beard = false, sit = false, walk, scale = 1 }) => {
  const sw = walk === undefined ? 0 : Math.sin(walk) * 0.55, bob = walk === undefined ? 0 : Math.abs(Math.cos(walk)) * 0.035;
  const hy = sit ? 1.12 : 1.43;
  return (
    <group position={at} rotation={[0, rot, 0]} scale={scale}>
      <group position={[0, bob, 0]}>
        {/* body */}
        <mesh geometry={bodyGeo()} position={[0, sit ? 0.78 : 1.0, 0]} castShadow receiveShadow><meshStandardMaterial color={body} roughness={0.85} /></mesh>
        <mesh geometry={headGeo()} position={[0, hy, 0]} castShadow receiveShadow><meshStandardMaterial color={head} roughness={0.6} /></mesh>
        {hat ? <mesh geometry={hatGeo(hat)} position={[0, hy + 0.17, 0]} castShadow><meshStandardMaterial color={hatCol} roughness={0.8} /></mesh> : null}
        {beard ? <mesh geometry={beardGeo()} position={[0, hy, 0]} castShadow><meshStandardMaterial color="#e8e4dc" roughness={0.9} /></mesh> : null}
      </group>
      {/* legs */}
      {[-1, 1].map((s) => (
        <mesh key={s} geometry={legGeo()} position={[s * 0.11, sit ? 0.52 : 0.6, sit ? 0.05 : 0]} rotation={[sit ? -1.45 : s * sw, 0, 0]} castShadow receiveShadow>
          <meshStandardMaterial color={legs} roughness={0.85} />
        </mesh>
      ))}
    </group>
  );
};

// ---------------------------------------------------------------- mule (origin on the ground, nose along +z)
const muleGeo = () => memo("jph-mule", () => {
  const G = new Geo(), c = "#ffffff", pale = "#f2ece4";
  G.sphere(0.5, [0, 1.12, 0], c, [0.72, 0.72, 1.55]);
  G.add(new THREE.CapsuleGeometry(0.17, 0.5, 4, 12), c, [0, 1.45, 0.78], [0.7, 0, 0]);
  G.box(0.28, 0.3, 0.6, [0, 1.72, 1.12], c, [0.5, 0, 0], 0.12);
  G.box(0.22, 0.2, 0.2, [0, 1.56, 1.38], pale, [0.5, 0, 0], 0.08);
  for (const s of [-1, 1]) G.add(new THREE.ConeGeometry(0.06, 0.42, 8), c, [s * 0.1, 2.02, 0.96], [-0.35, 0, s * 0.35]);
  G.add(new THREE.CapsuleGeometry(0.04, 0.5, 3, 6), c, [0, 1.0, -0.82], [-0.4, 0, 0]);
  return G.build();
});
const muleLeg = () => memo("jph-muleleg", () => { const g = new THREE.CapsuleGeometry(0.07, 0.72, 4, 8); g.translate(0, -0.42, 0); return g; });
const packGeo = () => memo("jph-pack", () => {
  const G = new Geo();
  G.box(0.9, 0.08, 0.8, [0, 1.52, 0], "#7a3a2a", [0, 0, 0], 0.03);
  for (const s of [-1, 1]) G.box(0.32, 0.5, 0.62, [s * 0.52, 1.38, 0], s < 0 ? "#9a7a50" : "#8a6a44", [0, 0, s * 0.08], 0.06);
  G.box(0.5, 0.3, 0.5, [0, 1.72, 0], "#b8a27a", [0, 0, 0], 0.1);
  return G.build();
});
export const Mule: React.FC<{ at: V3; rot?: number; walk?: number; col?: string; pack?: boolean; scale?: number }> = ({ at, rot = 0, walk = 0, col = "#7a6858", pack = false, scale = 1 }) => {
  const legs: [number, number, number][] = [[-0.2, 0.6, 0], [0.2, 0.6, Math.PI], [-0.2, -0.55, Math.PI], [0.2, -0.55, 0]];
  return (
    <group position={at} rotation={[0, rot, 0]} scale={scale}>
      <group position={[0, Math.abs(Math.sin(walk)) * 0.03, 0]}>
        <mesh geometry={muleGeo()} castShadow receiveShadow><meshStandardMaterial color={col} roughness={0.85} vertexColors /></mesh>
        {pack ? <mesh geometry={packGeo()} material={JM().matte} castShadow receiveShadow /> : null}
      </group>
      {legs.map(([x, z, ph], i) => (
        <mesh key={i} geometry={muleLeg()} position={[x, 0.95, z]} rotation={[Math.sin(walk + ph) * 0.4, 0, 0]} castShadow>
          <meshStandardMaterial color={col} roughness={0.85} />
        </mesh>
      ))}
    </group>
  );
};
