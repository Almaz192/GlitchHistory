// Video 03 "Yamaguchi" — part C (agent C): the people of shots 7-11 through one wrapper, <CPerson>: agent A's shared
// cast (cast3d/cast_yama.ts, <YamaPerson>) with the hero's August 7-9 bandages (`bandaged`), plus part C's own extra:
// `loose` 0..1 = after the second blast a loose bandage strip hangs from his forearm and his head wrap. Also the
// expressions and the poses of the bureau and the boss's office.
import React from "react";
import * as THREE from "three";
import type { Mats, PoseDef, PoseFn, V3 } from "../../cast3d/rig";
import { DIM } from "../../cast3d/rig";
import type { Face } from "../../cast3d/face";
import { BOSS, COLLEAGUES, HERO, OFFICE_WORKERS, YAMA_EXPRS, YamaPerson } from "../../cast3d/cast_yama";
import type { YamaPersonProps } from "../../cast3d/cast_yama";
import { memo } from "../../world/util";

// ---------------------------------------------------------------- the cast (agent A, cast_yama.ts)
export const HERO_C = HERO;
export const BOSS_C = BOSS;
export const COLLEAGUES_C = COLLEAGUES;
export const WORKERS_C = OFFICE_WORKERS;
export { YAMA_EXPRS };

/** one person of part C: `bandaged` = the hero's August 7-9 bandages, `loose` 0..1 = a strip hangs loose (shot 11) */
export type CPersonProps = YamaPersonProps & { bandaged?: boolean; loose?: number };
export const CPerson: React.FC<CPersonProps> = ({ bandaged = false, loose = 0, attach, ...p }) => (
  <YamaPerson {...p} injury={bandaged ? "bandaged" : p.injury} attach={(M) => (<>
    {attach?.(M)}
    {bandaged && loose > 0 ? <LooseStrips M={M} k={loose} /> : null}
  </>)} />
);

// ---------------------------------------------------------------- expressions
export const C_EXPRS = {
  /** quiet, far away (on the train, looking at the sea) */
  distant: { lidT: 0.34, lidB: 0.08, hl: 0.85, bags: 0.35, browY: 0.01, browTilt: -0.22, browArch: 0.15, mouthC: -0.08, mouthW: 0.56 },
  /** earnest, urgent: telling the boss what he saw */
  urgent: { eyeW: 1.06, eyeH: 1.1, lidT: 0.04, hl: 1.0, bags: 0.4, browY: 0.04, browTilt: -0.5, browArch: 0.1, mouthO: 0.32, mouthW: 0.42, mouthC: -0.12 },
  /** disbelief: one brow up, mouth pulled flat */
  doubt: { lidT: 0.3, lidB: 0.1, asymLid: 0.12, browY: 0.0, browTilt: 0.32, asymBrow: 0.12, browArch: 0.1, mouthC: -0.14, mouthTilt: 0.12, mouthW: 0.6 },
  /** the smirk: "you're crazy" */
  smirk: { lidT: 0.3, lidB: 0.16, lidBC: 0.4, asymLid: 0.08, browY: 0.02, browTilt: 0.1, asymBrow: 0.14, browArch: 0.25, mouthC: 0.3, mouthTilt: 0.32, mouthW: 0.62 },
  /** colleagues looking up: surprised and worried */
  worried: { eyeW: 1.06, eyeH: 1.1, lidT: 0.02, hl: 1.0, browY: 0.06, browTilt: -0.55, browArch: 0.1, mouthO: 0.18, mouthW: 0.42, mouthC: -0.18 },
  /** stunned after the blast */
  stunned: { eyeW: 1.12, eyeH: 1.2, lidT: 0.0, hl: 1.12, browY: 0.09, browTilt: -0.15, browArch: 0.55, mouthO: 0.55, mouthW: 0.34, mouthC: 0 },
  /** heads down working */
  working: { lidT: 0.42, lidB: 0.05, browY: -0.02, browTilt: 0.18, browArch: 0.1, mouthC: -0.04, mouthW: 0.5 },
} satisfies Record<string, Partial<Face>>;

