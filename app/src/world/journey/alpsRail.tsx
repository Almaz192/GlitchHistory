// The 1913 railway in the Alps: ballast, sleepers and rails along the line, a curved stone arch viaduct over the gorge
// (tall slender piers, round arches, parapets) that runs straight out of a tunnel portal in the west cliff, and a steam
// train (locomotive + tender + three two-tone carriages with open end platforms) with turning wheels, coupling rods
// and a lit steam trail. Everything "modern" uses the era materials: ERA_U.uDissolve 0 -> 1 dissolves it out of history.
//   <Railway/>                         static line + viaduct + portal (era materials)
//   <SteamTrain sAt={f => s} steam/>   the train; sAt gives the loco front's arc length on the line at any frame
//   trainPose(s) / carPose(s, offset)   world matrices (for cameras that ride along)
import React, { useMemo } from "react";
import * as THREE from "three";
import { useStage } from "../../engine/context";
import { untone } from "../../engine/tone";
import type { MoodState } from "../moods";
import { clamp, fbm, memo, rng } from "../util";
import { baseH, BED_DROP, railAt, railData } from "./alpsTerrain";
import { ERA_U, Geo, JM, V3 } from "./kit";

type Col = string;
// ================================================================ sweep a profile along the line
/** extrude a profile ([u right, v up] relative to the rail top) along the line from s0 to s1; one strip per segment */
function sweep(s0: number, s1: number, step: number, prof: [number, number][], cols: Col[], closed = false) {
  const n = Math.max(2, Math.ceil((s1 - s0) / step) + 1), G = new Geo();
  const segs = closed ? prof.length : prof.length - 1;
  for (let k = 0; k < segs; k++) {
    const a = prof[k], b = prof[(k + 1) % prof.length], pos: number[] = [], idx: number[] = [];
    for (let i = 0; i < n; i++) {
      const s = s0 + ((s1 - s0) * i) / (n - 1), { p, t } = railAt(s), rx = -t[2], rz = t[0];
      for (const q of [a, b]) pos.push(p[0] + rx * q[0], p[1] + q[1], p[2] + rz * q[0]);
      if (i > 0) { const o = (i - 1) * 2; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx); g.computeVertexNormals();
    G.add(g, cols[k % cols.length]);
  }
  return G.build();
}

// ================================================================ the line + viaduct + portal
const railwayGeo = () => memo("jalps-railway", () => {
  const R = railData(), s0 = Math.max(0, R.sP - 30), s1 = R.len - 1;
  const stoneC = "#ab9c88", stoneL = "#bcae98";
  // ballast (bed) + rails
  const ballast = sweep(s0, s1, 2, [[-2.4, -BED_DROP - 0.08], [-1.6, -0.2], [1.6, -0.2], [2.4, -BED_DROP - 0.08]], ["#7c7468", "#8a8276", "#7c7468"]);
  const rails = new Geo();
  for (const u of [-0.72, 0.72]) rails.gs.push(sweep(s0, s1, 2, [[u - 0.035, -0.14], [u - 0.035, 0], [u + 0.035, 0], [u + 0.035, -0.14]], ["#4c4a48", "#8a8884", "#4c4a48", "#3a3836"], true));
  // viaduct: deck slab + parapets along the curve
  const a = R.sA - 4, b = R.sB + 4, top = -BED_DROP;
  const deck = new Geo();
  deck.gs.push(sweep(a, b, 1.5, [[-3.1, top - 1.4], [-3.1, top], [3.1, top], [3.1, top - 1.4]], [stoneC, stoneC, stoneC, "#8a7c6a"], true));
  // parapets: closed boxes, profile clockwise in (u, v) so every face points outward
  for (const sx of [-1, 1]) { const u0 = Math.min(sx * 3.1, sx * 2.7), u1 = Math.max(sx * 3.1, sx * 2.7); deck.gs.push(sweep(a, b, 1.5, [[u0, top - 0.1], [u0, top + 0.95], [u1, top + 0.95], [u1, top - 0.1]], [stoneC, stoneL, stoneC, stoneC], true)); }
  // a cornice band under the deck
  deck.gs.push(sweep(a, b, 1.5, [[-3.35, top - 1.55], [-3.35, top - 1.25], [3.35, top - 1.25], [3.35, top - 1.55]], [stoneL], true));
  // piers + arches
  const span = 20, nP = Math.max(2, Math.round((R.sB - R.sA) / span)), sp = (R.sB - R.sA) / nP;
  const piers: { p: V3; t: V3 }[] = [];
  for (let i = 0; i <= nP; i++) piers.push(railAt(R.sA + i * sp));
  const r = rng(2);
  piers.forEach((pp, i) => {
    const g = baseH(pp.p[0], pp.p[2]), topY = pp.p[1] + top - 1.4, H = topY - g + 4, yaw = Math.atan2(pp.t[0], pp.t[2]);
    const end = i === 0 || i === nP;
    const w0 = end ? 8 : 4.4 + H * 0.06, d0 = end ? 7.6 : 6.6 + H * 0.05, w1 = end ? 8 : 3.4, d1 = end ? 7.6 : 6.0;
    const geo = new THREE.CylinderGeometry(Math.SQRT1_2, Math.SQRT1_2, 1, 4, 6);
    geo.rotateY(Math.PI / 4);
    // taper: scale each vertex ring by its height
    const pa = geo.attributes.position;
    for (let v = 0; v < pa.count; v++) { const y = pa.getY(v) + 0.5; pa.setX(v, pa.getX(v) * (w0 + (w1 - w0) * y)); pa.setZ(v, pa.getZ(v) * (d0 + (d1 - d0) * y)); }
    geo.computeVertexNormals();
    // pier long axis (w) along the line: rotate so local x = along-track
    deck.add(geo, new THREE.Color(stoneC).offsetHSL(0, 0, (r() - 0.5) * 0.04), [pp.p[0], g - 4 + H / 2, pp.p[2]], [0, yaw + Math.PI / 2, 0], [1, H, 1],
      (_x, y) => 0.82 + 0.18 * clamp(y + 0.5));
    // impost band where the arches spring
    const ky = (topY - 11.5 - (g - 4)) / H;
    if (!end && ky > 0) deck.box(w1 + (w0 - w1) * (1 - ky) + 0.6, 0.7, d1 + (d0 - d1) * (1 - ky) + 0.6, [pp.p[0], topY - 11.5, pp.p[2]], stoneL, [0, yaw + Math.PI / 2, 0]);
  });
  for (let i = 0; i < nP; i++) {
    const A = piers[i].p, B = piers[i + 1].p, L = Math.hypot(B[0] - A[0], B[2] - A[2]), mid: V3 = [(A[0] + B[0]) / 2, 0, (A[2] + B[2]) / 2];
    const yaw = Math.atan2(B[0] - A[0], B[2] - A[2]), deckBot = (A[1] + B[1]) / 2 + top - 1.4, rr = (L - 3.6) / 2, spring = deckBot - rr - 2.6;
    const sh = new THREE.Shape();
    sh.moveTo(-L / 2 - 0.3, deckBot + 0.05); sh.lineTo(-L / 2 - 0.3, spring); sh.lineTo(-rr, spring);
    sh.absarc(0, spring, rr, Math.PI, 0, true);
    sh.lineTo(L / 2 + 0.3, spring); sh.lineTo(L / 2 + 0.3, deckBot + 0.05); sh.lineTo(-L / 2 - 0.3, deckBot + 0.05);
    const eg = new THREE.ExtrudeGeometry(sh, { depth: 5.6, bevelEnabled: false, curveSegments: 18 });
    eg.translate(0, 0, -2.8);
    // shape x = along the span: rotate so local x points from A to B
    deck.add(eg, stoneC, mid, [0, yaw - Math.PI / 2, 0], 1, (_x, y) => 0.9 + 0.1 * Math.sin(y * 0.8));
    // voussoir ring on both faces (lighter stone)
    const th = yaw - Math.PI / 2, ax = Math.sin(th), az = Math.cos(th);
    for (const zf of [-2.85, 2.85]) {
      const ring = new THREE.TorusGeometry(rr + 0.45, 0.5, 4, 20, Math.PI);
      deck.add(ring, stoneL, [mid[0] + ax * zf, spring, mid[2] + az * zf], [0, th, 0], [1, 1, 0.5]);
    }
    // lower tier: a tie arch at ~45 % of the height where the piers are tall
    const gA = baseH(A[0], A[2]), gB = baseH(B[0], B[2]), low = Math.min(gA, gB), Hm = deckBot - low;
    if (Hm > 38) {
      const yT = low + Hm * 0.42, r2 = rr * 0.92, sh2 = new THREE.Shape();
      sh2.moveTo(-L / 2 - 0.3, yT + r2 + 1.6); sh2.lineTo(-L / 2 - 0.3, yT); sh2.lineTo(-r2, yT);
      sh2.absarc(0, yT, r2, Math.PI, 0, true);
      sh2.lineTo(L / 2 + 0.3, yT); sh2.lineTo(L / 2 + 0.3, yT + r2 + 1.6); sh2.lineTo(-L / 2 - 0.3, yT + r2 + 1.6);
      const eg2 = new THREE.ExtrudeGeometry(sh2, { depth: 4.2, bevelEnabled: false, curveSegments: 16 });
      eg2.translate(0, 0, -2.1);
      deck.add(eg2, stoneC, mid, [0, yaw - Math.PI / 2, 0], 1, (_x, y) => 0.88 + 0.1 * Math.sin(y * 0.8));
    }
  }
  // tunnel portal at sP: a stone face with a round-arched mouth, a dark bore behind it
  const P = railAt(R.sP), yawP = Math.atan2(P.t[0], P.t[2]), bed = P.p[1] - BED_DROP;
  const face = new THREE.Shape();
  face.moveTo(-9, -6); face.lineTo(9, -6); face.lineTo(9, 14); face.lineTo(-9, 14); face.lineTo(-9, -6);
  const hole = new THREE.Path();
  hole.moveTo(-2.7, -0.5); hole.lineTo(2.7, -0.5); hole.lineTo(2.7, 4.2); hole.absarc(0, 4.2, 2.7, 0, Math.PI, false); hole.lineTo(-2.7, -0.5);
  face.holes.push(hole);
  const fg = new THREE.ExtrudeGeometry(face, { depth: 3, bevelEnabled: false, curveSegments: 18 });
  fg.translate(0, 0, -3);
  deck.add(fg, "#a39480", [P.p[0], bed, P.p[2]], [0, yawP + Math.PI, 0]);
  // voussoir ring + cornice
  const ring = new THREE.TorusGeometry(3.0, 0.38, 6, 24, Math.PI);
  deck.add(ring, stoneL, [P.p[0] + P.t[0] * 0.2, bed + 4.2, P.p[2] + P.t[2] * 0.2], [0, yawP + Math.PI, 0], [1, 1, 0.8]);
  deck.box(18.6, 0.8, 3.6, [P.p[0] - P.t[0] * 1.3, bed + 13.6, P.p[2] - P.t[2] * 1.3], stoneL, [0, yawP + Math.PI, 0]);
  // the bore (inside faces dark)
  const bore = new THREE.CylinderGeometry(2.7, 2.7, 40, 18, 1, true, -Math.PI / 2, Math.PI);
  bore.rotateX(Math.PI / 2); bore.translate(0, 4.2, -20);
  const bore2 = new THREE.BoxGeometry(5.4, 4.7, 40); bore2.translate(0, 1.85, -20);
  const boreG = new Geo();
  boreG.add(bore, "#1a1816", [P.p[0], bed, P.p[2]], [0, yawP + Math.PI, 0]);
  boreG.add(bore2, "#1a1816", [P.p[0], bed, P.p[2]], [0, yawP + Math.PI, 0]);
  // sleepers (instanced)
  const sl: THREE.Matrix4[] = [];
  for (let s = s0; s < s1; s += 0.68) { const q = railAt(s); sl.push(new THREE.Matrix4().compose(new THREE.Vector3(q.p[0], q.p[1] - 0.21, q.p[2]), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(q.t[0], q.t[2])), new THREE.Vector3(1, 1, 1))); }
  const sleeper = new Geo().box(2.5, 0.14, 0.24, [0, 0, 0], "#4e4034").build();
  return { ballast, rails: rails.build(), stone: deck.build(), bore: boreG.build(), sleeper, sleepers: sl };
});

