// <CampfireClearing> (shot 3, "the years"): a small jungle glade with a campfire in a stone ring and three sitting logs,
// built for a 360-degree orbit at 2-3 m. Time passes INSIDE the shot, so everything is a continuous parameter:
//   tod 0 = night (fire-lit, stars through the canopy hole) .. 1 = dusk (violet-orange) .. 2 = day (green shade)
//   rain 0..1 (streaks, splashes, wet glossy ground / logs, grey short haze, the fire ducks), wind 0..1 (sway, slant).
// A gap in the trees (+x) shows a dirt path out to the village edge (two nipa huts, banana plants, palms) with a dropped
// basket and spilled fruit on the empty path; at dusk the low sun sits right at the end of that path.
// Local frame: fire at the origin, ground y = 0, path toward +x.
import React, { useMemo } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { useStage } from "../engine/context";
import type { GradeArg } from "../engine/post";
import { blobCrownGeo, broadleafGeo, MATS, palmGeo, setLeafLight } from "./foliage";
import { Campfire, Fireflies } from "./fire";
import { floorNoise, floorY, jungleLayout, JungleCanopy, JungleFloor, JungleOpts } from "./jungle";
import { WorldLights } from "./lights";
import { blendMood, GH_GRADES, lerpGrade, MOODS, MoodState } from "./moods";
import { Prop } from "./props";
import { Rain } from "./weather";
import { Sky } from "./sky";
import { clamp, fbm, instanced, jitter, lerp, mat4, memo, rng, setClock, smooth, useCamRange, V3 } from "./util";

const LOGS: { at: V3; rot: number }[] = [130, 222, 305].map((deg) => {
  const a = (deg * Math.PI) / 180;
  return { at: [Math.cos(a) * 1.8, 0, Math.sin(a) * 1.8] as V3, rot: -a + Math.PI / 2 };
});
export const CAMP = {
  fire: [0, 0, 0] as V3,
  jungle: { center: [0, 0, 0], radius: 24, seed: 11, clearing: 4.8, path: { dir: 0, width: 2.6 }, palms: 12, pad: 3, edgeDrop: 0, holes: [] } as JungleOpts,
  logs: LOGS,
  /** seat points (top of each log, centre), for the cast: [x, y, z] + the yaw that faces the fire */
  seats: LOGS.map((l) => ({ at: [l.at[0], 0.4, l.at[2]] as V3, faceFire: Math.atan2(-l.at[0], -l.at[2]) })),
  basket: [9.2, 0, 0.5] as V3,
  huts: [{ at: [36, 0, -7] as V3, rot: -0.3 }, { at: [44, 0, 6.5] as V3, rot: -1.9 }],
};
const RAIN_NIGHT: MoodState = {
  ...MOODS.campfire, sunI: 0.15, hemiSky: "#2a3440", hemiGround: "#0c0e10", hemiI: 0.4, fog: "#161c22", fogNear: 2, fogFar: 30,
  zenith: "#10161c", horizon: "#1c242c", haze: "#181e26", glowI: 0, disc: "none", discI: 0, stars: 0,
};
/** the mood of the clearing for a time of day (0 night .. 1 dusk .. 2 day) and rain (0..1) */
export function campMood(tod: number, rain: number): MoodState {
  const t = clamp(tod, 0, 2);
  const base = t <= 1 ? blendMood(MOODS.campfire, MOODS.dusk, smooth(0, 1, t)) : blendMood(MOODS.dusk, MOODS.day, smooth(1, 2, t));
  const wet = blendMood(RAIN_NIGHT, MOODS.rain, smooth(0.3, 1.6, t));
  return blendMood(base, wet, clamp(rain) * 0.9);
}
/** the matching grade (use as the shot's `grade`, e.g. grade: (f) => campGrade(tod(f), rain(f))) */
export function campGrade(tod: number, rain: number): GradeArg {
  const t = clamp(tod, 0, 2);
  const base = t <= 1 ? lerpGrade(GH_GRADES.campfire, GH_GRADES.dusk, smooth(0, 1, t)) : lerpGrade(GH_GRADES.dusk, GH_GRADES.day, smooth(1, 2, t));
  return lerpGrade(base, GH_GRADES.rain, clamp(rain) * (0.5 + 0.4 * smooth(0.3, 1.5, t)));
}

