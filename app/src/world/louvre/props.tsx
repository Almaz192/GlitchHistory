// Small props for the cast agent / edits: a phone with a glowing screen (today's crowd films the painting).
import React from "react";
import * as THREE from "three";
import type { V3 } from "./kit";

const SCREEN = new THREE.MeshBasicMaterial({ color: new THREE.Color("#dfe8ff").multiplyScalar(2.4) });
const BODY = new THREE.MeshStandardMaterial({ color: "#1a1a1e", roughness: 0.4, metalness: 0.3 });
/** a phone held up (screen facing the holder, back toward the painting): `at` centre, `yaw` = the holder's facing */
export const PhoneGlow: React.FC<{ at: V3; yaw?: number; tilt?: number; scale?: number }> = ({ at, yaw = 0, tilt = -0.15, scale = 1 }) => (
  <group position={at} rotation={[tilt, yaw + Math.PI, 0]} scale={scale}>
    <mesh material={BODY}><boxGeometry args={[0.075, 0.15, 0.01]} /></mesh>
    <mesh material={SCREEN} position={[0, 0, 0.0055]}><planeGeometry args={[0.066, 0.138]} /></mesh>
  </group>
);
