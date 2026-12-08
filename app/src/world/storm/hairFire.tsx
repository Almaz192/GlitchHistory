// <HairFire person amount />: burning hair under the hat brim of a person, standalone (world space). Prefer the prop on
// the person itself (<Person hairFire={amount} />, which follows every head move for free); use this one when the
// fire must outlive / differ from the Person element (e.g. drawn in another group). `person` = the same placement
// props you give <Person> (spec, pose, t, look, position, rotationY, age, ...).
import React from "react";
import { useStage } from "../../engine/context";
import { headCentreMatrix } from "../../cast3d/Person";
import { HairFireFx } from "./hairFireFx";

export type HairFireProps = {
  person: Parameters<typeof headCentreMatrix>[0];
  amount: number;            // 0..1 (1.5 = big)
  f?: number;
  smoke?: number;            // smoke amount (default 1)
  light?: number;            // warm light scale (default 1)
  seed?: number;
};
export const HairFire: React.FC<HairFireProps> = (p) => {
  const st = useStage();
  const m = headCentreMatrix(p.person);
  return (
    <group matrixAutoUpdate={false} matrix={m}>
      <HairFireFx amount={p.amount} f={p.f ?? st.f} smoke={p.smoke} light={p.light} seed={p.seed} />
    </group>
  );
};
