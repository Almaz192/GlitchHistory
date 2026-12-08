// GH04 shots 2a-2c (owner: agent B): the Blue Ridge summit around the fire lookout, spring 1942, a storm at dusk.
// The summit is a grassy bald on a ridge running along x (it drops slower along x than along z), greenstone
// outcrops round the edge, a few wind-stunted oaks, then the hardwood forest down the slopes and the hazy blue ridges
// to the horizon. The tower stands at the origin (tower.tsx). Ground y = summitY(x, z) (≈ 0 within ~8 m of the tower).
// Sky, far ridges and lights come from the storm kit (world/storm, "dusk" palette); `flash` / `flashAt` light them.
import React, { useMemo } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { useStage } from "../../engine/context";
import { StormSky, BlueRidge, StormLights, PALETTES, STORM_FAR } from "../storm";
import { MATS as FOL, blobCrownGeo, grassTuft, rockGeo, setLeafLight } from "../foliage";
import { fbm, setClock, useCamRange, instanced, mat4, jitter, smooth as smoothK } from "../util";
import { hardwoodGeo, leafPalette, polarTerrain, rng, memo, V3 } from "./kit";
import { LookoutTower, TW } from "./tower";

/** ground height on the summit */
export function summitY(x: number, z: number) {
  const r = Math.hypot(x * 0.62, z), rr = Math.hypot(x, z);
  const drop = -Math.pow(Math.max(0, r - 9), 1.5) * 0.022;
  const near = 0.22 * fbm(x / 5, z / 5, 3, 4) * smoothK(4, 11, rr);
  const far = 7 * fbm(x / 90, z / 90, 3, 9) * smoothK(25, 90, rr);
  return drop + near + far - 0.02 * smoothK(0, 3.5, rr);
}
const GRASS = new THREE.Color("#7f9248"), GRASS_DRY = new THREE.Color("#a49a60"), ROCKY = new THREE.Color("#7c786c"), FOREST = new THREE.Color("#4a5a34"), PATH = new THREE.Color("#8c7c60");
const groundCol = (x: number, z: number, _y: number, sl: number) => {
  const rr = Math.hypot(x, z), n = fbm(x / 7, z / 7, 3, 2);
  const c = GRASS.clone().lerp(GRASS_DRY, Math.min(1, Math.max(0, 0.45 + n * 0.9)));
  c.lerp(ROCKY, Math.min(1, Math.max(0, (sl - 0.55) * 1.6)));
  c.lerp(FOREST, smoothK(30, 70, rr));
  // worn earth around the legs and the foot of the stairs
  const worn = Math.max(smoothK(5.5, 3.0, Math.hypot(x - 1.6, z - 4.4)), smoothK(4.6, 2.4, rr) * 0.6);
  c.lerp(PATH, worn * 0.75);
  return c;
};

type Spot = { p: V3; s: number; yaw: number; tilt?: [number, number] };
const layout = () => memo("lk-summit-layout", () => {
  const r = rng(42);
  const clearOf = (x: number, z: number) => {
    if (Math.abs(x) < 3.6 && z > -3.6 && z < 6.2) return false;          // tower + stairs + where he runs
    if (Math.hypot(x - 3.6, z - 7.5) < 3.2) return false;                // the strike spot in front of the stairs
    return true;
  };
  const rocks: Spot[] = [], tufts: Spot[] = [], oaks: Spot[] = [], forest: Spot[] = [];
  // outcrops: clusters round the bald's edge + a few singles
  for (let c = 0; c < 9; c++) {
    const a = (c / 9) * Math.PI * 2 + r() * 0.5, d = 9 + r() * 8, cx = Math.cos(a) * d * 1.3, cz = Math.sin(a) * d;
    for (let i = 0; i < 4 + Math.floor(r() * 4); i++) {
      const x = cx + (r() - 0.5) * 4, z = cz + (r() - 0.5) * 3;
      if (!clearOf(x, z)) continue;
      const s = 0.5 + r() * 1.3;
      rocks.push({ p: [x, summitY(x, z) - s * 0.15, z], s, yaw: r() * 6.28, tilt: [(r() - 0.5) * 0.4, (r() - 0.5) * 0.4] });
    }
  }
  for (let i = 0; i < 40; i++) {
    const a = r() * 6.28, d = 4.5 + r() * 14, x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (!clearOf(x, z)) continue;
    const s = 0.15 + r() * 0.35;
    rocks.push({ p: [x, summitY(x, z) - s * 0.2, z], s, yaw: r() * 6.28 });
  }
  for (let i = 0; i < 5200; i++) {
    const a = r() * 6.28, d = 1.5 + Math.pow(r(), 0.75) * 36, x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (Math.abs(x) < 2.0 && Math.abs(z) < 2.0) continue;
    if (Math.hypot(x - 3.35, z - 6.55) < 1.3 || (x > 1.2 && x < 3.6 && z > 3.4 && z < 6.8 && Math.abs((x - 1.55) * 2.65 - (z - 3.95) * 1.8) < 1.5)) continue;   // his run + the hit spot
    const near = Math.hypot(x - 3.35, z - 6.55) < 3.2 ? 0.55 : 1;
    tufts.push({ p: [x, summitY(x, z) - 0.02, z], s: (0.6 + r() * 0.65) * near, yaw: r() * 6.28 });
  }
  for (let i = 0; i < 46; i++) {
    const a = r() * 6.28, d = 16 + r() * 26, x = Math.cos(a) * d * 1.25, z = Math.sin(a) * d;
    if (!clearOf(x, z) || (z > 0 && Math.abs(x) < 9 && d < 22)) continue;   // keep the view from the front open
    oaks.push({ p: [x, summitY(x, z) - 0.1, z], s: 5 + r() * 4, yaw: r() * 6.28 });
  }
  for (let i = 0; i < 5000; i++) {
    const a = r() * 6.28, d = 38 + Math.pow(r(), 0.6) * 640, x = Math.cos(a) * d * 1.3, z = Math.sin(a) * d;
    forest.push({ p: [x, summitY(x, z) + 2 + r() * 2, z], s: 6 + r() * 6, yaw: r() * 6.28 });
  }
  // a few short tufts round the hit spot, behind and beside him (seen past the boot in the 2c-boot close-up, -z side)
  for (const [dx, dz, k] of [[-0.42, -0.3, 0.5], [0.34, -0.36, 0.45], [0.02, -0.55, 0.55], [-0.62, 0.02, 0.4], [0.6, -0.05, 0.42], [-0.25, -0.72, 0.5], [0.45, -0.7, 0.48]] as const) {
    const x = 3.35 + dx, z = 6.55 + dz;
    tufts.push({ p: [x, summitY(x, z) - 0.02, z], s: k, yaw: dx * 7 + dz * 3 });
  }
  return { rocks, tufts, oaks, forest };
});

