// GH04 shots 9a-9b (owner: agent B): a quiet forest pond in the Blue Ridge, June 1977, a storm overhead.
// Pond axes: the fisherman's spot is the origin (grass bank, y ≈ 0), the pond lies toward -z (an irregular oval
// ~18 x 12 m centred at POND.c, water at POND.water), the woods close in behind him (+z) and round the far shore,
// a thicket of bushes behind-left of him (where the bear comes out: POND.thicket), the hazy ridges beyond (storm kit,
// "day" palette). Water: dark, glossy, sky-tinted at grazing angles, slow ripples (shader, written during render).
import React, { useMemo } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { useStage } from "../../engine/context";
import { untone } from "../../engine/tone";
import { StormSky, BlueRidge, StormLights, PALETTES, STORM_FAR } from "../storm";
import { MATS as FOL, grassTuft, rockGeo, lumpGeo, blobCrownGeo, setLeafLight } from "../foliage";
import { fbm, setClock, useCamRange, instanced, mat4, jitter, smooth as smoothK, NOISE_GLSL, WIND } from "../util";
import { hardwoodGeo, leafPalette, polarTerrain, rng, memo, V3 } from "./kit";

export const POND = { c: [0.6, 0, -8.2] as V3, rx: 9.5, rz: 6.6, water: -0.2, thicket: [-3.6, 0, 2.6] as V3, spot: [0, 0, -1.25] as V3 };
/** the open sky behind him (seen past him from the pond): bearing from his spot, degrees from +z */
const inWedge = (x: number, z: number) => { const a = (Math.atan2(x - POND.spot[0], z - POND.spot[2]) * 180) / Math.PI; return a > -38 && a < 62; };
const fromSpot = (x: number, z: number) => Math.hypot(x - POND.spot[0], z - POND.spot[2]);
/** 0 at the pond centre, 1 on the shore line (irregular) */
export function pondE(x: number, z: number) {
  const dx = (x - POND.c[0]) / POND.rx, dz = (z - POND.c[2]) / POND.rz, a = Math.atan2(dz, dx);
  return Math.hypot(dx, dz) / (1 + 0.1 * Math.sin(a * 3 + 1) + 0.06 * Math.sin(a * 5 + 2));
}
/** ground height around the pond */
export function pondY(x: number, z: number) {
  const e = pondE(x, z), r = Math.hypot(x - POND.c[0], z - POND.c[2]);
  const bank = 0.08 * fbm(x / 3, z / 3, 3, 5) + 0.012 * Math.max(0, r - 14) + 2.5 * fbm(x / 60, z / 60, 2, 8) * smoothK(20, 60, r);
  const basin = -0.75 * smoothK(1.06, 0.8, e) - 0.25 * smoothK(1.18, 1.0, e);
  return bank + basin + 0.02;
}
const GR = new THREE.Color("#6a8a3e"), GR2 = new THREE.Color("#7e8e46"), MUD = new THREE.Color("#6a5a44"), LEAFL = new THREE.Color("#5a5a36");
const groundCol = (x: number, z: number) => {
  const e = pondE(x, z), n = fbm(x / 4, z / 4, 3, 3);
  const c = GR.clone().lerp(GR2, Math.min(1, Math.max(0, 0.5 + n)));
  c.lerp(MUD, smoothK(1.14, 1.0, e));
  c.lerp(LEAFL, smoothK(14, 22, Math.hypot(x - POND.c[0], z - POND.c[2])) * 0.7);
  return c;
};

