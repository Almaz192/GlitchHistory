// <AlpsWorld>: the whole Alps location in one element - terrain (painted meadows / forest / rock, snow by height and
// slope in the shader, so the snow line can move with the era), river, pine forests (instanced, snowy above ~250 m),
// the mule road, the chateau, sky, clouds, lights, clip range and shadow box that follow the camera. Optional: the 1913
// railway + steam train, the 1516 party. `era` 0 (1913) .. 1 (1516) dissolves everything modern (ERA_U) and raises the
// snow line from winter (110 m) to snow-capped tops (430 m); blend the mood / grade with eraMood / eraGrade.
import React, { useMemo } from "react";
import * as THREE from "three";
import { useStage } from "../../engine/context";
import { WorldLights } from "../lights";
import { blendMood, MoodState } from "../moods";
import { Clouds, CloudSpec, Sky } from "../sky";
import { clamp, jitter, memo, NOISE_GLSL, rng, setClock, useCamRange } from "../util";
import { floorY, pinesData, riverX, roadData, terrainGeo, terrainH } from "./alpsTerrain";
import { Railway, SteamTrain } from "./alpsRail";
import { ERA_U, Geo, JGRADES, JMOODS, V3 } from "./kit";
import { Chateau, TravelParty } from "./renaissance";
import type { GradeArg } from "../../engine/post";
import { getInputProps } from "remotion";
const DBG_SNOW = (getInputProps() as { jdbg?: { snow?: number } }).jdbg?.snow;