export const Railway: React.FC = () => {
  const M = JM();
  const g = railwayGeo();
  const parts = useMemo(() => {
    const sl = new THREE.InstancedMesh(g.sleeper, M.eraMatte, g.sleepers.length);
    g.sleepers.forEach((m, i) => sl.setMatrixAt(i, m));
    sl.instanceMatrix.needsUpdate = true; sl.castShadow = false; sl.receiveShadow = true; sl.frustumCulled = false;
    const boreMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.BackSide });
    return { sl, boreMat };
  }, [g, M]);
  return (
    <>
      <mesh geometry={g.ballast} material={M.eraMatte} receiveShadow />
      <mesh geometry={g.rails} material={M.eraIron} castShadow receiveShadow />
      <mesh geometry={g.stone} material={M.eraMatte} castShadow receiveShadow />
      <mesh geometry={g.bore} material={parts.boreMat} />
      <primitive object={parts.sl} dispose={null} />
    </>
  );
};

// ================================================================ the train
const C = { green: "#2e5240", black: "#232324", red: "#8a2b22", brass: "#c9a24a", teak: "#8a5532", cream: "#ead9b8", win: "#2a323e", roof: "#6c6862", frame: "#2a2826" };
const RZ: V3 = [0, 0, Math.PI / 2];   // cylinder axis y -> x
/** car lengths (m) and their centre offsets behind the loco front */
export const CARS = [
  { kind: "loco", L: 11.5 }, { kind: "tender", L: 6.6 }, { kind: "coach", L: 13 }, { kind: "coach", L: 13 }, { kind: "coach", L: 13 },
] as const;
export const CAR_OFF = (() => { const o: number[] = []; let s = 0; CARS.forEach((c) => { o.push(-(s + c.L / 2)); s += c.L + 0.7; }); return o; })();
export const TRAIN_LEN = CARS.reduce((a, c) => a + c.L + 0.7, 0);