type Spot = { p: V3; s: number; yaw: number };
const layout = () => memo("lk-pond-layout", () => {
  const r = rng(77);
  const free = (x: number, z: number, rad: number) => fromSpot(x, z) > rad && Math.hypot(x - POND.thicket[0], z - POND.thicket[2]) > 1.4 + rad * 0.3;
  const trees: Spot[] = [], bushes: Spot[] = [], reeds: Spot[] = [], tufts: Spot[] = [], rocks: Spot[] = [], pads: Spot[] = [], forest: Spot[] = [];
  // a ring of hardwoods round the pond (gap toward the camera side over the water), thicker behind him
  for (let i = 0; i < 70; i++) {
    const a = r() * Math.PI * 2, e = 1.35 + r() * 1.6;
    const x = POND.c[0] + Math.cos(a) * POND.rx * e, z = POND.c[2] + Math.sin(a) * POND.rz * e;
    if (!free(x, z, 3.2) || (inWedge(x, z) && fromSpot(x, z) < 40)) continue;
    trees.push({ p: [x, pondY(x, z) - 0.1, z], s: 9 + r() * 6, yaw: r() * 6.28 });
  }
  for (let i = 0; i < 26; i++) {
    const x = (r() - 0.5) * 26, z = 4.5 + r() * 10;
    if (!free(x, z, 3.5) || inWedge(x, z)) continue;
    trees.push({ p: [x, pondY(x, z) - 0.1, z], s: 9 + r() * 6, yaw: r() * 6.28 });
  }
  // the thicket the bear comes out of + bushes along the woods' edge
  for (let i = 0; i < 9; i++) {
    const a = r() * 6.28, d = 0.7 + r() * 1.3, x = POND.thicket[0] - 0.8 + Math.cos(a) * d * 1.3, z = POND.thicket[2] + 1.0 + Math.abs(Math.sin(a)) * d;
    bushes.push({ p: [x, pondY(x, z), z], s: 0.7 + r() * 0.5, yaw: r() * 6.28 });
  }
  for (let i = 0; i < 40; i++) {
    const a = r() * Math.PI * 2, e = 1.12 + r() * 0.5;
    const x = POND.c[0] + Math.cos(a) * POND.rx * e, z = POND.c[2] + Math.sin(a) * POND.rz * e;
    if (!free(x, z, 2.6)) continue;
    bushes.push({ p: [x, pondY(x, z), z], s: 0.6 + r() * 0.7, yaw: r() * 6.28 });
  }
  // reeds in clumps along the shore (not in front of him)
  for (let c = 0; c < 22; c++) {
    const a = r() * Math.PI * 2, x0 = POND.c[0] + Math.cos(a) * POND.rx * 0.98, z0 = POND.c[2] + Math.sin(a) * POND.rz * 0.98;
    if (fromSpot(x0, z0) < 4.2) continue;            // keep the bank in front of him clear (the cameras look across it)
    for (let i = 0; i < 26; i++) { const x = x0 + (r() - 0.5) * 1.6, z = z0 + (r() - 0.5) * 1.2; reeds.push({ p: [x, Math.max(POND.water - 0.25, pondY(x, z)), z], s: 0.8 + r() * 0.6, yaw: r() * 6.28 }); }
  }
  for (let i = 0; i < 3600; i++) {
    const x = (r() - 0.5) * 40, z = -24 + r() * 44;
    if (pondE(x, z) < 1.08 || fromSpot(x, z) < 0.45) continue;
    tufts.push({ p: [x, pondY(x, z) - 0.02, z], s: 0.8 + r() * 1.0, yaw: r() * 6.28 });
  }
  for (let i = 0; i < 22; i++) {
    const a = r() * Math.PI * 2, e = 0.96 + r() * 0.18;
    const x = POND.c[0] + Math.cos(a) * POND.rx * e, z = POND.c[2] + Math.sin(a) * POND.rz * e;
    if (fromSpot(x, z) < 1.6) continue;
    const s = 0.25 + r() * 0.6;
    rocks.push({ p: [x, pondY(x, z) - s * 0.2, z], s, yaw: r() * 6.28 });
  }
  rocks.push({ p: [1.7, pondY(1.7, 0.5) - 0.12, 0.5], s: 0.42, yaw: 1.2 }, { p: [-1.9, pondY(-1.9, -0.4) - 0.1, -0.4], s: 0.3, yaw: 0.4 });
  for (let i = 0; i < 46; i++) {
    const a = r() * Math.PI * 2, e = 0.55 + r() * 0.4;
    pads.push({ p: [POND.c[0] + Math.cos(a) * POND.rx * e, POND.water + 0.006, POND.c[2] + Math.sin(a) * POND.rz * e], s: 0.13 + r() * 0.12, yaw: r() * 6.28 });
  }
  for (let i = 0; i < 2600; i++) {
    const a = r() * 6.28, d = 30 + Math.pow(r(), 0.6) * 520, x = POND.c[0] + Math.cos(a) * d, z = POND.c[2] + Math.sin(a) * d;
    if (inWedge(x, z) && fromSpot(x, z) < 90) continue;
    forest.push({ p: [x, pondY(x, z) + 4 + r() * 3, z], s: 7 + r() * 5, yaw: r() * 6.28 });
  }
  return { trees, bushes, reeds, tufts, rocks, pads, forest };
});

