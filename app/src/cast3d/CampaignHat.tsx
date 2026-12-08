// <CampaignHat>: the video 04 ranger hat on its own (no head): a display-case hat, a hat lying on a desk / car seat.
// Same geometry and surface as on <Person> (straw weave, scorch 0..7, ember glow). Origin = where the head centre
// would be (the brim sits 0.16 m above it); put it on a surface with position y = surface - 0.16 * scale.
import React, { useEffect, useMemo } from "react";
import * as THREE from "three";
import * as P from "./parts";
import { makeHatFxMaterial, setHatFx } from "./hatFx";
import { faded, shade } from "./spec";
import type { PersonSpec } from "./spec";
import type { V3 } from "./rig";

export type CampaignHatProps = {
  spec: PersonSpec;          // uses spec.hat (colour, band) and spec.seed
  scorch?: number; scorchHot?: number; wear?: number;
  position?: V3; rotation?: V3; scale?: number;   // rotation in radians (XYZ)
  shadows?: boolean;
};
export const CampaignHat: React.FC<CampaignHatProps> = (p) => {
  const hat = p.spec.hat ?? { kind: "campaign" as const, color: "#e6d6b0", band: "#3e2a1c" };
  const wear = p.wear ?? 0;
  const mats = useMemo(() => ({ fx: makeHatFxMaterial(), band: new THREE.MeshStandardMaterial({ roughness: 0.8 }) }), []);
  useEffect(() => () => { mats.fx.dispose(); mats.band.dispose(); }, [mats]);
  setHatFx(mats.fx, { color: faded(hat.color, wear), map: P.wearTexture(wear * 0.45, (p.spec.seed ?? 1) + 4), scorch: p.scorch ?? 0, hot: p.scorchHot, straw: hat.straw ?? true });
  mats.band.color.set(faded(hat.band ?? shade(hat.color, 0.75), wear));
  const sh = p.shadows ?? true;
  return (
    <group position={p.position} rotation={p.rotation} scale={p.scale ?? 1}>
      <mesh geometry={P.campaignCrown()} material={mats.fx} castShadow={sh} receiveShadow={sh} />
      <mesh geometry={P.campaignBand()} material={mats.band} castShadow={sh} receiveShadow={sh} />
      <mesh geometry={P.campaignBrim()} material={mats.fx} castShadow={sh} receiveShadow={sh} />
    </group>
  );
};
