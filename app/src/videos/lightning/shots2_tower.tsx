// GH04 shots 2a-2c (owner: agent B): 1942, the fire lookout on a Blue Ridge summit, a spring storm at dusk.
// World: world/lookout (tower at the origin, stairs on its +z side, summit ground summitY). Hat scorch 0 -> 1.
//   2a-run  [SEG.tower, A_WIN)       "In 1942, a young park ranger in Virginia": wide, low from the front-left — the
//            tower against the storm, he runs up the top flight, along the landing and in at the cab door.
//   2a-win  [A_WIN, SEG.towerHit)    "hid from a storm in a fire tower with no lightning rod.": close through the
//            front window — he leans on the sill, worried, flinches at a far flash, looks up at the roof; the camera
//            rises past the eaves to the BARE roof peak (no rod) under the storm.
//   2b      [SEG.towerHit, SEG.ground) "Lightning hit the tower, so he ran outside,": the cab and roof from the front;
//            the bolt hits the peak (W.towerHit), sparks jump round the cab, he cowers (shocked -> terrified), turns,
//            runs out of the door and onto the top of the stairs; the camera follows a little.
//   2c      [SEG.ground, SEG.road)   "and a few steps later, it hit him and burned a hole through his shoe.": low on
//            the grass in front of the stairs — he jumps off the last steps and runs at us, the bolt hits him (W.hitHim):
//            rigid, then dazed with soot; the camera sinks to his right boot: a smoking hole in the toe cap.
// Storm kit (agent A, world/storm): bolts, flash light, sparks, smoke, hat scorch (0 -> 1 at W.hitHim).
import React from "react";
import type { Shot } from "../../engine/Stage";
import type { CamKey } from "../../engine/camera";
import { exprTrack } from "../../cast3d/face2";
import type { Face2 } from "../../cast3d/face2";
import { Person } from "../../cast3d/Person";
import type { PoseLayer, Mats } from "../../cast3d/rig";
import { SEG, W, T } from "./timeline";
import { RANGER, AGE } from "./cast";
import { Summit, summitY } from "../../world/lookout/summit";
import { UP, DOWN, WINDOW_SPOT, ROOF_PEAK, TW } from "../../world/lookout/tower";
import { TOWER_GRADE, Path, sramp, bump, lerp, mix3, V3, clamp01 } from "../../world/lookout/kit";
import { WINDOW_LEAN, COWER, STRUCK, DAZED } from "../../world/lookout/poses";
import { runAlong, runDist, headPt, bonePt, BOOT_HOLE_LOCAL } from "../../world/lookout/blocking";
import { BootHole } from "../../world/lookout/props";
import { Bolt, Sparks, Smoke, strikeEnv, strikeKick } from "../../world/storm";
import { SPARK_PTS } from "../../world/lookout/tower";
import { hatTop } from "../../world/lookout/blocking";
import { HeroLight } from "../../world/lookout/heroLight";
import * as THREE from "three";
import { canvasTex } from "../../world/louvre/kit";
import { MATS as FOL, grassTuft, rockGeo } from "../../world/foliage";
import { instanced, mat4, jitter } from "../../world/util";
import { memo, rng } from "../../world/lookout/kit";

const at = T.at;
/** beats */
export const B2 = {
  tower: SEG.tower,
  win: SEG.tower + 80,                 // cut: run-up -> the window
  rise: at("fire") - 2,                // the camera starts rising to the roof
  hit: W.towerHit,                     // STRIKE 1a: the bolt into the roof peak
  ground: SEG.ground,
  hitHim: W.hitHim,                    // STRIKE 1b: the bolt into him
  shoe: at("burned#1"),                // the camera is down at the boot
  end: SEG.road,
};
const AGE42 = AGE.y1942;
const Y = (x: number, z: number) => summitY(x, z);

// ---------------------------------------------------------------- the hero
type Hero = { scorch?: number; scorchHot?: number; pose: PoseLayer[]; position: V3; rotationY: number; t: number; expr2: ReturnType<typeof exprTrack>; look: [number, number, number?]; faceFx?: Partial<Face2>; attach?: (M: Mats) => React.ReactNode };
const HeroP: React.FC<Hero> = (h) => <Person spec={RANGER} age={AGE42} scorch={0} {...h} fxFrame={Math.round(h.t * 30)} />;
/** the hero + his soft face light (sky light / afterglow), aimed between his head and chest */
const Lit: React.FC<{ h: Hero; cam: V3; k?: number }> = ({ h, cam, k = 2.4 }) => {
  const hd = headPt({ spec: RANGER, age: AGE42, ...h });
  return (<><HeroP {...h} /><HeroLight target={[hd[0], hd[1] - 0.15, hd[2]]} cam={cam} k={k} /></>);
};

