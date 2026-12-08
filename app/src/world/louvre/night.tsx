// 2025 NIGHT GALLERY: a dark, ornate, generic gilded gallery (not a replica of a real room): dark parquet, panelled
// dado, gilded pilasters and frames on deep-red walls, tall arched windows (night city glow) on one side throwing
// moonlight onto the floor, a coffered barrel vault with gilded ribs, freestanding glass display cases with jewels on
// velvet (tiaras, necklaces, a crown, brooches; lit by their own small case lamps), and red alarm beacons on wall
// brackets that flash (each beacon is a visible red light source). The hero case can SHATTER: shards fly from an
// impact point and settle on the floor (shatter 0..1, deterministic). Separate place: origin NIGHT.origin.
import React, { useMemo } from "react";
import * as THREE from "three";
import { useStage } from "../../engine/context";
import { blotches, boxMat, canvasTex, clamp, envTex, GLSL_NOISE, glassMat, Kit, kitMeshes, rng, sstep, V3, xf } from "./kit";
import { LvLights } from "./lights";

const O: V3 = [-200, 0, -60];
export const NIGHT = {
  origin: O,
  w: 9.6, L: 42, wallH: 6.6,
  /** display cases (centre of the glass box base) along the axis; the hero case is cases[1] */
  cases: [[O[0], O[1] + 0.95, O[2] - 7], [O[0] + 0.0, O[1] + 0.95, O[2] - 14], [O[0], O[1] + 0.95, O[2] - 21], [O[0], O[1] + 0.95, O[2] - 28], [O[0], O[1] + 0.95, O[2] - 35]] as V3[],
  hero: 1,
  beacons: [[O[0] - 4.62, O[1] + 4.3, O[2] - 4], [O[0] + 4.62, O[1] + 4.3, O[2] - 12], [O[0] - 4.62, O[1] + 4.3, O[2] - 20], [O[0] + 4.62, O[1] + 4.3, O[2] - 28], [O[0] - 4.62, O[1] + 4.3, O[2] - 36]] as V3[],
  moonDir: [-0.55, 0.62, 0.28] as V3,     // toward the moon: windows on the -x side
  caseSize: [1.0, 0.62, 0.7] as V3,
};
const N = NIGHT;

// ---------------------------------------------------------------- textures
const darkParquetTex = () => canvasTex("parquet-dark", 512, 512, (g, W, H) => {
  // Versailles-like squares with diagonal lattice, dark waxed oak (512 px = 1.6 m)
  g.fillStyle = "#3a2414"; g.fillRect(0, 0, W, H);
  const r = rng(9);
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    const x = i * W / 2, y = j * H / 2, s = W / 2;
    g.fillStyle = `rgb(${92 + r() * 14},${58 + r() * 10},${34 + r() * 8})`; g.fillRect(x + 3, y + 3, s - 6, s - 6);
    g.strokeStyle = "rgba(30,16,8,0.6)"; g.lineWidth = 4;
    g.beginPath(); g.moveTo(x + 3, y + 3); g.lineTo(x + s - 3, y + s - 3); g.moveTo(x + s - 3, y + 3); g.lineTo(x + 3, y + s - 3); g.stroke();
    g.strokeRect(x + s * 0.25, y + s * 0.25, s * 0.5, s * 0.5);
  }
  blotches(g, W, H, 40, 3, ["#20140a", "#8a5a30"], 30, 120, 0.1);
});
const redWallTex = () => canvasTex("night-damask", 256, 256, (g, W, H) => {
  g.fillStyle = "#cfcfcf"; g.fillRect(0, 0, W, H);
  g.fillStyle = "#b8b8b8";
  for (const [cx, cy] of [[0, 0], [W, 0], [0, H], [W, H], [W / 2, H / 2]]) { g.beginPath(); g.ellipse(cx, cy, 34, 52, 0, 0, Math.PI * 2); g.fill(); }
  blotches(g, W, H, 20, 6, ["#a0a0a0", "#e0e0e0"], 20, 60, 0.1);
});

