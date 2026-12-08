// GH04 road (agent C): <Truck> — the park's dark-green 1960s pickup, toy-like (chunky, rounded, oversized cab so a
// toy ranger with his big head and wide campaign hat fits inside) but recognisably a 60s American fleetside pickup:
// long flat hood, round headlamps either side of a wide grille, chrome bumpers, wraparound-ish windshield, a tall
// square cab with a big rear window, a smooth-sided bed with a tailgate, painted steel wheels with dog-dish caps.
// No logos, emblems, lettering or badges anywhere.
// Local frame: +x = front, y up, -z = the DRIVER side (left-hand drive), origin on the ground under the middle of
// the wheelbase. Interior: bench seat, dash with two round gauges, big thin steering wheel, column, floor mat, pedals,
// rear-view mirror. Parts that move: driver door (hinged at its front edge), wheels (spin from `dist`).
// Everything is built once per page (memo) and set during render (render-safety rule).
import React, { useMemo } from "react";
import * as THREE from "three";
import { Kit, kitMeshes, glassMat, xf, V3 } from "../louvre/kit";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { memo } from "../util";

export const TRUCK = {
  wheelR: 0.47, wheelW: 0.32, axleF: 1.62, axleR: -1.78, track: 0.97,
  sill: 0.58, belt: 1.32, roof: 2.3, floor: 0.56, seatTop: 0.8,
  cabBack: -1.02, cabFront: 0.84, halfW: 1.16, front: 2.5, rear: -2.62,
  driverZ: -0.47,
  /** the driver's person origin (truck space) for the "drive" poses: sit on the bench, facing +x */
  driver: [-0.4, 0.58, -0.47] as V3,
  /** steering wheel centre + its plane tilt from vertical (deg) */
  wheel: { c: [-0.1, 1.28, -0.47] as V3, r: 0.19, tilt: 35 },
  hinge: [0.8, 0, -1.11] as V3,          // driver door hinge (front edge, outer skin)
  seatCan: [-0.3, 0.8, 0.12] as V3,      // where the water can stands on the bench (5b, 6c)
};
const GREEN = "#2f4d39", GREEN_D = "#233b2b", CHROME = "#dfe3e6", BLACK = "#1c1d1f", TAN = "#9c7752", TAN_D = "#7a5a3d", CREAM = "#e6dfcc";
const PAINT = "matte" as const;

/** side profile (xy) with wheel arches, extruded across z (depth 2*halfW, bevelled): the lower body of one section */
function sideSlab(k: Kit, x0: number, x1: number, y0: number, y1: number, arches: number[], depth: number, z0: number, c: string, bevel = 0.06) {
  const s = new THREE.Shape(), R = TRUCK.wheelR + 0.13, cy = TRUCK.wheelR;
  s.moveTo(x0, y0);
  for (const ax of arches) {
    const dy = y0 - cy, dx = Math.sqrt(Math.max(0, R * R - dy * dy)), a0 = Math.atan2(dy, -dx), a1 = Math.atan2(dy, dx);
    s.lineTo(ax - dx, y0);
    s.absarc(ax, cy, R, a0, a1, true);
  }
  s.lineTo(x1, y0); s.lineTo(x1, y1); s.lineTo(x0, y1); s.lineTo(x0, y0);
  const g = new THREE.ExtrudeGeometry(s, { depth: depth - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.9, bevelSegments: 3, curveSegments: 24 });
  g.translate(0, 0, z0 + bevel);
  k.add(PAINT, g, c);
}