// 2a-run: on the top flight -> the door. Start 1.2 m up the top flight, arrive inside the door at B2.win - 2.
const F2_START = UP.cum[9] + 0.1, DOOR_D = UP.cum[14];
const upD = (f: number) => lerp(F2_START, DOOR_D, clamp01((f - B2.tower) / (B2.win - 2 - B2.tower)));
function heroRun(f: number): Hero {
  const r = runAlong(UP, upD(f), Y);
  return {
    pose: r.layers, position: r.pos, rotationY: r.yaw, t: f / 30,
    expr2: exprTrack([[0, "worried"]], 0), look: [0, -4],
  };
}
// 2a-win / 2b: at the window, then (2b) the strike, cower, turn, run out of the door to the top of the stairs
const WIN_YAW = 0;
const RUN0 = B2.hit + 13;                      // he bolts for the door
const downD = (f: number) => runDist(f, RUN0, 2.7, DOWN.cum[7] + 1.0);
function heroWindow(f: number): Hero {
  const l = f - B2.win;
  const flash = bump(l, 22, 25, 30, 40);       // a far flash outside (2a-win)
  const up = sramp(l, 44, 58);                 // looks up at the roof as the thunder rolls
  return {
    pose: [{ pose: "stand" }, { pose: WINDOW_LEAN, w: 1 - 0.3 * flash }], position: WINDOW_SPOT, rotationY: WIN_YAW, t: f / 30,
    expr2: exprTrack([[0, "worried"], [22, "surprised", 5], [34, "worried", 10], [52, { ...WORRY_UP }, 12]], l),
    look: [lerp(-12, 4, up) + 6 * flash, lerp(6, 30, up) + 4 * flash, 0],
  };
}
const WORRY_UP = { pupil: 0.8, gazeY: 0.85, browY: 0.08, browTilt: -0.7, browArch: 0.2, mouthWob: 1, mouthC: -0.45, mouthW: 0.7, sweat: 1, blush: 0.1 };
function heroBolt(f: number): Hero {
  const l = f - B2.hit;
  const cow = sramp(l, 0, 4) * (1 - sramp(l, 10, 16));
  const d = downD(f);
  if (f < RUN0) {
    return {
      pose: [{ pose: "stand" }, { pose: WINDOW_LEAN, w: 1 - sramp(l, 0, 4) }, { pose: COWER, w: cow + sramp(l, 8, 12) * 0.6 }],
      position: WINDOW_SPOT, rotationY: lerp(WIN_YAW, -60, sramp(l, 9, 13)), t: f / 30,
      expr2: exprTrack([[-12, "worried"], [0, "shocked", 3], [8, "terrified", 6]], l), look: [lerp(0, -18, sramp(l, 6, 12)), lerp(14, 26, cow), 0],
    };
  }
  const r = runAlong(DOWN, d, Y);
  return {
    pose: [...r.layers, { pose: COWER, w: 0.25, mask: "arms" }], position: r.pos, rotationY: r.yaw, t: f / 30,
    expr2: exprTrack([[0, "terrified"]], 0), look: [0, 8 * (1 - sramp(d, 2.5, 4)), 0],
  };
}
// 2c: the last steps of the bottom flight -> a few running steps onto the grass toward us -> hit
const F0_TOP: V3 = [-TW.flightX, 2.5, TW.laneOut], F0_BOT: V3 = [TW.flightX + 0.25, 0, TW.laneOut];
export const HIT_SPOT: V3 = [3.35, 0, 6.55];
const PATH_C = new Path([F0_TOP, F0_BOT, HIT_SPOT]);
const C0 = PATH_C.cum[1] - 1.1;            // 1.1 m (along the flight) above the bottom at the first frame
const cD = (f: number) => lerp(C0, PATH_C.length, clamp01((f - B2.ground) / (B2.hitHim - B2.ground)) ** 0.92);
const HIT_YAW = PATH_C.yaw(PATH_C.length - 0.01);
function heroGround(f: number): Hero {
  const l = f - B2.hitHim;
  if (l < 0) {
    const r = runAlong(PATH_C, cD(f), Y);
    return { pose: r.layers, position: r.pos, rotationY: r.yaw, t: f / 30, expr2: exprTrack([[0, "terrified"]], 0), look: [0, 6, 0] };
  }
  const stiff = 1 - sramp(l, 9, 16);
  const pos: V3 = [HIT_SPOT[0], Y(HIT_SPOT[0], HIT_SPOT[2]), HIT_SPOT[2]];
  return {
    scorch: clamp01(l / 4), scorchHot: 1 - sramp(l, 8, 50),
    pose: [{ pose: DAZED }, { pose: STRUCK, w: stiff }], position: pos, rotationY: HIT_YAW, t: f / 30,
    expr2: exprTrack([[0, "shocked"], [9, "dazed", 8]], l),
    faceFx: { soot: sramp(l, 1, 6) },
    look: [lerp(0, 8, sramp(l, 12, 30)) + 6 * Math.sin(l / 9) * sramp(l, 14, 30), lerp(14, -8, sramp(l, 9, 20)), 6 * Math.sin(l / 11) * sramp(l, 14, 30)],
    attach: (M: Mats) => <group matrixAutoUpdate={false} matrix={M.ftR}><BootHole k={sramp(l, 0, 5)} ember={l < 20 ? 1 - sramp(l, 2, 30) : 0.9 * (1 - sramp(l, 20, 32))} /></group>,
  };
}

