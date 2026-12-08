// Cast3D crowds (video 02: the 1911 queue to the empty wall, the modern phones-up crowd, thousands far away).
// <Crowd members t /> draws every member at one of three levels of detail, chosen ONCE per shot from the camera
// positions (default: the shot's first camera) so nobody pops mid-shot:
//   full  — a real <Person> (painted face, cloth details, props) for the few nearest (or member.full)
//   lite  — instanced toy figure: low-poly head with a simple painted face, hair, hat, torso, skirt / hips, limbs,
//           hands, shoes, backpack, phone with a glowing screen, parasol (one InstancedMesh per part: ~30 draw calls)
//   far   — the same without hands / feet / beards, lower-poly shapes
// Poses for lite / far come from a small cache of solved rigs (static acts, 12 phases of the walk), so thousands of
// people cost a few matrix multiplies each. Colours come from each member's PersonSpec, so a member looks the same at
// every level. Members must be stable (module constant or useMemo): the instancing plan is built once per members/LOD.
// Render-safe: instance matrices and colours are written during render; InstancedMeshes are created in useMemo.
import React, { useEffect, useMemo } from "react";
import * as THREE from "three";
import { useStage } from "../engine";
import { Person } from "./Person";
import type { ExprInput } from "./face";
import { PersonSpec, hashId, shade } from "./spec";
import { DIM, fk, stackRig, Mats, PoseInput, WALK, V3, Bone } from "./rig";
import * as P from "./parts";
import * as PM from "./parts_mona";
import { SKIRTS } from "./skirt";
import { MONA_POSES } from "./poses_mona";
import { Phone, Parasol, phoneMatrix, parasolMatrix, parasolCanopy } from "./props_mona";
import { MONA_EXPRS, MONA_HEADS } from "./cast_mona";

export type CrowdAct = "stand" | "handsBack" | "walk" | "phoneUp" | "phoneUpL" | "parasol";
export type CrowdMember = {
  spec: PersonSpec; pos: V3; yaw: number;      // yaw in degrees (0 = facing +z)
  act: CrowdAct; phase: number;                // phase 0..1 (walk cycle offset, idle sway)
  vel?: V3;                                    // m/s (walkers: pos + vel * t)
  scale?: number; expr?: ExprInput; parasol?: string; screen?: "glow" | "mona";
  full?: boolean;                              // always a full <Person>
};

// ---------------------------------------------------------------- deterministic random
const rnd = (seed: number) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = <T,>(r: () => number, a: T[]) => a[Math.floor(r() * a.length) % a.length];

// ---------------------------------------------------------------- people generators (beige / brown heads only)
/** a 1911 Parisian: men in dark suits with bowlers / boaters / flat caps (often moustached), women in long dresses with
 *  wide hats (some with parasols) */
