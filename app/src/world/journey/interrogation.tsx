// Police interrogation room, Paris 1911, at night: wood wainscot, pale green plaster, parquet; a desk with a green-glass
// banker's lamp (the ONLY light: a warm spot pool on the desk, soft spill on the faces), files, inkwell and pen, two
// wooden chairs, a filing cabinet, a coat stand with a bowler, a wall clock, a dark night window. No text anywhere.
//   <InterrogationRoom lamp sway/>   origin = floor centre; desk at INTERRO.desk, chairs at INTERRO.chairs
//   lamp 0..1 (on), sway: the lamp swings a touch (an elbow bumped the desk) - optional drama
import React, { useMemo } from "react";
import * as THREE from "three";
import { useStage } from "../../engine/context";
import { WorldLights } from "../lights";
import { memo, rng, setClock, useCamRange } from "../util";
import { Geo, glowMat, JM, JMOODS, plasterTexture, texMat, TGeo, V3, woodTexture } from "./kit";

export const INTERRO = {
  hx: 2.2, hz: 2.0, h: 3.2,
  desk: [0, 0, -0.35] as V3,          // desk centre on the floor
  deskTop: 0.77,
  lamp: [0.5, 0.77, -0.55] as V3,     // lamp base on the desk
  chairs: [{ at: [0, 0, -1.15] as V3, rot: 0 }, { at: [0.05, 0, 0.55] as V3, rot: Math.PI }],   // inspector (faces +z), suspect (faces -z)
  seats: [[0, 0.47, -1.12] as V3, [0.05, 0.47, 0.52] as V3],                                      // where a seated person's hips go
};

const RM = () => memo("jint-mats", () => ({
  plaster: texMat(plasterTexture("ji-plaster", "#9fac98", 0.07, 31)),
  ceiling: texMat(plasterTexture("ji-ceil", "#cfc8b4", 0.06, 32)),
  wains: texMat(woodTexture("ji-wains", ["#5e3e26", "#6a4630", "#583a24"], 4, 3)),
  floor: texMat(woodTexture("ji-floor", ["#6a4a30", "#5c3e28", "#74533a", "#62452e"], 8, 5), { roughness: 0.7 }),
  window: new THREE.MeshStandardMaterial({ color: "#1a2438", roughness: 0.2, metalness: 0.1, emissive: new THREE.Color("#0c1526"), emissiveIntensity: 1 }),
}));

