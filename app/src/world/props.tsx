// Small set props for the Onoda worlds, toy-like and vertex-coloured (no logos, no flags): supply crates, a wooden
// boat, a dropped woven basket with spilled fruit, a nipa hut on stilts (village edge), sitting logs. Each is a memoised
// geometry + <Prop> wrapper (position, yaw, scale), casting and receiving shadows.
import React, { useMemo } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { MATS, tube } from "./foliage";
import { clamp, fbm, jitter, memo, paintGeo, rng, slim, V3 } from "./util";

const merge = (gs: THREE.BufferGeometry[]) => mergeGeometries(gs.map(slim), false)!;
const box = (w: number, h: number, d: number, at: V3, c: THREE.Color, rot: V3 = [0, 0, 0]) => {
  const g = new THREE.BoxGeometry(w, h, d);
  g.rotateX(rot[0]); g.rotateY(rot[1]); g.rotateZ(rot[2]);
  g.translate(...at);
  return paintGeo(g, c);
};

/** wooden supply crate (w x h x d ~ 0.7 x 0.5 x 0.5), planked, with corner battens */
export const crateGeo = (seed: number) => memo(`gh-crate-${seed}`, () => {
  const r = rng(seed), gs: THREE.BufferGeometry[] = [], W = 0.7, H = 0.48, D = 0.5;
  const wood = (k = 1) => jitter("#9a7a52", r, 0.01, 0.06, 0.06).multiplyScalar(k);
  gs.push(box(W - 0.02, H - 0.02, D - 0.02, [0, H / 2, 0], new THREE.Color("#3a2c1e")));   // dark core shows in the gaps
  const n = 4;
  for (let i = 0; i < n; i++) {
    const y = (i + 0.5) * (H / n);
    gs.push(box(W, H / n - 0.012, 0.02, [0, y, D / 2], wood()), box(W, H / n - 0.012, 0.02, [0, y, -D / 2], wood()));
    gs.push(box(0.02, H / n - 0.012, D, [W / 2, y, 0], wood()), box(0.02, H / n - 0.012, D, [-W / 2, y, 0], wood()));
  }
  for (let i = 0; i < 3; i++) gs.push(box(W, 0.02, D / 3 - 0.012, [0, H, (i - 1) * (D / 3)], wood(1.05)));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) gs.push(box(0.05, H + 0.01, 0.05, [sx * (W / 2 - 0.01), H / 2, sz * (D / 2 - 0.01)], wood(0.8)));
  // stencilled code band (no text, just a pale block)
  gs.push(box(0.26, 0.09, 0.005, [-0.12, H * 0.55, D / 2 + 0.012], new THREE.Color("#c9b48c")));
  return merge(gs);
});

