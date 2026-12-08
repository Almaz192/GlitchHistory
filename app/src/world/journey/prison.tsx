// Prison 1911-1914 (Paris): a heavy iron cell door, a vaulted whitewashed corridor, and a cell whose door opens into
// daylight (the release). Light sources are always in frame: the barred window at the corridor end, caged wall lamps,
// the cell's small high window, and the sunlit courtyard beyond the open cell door.
//   <PrisonDoor open peep shake/>          door + frame; origin = bottom centre of the opening, corridor side = +z,
//                                          hinge on the -x side; open 0..1 swings it toward +z (~100 deg)
//   <PrisonCorridor door peep lamps/>      corridor along -z (x -1.4..1.4, z +1.5..-15); hero door on the left wall
//                                          (PRISON.heroDoor), a dark cell behind it; lights + fog included
//   <PrisonCell open dust/>                the cell (x -1.3..1.3, z -1.9..1.9); its door (PRISON.cellDoor) opens toward
//                                          +z into a passage and a sunlit courtyard: sun, light shaft, dust, bounce
import React, { useMemo } from "react";
import * as THREE from "three";
import { useStage } from "../../engine/context";
import { WorldLights } from "../lights";
import { MoodArg, moodOf } from "../moods";
import { Sky } from "../sky";
import { clamp, memo, NOISE_GLSL, rng, setClock, useCamRange } from "../util";
import { blockTexture, Geo, glowMat, JM, JMOODS, paintTex, plasterTexture, texMat, TGeo, V3 } from "./kit";

export const DOOR_W = 0.9, DOOR_H = 1.95;
const OPEN_W = 1.0, OPEN_H = 2.05;

// ================================================================ materials
const PM = () => memo("jprison-mats", () => ({
  white: texMat(plasterTexture("jp-white", "#d6cebd", 0.08, 11)),
  whiteVault: texMat(plasterTexture("jp-white", "#d6cebd", 0.08, 11), { side: THREE.DoubleSide }),
  dado: texMat(plasterTexture("jp-dado", "#55625a", 0.07, 12)),
  flags: texMat(blockTexture("jp-flags", { cols: 3, rows: 3, mortar: "#4f4a42", pal: ["#8d877b", "#958e81", "#827c70", "#9a9384"], gap: 0.05, noise: 0.08 })),
  court: texMat(blockTexture("jp-court", { cols: 4, rows: 4, mortar: "#a0907a", pal: ["#d8c8aa", "#ccbb9c", "#e0d2b6"], gap: 0.04, noise: 0.06, seed: 9 })),
  stone: texMat(blockTexture("jp-stone", { cols: 3, rows: 6, mortar: "#9a8a72", pal: ["#d8c6a4", "#cdb996", "#e2d2b0", "#c8b28e"], gap: 0.05, noise: 0.06, seed: 4 })),
}));