export function person1911(seed: number): { spec: PersonSpec; act: CrowdAct; parasol?: string } {
  const r = rnd(seed * 977 + 3);
  const head = pick(r, MONA_HEADS), shape = pick(r, ["round", "egg", "wide"] as const);
  if (r() < 0.45) {
    const blouse = pick(r, ["#ece6da", "#e5dccb", "#d9cfc0", "#efe9e0", "#d6cdbd"]);
    const skirt = pick(r, ["#3a3836", "#4b4440", "#5a4e46", "#2f3340", "#6b5b4d", "#7d6e60", "#8a7c6c"]);
    const onePiece = r() < 0.3;
    const parasol = r() < 0.3 ? pick(r, ["#e6dcc8", "#d8cfc0", "#c9b3a6", "#bfc3c0", "#e2d2c2"]) : undefined;
    return {
      spec: {
        id: `w1911-${seed}`, head, headShape: shape, face: { eyeScale: 1.04 + r() * 0.06, blush: 0.15 + r() * 0.2, stubble: 0 },
        brow: "#3a2a20", hair: { kind: "bun", color: pick(r, ["#3a2a20", "#5a4232", "#2a1f18", "#7a5a40", "#8d8478"]) },
        hat: { kind: "ladyHat", color: pick(r, ["#2e2a28", "#e2d6c0", "#6f5f52", "#c9b9a0", "#4a4440"]), band: pick(r, ["#a8706a", "#3a3d4f", "#7a8a6a", "#6e2f2a", "#d8c9b0"]), peak: pick(r, ["#d9c7c0", "#c08f8a", "#e8e0d0", "#9a9fb0"]) },
        top: { kind: "dress", color: onePiece ? skirt : blouse, sleeves: "long" },
        bottom: { kind: "trousers", color: skirt }, shoes: { kind: "shoes", color: "#2a221c" },
        build: 0.9 + r() * 0.08, height: 0.94 + r() * 0.06, seed,
      },
      act: parasol ? "parasol" : r() < 0.4 ? "handsBack" : "stand", parasol,
    };
  }
  const suit = pick(r, ["#3f3a36", "#4a4540", "#5a5048", "#2f3238", "#3b3530", "#5c5348", "#47423d", "#6a5a48"]);
  const hatK = r();
  const hat = hatK < 0.55 ? { kind: "bowler" as const, color: pick(r, ["#24211e", "#3b3028", "#2e2b29"]), band: "#151311" }
    : hatK < 0.8 ? { kind: "boater" as const, color: pick(r, ["#d9c79a", "#cdb98a", "#e0d0a8"]), band: pick(r, ["#2a2a2a", "#3a2e4a", "#6e2f2a"]) }
      : { kind: "flatCap" as const, color: pick(r, ["#5a524a", "#4b423a", "#6a6258"]), band: "#3a322b" };
  return {
    spec: {
      id: `m1911-${seed}`, head, headShape: shape,
      face: { moustache: pick(r, ["none", "brush", "thick", "curled", "thin"] as const), stubble: r() * 0.3, eyeScale: 0.95 + r() * 0.08 },
      brow: "#2a1e16", beard: r() < 0.12 ? { kind: "full", color: pick(r, ["#3a2c22", "#6a5e52", "#2a1f18"]) } : undefined,
      hair: { kind: "crop", color: pick(r, ["#2a1e16", "#4a3626", "#6a5e52", "#1d150f"]) }, hat,
      top: { kind: "jacket", color: suit, sleeves: "long", tie: pick(r, ["#2a2a2a", "#4a2c28", "#2f3a4a", "#5a4a30"]), inner: "#ebe4d4", buttons: "#1f1b17" },
      bottom: { kind: "trousers", color: shade(suit, 0.9) }, shoes: { kind: "shoes", color: "#1f1a16" },
      build: 0.94 + r() * 0.16, height: 0.97 + r() * 0.07, seed,
    },
    act: r() < 0.35 ? "handsBack" : "stand",
  };
}

/** a modern tourist: tees / shirts in muted colours, jeans / shorts, sneakers, backpacks, caps; most film with a phone */
export function personModern(seed: number, phones = 0.7): { spec: PersonSpec; act: CrowdAct } {
  const r = rnd(seed * 613 + 11);
  const head = pick(r, MONA_HEADS), shape = pick(r, ["round", "egg", "wide"] as const);
  const woman = r() < 0.5;
  const top = pick(r, ["#b9604e", "#4f6d8a", "#d8cfbd", "#6c7a55", "#2f2f33", "#a58a5d", "#8a5a6a", "#e2dccf", "#3d5560", "#b9a07a", "#7c6a8a", "#c2a48a"]);
  const shorts = r() < 0.3;
  const hairK = woman ? pick(r, ["long", "bun", "long"] as const) : pick(r, ["crop", "crop", "fringe"] as const);
  const cap = r() < 0.22;
  return {
    spec: {
      id: `mod-${seed}`, head, headShape: shape, face: { eyeScale: 0.98 + r() * 0.1, stubble: woman ? 0 : r() * 0.5, blush: woman ? 0.15 : 0 },
      brow: "#2a1e16", hair: { kind: hairK, color: pick(r, ["#2a1e16", "#4a3626", "#7a5a40", "#1d150f", "#a08060", "#5a4232"]) },
      hat: cap ? { kind: "ballCap", color: pick(r, ["#2b2f3a", "#b9b2a2", "#5a3a32", "#3d4a3a"]), band: "#d8d2c4" } : undefined,
      top: { kind: r() < 0.6 ? "tee" : "shirt", color: top, sleeves: r() < 0.6 ? "short" : "long", collar: false },
      bottom: { kind: shorts ? "shorts" : "trousers", color: pick(r, ["#3d4f6b", "#2b3445", "#5a6d85", "#9a8a6a", "#4a4a4a", "#6b5e4a"]) },
      shoes: { kind: "sneakers", color: pick(r, ["#e8e4dc", "#9a9a9a", "#3a3a3a", "#c9c2b2"]), sole: "#efebe4" },
      backpack: r() < 0.4 ? pick(r, ["#3a4450", "#6b5238", "#2b2b2b", "#7a4a3a", "#5c6b4a"]) : undefined,
      build: woman ? 0.9 + r() * 0.1 : 0.96 + r() * 0.16, height: woman ? 0.94 + r() * 0.06 : 0.98 + r() * 0.07, seed,
    },
    act: r() < phones ? (r() < 0.8 ? "phoneUp" : "phoneUpL") : r() < 0.3 ? "handsBack" : "stand",
  };
}
type Gen = (seed: number) => { spec: PersonSpec; act: CrowdAct; parasol?: string };

