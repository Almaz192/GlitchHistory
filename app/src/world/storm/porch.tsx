// Agent A's small set for GH04 shot 10a: the front porch of an old log cabin on the Blue Ridge overlook ledge.
// Local space: origin = the porch's FRONT-RIGHT corner at floor-top height; the porch runs toward -x (5.4 m) and back
// toward +z (3.6 m deep) to the cabin's log wall; the open side faces -z (the view). Plank floor on a log sill and stone
// piers, three log posts, a top + lower log rail along the front and the right side, an eave log, rafters and roof
// boards above, a kerosene lantern hanging under the eave and a lit cabin window in the log wall behind (both real
// warm lights: they light a face on the porch at dusk; `lantern` / `window` scale them).
// Every board / log is its own instance with gaps between them (no coplanar faces). Static: built once.
import React, { useMemo } from "react";
import * as THREE from "three";
import { fbm, rng, V3 } from "../util";
import { rockGeo } from "../foliage";

export const PORCH = { width: 5.4, depth: 3.6, eave: 2.6, wallTop: 3.4, postX: [0.88, -1.9, -4.45], railY: 0.92, lantern: [-1.3, 2.02, 0.2] as V3, window: [0.1, 1.55, 3.45] as V3 };

/** a log along +y (radius r, length 1), bark-ish vertex colours */
function logGeo(seed: number, base: string) {
  const g = new THREE.CylinderGeometry(1, 1, 1, 12, 6, false);
  const p = g.attributes.position as THREE.BufferAttribute, col = new Float32Array(p.count * 3), c0 = new THREE.Color(base), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getZ(i), p.getX(i)), y = p.getY(i);
    const n = fbm(Math.cos(a) * 1.5 + seed, y * 6 + Math.sin(a) * 1.5, 3, seed);
    const k = 0.78 + 0.4 * (n + 0.5) * 0.6 + 0.08 * Math.sin(y * 40 + a * 3);
    c.copy(c0).multiplyScalar(k); col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return g;
}
const mat = (rough = 0.9) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough });

