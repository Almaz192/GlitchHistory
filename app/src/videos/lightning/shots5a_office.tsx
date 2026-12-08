// GH04 shot 5a (agent D) "Two years later, it hit him even indoors and set his hair on fire,"
// 1972, the ranger station office in a storm. He writes in the logbook at his desk (calm), the window behind him flares
// (a strike outside): he sits up and looks round at it; a spark runs in along the wall conduit and the lamp cord (his
// eyes follow it to the lamp), the lamp flares and the spark jumps to his head: jolt (shocked, soot); smoke creeps
// from under the hat (he sniffs, eyes up: suspicious), then the hair under the hat catches fire: terror; he grabs the
// wet towel from the basin and flings it up onto his head: it slaps down over the hat (steam); hands up by his cheeks,
// wincing, then the sad relief.
// Camera: medium shot from the front, the storm window behind him, a slow push in.
import React from "react";
import * as THREE from "three";
import type { Shot } from "../../engine/Stage";
import { dolly } from "../../engine/camera";
import { Person, personRig } from "../../cast3d/Person";
import { DIM, fk, type PoseDef, type PoseInput } from "../../cast3d/rig";
import { exprTrack } from "../../cast3d/face2";
import { SHAPE } from "../../cast3d/parts";
import { StationOffice, OFFICE, wirePoint } from "../../world/station/office";
import { TowelCap, towelLumpGeo, lumpMat } from "../../world/station/towel";
import { ST_GRADES, bump, smooth, clamp, lerp } from "../../world/station/kit";
import { strikeEnv, Bolt, Sparks, Smoke, Steam, Rain } from "../../world/storm";
import { RANGER, AGE, SCORCH } from "./cast";
import { SEG, W } from "./timeline";

const F0 = SEG.office, F1 = SEG.can;
const IND = W.indoors - F0;                 // "indoors"
const FIRE = W.fire2 - F0 - 19;             // flames show ~0.6 s before "fire"
export const T5 = {
  flash: IND - 7,                           // the strike outside the window (agent A <Bolt> at F0 + flash)
  spark0: IND - 5, spark1: IND + 4,         // the spark runs along OFFICE.wire (wirePoint(u))
  jump: IND + 6,                            // lamp -> his head
  smoke: IND + 11,                          // smoke from under the hat (agent A <Smoke>)
  sniff: IND + 17,
  fire: FIRE,                               // <HairFire> on
  reach: FIRE + 3, grab: FIRE + 9, release: FIRE + 14, slap: FIRE + 20, up: FIRE + 26,
};
/** absolute frames of the beats (for agent A / the sound) */
export const OFFICE_STRIKE = F0 + T5.flash, OFFICE_JUMP = F0 + T5.jump;
export const officeScorch = (f: number) => SCORCH.y1972 + (f >= OFFICE_JUMP ? 1 : 0);
/** spark position along the wiring 0..1 (null outside the run) */
export const officeSparkU = (f: number) => { const lf = f - F0; return lf < T5.spark0 || lf > T5.spark1 ? null : (lf - T5.spark0) / (T5.spark1 - T5.spark0); };
export { wirePoint };