// ---------------------------------------------------------------- poses (person space: +z facing, +x = his LEFT)
const feet = { hipL: [0, 0, 3] as V3, hipR: [0, 0, -3] as V3 };
const arm0 = { shL: [2, 0, 7] as V3, shR: [2, 0, -7] as V3, elL: -12, elR: -12 };
/** seated on a seat whose top is 0.22 m (rig SIT_LOG_SEAT) */
export const C_SIT: PoseDef = { root: [0, -0.22, -0.02], hipL: [-86, 0, 9], knL: 88, ftL: -2, hipR: [-86, 0, -9], knR: 88, ftR: -2 };
export const C_POSES = {
  /** on the train: right elbow on the window sill (window on his right), left (bandaged) forearm across the lap */
  trainSit: {
    ...C_SIT, spine: [4, -6, 0], neck: [0, 0, 0], head: [0, 0, 0],
    ikR: { hand: [-0.27, 0.5, 0.17], pole: [-0.8, 0.0, -0.4], rot: [-40, 0, -20] },
    ikL: { hand: [0.02, 0.36, 0.24], pole: [0.7, 0.4, -0.1], rot: [-30, -40, 0] },
  } as PoseDef,
  /** at a desk: leaning in, both hands on the desk top (desk edge ~0.32 m in front, top ~0.55 above the seat floor) */
  deskWork: {
    ...C_SIT, spine: [20, 0, 0], neck: [10, 0, 0], head: [16, 0, 0],
    ikL: { hand: [0.13, 0.5, 0.36], pole: [0.8, 0.3, -0.2], rot: [-80, 0, 0] },
    ikR: { hand: [-0.13, 0.5, 0.38], pole: [-0.8, 0.3, -0.2], rot: [-80, 0, 0] },
  } as PoseDef,
  /** sitting up from the desk work, hands still on the desk */
  deskUp: {
    ...C_SIT, spine: [2, 0, 0], neck: [0, 0, 0], head: [-4, 0, 0],
    ikL: { hand: [0.14, 0.5, 0.34], pole: [0.8, 0.3, -0.2], rot: [-80, 0, 0] },
    ikR: { hand: [-0.14, 0.5, 0.36], pole: [-0.8, 0.3, -0.2], rot: [-80, 0, 0] },
  } as PoseDef,
  /** the boss seated behind his desk, forearms on the desk */
  bossSit: {
    ...C_SIT, spine: [6, 0, 0], neck: [0, 0, 0], head: [-3, 0, 0],
    ikL: { hand: [0.12, 0.52, 0.34], pole: [0.8, 0.2, -0.3], rot: [-80, 0, 20] },
    ikR: { hand: [-0.12, 0.52, 0.34], pole: [-0.8, 0.2, -0.3], rot: [-80, 0, -20] },
  } as PoseDef,
  /** "one bomb": the right hand up, one raised fist by his head */
  oneBomb: { ...feet, ...arm0, spine: [-3, 0, 0], head: [-4, 0, 0], ikR: { hand: [-0.27, 1.1, 0.2], pole: [-0.8, 0.2, -0.3], rot: [0, 0, -10] } } as PoseDef,
  /** "a whole city": both arms sweep wide and open */
  wholeCity: {
    ...feet, spine: [-5, 0, 0], neck: [-2, 0, 0], head: [-4, 0, 0],
    ikL: { hand: [0.46, 0.96, 0.18], pole: [0.8, 0.3, -0.5], rot: [0, 0, 60] },
    ikR: { hand: [-0.46, 0.96, 0.18], pole: [-0.8, 0.3, -0.5], rot: [0, 0, -60] },
  } as PoseDef,
  /** standing, both hands a little forward, explaining */
  explain: {
    ...feet, spine: [2, 0, 0], head: [-2, 0, 0],
    ikL: { hand: [0.16, 0.72, 0.26], pole: [0.8, 0.2, -0.3], rot: [-50, 0, 30] },
    ikR: { hand: [-0.16, 0.72, 0.26], pole: [-0.8, 0.2, -0.3], rot: [-50, 0, -30] },
  } as PoseDef,
  /** an arm up against a blinding light (the window flash) */
  shield: { ...feet, spine: [-6, 0, 0], head: [-2, 0, 0], ikL: { hand: [0.1, 1.22, 0.28], pole: [0.8, 0.0, -0.4], rot: [0, 0, 70] }, shR: [2, 0, -12], elR: -30 } as PoseDef,
  /** down behind the desk: crouched low, arms over the head */
  crouch: {
    root: [0, -0.4, -0.05], pelvis: [20, 0, 0], spine: [40, 0, 0], neck: [10, 0, 0], head: [10, 0, 0],
    hipL: [-120, 0, 14], knL: 140, ftL: -20, hipR: [-120, 0, -14], knR: 140, ftR: -20,
    ikL: { hand: [0.12, 0.86, 0.22], pole: [0.7, 0.3, -0.2], rot: [0, 0, 60] },
    ikR: { hand: [-0.12, 0.86, 0.22], pole: [-0.7, 0.3, -0.2], rot: [0, 0, -60] },
  } as PoseDef,
  /** rising: on one knee, one hand on the desk edge, the other on the knee */
  riseKneel: {
    root: [0, -0.215, -0.05], spine: [8, 0, 0], head: [-6, 0, 0],
    hipL: [-86, 0, 8], knL: 88, ftL: -2, hipR: [-4, 0, -6], knR: 92, ftR: -8,
    ikL: { hand: [0.13, 0.37, 0.27], pole: [0.6, 0.6, 0.0], rot: [0, 0, 0] },
    ikR: { hand: [-0.2, 0.62, 0.36], pole: [-0.8, 0.3, -0.2], rot: [-80, 0, 0] },
  } as PoseDef,
  /** the boss on the floor beside his chair, propped on one hand, stunned */
  floorSit: {
    root: [0, -0.4, -0.05], spine: [-6, 0, 0], neck: [0, 0, 0], head: [-4, 0, 0],
    hipL: [-80, 0, 18], knL: 40, ftL: 10, hipR: [-90, 0, -10], knR: 70, ftR: 0,
    ikR: { hand: [-0.3, 0.06, -0.12], pole: [-0.7, 0.4, 0.2], rot: [-90, 0, 0] },
    ikL: { hand: [0.16, 0.34, 0.3], pole: [0.7, 0.4, -0.1], rot: [-30, 0, 0] },
  } as PoseDef,
  /** the boss waving it off: the right hand flaps by the shoulder (t in s) */
  waveOff: ((t: number) => {
    const w = Math.sin(2 * Math.PI * 1.6 * t);
    return {
      ...C_SIT, spine: [-4, 0, 0], head: [-6, 0, 0],
      ikL: { hand: [0.12, 0.52, 0.34], pole: [0.8, 0.2, -0.3], rot: [-80, 0, 20] },
      ikR: { hand: [-0.24 + 0.06 * w, 0.86, 0.22], pole: [-0.8, 0.0, -0.3], rot: [0, 0, -40 + 25 * w] },
    };
  }) as PoseFn,
};