const roomGeo = () => memo("jint-room", () => {
  const { hx, hz, h } = INTERRO, WH = 1.1;
  const plaster = new TGeo(1.5), wains = new TGeo(1.2), floor = new TGeo(1.6), ceil = new TGeo(1.5);
  // walls: wainscot (0..1.1) + plaster; the window on +x, the door on -x
  const walls: [V3, V3, number][] = [[[0, 0, -hz - 0.1], [2 * hx + 0.4, 0, 0.2], 0], [[0, 0, hz + 0.1], [2 * hx + 0.4, 0, 0.2], 0]];
  for (const [p, s] of walls) { wains.box(s[0], WH, s[2], [p[0], WH / 2, p[2]]); plaster.box(s[0], h - WH, s[2], [p[0], WH + (h - WH) / 2, p[2]]); }
  // +x wall with a window hole (z -0.9..0.3, y 1.0..2.5)
  const wx = hx + 0.1;
  wains.box(0.2, WH, 2 * hz, [wx, WH / 2, 0]);
  plaster.box(0.2, h - WH, hz - 0.9 + 0.0, [wx, WH + (h - WH) / 2, (-hz - 0.9) / 2]);
  plaster.box(0.2, h - WH, hz - 0.3, [wx, WH + (h - WH) / 2, (hz + 0.3) / 2]);
  plaster.box(0.2, h - 2.5, 1.2, [wx, 2.5 + (h - 2.5) / 2, -0.3]);
  plaster.box(0.2, 1.0 - WH > 0 ? 1.0 - WH : 0.01, 1.2, [wx, WH, -0.3]);
  // -x wall with a door hole (z 0.6..1.5, y 0..2.2)
  const dx = -hx - 0.1;
  wains.box(0.2, WH, hz + 0.6, [dx, WH / 2, (-hz + 0.6) / 2]);
  plaster.box(0.2, h - WH, hz + 0.6, [dx, WH + (h - WH) / 2, (-hz + 0.6) / 2]);
  wains.box(0.2, WH, hz - 1.5, [dx, WH / 2, (hz + 1.5) / 2]);
  plaster.box(0.2, h - WH, hz - 1.5, [dx, WH + (h - WH) / 2, (hz + 1.5) / 2]);
  plaster.box(0.2, h - 2.2, 0.9, [dx, 2.2 + (h - 2.2) / 2, 1.05]);
  floor.box(2 * hx + 0.4, 0.2, 2 * hz + 0.4, [0, -0.1, 0]);
  ceil.box(2 * hx + 0.4, 0.2, 2 * hz + 0.4, [0, h + 0.1, 0]);

  const G = new Geo(), wood = "#5a3a24", woodL = "#6e4a30", dark = "#2c2018";
  // dado rail + skirting
  for (const [x, z, w, d] of [[0, -hz + 0.02, 2 * hx, 0.05], [0, hz - 0.02, 2 * hx, 0.05], [hx - 0.02, 0, 0.05, 2 * hz], [-hx + 0.02, 0, 0.05, 2 * hz]] as number[][]) {
    G.box(w, 0.06, d, [x, WH + 0.02, z], "#3e2818");
    G.box(w, 0.14, d, [x, 0.07, z], "#3e2818");
  }
  // window frame (mullions) + sill; door leaf (closed, frosted panel)
  G.box(0.08, 1.56, 0.08, [wx - 0.12, 1.75, -0.92], wood); G.box(0.08, 1.56, 0.08, [wx - 0.12, 1.75, 0.32], wood);
  G.box(0.08, 0.08, 1.3, [wx - 0.12, 2.52, -0.3], wood); G.box(0.06, 1.5, 0.06, [wx - 0.12, 1.75, -0.3], wood);
  G.box(0.06, 0.06, 1.3, [wx - 0.12, 1.95, -0.3], wood); G.box(0.22, 0.05, 1.4, [wx - 0.16, 0.98, -0.3], woodL);
  G.box(0.06, 2.2, 0.92, [dx + 0.12, 1.1, 1.05], "#4e3220", [0, 0, 0], 0.01);
  G.box(0.02, 0.8, 0.6, [dx + 0.155, 1.55, 1.05], "#b8b8a8");
  G.sphere(0.035, [dx + 0.18, 1.0, 0.68], "#b08a40");
  // desk: top, two drawer pedestals, modesty panel, drawer pulls
  const D = INTERRO.desk, T = INTERRO.deskTop;
  G.box(1.6, 0.05, 0.85, [D[0], T - 0.025, D[2]], woodL, [0, 0, 0], 0.012);
  for (const sx of [-1, 1]) {
    G.box(0.42, T - 0.05, 0.75, [D[0] + sx * 0.57, (T - 0.05) / 2, D[2]], wood, [0, 0, 0], 0.01);
    for (let i = 0; i < 3; i++) {
      G.box(0.36, 0.18, 0.02, [D[0] + sx * 0.57, 0.13 + i * 0.22, D[2] - 0.38], woodL, [0, 0, 0], 0.005);
      G.box(0.08, 0.015, 0.02, [D[0] + sx * 0.57, 0.15 + i * 0.22, D[2] - 0.4], "#b08a40");
    }
  }
  G.box(0.72, 0.55, 0.03, [D[0], T - 0.33, D[2] + 0.32], wood);
  // on the desk: blotter, files, loose papers, inkwell + pen, a photo card
  G.box(0.6, 0.008, 0.42, [D[0] - 0.12, T + 0.004, D[2] - 0.05], "#3c4a3a");
  G.box(0.32, 0.03, 0.24, [D[0] - 0.55, T + 0.015, D[2] - 0.15], "#c8b48c", [0, 0.2, 0], 0.004);
  G.box(0.31, 0.02, 0.23, [D[0] - 0.56, T + 0.04, D[2] - 0.14], "#b8a07a", [0, 0.12, 0], 0.004);
  const r = rng(4);
  for (let i = 0; i < 4; i++) G.box(0.21, 0.002, 0.29, [D[0] - 0.15 + r() * 0.25, T + 0.01 + i * 0.002, D[2] - 0.05 + r() * 0.12], "#ece4d2", [0, (r() - 0.5) * 0.6, 0]);
  G.lathe([[0, 0], [0.04, 0], [0.045, 0.02], [0.03, 0.05], [0.012, 0.06], [0.014, 0.07], [0, 0.07]], [D[0] + 0.2, T, D[2] + 0.12], "#2a3a48");
  G.tube([[D[0] + 0.2, T + 0.065, D[2] + 0.12], [D[0] + 0.12, T + 0.15, D[2] + 0.06]], 0.005, "#1a1a1a", 5);
  // chairs
  for (const c of INTERRO.chairs) {
    const cg = chairGeo(), m = new THREE.Matrix4().makeRotationY(c.rot).setPosition(...c.at);
    const k = cg.clone().applyMatrix4(m);
    G.gs.push(k);
  }
  // filing cabinet (back wall), coat stand with coat + bowler, wall clock, framed map
  G.box(0.55, 1.35, 0.5, [-1.5, 0.675, -hz + 0.27], wood, [0, 0, 0], 0.015);
  for (let i = 0; i < 4; i++) { G.box(0.48, 0.28, 0.02, [-1.5, 0.2 + i * 0.32, -hz + 0.53], woodL, [0, 0, 0], 0.005); G.box(0.1, 0.02, 0.02, [-1.5, 0.27 + i * 0.32, -hz + 0.55], "#b08a40"); }
  G.cyl(0.02, 0.025, 1.8, [-1.75, 0.9, 1.6], dark, [0, 0, 0], 8);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; G.box(0.3, 0.03, 0.04, [-1.75 + Math.cos(a) * 0.13, 0.03, 1.6 + Math.sin(a) * 0.13], dark, [0, -a, 0]); }
  G.sphere(0.2, [-1.75, 1.35, 1.6], "#3a3430", [1, 1.6, 0.8]);
  G.cyl(0.13, 0.13, 0.1, [-1.75, 1.88, 1.6], "#1e1c1a", [0, 0, 0], 16);
  G.sphere(0.13, [-1.75, 1.93, 1.6], "#1e1c1a", [1, 0.7, 1]);
  G.cyl(0.2, 0.2, 0.012, [-1.75, 1.83, 1.6], "#1e1c1a", [0, 0, 0], 18);
  G.cyl(0.19, 0.19, 0.05, [0.9, 2.45, -hz + 0.03], "#3a2818", [Math.PI / 2, 0, 0], 24);
  G.cyl(0.165, 0.165, 0.02, [0.9, 2.45, -hz + 0.06], "#e8e0cc", [Math.PI / 2, 0, 0], 24);
  G.box(0.012, 0.11, 0.008, [0.9, 2.49, -hz + 0.075], "#1a1a1a", [0, 0, -0.5]);
  G.box(0.01, 0.14, 0.008, [0.9, 2.45, -hz + 0.075], "#1a1a1a", [0, 0, 2.1]);
  G.box(0.9, 0.65, 0.03, [-0.4, 2.1, -hz + 0.02], "#3a2818");
  G.box(0.82, 0.57, 0.01, [-0.4, 2.1, -hz + 0.04], "#c9bc98");
  return { plaster: plaster.build(), wains: wains.build(), floor: floor.build(), ceil: ceil.build(), props: G.build() };
});
/** a wooden office chair (seat 0.46 m), front = +z */
const chairGeo = () => memo("jint-chair", () => {
  const G = new Geo(), w = "#5e3e28";
  for (const x of [-0.2, 0.2]) for (const z of [-0.19, 0.19]) G.cyl(0.022, 0.02, 0.46, [x, 0.23, z], w, [0, 0, 0], 8);
  G.box(0.46, 0.04, 0.44, [0, 0.47, 0], "#6a4630", [0, 0, 0], 0.012);
  for (const x of [-0.2, 0.2]) G.cyl(0.02, 0.02, 0.48, [x, 0.72, -0.2], w, [-0.08, 0, 0], 8);
  G.box(0.44, 0.12, 0.03, [0, 0.9, -0.22], "#6a4630", [-0.08, 0, 0], 0.01);
  G.box(0.44, 0.05, 0.025, [0, 0.66, -0.21], "#6a4630", [-0.08, 0, 0], 0.01);
  return G.build();
});