const AGE72 = lerp(AGE.y1969, AGE.y1973, 0.65);
const HERO = OFFICE.hero;
const SIT: PoseDef = { root: [0, -0.22, -0.02], hipL: [-86, 0, 9], knL: 88, ftL: -2, hipR: [-86, 0, -9], knR: 88, ftR: -2 };
// person space: +x = his LEFT, +z forward (toward the desk / camera); the logbook is at (0.1, 0.52, 0.42)
const LOG: [number, number, number] = [OFFICE.log[0] - HERO[0], OFFICE.log[1], OFFICE.log[2] - HERO[2]];
const BASIN: [number, number, number] = [OFFICE.basin[0] - HERO[0], OFFICE.basin[1], OFFICE.basin[2] - HERO[2]];
const WRITE: PoseDef = {
  ...SIT, spine: [12, 0, 0], neck: [2, 0, 0], head: [0, 0, 0],
  ikL: { hand: [LOG[0] + 0.12, 0.53, LOG[2] - 0.02], pole: [0.8, 0.3, -0.2], rot: [-80, 0, 0] },
  ikR: { hand: [LOG[0] - 0.1, 0.545, LOG[2] + 0.02], pole: [-0.8, 0.3, -0.2], rot: [-70, 10, 0] },
};
const UP: PoseDef = {
  ...SIT, spine: [2, 0, 0], neck: [0, 0, 0], head: [-2, 0, 0],
  ikL: { hand: [0.17, 0.53, 0.3], pole: [0.8, 0.3, -0.2], rot: [-80, 0, 0] },
  ikR: { hand: [-0.17, 0.53, 0.3], pole: [-0.8, 0.3, -0.2], rot: [-80, 0, 0] },
};
/** seated jolt: hands flung up beside the head (outside it), leaning back */
const JOLT: PoseDef = {
  ...SIT, spine: [-8, 0, 0], neck: [-3, 0, 0], head: [-4, 0, 0],
  ikL: { hand: [0.46, 0.9, 0.16], pole: [0.9, 0.6, -0.3], rot: [0, 0, 20] },
  ikR: { hand: [-0.46, 0.9, 0.16], pole: [-0.9, 0.6, -0.3], rot: [0, 0, -20] },
};
const REACH: PoseDef = {
  ...SIT, spine: [20, -12, -6], neck: [4, 0, 0], head: [6, -10, 0],
  ikL: { hand: [0.4, 0.86, 0.2], pole: [0.9, 0.6, -0.3], rot: [0, 0, 20] },
  ikR: { hand: [BASIN[0] + 0.02, 0.6, BASIN[2] - 0.02], pole: [-0.8, 0.4, -0.3], rot: [-60, 0, 0] },
};
/** the fling: right hand up beside the head (outside it), the left still up from the panic */
const FLING: PoseDef = {
  ...SIT, spine: [-4, 6, 0], neck: [-2, 0, 0], head: [-6, 0, 0],
  ikL: { hand: [0.44, 0.88, 0.18], pole: [0.9, 0.6, -0.3], rot: [0, 0, 20] },
  ikR: { hand: [-0.36, 1.0, 0.24], pole: [-0.9, 0.5, -0.3], rot: [-30, 0, -40] },
};
/** after the slap: both palms up by the cheeks, outside the head (wince) */
const CHEEKS: PoseDef = {
  ...SIT, spine: [6, 0, 0], neck: [2, 0, 0], head: [2, 0, 0],
  ikL: { hand: [0.4, 0.86, 0.2], pole: [0.9, 0.3, -0.3], rot: [0, 0, 30] },
  ikR: { hand: [-0.4, 0.86, 0.2], pole: [-0.9, 0.3, -0.3], rot: [0, 0, -30] },
};

const placed = (pose: PoseInput, t: number, look: [number, number, number]) => ({ spec: RANGER, pose, t, look, age: AGE72 });
/** a head-local point (head centre origin) -> person space, for this frame's rig */
function headPoint(pose: PoseInput, t: number, look: [number, number, number], local: [number, number, number]) {
  const M = fk(personRig(placed(pose, t, look)));
  return new THREE.Vector3(...local).add(new THREE.Vector3(0, DIM.headC, 0)).applyMatrix4(M.head);
}