const locoGeo = () => memo("jtrain-loco", () => {
  const G = new Geo();
  G.box(11.0, 0.45, 2.2, [0, 1.15, 0], C.red);
  G.box(10.2, 0.06, 2.9, [0.2, 1.42, 0], C.black);
  G.cyl(0.82, 0.82, 6.4, [0.95, 2.35, 0], C.green, RZ, 24);
  for (const x of [-1.3, 0.9, 3.0]) G.cyl(0.845, 0.845, 0.09, [x, 2.35, 0], C.brass, RZ, 24);
  G.cyl(0.87, 0.87, 1.3, [4.8, 2.35, 0], C.black, RZ, 24);
  G.cyl(0.72, 0.72, 0.1, [5.47, 2.35, 0], "#2c2c2e", RZ, 24);
  G.sphere(0.06, [5.53, 2.35, 0], C.brass);
  G.cyl(0.26, 0.3, 1.0, [4.8, 3.65, 0], C.black, [0, 0, 0], 16);
  G.cyl(0.36, 0.27, 0.22, [4.8, 4.2, 0], C.black, [0, 0, 0], 16);
  G.sphere(0.46, [2.3, 3.12, 0], C.brass, [1, 0.85, 1]);
  G.cyl(0.42, 0.46, 0.25, [2.3, 3.02, 0], C.green, [0, 0, 0], 16);
  G.cyl(0.1, 0.12, 0.35, [0.3, 3.3, 0], C.brass, [0, 0, 0], 10);
  // cab
  G.box(3.0, 2.45, 2.9, [-4.15, 2.68, 0], C.green, [0, 0, 0], 0.05);
  G.box(3.4, 0.16, 3.15, [-4.15, 3.98, 0], C.black, [0, 0, 0], 0.06);
  for (const z of [-1.46, 1.46]) G.box(1.2, 0.9, 0.04, [-4.3, 3.0, z], C.win);
  for (const z of [-0.75, 0.75]) G.cyl(0.28, 0.28, 0.05, [-2.64, 3.25, z], C.win, RZ, 16);
  G.box(3.0, 0.08, 2.95, [-4.15, 2.0, 0], C.brass);
  // cylinders, buffer beam, buffers, lamps
  for (const z of [-1.25, 1.25]) G.cyl(0.33, 0.33, 1.3, [4.3, 1.15, z], C.green, RZ, 16);
  G.box(0.3, 0.5, 2.9, [5.75, 1.1, 0], C.red);
  for (const z of [-0.85, 0.85]) { G.cyl(0.09, 0.09, 0.45, [6.1, 1.1, z], C.black, RZ, 10); G.cyl(0.2, 0.2, 0.05, [6.33, 1.1, z], "#3a3a3a", RZ, 16); }
  G.box(0.2, 0.25, 0.25, [5.85, 1.6, -0.9], "#d8d2c4", [0, 0, 0], 0.03);
  G.box(0.2, 0.25, 0.25, [5.85, 1.6, 0.9], "#d8d2c4", [0, 0, 0], 0.03);
  return G.build();
});
const tenderGeo = () => memo("jtrain-tender", () => {
  const G = new Geo();
  G.box(6.4, 0.4, 2.2, [0, 1.05, 0], C.red);
  G.box(6.2, 1.7, 2.8, [0, 2.1, 0], C.green, [0, 0, 0], 0.08);
  G.box(6.3, 0.1, 2.9, [0, 2.98, 0], C.black);
  G.box(6.25, 0.08, 2.85, [0, 1.75, 0], C.brass);
  const r = rng(6);
  for (let i = 0; i < 14; i++) G.sphere(0.5 + r() * 0.3, [-2.4 + r() * 4.6, 3.0 + r() * 0.15, (r() - 0.5) * 1.8], "#1c1c1e", [1.2, 0.45, 1]);
  for (const z of [-0.85, 0.85]) for (const x of [-3.4, 3.4]) G.cyl(0.09, 0.09, 0.4, [x, 1.1, z], C.black, RZ, 10);
  return G.build();
});
const coachGeo = () => memo("jtrain-coach", () => {
  const G = new Geo(), L = 13, BL = 11.2;
  G.box(L - 0.4, 0.35, 2.3, [0, 1.0, 0], C.frame);
  G.box(BL, 1.1, 2.8, [0, 1.75, 0], C.teak, [0, 0, 0], 0.04);
  G.box(BL, 1.05, 2.8, [0, 2.82, 0], C.cream, [0, 0, 0], 0.04);
  G.box(BL + 0.04, 0.06, 2.84, [0, 2.3, 0], "#5a3a20");
  for (const z of [-1.42, 1.42]) for (let i = 0; i < 8; i++) G.box(0.85, 0.72, 0.04, [-BL / 2 + 0.85 + i * 1.36, 2.82, z], C.win, [0, 0, 0], 0.03);
  const roof = new THREE.CylinderGeometry(1.75, 1.75, BL + 1.6, 24, 1, false, -0.95, 1.9);
  roof.rotateZ(Math.PI / 2); roof.rotateX(-Math.PI / 2);
  G.add(roof, C.roof, [0, 2.33, 0]);
  // open end platforms with railings
  for (const sx of [-1, 1]) {
    const x = sx * (BL / 2 + 0.45);
    G.box(0.9, 0.08, 2.7, [x, 1.25, 0], C.frame);
    for (const z of [-1.3, 1.3]) G.tube([[x - 0.4, 1.3, z], [x - 0.4, 2.3, z], [x + 0.4 * sx, 2.3, z], [x + 0.4 * sx, 1.3, z]].map((p) => p as V3), 0.025, C.black, 5);
    G.tube([[x + 0.42 * sx, 2.25, -1.3], [x + 0.42 * sx, 2.25, -0.4]], 0.025, C.black, 5);
    G.tube([[x + 0.42 * sx, 2.25, 1.3], [x + 0.42 * sx, 2.25, 0.4]], 0.025, C.black, 5);
    G.box(0.08, 1.9, 0.9, [sx * (BL / 2 + 0.02), 2.25, 0], C.teak);
    for (const z of [-0.85, 0.85]) G.cyl(0.09, 0.09, 0.35, [sx * (L / 2 - 0.1), 1.05, z], C.black, RZ, 10);
    // bogie frame
    G.box(2.6, 0.35, 2.0, [sx * 4.3, 0.62, 0], C.frame);
  }
  return G.build();
});
/** wheel: red disc, dark tyre, hub; unit radius, axis along z */
const wheelGeo = () => memo("jtrain-wheel", () => {
  const G = new Geo();
  G.cyl(1, 1, 0.13, [0, 0, 0], "#2a2a2a", [Math.PI / 2, 0, 0], 24);
  G.cyl(0.86, 0.86, 0.15, [0, 0, 0], C.red, [Math.PI / 2, 0, 0], 24);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; G.box(0.09, 0.75, 0.05, [Math.cos(a) * 0.42, Math.sin(a) * 0.42, 0.08], "#6a1f18", [0, 0, a + Math.PI / 2]); }
  G.cyl(0.2, 0.2, 0.2, [0, 0, 0], "#3a3a3a", [Math.PI / 2, 0, 0], 12);
  return G.build();
});
/** wheels per car: [x, radius] (both sides) */
const WHEELS: Record<string, [number, number][]> = {
  loco: [[-1.9, 0.8], [0, 0.8], [1.9, 0.8], [3.7, 0.45], [4.75, 0.45]],
  tender: [[-2.1, 0.5], [0, 0.5], [2.1, 0.5]],
  coach: [[-5.1, 0.45], [-3.5, 0.45], [3.5, 0.45], [5.1, 0.45]],
};