const bodyKit = () => memo("truck-body", () => {
  const k = new Kit(), T = TRUCK, W = T.halfW;
  // ---- front: hood + front fenders as one rounded slab, grille, lamps, bumper
  sideSlab(k, T.cabFront - 0.02, T.front, T.sill, T.belt, [T.axleF], 2 * W, -W, GREEN);
  k.box(PAINT, [T.front - T.cabFront - 0.2, 0.08, 2 * W - 0.3], [(T.front + T.cabFront) / 2 + 0.05, T.belt + 0.02, 0], GREEN, { r: 0.04 });   // hood crown
  k.box("satin", [0.06, 0.4, 1.3], [T.front + 0.01, 0.98, 0], CHROME, { r: 0.03 });                       // grille surround
  for (let i = 0; i < 4; i++) k.box("satin", [0.05, 0.05, 1.2], [T.front + 0.035, 0.84 + i * 0.09, 0], i % 2 ? "#9da3a8" : "#c9ced2", { r: 0.02 });
  k.box("matte", [0.03, 0.34, 1.24], [T.front + 0.02, 0.97, 0], "#26292b");
  for (const s of [-1, 1]) {
    k.add("satin", new THREE.TorusGeometry(0.14, 0.03, 10, 28), CHROME, xf([T.front + 0.02, 1.02, s * 0.86], [0, Math.PI / 2, 0]));
    k.box("matte", [0.08, 0.06, 0.2], [T.front + 0.02, 0.73, s * 0.86], "#e8a040", { r: 0.02 });            // parking lamps (amber)
  }
  k.box("satin", [0.2, 0.17, 2 * W + 0.12], [T.front + 0.1, 0.6, 0], CHROME, { r: 0.07 });                 // front bumper
  // ---- cab floor, rocker, firewall, dash, back wall
  k.box("matte", [T.cabFront - T.cabBack, 0.1, 2 * W - 0.1], [(T.cabFront + T.cabBack) / 2, T.floor - 0.05, 0], "#2a2a28");
  k.box(PAINT, [T.cabFront - T.cabBack, 0.14, 2 * W], [(T.cabFront + T.cabBack) / 2, T.sill - 0.01, 0], GREEN_D, { r: 0.04 });
  k.box("matte", [0.06, T.belt - T.floor, 2 * W - 0.16], [T.cabFront - 0.03, (T.belt + T.floor) / 2, 0], GREEN_D);
  k.box(PAINT, [0.34, 0.24, 2 * W - 0.18], [T.cabFront - 0.2, T.belt - 0.06, 0], GREEN, { r: 0.07 });       // padded dash top
  k.box("matte", [0.04, 0.22, 0.7], [T.cabFront - 0.37, T.belt - 0.12, -0.42], "#22241f", { r: 0.02 });   // instrument panel
  for (const z of [-0.6, -0.3]) {
    k.add("satin", new THREE.TorusGeometry(0.075, 0.012, 8, 24), CHROME, xf([T.cabFront - 0.395, T.belt - 0.11, z], [0, Math.PI / 2, 0]));
    k.add("matte", new THREE.CircleGeometry(0.07, 24), "#e9e3d0", xf([T.cabFront - 0.392, T.belt - 0.11, z], [0, -Math.PI / 2, 0]));
    k.box("matte", [0.01, 0.05, 0.008], [T.cabFront - 0.396, T.belt - 0.095, z + 0.01], "#b0312a", { rot: [0.6, 0, 0] });
  }
  // back wall with the rear window opening
  const bx = T.cabBack - 0.03, wy0 = T.belt + 0.1, wy1 = T.roof - 0.24, wz = 0.66;
  k.box(PAINT, [0.08, wy0 - T.sill, 2 * W], [bx, (wy0 + T.sill) / 2, 0], GREEN, { r: 0.03 });
  k.box(PAINT, [0.08, T.roof - wy1, 2 * W], [bx, (T.roof + wy1) / 2, 0], GREEN, { r: 0.03 });
  for (const s of [-1, 1]) k.box(PAINT, [0.08, wy1 - wy0 + 0.02, W - wz], [bx, (wy0 + wy1) / 2, s * (W + wz) / 2], GREEN);
  // passenger door (static) + its window frame
  doorPanel(k, 1);
  // A-pillars, roof, drip rails
  const aB = (s: number): V3 => [T.cabFront - 0.04, T.belt, s * (W - 0.06)], aT = (s: number): V3 => [0.44, T.roof - 0.06, s * (W - 0.09)];
  for (const s of [-1, 1]) k.rod(PAINT, aB(s), aT(s), 0.055, GREEN, 10);
  k.box(PAINT, [0.44 - T.cabBack + 0.1, 0.12, 2 * W + 0.02], [(0.44 + T.cabBack) / 2 - 0.02, T.roof - 0.02, 0], GREEN, { r: 0.06 });
  k.rod(PAINT, aT(-1), aT(1), 0.05, GREEN, 10);
  k.box("satin", [0.06, 0.16, 0.26], [0.36, T.roof - 0.2, 0], BLACK, { r: 0.03 });                        // rear-view mirror
  k.rod("satin", [0.42, T.roof - 0.1, 0], [0.37, T.roof - 0.16, 0], 0.012, BLACK, 6);
  // ---- bench seat (tan vinyl, darker piping)
  const sx0 = -0.66, sx1 = 0.02;
  k.box("matte", [sx1 - sx0, 0.22, 2 * W - 0.28], [(sx0 + sx1) / 2, T.seatTop - 0.11, 0], TAN, { r: 0.07 });
  k.box("matte", [sx1 - sx0 - 0.05, T.seatTop - 0.11 - T.floor, 2 * W - 0.34], [(sx0 + sx1) / 2 - 0.02, (T.seatTop - 0.11 + T.floor) / 2, 0], "#3a332b");
  k.box("matte", [0.2, 0.74, 2 * W - 0.28], [sx0 - 0.08, T.seatTop + 0.33, 0], TAN, { r: 0.08, rot: [0, 0, 0.12] });
  for (let i = 0; i < 3; i++) k.box("matte", [0.02, 0.6, 0.012], [sx0 + 0.035, T.seatTop + 0.34, -0.6 + i * 0.6], TAN_D, { rot: [0, 0, 0.12] });
  // ---- steering wheel + column, pedals, shifter
  const wc = new THREE.Vector3(...T.wheel.c), tilt = THREE.MathUtils.degToRad(T.wheel.tilt);
  const wm = new THREE.Matrix4().compose(wc, new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, -tilt, "ZYX")), new THREE.Vector3(1, 1, 1));
  // (wheel ring lies in the local xy plane of wm; its normal (local z) points back at the driver and up)
  k.add("satin", new THREE.TorusGeometry(T.wheel.r, 0.018, 10, 40), BLACK, wm);
  for (const a of [Math.PI / 2 + 0.2, -Math.PI / 6, Math.PI + Math.PI / 6]) {
    const p0 = new THREE.Vector3(0, 0, 0).applyMatrix4(wm), p1 = new THREE.Vector3(Math.cos(a) * T.wheel.r, Math.sin(a) * T.wheel.r, 0).applyMatrix4(wm);
    k.rod("satin", p0.toArray() as V3, p1.toArray() as V3, 0.011, BLACK, 6);
  }
  k.add("satin", new THREE.CylinderGeometry(0.05, 0.05, 0.05, 16), CHROME, wm.clone().multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)));
  const colEnd = new THREE.Vector3(0, 0, 0.62).applyMatrix4(wm);
  k.rod("satin", wc.toArray() as V3, colEnd.toArray() as V3, 0.032, BLACK, 10);
  k.rod("satin", new THREE.Vector3(0, 0, 0.12).applyMatrix4(wm).toArray() as V3, new THREE.Vector3(-0.2, 0.06, 0.18).applyMatrix4(wm).toArray() as V3, 0.01, CHROME, 6);
  for (const z of [-0.62, -0.42, -0.25]) k.box("matte", [0.05, 0.1, 0.08], [T.cabFront - 0.2, T.floor + 0.18, z], "#2b2b2b", { rot: [0, 0, 0.5], r: 0.01 });
  // ---- bed: floor (planks), side walls with the rear arch, front wall, tailgate, rails, rear bumper + lamps
  const b0 = T.rear, b1 = T.cabBack - 0.1;
  k.box("matte", [b1 - b0, 0.06, 2 * W - 0.2], [(b0 + b1) / 2, 0.86, 0], "#5b4a3a");
  for (let i = 0; i < 6; i++) k.box("satin", [b1 - b0 - 0.1, 0.02, 0.05], [(b0 + b1) / 2, 0.895, -0.75 + i * 0.3], "#8a8f93", { r: 0.008 });
  for (const s of [-1, 1]) {
    const sk = new Kit();
    sideSlab(sk, b0, b1, T.sill, T.belt, [T.axleR], 0.12, -0.06, GREEN, 0.04);
    k.merge(sk, xf([0, 0, s * (W - 0.06)]));
    k.box(PAINT, [b1 - b0, 0.05, 0.16], [(b0 + b1) / 2, T.belt + 0.01, s * (W - 0.07)], GREEN, { r: 0.02 });
  }
  k.box(PAINT, [0.08, T.belt - 0.86, 2 * W - 0.1], [b1 - 0.04, (T.belt + 0.86) / 2, 0], GREEN);
  k.box(PAINT, [0.1, T.belt - T.sill - 0.04, 2 * W - 0.06], [b0 + 0.05, (T.belt + T.sill) / 2, 0], GREEN, { r: 0.04 });
  k.box("satin", [0.16, 0.15, 2 * W + 0.06], [b0 - 0.07, 0.58, 0], CHROME, { r: 0.06 });
  for (const s of [-1, 1]) k.box("matte", [0.06, 0.22, 0.12], [b0 - 0.005, 1.06, s * (W - 0.12)], "#9a1f1a", { r: 0.02 });
  // ---- chassis + inner wheel wells (so nothing shows through the arches)
  k.box("matte", [T.front - T.rear - 0.4, 0.42, 1.5], [(T.front + T.rear) / 2, 0.55, 0], "#18191a");
  for (const ax of [T.axleF, T.axleR]) for (const s of [-1, 1]) k.box("matte", [1.25, 0.06, 0.4], [ax, TRUCK.wheelR + 0.6, s * (W - 0.24)], "#141414");
  return k.build();
});
/** lamp lenses (glow: emissive when the lights are on) */
const lampKit = () => memo("truck-lamps", () => {
  const k = new Kit();
  for (const s of [-1, 1]) k.sphere("glow", 0.125, [TRUCK.front - 0.02, 1.02, s * 0.86], "#fff4dc", [0.35, 1, 1], 20);
  return k.build();
});