// ---------------------------------------------------------------- loose bandage strips (after the second blast)
const GAUZE = () => memo("c-gauze", () => new THREE.MeshStandardMaterial({ color: "#ece5d6", roughness: 0.96, metalness: 0, side: THREE.DoubleSide }));
/** a ribbon of gauze hanging from its top end (local: hangs along -y, sways a little) */
const stripGeo = (len: number, seed: number) => memo(`c-strip-${len}-${seed}`, () => {
  const n = 10, w = 0.035, pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = 0.025 * Math.sin(t * 5 + seed) * t, z = 0.03 * t * t, y = -len * t;
    pos.push(x - w / 2, y, z, x + w / 2, y, z + 0.004 * Math.sin(seed + t * 9));
    if (i < n) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
});
const R = DIM.headR;
/** loose ends: one from the wrist of the left forearm, one from the head wrap by the left cheek */
export const LooseStrips: React.FC<{ M: Mats; k: number }> = ({ M, k }) => {
  const m = GAUZE(), L = 0.1 + 0.16 * k;
  const head = M.head.clone().multiply(new THREE.Matrix4().makeTranslation(R * 0.86, DIM.headC - R * 0.5, R * 0.32));
  const wrist = M.elL.clone().multiply(new THREE.Matrix4().makeTranslation(0.05, -DIM.fore * 0.7, 0.0));
  // gravity: undo the bone rotation so the strips hang down in person space
  const hang = (mm: THREE.Matrix4) => new THREE.Matrix4().setPosition(new THREE.Vector3().setFromMatrixPosition(mm));
  return (
    <>
      <mesh geometry={stripGeo(+L.toFixed(2), 1)} material={m} matrixAutoUpdate={false} matrix={hang(wrist)} castShadow />
      <mesh geometry={stripGeo(+(L * 0.8).toFixed(2), 2)} material={m} matrixAutoUpdate={false} matrix={hang(head)} castShadow />
    </>
  );
};
