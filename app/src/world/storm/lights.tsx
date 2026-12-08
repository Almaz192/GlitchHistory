// <StormLights>: a light rig matching a storm palette: dim key through the deck (casts soft shadows in a box around
// `target`), hemisphere fill from the storm sky, and an optional cold flash fill from a strike's direction (so a far
// bolt that has light={0} still brightens the set a little). Written during render.
import React, { useMemo } from "react";
import * as THREE from "three";
import { NOINK } from "../../engine/ink";
import { paletteOf, StormPalette, Tint, V3 } from "./env";

export type StormLightsProps = {
  tint?: Tint | StormPalette;
  target?: V3;                 // shadow box centre (default origin)
  shadowSize?: number;         // half-size, m (default 10)
  keyScale?: number; fillScale?: number;
  keyDir?: V3;                 // override the key direction (toward the light)
  flash?: number;              // 0..1 (strikeEnv)
  flashDir?: V3;               // toward the flash (default from above-front)
  flashI?: number;             // default 2.2
  shadows?: boolean;
};
export const StormLights: React.FC<StormLightsProps> = (p) => {
  const pal = paletteOf(p.tint ?? "day");
  const L = useMemo(() => {
    const key = new THREE.DirectionalLight(); key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
    key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02; key.shadow.radius = 3; key.shadow.camera.layers.enable(NOINK);
    return { key, hemi: new THREE.HemisphereLight(), flash: new THREE.DirectionalLight() };
  }, []);
  const t = p.target ?? [0, 0, 0], d = new THREE.Vector3(...(p.keyDir ?? pal.lightDir)).normalize();
  const S = p.shadowSize ?? 10;
  // snap the shadow box to whole texels along the light's axes (no crawling edges when the target moves)
  const texel = (2 * S) / 2048, ax = new THREE.Vector3(0, 1, 0).cross(d).normalize(), ay = new THREE.Vector3().crossVectors(d, ax);
  const tv = new THREE.Vector3(...t), c = d.clone().multiplyScalar(tv.dot(d)).addScaledVector(ax, Math.round(tv.dot(ax) / texel) * texel).addScaledVector(ay, Math.round(tv.dot(ay) / texel) * texel);
  L.key.color.set(pal.light); L.key.intensity = pal.lightI * (p.keyScale ?? 1); L.key.castShadow = p.shadows ?? true;
  L.key.position.copy(c).addScaledVector(d, 60); L.key.target.position.copy(c);
  const sc = L.key.shadow.camera;
  if (sc.right !== S) { sc.left = -S; sc.right = S; sc.top = S; sc.bottom = -S; sc.near = 1; sc.far = 160; sc.updateProjectionMatrix(); }
  L.hemi.color.set(pal.hemiSky); L.hemi.groundColor.set(pal.hemiGround); L.hemi.intensity = pal.hemiI * (p.fillScale ?? 1);
  const fd = new THREE.Vector3(...(p.flashDir ?? [0.2, 1, 0.5])).normalize();
  L.flash.color.set(pal.flash); L.flash.intensity = (p.flash ?? 0) * (p.flashI ?? 2.2);
  L.flash.position.set(t[0] + fd.x * 50, t[1] + fd.y * 50, t[2] + fd.z * 50); L.flash.target.position.set(...t);
  return (
    <>
      <primitive object={L.key} dispose={null} /><primitive object={L.key.target} dispose={null} />
      <primitive object={L.hemi} dispose={null} />
      <primitive object={L.flash} dispose={null} /><primitive object={L.flash.target} dispose={null} />
    </>
  );
};