// ---------------------------------------------------------------- layouts
/** a queue along a polyline [x, z][] from its head (points[0]) backward, `abreast` people side by side, each facing
 *  toward the head; the first row faces `faceAt` if given */
export function queueLayout(points: [number, number][], n: number, gen: Gen, o: { spacing?: number; abreast?: number; gap?: number; jitter?: number; seed?: number; faceAt?: V3 } = {}): CrowdMember[] {
  const sp = o.spacing ?? 0.62, ab = o.abreast ?? 2, gap = o.gap ?? 0.6, jit = o.jitter ?? 0.08, r = rnd((o.seed ?? 1) * 31);
  const seg: { a: [number, number]; d: [number, number]; len: number; at: number }[] = [];
  let acc = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz);
    seg.push({ a, d: [dx / len, dz / len], len, at: acc }); acc += len;
  }
  const at = (s: number) => { const g = seg.find((q) => s <= q.at + q.len) ?? seg[seg.length - 1]; const u = s - g.at; return { x: g.a[0] + g.d[0] * u, z: g.a[1] + g.d[1] * u, d: g.d }; };
  const out: CrowdMember[] = [];
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / ab), col = i % ab, s = row * sp + (r() - 0.5) * jit;
    const q = at(Math.min(s, acc)), side = (col - (ab - 1) / 2) * gap;
    const x = q.x + -q.d[1] * side + (r() - 0.5) * jit, z = q.z + q.d[0] * side + (r() - 0.5) * jit;
    let yaw = (Math.atan2(-q.d[0], -q.d[1]) * 180) / Math.PI + (r() - 0.5) * 16;
    if (o.faceAt && row === 0) yaw = (Math.atan2(o.faceAt[0] - x, o.faceAt[2] - z) * 180) / Math.PI;
    const g = gen((o.seed ?? 1) * 10007 + i);
    out.push({ spec: g.spec, pos: [x, 0, z], yaw, act: g.act === "walk" ? "stand" : g.act, phase: r(), parasol: g.parasol });
  }
  return out;
}
/** a gathering in front of a target (e.g. the painting): people packed in an elliptic arc [rMin..rMax] around
 *  `target`, within ±arc/2 of the direction `dir` (degrees, 0 = +z), all facing the target */