const heroAt = (lf: number, t: number) => {
  const sit = smooth(T5.flash - 2, T5.flash + 6, lf);
  const jolt = bump(lf, T5.jump, T5.jump + 3, T5.jump + 10, T5.jump + 22);
  const panic = smooth(T5.fire, T5.fire + 4, lf) * (1 - smooth(T5.reach, T5.reach + 5, lf));
  const reach = smooth(T5.reach, T5.grab - 1, lf) * (1 - smooth(T5.grab, T5.release - 1, lf));
  const fling = smooth(T5.grab, T5.release - 1, lf) * (1 - smooth(T5.slap - 2, T5.slap + 3, lf));
  const cheeks = smooth(T5.slap - 2, T5.slap + 3, lf) * (1 - 0.7 * smooth(T5.up + 2, T5.up + 12, lf));
  const scribble = (1 - sit) * 0.012;
  const write: PoseDef = { ...WRITE, ikR: { ...WRITE.ikR!, hand: [WRITE.ikR!.hand[0] + scribble * Math.sin(t * 9), WRITE.ikR!.hand[1], WRITE.ikR!.hand[2] + scribble * Math.sin(t * 4.3)] } };
  const base: PoseInput = [write, { pose: UP, w: sit }, { pose: JOLT, w: Math.max(jolt, panic), mask: "upper" }, { pose: REACH, w: reach, mask: "upper" }, { pose: FLING, w: fling, mask: "upper" }, { pose: CHEEKS, w: cheeks, mask: "upper" }];
  // head turns: to the window behind him on his right (the flash), follow the spark round to the lamp (front-left),
  // jolt, eyes up at the smoke, then the bow
  const toWin = bump(lf, T5.flash - 1, T5.flash + 5, T5.spark0 + 1, T5.spark1);
  const toLamp = bump(lf, T5.spark0 + 2, T5.spark1, T5.jump, T5.jump + 6);
  const upEyes = bump(lf, T5.sniff - 2, T5.sniff + 4, T5.fire + 2, T5.fire + 6);
  const toss = bump(lf, T5.release - 2, T5.release + 2, T5.slap, T5.slap + 4);
  const look: [number, number, number] = [
    -62 * toWin + 38 * toLamp + 8 * Math.sin(lf * 0.6) * panic,
    8 * toWin - 6 * toLamp + 10 * jolt + 14 * upEyes + 6 * panic + 8 * toss - 6 * smooth(T5.slap, T5.slap + 3, lf) * (1 - smooth(T5.up, T5.up + 10, lf)),
    -5 * jolt,
  ];
  const expr = exprTrack([
    [0, "calm"], [T5.flash, "surprised", 5], [T5.spark0 + 3, "worried", 5], [T5.jump, "shocked", 3], [T5.jump + 10, "dazed", 8],
    [T5.sniff, "suspicious", 6], [T5.fire, "terrified", 4], [T5.slap, "wince", 2],
    // relieved: eyes open again, brows up and soft, a long exhale (small round mouth)
    [T5.slap + 5, { lidT: 0.28, lidB: 0.08, browY: 0.05, browTilt: -0.35, browArch: 0.45, mouthO: 0.32, mouthC: 0.1, mouthW: 0.62, blush: 0.45 }, 5],
  ], lf);
  const soot = 0.6 * smooth(T5.jump, T5.jump + 4, lf);
  return { pose: base, look, expr, soot };
};

