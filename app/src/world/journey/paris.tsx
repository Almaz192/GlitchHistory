// Paris rooftops 1911 for the flying-newspaper shots: Haussmann-style blocks (cream stone, iron balcony lines, blue-grey
// zinc mansards, chimney stacks with terracotta pots) on a street grid, a far ring of simple blocks, and a stylised iron
// tower on the horizon (standing since 1889, ochre-brown paint in 1911). Generic, toy-scaled, no signs or names.
//   <ParisRoofs mood? />   everything incl. lights / sky / fog; origin = a street crossing, ground at y = 0
import React, { useMemo } from "react";
import * as THREE from "three";
import { useStage } from "../../engine/context";
import { WorldLights } from "../lights";
import { MoodArg, moodOf } from "../moods";
import { Clouds, CloudSpec, Sky } from "../sky";
import { memo, rng, setClock, useCamRange } from "../util";
import { Geo, JM, JMOODS, V3 } from "./kit";

const BLOCK = 44, STREET = 14, PITCH = BLOCK + STREET;
/** a building (footprint w x d, h to the cornice), origin at ground centre, front = +z */
function buildingGeo(w: number, d: number, h: number, seed: number, detail: boolean) {
  const r = rng(seed), G = new Geo();
  const stone = new THREE.Color("#e2d5ba").offsetHSL((r() - 0.5) * 0.02, (r() - 0.5) * 0.05, (r() - 0.5) * 0.05);
  G.box(w, h, d, [0, h / 2, 0], stone, [0, 0, 0], 0, (_x, y) => 0.86 + 0.14 * (y + h / 2) / h);
  G.box(w + 0.1, 4.2, d + 0.1, [0, 2.1, 0], stone.clone().multiplyScalar(0.82));
  G.box(w + 0.5, 0.45, d + 0.5, [0, h, 0], stone.clone().multiplyScalar(1.03));
  // zinc mansard (a tapered 4-sided prism) + flat top
  const mans = new THREE.CylinderGeometry(Math.SQRT1_2 * 0.74, Math.SQRT1_2, 1, 4, 1);
  mans.rotateY(Math.PI / 4);
  G.add(mans, "#8994a3", [0, h + 0.2 + 2.4, 0], [0, 0, 0], [w + 0.2, 4.8, d + 0.2]);
  if (detail) {
    const floors = Math.floor((h - 4.5) / 3.2), nw = Math.max(2, Math.floor(w / 3.3));
    for (const side of [1, -1]) {
      for (let fl = 0; fl < floors; fl++) {
        const y = 4.6 + fl * 3.2 + 1.2;
        for (let i = 0; i < nw; i++) {
          const x = (i - (nw - 1) / 2) * (w / nw);
          G.box(1.15, 1.9, 0.12, [x, y, side * (d / 2 + 0.02)], "#3e4552");
        }
        if (fl === 1 || fl === floors - 1) G.box(w * 0.96, 0.08, 0.6, [0, y - 1.0, side * (d / 2 + 0.3)], "#2c2c30");
      }
      // dormers on the mansard
      for (let i = 0; i < nw; i += 2) {
        const x = (i - (nw - 1) / 2) * (w / nw);
        G.box(1.2, 1.5, 0.9, [x, h + 2.3, side * (d / 2 - 0.6)], "#d8ccb2");
        G.box(1.35, 0.25, 1.05, [x, h + 3.15, side * (d / 2 - 0.6)], "#7e8898");
      }
    }
    for (const side of [1, -1]) for (let fl = 0; fl < floors; fl++) {
      const y = 4.6 + fl * 3.2 + 1.2, nd = Math.max(1, Math.floor(d / 4.5));
      for (let i = 0; i < nd; i++) G.box(0.12, 1.9, 1.1, [side * (w / 2 + 0.02), y, (i - (nd - 1) / 2) * (d / nd)], "#3e4552");
    }
  }
  // chimney stacks with pots
  const nc = 2 + Math.floor(r() * 3);
  for (let i = 0; i < nc; i++) {
    const x = (r() - 0.5) * w * 0.6, z = (r() - 0.5) * d * 0.5, hh = 1.6 + r() * 1.2;
    G.box(1.8, hh, 0.7, [x, h + 4.8 + hh / 2, z], "#cdbb9e");
    if (detail) for (let k = 0; k < 3; k++) G.cyl(0.12, 0.15, 0.6, [x - 0.55 + k * 0.55, h + 4.8 + hh + 0.3, z], "#b8643e", [0, 0, 0], 8);
  }
  return G.build();
}
const VARIANTS = 4;
const variants = (detail: boolean) => memo(`jparis-b-${detail}`, () => Array.from({ length: VARIANTS }, (_, i) => {
  const r = rng(100 + i);
  return buildingGeo(18 + Math.floor(r() * 6), 20 + Math.floor(r() * 4), 17 + r() * 4, 200 + i, detail);
}));