// ---------------------------------------------------------------- shots
const base = { look: "day" as const, ink: false, smooth: 12, grade: TOWER_GRADE, bloom: 0.55 };

// 2a-run camera: one glide over the whole shot from the wide view to the top flight, paced for an even IMAGE speed
// (the closer to the lattice, the slower the camera: speed ~ distance to the tower) with soft starts and stops, so the
// dense lattice never sweeps past faster than ~8 px/frame
const RUN_P0: V3 = [-8.6, 3.6, 17.5], RUN_P1: V3 = [-6.2, 7.9, 5.9], RUN_L0: V3 = [0, 5.6, 2.5], RUN_L1: V3 = [-0.8, 7.3, 3.0];
const RUN_U: number[] = (() => {
  const T = B2.win - B2.tower, D = (u: number) => { const p = mix3(RUN_P0, RUN_P1, u); return Math.hypot(p[0] + 1.6, p[1] - 6.4, p[2] - 3.95) ** 1.6; };
  const win = (t: number) => sramp(t, 0, 16) * (1 - sramp(t, T - 14, T)) + 0.02;
  const run = (c: number) => { const us = [0]; let u = 0; for (let t = 0; t < T; t += 0.25) { u += c * win(t) * D(u) * 0.25; us.push(u); } return us; };
  let lo = 0, hi = 0.02;
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (run(m)[run(m).length - 1] < 1) lo = m; else hi = m; }
  return run((lo + hi) / 2).map((u) => Math.min(1, u));
})();
const runU = (f: number) => { const x = Math.max(0, (f - B2.tower) * 4); const i = Math.min(RUN_U.length - 1, Math.floor(x)); return RUN_U[i] + (RUN_U[Math.min(RUN_U.length - 1, i + 1)] - RUN_U[i]) * (x - i); };
const runShot: Shot = {
  ...base, id: "2a-run", from: B2.tower, to: B2.win, xfade: 12,
  cam: [{ f: B2.tower, pos: (f) => mix3(RUN_P0, RUN_P1, runU(f)), look: (f) => mix3(RUN_L0, RUN_L1, runU(f)), fov: 42 }],
  dof: { blur: 0 },
  scene: ({ f, cam }) => (<>
    <Summit shadowTarget={[0, 4.5, 2]} shadowSize={11} near={0.25} />
    <Lit h={heroRun(f)} cam={cam.pos as V3} k={3.2} />
  </>),
};