const LUMP_REST = new THREE.Vector3(OFFICE.basin[0], OFFICE.basin[1] + 0.05, OFFICE.basin[2]);
const officeShot: Shot = {
  id: "d5a-office", from: F0, to: F1, ink: false, xfade: 10, smooth: 12, fov: 44, grade: ST_GRADES.office,
  bloom: (f) => 0.55 + 0.4 * strikeEnv(f, OFFICE_STRIKE),
  cam: [{
    f: F0,
    pos: dolly([0.62, 1.1, 2.55], [0.44, 1.08, 1.7], F0 - 8, F1 + 14),
    look: dolly([0.1, 1.0, -1.3], [0.13, 1.02, -1.25], F0 - 8, F1 + 14),
  }],
  dof: { blur: 5, focus: () => [HERO[0], 1.05, HERO[2] + 0.1] },
  scene: ({ f, lf }) => {
    const t = f / 30;
    const h = heroAt(lf, t);
    const env = strikeEnv(f, OFFICE_STRIKE);
    const lamp = 1 + 2.6 * bump(lf, T5.spark1 - 1, T5.spark1 + 1, T5.jump, T5.jump + 6);
    const land = smooth(T5.slap - 1, T5.slap + 2, lf);
    const held = lf >= T5.grab && lf < T5.release;
    const fire = smooth(T5.fire - 3, T5.fire + 3, lf) * (1 - smooth(T5.slap - 1, T5.slap + 2, lf));
    const hatTop = headPoint(h.pose, t, h.look, [0, 0.5, 0]).add(new THREE.Vector3(HERO[0], 0, HERO[2]));
    const top: [number, number, number] = [hatTop.x, hatTop.y, hatTop.z];
    // steam escapes from under the towel at the brim, left and right
    const side = (sx: number): [number, number, number] => { const p = headPoint(h.pose, t, h.look, [sx * 0.42, 0.12, 0.06]); return [p.x + HERO[0], p.y, p.z + HERO[2]]; };
    const sparkRun = Array.from({ length: 10 }, (_, i) => ({ p: wirePoint(i / 9), at: F0 + T5.spark0 + Math.round((i / 9) * (T5.spark1 - T5.spark0)) }));
    const flying = lf >= T5.release && lf < T5.slap;
    let fly: THREE.Vector3 | null = null;
    if (flying) {
      // from the releasing hand to the crown top on a short arc (person space -> world)
      const u = (lf - T5.release) / (T5.slap - T5.release);
      const tr = (F0 + T5.release) / 30, h0 = heroAt(T5.release, tr);
      const M0 = fk(personRig(placed(h0.pose, tr, h0.look)));
      const a = new THREE.Vector3(0, -0.1, 0.02).applyMatrix4(M0.haR);
      const b = headPoint(h.pose, t, h.look, [0, 0.62, 0]);
      fly = a.lerp(b, u * u * (3 - 2 * u)).add(new THREE.Vector3(HERO[0], 0.22 * Math.sin(Math.PI * u), HERO[2]));
    }
    return (
      <>
        <StationOffice f={f} flash={env} lamp={lamp} />
        <Person spec={RANGER} position={HERO} rotationY={0} t={t} age={AGE72}
          pose={h.pose} look={h.look} expr2={h.expr} faceFx={{ soot: h.soot }}
          scorch={SCORCH.y1972 + clamp((f - OFFICE_JUMP) / 4)} scorchHot={f >= OFFICE_JUMP ? Math.exp(-(f - OFFICE_JUMP) / 8) : 0} fill={0.5}
          hairFire={fire} fxFrame={f}
          attach={(M) => (
            <>
              {held ? (
                <group matrixAutoUpdate={false} matrix={M.haR}>
                  <mesh geometry={towelLumpGeo()} material={lumpMat()} position={[0, -0.1, 0.02]} castShadow />
                </group>
              ) : null}
              <group matrixAutoUpdate={false} matrix={M.head}>
                <TowelCap headC={DIM.headC} hs={SHAPE[RANGER.headShape ?? "round"]} land={land} />
              </group>
            </>
          )} />
        {lf < T5.grab ? <mesh geometry={towelLumpGeo()} material={lumpMat()} position={LUMP_REST} castShadow /> : null}
        {fly ? <mesh geometry={towelLumpGeo()} material={lumpMat()} position={fly} rotation={[lf * 0.5, lf * 0.3, 0]} castShadow /> : null}
        {/* the strike outside (far, framed by the window), the spark running in along the wiring, the arc lamp -> hat */}
        <Bolt from={[-0.3, 9, -7.6]} to={[0.45, 0.6, -7]} at={OFFICE_STRIKE} seed={57} light={0} width={2.4} />
        {sparkRun.map((s, i) => <Sparks key={i} position={s.p} start={s.at} count={14} speed={1.4} life={0.35} scale={0.35} seed={i + 3} />)}
        <Bolt from={OFFICE.lampBulb} to={top} at={OFFICE_JUMP} seed={5} branches={1} width={2} glow={12} light={5} lightAt={[0.4, 1.3, -0.6]} over />
        <Sparks position={top} start={OFFICE_JUMP} count={36} speed={1.8} life={0.5} scale={0.5} />
        <Smoke position={top} start={F0 + T5.smoke} duration={(T5.slap - T5.smoke) / 30} size={[0.04, 0.3]} count={22} rise={0.4} opacity={0.8} />
        <Steam position={side(-1)} start={F0 + T5.slap} duration={1.2} size={[0.05, 0.32]} count={14} />
        <Steam position={side(1)} start={F0 + T5.slap + 2} duration={1.2} size={[0.05, 0.32]} count={14} />
        <Rain area={{ center: [0.1, 1.4, -4.2], size: [3, 2.5, 1.8] }} tint="day" flash={env} />
      </>
    );
  },
};

export function shots5a(): Shot[] { return [officeShot]; }
void clamp;