const _bx = new THREE.Vector3(), _by = new THREE.Vector3(), _bz = new THREE.Vector3();
/** world matrix of a car whose centre is at arc length sc (length L): bogies on the line, nose along +x */
export function carMatrix(sc: number, L: number, out = new THREE.Matrix4()) {
  const f = railAt(sc + L * 0.36).p, b = railAt(sc - L * 0.36).p;
  _bx.set(f[0] - b[0], f[1] - b[1], f[2] - b[2]).normalize();
  _by.set(0, 1, 0); _bz.crossVectors(_bx, _by).normalize(); _by.crossVectors(_bz, _bx).normalize();
  out.makeBasis(_bx, _by, _bz).setPosition((f[0] + b[0]) / 2, (f[1] + b[1]) / 2, (f[2] + b[2]) / 2);
  return out;
}
/** world point of the chimney top for a loco front at s */
export function chimneyAt(s: number): V3 {
  const m = carMatrix(s + CAR_OFF[0], CARS[0].L), v = new THREE.Vector3(4.8, 4.35, 0).applyMatrix4(m);
  return [v.x, v.y, v.z];
}

// ---------------------------------------------------------------- steam
const puffTex = () => memo("jtrain-puff", () => {
  const S = 128, data = new Uint8Array(S * S * 4);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const u = (i / (S - 1)) * 2 - 1, v = (j / (S - 1)) * 2 - 1, r = Math.hypot(u, v);
    const n = fbm(u * 2.2 + 5, v * 2.2, 4, 7);
    const a = clamp(1 - (r + n * 0.35 - 0.1) / 0.85);
    const lit = clamp(0.55 - v * 0.45 + n * 0.3);
    data.set([Math.round(a * a * (3 - 2 * a) * 255), Math.round(lit * 255), 0, 255], (j * S + i) * 4);
  }
  const t = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
});
const steamMat = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, fog: true,
  uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { map: { value: null }, uLit: { value: new THREE.Vector3() }, uDark: { value: new THREE.Vector3() }, uSun: { value: new THREE.Vector3() } }]),
  vertexShader: `#include <fog_pars_vertex>
    attribute vec3 aP; varying vec2 vUv; varying float vA, vRot;
    void main(){
      vec3 c = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
      float s = length(instanceMatrix[0].xyz);
      vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
      vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
      float a = aP.y; vec2 p = mat2(cos(a), -sin(a), sin(a), cos(a)) * position.xy;
      vec4 mvPosition = viewMatrix * vec4(c + (right * p.x + up * p.y) * s, 1.0);
      gl_Position = projectionMatrix * mvPosition;
      vUv = uv; vA = aP.x * smoothstep(s * 0.3, s * 1.2, -mvPosition.z); vRot = aP.z;
      #include <fog_vertex>
    }`,
  fragmentShader: `#include <fog_pars_fragment>
    uniform sampler2D map; uniform vec3 uLit, uDark; varying vec2 vUv; varying float vA, vRot;
    void main(){
      vec4 t = texture2D(map, vUv);
      float a = t.r * vA;
      if (a < 0.004) discard;
      vec3 c = mix(uDark, uLit, clamp(t.g * 0.9 + vRot * 0.3, 0.0, 1.0));
      gl_FragColor = vec4(c, a);
      #include <fog_fragment>
    }`,
});

