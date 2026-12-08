// HairFireFx: small cartoon flames + smoke coming out of the hair under the hat brim, drawn in HEAD space (origin =
// head centre, head radius R = 0.32 m, +z = the face). Used by <Person hairFire> (cast3d) and by the standalone
// <HairFire person> (hairFire.tsx). Flames only at the sides and back (never on the face / skin), a warm flickering
// point light that lights the brim underside and the cheeks, and grey smoke curling up past the brim edge.
import React, { useMemo } from "react";
import * as THREE from "three";
import { Flames, Smoke } from "./particles";
import { V3 } from "./env";

const R = 0.32;
const D2R = Math.PI / 180;
/** flame roots: a ring in the hair under the brim, sides + back (deg from the face; 0 = front) */
const ANG = [62, 84, 106, 130, 155, 180, 205, 230, 254, 276, 298];
const ROOTS: V3[] = ANG.map((a, i) => {
  const y = (0.18 + 0.12 * ((i * 7) % 3) / 2) * R, r = 1.03 * R;
  return [Math.sin(a * D2R) * r, y, Math.cos(a * D2R) * r];
});

export type HairFireFxProps = { amount: number; f: number; smoke?: number; light?: number; seed?: number };
export const HairFireFx: React.FC<HairFireFxProps> = ({ amount, f, smoke = 1, light = 1, seed = 3 }) => {
  const lightObj = useMemo(() => new THREE.PointLight("#ff8a3a", 0, 1.6, 2), []);
  const a = Math.max(0, Math.min(1.5, amount));
  const flick = 0.8 + 0.2 * Math.sin(f * 1.7 + 1.3) * Math.sin(f * 0.63) + 0.1 * Math.sin(f * 3.1);
  lightObj.intensity = a * flick * 0.7 * light;
  lightObj.position.set(0, 0.3 * R, -0.75 * R);
  return (
    <>
      <primitive object={lightObj} dispose={null} />
      <Flames points={ROOTS} f={f} amount={a} height={0.24} width={0.1} seed={seed} />
      {smoke > 0 && <Smoke position={[0, 0.35 * R, -0.6 * R]} start={-60} f={f} loop count={26} life={1.6} spread={0.33} rise={0.7}
        size={[0.06, 0.32]} opacity={0.55 * Math.min(1, a * 1.5) * smoke} glow={0.15 * a} seed={seed + 1} />}
    </>
  );
};