/** small wooden boat (~4.4 m), planked hull, two thwarts; origin at the keel middle */
export const boatGeo = () => memo("gh-boat", () => {
  const L = 4.4, Wd = 0.72, Dp = 0.55, nt = 28, ns = 16, pos: number[] = [], cl: number[] = [], idx: number[] = [];
  const plank = [new THREE.Color("#7a5a3c"), new THREE.Color("#8a6844"), new THREE.Color("#6c4e34")], paint = new THREE.Color("#3e5a5a");
  for (let i = 0; i <= nt; i++) {
    const t = i / nt, x = (t - 0.5) * L;
    const w = Wd * Math.pow(Math.sin(Math.PI * (0.06 + 0.88 * t)), 0.55) * (t > 0.85 ? 1 - (t - 0.85) * 1.5 : 1);
    const sheer = 0.12 * Math.pow(Math.abs(t - 0.45) * 2, 2);
    for (let k = 0; k <= ns; k++) {
      const s = k / ns, a = Math.PI * s;
      const y = -Dp * Math.pow(Math.sin(a), 0.7) * (0.6 + 0.4 * Math.sin(Math.PI * t)) + sheer;
      pos.push(x, y + Dp, w * Math.cos(a));
      const band = Math.floor(Math.abs(Math.cos(a)) * 5) % 3, c = plank[band].clone().multiplyScalar(0.92 + 0.08 * Math.sin(x * 3 + k));
      if (Math.abs(Math.cos(a)) > 0.82) c.lerp(paint, 0.7);
      cl.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < nt; i++) for (let k = 0; k < ns; k++) { const a = i * (ns + 1) + k, b = a + ns + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const hull = new THREE.BufferGeometry();
  hull.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  hull.setAttribute("color", new THREE.Float32BufferAttribute(cl, 3));
  hull.setIndex(idx); hull.computeVertexNormals();
  const gs: THREE.BufferGeometry[] = [hull];
  for (const x of [-0.7, 0.6]) gs.push(box(0.22, 0.04, Wd * 1.6, [x, Dp * 0.72, 0], new THREE.Color("#8a6a48")));
  // gunwale rails
  for (const side of [-1, 1]) {
    const pts: THREE.Vector3[] = [];
    for (let i = 1; i < nt; i++) { const t = i / nt, x = (t - 0.5) * L, w = Wd * Math.pow(Math.sin(Math.PI * (0.06 + 0.88 * t)), 0.55) * (t > 0.85 ? 1 - (t - 0.85) * 1.5 : 1); pts.push(new THREE.Vector3(x, Dp + 0.12 * Math.pow(Math.abs(t - 0.45) * 2, 2), side * w)); }
    gs.push(tube(pts, () => 0.035, 5, () => new THREE.Color("#5a4230")));
  }
  return merge(gs);
});

/** an oar (~2.2 m) along +x */
export const oarGeo = () => memo("gh-oar", () => merge([
  tube([new THREE.Vector3(-1.1, 0, 0), new THREE.Vector3(0.7, 0, 0)], () => 0.025, 6, () => new THREE.Color("#9a7a50")),
  box(0.5, 0.02, 0.14, [0.9, 0, 0], new THREE.Color("#8a6a44")),
]));

/** a dropped woven basket on its side with spilled fruit; origin on the ground */
export const basketGeo = () => memo("gh-basket", () => {
  const prof: [number, number][] = [[0, 0], [0.16, 0], [0.2, 0.04], [0.23, 0.2], [0.245, 0.3], [0.225, 0.31]];
  const g = new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), 28);
  const p = g.attributes.position, cl = new Float32Array(p.count * 3), a = new THREE.Color("#b08a52"), b = new THREE.Color("#8a6a3a");
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), ang = Math.atan2(z, x);
    const weave = (Math.floor(y * 40) + Math.floor((ang / Math.PI) * 14)) % 2;
    const c = (weave ? a : b).clone().multiplyScalar(0.9 + 0.1 * Math.sin(y * 90));
    cl.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(cl, 3));
  g.rotateZ(Math.PI / 2 - 0.25); g.translate(0.05, 0.23, 0);
  const gs: THREE.BufferGeometry[] = [g];
  const r = rng(3);
  const fruit = ["#e8a23a", "#d8802a", "#c9b23a", "#9ab03a"];
  for (let i = 0; i < 6; i++) {
    const s = new THREE.SphereGeometry(0.055 + r() * 0.02, 10, 8);
    s.scale(1.15, 1, 1).translate(-0.12 - r() * 0.55, 0.055, (r() - 0.5) * 0.45);
    gs.push(paintGeo(s, jitter(fruit[i % 4], r, 0.01, 0.05, 0.05)));
  }
  for (let i = 0; i < 2; i++) {   // bananas
    const pts = [0, 0.5, 1].map((t) => new THREE.Vector3(-0.4 - i * 0.18 + t * 0.2, 0.04 + Math.sin(t * Math.PI) * 0.05, 0.2 + i * 0.1 - t * 0.05));
    gs.push(tube(pts, (t) => 0.024 * Math.sin(Math.PI * (0.15 + 0.7 * t)), 6, () => new THREE.Color("#e0c040"), true));
  }
  return merge(gs);
});