/** a door panel + window frame (side +1 passenger at z > 0, -1 driver) in TRUCK space; driver one is re-based at the hinge */
function doorPanel(k: Kit, s: number) {
  const T = TRUCK, z = s * (T.halfW - 0.05), x0 = T.cabBack + 0.06, x1 = T.cabFront - 0.06;
  const sh = new THREE.Shape();
  sh.moveTo(x0, T.sill + 0.08); sh.lineTo(x1, T.sill + 0.08); sh.lineTo(x1, T.belt); sh.lineTo(x0, T.belt); sh.lineTo(x0, T.sill + 0.08);
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2 });
  g.translate(0, 0, z - 0.02);
  k.add(PAINT, g, GREEN);
  k.box("matte", [x1 - x0 - 0.1, T.belt - T.sill - 0.2, 0.03], [(x0 + x1) / 2, (T.belt + T.sill) / 2 + 0.04, z - s * 0.06], GREEN_D, { r: 0.01 });   // inner trim panel
  k.box("satin", [0.14, 0.03, 0.04], [x0 + 0.22, T.belt - 0.14, z + s * 0.05], CHROME, { r: 0.012 });                     // handle
  // window frame: rear post, top rail, front rail along the A-pillar
  const yT = T.roof - 0.1;
  k.rod(PAINT, [x0 + 0.02, T.belt, z], [x0 + 0.02, yT, z], 0.03, GREEN, 8);
  k.rod(PAINT, [x0 + 0.02, yT, z], [0.4, yT, z], 0.03, GREEN, 8);
  k.rod(PAINT, [x1 - 0.06, T.belt, z], [0.4, yT, z], 0.03, GREEN, 8);
}
const driverDoorKit = () => memo("truck-door", () => {
  const k = new Kit();
  doorPanel(k, -1);
  // side mirror on the door's front (chrome arm, round mirror)
  const T = TRUCK, z = -(T.halfW - 0.05);
  k.rod("satin", [T.cabFront - 0.12, T.belt + 0.02, z - 0.03], [T.cabFront - 0.04, T.belt + 0.24, z - 0.24], 0.014, CHROME, 6);
  k.add("satin", new THREE.CylinderGeometry(0.1, 0.1, 0.035, 20), CHROME, xf([T.cabFront - 0.04, T.belt + 0.3, z - 0.25], [0, 0, Math.PI / 2]));
  const out = k.build(), m = new THREE.Matrix4().makeTranslation(-T.hinge[0], 0, -T.hinge[2]);
  for (const g of Object.values(out)) g!.applyMatrix4(m);
  return out;
});
/** glass: windshield, rear window, passenger window, driver window (only when rolled up) */
const glassGeo = (driverUp: boolean) => memo(`truck-glass-${driverUp}`, () => {
  const T = TRUCK, gs: THREE.BufferGeometry[] = [];
  // windshield between the A-pillars
  const b = new THREE.Vector3(T.cabFront - 0.04, T.belt + 0.02, 0), t = new THREE.Vector3(0.45, T.roof - 0.08, 0);
  const h = b.distanceTo(t), ang = Math.atan2(b.x - t.x, t.y - b.y);
  const ws = new THREE.PlaneGeometry(2 * T.halfW - 0.2, h); ws.rotateY(Math.PI / 2); ws.rotateZ(ang); ws.translate((b.x + t.x) / 2, (b.y + t.y) / 2, 0);
  gs.push(ws);
  const rw = new THREE.PlaneGeometry(1.32, T.roof - 0.24 - T.belt - 0.1); rw.rotateY(Math.PI / 2); rw.translate(T.cabBack - 0.03, (T.roof - 0.24 + T.belt + 0.1) / 2, 0);
  gs.push(rw);
  const side = (s: number) => {
    const sh = new THREE.Shape(), x0 = T.cabBack + 0.1, x1 = T.cabFront - 0.1;
    sh.moveTo(x0, T.belt); sh.lineTo(x1, T.belt); sh.lineTo(0.42, T.roof - 0.12); sh.lineTo(x0, T.roof - 0.12); sh.lineTo(x0, T.belt);
    const g = new THREE.ShapeGeometry(sh); g.translate(0, 0, s * (T.halfW - 0.05));
    return g;
  };
  gs.push(side(1));
  if (driverUp) { const g = side(-1); g.translate(0.8 - T.hinge[0], 0, 0); gs.push(g); }
  return mergeGeometries(gs.map((g) => { const o = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(o.attributes)) if (k !== "position" && k !== "normal") o.deleteAttribute(k); return o; }), false)!;
});
/** one wheel: rounded tyre, cream steel rim, chrome dog-dish cap (axle along z, outward = +z for the right side) */
const wheelKit = () => memo("truck-wheel", () => {
  const k = new Kit(), R = TRUCK.wheelR, w = TRUCK.wheelW;
  const prof: [number, number][] = [];
  for (let i = 0; i <= 12; i++) { const a = -Math.PI / 2 + (i / 12) * Math.PI; prof.push([R - 0.07 + Math.cos(a) * 0.07, Math.sin(a) * (w / 2)]); }
  const tyre = new THREE.LatheGeometry([new THREE.Vector2(R * 0.62, -w / 2), ...prof.map(([r, y]) => new THREE.Vector2(r, y)), new THREE.Vector2(R * 0.62, w / 2)], 36);
  tyre.rotateX(Math.PI / 2);
  k.add("matte", tyre, BLACK);
  k.cyl("satin", R * 0.64, R * 0.64, w * 0.9, [0, 0, 0], CREAM, { rot: [Math.PI / 2, 0, 0], seg: 28 });
  k.add("satin", new THREE.SphereGeometry(R * 0.4, 24, 8, 0, Math.PI * 2, 0, 0.55), CHROME, xf([0, 0, w * 0.45 - R * 0.4 * Math.cos(0.55)], [Math.PI / 2, 0, 0]));
  // tread blocks so the spin reads
  for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; k.box("matte", [0.05, 0.03, w * 0.86], [Math.cos(a) * (R - 0.005), Math.sin(a) * (R - 0.005), 0], "#2a2b2d", { rot: [0, 0, a] }); }
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; k.cyl("satin", 0.022, 0.022, 0.02, [Math.cos(a) * R * 0.5, Math.sin(a) * R * 0.5, w * 0.45], "#b8b2a2", { rot: [Math.PI / 2, 0, 0], seg: 8 }); }
  return k.build();
});