export function gatherLayout(target: V3, n: number, gen: Gen, o: { rMin?: number; rMax?: number; dir?: number; arc?: number; minGap?: number; seed?: number } = {}): CrowdMember[] {
  const rMin = o.rMin ?? 1.2, rMax = o.rMax ?? 6, dir = ((o.dir ?? 0) * Math.PI) / 180, arc = ((o.arc ?? 140) * Math.PI) / 180, gap = o.minGap ?? 0.55;
  const r = rnd((o.seed ?? 1) * 53), pts: [number, number][] = [];
  const cell = gap, grid = new Map<string, [number, number][]>();
  const ok = (x: number, z: number) => {
    const cx = Math.floor(x / cell), cz = Math.floor(z / cell);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [px, pz] of grid.get(`${cx + i},${cz + j}`) ?? []) if ((px - x) ** 2 + (pz - z) ** 2 < gap * gap) return false;
    return true;
  };
  let tries = 0;
  while (pts.length < n && tries < n * 60) {
    tries++;
    const rad = Math.sqrt(rMin * rMin + r() * (rMax * rMax - rMin * rMin)), a = dir + (r() - 0.5) * arc;
    const x = target[0] + Math.sin(a) * rad, z = target[2] + Math.cos(a) * rad;
    if (!ok(x, z)) continue;
    pts.push([x, z]);
    const k = `${Math.floor(x / cell)},${Math.floor(z / cell)}`;
    grid.set(k, [...(grid.get(k) ?? []), [x, z]]);
  }
  pts.sort((p, q) => (p[0] - target[0]) ** 2 + (p[1] - target[2]) ** 2 - ((q[0] - target[0]) ** 2 + (q[1] - target[2]) ** 2));
  return pts.map(([x, z], i) => {
    const g = gen((o.seed ?? 1) * 7919 + i);
    const yaw = (Math.atan2(target[0] - x, target[2] - z) * 180) / Math.PI + (r() - 0.5) * 20;
    return { spec: g.spec, pos: [x, 0, z] as V3, yaw, act: g.act, phase: r(), parasol: g.parasol };
  });
}
/** a big field of people (a plaza seen from far away): jittered grid w x d centred at `c`; facing `faceAt` or random;
 *  `walkers` = share walking in random directions at walking speed */
export function fieldLayout(c: V3, w: number, d: number, n: number, gen: Gen, o: { faceAt?: V3; walkers?: number; seed?: number } = {}): CrowdMember[] {
  const r = rnd((o.seed ?? 1) * 101), cols = Math.max(1, Math.round(Math.sqrt((n * w) / d))), rows = Math.ceil(n / cols);
  const out: CrowdMember[] = [];
  for (let i = 0; i < n; i++) {
    const x = c[0] + ((i % cols) + 0.5 + (r() - 0.5) * 0.8) / cols * w - w / 2, z = c[2] + (Math.floor(i / cols) + 0.5 + (r() - 0.5) * 0.8) / rows * d - d / 2;
    const g = gen((o.seed ?? 1) * 4099 + i);
    const walk = r() < (o.walkers ?? 0);
    const yaw = walk || !o.faceAt ? r() * 360 : (Math.atan2(o.faceAt[0] - x, o.faceAt[2] - z) * 180) / Math.PI + (r() - 0.5) * 30;
    const vel: V3 | undefined = walk ? [Math.sin((yaw * Math.PI) / 180) * WALK.speed, 0, Math.cos((yaw * Math.PI) / 180) * WALK.speed] : undefined;
    out.push({ spec: g.spec, pos: [x, 0, z], yaw, act: walk ? "walk" : g.act, phase: r(), vel, parasol: g.parasol });
  }
  return out;
}

// ---------------------------------------------------------------- acts: poses for full people and the rig cache
const ACT_POSE: Record<CrowdAct, PoseInput> = {
  stand: "stand", handsBack: MONA_POSES.handsBack, walk: "walk", phoneUp: MONA_POSES.phoneUp, phoneUpL: MONA_POSES.phoneUpL, parasol: MONA_POSES.parasol,
};
/** <Person> props for a crowd member at time t (pose, held props); use for hand-placed near people too */
export function actProps(m: CrowdMember, t: number) {
  const tt = t + m.phase * 7;
  const pose = m.act === "walk" ? "walk" : ACT_POSE[m.act];
  const attach = m.act === "phoneUp" || m.act === "phoneUpL"
    ? (M: Mats) => <Phone matrix={phoneMatrix(M, m.act === "phoneUp" ? "R" : "L")} screen={m.screen ?? "glow"} />
    : m.act === "parasol" ? (M: Mats) => <Parasol matrix={parasolMatrix(M)} color={m.parasol} /> : undefined;
  return { pose, t: m.act === "walk" ? t + m.phase * WALK.period : tt, attach };
}
const WALK_PH = 12;
const RIGS = new Map<string, Mats>();
const actMats = (act: CrowdAct, t: number, phase: number): Mats => {
  let key: string = act, tt = 0;
  if (act === "walk") { const q = Math.floor((((t / WALK.period + phase) % 1) + 1) % 1 * WALK_PH); key = `walk:${q}`; tt = (q / WALK_PH) * WALK.period; }
  let m = RIGS.get(key);
  if (!m) { m = fk(stackRig(ACT_POSE[act], tt)); RIGS.set(key, m); }
  return m;
};