// ================================================================ the door
const doorGeo = () => memo("jprison-door", () => {
  const G = new Geo(), iron = "#3c4046", dark = "#2a2d31", W = DOOR_W, H = DOOR_H, T = 0.09;
  G.box(W, H, T, [W / 2, H / 2, 0], iron, [0, 0, 0], 0.015);
  for (const s of [1, -1]) {
    const z = s * (T / 2 + 0.012);
    // raised border
    G.box(W - 0.04, 0.07, 0.025, [W / 2, H - 0.06, z], iron); G.box(W - 0.04, 0.07, 0.025, [W / 2, 0.06, z], iron);
    G.box(0.07, H - 0.1, 0.025, [0.06, H / 2, z], iron); G.box(0.07, H - 0.1, 0.025, [W - 0.06, H / 2, z], iron);
  }
  // corridor side: straps with rivets, strap hinges, hatch, lock, peephole tube
  const zf = T / 2 + 0.02;
  for (const y of [0.38, 1.02, 1.66]) {
    G.box(W - 0.1, 0.1, 0.03, [W / 2, y, zf], dark);
    for (let x = 0.09; x < W - 0.05; x += 0.105) G.sphere(0.014, [x, y, zf + 0.018], "#4a4e54", 1, [8, 6]);
  }
  for (const y of [0.28, 1.72]) {
    G.box(0.62, 0.075, 0.025, [0.31, y, zf + 0.004], dark);
    G.cyl(0.03, 0.03, 0.2, [-0.005, y, zf - 0.02], dark, [0, 0, 0], 10);
  }
  for (let x = 0.09; x < W - 0.05; x += 0.105) for (const y of [0.06, H - 0.06]) G.sphere(0.012, [x, y, zf], "#4a4e54", 1, [8, 6]);
  G.box(0.38, 0.2, 0.035, [W / 2, 1.22, zf], "#33373c");                       // food hatch
  G.box(0.1, 0.025, 0.03, [W / 2, 1.22, zf + 0.03], "#55595e");
  G.box(0.17, 0.27, 0.07, [W - 0.13, 0.98, zf + 0.02], "#2e3135", [0, 0, 0], 0.01);  // lock box
  G.box(0.022, 0.05, 0.01, [W - 0.13, 0.95, zf + 0.06], "#0c0c0e");                 // keyhole
  G.add(new THREE.TorusGeometry(0.045, 0.009, 6, 16), "#5a5e64", [W - 0.13, 0.86, zf + 0.07]);
  G.cyl(0.042, 0.042, 0.03, [W / 2, 1.5, zf + 0.005], "#1a1b1d", [Math.PI / 2, 0, 0], 16);   // peephole ring
  // cell side: lock box
  G.box(0.17, 0.27, 0.06, [W - 0.13, 0.98, -zf - 0.015], "#2e3135", [0, 0, 0], 0.01);
  return G.build();
});
const peepCoverGeo = () => memo("jprison-peep", () => {
  const G = new Geo();
  G.cyl(0.055, 0.055, 0.008, [0, -0.07, 0], "#4a4e54", [Math.PI / 2, 0, 0], 18);
  G.box(0.012, 0.07, 0.008, [0, -0.035, 0], "#4a4e54");
  G.sphere(0.012, [0, 0, 0], "#5a5e64", 1, [8, 6]);
  return G.build();
});
const frameGeo = () => memo("jprison-frame", () => {
  const G = new Geo(), c = "#2f3236", w = OPEN_W, h = OPEN_H;
  G.box(0.07, h, 0.42, [-w / 2 - 0.02, h / 2, -0.1], c);
  G.box(0.07, h, 0.42, [w / 2 + 0.02, h / 2, -0.1], c);
  G.box(w + 0.18, 0.09, 0.42, [0, h + 0.03, -0.1], c);
  G.box(w + 0.04, 0.03, 0.4, [0, 0.015, -0.1], "#3a3d42");
  // a blank number plate (no text)
  G.box(0.2, 0.13, 0.015, [0, h + 0.22, 0.12], "#c9c1ae", [0, 0, 0], 0.01);
  return G.build();
});

export type PrisonDoorProps = { at?: V3; rotY?: number; open?: number; peep?: number; shake?: number; frame?: boolean };
/** the iron cell door in its frame. shake: a slam / knock jolt (-1..1, e.g. knockAt()) */
export const PrisonDoor: React.FC<PrisonDoorProps> = ({ at = [0, 0, 0], rotY = 0, open = 0, peep = 0, shake = 0, frame = true }) => {
  const M = JM();
  const ang = -clamp(open) * 1.75 + shake * 0.012;
  return (
    <group position={at} rotation={[0, rotY, 0]}>
      {frame ? <mesh geometry={frameGeo()} material={M.iron} castShadow receiveShadow /> : null}
      <group position={[-DOOR_W / 2, 0.02, 0.02]} rotation={[0, ang, 0]}>
        <mesh geometry={doorGeo()} material={M.iron} castShadow receiveShadow />
        <group position={[DOOR_W / 2, 1.57, 0.09 / 2 + 0.03]} rotation={[0, 0, clamp(peep) * 1.6]}>
          <mesh geometry={peepCoverGeo()} material={M.iron} castShadow />
        </group>
      </group>
    </group>
  );
};