// ---------------------------------------------------------------- architecture
const COL = { gold: "#c9a14e", dado: "#2a1a12", panel: "#3a2418", vault: "#2a2430", rib: "#b8923e" };
const galleryKit = () => {
  const k = new Kit(), [ox, oy, oz] = O, W2 = N.w / 2, H = N.wallH;
  for (const side of [-1, 1]) {
    const x = ox + side * W2, inw = -side;
    k.box("satin", [0.08, 1.2, N.L], [x + inw * 0.04, oy + 0.6, oz - N.L / 2], COL.dado);
    k.box("gold", [0.14, 0.08, N.L], [x + inw * 0.07, oy + 1.22, oz - N.L / 2], COL.gold, { r: 0.02 });
    k.box("gold", [0.3, 0.32, N.L], [x + inw * 0.15, oy + H - 0.16, oz - N.L / 2], COL.gold, { r: 0.05 });
    for (let z = oz - 2; z > oz - N.L + 1; z -= 4) {
      // gilded pilaster with capital and base
      k.box("gold", [0.12, H - 1.6, 0.5], [x + inw * 0.06, oy + 1.25 + (H - 1.6) / 2, z], COL.gold, { r: 0.03 });
      k.box("gold", [0.2, 0.35, 0.7], [x + inw * 0.1, oy + H - 0.5, z], COL.gold, { r: 0.05 });
      k.box("gold", [0.2, 0.2, 0.62], [x + inw * 0.1, oy + 1.35, z], COL.gold, { r: 0.04 });
      // dado panels
      k.box("satin", [0.03, 0.8, 3.0], [x + inw * 0.09, oy + 0.62, z - 2], COL.panel, { r: 0.01 });
      k.box("gold", [0.035, 0.05, 2.9], [x + inw * 0.11, oy + 1.0, z - 2], COL.gold);
      k.box("gold", [0.035, 0.05, 2.9], [x + inw * 0.11, oy + 0.24, z - 2], COL.gold);
      if (side > 0) {
        // east wall: big gilded frames around dark painted panels
        k.add("gold", new THREE.BoxGeometry(0.1, 3.4, 2.7), COL.gold, xf([x + inw * 0.05, oy + 3.6, z - 2]));
        k.box("matte", [0.04, 3.0, 2.3], [x + inw * 0.11, oy + 3.6, z - 2], "#3a1c1c");
        k.sphere("gold", 0.22, [x + inw * 0.12, oy + 5.45, z - 2], COL.gold, [0.5, 0.8, 1.4], 12);
      }
    }
  }
  // barrel vault: dark painted coffers between gilded transverse ribs
  const R = W2, n = 16, cy = oy + H + 0.3;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI, a1 = ((i + 1) / n) * Math.PI, am = (a0 + a1) / 2;
    const x = ox - Math.cos(am) * R, y = cy + Math.sin(am) * R * 0.62;
    const seg = Math.hypot(Math.cos(a1) - Math.cos(a0), (Math.sin(a1) - Math.sin(a0)) * 0.62) * R + 0.02;
    const rot = Math.atan2(Math.cos(am) * 0.62, Math.sin(am));
    k.box("matte", [seg, 0.12, N.L], [x, y, oz - N.L / 2], COL.vault, { rot: [0, 0, rot] });
    for (let z = oz - 2; z > oz - N.L + 1; z -= 4) k.box("gold", [seg, 0.1, 0.32], [x - Math.sin(am) * 0.0, y - 0.07, z], COL.rib, { rot: [0, 0, rot] });
    for (let z = oz - 4; z > oz - N.L + 1; z -= 4) k.sphere("gold", 0.12, [x - Math.cos(am) * 0.0, y - 0.1, z], COL.gold, [1, 0.5, 1], 8);
  }
  for (let z = oz - 4; z > oz - N.L + 1; z -= 4) k.sphere("gold", 0.5, [ox, cy + R * 0.62 - 0.12, z], COL.gold, [1, 0.25, 1], 16);
  // windows (west, -x): frames and mullions; the glass is a separate glow mesh
  for (let z = oz - 4; z > oz - N.L + 1; z -= 4) {
    const x = ox - W2 + 0.02;
    for (const s of [-1, 1]) k.box("gold", [0.22, 4.0, 0.16], [x + 0.1, oy + 3.4, z + s * 0.9], COL.gold, { r: 0.03 });
    k.box("gold", [0.22, 0.16, 2.0], [x + 0.1, oy + 1.42, z], COL.gold, { r: 0.03 });
    k.add("gold", new THREE.TorusGeometry(0.9, 0.08, 6, 16, Math.PI), COL.gold, xf([x + 0.1, oy + 5.4, z], [0, Math.PI / 2, 0]));
    k.box("iron", [0.05, 4.8, 0.05], [x + 0.05, oy + 3.8, z], "#2a2420");
    for (const yy of [2.6, 3.8, 5.0]) k.box("iron", [0.05, 0.05, 1.8], [x + 0.05, oy + yy, z], "#2a2420");
  }
  // beacons: wall brackets + red domes (the domes glow separately)
  for (const b of N.beacons) {
    const s = b[0] < ox ? 1 : -1;
    k.box("iron", [0.24, 0.12, 0.2], [b[0] + s * 0.1, b[1] - 0.1, b[2]], "#1e1e22", { r: 0.02 });
    k.cyl("iron", 0.11, 0.12, 0.08, [b[0] + s * 0.2, b[1] - 0.02, b[2]], "#1e1e22", { seg: 14 });
  }
  return k.build();
};
/** a display case: plinth, bronze edges, velvet bed, case lamp strip (glass separate) */
const caseKit = (at: V3, seed: number) => {
  const k = new Kit(), [x, y, z] = at, [w, h, d] = N.caseSize;
  k.box("satin", [w + 0.12, y - O[1] - 0.02, d + 0.12], [x, O[1] + (y - O[1]) / 2 - 0.01, z], "#141216", { r: 0.03 });
  k.box("gold", [w + 0.16, 0.05, d + 0.16], [x, y - 0.02, z], "#8a7048", { r: 0.01 });
  k.box("cloth", [w - 0.04, 0.06, d - 0.04], [x, y + 0.03, z], "#1c2448", { r: 0.02 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box("iron", [0.02, h, 0.02], [x + sx * w / 2, y + h / 2, z + sz * d / 2], "#6a5a40");
  for (const sz of [-1, 1]) k.box("iron", [w, 0.02, 0.02], [x, y + h, z + sz * d / 2], "#6a5a40");
  for (const sx of [-1, 1]) k.box("iron", [0.02, 0.02, d], [x + sx * w / 2, y + h, z], "#6a5a40");
  // jewels (generic): tiara / necklace / crown / brooches by seed
  const r = rng(seed), gold = "#d8b058", top = y + 0.07;
  const kind = seed % 3;
  if (kind === 0) {
    // tiara on a small stand
    k.box("cloth", [0.3, 0.16, 0.16], [x, top + 0.08, z], "#141a34", { r: 0.05 });
    k.add("gold", new THREE.TorusGeometry(0.16, 0.012, 6, 24, Math.PI), gold, xf([x, top + 0.16, z], [0, 0, 0]));
    for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI, h2 = 0.04 + 0.06 * Math.sin(a); k.rod("gold", [x + Math.cos(a) * 0.16, top + 0.16 + Math.sin(a) * 0.16, z], [x + Math.cos(a) * 0.17, top + 0.16 + Math.sin(a) * (0.16 + h2), z], 0.006, gold, 5); }
  } else if (kind === 1) {
    // necklace lying in a U
    for (let i = 0; i <= 24; i++) { const a = (i / 24) * Math.PI; k.sphere("gold", 0.012, [x + Math.cos(a) * 0.22, top + 0.005, z - 0.05 + Math.sin(a) * 0.2], gold, 1, 6); }
  } else {
    // a crown: band, arches, orb
    k.cyl("gold", 0.12, 0.13, 0.07, [x, top + 0.035, z], gold, { seg: 20, open: true });
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI; k.add("gold", new THREE.TorusGeometry(0.12, 0.008, 5, 16, Math.PI), gold, xf([x, top + 0.07, z], [0, a, 0], [1, 1.1, 1])); }
    k.sphere("gold", 0.025, [x, top + 0.215, z], gold, 1, 10);
  }
  void r;
  return k.build();
};
/** gem positions (sparkling emissive stones) for a case */
const gemsFor = (at: V3, seed: number): { p: V3; c: string; s: number }[] => {
  const [x, y, z] = at, top = y + 0.07, kind = seed % 3, out: { p: V3; c: string; s: number }[] = [];
  const pal = ["#7ab8ff", "#5aff9a", "#ffffff", "#ff6a8a"];
  if (kind === 0) for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI; out.push({ p: [x + Math.cos(a) * 0.17, top + 0.16 + Math.sin(a) * (0.17 + 0.06 * Math.sin(a)), z + 0.01], c: i % 2 ? pal[2] : pal[0], s: i === 4 ? 0.03 : 0.018 }); }
  else if (kind === 1) { for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI; out.push({ p: [x + Math.cos(a) * 0.22, top + 0.015, z - 0.05 + Math.sin(a) * 0.2], c: pal[1], s: 0.022 }); } out.push({ p: [x, top + 0.02, z + 0.2], c: pal[1], s: 0.045 }); }
  else { for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; out.push({ p: [x + Math.cos(a) * 0.13, top + 0.035, z + Math.sin(a) * 0.13], c: pal[i % 2 ? 3 : 0], s: 0.02 }); } }
  return out;
};