// ---------------------------------------------------------------- lite / far geometry
type Tier = "lite" | "far";
const capsule = (r: number, L: number, cs: number, rs: number) => P.geo(`m2cap:${r}:${L}:${cs}:${rs}`, () => { const g = new THREE.CapsuleGeometry(r, L, cs, rs); g.translate(0, -L / 2, 0); return g; });
const G = {
  head: (t: Tier) => P.geo(`m2chead:${t}`, () => new THREE.SphereGeometry(DIM.headR, t === "lite" ? 22 : 12, t === "lite" ? 16 : 9)),
  torso: (t: Tier) => P.lathe(`m2ctorso${t}`, P.TORSO, 1, 1, t === "lite" ? 18 : 10),
  hips: (t: Tier) => P.lathe(`m2chips${t}`, P.HIPS, 1, 1, t === "lite" ? 16 : 10),
  skirt: (k: string, t: Tier) => P.lathe(`m2cskirt:${k}:${t}`, SKIRTS[k].prof, 1, 1, t === "lite" ? 20 : 12),
  hair: (kind: string, t: Tier) => P.geo(`m2chair:${kind}:${t}`, () => {
    const R = DIM.headR * 1.035, s = t === "lite" ? 18 : 10;
    const cap = new THREE.SphereGeometry(R, s, 8, 0, Math.PI * 2, 0, kind === "fringe" ? 0.44 * Math.PI : 0.4 * Math.PI);
    cap.rotateX(kind === "fringe" ? -0.15 : -0.42);
    const parts: THREE.BufferGeometry[] = [cap];
    if (kind === "long") { const b = new THREE.CylinderGeometry(R * 0.9, R * 0.95, R * 0.9, s, 1, true, Math.PI / 2 + 0.6, Math.PI * 2 - 1.2); b.translate(0, -R * 0.25, 0); parts.push(b); }
    if (kind === "bun") { const b = new THREE.SphereGeometry(0.34 * DIM.headR, 10, 8); b.translate(0, 0.6 * DIM.headR, -0.86 * DIM.headR); parts.push(b); }
    const g = P.mergeGeos(parts); g.computeVertexNormals(); return g;
  }),
  upper: (t: Tier) => capsule(0.064, DIM.upper, 2, t === "lite" ? 8 : 5),
  fore: (t: Tier) => capsule(0.056, DIM.fore, 2, t === "lite" ? 8 : 5),
  thigh: (t: Tier) => capsule(0.084, DIM.thigh, 2, t === "lite" ? 8 : 5),
  shin: (t: Tier) => capsule(0.072, DIM.shin, 2, t === "lite" ? 8 : 5),
  hand: () => P.geo("m2chand", () => new THREE.SphereGeometry(0.046, 8, 6)),
  foot: () => P.rbox(0.12, 0.085, 0.2, 0.03, 2),
  pack: () => P.rbox(0.3, 0.34, 0.15, 0.05, 2),
  phone: () => P.rbox(0.072, 0.142, 0.011, 0.005, 1),
  screen: () => P.geo("m2cscreen", () => { const g = new THREE.PlaneGeometry(0.062, 0.128); g.rotateY(Math.PI); g.translate(0, 0, -0.0058); return g; }),
  canopy: () => parasolCanopy(),
  shaft: () => P.geo("m2cshaft", () => { const g = new THREE.CylinderGeometry(0.008, 0.008, 1.1, 5); g.translate(0, 0.43, 0); return g; }),
};
type MatKind = "cloth" | "clothDS" | "head" | "screen";
const MATS: Partial<Record<MatKind, THREE.Material>> = {};
const matOf = (k: MatKind) => (MATS[k] ??= k === "head" ? new THREE.MeshStandardMaterial({ roughness: 0.8, map: PM.crowdFaceTexture() })
  : k === "screen" ? new THREE.MeshStandardMaterial({ color: "#000000", emissive: "#d7e6ff", emissiveIntensity: 1.9, roughness: 0.3 })
    : new THREE.MeshStandardMaterial({ roughness: 0.9, side: k === "clothDS" ? THREE.DoubleSide : THREE.FrontSide }));