/** the block layout: [x, z, rotY, variant, heightScale, detail] */
const layout = () => memo("jparis-layout", () => {
  const r = rng(9), out: [number, number, number, number, number, boolean][] = [];
  for (let bi = -12; bi <= 12; bi++) for (let bj = -12; bj <= 12; bj++) {
    const cx = bi * PITCH + PITCH / 2, cz = bj * PITCH + PITCH / 2, dist = Math.hypot(cx, cz);
    if (dist > 680) continue;
    // a square / park now and then (gap in the roofs)
    if (r() < 0.06 && dist > 80) continue;
    for (const [ox, oz, ry] of [[-11, -11, Math.PI], [11, -11, Math.PI], [-11, 11, 0], [11, 11, 0]] as [number, number, number][]) {
      out.push([cx + ox, cz + oz, ry, Math.floor(r() * VARIANTS), 0.9 + r() * 0.22, dist < 200]);
    }
  }
  return out;
});

/** stylised iron lattice tower (~300 m), base centre at the origin */
const towerGeo = () => memo("jparis-tower", () => {
  const G = new Geo(), col = new THREE.Color("#7a5c42");
  const half = (y: number) => (y < 57 ? 62 - y * 0.47 : y < 115 ? 35 - (y - 57) * 0.25 : Math.max(1.6, 20.5 - (y - 115) * 0.11));
  const levels = [0, 14, 28, 42, 57, 72, 88, 104, 115, 135, 155, 175, 195, 215, 235, 255, 276, 300];
  for (let i = 0; i < levels.length - 1; i++) {
    const y0 = levels[i], y1 = levels[i + 1], a = half(y0), b = half(y1);
    const th = Math.max(0.5, 2.6 - y0 * 0.008);
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) {
      // corner column (each leg is wide below the 2nd platform)
      G.tube([[sx * a, y0, sz * a], [sx * b, y1, sz * b]], th * (y0 < 115 ? 2.2 : 1), col, 5);
      // X bracing on the face from this corner to the next (clockwise)
      const nx = sz === sx ? sx : -sx, nz = sz === sx ? -sz : sz;
      G.tube([[sx * a, y0, sz * a], [nx * b, y1, nz * b]], th * 0.45, col, 4);
      G.tube([[sx * b, y1, sz * b], [nx * a, y0, nz * a]], th * 0.45, col, 4);
    }
  }
  // platforms + the big arches between the legs
  for (const [y, s] of [[57, 40], [115, 22], [276, 6]] as [number, number][]) G.box(s * 2, 3.2, s * 2, [0, y, 0], "#6a4e38", [0, 0, 0], 0.8);
  for (const rot of [0, Math.PI / 2]) {
    const pts: V3[] = [];
    for (let k = 0; k <= 12; k++) { const a = Math.PI * (k / 12); pts.push([Math.cos(a) * 45, 8 + Math.sin(a) * 42, 0]); }
    for (const side of [1, -1]) {
      const p2 = pts.map(([x, y]) => (rot === 0 ? [x, y, side * 48] : [side * 48, y, x]) as V3);
      G.tube(p2, 1.3, col, 5);
    }
  }
  G.cyl(0.6, 1.4, 22, [0, 311, 0], col, [0, 0, 0], 6);
  return G.build();
});

export const PARIS_CLOUDS: CloudSpec[] = [
  { at: [-300, 420, -900], size: 260, flat: 0.3 }, { at: [400, 480, -1300], size: 360, flat: 0.3 }, { at: [1100, 520, -500], size: 340, flat: 0.3 },
  { at: [-1200, 500, -400], size: 380, flat: 0.3 }, { at: [100, 560, -2200], size: 520, flat: 0.3 }, { at: [-700, 600, 900], size: 420, flat: 0.3 },
];
export const PARIS_TOWER_AT: V3 = [-380, 0, -1150];

export const ParisRoofs: React.FC<{ mood?: MoodArg; clouds?: CloudSpec[] }> = ({ mood = JMOODS.paris, clouds = PARIS_CLOUDS }) => {
  const st = useStage();
  const m = moodOf(mood);
  useCamRange(0.3, 6000);
  setClock(st.f, 0.4, 0);
  const meshes = useMemo(() => {
    const L = layout(), M = JM().matte, out: THREE.InstancedMesh[] = [];
    for (const detail of [true, false]) {
      const vs = variants(detail);
      vs.forEach((g, v) => {
        const items = L.filter((x) => x[5] === detail && x[3] === v);
        const im = new THREE.InstancedMesh(g, M, Math.max(1, items.length));
        const mm = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
        items.forEach(([x, z, ry, , hs], i) => im.setMatrixAt(i, mm.compose(p.set(x, 0, z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), s.set(1, hs, 1))));
        im.count = items.length; im.instanceMatrix.needsUpdate = true;
        im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false;
        out.push(im);
      });
    }
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: "#9a9284", roughness: 0.95 }));
    ground.receiveShadow = true;
    const tower = new THREE.Mesh(towerGeo(), M);
    tower.position.set(...PARIS_TOWER_AT);
    tower.castShadow = false;
    return { out, ground, tower };
  }, []);
  const look = st.cam.look;
  return (
    <>
      <WorldLights mood={m} target={[look[0], 20, look[2]]} shadowSize={160} shadowMap={4096} />
      <Sky mood={m} />
      {clouds.length ? <Clouds mood={m} clouds={clouds} /> : null}
      {meshes.out.map((im, i) => <primitive key={i} object={im} dispose={null} />)}
      <primitive object={meshes.ground} dispose={null} />
      <primitive object={meshes.tower} dispose={null} />
    </>
  );
};
