// Appalachian deciduous forest for the storm sets: instanced trees (tapered trunk + cauliflower crown of oak / maple
// greens, 3 crown shapes, per-tree colour jitter, gentle wind sway from the shared WIND clock) scattered on any ground
// function, and <Terrain>: a heightfield painted with the BlueRidge land surface (canopy mottling + haze + valley fog)
// so the gaps between trees read as more forest. Built once per (id) with useMemo; nothing changes per frame except
// the shared wind uniforms (setClock), so it cannot shimmer from animation; crowns are smooth lumps (no alpha cards).
import React, { useMemo } from "react";
import * as THREE from "three";
import { blobCrownGeo, MATS } from "../foliage";
import { jitter, rng, V3 } from "../util";
import { paletteOf, StormPalette, Tint } from "./env";
import { useLandMaterial } from "./ridge";

export const GREENS = {
  summer: ["#4a7134", "#58803e", "#3d6230", "#668a41", "#52773a", "#6f8f3c"],
  spring: ["#76a046", "#86ab52", "#68953f", "#93b45a", "#7aa04a"],
};
export type ForestOpts = {
  id: string;                          // memo key: change it when the layout inputs change
  area: [number, number, number, number]; // x0, x1, z0, z1
  ground: (x: number, z: number) => number;
  count: number;
  size?: [number, number];             // crown radius range, m (default [2.6, 4.2])
  keep?: (x: number, z: number) => boolean;   // false = no tree here (paths, clearings)
  greens?: string[];
  seed?: number;
  shadows?: boolean;
};
export const DeciduousForest: React.FC<ForestOpts> = (o) => {
  const data = useMemo(() => {
    const r = rng(o.seed ?? 7), M = MATS();
    const crowns = [0, 1, 2].map((i) => blobCrownGeo(31 + i * 7 + (o.seed ?? 0)));
    const trunk = new THREE.CylinderGeometry(0.12, 0.22, 1, 7, 1, true).translate(0, 0.5, 0);
    const tc = new THREE.Color("#5a4a3c"), ta = new Float32Array(trunk.attributes.position.count * 3);
    for (let i = 0; i < ta.length; i += 3) ta.set([tc.r, tc.g, tc.b], i);
    trunk.setAttribute("color", new THREE.BufferAttribute(ta, 3));
    const lists: { m: THREE.Matrix4[]; c: THREE.Color[] }[] = [0, 1, 2].map(() => ({ m: [], c: [] }));
    const tm: THREE.Matrix4[] = [];
    const [x0, x1, z0, z1] = o.area, [s0, s1] = o.size ?? [2.6, 4.2], greens = o.greens ?? GREENS.summer;
    let tries = 0;
    while (tm.length < o.count && tries++ < o.count * 6) {
      const x = x0 + r() * (x1 - x0), z = z0 + r() * (z1 - z0);
      if (o.keep && !o.keep(x, z)) continue;
      const y = o.ground(x, z), s = s0 + r() * (s1 - s0), th = s * (1.1 + r() * 0.6);
      const k = Math.floor(r() * 3), lean = (r() - 0.5) * 0.08;
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(lean, r() * 6.28, lean * 0.7));
      lists[k].m.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y + th + s * 0.35, z), q, new THREE.Vector3(s, s * (0.85 + r() * 0.25), s)));
      lists[k].c.push(jitter(greens[Math.floor(r() * greens.length)], r, 0.012, 0.05, 0.06));
      tm.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y - 0.3, z), new THREE.Quaternion(), new THREE.Vector3(s * 0.55, th + s * 0.3, s * 0.55)));
    }
    const sh = o.shadows ?? true;
    const meshes = lists.map((l, i) => {
      const m = new THREE.InstancedMesh(crowns[i], M.crown, Math.max(1, l.m.length));
      l.m.forEach((x, j) => m.setMatrixAt(j, x)); l.c.forEach((c, j) => m.setColorAt(j, c));
      m.count = l.m.length; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.castShadow = sh; m.receiveShadow = sh; m.frustumCulled = false;
      return m;
    });
    const trunks = new THREE.InstancedMesh(trunk, M.bark, Math.max(1, tm.length));
    tm.forEach((x, j) => trunks.setMatrixAt(j, x)); trunks.count = tm.length; trunks.instanceMatrix.needsUpdate = true;
    trunks.castShadow = sh; trunks.receiveShadow = sh; trunks.frustumCulled = false;
    return { meshes, trunks };
  }, [o.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      {data.meshes.map((m, i) => <primitive key={i} object={m} dispose={null} />)}
      <primitive object={data.trunks} dispose={null} />
    </>
  );
};

/** heightfield over an area, painted as forested land in the storm palette (see useLandMaterial) */
export const Terrain: React.FC<{ id: string; area: [number, number, number, number]; res: [number, number]; ground: (x: number, z: number) => number;
  tint?: Tint | StormPalette; haze?: number; fogY?: number; fogH?: number; flash?: number; flashAt?: V3; mottle?: number }> = (p) => {
  const geo = useMemo(() => {
    const [x0, x1, z0, z1] = p.area, [nx, nz] = p.res;
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx, nz).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
    const a = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < a.count; i++) a.setY(i, p.ground(a.getX(i), a.getZ(i)));
    g.computeVertexNormals(); g.computeBoundingSphere();
    return g;
  }, [p.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const mat = useLandMaterial({ tint: p.tint, haze: p.haze, fogY: p.fogY, fogH: p.fogH, flash: p.flash, flashAt: p.flashAt, mottle: p.mottle });
  void paletteOf;
  return <mesh geometry={geo} material={mat} frustumCulled={false} />;
};