export type SummitProps = {
  shadowTarget: V3; shadowSize?: number;
  near?: number;
  wind?: number;
  /** lightning: flash amount (strikeEnv) and the strike point (world) */
  flash?: number; flashAt?: V3;
  /** far flashes in the sky (StormSky directions) */
  skyFlash?: { dir: V3; amount: number }[];
  keyScale?: number; fillScale?: number;
  /** toward the key light (the low west glow through the deck), default front-left */
  keyDir?: V3;
  tower?: boolean;
};
/** the summit set with the storm kit's sky (dusk palette), ridges and lights */
export const Summit: React.FC<SummitProps> = ({ shadowTarget, shadowSize = 12, near = 0.15, wind = 0.85, flash = 0, flashAt = [0, 11, 0], skyFlash, keyScale = 1, fillScale = 1, keyDir = [-0.62, 0.42, 0.66], tower = true }) => {
  const st = useStage();
  const { camera } = useThree();
  useCamRange(near, STORM_FAR);
  setClock(st.f, wind, 0.1);
  const pal = PALETTES.dusk;
  setLeafLight(pal.lightDir, 0.2, camera);
  const F = FOL();
  const L = layout();
  const ground = polarTerrain("summit", 0, 0, 1400, summitY, groundCol, 110, 220, 0.5);
  const inst = useMemo(() => {
    const r = rng(5);
    const rockG = memo("lk-rock", () => rockGeo(11));
    const rocks = instanced(rockG, F.bark, L.rocks.map((s) => mat4(s.p, [s.tilt?.[0] ?? 0, s.yaw, s.tilt?.[1] ?? 0], [s.s, s.s * 0.8, s.s])),
      L.rocks.map(() => jitter("#c8c6c0", r, 0.01, 0.03, 0.06)));
    const tuftG = memo("lk-tuft", () => grassTuft(3, 1.15, ["#7d9a48", "#90a852", "#6e8a40", "#a6a462"]));
    const tufts = instanced(tuftG, F.plant, L.tufts.map((s) => mat4(s.p, [0, s.yaw, 0], s.s)), undefined, [false, true]);
    const tg = hardwoodGeo(21, 0.8), pal = leafPalette("spring");
    const oakW = instanced(tg.wood, F.bark, L.oaks.map((s) => mat4(s.p, [0, s.yaw, 0], s.s)));
    const oakC = instanced(tg.crown, F.crown, L.oaks.map((s) => mat4(s.p, [0, s.yaw, 0], s.s)), L.oaks.map(() => jitter(pal[Math.floor(r() * 4)], r, 0.015, 0.06, 0.05).multiplyScalar(0.62)));
    const blob = memo("lk-blob", () => blobCrownGeo(7));
    const forest = instanced(blob, F.crown, L.forest.map((s) => mat4(s.p, [0, s.yaw, 0], [s.s, s.s * 0.8, s.s])), L.forest.map(() => jitter(pal[Math.floor(r() * 4)], r, 0.02, 0.08, 0.07).multiplyScalar(0.55)), [false, false]);
    return [rocks, tufts, oakW, oakC, forest];
  }, [F, L]);
  const cp = st.cam.pos;
  const fdir: V3 = [flashAt[0] - cp[0], flashAt[1] + 300 - cp[1], flashAt[2] - cp[2]];
  return (
    <>
      <StormLights tint="dusk" target={shadowTarget} shadowSize={shadowSize} keyDir={keyDir} keyScale={3.0 * keyScale} fillScale={1.8 * fillScale} flash={flash} flashDir={[flashAt[0] - shadowTarget[0], 40, flashAt[2] - shadowTarget[2] + 20]} />
      <StormSky tint="dusk" fog={[70, 2200]} glowDir={[keyDir[0], 0.06, keyDir[2]]} flash={[...(flash > 0 ? [{ dir: fdir, amount: flash }] : []), ...(skyFlash ?? [])]} />
      <BlueRidge center={[0, 6, 0]} tint="dusk" near={1100} flash={flash * 0.6} flashAt={flashAt} />
      <mesh geometry={ground} material={F.ground} receiveShadow />
      {inst.map((m, i) => <primitive key={i} object={m} />)}
      {tower && <LookoutTower />}
    </>
  );
};
export { TW };