// ================================================================ wall lamp (caged bulb) - a light source in frame
const lampGeo = () => memo("jprison-lamp", () => {
  const G = new Geo(), c = "#2a2c30";
  G.cyl(0.08, 0.08, 0.03, [0, 0, 0.015], c, [Math.PI / 2, 0, 0], 16);
  G.box(0.03, 0.03, 0.16, [0, 0, 0.09], c);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2, pts: V3[] = [];
    for (let k = 0; k <= 6; k++) { const t = (k / 6) * Math.PI; pts.push([Math.cos(a) * Math.sin(t) * 0.085, -0.02 - (1 - Math.cos(t)) * 0.08, 0.2 + Math.sin(a) * Math.sin(t) * 0.085]); }
    G.tube(pts, 0.004, c, 4);
  }
  G.cyl(0.05, 0.04, 0.04, [0, -0.01, 0.2], c, [0, 0, 0], 12);
  return G.build();
});
export const CagedLamp: React.FC<{ at: V3; rotY?: number; on?: number; shadows?: boolean; power?: number }> = ({ at, rotY = 0, on = 1, shadows = false, power = 1 }) => {
  const st = useStage();
  const bulb = useMemo(() => glowMat("#ffc77a", 3.2), []);
  const pl = useMemo(() => {
    const l = new THREE.PointLight("#ffbf78", 1, 0, 2);
    l.shadow.mapSize.set(512, 512); l.shadow.bias = -0.003; l.shadow.normalBias = 0.02; l.shadow.radius = 4;
    l.shadow.camera.near = 0.1; l.shadow.camera.far = 20;
    return l;
  }, []);
  const fl = 0.97 + 0.03 * Math.sin(st.f * 0.9) * Math.sin(st.f * 0.37);
  pl.intensity = 8 * on * fl * power;
  pl.castShadow = shadows;
  (bulb.color as THREE.Color).set("#ffc77a").multiplyScalar(0.4 + 2.9 * on * fl);
  return (
    <group position={at} rotation={[0, rotY, 0]}>
      <mesh geometry={lampGeo()} material={JM().iron} castShadow={false} />
      <mesh material={bulb} position={[0, -0.075, 0.2]}><sphereGeometry args={[0.045, 16, 12]} /></mesh>
      <group position={[0, -0.12, 0.26]}><primitive object={pl} dispose={null} /></group>
    </group>
  );
};

// ================================================================ barred window with daylight behind
const barsGeo = (w: number, h: number) => memo(`jprison-bars-${w}-${h}`, () => {
  const G = new Geo(), c = "#26282b", n = Math.max(3, Math.round(w / 0.16));
  for (let i = 1; i < n; i++) G.cyl(0.016, 0.016, h, [-w / 2 + (i / n) * w, 0, 0], c, [0, 0, 0], 8);
  for (const y of [-h * 0.22, h * 0.22]) G.box(w, 0.03, 0.04, [0, y, 0], c);
  return G.build();
});
const BarredWindow: React.FC<{ at: V3; w: number; h: number; rotY?: number; glow?: string; k?: number }> = ({ at, w, h, rotY = 0, glow = "#dfe8ff", k = 2.2 }) => {
  const sky = useMemo(() => glowMat(glow, k), [glow, k]);
  return (
    <group position={at} rotation={[0, rotY, 0]}>
      <mesh material={sky} position={[0, 0, -0.18]}><planeGeometry args={[w + 0.1, h + 0.1]} /></mesh>
      <mesh geometry={barsGeo(w, h)} material={JM().iron} castShadow />
    </group>
  );
};

