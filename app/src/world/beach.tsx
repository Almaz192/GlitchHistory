// <NightBeach> (shot 2, 1944): a moonlit beach at the jungle edge. Sand slopes to a gentle surf (the <Ocean> with a
// straight shore, foam lines lapping), the moon hangs over the sea (-z) with its glitter path, leaning coconut palms
// and a dark jungle wall behind (+z), a wooden boat pulled up on the sand with oars, a stack of supply crates with a
// kerosene lantern on top (warm pool of light), a driftwood log and dark rocks at the waterline. No flags.
// Local frame: origin = where the two characters stand (BEACH.stand), sand height from beachY().
import React, { useMemo } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { useStage } from "../engine/context";
import { blobCrownGeo, MATS, palmGeo, rockGeo, setLeafLight } from "./foliage";
import { KeroseneLamp } from "./fire";
import { JungleCanopy, JungleFloor, JungleOpts } from "./jungle";
import { WorldLights } from "./lights";
import { MoodArg, MOODS, moodOf, sunAt } from "./moods";
import { Ocean } from "./ocean";
import { Prop } from "./props";
import { Clouds, CloudSpec, Sky } from "./sky";
import { fbm, instanced, jitter, mat4, memo, rng, setClock, smooth, useCamRange, V3 } from "./util";

const SHORE_Z = -9;
/** sand height at local x, z (sea toward -z) */
export function beachY(x: number, z: number) {
  const d = z - SHORE_Z + 3.0 * fbm(x * 0.035, 0.5, 2, 1) + 1.2 * fbm(x * 0.13, 3.1, 2, 2);
  if (d < 0) return Math.max(-3, d * 0.12);
  const dunes = 0.12 * fbm(x / 5, z / 5, 2, 3) * smooth(4, 12, d);
  return 0.075 * Math.min(d, 12) + 0.6 * smooth(12, 24, d) + dunes;
}
const JUNGLE_C: V3 = [0, 0, 40];
JUNGLE_C[1] = Math.round(beachY(0, 40) * 100) / 100;
export const BEACH = {
  stand: [0, beachY(0, 0), 0] as V3,            // where the two characters stand
  lantern: [1.35, beachY(1.2, -0.9) + 0.97, -0.85] as V3,
  boat: [-1.7, beachY(-1.7, -3.0), -3.0] as V3,
  moonDir: sunAt(5, 8),
  jungle: { center: JUNGLE_C, radius: 24, seed: 21, palms: 14, canopy: 0.9, pad: 1.5 } as JungleOpts,
};
/** the moonlit mood of the beach: the "moon" preset with the moon over the sea */
export const BEACH_MOOD = { ...MOODS.moon, sunDir: BEACH.moonDir, lightDir: sunAt(5, 36), sunI: 1.25, hemiI: 0.75 };

const SAND = new THREE.Color("#c9b08a"), WET = new THREE.Color("#8e7a60"), BERM = new THREE.Color("#5a6a3a"), FLOOR = new THREE.Color("#3e4a2c");
const sandGeo = () => memo("gh-beach-sand", () => {
  const g = new THREE.PlaneGeometry(220, 150, 220, 150);
  g.rotateX(-Math.PI / 2); g.translate(0, 0, 40); g.deleteAttribute("uv");
  const p = g.attributes.position, cl = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), y = beachY(x, z), d = z - SHORE_Z, n = fbm(x / 4, z / 4, 3, 7);
    p.setY(i, y);
    c.copy(SAND).multiplyScalar(0.94 + 0.08 * n).lerp(WET, 1 - smooth(-0.5, 3.5 + n, d));
    c.lerp(BERM, smooth(14, 22, d + n * 4)).lerp(FLOOR, smooth(22, 30, d));
    cl.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(cl, 3));
  g.computeVertexNormals();
  return g;
});
const beachParts = () => memo("gh-beach-parts", () => {
  const r = rng(31), M = MATS(), grp = new THREE.Group();
  const sand = new THREE.Mesh(sandGeo(), M.sand); sand.receiveShadow = true; grp.add(sand);
  // palms along the top of the beach, leaning toward the sea
  const pg = [palmGeo(41, { height: 9.5, lean: 2.8 }), palmGeo(42, { height: 11.5, lean: 4.0 }), palmGeo(43, { height: 7.5, lean: 2.0 })];
  const pm: THREE.Matrix4[][] = [[], [], []], pc: THREE.Color[][] = [[], [], []];
  for (let i = 0; i < 26; i++) {
    const x = -48 + i * 3.8 + (r() - 0.5) * 2.5, z = 14 + r() * 9;
    if (Math.abs(x) < 6 && z < 18) continue;
    const k = i % 3;
    pm[k].push(mat4([x, beachY(x, z) - 0.1, z], [0, -Math.PI / 2 + (r() - 0.5) * 0.9, 0], 0.85 + r() * 0.35)); pc[k].push(jitter("#ffffff", r, 0, 0, 0.06));
  }
  pg.forEach((g, i) => grp.add(instanced(g, M.palm, pm[i], pc[i])));
  // far jungle mass behind the patch (cauliflower crowns)
  const cg = [blobCrownGeo(5), blobCrownGeo(6)], cm: THREE.Matrix4[][] = [[], []], cc: THREE.Color[][] = [[], []];
  const greens = ["#2f5e36", "#3a6a34", "#2a5440", "#45723a"];
  for (let i = 0; i < 260; i++) {
    const x = (r() - 0.5) * 200, z = 26 + r() * 70;
    if (Math.hypot(x - JUNGLE_C[0], z - JUNGLE_C[2]) < 20) continue;
    const rad = 3.5 + r() * 3, k = i % 2;
    cm[k].push(mat4([x, beachY(x, z) + rad * 0.9 + smooth(26, 40, z) * 6, z], [0, r() * 6, 0], [rad, rad * 0.9, rad])); cc[k].push(jitter(greens[i % 4], r, 0.01, 0.05, 0.05));
  }
  // low bush mass behind the patch, so no open sky shows between the far trunks
  for (let i = 0; i < 160; i++) {
    const x = (r() - 0.5) * 160, z = 46 + r() * 40, rad = 2.2 + r() * 2.2, k = i % 2;
    cm[k].push(mat4([x, beachY(x, z) + rad * 0.45, z], [0, r() * 6, 0], [rad * 1.3, rad, rad * 1.3])); cc[k].push(jitter(greens[i % 4], r, 0.01, 0.05, 0.05).multiplyScalar(0.8));
  }
  cg.forEach((g, i) => grp.add(instanced(g, M.crown, cm[i], cc[i])));
  // rocks at the waterline
  const rm: THREE.Matrix4[] = [], rc: THREE.Color[] = [];
  for (let i = 0; i < 14; i++) {
    const x = (r() < 0.5 ? -1 : 1) * (12 + r() * 40), z = SHORE_Z + (r() - 0.6) * 5, s = 0.6 + r() * 1.8;
    rm.push(mat4([x, beachY(x, z) - s * 0.2, z], [0, r() * 6, 0], [s * 1.3, s, s])); rc.push(jitter("#8a8a8a", r, 0, 0, 0.06));
  }
  grp.add(instanced(rockGeo(8), M.bark, rm, rc));
  return grp;
});