// 2a-win: close through the front window, then the crane up to the bare roof; a far bolt behind him at FAR_AT
const FAR_AT = SEG.tower + 80 + 22, FAR_FROM: V3 = [-260, 700, -1500], FAR_TO: V3 = [-180, -120, -1350];
const WH = headPt({ spec: RANGER, age: AGE42, pose: [{ pose: "stand" }, { pose: WINDOW_LEAN }], position: WINDOW_SPOT, rotationY: WIN_YAW });
const winCam: CamKey[] = [
  { f: B2.win, pos: [WH[0] + 0.75, WH[1] + 0.16, WH[2] + 3.35], look: [WH[0] - 0.02, WH[1] + 0.04, WH[2]], fov: 36 },
  { f: B2.win + 2, dur: 40, pos: [WH[0] + 0.62, WH[1] + 0.14, WH[2] + 3.15], look: [WH[0] - 0.02, WH[1] + 0.04, WH[2]], fov: 36 },
  { f: B2.rise, dur: 58, pos: [2.0, ROOF_PEAK[1] + 1.65, 8.2], look: [0, ROOF_PEAK[1] - 0.65, 0], fov: 50 },
];
const winShot: Shot = {
  ...base, id: "2a-win", from: B2.win, to: SEG.towerHit, xfade: 10,
  cam: winCam,
  dof: { blur: (f) => lerp(9, 0, sramp(f, B2.rise, B2.rise + 30)), focus: (f) => (f < B2.rise + 10 ? WH : ROOF_PEAK) },
  scene: ({ f, cam }) => (<>
    <Summit shadowTarget={[0, 8.5, 0.5]} shadowSize={6} near={0.08} flash={0.35 * strikeEnv(f, FAR_AT)} flashAt={FAR_TO} />
    <Bolt from={FAR_FROM} to={FAR_TO} at={FAR_AT} seed={21} light={0} width={2} />
    <Lit h={heroWindow(f)} cam={cam.pos as V3} />
  </>),
};

// 2b: the cab and roof from the front; the strike; he runs out to the stairs
const boltCam: CamKey[] = [
  { f: SEG.towerHit, pos: [2.1, TW.floor + 1.85, 8.6], look: [-0.4, TW.floor + 2.25, 0.6], fov: 48 },
  { f: RUN0 + 4, dur: 40, pos: [0.7, TW.floor + 1.45, 8.8], look: [-1.1, TW.floor + 1.3, 2.6], fov: 48 },
];
const boltShot: Shot = {
  ...base, id: "2b", from: SEG.towerHit, to: SEG.ground,
  cam: boltCam,
  kicks: strikeKick(B2.hit),
  bloom: (f) => 0.55 + 0.6 * strikeEnv(f, B2.hit),
  dof: { blur: 3, focus: (f) => headPt({ spec: RANGER, age: AGE42, ...heroBolt(f) }) },
  scene: ({ f, cam }) => (<>
    <Summit shadowTarget={[-0.5, 8.5, 1.5]} shadowSize={7} near={0.1} flash={strikeEnv(f, B2.hit)} flashAt={ROOF_PEAK} />
    <Bolt from={[26, 300, -70]} to={ROOF_PEAK} at={B2.hit} seed={12} light={700} />
    <Sparks position={ROOF_PEAK} start={B2.hit} count={70} />
    {SPARK_PTS.map((p, i) => <Sparks key={i} position={p} start={B2.hit + 1 + (i * 3) % 7} count={22} speed={2.4} life={0.5} cone={1} seed={40 + i} />)}
    <Smoke position={ROOF_PEAK} start={B2.hit + 1} duration={2.2} glow={0.6} />
    <Lit h={heroBolt(f)} cam={cam.pos as V3} />
  </>),
};