// ================================================================ the corridor
export const PRISON = {
  len: 16, halfW: 1.4, wallH: 2.7,
  doors: [-2.4, -6.0, -9.6, -13.2],    // z of the cell doors on the left wall (x = -1.4), facing +x
  hero: 1,                              // the animated one
  heroDoor: [-1.4, 0, -6.0] as V3,      // its opening (bottom centre, on the wall plane)
  lamps: [[1.36, 2.35, -3.9], [1.36, 2.35, -10.8]] as V3[],
  cellDoor: [0.35, 0, 1.9] as V3,       // PrisonCell: the door opening (bottom centre) in the front wall
};
/** a straight wall along z (x = const) from z0 to z1 with door openings (z centres), split dado / whitewash */
function wallAlongZ(lower: TGeo, upper: TGeo, x: number, z0: number, z1: number, h: number, thick: number, openings: number[]) {
  const pieces: [number, number][] = [];
  let a = Math.min(z0, z1);
  for (const oz of [...openings].sort((p, q) => p - q)) { pieces.push([a, oz - OPEN_W / 2]); a = oz + OPEN_W / 2; }
  pieces.push([a, Math.max(z0, z1)]);
  const DADO = 1.25;
  for (const [p, q] of pieces) {
    if (q - p < 1e-3) continue;
    lower.box(thick, DADO, q - p, [x, DADO / 2, (p + q) / 2]);
    upper.box(thick, h - DADO, q - p, [x, DADO + (h - DADO) / 2, (p + q) / 2]);
  }
  for (const oz of openings) upper.box(thick, h - OPEN_H, OPEN_W, [x, OPEN_H + (h - OPEN_H) / 2, oz]);
}
/** end wall across x with an arched top (vault) and an optional window hole */
function endWall(r: number, h: number, thick: number, hole?: { y: number; w: number; h: number }) {
  const s = new THREE.Shape();
  s.moveTo(-r, 0); s.lineTo(r, 0); s.lineTo(r, h);
  s.absarc(0, h, r, 0, Math.PI, false);
  s.lineTo(-r, 0);
  if (hole) {
    const p = new THREE.Path();
    p.moveTo(-hole.w / 2, hole.y); p.lineTo(hole.w / 2, hole.y); p.lineTo(hole.w / 2, hole.y + hole.h - hole.w / 2);
    p.absarc(0, hole.y + hole.h - hole.w / 2, hole.w / 2, 0, Math.PI, false);
    p.lineTo(-hole.w / 2, hole.y);
    s.holes.push(p);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false, curveSegments: 20 });
  g.translate(0, 0, -thick / 2);
  return g;
}
const corridorGeo = () => memo("jprison-corridor", () => {
  const P = PRISON, hw = P.halfW, L = P.len, z0 = 1.5, z1 = z0 - L, h = P.wallH, R = hw;
  const lower = new TGeo(1.6), upper = new TGeo(1.6), floor = new TGeo(1.2), vault = new TGeo(1.6);
  wallAlongZ(lower, upper, -hw - 0.2, z0, z1, h, 0.4, P.doors);
  wallAlongZ(lower, upper, hw + 0.2, z0, z1, h, 0.4, []);
  floor.box(2 * hw + 0.8, 0.2, L, [0, -0.1, (z0 + z1) / 2]);
  const vg = new THREE.CylinderGeometry(R, R, L, 28, 1, true, Math.PI / 2, Math.PI);
  vg.rotateX(Math.PI / 2);
  vault.add(vg, [0, h, (z0 + z1) / 2]);
  upper.add(endWall(hw + 0.4, h, 0.4, { y: 1.7, w: 0.95, h: 1.7 }), [0, 0, z1 - 0.2]);
  upper.add(endWall(hw + 0.4, h, 0.4), [0, 0, z0 + 0.2]);
  // the dark cell behind the hero door
  const cz = P.doors[P.hero], cx0 = -hw - 0.4, cell = new TGeo(1.6);
  cell.box(3.2, 0.2, 3.0, [cx0 - 1.6, -0.1, cz]);
  cell.box(0.3, 3.0, 3.0, [cx0 - 3.2, 1.5, cz]);
  cell.box(3.2, 3.0, 0.3, [cx0 - 1.6, 1.5, cz - 1.5]); cell.box(3.2, 3.0, 0.3, [cx0 - 1.6, 1.5, cz + 1.5]);
  cell.box(3.2, 0.3, 3.0, [cx0 - 1.6, 3.0, cz]);
  // pipes + a bench on the right wall
  const G = new Geo();
  G.tube([[hw - 0.07, 2.52, z0], [hw - 0.07, 2.52, z1]], 0.035, "#3a3c40", 8);
  for (let z = z0 - 1; z > z1; z -= 2.2) G.box(0.08, 0.05, 0.05, [hw - 0.03, 2.52, z], "#2a2c30");
  G.box(0.4, 0.06, 1.8, [hw - 0.22, 0.46, -7.6], "#6a5038", [0, 0, 0], 0.02);
  for (const z of [-6.9, -8.3]) G.box(0.3, 0.44, 0.06, [hw - 0.22, 0.22, z], "#4a3828");
  // a cot silhouette in the dark cell
  G.box(0.8, 0.08, 1.9, [cx0 - 2.6, 0.45, cz], "#5a5a58", [0, 0, 0], 0.03);
  G.box(0.75, 0.1, 1.85, [cx0 - 2.6, 0.54, cz], "#6f6a60", [0, 0, 0], 0.04);
  return { lower: lower.build(), upper: upper.build(), floor: floor.build(), vault: vault.build(), cell: cell.build(), props: G.build() };
});