// one part of one member: geometry key, which bone it rides on (or the person root), local matrix, colour
type Part = { gk: string; geo: THREE.BufferGeometry; mat: MatKind; bone: Bone | "root"; local: THREE.Matrix4; color: string };
const M4 = (p: V3 = [0, 0, 0], r: V3 = [0, 0, 0], s: V3 | number = 1) => new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), typeof s === "number" ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s));
const HS: V3 = [1, 1.02, 0.98];
const propLocal = new Map<string, THREE.Matrix4>();
/** the parts of one member at a tier */
function partsOf(m: CrowdMember, tier: Tier): Part[] {
  const s = m.spec, w = s.build ?? 1, out: Part[] = [];
  const add = (gk: string, geo: THREE.BufferGeometry, mat: MatKind, bone: Bone | "root", local: THREE.Matrix4, color: string) => out.push({ gk, geo, mat, bone, local, color });
  const skin = s.head, top = s.top.color, bot = s.bottom.color;
  const headM = M4([0, DIM.headC, 0]);
  add(`head:${tier}`, G.head(tier), "head", "head", headM, skin);
  const hat = s.hat && PM.monaHat(s.hat.kind);
  const hs = headM.clone().multiply(M4([0, 0, 0], [0, 0, 0], HS));
  if (s.hair && s.hair.kind !== "none" && s.hat?.kind !== "moto") add(`hair:${s.hair.kind}:${tier}`, G.hair(s.hair.kind, tier), "clothDS", "head", hs, s.hair.color);
  if (hat) for (const h of hat) {
    const col = h.role === "hat" ? s.hat!.color : h.role === "band" ? s.hat!.band ?? shade(s.hat!.color, 0.75) : h.role === "visor" ? "#16181c" : s.hat!.peak ?? (h.role === "peak" ? "#2a2622" : "#d8cfc0");
    add(`hat:${s.hat!.kind}:${h.key}`, h.g, "clothDS", "head", hs.clone().multiply(M4(h.pos, h.rot, h.scale ?? 1)), col);
  }
  if (s.beard && tier === "lite") add(`beard:${s.beard.kind}`, PM.beardGeo(s.beard.kind), "clothDS", "head", hs, s.beard.color);
  add(`torso:${tier}`, G.torso(tier), "cloth", "spine", M4([0, 0, 0], [0, 0, 0], [P.TORSO_SX * w, 1, P.TORSO_SZ * w]), top);
  const sk = SKIRTS[s.top.kind];
  if (sk) add(`skirt:${s.top.kind}:${tier}`, G.skirt(s.top.kind, tier), "clothDS", "pelvis", M4([0, 0, 0], [0, 0, 0], [1.04 * w * 1.03, 1, 0.74 * w * 1.08]), s.top.kind === "dress" ? bot : top);
  else add(`hips:${tier}`, G.hips(tier), "cloth", "pelvis", M4([0, 0, 0], [0, 0, 0], [1.04 * w, 1, 0.74 * w]), bot);
  const sleeveLong = s.top.sleeves === "long";
  for (const [sh, el, ha] of [["shL", "elL", "haL"], ["shR", "elR", "haR"]] as [Bone, Bone, Bone][]) {
    add(`upper:${tier}`, G.upper(tier), "cloth", sh, M4([0, 0, 0], [0, 0, 0], [w, 1, w]), top);
    add(`fore:${tier}`, G.fore(tier), "cloth", el, M4([0, 0, 0], [0, 0, 0], [w, 1, w]), sleeveLong ? top : skin);
    if (tier === "lite") add("hand", G.hand(), "cloth", ha, M4([0, -0.045, 0.004]), skin);
  }
  for (const [hip, kn, ft] of [["hipL", "knL", "ftL"], ["hipR", "knR", "ftR"]] as [Bone, Bone, Bone][]) {
    add(`thigh:${tier}`, G.thigh(tier), "cloth", hip, M4([0, 0, 0], [0, 0, 0], [w, 1, w]), bot);
    add(`shin:${tier}`, G.shin(tier), "cloth", kn, M4([0, 0, 0], [0, 0, 0], [w, 1, w]), s.bottom.kind === "shorts" ? skin : bot);
    if (tier === "lite") add("foot", G.foot(), "cloth", ft, M4([0, -DIM.ankle + 0.045, 0.035], [0, 0, 0], [w, 1, 1]), s.shoes.color);
  }
  if (s.backpack) add("pack", G.pack(), "cloth", "spine", M4([0, 0.16, -0.21 * P.TORSO_SZ * w - 0.075]), s.backpack);
  // held props, as locals of the hand bone (static acts only)
  const prop = (key: string, side: "L" | "R", mk: (M: Mats) => THREE.Matrix4) => {
    const k = `${m.act}:${key}`;
    let L = propLocal.get(k);
    if (!L) { const M = actMats(m.act, 0, 0); L = (side === "L" ? M.haL : M.haR).clone().invert().multiply(mk(M)); propLocal.set(k, L); }
    return L;
  };
  if (m.act === "phoneUp" || m.act === "phoneUpL") {
    const side = m.act === "phoneUp" ? "R" : "L", L = prop("phone", side, (M) => phoneMatrix(M, side));
    add("phone", G.phone(), "cloth", side === "R" ? "haR" : "haL", L, "#1c1d21");
    add("screen", G.screen(), "screen", side === "R" ? "haR" : "haL", L, "#ffffff");
  }
  if (m.act === "parasol") {
    const L = prop("parasol", "R", (M) => parasolMatrix(M));
    add("canopy", G.canopy(), "clothDS", "haR", L, m.parasol ?? "#e6dcc8");
    add("shaft", G.shaft(), "cloth", "haR", L, "#5b4530");
  }
  return out;
}