// 2c: low on the grass; he runs at us; the hit; the camera sinks to the boot
const HG = heroGround(B2.hitHim + 40);
const HAT = hatTop({ spec: RANGER, age: AGE42, pose: heroGround(B2.hitHim).pose, position: heroGround(B2.hitHim).position, rotationY: HIT_YAW });
const BOOT = bonePt({ spec: RANGER, age: AGE42, pose: HG.pose, position: HG.position, rotationY: HG.rotationY }, "ftR", BOOT_HOLE_LOCAL);
// 2c ends on his dazed face; then 2c-boot: a 3/4 side view of the right boot on the grass, the round charred hole in the
// toe cap (sock showing through), a thin smoke wisp; a short slow push, then a hold (>= 1 s)
const BOOT_CUT = B2.hitHim + 20;
const HY = (HIT_YAW * Math.PI) / 180, FWD: V3 = [Math.sin(HY), 0, Math.cos(HY)], RGT: V3 = [-Math.cos(HY), 0, Math.sin(HY)];
const groundCam: CamKey[] = [
  { f: SEG.ground, pos: [6.6, 1.15, 12.4], look: [2.6, 1.6, 5.4], fov: 38 },
  { f: SEG.ground + 6, dur: 40, pos: [5.6, 0.8, 10.6], look: [3.0, 0.9, 6.4], fov: 38 },
  { f: B2.hitHim + 4, dur: 30, pos: [5.0, 0.85, 9.6], look: [3.3, 0.95, 6.5], fov: 38 },
];
const groundShot: Shot = {
  ...base, id: "2c", from: SEG.ground, to: BOOT_CUT, xfade: 10,
  cam: groundCam,
  kicks: strikeKick(B2.hitHim),
  bloom: (f) => 0.55 + 0.6 * strikeEnv(f, B2.hitHim),
  dof: { blur: 3, focus: (f) => headPt({ spec: RANGER, age: AGE42, ...heroGround(f) }) },
  scene: ({ f, cam }) => (<>
    <Summit shadowTarget={[3, 1, 6]} shadowSize={7} near={0.05} flash={strikeEnv(f, B2.hitHim)} flashAt={HAT} />
    <Bolt from={[14, 260, -50]} to={HAT} at={B2.hitHim} seed={5} light={500} />
    <Sparks position={HAT} start={B2.hitHim} count={60} />
    <Sparks position={BOOT} start={B2.hitHim + 1} count={18} speed={1.4} life={0.45} dir={[0.2, 1, 0.3]} seed={8} />
    <Smoke position={[HAT[0], HAT[1] - 0.05, HAT[2]]} start={B2.hitHim + 1} duration={3} size={[0.06, 0.35]} glow={0.5} />
    <Smoke position={[BOOT[0], BOOT[1] + 0.01, BOOT[2]]} start={B2.hitHim + 2} loop size={[0.006, 0.035]} rise={0.25} spread={0.004} count={8} opacity={0.45} seed={4} />
    <Lit h={heroGround(f)} cam={cam.pos as V3} />
  </>),
};
// 2c-boot set dressing: grass round the boot (behind it and at the frame's sides / bottom corners, never in front of
// the toe), a patch of scuffed dirt and a few pebbles
const GY = summitY(BOOT[0], BOOT[2]);
const BOOT_C: V3 = [BOOT[0] - FWD[0] * 0.08, GY, BOOT[2] - FWD[2] * 0.08];
const BCAM_A = 0.75, BD: V3 = [FWD[0] * Math.cos(BCAM_A) + RGT[0] * Math.sin(BCAM_A), 0, FWD[2] * Math.cos(BCAM_A) + RGT[2] * Math.sin(BCAM_A)], BP: V3 = [-BD[2], 0, BD[0]];
const bAt = (d: number, p: number): V3 => [BOOT_C[0] + BD[0] * d + BP[0] * p, 0, BOOT_C[2] + BD[2] * d + BP[2] * p];
const bCam = (dist: number): V3 => { const q = bAt(dist, 0); return [q[0], GY + 0.44, q[2]]; };
const B_LOOK: V3 = [BOOT_C[0], GY - 0.1, BOOT_C[2]];
const BOOT_TUFTS: [number, number, number][] = [
  [-0.24, 0.13, 0.55], [-0.3, -0.1, 0.5], [-0.42, 0.04, 0.6], [-0.2, -0.3, 0.5], [-0.34, 0.3, 0.55], [-0.55, -0.22, 0.6],
  [0.02, 0.19, 0.4], [0.06, -0.2, 0.38], [0.24, 0.2, 0.3], [0.22, -0.19, 0.28],
  [-0.62, 0.3, 0.5], [-0.7, -0.05, 0.55], [-0.8, 0.2, 0.5], [-0.5, -0.38, 0.45], [-0.9, -0.3, 0.55], [-0.45, 0.45, 0.45],
  [-1.0, 0.05, 0.6], [-0.66, 0.55, 0.5], [-0.75, -0.55, 0.5], [0.12, 0.34, 0.35], [0.1, -0.36, 0.35], [-0.12, 0.4, 0.4],
  [0.2, 0.08, 0.2], [0.27, -0.06, 0.22], [0.34, 0.14, 0.24], [0.4, -0.13, 0.22], [0.47, 0.03, 0.26], [0.3, 0.26, 0.26], [0.36, -0.25, 0.24], [0.52, 0.18, 0.25], [0.55, -0.17, 0.25],
];
const bootSet = () => memo("lk-bootset", () => {
  const F = FOL(), r = rng(31);
  const tuft = memo("lk-tuft", () => grassTuft(3, 1.15, ["#7d9a48", "#90a852", "#6e8a40", "#a6a462"]));
  const tufts = instanced(tuft, F.plant, BOOT_TUFTS.map(([d, p, k]) => { const q = bAt(d, p); return mat4([q[0], summitY(q[0], q[2]) - 0.01, q[2]], [0, d * 9 + p * 5, 0], k); }), undefined, [false, true]);
  const pebbles = instanced(memo("lk-rock", () => rockGeo(11)), F.bark, Array.from({ length: 22 }, () => { const q = bAt(-0.3 + r() * 0.85, (r() - 0.5) * 0.5); const s = 0.012 + r() * 0.02; return mat4([q[0], summitY(q[0], q[2]) - s * 0.3, q[2]], [0, r() * 6, 0], [s, s * 0.7, s]); }), Array.from({ length: 22 }, () => jitter("#c4bcae", r, 0.01, 0.04, 0.08)));
  const dirtMat = new THREE.MeshStandardMaterial({ map: canvasTex("lk-bootdirt", 128, 128, (g, W, H) => {
    const rr = rng(5);
    for (let i = 0; i < 40; i++) { const x = W / 2 + (rr() - 0.5) * 90, y = H / 2 + (rr() - 0.5) * 80, R = 8 + rr() * 22; const gr = g.createRadialGradient(x, y, 0, x, y, R); const c = rr() < 0.5 ? "84,60,38" : "62,44,28"; gr.addColorStop(0, `rgba(${c},0.9)`); gr.addColorStop(1, `rgba(${c},0)`); g.fillStyle = gr; g.fillRect(0, 0, W, H); }
    const gr = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, 26); gr.addColorStop(0, "rgba(30,22,16,0.5)"); gr.addColorStop(1, "rgba(30,22,16,0)"); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 160; i++) { const a = rr() * 6.28, d = rr() * 44; g.fillStyle = rr() < 0.5 ? "rgba(40,28,18,0.8)" : "rgba(120,96,66,0.7)"; g.fillRect(W / 2 + Math.cos(a) * d, H / 2 + Math.sin(a) * d, 1 + rr() * 2, 1 + rr() * 2); }
  }, { wrap: false }), transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  return { tufts, pebbles, dirtMat };
});
const COOL = new THREE.Color("#dfe6ff"), WARM = new THREE.Color("#ffe4c8");
const bootShot: Shot = {
  ...base, id: "2c-boot", from: BOOT_CUT, to: SEG.road, xfade: 6,
  cam: [
    { f: BOOT_CUT, pos: bCam(1.08), look: B_LOOK, fov: 30 },
    { f: BOOT_CUT + 1, dur: 8, pos: bCam(0.95), look: B_LOOK, fov: 30 },
  ],
  dof: { blur: 2, focus: () => BOOT_C },
  scene: ({ f, cam }) => {
    const S = bootSet(), lt = sramp(f, BOOT_CUT, BOOT_CUT + 18);
    return (<>
      <Summit shadowTarget={[BOOT[0], 0.3, BOOT[2]]} shadowSize={2} near={0.03} />
      <primitive object={S.tufts} />
      <primitive object={S.pebbles} />
      <mesh material={S.dirtMat} position={[BOOT_C[0], GY + 0.004, BOOT_C[2]]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}><planeGeometry args={[0.9, 0.9]} /></mesh>
      <Smoke position={[BOOT[0], BOOT[1] + 0.01, BOOT[2]]} start={B2.hitHim + 2} loop size={[0.016, 0.09]} rise={0.2} spread={0.012} count={24} opacity={0.75} seed={4} />
      <HeroP {...heroGround(f)} />
      <HeroLight target={[BOOT_C[0], GY + 0.07, BOOT_C[2]]} cam={cam.pos as V3} k={lerp(4.2, 2.0, lt)} color={`#${COOL.clone().lerp(WARM, lt).getHexString()}`} throw={0.9} side={-0.25} up={0.45} reach={0.6} spread={0.35} />
    </>);
  },
};

export function shots2(): Shot[] {
  return [runShot, winShot, boltShot, groundShot, bootShot];
}
