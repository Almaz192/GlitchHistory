// 1516: Leonardo's small travelling party on the mule road out of the Alps toward France, and a generic French chateau
// (Loire style: pale limestone, steep blue slate roofs, round towers with cones) on a hill in the lowland far north.
//   <Chateau/>                          static, on its mound (alpsTerrain CHATEAU)
//   <TravelParty s walk/>               the party along the road (roadAt): s = arc length of the lead walker (m);
//                                       walk = distance walked (drives legs); order front -> back: a pupil leading the
//                                       pack mule, Leonardo riding (white beard, red cap), the cart with the covered
//                                       painting case pulled by a mule, the second pupil walking beside it
import React from "react";
import * as THREE from "three";
import { memo, rng } from "../util";
import { CHATEAU, roadAt, terrainH } from "./alpsTerrain";
import { Geo, JM, V3 } from "./kit";
import { Mule, Stand } from "./placeholders";

// ================================================================ chateau
const chateauGeo = () => memo("jren-chateau", () => {
  const G = new Geo(), stone = "#e6dcc8", slate = "#566170", r = rng(3);
  const roofPrism = (w: number, d: number, h: number, at: V3, rotY = 0) => {
    const s = new THREE.Shape(); s.moveTo(-d / 2, 0); s.lineTo(d / 2, 0); s.lineTo(0, h); s.lineTo(-d / 2, 0);
    const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }); g.translate(0, 0, -w / 2); g.rotateY(Math.PI / 2);
    G.add(g, slate, at, [0, rotY, 0]);
  };
  // main block + wing
  G.box(46, 15, 15, [0, 7.5, 0], stone); roofPrism(46, 15.6, 12, [0, 15, 0]);
  G.box(15, 13, 26, [-23, 6.5, 18], stone); roofPrism(26, 15.6, 11, [-23, 13, 18], Math.PI / 2);
  // dormers + chimneys
  for (let i = -3; i <= 3; i++) { G.box(2.2, 3.2, 2, [i * 6, 16.5, 6.4], stone); G.add(new THREE.ConeGeometry(1.7, 2.6, 4), slate, [i * 6, 19.3, 6.4], [0, Math.PI / 4, 0]); }
  for (const x of [-15, 4, 17]) G.box(1.6, 8, 2.4, [x, 22, -1], "#d8ccb4");
  // round towers with cones
  const towers: [number, number, number, number][] = [[-25, -9, 5.5, 22], [25, -9, 5.5, 22], [25, 9, 5.5, 20], [-32, 33, 5, 18], [-14, 33, 5, 18]];
  for (const [x, z, rr, h] of towers) {
    G.cyl(rr, rr * 1.05, h, [x, h / 2, z], stone, [0, 0, 0], 24);
    G.cyl(rr * 1.12, rr * 1.12, 1.2, [x, h - 0.4, z], "#d6cab2", [0, 0, 0], 24);
    G.add(new THREE.ConeGeometry(rr * 1.18, rr * 2.4, 24), slate, [x, h + rr * 1.2, z]);
    G.cyl(0.15, 0.15, 3, [x, h + rr * 2.4 + 1.2, z], "#3a3a3a", [0, 0, 0], 6);
  }
  // stair tower + chapel spire
  G.cyl(3.2, 3.2, 24, [6, 12, 8.5], stone, [0, 0, 0], 20); G.add(new THREE.ConeGeometry(3.6, 8, 20), slate, [6, 28, 8.5]);
  G.box(9, 11, 16, [36, 5.5, 14], stone); roofPrism(16, 9.6, 8, [36, 11, 14], Math.PI / 2);
  G.add(new THREE.ConeGeometry(1.6, 12, 8), slate, [36, 21, 8]);
  // curtain wall around the terrace
  for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; G.box(9, 4 + r(), 1.6, [Math.cos(a) * 62, 2, 8 + Math.sin(a) * 52], "#d4c8b0", [0, -a + Math.PI / 2, 0]); }
  // windows (dark)
  for (let i = -4; i <= 4; i++) for (const y of [4.5, 10]) G.box(1.6, 2.6, 0.2, [i * 5, y, 7.6], "#3a3e48");
  return G.build();
});
export const Chateau: React.FC<{ scale?: number }> = ({ scale = 1.35 }) => {
  const y = terrainH(CHATEAU[0], CHATEAU[2]);
  return <mesh geometry={chateauGeo()} material={JM().matte} position={[CHATEAU[0], y - 1, CHATEAU[2]]} rotation={[0, 0.35, 0]} scale={scale} castShadow receiveShadow />;
};