export type LogPorchProps = { position: V3; rotationY?: number; groundAt: (x: number, z: number) => number; lantern?: number; window?: number; f?: number };
export const LogPorch: React.FC<LogPorchProps> = ({ position, rotationY = 0, groundAt, lantern = 1, window = 1, f = 0 }) => {
  const parts = useMemo(() => {
    const r = rng(41), out: THREE.Object3D[] = [];
    const ry = rotationY * Math.PI / 180, cy = Math.cos(ry), sy = Math.sin(ry);
    const worldGround = (lx: number, lz: number) => groundAt(position[0] + lx * cy + lz * sy, position[2] - lx * sy + lz * cy) - position[1];
    // --- logs: one instanced mesh, each entry = (a, b, radius, colour)
    const logs: [V3, V3, number, number][] = [];
    const W = PORCH.width, D = PORCH.depth, X0 = 1.0, X1 = X0 - W;
    logs.push([[X1 - 0.2, -0.17, 0.02], [X0 + 0.25, -0.17, 0.02], 0.13, 0.85]);                 // front sill
    logs.push([[X0 - 0.06, -0.19, -0.1], [X0 - 0.06, -0.19, D + 0.1], 0.12, 0.8]);              // side sill
    for (const x of PORCH.postX) logs.push([[x, -0.05, 0.1], [x, PORCH.eave + 0.06, 0.1], 0.095, 0.95]);   // posts
    logs.push([[X1 - 0.35, PORCH.eave + 0.08, 0.1], [X0 + 0.45, PORCH.eave + 0.08, 0.1], 0.115, 0.9]);     // eave log
    for (let i = 0; i < 2; i++) {                                                                // front rails
      const y = i ? PORCH.railY : 0.42, rr = i ? 0.055 : 0.042;
      for (let k = 0; k < PORCH.postX.length - 1; k++) logs.push([[PORCH.postX[k] - 0.05, y, 0.1 + (i ? 0 : 0.01)], [PORCH.postX[k + 1] + 0.05, y, 0.1 + (i ? 0 : 0.01)], rr, 0.95 + 0.1 * r()]);
      logs.push([[PORCH.postX[0], y, 0.12], [PORCH.postX[0], y, D - 0.05], rr, 0.95]);           // right side rail
    }
    // the cabin wall: stacked logs with light chinking behind
    for (let k = 0; k < 12; k++) {
      const y = 0.12 + k * 0.29;
      if (y > PORCH.wallTop) break;
      logs.push([[X1 - 0.5, y, D + 0.17], [X0 + 0.6, y, D + 0.17], 0.155, 0.8 + 0.25 * r()]);
    }
    const lg = logGeo(3, "#7a5a3e"), lm = new THREE.InstancedMesh(lg, mat(0.92), logs.length);
    const up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion();
    logs.forEach(([a, b, rad, k], i) => {
      const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length();
      q.setFromUnitVectors(up, d.normalize());
      lm.setMatrixAt(i, new THREE.Matrix4().compose(A.clone().add(B).multiplyScalar(0.5), q, new THREE.Vector3(rad, L, rad)));
      lm.setColorAt(i, new THREE.Color(1, 1, 1).multiplyScalar(k));
    });
    lm.castShadow = true; lm.receiveShadow = true; lm.frustumCulled = false; out.push(lm);
    // chinking strip behind the wall logs (inset, never coplanar with a log)
    const ch = new THREE.Mesh(new THREE.BoxGeometry(W + 1.1, PORCH.wallTop + 0.2, 0.05).translate(X0 + 0.05 - W / 2, PORCH.wallTop / 2, D + 0.3),
      new THREE.MeshStandardMaterial({ color: "#a89a84", roughness: 1 }));
    ch.receiveShadow = true; out.push(ch);
    // --- boards: floor planks (along z), rafters, roof boards
    const boards: { p: V3; s: V3; rx: number; k: number }[] = [];
    for (let x = X0 - 0.075; x > X1; x -= 0.152) boards.push({ p: [x, -0.024, D / 2 - 0.04], s: [0.142, 0.045, D + 0.08 - r() * 0.03], rx: 0, k: 0.85 + r() * 0.3 });
    const slope = Math.atan2(PORCH.wallTop - PORCH.eave, D), len = Math.hypot(PORCH.wallTop - PORCH.eave, D) + 0.5;
    for (let x = X0 + 0.3; x > X1 - 0.3; x -= 0.62) boards.push({ p: [x, (PORCH.eave + PORCH.wallTop) / 2 + 0.2, D / 2 - 0.05], s: [0.08, 0.14, len], rx: -slope, k: 0.8 });
    boards.push({ p: [X0 - W / 2 + 0.05, (PORCH.eave + PORCH.wallTop) / 2 + 0.3, D / 2 - 0.08], s: [W + 1.1, 0.035, len + 0.1], rx: -slope, k: 0.7 });
    const bm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: "#8a6a4c", roughness: 0.9 }), boards.length);
    boards.forEach((b, i) => {
      bm.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(...b.p), new THREE.Quaternion().setFromEuler(new THREE.Euler(b.rx, 0, 0)), new THREE.Vector3(...b.s)));
      bm.setColorAt(i, new THREE.Color(1, 1, 1).multiplyScalar(b.k));
    });
    bm.castShadow = true; bm.receiveShadow = true; bm.frustumCulled = false; out.push(bm);
    // --- stone piers under the sill corners and posts
    const pm: THREE.Matrix4[] = [];
    for (const x of [X0 - 0.06, -1.9, X1 + 0.15]) for (const z of [0.02, D]) {
      const g = worldGround(x, z), h = Math.max(0.2, -0.2 - g);
      pm.push(new THREE.Matrix4().compose(new THREE.Vector3(x, g + h / 2 - 0.05, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r() * 6, 0)), new THREE.Vector3(0.45, h * 1.6, 0.45)));
    }
    const piers = new THREE.InstancedMesh(rockGeo(12), mat(0.95), pm.length);
    pm.forEach((m, i) => { piers.setMatrixAt(i, m); piers.setColorAt(i, new THREE.Color("#b8b4a8")); });
    piers.castShadow = true; piers.receiveShadow = true; piers.frustumCulled = false; out.push(piers);
    // --- lantern: wire, tin cap + base, glowing glass
    const [lx, ly, lz] = PORCH.lantern;
    const tin = new THREE.MeshStandardMaterial({ color: "#3b3430", roughness: 0.6, metalness: 0.4 });
    const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, PORCH.eave - ly - 0.1, 5).translate(lx, (PORCH.eave + ly) / 2 + 0.05, lz), tin);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.07, 12).translate(lx, ly + 0.13, lz), tin);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.075, 0.035, 12).translate(lx, ly - 0.11, lz), tin);
    const glassM = new THREE.MeshStandardMaterial({ color: "#2a1a0c", emissive: new THREE.Color("#ffb060"), emissiveIntensity: 2.6, roughness: 0.3, transparent: true, opacity: 0.92 });
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.06, 0.18, 14).translate(lx, ly, lz), glassM);
    out.push(wire, cap, base, glass);
    const light = new THREE.PointLight("#ffa858", 0, 6, 2); light.position.set(lx, ly, lz + 0.02); out.push(light);
    // lit window in the wall (a warm glowing pane in a plank frame, set into the logs) + its light spilling onto the porch
    const [wx, wy, wz] = PORCH.window;
    const paneM = new THREE.MeshStandardMaterial({ color: "#1a1008", emissive: new THREE.Color("#ffb46a"), emissiveIntensity: 1.6, roughness: 0.4 });
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.8).rotateY(Math.PI).translate(wx, wy, wz - 0.06), paneM);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.95, 0.06).translate(wx, wy, wz - 0.02), new THREE.MeshStandardMaterial({ color: "#5a4230", roughness: 0.9 }));
    out.push(frame, pane);
    const wl = new THREE.PointLight("#ffdcb8", 0, 9, 2); wl.position.set(wx, wy + 0.1, wz - 0.5); out.push(wl);
    return { out, glassM, light, wl };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // gentle kerosene flicker (deterministic per frame)
  const fl = 0.92 + 0.05 * Math.sin(f * 0.9 + 1) * Math.sin(f * 0.37) + 0.03 * Math.sin(f * 2.3);
  parts.light.intensity = 1.6 * lantern * fl;
  parts.wl.intensity = 9 * window;
  parts.glassM.emissiveIntensity = 2.6 * lantern * fl;
  return (
    <group position={position} rotation={[0, rotationY * Math.PI / 180, 0]}>
      {parts.out.map((o, i) => <primitive key={i} object={o} dispose={null} />)}
    </group>
  );
};
