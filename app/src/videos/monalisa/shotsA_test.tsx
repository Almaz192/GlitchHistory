// part A pose / prop test sheet (test only: GhMonaA with inputProps { aTest: true }, frames 0..)
import React from "react";
import type { Shot } from "../../engine/Stage";
import { Person } from "../../cast3d/Person";
import { THIEF } from "../../cast3d/cast_mona";
import { CoatPainting } from "./shotsA_kit";
import type { PoseDef } from "../../cast3d/rig";

import { getInputProps } from "remotion";
const SETS: [number, number, number][][] = [[[0, 0, 70], [0, 0, 0], [0, 90, 0], [0, -90, 0]], [[90, 0, 0], [-90, 0, 0], [0, 0, -70], [0, 0, 140]]];
const variants = SETS[(getInputProps() as { aSet?: number }).aSet ?? 0];
const pose = (r: [number, number, number]): PoseDef => ({
  spine: [3, 0, 0], head: [-2, 0, 0],
  ikL: { hand: [0.2, 0.66, 0.21], pole: [0.8, -0.2, -0.3], rot: r },
  ikR: { hand: [-0.2, 0.68, 0.21], pole: [-0.8, -0.2, -0.3], rot: [-r[0], -r[1], -r[2]] as [number, number, number] },
});
export const testShots: Shot[] = [{
  id: "atest", from: 0, to: 10, ink: false, look: "day",
  cam: [{ f: 0, pos: [0, 1.75, 5.2], look: [0, 1.6, 0], fov: 36 }],
  scene: () => (
    <>
      <ambientLight intensity={1.2} />
      <directionalLight position={[3, 6, 8]} intensity={2.5} />
      {variants.map((r, i) => (
        <Person key={i} spec={THIEF} position={[(i % 2 - 0.5) * 1.0, i < 2 ? 1.75 : 0.05, 0]} rotationY={-20} pose={pose(r)} t={1}
          attach={(M) => <group matrixAutoUpdate={false} matrix={M.spine}><CoatPainting /></group>} />
      ))}
    </>
  ),
}];