// ================================================================ cart with the covered case
const cartGeo = () => memo("jren-cart", () => {
  const G = new Geo(), wood = "#8a6a46", dark = "#5a4430";
  G.box(1.3, 0.1, 2.3, [0, 0.78, 0], wood, [0, 0, 0], 0.02);
  for (const s of [-1, 1]) { G.box(0.06, 0.32, 2.3, [s * 0.63, 0.98, 0], dark); G.tube([[s * 0.45, 0.75, 1.1], [s * 0.5, 0.95, 2.4], [s * 0.45, 1.05, 3.4]], 0.04, dark, 5); }
  G.box(1.25, 0.32, 0.06, [0, 0.98, -1.13], dark);
  G.cyl(0.05, 0.05, 1.7, [0, 0.72, -0.2], dark, [0, 0, Math.PI / 2], 8);
  // the painting's case: a flat wooden crate under a dull cloth, tied with rope
  G.box(1.0, 0.24, 1.25, [0, 0.98, 0.15], "#a07a4e", [0, 0, 0], 0.02);
  G.box(1.08, 0.12, 1.34, [0, 1.12, 0.15], "#7a5a48", [0, 0, 0], 0.05);
  for (const z of [-0.2, 0.5]) G.box(1.12, 0.03, 0.04, [0, 1.19, 0.15 + z], "#c8b080");
  // other chests and bundles (his notebooks, two more paintings)
  G.box(0.9, 0.45, 0.55, [0, 1.06, -0.78], "#6a4a30", [0, 0.05, 0], 0.04);
  G.sphere(0.3, [0.35, 1.34, -0.8], "#b8a27a", [1, 0.6, 1]);
  return G.build();
});
const spokeWheel = () => memo("jren-wheel", () => {
  const G = new Geo(), c = "#5a4430";
  G.add(new THREE.TorusGeometry(0.66, 0.05, 6, 28), c);
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI; G.box(1.3, 0.04, 0.04, [0, 0, 0], c, [0, 0, a]); }
  G.cyl(0.11, 0.11, 0.16, [0, 0, 0], c, [Math.PI / 2, 0, 0], 12);
  return G.build();
});

/** ground pose on the road at arc length s: position + yaw (nose along the road) */
const onRoad = (s: number, side = 0): { p: V3; yaw: number } => {
  const { p, t } = roadAt(s), rx = -t[2], rz = t[0];
  const x = p[0] + rx * side, z = p[2] + rz * side;
  return { p: [x, terrainH(x, z), z], yaw: Math.atan2(t[0], t[2]) };
};
export const TravelParty: React.FC<{ s: number; walk: number }> = ({ s, walk }) => {
  const ph = walk * 3.2, mph = walk * 2.4;
  const lead = onRoad(s, 0.6), mule1 = onRoad(s - 2.2, 0), leo = onRoad(s - 5.6, 0), cartMule = onRoad(s - 9.4, 0), cart = onRoad(s - 12.4, 0), pupil2 = onRoad(s - 11.6, 1.6);
  return (
    <>
      <Stand at={lead.p} rot={lead.yaw} head="#e2c09a" body="#7a5a8a" legs="#4a3a30" hat="beret" hatCol="#3a3048" walk={ph} />
      <Mule at={mule1.p} rot={mule1.yaw} walk={mph} pack col="#6e6052" />
      <Mule at={leo.p} rot={leo.yaw} walk={mph + 1.3} col="#857260" />
      <Stand at={[leo.p[0], leo.p[1] + 0.82, leo.p[2]]} rot={leo.yaw} head="#d6c3a6" body="#8a2e2a" legs="#5a2420" hat="beret" hatCol="#7a1f1c" beard sit />
      <Mule at={cartMule.p} rot={cartMule.yaw} walk={mph + 2.1} col="#736454" />
      <group position={cart.p} rotation={[0, cart.yaw, 0]}>
        <mesh geometry={cartGeo()} material={JM().matte} castShadow receiveShadow />
        {[-1, 1].map((sd) => <mesh key={sd} geometry={spokeWheel()} material={JM().matte} position={[sd * 0.78, 0.7, -0.2]} rotation={[walk / 0.7, Math.PI / 2, 0]} castShadow />)}
      </group>
      <Stand at={pupil2.p} rot={pupil2.yaw} head="#c99a6e" body="#3e5a48" legs="#3a3228" hat="cap" hatCol="#5a3a28" walk={ph + 1.7} />
    </>
  );
};