// ================================================================ terrain material (snow in the shader)
const SNOW_U = { uSnowLine: { value: 330 }, uSnowCol: { value: new THREE.Color("#eef2f8") } };
const terrainMat = () => memo("jalps-tmat", () => {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uSnowLine = SNOW_U.uSnowLine; sh.uniforms.uSnowCol = SNOW_U.uSnowCol;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", `#include <common>
      varying vec3 vWP; varying vec3 vWN;`).replace("#include <project_vertex>", `#include <project_vertex>
      vWP = (modelMatrix * vec4(transformed, 1.0)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal);`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
      uniform float uSnowLine; uniform vec3 uSnowCol; varying vec3 vWP; varying vec3 vWN;
      ${NOISE_GLSL}`).replace("#include <color_fragment>", `#include <color_fragment>
      {
        vec3 wn = normalize(vWN), aw4n = pow(abs(wn), vec3(4.0)), aw = aw4n / (aw4n.x + aw4n.y + aw4n.z);
        // box-mapped noise (no vertical streaks on cliffs)
        float n1 = ghNoise(vWP.xz * 0.012) * aw.y + ghNoise(vWP.zy * 0.012) * aw.x + ghNoise(vWP.xy * 0.012) * aw.z;
        float n2 = ghNoise(vWP.xz * 0.05 + 3.0) * aw.y + ghNoise(vWP.zy * 0.05 + 3.0) * aw.x + ghNoise(vWP.xy * 0.05 + 3.0) * aw.z;
        float n3 = ghNoise(vWP.xz * 0.22 + 7.0) * aw.y + ghNoise(vWP.zy * 0.22 + 7.0) * aw.x + ghNoise(vWP.xy * 0.22 + 7.0) * aw.z;
        diffuseColor.rgb *= 0.95 + 0.07 * n1;
        // graphic snow: crisp, noise-shaped edges (toy look), on gentler slopes first, everything above line + 260 m
        float line = uSnowLine + n1 * 50.0;
        float fs = (wn.y - 0.5) * 2.4 + (vWP.y - line) / 110.0 + n2 * 0.45 + n3 * 0.12;
        float sn = smoothstep(-0.05, 0.05, fs) * smoothstep(line - 60.0, line - 20.0, vWP.y);
        sn = max(sn, smoothstep(line + 230.0, line + 290.0, vWP.y + n2 * 40.0));
        diffuseColor.rgb = mix(diffuseColor.rgb, uSnowCol * (0.96 + 0.04 * n3), sn);
      }`).replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
      {
        // procedural relief: world-space bump from box-mapped fbm (55 m features), stronger on steep rock
        vec3 wn2 = normalize(vWN), aw4 = pow(abs(wn2), vec3(4.0)), aw2 = aw4 / (aw4.x + aw4.y + aw4.z);
        #define JHB(p) ((ghNoise((p).xz * 0.012) + 0.4 * ghNoise((p).xz * 0.03 + 3.0)) * aw2.y + (ghNoise((p).zy * 0.012 + 5.0) + 0.4 * ghNoise((p).zy * 0.03 + 8.0)) * aw2.x + (ghNoise((p).xy * 0.012 + 9.0) + 0.4 * ghNoise((p).xy * 0.03 + 2.0)) * aw2.z)
        float b0 = JHB(vWP);
        vec3 gb = vec3(JHB(vWP + vec3(2.0, 0.0, 0.0)) - b0, JHB(vWP + vec3(0.0, 2.0, 0.0)) - b0, JHB(vWP + vec3(0.0, 0.0, 2.0)) - b0) * 0.5;
        float steep = 1.0 - smoothstep(0.55, 0.9, wn2.y);
        vec3 nw = normalize(wn2 - (gb - wn2 * dot(gb, wn2)) * (10.0 + 18.0 * steep));
        normal = normalize(mix(normal, normalize((viewMatrix * vec4(nw, 0.0)).xyz), 0.85));
      }`);
  };
  m.customProgramCacheKey = () => "jalps-terrain";
  return m;
});

// ================================================================ river + road ribbons
const riverGeo = () => memo("jalps-river", () => {
  const pos: number[] = [], idx: number[] = [];
  let n = 0;
  for (let z = 420; z >= -2900; z -= 6) {
    const w = 6.5 + clamp((-z - 200) / 1500) * 6, x = riverX(z), y = floorY(z) - 0.05;
    pos.push(x - w, y, z, x + w, y, z);
    if (n > 0) { const o = (n - 1) * 2; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
    n++;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
});
const roadGeo = () => memo("jalps-road-geo", () => {
  const R = roadData(), prof: [number, string][] = [[-2.5, "#8f8058"], [-1.3, "#a08660"], [-0.8, "#7a6448"], [-0.5, "#a68c66"], [0.5, "#a68c66"], [0.8, "#7a6448"], [1.3, "#a08660"], [2.5, "#8f8058"]];
  const G = new Geo();
  for (let k = 0; k < prof.length - 1; k++) {
    const pos: number[] = [], idx: number[] = [], cl: number[] = [];
    R.pts.forEach((p, i) => {
      const q = R.pts[Math.min(R.pts.length - 1, i + 1)], o = R.pts[Math.max(0, i - 1)];
      const tx = q.x - o.x, tz = q.z - o.z, l = Math.hypot(tx, tz) || 1, rx = -tz / l, rz = tx / l;
      for (const j of [k, k + 1]) {
        const u = prof[j][0], x = p.x + rx * u, z = p.z + rz * u;
        pos.push(x, terrainH(x, z) + 0.22, z);
        const c = new THREE.Color(prof[j][1]); cl.push(c.r, c.g, c.b);
      }
      if (i > 0) { const b = (i - 1) * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(cl, 3));
    g.setIndex(idx); g.computeVertexNormals();
    G.add(g, null);
  }
  return G.build();
});

// ================================================================ pines
const pineGeo = (snow: boolean) => memo(`jalps-pine-${snow}`, () => {
  const G = new Geo();
  G.cyl(0.22, 0.32, 3.2, [0, 1.4, 0], "#5a4434", [0, 0, 0], 6);
  const tiers: [number, number, number][] = [[2.6, 5.2, 2.2], [2.1, 4.4, 5.0], [1.55, 3.6, 7.6], [1.0, 3.0, 9.9], [0.55, 2.2, 11.8]];
  tiers.forEach(([r, h, y], i) => {
    const g = new THREE.ConeGeometry(r, h, 9, 1);
    const top = new THREE.Color(snow ? "#e8eef4" : "#4a7448"), base = new THREE.Color("#2c4a32").lerp(new THREE.Color("#3a5a3a"), i / 5);
    const p = g.attributes.position, n = g.attributes.normal, c = new Float32Array(p.count * 3), col = new THREE.Color();
    for (let v = 0; v < p.count; v++) {
      const k = clamp((p.getY(v) + h / 2) / h);
      col.copy(base).lerp(new THREE.Color("#3e6a40"), k * 0.6);
      if (snow) col.lerp(top, clamp((n.getY(v) - 0.25) * 2.5) * (0.55 + 0.45 * k));
      c.set([col.r, col.g, col.b], v * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(c, 3));
    G.add(g, null, [0, y, 0]);
  });
  return G.build();
});
const pineMeshes = () => memo("jalps-pine-meshes", () => {
  const P = pinesData(), mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), r = rng(5);
  return [false, true].map((snow) => {
    const items = P.filter((p) => p.snow === snow);
    const im = new THREE.InstancedMesh(pineGeo(snow), mat, Math.max(1, items.length));
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), c = new THREE.Color();
    items.forEach((it, i) => {
      im.setMatrixAt(i, m.compose(p.set(...it.p), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), it.c * 6.28), s.set(it.s, it.s * (0.9 + r() * 0.25), it.s)));
      im.setColorAt(i, jitter("#ffffff", r, 0.02, 0.05, 0.08, c));
    });
    im.count = items.length; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false;
    return im;
  });
});

// ================================================================ clouds + moods
export const ALPS_CLOUDS: CloudSpec[] = [
  { at: [-600, 620, -300], size: 220, flat: 0.3 }, { at: [700, 700, -700], size: 260, flat: 0.3 }, { at: [300, 760, 500], size: 240, flat: 0.3 },
  { at: [-900, 820, 700], size: 320, flat: 0.3 }, { at: [1200, 860, -200], size: 360, flat: 0.3 }, { at: [-300, 900, -1600], size: 420, flat: 0.25 },
  { at: [900, 950, -2400], size: 520, flat: 0.25 }, { at: [-1400, 920, -2200], size: 480, flat: 0.25 }, { at: [100, 700, -900], size: 180, flat: 0.3 },
];
/** the Alps mood across the era (0 = 1913 crisp day, 1 = 1516 golden sfumato) */
export const eraMood = (era: number): MoodState => blendMood(JMOODS.alps, JMOODS.renaissance, clamp(era));
export const eraGrade = (era: number): GradeArg => ({ from: JGRADES.alps, to: JGRADES.renaissance, t: clamp(era) });

export type AlpsWorldProps = {
  era?: number;                         // 0 = 1913 .. 1 = 1516
  mood?: MoodState;                     // default eraMood(era)
  train?: { sAt: (f: number) => number; steam?: number } | null;
  party?: { s: number; walk: number } | null;
  rail?: boolean;                       // the line + viaduct (default: while era < 1)
  clouds?: CloudSpec[];
  cloudDrift?: V3;                      // offset for time-lapse cloud streaming (m)
  shadowTarget?: V3;
};
export const AlpsWorld: React.FC<AlpsWorldProps> = ({ era = 0, mood, train = null, party = null, rail, clouds = ALPS_CLOUDS, cloudDrift = [0, 0, 0], shadowTarget }) => {
  const st = useStage();
  const m = mood ?? eraMood(era);
  const cp = st.cam.pos, ground = terrainH(cp[0], cp[2]), cl = Math.max(1, cp[1] - ground);
  useCamRange(clamp(cl * 0.01, 0.08, 2.5), 12000);
  setClock(st.f, 0.3, 0);
  ERA_U.uDissolve.value = clamp(era) <= 0.001 ? 0 : clamp(era);
  // winter 1913 (Peruggia travelled in late November / December): low snow line; 1516: snow only on the tops
  SNOW_U.uSnowLine.value = DBG_SNOW ?? 110 + 320 * clamp(era);
  const meshes = useMemo(() => {
    const t = new THREE.Mesh(terrainGeo(), terrainMat()); t.receiveShadow = true; t.castShadow = false;   // no self-shadow: grazing-sun acne streaks on the slopes
    const river = new THREE.Mesh(riverGeo(), new THREE.MeshStandardMaterial({ color: "#4f8aa2", roughness: 0.18, metalness: 0.05 })); river.receiveShadow = true;
    const road = new THREE.Mesh(roadGeo(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); road.receiveShadow = true;
    return { t, river, road, pines: pineMeshes() };
  }, []);
  const look = st.cam.look;
  const tgt: V3 = shadowTarget ?? [look[0], terrainH(look[0], look[2]), look[2]];
  const S = clamp(cl * 1.4, 70, 1400);
  const showRail = rail ?? era < 0.999;
  return (
    <>
      <WorldLights mood={m} target={tgt} shadowSize={S} shadowMap={4096} />
      <Sky mood={m} />
      {clouds.length ? <group position={cloudDrift}><Clouds mood={m} clouds={clouds} /></group> : null}
      <primitive object={meshes.t} dispose={null} />
      <primitive object={meshes.river} dispose={null} />
      <primitive object={meshes.road} dispose={null} />
      {meshes.pines.map((p, i) => <primitive key={i} object={p} dispose={null} />)}
      {showRail ? <Railway /> : null}
      {showRail && train ? <SteamTrain sAt={train.sAt} steam={train.steam ?? 1} mood={m} /> : null}
      <Chateau />
      {party ? <TravelParty s={party.s} walk={party.walk} /> : null}
    </>
  );
};