export const BEACH_CLOUDS: CloudSpec[] = [
  { at: [-330, 110, -420], size: 170, flat: 0.25 }, { at: [260, 130, -560], size: 210, flat: 0.25 }, { at: [-120, 260, -900], size: 260, flat: 0.2 }, { at: [420, 100, -300], size: 140, flat: 0.25 },
];

export type NightBeachProps = {
  mood?: MoodArg;          // default BEACH_MOOD (moon over the sea)
  lantern?: number;        // lantern brightness 0..1.5 (default 1)
  wind?: number;           // 0..1 (default 0.3)
  surf?: number;           // wave height multiplier (default 0.7)
  props?: boolean;         // boat, crates, lantern (default true)
};
/** the whole beach set incl. sky, sea, lights and clip range (origin = BEACH.stand on the sand) */
export const NightBeach: React.FC<NightBeachProps> = ({ mood = BEACH_MOOD, lantern = 1, wind = 0.3, surf = 0.7, props = true }) => {
  const st = useStage();
  const { camera } = useThree();
  const m = moodOf(mood);
  useCamRange(0.05, 4000);
  setClock(st.f, wind, 0);
  setLeafLight(m.sunDir, m.leafLift, camera);
  const grp = useMemo(() => beachParts().clone(), []);
  const b = BEACH.boat;
  return (
    <>
      <WorldLights mood={m} target={[0, BEACH.stand[1], 0]} shadowSize={22} shadowMap={4096} />
      <Sky mood={m} discSize={1.3} />
      <Clouds mood={m} clouds={BEACH_CLOUDS} opacity={0.55} />
      <Ocean mood={m} shore={{ p: [0, SHORE_Z], n: [0, 1] }} amp={surf} reef={false} />
      <primitive object={grp} dispose={null} />
      <JungleCanopy {...BEACH.jungle} />
      <JungleFloor {...BEACH.jungle} shafts={0} />
      {props ? (
        <>
          <Prop name="boat" at={[b[0], b[1] - 0.14, b[2]]} rot={0.35} tilt={[0.0, 0.09]} />
          <Prop name="oar" at={[-1.2, beachY(-1.2, -1.4) + 0.03, -1.4]} rot={1.3} tilt={[0, 0.03]} />
          <Prop name="oar" at={[-1.6, beachY(-1.6, -0.9) + 0.03, -0.9]} rot={1.05} />
          <Prop name="crate" seed={1} at={[1.2, beachY(1.2, -0.9), -0.9]} rot={0.25} />
          <Prop name="crate" seed={2} at={[1.95, beachY(1.95, -0.6), -0.6]} rot={-0.15} />
          <Prop name="crate" seed={3} at={[1.3, beachY(1.2, -0.9) + 0.49, -0.85]} rot={0.1} />
          <Prop name="crate" seed={4} at={[1.7, beachY(1.7, 0.4), 0.4]} rot={0.8} />
          <Prop name="sitlog" seed={5} at={[-3.2, beachY(-3.2, 1.8) - 0.05, 1.8]} rot={0.4} />
          <KeroseneLamp at={BEACH.lantern} intensity={lantern} rot={0.3} />
        </>
      ) : null}
    </>
  );
};