/** the banker's lamp: brass base + stem, green glass shade (glows a little), bulb under it */
const lampParts = () => memo("jint-lamp", () => {
  const base = new Geo(), shade = new Geo();
  base.lathe([[0, 0], [0.085, 0], [0.09, 0.012], [0.06, 0.03], [0.015, 0.04], [0, 0.04]], [0, 0, 0], "#b89048");
  base.cyl(0.008, 0.008, 0.3, [0, 0.18, 0], "#b89048", [0, 0, 0], 8);
  base.box(0.24, 0.012, 0.012, [0, 0.33, 0], "#b89048");
  // shade: half cylinder (open below), axis along x
  const s = new THREE.CylinderGeometry(0.075, 0.075, 0.27, 20, 1, false, -Math.PI / 2, Math.PI);
  s.rotateZ(Math.PI / 2);
  shade.add(s, "#ffffff", [0, 0.36, 0]);
  return { base: base.build(), shade: shade.build() };
});
export const InterrogationRoom: React.FC<{ lamp?: number; sway?: number }> = ({ lamp = 1, sway = 0 }) => {
  const st = useStage();
  useCamRange(0.03, 60);
  setClock(st.f, 0, 0);
  const g = roomGeo(), M = RM(), P = lampParts();
  const shadeMat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#1f6a3a", roughness: 0.25, metalness: 0.1, emissive: new THREE.Color("#2a8a48"), emissiveIntensity: 0.6, side: THREE.DoubleSide }), []);
  const bulb = useMemo(() => glowMat("#fff0cc", 4), []);
  const spot = useMemo(() => {
    const l = new THREE.SpotLight("#ffd8a0", 1, 0, 1.05, 0.75, 2);
    l.castShadow = true; l.shadow.mapSize.set(2048, 2048); l.shadow.bias = -0.0015; l.shadow.normalBias = 0.015; l.shadow.radius = 5;
    l.shadow.camera.near = 0.05; l.shadow.camera.far = 12;
    return l;
  }, []);
  const spill = useMemo(() => {
    const l = new THREE.PointLight("#ffcf90", 1, 0, 2);
    l.castShadow = false;
    return l;
  }, []);
  const L = INTERRO.lamp, k = Math.max(0, Math.min(1, lamp));
  const sw = sway * Math.sin(st.f * 0.35) * 0.04;
  const head: V3 = [L[0], L[1] + 0.33, L[2]];
  spot.intensity = 9 * k;
  spot.position.set(head[0], head[1], head[2]);
  spot.target.position.set(head[0] - 0.25 + sw, 0, head[2] + 0.55); spot.target.updateMatrixWorld();
  spill.intensity = 2.4 * k; spill.position.set(head[0] - 0.1, head[1] + 0.12, head[2] + 0.1);
  shadeMat.emissiveIntensity = 0.15 + 0.55 * k;
  (bulb.color as THREE.Color).set("#fff0cc").multiplyScalar(0.3 + 4 * k);
  return (
    <>
      <WorldLights mood={JMOODS.lamp} target={[0, 1, 0]} shadowSize={4} shadowMap={1024} shadows={false} />
      <mesh geometry={g.plaster} material={M.plaster} castShadow receiveShadow />
      <mesh geometry={g.wains} material={M.wains} castShadow receiveShadow />
      <mesh geometry={g.floor} material={M.floor} receiveShadow />
      <mesh geometry={g.ceil} material={M.ceiling} receiveShadow />
      <mesh geometry={g.props} material={JM().satin} castShadow receiveShadow />
      <mesh material={M.window} position={[INTERRO.hx + 0.15, 1.75, -0.3]} rotation={[0, -Math.PI / 2, 0]}><planeGeometry args={[1.3, 1.6]} /></mesh>
      <group position={L} rotation={[0, 0.5, sw * 2]}>
        <mesh geometry={P.base} material={JM().brass} castShadow receiveShadow />
        <mesh geometry={P.shade} material={shadeMat} castShadow />
        <mesh material={bulb} position={[0, 0.335, 0]}><sphereGeometry args={[0.022, 12, 8]} /></mesh>
      </group>
      <primitive object={spot} dispose={null} />
      <primitive object={spot.target} dispose={null} />
      <primitive object={spill} dispose={null} />
    </>
  );
};