export type PrisonCorridorProps = { door?: number; peep?: number; shake?: number; lamps?: number; mood?: MoodArg };
export const PrisonCorridor: React.FC<PrisonCorridorProps> = ({ door = 0, peep = 0, shake = 0, lamps = 1, mood = JMOODS.corridor }) => {
  const st = useStage();
  useCamRange(0.05, 120);
  setClock(st.f, 0, 0);
  const g = corridorGeo(), M = PM();
  const m = moodOf(mood), P = PRISON;
  return (
    <>
      <WorldLights mood={m} target={[0, 1.4, -7]} shadowSize={10} shadowMap={2048} />
      <mesh geometry={g.lower} material={M.dado} castShadow receiveShadow />
      <mesh geometry={g.upper} material={M.white} castShadow receiveShadow />
      <mesh geometry={g.vault} material={M.whiteVault} receiveShadow />
      <mesh geometry={g.floor} material={M.flags} receiveShadow />
      <mesh geometry={g.cell} material={M.dado} receiveShadow />
      <mesh geometry={g.props} material={JM().matte} castShadow receiveShadow />
      {P.doors.map((z, i) => (
        <PrisonDoor key={i} at={[-P.halfW, 0, z]} rotY={Math.PI / 2} open={i === P.hero ? door : 0} peep={i === P.hero ? peep : 0} shake={i === P.hero ? shake : 0} />
      ))}
      <BarredWindow at={[0, 1.7 + 0.85, 1.5 - P.len - 0.05]} w={0.95} h={1.7} />
      {P.lamps.map((p, i) => <CagedLamp key={i} at={p} rotY={-Math.PI / 2} on={lamps} shadows={i === 0} />)}
    </>
  );
};