/** nipa hut on stilts (~4 x 3.4 m footprint, ~5 m to the ridge); origin at ground centre, door toward +z */
export const hutGeo = (seed: number) => memo(`gh-hut-${seed}`, () => {
  const r = rng(seed), gs: THREE.BufferGeometry[] = [], W = 3.4, D = 3.0, F = 1.3, Hw = 1.9;
  const bamboo = (k = 1) => jitter("#b89a62", r, 0.01, 0.05, 0.05).multiplyScalar(k), dark = new THREE.Color("#5a4630");
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) gs.push(tube([new THREE.Vector3(sx * W * 0.45, 0, sz * D * 0.45), new THREE.Vector3(sx * W * 0.45, F + 0.1, sz * D * 0.45)], () => 0.08, 6, () => dark));
  gs.push(box(W, 0.12, D, [0, F, 0], bamboo(0.8)));
  // woven walls (stripes)
  const wall = new THREE.BoxGeometry(W * 0.94, Hw, D * 0.94, 24, 8, 24);
  wall.translate(0, F + Hw / 2, 0);
  paintGeo(wall, "#ffffff");
  const wp = wall.attributes.position, wc = wall.attributes.color as THREE.BufferAttribute, c0 = bamboo(), c1 = bamboo(0.78);
  for (let i = 0; i < wp.count; i++) { const k = (Math.floor(wp.getX(i) * 6 + wp.getZ(i) * 6) + Math.floor(wp.getY(i) * 6)) % 2; const c = k ? c0 : c1; wc.setXYZ(i, c.r, c.g, c.b); }
  gs.push(wall);
  gs.push(box(0.8, 1.3, 0.04, [0.4, F + 0.7, D * 0.47 + 0.01], new THREE.Color("#2a2018")));   // dark doorway
  gs.push(box(0.6, 0.5, 0.04, [-0.9, F + 1.2, D * 0.47 + 0.01], new THREE.Color("#2a2018")));  // window
  // thatched hip roof (4-sided cone), shaggy fringe via noise
  const roof = new THREE.ConeGeometry(1, 1, 4, 6, true);
  roof.rotateY(Math.PI / 4); roof.scale(W * 0.82, 2.0, D * 0.86); roof.translate(0, F + Hw + 1.0 - 0.05, 0);
  const rp = roof.attributes.position, rc = new Float32Array(rp.count * 3), straw = new THREE.Color("#a88a4a");
  for (let i = 0; i < rp.count; i++) {
    const y = rp.getY(i), n = fbm(rp.getX(i) * 3, rp.getZ(i) * 3 + y * 2, 2, seed);
    if (y < F + Hw + 0.2) rp.setY(i, y - 0.12 * (0.5 + n));
    const c = straw.clone().multiplyScalar(0.85 + 0.25 * n + 0.1 * Math.sin(y * 20));
    rc.set([c.r, c.g, c.b], i * 3);
  }
  roof.setAttribute("color", new THREE.BufferAttribute(rc, 3));
  roof.computeVertexNormals();
  gs.push(roof);
  // ladder
  for (const sx of [-1, 1]) gs.push(tube([new THREE.Vector3(0.4 + sx * 0.25, 0, D * 0.5 + 0.7), new THREE.Vector3(0.4 + sx * 0.25, F, D * 0.5 + 0.05)], () => 0.035, 5, () => dark));
  for (let i = 1; i < 4; i++) { const t = i / 4; gs.push(box(0.55, 0.04, 0.05, [0.4, F * t, D * 0.5 + 0.7 - 0.65 * t], bamboo(0.7))); }
  return merge(gs);
});

/** a log to sit on (~1.8 m), origin at the ground centre, along x; cut ends pale */
export const sitLogGeo = (seed: number, len = 1.8, rad = 0.2) => memo(`gh-sitlog-${seed}-${len}-${rad}`, () => {
  const r = rng(seed);
  const pts = [0, 0.33, 0.66, 1].map((t) => new THREE.Vector3((t - 0.5) * len, rad * 0.92 + (r() - 0.5) * 0.02, (r() - 0.5) * 0.04));
  const bark = jitter("#6e5640", r, 0.01, 0.05, 0.05), moss = new THREE.Color("#5a6e38");
  const body = tube(pts, (t, a) => rad * (1 + 0.05 * Math.sin(a * 5 + t * 7)), 12, (t, a) => bark.clone().multiplyScalar(0.9 + 0.12 * Math.sin(a * 9 + t * 20)).lerp(moss, clamp(Math.sin(a) - 0.6) * 0.8));
  const ends = [-1, 1].map((s) => { const c = new THREE.CircleGeometry(rad * 0.96, 16); c.rotateY((s * Math.PI) / 2); c.translate((s * len) / 2, rad * 0.92, 0); return paintGeo(c, "#c8a878", (x, y, z) => 0.85 + 0.15 * Math.sin(Math.hypot(y - rad * 0.92, z) * 90)); });
  return merge([body, ...ends]);
});

export type PropName = "crate" | "boat" | "oar" | "basket" | "hut" | "sitlog";
const geoOf = (name: PropName, seed: number) =>
  name === "crate" ? crateGeo(seed) : name === "boat" ? boatGeo() : name === "oar" ? oarGeo() : name === "basket" ? basketGeo() : name === "hut" ? hutGeo(seed) : sitLogGeo(seed);
/** one prop: <Prop name="crate" at={[x, y, z]} rot={yaw} /> (rotX / rotZ for tilts) */
export const Prop: React.FC<{ name: PropName; at: V3; rot?: number; tilt?: [number, number]; scale?: number; seed?: number; shadows?: boolean }> = ({ name, at, rot = 0, tilt = [0, 0], scale = 1, seed = 1, shadows = true }) => {
  const geo = useMemo(() => geoOf(name, seed), [name, seed]);
  const mat = name === "boat" ? boatMat() : MATS().bark;
  return <mesh geometry={geo} material={mat} position={at} rotation={[tilt[0], rot, tilt[1]]} scale={scale} castShadow={shadows} receiveShadow />;
};
const boatMat = () => memo("gh-boat-mat", () => { const m = MATS().bark.clone(); m.side = THREE.DoubleSide; return m; });
