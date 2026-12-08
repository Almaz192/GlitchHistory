// GH04 road (agent C): Appalachian broadleaf trees, toy-like and all real geometry (no alpha cards): a tapered,
// slightly crooked trunk with a few thick limbs (bark, vertex-coloured) + a crown of soft lumps (leafy shader from
// foliage.ts, white-ish vertex colour tinted per instance). Kinds: 0 white oak (broad, spreading), 1 red maple (round,
// dense), 2 tulip poplar (tall, narrow, straight), 3 young oak (small). Base at the origin, height ~8-14 m at scale 1.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { lumpGeo, tube } from "../foliage";
import { clamp, fbm, memo, rng, slim } from "../util";

const col = (h: string) => new THREE.Color(h);
const merge = (gs: THREE.BufferGeometry[]) => { const m = mergeGeometries(gs.map(slim), false)!; return m; };
const bez = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, n: number) => {
  const out: THREE.Vector3[] = [];
  for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t; out.push(new THREE.Vector3().addScaledVector(a, u * u * u).addScaledVector(b, 3 * u * u * t).addScaledVector(c, 3 * u * t * t).addScaledVector(d, t * t * t)); }
  return out;
};
type Shape = { H: number; r: number; crownY: number; crownR: [number, number, number]; limbs: number; lumps: number; lumpS: [number, number] };
const SHAPES: Shape[] = [
  { H: 5.2, r: 0.34, crownY: 8.2, crownR: [4.6, 2.8, 4.6], limbs: 5, lumps: 11, lumpS: [1.9, 2.6] },
  { H: 4.6, r: 0.27, crownY: 7.6, crownR: [3.6, 3.2, 3.6], limbs: 4, lumps: 10, lumpS: [1.8, 2.4] },
  { H: 8.5, r: 0.3, crownY: 12.0, crownR: [2.8, 4.0, 2.8], limbs: 4, lumps: 9, lumpS: [1.6, 2.2] },
  { H: 3.2, r: 0.17, crownY: 5.0, crownR: [2.6, 1.9, 2.6], limbs: 3, lumps: 7, lumpS: [1.3, 1.8] },
];
const BARK = ["#8a7e70", "#958878", "#7c7064"];

/** trunk + limbs (vertex-coloured bark) */
export const trunkOf = (kind: number, seed = kind) => memo(`road-trunk-${kind}-${seed}`, () => {
  const S = SHAPES[kind], r = rng(seed * 31 + 7), gs: THREE.BufferGeometry[] = [];
  const bark = col(BARK[Math.floor(r() * BARK.length)]), moss = col("#56653a");
  const top = new THREE.Vector3((r() - 0.5) * 0.6, S.H, (r() - 0.5) * 0.6);
  const spine = bez(new THREE.Vector3(0, -0.3, 0), new THREE.Vector3((r() - 0.5) * 0.5, S.H * 0.35, (r() - 0.5) * 0.5), new THREE.Vector3((r() - 0.5) * 0.5, S.H * 0.7, (r() - 0.5) * 0.5), top, 12);
  const ph = r() * 6;
  gs.push(tube(spine, (t, a) => S.r * (1 - 0.35 * t) * (1 + 0.35 * Math.exp(-t * 9) * (0.6 + 0.4 * Math.cos(a * 3 + ph))), 10, (t, a, p) => {
    const c = bark.clone().multiplyScalar(0.85 + 0.15 * Math.sin(a * 9 + p.y * 2.3 + ph) + 0.08 * fbm(a * 2, p.y, 2, seed));
    return c.lerp(moss, clamp(0.45 - p.y * 0.25) * (0.5 + 0.5 * Math.cos(a + ph)));
  }));
  for (let i = 0; i < S.limbs; i++) {
    const a = (i / S.limbs) * Math.PI * 2 + r() * 0.9, out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const s = top.clone().add(new THREE.Vector3(0, -r() * S.H * 0.25, 0));
    const e = new THREE.Vector3(0, S.crownY, 0).addScaledVector(out, S.crownR[0] * (0.45 + r() * 0.3)).add(new THREE.Vector3(0, S.crownR[1] * (r() * 0.4 - 0.1), 0));
    const c1 = s.clone().lerp(e, 0.35).add(new THREE.Vector3(0, 0.8, 0)), c2 = s.clone().lerp(e, 0.7).add(new THREE.Vector3(0, 0.5, 0));
    const rr = S.r * (0.42 + r() * 0.16);
    gs.push(tube(bez(s, c1, c2, e, 8), (t) => rr * (1 - 0.7 * t), 6, () => bark.clone().multiplyScalar(0.9)));
  }
  return merge(gs);
});
/** the crown: soft lumps around the crown ellipsoid (white-ish: the instance colour tints it) */
export const crownOf = (kind: number, seed = kind) => memo(`road-crown-${kind}-${seed}`, () => {
  const S = SHAPES[kind], r = rng(seed * 17 + 3), gs: THREE.BufferGeometry[] = [];
  const white = col("#f2f2ec"), top = col("#ffffff");
  // a core lump + lumps on the upper / outer shell
  const core = lumpGeo(seed * 50, { lump: 0.16, seg: [14, 10], colour: white, under: 0.55, top });
  core.scale(S.crownR[0] * 0.78, S.crownR[1] * 0.78, S.crownR[2] * 0.78).translate(0, S.crownY, 0);
  gs.push(core);
  for (let i = 0; i < S.lumps; i++) {
    const a = (i / S.lumps) * Math.PI * 2 + r() * 0.5, el = -0.35 + r() * 1.15;
    const dir = new THREE.Vector3(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el));
    const s = S.lumpS[0] + r() * (S.lumpS[1] - S.lumpS[0]);
    const g = lumpGeo(seed * 50 + i + 1, { lump: 0.2, seg: [12, 8], colour: white, under: 0.5, top });
    g.scale(s, s * 0.82, s).translate(dir.x * S.crownR[0] * 0.72, S.crownY + dir.y * S.crownR[1] * 0.7, dir.z * S.crownR[2] * 0.72);
    gs.push(g);
  }
  return merge(gs);
});
export const TREE_KINDS = SHAPES.length;
/** crown top height of a kind at scale 1 (lightning target) */
export const crownTop = (kind: number) => SHAPES[kind].crownY + SHAPES[kind].crownR[1];
/** far-forest crown lump (unit size; instanced over the slopes) */
export const farCrown = () => memo("road-farcrown", () => {
  const g = lumpGeo(4242, { lump: 0.22, seg: [9, 6], colour: col("#ffffff"), under: 0.55, top: col("#ffffff") });
  return g;
});
