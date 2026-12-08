// GH04 agent B: a soft motivated light on the hero (sky light / strike afterglow) so his face reads warm and clear
// in the storm shots while the set stays stormy. A spot from the camera side (a little up and to one side), aimed
// at `target` (his head / chest, or the boot), with a short range so nothing a couple of metres behind him is lit.
// `k` is the illuminance at the target (independent of the throw). Written during render.
import React, { useMemo } from "react";
import * as THREE from "three";
import type { V3 } from "./kit";

export type HeroLightProps = {
  target: V3; cam: V3;
  k?: number;            // illuminance at the target (the storm keys are ~2-3)
  color?: string;
  throw?: number;        // distance light -> target, m
  side?: number;         // offset to the camera's right (+) / left (-), m
  up?: number;           // offset up, m
  reach?: number;        // how far past the target the light still reaches, m
  spread?: number;       // radius of the lit disc at the target, m
};
export const HeroLight: React.FC<HeroLightProps> = ({ target, cam, k = 2.2, color = "#ffe2c8", throw: d = 1.8, side = 0.5, up = 0.6, reach = 1.6, spread = 0.9 }) => {
  const L = useMemo(() => { const s = new THREE.SpotLight(); s.castShadow = false; s.penumbra = 1; s.decay = 2; return s; }, []);
  const t = new THREE.Vector3(...target), c = new THREE.Vector3(...cam);
  const fwd = c.clone().sub(t); fwd.y = 0;
  if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, 1);
  fwd.normalize();
  const right = new THREE.Vector3(0, 1, 0).cross(fwd).normalize().multiplyScalar(-1);
  const p = t.clone().addScaledVector(fwd, d).addScaledVector(right, side).add(new THREE.Vector3(0, up, 0));
  const dist = p.distanceTo(t);
  L.position.copy(p); L.target.position.copy(t); L.target.updateMatrixWorld();
  L.color.set(color);
  L.intensity = k * dist * dist;
  L.distance = dist + reach;
  L.angle = Math.min(1.2, Math.atan(spread / dist) * 1.4);
  return (<><primitive object={L} /><primitive object={L.target} /></>);
};