// ---------------------------------------------------------------- reeds + lily pads
const reedGeo = () => memo("lk-reed", () => {
  const r = rng(4), pos: number[] = [], cl: number[] = [];
  for (let i = 0; i < 7; i++) {
    const a = r() * 6.28, h = 0.8 + r() * 0.7, lean = 0.08 + r() * 0.12, w = 0.014, ox = (r() - 0.5) * 0.12, oz = (r() - 0.5) * 0.12;
    const dx = Math.cos(a), dz = Math.sin(a), px = -dz * w, pz = dx * w;
    const c = new THREE.Color(["#6e8a44", "#86964e", "#5e7a3c"][i % 3]);
    const P = (t: number): V3 => [ox + dx * lean * t * t, h * t, oz + dz * lean * t * t];
    for (let s = 0; s < 4; s++) {
      const [x0, y0, z0] = P(s / 4), [x1, y1, z1] = P((s + 1) / 4), k0 = 1 - s / 4.4, k1 = 1 - (s + 1) / 4.4;
      pos.push(x0 - px * k0, y0, z0 - pz * k0, x0 + px * k0, y0, z0 + pz * k0, x1 + px * k1, y1, z1 + pz * k1, x0 - px * k0, y0, z0 - pz * k0, x1 + px * k1, y1, z1 + pz * k1, x1 - px * k1, y1, z1 - pz * k1);
      for (let q = 0; q < 6; q++) { const m = 0.6 + 0.5 * (s / 4); cl.push(c.r * m, c.g * m, c.b * m); }
    }
    if (i % 2 === 0) {   // a cattail head
      const [x, y, z] = P(0.92);
      const g = new THREE.CapsuleGeometry(0.022, 0.12, 3, 6).toNonIndexed(); g.translate(x, y, z);
      const gp = g.attributes.position;
      for (let q = 0; q < gp.count; q++) { pos.push(gp.getX(q), gp.getY(q), gp.getZ(q)); cl.push(0.28, 0.17, 0.09); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(cl, 3));
  g.computeVertexNormals();
  return g;
});
const padGeo = () => memo("lk-pad", () => {
  const g = new THREE.CircleGeometry(1, 20, 0.35, Math.PI * 2 - 0.35);
  g.rotateX(-Math.PI / 2);
  const c = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < c.length; i += 3) c.set([0.3, 0.45, 0.2], i);
  g.setAttribute("color", new THREE.BufferAttribute(c, 3));
  return g;
});

// ---------------------------------------------------------------- water
const waterMat = () => memo("lk-water", () => {
  const m = new THREE.MeshStandardMaterial({ color: "#2c3a36", roughness: 0.12, metalness: 0.0 });
  const u = { uSky: { value: new THREE.Color() }, uSky2: { value: new THREE.Color() }, uTime: WIND.uTime, uRing: { value: 0 } };
  m.userData.u = u;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWW;").replace("#include <project_vertex>", "#include <project_vertex>\nvWW = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vWW; uniform vec3 uSky, uSky2; uniform float uTime, uRing;
      ${NOISE_GLSL}`).replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
      {
        vec2 q = vWW.xz * 1.6 + vec2(uTime * 0.12, uTime * 0.07);
        float h1 = ghNoise(q) + 0.5 * ghNoise(q * 2.3 - uTime * 0.2);
        vec3 nW = normalize(vec3(dFdx(h1) * 0.0 + 0.06 * ghNoise(q * 1.3 + 3.0), 1.0, 0.06 * ghNoise(q * 1.7 - 5.0)));
        normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
      }`).replace("#include <opaque_fragment>", `
      {
        vec3 V = normalize(cameraPosition - vWW);
        vec3 nW = normalize(vec3(0.06 * ghNoise(vWW.xz * 2.1 + uTime * 0.1), 1.0, 0.06 * ghNoise(vWW.xz * 2.7 - uTime * 0.13)));
        float fr = pow(1.0 - max(dot(nW, V), 0.0), 3.0);
        vec3 refl = mix(uSky2, uSky, smoothstep(0.0, 0.6, fr));
        outgoingLight = mix(outgoingLight, refl, 0.25 + 0.6 * fr);
      }
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => "lk-water";
  return m;
});

export type PondProps = {
  shadowTarget: V3; shadowSize?: number; near?: number; wind?: number;
  flash?: number; flashAt?: V3; keyScale?: number; fillScale?: number; keyDir?: V3;
};
export const PondWorld: React.FC<PondProps> = ({ shadowTarget, shadowSize = 6, near = 0.06, wind = 0.55, flash = 0, flashAt = [0, 2, 0], keyScale = 1, fillScale = 1, keyDir = [0.35, 0.75, -0.55] }) => {
  const st = useStage();
  const { camera } = useThree();
  useCamRange(near, STORM_FAR);
  setClock(st.f, wind, 0.25);
  const pal = PALETTES.day;
  setLeafLight(pal.lightDir, 0.15, camera);
  const F = FOL();
  const L = layout();
  const ground = polarTerrain("pond", POND.c[0], POND.c[2], 900, pondY, (x, z) => groundCol(x, z), 120, 200, 0.3);
  const inst = useMemo(() => {
    const r = rng(9), pal = leafPalette("summer");
    const tg = hardwoodGeo(31, 0), tg2 = hardwoodGeo(37, 0.2);
    const half = Math.floor(L.trees.length / 2), A = L.trees.slice(0, half), B = L.trees.slice(half);
    const cols = (n: number) => Array.from({ length: n }, () => jitter(pal[Math.floor(r() * 4)], r, 0.015, 0.06, 0.06));
    const out: THREE.Object3D[] = [
      instanced(tg.wood, F.bark, A.map((s) => mat4(s.p, [0, s.yaw, 0], s.s))),
      instanced(tg.crown, F.crown, A.map((s) => mat4(s.p, [0, s.yaw, 0], s.s)), cols(A.length)),
      instanced(tg2.wood, F.bark, B.map((s) => mat4(s.p, [0, s.yaw, 0], s.s))),
      instanced(tg2.crown, F.crown, B.map((s) => mat4(s.p, [0, s.yaw, 0], s.s)), cols(B.length)),
    ];
    const bush = memo("lk-bush", () => lumpGeo(5, { lump: 0.28, seg: [16, 11], colour: new THREE.Color("#ffffff"), under: 0.55 }));
    out.push(instanced(bush, F.crown, L.bushes.map((s) => mat4([s.p[0], s.p[1] + s.s * 0.35, s.p[2]], [0, s.yaw, 0], [s.s, s.s * 0.75, s.s])), L.bushes.map(() => jitter("#4e7230", r, 0.02, 0.06, 0.06))));
    out.push(instanced(reedGeo(), F.plant, L.reeds.map((s) => mat4(s.p, [0, s.yaw, 0], s.s)), undefined, [false, true]));
    const tuft = memo("lk-tuft2", () => grassTuft(8, 1.2, ["#6a8a3e", "#7e9a46", "#5e7e38", "#8e9a50"]));
    out.push(instanced(tuft, F.plant, L.tufts.map((s) => mat4(s.p, [0, s.yaw, 0], s.s)), undefined, [false, true]));
    out.push(instanced(memo("lk-rock", () => rockGeo(11)), F.bark, L.rocks.map((s) => mat4(s.p, [0, s.yaw, 0], [s.s, s.s * 0.7, s.s])), L.rocks.map(() => jitter("#c0c0b8", r, 0.01, 0.03, 0.06))));
    out.push(instanced(padGeo(), F.litter, L.pads.map((s) => mat4(s.p, [0, s.yaw, 0], [s.s, 1, s.s])), undefined, [false, true]));
    out.push(instanced(memo("lk-blob", () => blobCrownGeo(7)), F.crown, L.forest.map((s) => mat4(s.p, [0, s.yaw, 0], [s.s, s.s * 0.8, s.s])), L.forest.map(() => jitter(pal[Math.floor(r() * 4)], r, 0.02, 0.08, 0.07).multiplyScalar(0.85)), [false, false]));
    return out;
  }, [F, L]);
  const wm = waterMat();
  (wm.userData.u.uSky.value as THREE.Color).copy(untone(pal.hor));
  (wm.userData.u.uSky2.value as THREE.Color).copy(untone(pal.cloudMid));
  const cp = st.cam.pos;
  return (
    <>
      <StormLights tint="day" target={shadowTarget} shadowSize={shadowSize} keyDir={keyDir} keyScale={1.6 * keyScale} fillScale={1.45 * fillScale} flash={flash} flashDir={[flashAt[0] - shadowTarget[0], 40, flashAt[2] - shadowTarget[2] + 10]} />
      <StormSky tint="day" fog={[40, 1400]} flash={flash > 0 ? [{ dir: [flashAt[0] - cp[0], 300, flashAt[2] - cp[2]], amount: flash }] : []} />
      <BlueRidge center={[POND.c[0], 3, POND.c[2]]} tint="day" near={900} flash={flash * 0.5} flashAt={flashAt} />
      <mesh geometry={ground} material={F.ground} receiveShadow />
      <mesh material={wm} position={[POND.c[0], POND.water, POND.c[2]]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[Math.max(POND.rx, POND.rz) * 1.25, 64]} />
      </mesh>
      {inst.map((m, i) => <primitive key={i} object={m} />)}
    </>
  );
};