export type TruckProps = {
  dist?: number;              // metres driven (wheel spin)
  door?: number;              // driver door open angle, degrees (0 closed .. ~70)
  driverWindow?: boolean;     // driver window glass up (default false: rolled down, open)
  lamps?: number;             // headlamp glow 0..1
  beams?: number;             // headlamp spot lights on the road (intensity; 0 = none)
  steer?: number;             // front wheel steer, degrees
  children?: React.ReactNode; // anything riding in truck space (driver, can, ...)
};
/** the pickup in its local frame (place / turn it with a parent group) */
export const Truck: React.FC<TruckProps> = ({ dist = 0, door = 0, driverWindow = false, lamps = 0, beams = 0, steer = 0, children }) => {
  const body = useMemo(() => kitMeshes(bodyKit(), "cool"), []);
  const doorM = useMemo(() => kitMeshes(driverDoorKit(), "cool"), []);
  const lampM = useMemo(() => kitMeshes(lampKit(), "cool", [false, false]), []);
  const wheels = useMemo(() => [0, 1, 2, 3].map(() => kitMeshes(wheelKit(), "cool")), []);
  const glass = useMemo(() => { const m = new THREE.Mesh(glassGeo(driverWindow), glassMat("cool", 0.1, "#dbe9ec")); m.renderOrder = 3; return m; }, [driverWindow]);
  const beam = useMemo(() => [0, 1].map(() => { const l = new THREE.SpotLight("#fff1d6", 0, 40, 0.42, 0.6, 1.6); return l; }), []);
  const T = TRUCK, spin = -dist / T.wheelR;
  beam.forEach((l, i) => { l.intensity = beams; l.position.set(T.front, 1.02, (i ? 1 : -1) * 0.86); l.target.position.set(T.front + 12, -0.6, (i ? 1 : -1) * 1.2); l.target.updateMatrixWorld(); });
  return (
    <group>
      {body.map((m, i) => <primitive key={`b${i}`} object={m} />)}
      <group position={T.hinge} rotation={[0, -THREE.MathUtils.degToRad(door), 0]}>
        {doorM.map((m, i) => <primitive key={`d${i}`} object={m} />)}
      </group>
      <primitive object={glass} />
      {lamps > 0.01 && lampM.map((m, i) => <primitive key={`l${i}`} object={m} />)}
      {beams > 0 && beam.map((l, i) => <React.Fragment key={`s${i}`}><primitive object={l} /><primitive object={l.target} /></React.Fragment>)}
      {([[T.axleF, 1], [T.axleF, -1], [T.axleR, 1], [T.axleR, -1]] as [number, number][]).map(([x, s], i) => (
        <group key={`w${i}`} position={[x, T.wheelR, s * T.track]} rotation={[0, (x > 0 ? THREE.MathUtils.degToRad(steer) : 0) + (s < 0 ? Math.PI : 0), s < 0 ? -spin : spin]}>
          {wheels[i].map((m, j) => <primitive key={j} object={m} />)}
        </group>
      ))}
      {children}
    </group>
  );
};

/** truck space -> world for a truck placed at p with yaw / pitch (radians; layout.roadFrame) */
export function truckToWorld(p: V3, yaw: number, pitch: number, local: V3): V3 {
  const v = new THREE.Vector3(...local).applyEuler(new THREE.Euler(0, 0, pitch)).applyEuler(new THREE.Euler(0, yaw, 0));
  return [p[0] + v.x, p[1] + v.y, p[2] + v.z];
}
/** a truck placed in the world: outer group yaw (y), inner pitch (z) */
export const Placed: React.FC<{ p: V3; yaw: number; pitch: number; roll?: number; children: React.ReactNode }> = ({ p, yaw, pitch, roll = 0, children }) => (
  <group position={p} rotation={[0, yaw, 0]}><group rotation={[roll, 0, pitch]}>{children}</group></group>
);