// ================================================================ the cell (release)
const CELL = { hx: 1.3, hz: 1.9, h: 2.4, R: 1.3 };
const tallyTex = () => paintTex("jp-tally", 512, 256, (g, W, H) => {
  g.clearRect(0, 0, W, H);
  const r = rng(21);
  g.strokeStyle = "rgba(40,36,32,0.75)"; g.lineCap = "round";
  // scratched day counts in groups of five (about seven months' worth would not fit; a wall-full suggests it)
  let x = 14, y = 26;
  for (let grp = 0; grp < 30; grp++) {
    for (let k = 0; k < 4; k++) { g.lineWidth = 2 + r(); g.beginPath(); g.moveTo(x + k * 9 + (r() - 0.5) * 2, y); g.lineTo(x + k * 9 + (r() - 0.5) * 3, y + 34); g.stroke(); }
    g.lineWidth = 2; g.beginPath(); g.moveTo(x - 4, y + 28); g.lineTo(x + 32, y + 6); g.stroke();
    x += 56; if (x > W - 50) { x = 14 + r() * 8; y += 52; }
  }
}, true);
const cellGeo = () => memo("jprison-cell", () => {
  const { hx, hz, h, R } = CELL, D = PRISON.cellDoor, lower = new TGeo(1.6), upper = new TGeo(1.6), floor = new TGeo(1.2), vault = new TGeo(1.6);
  // side walls (along z)
  wallAlongZ(lower, upper, -hx - 0.2, -hz, hz, h, 0.4, []);
  wallAlongZ(lower, upper, hx + 0.2, -hz, hz, h, 0.4, []);
  // back wall with a small high window, front wall with the door opening (built as a wall along x)
  upper.add(endWall(hx + 0.4, h, 0.4, { y: 2.05, w: 0.5, h: 0.62 }), [0, 0, -hz - 0.2]);
  // front wall in pieces around the door opening (left, right, lintel, arch top)
  const dl = D[0] - OPEN_W / 2, dr = D[0] + OPEN_W / 2;
  lower.box(dl + hx + 0.4, 1.25, 0.4, [(-hx - 0.4 + dl) / 2, 0.625, hz + 0.2]);
  upper.box(dl + hx + 0.4, h - 1.25, 0.4, [(-hx - 0.4 + dl) / 2, 1.25 + (h - 1.25) / 2, hz + 0.2]);
  lower.box(hx + 0.4 - dr, 1.25, 0.4, [(hx + 0.4 + dr) / 2, 0.625, hz + 0.2]);
  upper.box(hx + 0.4 - dr, h - 1.25, 0.4, [(hx + 0.4 + dr) / 2, 1.25 + (h - 1.25) / 2, hz + 0.2]);
  upper.box(OPEN_W, h - OPEN_H, 0.4, [D[0], OPEN_H + (h - OPEN_H) / 2, hz + 0.2]);
  const s = new THREE.Shape(); s.moveTo(-R - 0.4, 0); s.lineTo(R + 0.4, 0); s.absarc(0, 0, R + 0.4, 0, Math.PI, false);
  const arch = new THREE.ExtrudeGeometry(s, { depth: 0.4, bevelEnabled: false, curveSegments: 20 }); arch.translate(0, 0, -0.2);
  upper.add(arch, [0, h, hz + 0.2]);
  floor.box(2 * hx + 0.8, 0.2, 2 * hz + 0.8, [0, -0.1, 0]);
  const vg = new THREE.CylinderGeometry(R, R, 2 * hz, 24, 1, true, Math.PI / 2, Math.PI); vg.rotateX(Math.PI / 2);
  vault.add(vg, [0, h, 0]);
  // passage beyond the door (z 2.1 .. 5.4), then the courtyard
  const pz0 = hz + 0.4, pz1 = 5.4, pw = 0.95, ph = 2.7, pass = new TGeo(1.6);
  pass.box(0.3, ph, pz1 - pz0, [D[0] - pw - 0.15, ph / 2, (pz0 + pz1) / 2]);
  pass.box(0.3, ph, pz1 - pz0, [D[0] + pw + 0.15, ph / 2, (pz0 + pz1) / 2]);
  pass.box(2 * pw + 0.6, 0.3, pz1 - pz0, [D[0], ph + 0.15, (pz0 + pz1) / 2]);
  floor.box(2 * pw, 0.2, pz1 - pz0, [D[0], -0.1, (pz0 + pz1) / 2]);
  // outer wall with a big round-arched gateway (the light)
  const gate = new THREE.Shape(); gate.moveTo(-6, 0); gate.lineTo(6, 0); gate.lineTo(6, 6); gate.lineTo(-6, 6); gate.lineTo(-6, 0);
  const gh = new THREE.Path(); gh.moveTo(-0.9, 0); gh.lineTo(0.9, 0); gh.lineTo(0.9, 1.9); gh.absarc(0, 1.9, 0.9, 0, Math.PI, false); gh.lineTo(-0.9, 0); gate.holes.push(gh);
  const gg = new THREE.ExtrudeGeometry(gate, { depth: 0.5, bevelEnabled: false, curveSegments: 20 }); gg.translate(0, 0, -0.25);
  const outer = new TGeo(1.2); outer.add(gg, [D[0], 0, pz1 + 0.25]);
  // courtyard: ground + a sunlit wall far side + low buildings
  const court = new TGeo(2.4);
  court.box(40, 0.2, 30, [D[0], -0.1, pz1 + 15]);
  const far = new TGeo(1.2);
  far.box(40, 2.4, 0.6, [D[0], 1.2, pz1 + 34]); far.box(0.6, 5, 24, [D[0] - 12, 2.5, pz1 + 13]); far.box(0.6, 5, 24, [D[0] + 12, 2.5, pz1 + 13]);
  // furniture: cot, stool, bucket, shelf + cup
  const G = new Geo(), iron = "#34373b";
  const cx = -hx + 0.42;
  for (const z of [-1.7, -0.1]) for (const x of [cx - 0.36, cx + 0.36]) G.cyl(0.02, 0.02, 0.44, [x, 0.22, z], iron, [0, 0, 0], 8);
  G.box(0.8, 0.05, 1.7, [cx, 0.44, -0.9], "#6e5a42", [0, 0, 0], 0.01);
  G.box(0.74, 0.08, 1.62, [cx, 0.5, -0.9], "#8a8576", [0, 0, 0], 0.035);
  G.box(0.76, 0.12, 0.55, [cx, 0.59, -0.25], "#4a5466", [0, 0, 0], 0.05);
  G.box(0.5, 0.1, 0.3, [cx, 0.6, -1.55], "#c9c2b0", [0, 0, 0], 0.045);
  G.cyl(0.17, 0.15, 0.04, [0.75, 0.45, -1.1], "#7a5c3c", [0, 0, 0], 14);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; G.cyl(0.018, 0.022, 0.44, [0.75 + Math.cos(a) * 0.11, 0.22, -1.1 + Math.sin(a) * 0.11], "#6a4e32", [Math.cos(a) * 0.12, 0, -Math.sin(a) * 0.12], 6); }
  G.lathe([[0, 0], [0.13, 0], [0.15, 0.28], [0.155, 0.3], [0.14, 0.3], [0.13, 0.03], [0, 0.03]], [1.0, 0, -1.6], "#8a8c8a");
  G.box(0.6, 0.04, 0.22, [hx - 0.31, 1.55, -1.2], "#6e5a42");
  G.lathe([[0, 0], [0.045, 0], [0.05, 0.1], [0.044, 0.1], [0.04, 0.01], [0, 0.01]], [hx - 0.4, 1.57, -1.2], "#9a9c9a");
  return {
    lower: lower.build(), upper: upper.build(), floor: floor.build(), vault: vault.build(), pass: pass.build(),
    outer: outer.build(), court: court.build(), far: far.build(), props: G.build(),
  };
});