// ---------------------------------------------------------------- shattering glass
type Shard = { tri: [V3, V3, V3]; c: V3; v: V3; w: V3; land: number };
/** break the hero case's glass box (5 panes) into shards; velocities point away from the impact point */
function makeShards(at: V3, impact: V3, seed: number): Shard[] {
  const [x, y, z] = at, [w, h, d] = N.caseSize, r = rng(seed), out: Shard[] = [];
  // panes as (origin, u axis, v axis) in world
  const panes: [V3, V3, V3][] = [
    [[x - w / 2, y, z + d / 2], [w, 0, 0], [0, h, 0]], [[x + w / 2, y, z - d / 2], [-w, 0, 0], [0, h, 0]],
    [[x - w / 2, y, z - d / 2], [0, 0, d], [0, h, 0]], [[x + w / 2, y, z + d / 2], [0, 0, -d], [0, h, 0]],
    [[x - w / 2, y + h, z - d / 2], [w, 0, 0], [0, 0, d]],
  ];
  for (const [o, u, v] of panes) {
    const nu = 6, nv = 5, g: V3[][] = [];
    for (let i = 0; i <= nu; i++) { g.push([]); for (let j = 0; j <= nv; j++) { const ju = i > 0 && i < nu ? (r() - 0.5) * 0.7 : 0, jv = j > 0 && j < nv ? (r() - 0.5) * 0.7 : 0; const s = (i + ju) / nu, t = (j + jv) / nv; g[i].push([o[0] + u[0] * s + v[0] * t, o[1] + u[1] * s + v[1] * t, o[2] + u[2] * s + v[2] * t]); } }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const a = g[i][j], b = g[i + 1][j], c = g[i + 1][j + 1], e = g[i][j + 1];
      for (const tri of (r() < 0.5 ? [[a, b, c], [a, c, e]] : [[a, b, e], [b, c, e]]) as [V3, V3, V3][]) {
        const cen: V3 = [(tri[0][0] + tri[1][0] + tri[2][0]) / 3, (tri[0][1] + tri[1][1] + tri[2][1]) / 3, (tri[0][2] + tri[1][2] + tri[2][2]) / 3];
        const dx = cen[0] - impact[0], dy = cen[1] - impact[1], dz = cen[2] - impact[2], dl = Math.hypot(dx, dy, dz) || 1;
        const sp = (1.6 + r() * 2.2) / (0.4 + dl * 1.5);
        out.push({ tri: tri.map((p) => [p[0] - cen[0], p[1] - cen[1], p[2] - cen[2]]) as [V3, V3, V3], c: cen, v: [dx / dl * sp + (r() - 0.5) * 0.6, dy / dl * sp + 0.4 + r() * 0.8, dz / dl * sp + (r() - 0.5) * 0.6], w: [(r() - 0.5) * 14, (r() - 0.5) * 14, (r() - 0.5) * 14], land: O[1] + 0.006 + r() * 0.01 });
      }
    }
  }
  return out;
}
const _e = new THREE.Euler(), _q = new THREE.Quaternion(), _v = new THREE.Vector3();
/** shard positions at time t (s) after the impact: ballistic, spinning, stopped flat on the floor */
function shardFrame(sh: Shard[], t: number, pos: Float32Array) {
  const g = -9.8;
  sh.forEach((s, i) => {
    // time of landing for this shard
    const a = 0.5 * g, b = s.v[1], c = s.c[1] - s.land, disc = b * b - 4 * a * c;
    const tl = disc > 0 ? (-b - Math.sqrt(disc)) / (2 * a) : 0;
    const tt = Math.min(t, tl), landed = t >= tl;
    const p: V3 = [s.c[0] + s.v[0] * tt * (landed ? 1 : 1), s.c[1] + s.v[1] * tt + a * tt * tt, s.c[2] + s.v[2] * tt];
    const slide = landed ? Math.min(0.25, (t - tl) * 0.6) : 0;
    p[0] += s.v[0] * slide * 0.3; p[2] += s.v[2] * slide * 0.3;
    // spin while flying; once landed, lie flat (rotate the shard plane onto the floor)
    _e.set(s.w[0] * tt, s.w[1] * tt, s.w[2] * tt);
    _q.setFromEuler(_e);
    for (let k = 0; k < 3; k++) {
      _v.set(...s.tri[k]).applyQuaternion(_q);
      if (landed) _v.y *= 0.04;
      pos.set([p[0] + _v.x, Math.max(s.land, p[1] + _v.y), p[2] + _v.z], (i * 3 + k) * 3);
    }
  });
}