export type SteamTrainProps = {
  sAt: (f: number) => number;   // loco front arc length at a frame (any frame: the steam trail reads the past)
  steam?: number;               // 0..1
  mood: MoodState;
  wind?: V3;                    // steam drift m/s
};
const N_PUFF = 90, PUFF_EVERY = 2;
export const SteamTrain: React.FC<SteamTrainProps> = ({ sAt, steam = 1, mood, wind = [1.2, 0, 2.5] }) => {
  const st = useStage();
  const M = JM();
  const s = sAt(st.f);
  const parts = useMemo(() => {
    const geos: Record<string, THREE.BufferGeometry> = { loco: locoGeo(), tender: tenderGeo(), coach: coachGeo() };
    const bodies = CARS.map((c) => { const m = new THREE.Mesh(geos[c.kind], M.eraSatin); m.castShadow = true; m.receiveShadow = true; m.matrixAutoUpdate = false; return m; });
    const nW = CARS.reduce((a, c) => a + WHEELS[c.kind].length * 2, 0);
    const wheels = new THREE.InstancedMesh(wheelGeo(), M.eraSatin, nW);
    wheels.castShadow = true; wheels.frustumCulled = false;
    const rods = new THREE.InstancedMesh(new Geo().box(4.1, 0.12, 0.06, [0, 0, 0], "#b8b4aa", [0, 0, 0], 0.02).build(), M.eraIron, 2);
    rods.frustumCulled = false; rods.castShadow = true;
    const pg = new THREE.PlaneGeometry(1, 1);
    const attr = new THREE.InstancedBufferAttribute(new Float32Array(N_PUFF * 3), 3);
    pg.setAttribute("aP", attr);
    const sm = steamMat(); sm.uniforms.map.value = puffTex();
    const puffs = new THREE.InstancedMesh(pg, sm, N_PUFF);
    puffs.frustumCulled = false; puffs.renderOrder = 4;
    return { bodies, wheels, rods, puffs, attr, sm };
  }, [M]);
  const m = new THREE.Matrix4(), w = new THREE.Matrix4(), q = new THREE.Matrix4();
  let wi = 0;
  CARS.forEach((c, ci) => {
    carMatrix(s + CAR_OFF[ci], c.L, m);
    parts.bodies[ci].matrix.copy(m); parts.bodies[ci].matrixWorldNeedsUpdate = true;
    for (const [x, r] of WHEELS[c.kind]) for (const z of [-0.78, 0.78]) {
      w.makeRotationZ(-(s / r)).premultiply(q.makeScale(r, r, 1)).setPosition(x, r, z);
      parts.wheels.setMatrixAt(wi++, w.clone().premultiply(m));
    }
    if (c.kind === "loco") {
      const a = -(s / 0.8);
      [-1, 1].forEach((side, k) => {
        w.makeTranslation(Math.cos(a) * 0.3, 0.8 + Math.sin(a) * 0.3, side * 1.0);
        parts.rods.setMatrixAt(k, w.clone().premultiply(m));
      });
    }
  });
  parts.wheels.instanceMatrix.needsUpdate = true; parts.rods.instanceMatrix.needsUpdate = true;
  // steam: puffs emitted every PUFF_EVERY frames from where the chimney was then; back-to-front
  const f0 = Math.floor(st.f / PUFF_EVERY) * PUFF_EVERY, cp = st.cam.pos, life = (N_PUFF * PUFF_EVERY) / 30;
  const list: { p: V3; size: number; a: number; rot: number; lit: number; d: number }[] = [];
  for (let k = 0; k < N_PUFF; k++) {
    const fe = f0 - k * PUFF_EVERY, age = (st.f - fe) / 30;
    const c0 = chimneyAt(sAt(fe)), r = Math.sin(fe * 12.9898) * 43758.5453, j = r - Math.floor(r), j2 = (r * 7.31) % 1;
    const rise = 3.2 * (1 - Math.exp(-age * 1.4)) + age * 0.55;
    const p: V3 = [c0[0] + wind[0] * age + (j - 0.5) * age * 1.2, c0[1] + rise, c0[2] + wind[2] * age + (j2 - 0.5) * age * 1.2];
    const a = steam * Math.pow(1 - age / life, 1.4) * clamp(age / 0.12) * (0.55 + 0.25 * j);
    list.push({ p, size: 1.3 + age * 2.3 + j * 0.8, a, rot: j * 6.28, lit: j2, d: (p[0] - cp[0]) ** 2 + (p[1] - cp[1]) ** 2 + (p[2] - cp[2]) ** 2 });
  }
  list.sort((x, y) => y.d - x.d);
  list.forEach((x, i) => {
    w.makeScale(x.size, x.size, x.size).setPosition(x.p[0], x.p[1], x.p[2]);
    parts.puffs.setMatrixAt(i, w);
    parts.attr.setXYZ(i, x.a * (1 - ERA_U.uDissolve.value), x.rot, x.lit);
  });
  parts.puffs.instanceMatrix.needsUpdate = true; parts.attr.needsUpdate = true;
  const lit = untone(new THREE.Color(mood.sunCol).lerp(new THREE.Color("#ffffff"), 0.6).multiplyScalar(Math.min(1.1, 0.4 + mood.sunI * 0.22)));
  const dark = untone(new THREE.Color(mood.hemiSky).lerp(new THREE.Color("#9aa0a8"), 0.5).multiplyScalar(0.85));
  (parts.sm.uniforms.uLit.value as THREE.Vector3).set(lit.r, lit.g, lit.b);
  (parts.sm.uniforms.uDark.value as THREE.Vector3).set(dark.r, dark.g, dark.b);
  return (
    <>
      {parts.bodies.map((b, i) => <primitive key={i} object={b} dispose={null} />)}
      <primitive object={parts.wheels} dispose={null} />
      <primitive object={parts.rods} dispose={null} />
      {steam > 0.001 ? <primitive object={parts.puffs} dispose={null} /> : null}
    </>
  );
};