// ---------------------------------------------------------------- the instanced body of a crowd
type Plan = { meshes: THREE.InstancedMesh[]; slots: { mesh: number; idx: number; member: number; bone: Bone | "root"; local: THREE.Matrix4 }[] };
const InstancedCrowd: React.FC<{ members: CrowdMember[]; tiers: (Tier | null)[]; planKey: string; t: number; shadows: boolean; sway: number }> = ({ members, tiers, planKey, t, shadows, sway }) => {
  const plan = useMemo<Plan>(() => {
    const groups = new Map<string, { geo: THREE.BufferGeometry; mat: MatKind; items: { member: number; bone: Bone | "root"; local: THREE.Matrix4; color: string }[] }>();
    members.forEach((m, i) => {
      const tier = tiers[i];
      if (!tier) return;
      for (const p of partsOf(m, tier)) {
        const k = `${p.gk}|${p.mat}`;
        let g = groups.get(k);
        if (!g) { g = { geo: p.geo, mat: p.mat, items: [] }; groups.set(k, g); }
        g.items.push({ member: i, bone: p.bone, local: p.local, color: p.color });
      }
    });
    const meshes: THREE.InstancedMesh[] = [], slots: Plan["slots"] = [];
    const c = new THREE.Color();
    for (const g of groups.values()) {
      const im = new THREE.InstancedMesh(g.geo, matOf(g.mat), g.items.length);
      im.frustumCulled = false;
      g.items.forEach((it, j) => { im.setColorAt(j, c.set(it.color)); slots.push({ mesh: meshes.length, idx: j, member: it.member, bone: it.bone, local: it.local }); });
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      meshes.push(im);
    }
    return { meshes, slots };
  }, [planKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => plan.meshes.forEach((m) => m.dispose()), [plan]);

  // matrices, this frame
  const root = new THREE.Matrix4(), tmp = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const roots: (THREE.Matrix4 | null)[] = members.map(() => null);
  const mats: (Mats | null)[] = members.map(() => null);
  for (const sl of plan.slots) {
    const m = members[sl.member];
    let R = roots[sl.member];
    if (!R) {
      const v = m.vel, x = m.pos[0] + (v ? v[0] * t : 0), z = m.pos[2] + (v ? v[2] * t : 0);
      const yaw = m.yaw + (m.act === "walk" ? 0 : sway * Math.sin(t * 0.55 + m.phase * 40));
      const s = (m.scale ?? 1) * (m.spec.height ?? 1);
      R = new THREE.Matrix4().compose(new THREE.Vector3(x, m.pos[1], z), q.setFromAxisAngle(up, (yaw * Math.PI) / 180), new THREE.Vector3(s, s, s));
      roots[sl.member] = R;
      mats[sl.member] = actMats(m.act, t, m.phase);
    }
    if (sl.bone === "root") root.copy(R).multiply(sl.local);
    else root.copy(R).multiply(tmp.copy(mats[sl.member]![sl.bone])).multiply(sl.local);
    plan.meshes[sl.mesh].setMatrixAt(sl.idx, root);
  }
  for (const im of plan.meshes) { im.instanceMatrix.needsUpdate = true; im.castShadow = shadows; im.receiveShadow = shadows; }
  return <>{plan.meshes.map((im, i) => <primitive key={i} object={im} dispose={null} />)}</>;
};

// ---------------------------------------------------------------- the crowd
export type CrowdProps = {
  members: CrowdMember[];
  t: number;                 // seconds (walk cycles, idle sway, blinks)
  near?: number;             // members closer than this (m) to the LOD cameras are full <Person>s (default 0)
  maxFull?: number;          // cap on full people (default 16)
  far?: number;              // beyond this (m) the far tier is used (default 30)
  cams?: V3[];               // LOD camera positions (default: the shot's first camera); pass the shot's key positions for long moves
  shadows?: boolean;         // default true
  sway?: number;             // idle yaw sway, degrees (default 2.5)
};
export const Crowd: React.FC<CrowdProps> = ({ members, t, near = 0, maxFull = 16, far = 30, cams, shadows = true, sway = 2.5 }) => {
  let st: ReturnType<typeof useStage> | null = null;
  try { st = useStage(); } catch { st = null; }
  const eyes: V3[] = cams ?? (st ? [st.cam0.pos] : [[0, 1.6, 10]]);
  const camKey = eyes.map((e) => e.map((v) => v.toFixed(1)).join(",")).join(";");
  const lod = useMemo(() => {
    const d = members.map((m) => Math.min(...eyes.map((e) => Math.hypot(m.pos[0] - e[0], m.pos[1] + 1.2 - e[1], m.pos[2] - e[2]))));
    const order = members.map((_, i) => i).filter((i) => members[i].full || d[i] < near).sort((a, b) => Number(!!members[b].full) - Number(!!members[a].full) || d[a] - d[b]).slice(0, maxFull);
    const full = new Set(order);
    const tiers = members.map((_, i) => (full.has(i) ? null : d[i] > far ? "far" : "lite") as Tier | null);
    return { full: order, tiers, key: `${members.length}:${hashId(tiers.map((x) => (x ? x[0] : "F")).join(""))}:${camKey}:${near}:${far}` };
  }, [members, camKey, near, far, maxFull]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <InstancedCrowd members={members} tiers={lod.tiers} planKey={`${lod.key}|${members.length}|${members[0]?.spec.id}`} t={t} shadows={shadows} sway={sway} />
      {lod.full.map((i) => {
        const m = members[i], a = actProps(m, t);
        const v = m.vel;
        return <Person key={`${m.spec.id}:${i}`} spec={m.spec} {...a} expr={m.expr ?? "neutral"} shadows={shadows}
          position={[m.pos[0] + (v ? v[0] * t : 0), m.pos[1], m.pos[2] + (v ? v[2] * t : 0)]} rotationY={m.yaw + (m.act === "walk" ? 0 : sway * Math.sin(t * 0.55 + m.phase * 40))} scale={m.scale} />;
      })}
    </>
  );
};
export { MONA_EXPRS };