// ---------------------------------------------------------------- the component
export type NightGalleryProps = {
  alarm?: number;        // 0..1 alarm beacons flashing
  shatter?: number;      // 0 intact .. 1 = 1.2 s after the impact (shards on the floor)
  impact?: V3;           // world impact point (default: front face of the hero case)
  lights?: boolean;
};
export const NightGallery: React.FC<NightGalleryProps> = ({ alarm = 1, shatter = 0, impact, lights = true }) => {
  const st = useStage();
  const t = st.f / 30;
  const arch = useMemo(() => kitMeshes(galleryKit(), "night"), []);
  const cases = useMemo(() => N.cases.map((c, i) => kitMeshes(caseKit(c, i + 2), "night")), []);
  const gems = useMemo(() => N.cases.flatMap((c, i) => gemsFor(c, i + 2)), []);
  const hero = N.cases[N.hero], [cw, chh, cd] = N.caseSize;
  const imp: V3 = impact ?? [hero[0] + 0.1, hero[1] + chh * 0.55, hero[2] + cd / 2];
  const shards = useMemo(() => makeShards(hero, imp, 7), [imp[0], imp[1], imp[2]]); // eslint-disable-line react-hooks/exhaustive-deps
  const shardGeo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(shards.length * 9), 3));
    return g;
  }, [shards]);
  const mats = useMemo(() => ({
    floor: boxMat(darkParquetTex(), { scale: 1 / 1.6, rough: 0.35, env: "night", envI: 0.6, bump: 0.5 }),
    wall: boxMat(redWallTex(), { scale: 1 / 0.8, rough: 0.9, color: "#5a1a1a", bump: 0.3 }),
    win: new THREE.MeshBasicMaterial({ color: "#1c2a4a" }),
    beacon: new THREE.MeshBasicMaterial({ color: "#ff2010" }),
    lampStrip: new THREE.MeshBasicMaterial({ color: new THREE.Color("#fff4e0").multiplyScalar(3) }),
    shard: new THREE.MeshStandardMaterial({ color: "#dff2ee", transparent: true, opacity: 0.4, roughness: 0.05, metalness: 0.2, envMap: envTex("night"), envMapIntensity: 3, side: THREE.DoubleSide, depthWrite: false }),
    gem: new THREE.MeshStandardMaterial({ roughness: 0.05, metalness: 0.1, envMap: envTex("night"), envMapIntensity: 3 }),
  }), []);
  // flashing: a hard-edged pulse (~1.6 Hz), beacons out of phase
  const flash = (i: number) => alarm * Math.pow(Math.max(0, Math.sin(t * Math.PI * 2 * 0.8 + i * 1.3)), 3);
  const sh = clamp(shatter);
  if (sh > 0) { shardFrame(shards, sh * 1.2, shardGeo.attributes.position.array as Float32Array); shardGeo.attributes.position.needsUpdate = true; shardGeo.computeVertexNormals(); }
  const points = [
    ...N.beacons.map((b, i) => ({ at: [b[0] + (b[0] < O[0] ? 0.5 : -0.5), b[1], b[2]] as V3, col: "#ff2a18", I: 14 * flash(i), dist: 14, decay: 1.6 })),
    ...N.cases.map((c) => ({ at: [c[0], c[1] + chh - 0.06, c[2]] as V3, col: "#ffe8c8", I: 1.4, dist: 2.6, decay: 2 })),
  ];
  const [ox, oy, oz] = O;
  return (
    <group>
      {lights ? (
        <LvLights
          sun={{ dir: N.moonDir, col: "#9ab4ff", I: 1.5, target: [ox, oy + 1, st.cam.look[2]], size: 14, map: 2048 }}
          hemi={{ sky: "#1c2440", ground: "#0c0a0c", I: 0.35 }}
          bg="#06070c" fog={["#0a0c16", 10, 60]} points={points}
        />
      ) : null}
      <mesh material={mats.floor} position={[ox, oy - 0.05, oz - N.L / 2]} receiveShadow><boxGeometry args={[N.w, 0.1, N.L]} /></mesh>
      {/* walls: east solid; west with window holes (bays every 4 m, windows 1.8 x 4.8 from y 1.5) */}
      <mesh material={mats.wall} position={[ox + N.w / 2 + 0.15, oy + N.wallH / 2, oz - N.L / 2]} receiveShadow castShadow><boxGeometry args={[0.3, N.wallH, N.L]} /></mesh>
      {WEST_SLABS.map(([s, c], i) => <mesh key={i} material={mats.wall} position={c} receiveShadow castShadow><boxGeometry args={s} /></mesh>)}
      <mesh material={mats.wall} position={[ox, oy + N.wallH / 2, oz - N.L - 0.15]} receiveShadow><boxGeometry args={[N.w, N.wallH, 0.3]} /></mesh>
      {arch.map((m, i) => <primitive key={i} object={m} />)}
      {/* night windows: deep blue glass with a few warm city lights far away */}
      {WINDOW_Z.map((z, i) => (
        <group key={`w${i}`} position={[ox - N.w / 2 - 0.4, oy + 3.75, z]} rotation={[0, Math.PI / 2, 0]}>
          <mesh material={mats.win}><planeGeometry args={[1.8, 4.6]} /></mesh>
          {[0, 1, 2, 3].map((j) => <mesh key={j} position={[(((i * 7 + j * 3) % 9) / 9 - 0.5) * 1.4, -1.6 + ((i + j * 5) % 7) * 0.12, 0.01]}><planeGeometry args={[0.04, 0.04]} /><meshBasicMaterial color={new THREE.Color("#ffc070").multiplyScalar(2.5)} /></mesh>)}
        </group>
      ))}
      {/* beacons: domes glow red when flashing (light sources in frame) */}
      {N.beacons.map((b, i) => {
        const s = b[0] < ox ? 1 : -1, f = flash(i);
        return (
          <group key={`b${i}`} position={[b[0] + s * 0.2, b[1] + 0.06, b[2]]}>
            <mesh material={mats.beacon} scale={[1, 1.1, 1]}><sphereGeometry args={[0.1, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2]} /></mesh>
            <mesh><sphereGeometry args={[0.102, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2]} /><meshBasicMaterial color={new THREE.Color("#ff3018").multiplyScalar(0.25 + 5 * f)} transparent opacity={0.9} /></mesh>
          </group>
        );
      })}
      {/* cases */}
      {cases.map((ms, i) => <group key={`c${i}`}>{ms.map((m, j) => <primitive key={j} object={m} />)}</group>)}
      {N.cases.map((c, i) => (
        <group key={`g${i}`}>
          <mesh material={mats.lampStrip} position={[c[0], c[1] + chh - 0.012, c[2]]}><boxGeometry args={[cw - 0.1, 0.01, 0.03]} /></mesh>
          {(i !== N.hero || sh <= 0) ? <mesh material={glassMat("night", 0.12)} position={[c[0], c[1] + chh / 2, c[2]]} renderOrder={5}><boxGeometry args={[cw, chh, cd]} /></mesh> : null}
        </group>
      ))}
      {gems.map((g, i) => {
        const tw = 0.6 + 2.4 * Math.pow(Math.max(0, Math.sin(t * 3.1 + i * 2.7)), 8);
        return <mesh key={`j${i}`} position={g.p}><octahedronGeometry args={[g.s, 0]} /><meshStandardMaterial color={g.c} roughness={0.05} metalness={0.1} envMap={envTex("night")} envMapIntensity={3} emissive={g.c} emissiveIntensity={tw} /></mesh>;
      })}
      {sh > 0 ? <mesh geometry={shardGeo} material={mats.shard} renderOrder={6} frustumCulled={false} /> : null}
    </group>
  );
};
const WINDOW_Z = Array.from({ length: 10 }, (_, i) => O[2] - 4 - i * 4).filter((z) => z > O[2] - N.L + 1);
const WEST_SLABS: [V3, V3][] = (() => {
  const out: [V3, V3][] = [], x = O[0] - N.w / 2 - 0.15, y0 = 1.5, y1 = 6.1, H = N.wallH;
  out.push([[0.3, y0, N.L], [x, O[1] + y0 / 2, O[2] - N.L / 2]]);
  out.push([[0.3, H - y1, N.L], [x, O[1] + y1 + (H - y1) / 2, O[2] - N.L / 2]]);
  let z = O[2];
  for (const wz of WINDOW_Z) { const a = wz + 0.9; if (z - a > 0.01) out.push([[0.3, y1 - y0, z - a], [x, O[1] + (y0 + y1) / 2, (z + a) / 2]]); z = wz - 0.9; }
  out.push([[0.3, y1 - y0, z - (O[2] - N.L)], [x, O[1] + (y0 + y1) / 2, (z + O[2] - N.L) / 2]]);
  return out;
})();
void GLSL_NOISE; void sstep;
