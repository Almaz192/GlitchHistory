// GH04 shot 5b (agent C): "so he started carrying a can of water in his truck, in case his hair caught fire again."
// 1972-73, a sunny afternoon at an overlook pullout. From inside the cab (behind the steering wheel, passenger side)
// we look out through the open driver door: he lifts a red metal can onto the bench seat right in front of us
// ("can"), a little water sloshes out ("water"), he nods to himself — determined ("truck"); then he touches the
// singed hair at his temple under the hat, a wince of memory ("in case his hair caught fire"), and nods again.
import React from "react";
import * as THREE from "three";
import type { Shot } from "../../engine/Stage";
import type { V3 } from "../../engine/camera";
import { exprTrack } from "../../cast3d/face2";
import type { Mats, PoseInput } from "../../cast3d/rig";
import { lerp, lerp3, smooth } from "../../world/util";
import { sunAt } from "../../world/moods";
import { RoadWorld, SUN72, SUN_GRADE, Truck, TRUCK, Placed, Ranger, truckOnRoad, TW, SPOT, liftCan, touchHair, patCan, WaterCan, CabFill } from "../../world/road";
import { AGE, SCORCH } from "./cast";
import { SEG, W } from "./timeline";

const MOOD = { ...SUN72, sunDir: sunAt(112, 30), lightDir: sunAt(112, 34) };
const TP = truckOnRoad(SPOT.park, 4.9, 0);
/** the ranger stands outside the open driver door, facing into the cab (truck space) */
const HERO: { position: V3; rotationY: number } = { position: [-0.3, 0, -1.34], rotationY: 0 };
const REL = W.can - SEG.can + 1;                         // local frame the can is let go (on "can")
const PAT1 = REL + 24;                                   // two pats on the can right after it lands, then a short nod
/** right hand up to the singed hair on "in case his hair", held through "caught fire", down before "again" (local frames) */
const TOUCH = [W.inCase - SEG.can - 6, W.inCase - SEG.can + 4, W.inCase - SEG.can + 24, W.inCase - SEG.can + 33];
/** the can's handle on the seat, in the ranger's person space (truck seat edge, can bottom on the cushion) */
// (r2) the can stands well inside on the bench, toward the camera, so from the high passenger-side camera its top
// projects below his chin
const CAN_AT: V3 = [-0.4, TRUCK.seatTop + 0.3 + 0.09, -0.66];
const SEAT_GRIP: V3 = [CAN_AT[0] - HERO.position[0], CAN_AT[1], CAN_AT[2] - HERO.position[2]];

const poseAt = (lf: number): PoseInput => {
  const lift = 1 - smooth(REL - 4, REL + 20, lf);
  const touch = smooth(TOUCH[0], TOUCH[1], lf) * (1 - smooth(TOUCH[2], TOUCH[3], lf));
  const pat = smooth(REL - 4, REL + 20, lf) * (1 - smooth(PAT1 + 2, PAT1 + 14, lf));
  const bounce = 0.03 * Math.max(0, Math.sin(((lf - REL - 14) / 6) * Math.PI)) * (lf > REL + 14 && lf < PAT1 + 2 ? 1 : 0);
  return ["stand", { pose: liftCan(0.8 * smooth(8, REL - 2, lf) * (0.5 + 0.5 * lift)), w: 1 }, { pose: patCan(bounce, SEAT_GRIP[0], SEAT_GRIP[2] - 0.02), w: pat }, { pose: touchHair, w: touch }];
};
const handGrip = (M: Mats) => {
  const a = new THREE.Vector3(0, -0.045, 0.004).applyMatrix4(M.haL), b = new THREE.Vector3(0, -0.045, 0.004).applyMatrix4(M.haR);
  return a.add(b).multiplyScalar(0.5).toArray() as V3;
};

const canShot: Shot = {
  id: "5b-can", from: SEG.can, to: SEG.chase, look: "day", grade: SUN_GRADE, bloom: 0.4, ink: false, xfade: 12,
  cam: [{
    f: SEG.can, fov: 44,
    pos: (f) => TW(TP, lerp3([-0.2, 1.78, 0.32], [-0.18, 1.77, 0.26], smooth(SEG.can, SEG.chase, f))),
    look: (f) => TW(TP, lerp3([-0.32, 1.0, -1.34], [-0.32, 1.04, -1.34], smooth(SEG.can, SEG.chase, f))),
  }],
  dof: { blur: 3, focus: () => TW(TP, [-0.3, 1.2, -1.3]) },
  scene: ({ f, lf }) => {
    const t = f / 30;
    const nod = Math.sin(Math.PI * smooth(PAT1 + 2, PAT1 + 16, lf)) * 8 + Math.sin(Math.PI * smooth(TOUCH[3] - 1, TOUCH[3] + 13, lf)) * 10;
    const toSeat = lf < REL ? smooth(REL - 8, REL, lf) : 1;     // the can eases out of the hands onto the cushion
    return (<>
      <RoadWorld mood={MOOD} wet={0} wind={0.3} shadowTarget={TW(TP, [0, 1, -1])} shadowSize={6} near={0.03} />
      <Placed p={TP.p} yaw={TP.yaw} pitch={TP.pitch}>
        <Truck door={66}>
          <CabFill at={[-0.2, 1.9, 0.2]} color="#fff0dc" i={1.6} />
          <Ranger {...HERO} t={t} fill={1.0} age={AGE.y1973} scorch={SCORCH.y1973} pose={poseAt(lf)}
            expr2={exprTrack([[0, "calm"], [REL - 6, "determined", 10], [TOUCH[0] + 2, "worried", 6], [TOUCH[1] + 9, "wince", 5], [TOUCH[2] + 2, "determined", 8]], lf)}
            faceFx={{ soot: 0.12 }}
            look={[lerp(0, 6, smooth(TOUCH[0], TOUCH[1], lf)) * (1 - smooth(TOUCH[2], TOUCH[3], lf)), 2 - nod + 6 * smooth(REL - 10, REL + 24, lf), 0]}
            attach={(M) => (
              <group key="can">
                <group position={lf < REL ? lerp3(handGrip(M), SEAT_GRIP, toSeat) : SEAT_GRIP}><WaterCan /></group>
              </group>
            )} />
        </Truck>
      </Placed>
    </>);
  },
};

export const shots5b = (): Shot[] => [canShot];