// ---------------------------------------------------------------- village edge beyond the gap
const GRASS = new THREE.Color("#5f7438"), DIRT = new THREE.Color("#6e5a44"), DARK = new THREE.Color("#4a4430");
const villageParts = () => memo("gh-village", () => {
  const r = rng(51), M = MATS(), grp = new THREE.Group();
  // wide ground under the whole world (a polar ring outside the jungle floor disc)
  const rings: number[] = [];
  for (let rr = 21; rr < 170; rr += 1.2 + rr * 0.03) rings.push(rr);
  const P: number[] = [], C: number[] = [], I: number[] = [], seg = 160, c = new THREE.Color();
  for (let i = 0; i < rings.length; i++) for (let k = 0; k < seg; k++) {
    const a = (k / seg) * Math.PI * 2, x = Math.cos(a) * rings[i], z = Math.sin(a) * rings[i], n = fbm(x / 6, z / 6, 3, 2);
    P.push(x, floorNoise(x, z) - 0.04, z);
    const onPath = Math.abs(z - 2.2 * Math.sin(Math.max(0, x - 24) * 0.05)) < 1.4 + 0.4 * n && x > 0;
    const yard = Math.hypot(x - 40, z) < 14;
    c.copy(DARK).lerp(GRASS, yard ? 0.9 : 0.35 + n * 0.4);
    if (onPath) c.lerp(DIRT, 0.85);
    C.push(c.r, c.g, c.b);
  }
  for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < seg; k++) {
    const a = i * seg + k, b = i * seg + ((k + 1) % seg), cc = (i + 1) * seg + k, d = (i + 1) * seg + ((k + 1) % seg);
    I.push(a, b, cc, b, d, cc);
  }
  const gg = new THREE.BufferGeometry();
  gg.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); gg.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); gg.setIndex(I); gg.computeVertexNormals();
  const ground = new THREE.Mesh(gg, M.ground); ground.receiveShadow = true; grp.add(ground);
  // forest ring (cauliflower crowns), open toward the village (+x)
  const cg = [blobCrownGeo(8), blobCrownGeo(9)], cm: THREE.Matrix4[][] = [[], []], cc: THREE.Color[][] = [[], []];
  const greens = ["#2f5e36", "#3a6a34", "#2a5440", "#45723a", "#4f7e3a"];
  for (let i = 0; i < 520; i++) {
    const a = r() * Math.PI * 2, d = 24 + r() * 90, x = Math.cos(a) * d, z = Math.sin(a) * d;
    const ang = Math.abs(Math.atan2(z, x));
    if (d > 28 && ang < 0.42 + 0.2 * (d / 110)) continue;         // the village opening
    const rad = 3.6 + r() * 3.2, k = i % 2;
    cm[k].push(mat4([x, rad * 0.6 + 8 + r() * 8, z], [0, r() * 6, 0], [rad, rad * 0.85, rad])); cc[k].push(jitter(greens[i % greens.length], r, 0.01, 0.05, 0.05));
  }
  cg.forEach((geo, i) => grp.add(instanced(geo, M.crown, cm[i], cc[i])));
  // palms + banana plants around the huts and along the path
  const pg = [palmGeo(61, { height: 10, lean: 1.5 }), palmGeo(62, { height: 12.5, lean: 2.8 })], pm: THREE.Matrix4[][] = [[], []], pc: THREE.Color[][] = [[], []];
  const bg = broadleafGeo(7, 2.4), bm: THREE.Matrix4[] = [], bc: THREE.Color[] = [];
  for (let i = 0; i < 26; i++) {
    const x = 26 + r() * 40, z = (r() < 0.5 ? -1 : 1) * (5 + r() * 16);
    if (CAMP.huts.some((h) => Math.hypot(x - h.at[0], z - h.at[2]) < 4.5)) continue;
    if (i % 3 === 0) { bm.push(mat4([x, -0.1, z], [0, r() * 6, 0], 0.8 + r() * 0.5)); bc.push(jitter("#ffffff", r, 0, 0, 0.06)); }
    else { const k = i % 2; pm[k].push(mat4([x, -0.1, z], [0, r() * 6, 0], 0.8 + r() * 0.4)); pc[k].push(jitter("#ffffff", r, 0, 0, 0.06)); }
  }
  pg.forEach((geo, i) => grp.add(instanced(geo, M.palm, pm[i], pc[i])));
  grp.add(instanced(bg, M.plant, bm, bc));
  return grp;
});

export type CampfireClearingProps = {
  tod?: number;            // 0 night .. 1 dusk .. 2 day (default 0)
  rain?: number;           // 0..1
  wind?: number;           // 0..1 (default 0.3)
  fire?: number;           // fire intensity 0..1.5 (default 1; 0 = out)
  basket?: boolean;        // the dropped basket on the path (default true)
  village?: boolean;       // huts beyond the gap (default true)
  fireflies?: number;      // 0..1 (default: on at night when dry)
  logs?: boolean;          // sitting logs (default true)
};
export const CampfireClearing: React.FC<CampfireClearingProps> = ({ tod = 0, rain = 0, wind = 0.3, fire = 1, basket = true, village = true, fireflies, logs = true }) => {
  const st = useStage();
  const { camera } = useThree();
  const m = campMood(tod, rain);
  useCamRange(0.05, 2000);
  setClock(st.f, lerp(wind, Math.max(wind, 0.7), rain * 0.6), rain);
  setLeafLight(m.sunDir, m.leafLift, camera);
  const grp = useMemo(() => villageParts().clone(), []);
  const L = jungleLayout(CAMP.jungle);
  const night = 1 - smooth(0.2, 0.9, tod);
  const ff = fireflies ?? night * (1 - rain);
  const wv: [number, number] = [0.12 + wind * 0.25, 0.04 + wind * 0.1];
  return (
    <>
      <WorldLights mood={m} target={[0, 0, 0]} shadowSize={26} shadowMap={4096} />
      <Sky mood={m} />
      <primitive object={grp} dispose={null} />
      <JungleCanopy {...CAMP.jungle} />
      <JungleFloor {...CAMP.jungle} shafts={0} />
      <Campfire at={[0, floorY(L, 0, 0), 0]} intensity={fire} rain={rain} wind={wv} smoke={0.35 + 0.4 * (1 - night)} light={1 + night * 0.15} />
      {logs ? CAMP.logs.map((l, i) => <Prop key={i} name="sitlog" seed={i + 2} at={[l.at[0], floorY(L, l.at[0], l.at[2]) - 0.04, l.at[2]]} rot={l.rot} />) : null}
      {basket ? <Prop name="basket" at={[CAMP.basket[0], floorY(L, CAMP.basket[0], CAMP.basket[2]), CAMP.basket[2]]} rot={0.6} /> : null}
      {village ? CAMP.huts.map((h, i) => <Prop key={i} name="hut" seed={i + 1} at={h.at} rot={h.rot} />) : null}
      {ff > 0.01 ? <Fireflies at={[0, 0.3, 0]} size={[9, 1.6, 9]} count={50} intensity={ff} /> : null}
      <Rain amount={rain} wind={wv} ground={0} fire={[0, 0, 0]} fireI={fire * 0.8} />
    </>
  );
};