// light shaft through the doorway (additive, soft edges, fades with depth) + dust motes
const shaftMat = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
  uniforms: { uO: { value: new THREE.Vector3() }, uR: { value: new THREE.Vector3() }, uU: { value: new THREE.Vector3() }, uD: { value: new THREE.Vector3() }, uI: { value: 0 }, uTime: { value: 0 } },
  vertexShader: `uniform vec3 uO, uR, uU, uD; varying vec3 vB;
    void main(){ vB = position + 0.5; vec3 p = uO + uR * vB.x + uU * vB.y + uD * vB.z; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
  fragmentShader: `uniform float uI, uTime; varying vec3 vB; ${NOISE_GLSL}
    void main(){
      float e = smoothstep(0.0, 0.18, vB.x) * smoothstep(1.0, 0.82, vB.x) * smoothstep(0.0, 0.12, vB.y) * smoothstep(1.0, 0.85, vB.y);
      float n = ghNoise(vec2(vB.x * 4.0 + uTime * 0.05, vB.z * 3.0 - uTime * 0.03)) * 0.25 + 0.85;
      float a = uI * e * pow(1.0 - vB.z, 1.4) * n * 0.42;
      gl_FragColor = vec4(vec3(1.0, 0.9, 0.72) * a, 1.0);
    }`,
});
const dustMat = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  uniforms: { uTime: { value: 0 }, uPx: { value: 1 }, uI: { value: 0 }, uO: { value: new THREE.Vector3() }, uR: { value: new THREE.Vector3() }, uU: { value: new THREE.Vector3() }, uD: { value: new THREE.Vector3() } },
  vertexShader: `attribute vec4 aD; uniform float uTime, uPx; uniform vec3 uO, uR, uU, uD; varying float vA;
    void main(){
      vec3 b = fract(aD.xyz + vec3(sin(uTime * 0.2 + aD.w * 9.0) * 0.03, uTime * 0.012 * (0.5 + aD.w), cos(uTime * 0.17 + aD.w * 7.0) * 0.03));
      vec3 p = uO + uR * b.x + uU * b.y + uD * b.z * 0.8;
      vec4 mv = viewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * mv;
      vA = smoothstep(0.0, 0.15, b.x) * smoothstep(1.0, 0.85, b.x) * (1.0 - b.z) * (0.5 + 0.5 * sin(uTime * 1.3 + aD.w * 30.0));
      gl_PointSize = clamp(4.0 / -mv.z, 1.0, 6.0) * uPx;
    }`,
  fragmentShader: `uniform float uI; varying float vA;
    void main(){ vec2 p = gl_PointCoord * 2.0 - 1.0; float a = exp(-dot(p, p) * 3.0); gl_FragColor = vec4(vec3(1.0, 0.92, 0.75) * a * vA * uI * 1.6, 1.0); }`,
});

export type PrisonCellProps = { open?: number; peep?: number; shake?: number; dust?: number; mood?: MoodArg };
/** the cell; open 0..1 swings the door out into the sunlit passage. Sun: JMOODS.release (from +z, low) */
export const PrisonCell: React.FC<PrisonCellProps> = ({ open = 0, peep = 0, shake = 0, dust = 1, mood = JMOODS.release }) => {
  const st = useStage();
  useCamRange(0.05, 400);
  setClock(st.f, 0, 0);
  const g = cellGeo(), M = PM(), m = moodOf(mood), D = PRISON.cellDoor;
  const shaft = useMemo(shaftMat, []);
  const motes = useMemo(() => {
    const n = 260, r = rng(5), a = new Float32Array(n * 4), p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([r(), r(), r(), r()], i * 4);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(p, 3));
    geo.setAttribute("aD", new THREE.BufferAttribute(a, 4));
    const pts = new THREE.Points(geo, dustMat()); pts.frustumCulled = false; pts.renderOrder = 6;
    return pts;
  }, []);
  const win = useMemo(() => {
    const l = new THREE.SpotLight("#cfdcff", 1, 9, 0.6, 0.8, 2);
    l.castShadow = true; l.shadow.mapSize.set(1024, 1024); l.shadow.bias = -0.002; l.shadow.normalBias = 0.02;
    return l;
  }, []);
  const o = clamp(open);
  // the shaft: from the doorway into the cell along the sun, aperture grows as the door swings away
  const sd = new THREE.Vector3(...m.sunDir).normalize();
  const along = sd.clone().multiplyScalar(-6.5);
  const ap = Math.min(1, o * 1.5) * OPEN_W;
  const origin = new THREE.Vector3(D[0] + OPEN_W / 2 - ap, 0.0, CELL.hz + 0.05);
  const I = Math.pow(o, 0.7) * dust;
  for (const mat of [shaft, motes.material as THREE.ShaderMaterial]) {
    (mat.uniforms.uO.value as THREE.Vector3).copy(origin);
    (mat.uniforms.uR.value as THREE.Vector3).set(ap, 0, 0);
    (mat.uniforms.uU.value as THREE.Vector3).set(0, OPEN_H, 0);
    (mat.uniforms.uD.value as THREE.Vector3).copy(along);
    mat.uniforms.uTime.value = st.f / 30;
    mat.uniforms.uI.value = I;
  }
  (motes.material as THREE.ShaderMaterial).uniforms.uPx.value = st.pxH / 1920;
  win.intensity = 16; win.position.set(0, 2.35, -CELL.hz - 0.1); win.target.position.set(-0.2, 0, -0.2); win.target.updateMatrixWorld();
  return (
    <>
      <WorldLights mood={m} target={[D[0], 1.2, 1.5]} shadowSize={8} shadowMap={2048} fillScale={0.75 + 0.8 * o} />
      <Sky mood={m} />
      <mesh geometry={g.lower} material={M.dado} castShadow receiveShadow />
      <mesh geometry={g.upper} material={M.white} castShadow receiveShadow />
      <mesh geometry={g.vault} material={M.whiteVault} castShadow receiveShadow />
      <mesh geometry={g.floor} material={M.flags} receiveShadow />
      <mesh geometry={g.pass} material={M.white} castShadow receiveShadow />
      <mesh geometry={g.outer} material={M.stone} castShadow receiveShadow />
      <mesh geometry={g.court} material={M.court} receiveShadow />
      <mesh geometry={g.far} material={M.stone} castShadow receiveShadow />
      <mesh geometry={g.props} material={JM().matte} castShadow receiveShadow />
      <mesh position={[-CELL.hx + 0.005, 1.45, -0.7]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[1.6, 0.8]} />
        <meshStandardMaterial map={tallyTex()} transparent roughness={0.95} depthWrite={false} polygonOffset polygonOffsetFactor={-2} />
      </mesh>
      <PrisonDoor at={[D[0], 0, CELL.hz + 0.4]} rotY={0} open={open} peep={peep} shake={shake} />
      <BarredWindow at={[0, 2.05 + 0.31, -CELL.hz - 0.25]} w={0.5} h={0.62} glow="#e8eeff" k={2.4} />
      <primitive object={win} dispose={null} />
      <primitive object={win.target} dispose={null} />
      {I > 0.001 ? <mesh material={shaft} renderOrder={5} frustumCulled={false}><boxGeometry args={[1, 1, 1]} /></mesh> : null}
      {I > 0.001 ? <primitive object={motes} dispose={null} /> : null}
    </>
  );
};
