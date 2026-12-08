// GH04 road (agent C): the red metal water can (5b, 6c) + water: a pouring stream and splash drops.
// <WaterCan>: can-local frame, origin at the handle grip, +y up, the spout on the +z side (tilt about x pours toward +z).
// <Pour>: a stream of water from `from` falling to `to` (same parent space), wobbling, with drops splashing at `to`.
// <Slosh>: a few drops jumping out of the open can (when it is set down). All set during render.
import React, { useMemo } from "react";
import * as THREE from "three";
import { Kit, kitMeshes, V3 } from "../louvre/kit";
import { memo, rng } from "../util";

export const CAN = { w: 0.24, h: 0.3, d: 0.15, handleH: 0.09, spout: [0, -0.06, 0.13] as V3 };
const canKit = () => memo("road-can", () => {
  const k = new Kit(), { w, h, d } = CAN, top = -CAN.handleH;      // body top sits handleH below the grip
  k.box("satin", [w, h, d], [0, top - h / 2, 0], "#c42a22", { r: 0.025 });
  k.box("satin", [w + 0.012, 0.022, d + 0.012], [0, top - h + 0.03, 0], "#a8211b", { r: 0.008 });     // rolled seams
  k.box("satin", [w + 0.012, 0.022, d + 0.012], [0, top - 0.03, 0], "#a8211b", { r: 0.008 });
  for (const s of [-1, 1]) k.box("satin", [0.012, h * 0.6, d + 0.006], [s * w * 0.22, top - h / 2, 0], "#b2241d", { r: 0.004 });   // pressed ribs
  // handle: two posts + a grip bar
  for (const s of [-1, 1]) k.rod("satin", [s * 0.07, top + 0.005, 0], [s * 0.07, 0, 0], 0.012, "#8a8f93", 6);
  k.rod("satin", [-0.075, 0, 0], [0.075, 0, 0], 0.016, "#2a2a2a", 8);
  // spout with a brass cap on a chain stub
  k.cyl("satin", 0.028, 0.022, 0.08, [0, top + 0.01, d * 0.32], "#b0281f", { rot: [0.5, 0, 0], seg: 12 });
  k.cyl("brass", 0.03, 0.03, 0.02, [0, top + 0.05, d * 0.32 + 0.02], "#c9a24c", { rot: [0.5, 0, 0], seg: 12 });
  return k.build();
});
/** where the water leaves the can (can-local) */
export const SPOUT: V3 = [0, -CAN.handleH + 0.06, CAN.d * 0.32 + 0.03];

export const WaterCan: React.FC<{ tilt?: number; capOn?: boolean }> = ({ tilt = 0 }) => {
  const m = useMemo(() => kitMeshes(canKit(), "cool"), []);
  return <group rotation={[THREE.MathUtils.degToRad(tilt), 0, 0]}>{m.map((x, i) => <primitive key={i} object={x} />)}</group>;
};

// ---------------------------------------------------------------- water
const waterMat = () => memo("road-water", () => new THREE.MeshStandardMaterial({ color: "#d6ecff", transparent: true, opacity: 0.9, roughness: 0.05, metalness: 0, emissive: "#9ccbf0", emissiveIntensity: 0.75, depthWrite: false }));
const dropGeo = () => memo("road-drop", () => new THREE.SphereGeometry(1, 8, 6));

/** a falling stream from `from` to `to` with `amount` 0..1 (thickness), t = seconds (wobble) */
export const Pour: React.FC<{ from: V3; to: V3; amount: number; t: number; splash?: number }> = ({ from, to, amount, t, splash = 1 }) => {
  const mat = waterMat();
  const geo = useMemo(() => new THREE.BufferGeometry(), []);
  // a short parabola: leaves the spout sideways, falls onto `to`
  const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to);
  const mid = a.clone().lerp(b, 0.35).add(new THREE.Vector3(0, 0.05, 0));
  const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
  const tg = new THREE.TubeGeometry(curve, 24, 0.024 + 0.026 * amount, 8, false);
  // wobble the radius along the stream (thin, breaking up near the end)
  const p = tg.attributes.position as THREE.BufferAttribute, c = curve.getPoints(24);
  for (let i = 0; i < p.count; i++) {
    const ring = Math.floor(i / 9), k = ring / 24, ctr = c[Math.min(24, ring)];
    const s = (1 - 0.35 * k) * (1 + 0.25 * Math.sin(k * 30 - t * 22));
    p.setXYZ(i, ctr.x + (p.getX(i) - ctr.x) * s, ctr.y + (p.getY(i) - ctr.y) * s, ctr.z + (p.getZ(i) - ctr.z) * s);
  }
  tg.computeVertexNormals();
  geo.copy(tg); tg.dispose();
  const drops = useMemo(() => { const m = new THREE.InstancedMesh(dropGeo(), mat, 70); m.frustumCulled = false; return m; }, [mat]);
  const r = rng(5), M = new THREE.Matrix4();
  let n = 0;
  if (amount > 0.02) for (let i = 0; i < 70; i++) {
    const ph = r(), life = 0.45 + r() * 0.3, age = ((t / life + ph) % 1) * life;
    const ang = r() * Math.PI * 2, sp = (0.6 + r() * 1.4) * splash, up = 0.8 + r() * 1.6;
    const x = b.x + Math.cos(ang) * sp * age, z = b.z + Math.sin(ang) * sp * age, y = b.y + up * age - 4.9 * age * age;
    const s = (0.009 + r() * 0.016) * Math.min(1, amount * 2) * (1 - 0.6 * age / life);
    M.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(s, s, s));
    drops.setMatrixAt(n++, M);
  }
  drops.count = n; drops.instanceMatrix.needsUpdate = true;
  return <>{amount > 0.02 && <mesh geometry={geo} material={mat} renderOrder={4} />}<primitive object={drops} /></>;
};

/** drops jumping out of the can's opening for ~0.6 s after `t0` (seconds); in can-parent space at `at` */
export const Slosh: React.FC<{ at: V3; t: number; t0: number }> = ({ at, t, t0 }) => {
  const mat = waterMat();
  const drops = useMemo(() => { const m = new THREE.InstancedMesh(dropGeo(), mat, 12); m.frustumCulled = false; return m; }, [mat]);
  const r = rng(9), M = new THREE.Matrix4();
  let n = 0;
  const age0 = t - t0;
  if (age0 > 0 && age0 < 0.8) for (let i = 0; i < 12; i++) {
    const delay = r() * 0.15, age = age0 - delay, ang = r() * Math.PI * 2, sp = 0.2 + r() * 0.35, up = 0.6 + r() * 0.7;
    if (age <= 0) { r(); continue; }
    const y = at[1] + up * age - 4.9 * age * age;
    if (y < at[1] - 0.35) { r(); continue; }
    const s = 0.008 + r() * 0.01;
    M.compose(new THREE.Vector3(at[0] + Math.cos(ang) * sp * age, y, at[2] + Math.sin(ang) * sp * age), new THREE.Quaternion(), new THREE.Vector3(s, s, s));
    drops.setMatrixAt(n++, M);
  }
  drops.count = n; drops.instanceMatrix.needsUpdate = true;
  return <primitive object={drops} />;
};
