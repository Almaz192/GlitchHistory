// Video 02 v2 — part B: the 1913 train on the viaduct from the Kenney "Train Kit" (CC0, assets/LICENSES.md; GLBs
// copied to app/public/assets/models/train/), restyled to the channel's matte toy look (no glossy plastic, muted 1913
// colours), placed on the Alps railway with the world's carMatrix, plus a soft steam trail (sprites, read from the
// past positions of the chimney so the plume hangs where it was puffed). Owner of this file: the shotsB agent.
import React, { useMemo } from "react";
import * as THREE from "three";
import { useGLB } from "../../engine/assets";
import { carMatrix } from "../../world/journey";

const S = 2.3;   // model units -> metres (the loco ~6 m long on the viaduct)
type Car = { path: string; zc: number; len: number; tint: string };
const CARS: Car[] = [
  { path: "models/train/train-locomotive-a.glb", zc: 0, len: 2.6 * S, tint: "#c8d4c0" },
  { path: "models/train/train-locomotive-passenger-a.glb", zc: 0.15, len: 2.6 * S, tint: "#9a6a5a" },
  { path: "models/train/train-locomotive-passenger-b.glb", zc: 0.15, len: 2.6 * S, tint: "#8e6656" },
];
const GAP = 0.5;
/** arc-length offset of each car centre behind the loco front */
const OFF = (() => { const o: number[] = []; let s = 0; CARS.forEach((c) => { o.push(-(s + c.len / 2)); s += c.len + GAP; }); return o; })();
const CHIMNEY = new THREE.Vector3(0, 1.72, 0.92);   // model space, top of the smokestack

/** one restyled car: the Kenney mesh with a matte material (its colour map, our tint), at the car matrix */
const KCar: React.FC<{ car: Car; m: THREE.Matrix4 }> = ({ car, m }) => {
  const g = useGLB(car.path);
  const obj = useMemo(() => {
    if (!g) return null;
    const mats = new Map<THREE.Material, THREE.MeshStandardMaterial>();
    g.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const src = mesh.material as THREE.MeshStandardMaterial;
      let mm = mats.get(src);
      if (!mm) { mm = new THREE.MeshStandardMaterial({ map: src.map ?? null, color: car.tint, roughness: 0.86, metalness: 0 }); mats.set(src, mm); }
      mesh.material = mm;
    });
    return g;
  }, [g, car.tint]);
  const local = useMemo(() => new THREE.Matrix4().makeRotationY(Math.PI / 2).multiply(new THREE.Matrix4().makeScale(S, S, S)).multiply(new THREE.Matrix4().makeTranslation(0, 0, -car.zc)), [car.zc]);
  if (!obj) return null;
  const w = m.clone().multiply(local);
  return <group matrixAutoUpdate={false} matrix={w}><primitive object={obj} /></group>;
};

const puffTex = () => {
  const cv = document.createElement("canvas"); cv.width = cv.height = 128;
  const g = cv.getContext("2d")!, gr = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  gr.addColorStop(0, "rgba(255,255,255,0.95)"); gr.addColorStop(0.5, "rgba(255,255,255,0.55)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
};
const N_PUFF = 36, EVERY = 2, LIFE = N_PUFF * EVERY;
/** the train (loco front at arc length sAt(f)) and its steam */
export const KenneyTrain: React.FC<{ f: number; sAt: (f: number) => number }> = ({ f, sAt }) => {
  const puffs = useMemo(() => {
    const t = puffTex();
    return Array.from({ length: N_PUFF }, () => new THREE.Sprite(new THREE.SpriteMaterial({ map: t, color: "#ffffff", transparent: true, depthWrite: false, fog: true })));
  }, []);
  const s = sAt(f);
  const mats = CARS.map((c, i) => carMatrix(s + OFF[i], c.len));
  const chim = (ff: number) => {
    const m = carMatrix(sAt(ff) + OFF[0], CARS[0].len);
    const l = new THREE.Matrix4().makeRotationY(Math.PI / 2).multiply(new THREE.Matrix4().makeScale(S, S, S));
    return CHIMNEY.clone().applyMatrix4(l).applyMatrix4(m);
  };
  const ph = f % EVERY;
  puffs.forEach((p, i) => {
    const a = ph + i * EVERY, born = f - a, c = chim(born), k = a / LIFE;
    p.position.set(c.x + 0.05 * a, c.y + 0.12 * a - 0.0009 * a * a, c.z + 0.06 * a);
    const r = 1.9 + 0.17 * a;
    p.scale.set(r, r, r);
    (p.material as THREE.SpriteMaterial).opacity = 0.92 * Math.min(1, a / 2) * Math.pow(1 - k, 1.2);
    p.renderOrder = 5;
  });
  return (
    <>
      {CARS.map((c, i) => <KCar key={c.path} car={c} m={mats[i]} />)}
      {puffs.map((p, i) => <primitive key={i} object={p} />)}
    </>
  );
};
