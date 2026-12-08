// Beat dump for the sound of video 02 "Mona Lisa": every frame the sound syncs to, read straight from the edit (the
// same TS modules the render uses), so a new voice take or a re-timed shot moves the sound with it. Bundled with the
// app's esbuild and run in node by beats_mona.py -> videos/02-monalisa/audio/beats.json. Read-only: imports, never edits.
// v2 (2026-11-30): robust while the edit is being rebuilt - every module is required on its own inside try/catch, so a
// shot file that still anchors to a removed word only loses its own data (listed in `errors`):
//   static   SEG / TOTAL / VOICE_END (timeline.ts, must load), the shot table (Gh02, or whatever of shotsA / B / C
//            loads), every exported beat table of the monalisa modules (any exported object of numbers, e.g. H, S2, BA,
//            BC, REVEAL_TIMES; numeric scalars like IMPACT_F), the year keys
//   frames   the camera of the shot on screen (smoothed like the render when the engine has cameraSmooth) and every
//            walking Person of that shot: the scene tree is expanded shallowly (function components called with a stub
//            hook dispatcher, three.js groups composed) - only <Person> elements are collected: key, feet position
//            (world), walk phase t and walk weight. Components that need the canvas throw and are skipped.
import * as React from "../../app/node_modules/react/index.js";
import * as THREE from "../../app/node_modules/three";
import { SEG, TOTAL, VOICE_END, FPS } from "../../app/src/videos/monalisa/timeline";

type Mod = Record<string, unknown>;
const errors: string[] = [];
const load = (name: string, fn: () => Mod): Mod | null => {
  try { return fn(); } catch (e) { errors.push(`${name}: ${String((e as Error)?.message ?? e).slice(0, 160)}`); return null; }
};
/* eslint-disable @typescript-eslint/no-require-imports */
const MODS: Record<string, Mod | null> = {
  shotsA_hook: load("shotsA_hook", () => require("../../app/src/videos/monalisa/shotsA_hook")),
  shotsA_salon: load("shotsA_salon", () => require("../../app/src/videos/monalisa/shotsA_salon")),
  shotsA_stairs: load("shotsA_stairs", () => require("../../app/src/videos/monalisa/shotsA_stairs")),
  shotsA_police: load("shotsA_police", () => require("../../app/src/videos/monalisa/shotsA_police")),
  shotsA_posters: load("shotsA_posters", () => require("../../app/src/videos/monalisa/shotsA_posters")),
  shotsB_attic: load("shotsB_attic", () => require("../../app/src/videos/monalisa/shotsB_attic")),
  shotsB_trip: load("shotsB_trip", () => require("../../app/src/videos/monalisa/shotsB_trip")),
  shotsB_reason: load("shotsB_reason", () => require("../../app/src/videos/monalisa/shotsB_reason")),
  shotsC_beats: load("shotsC_beats", () => require("../../app/src/videos/monalisa/shotsC_beats")),
  shotsC_night: load("shotsC_night", () => require("../../app/src/videos/monalisa/shotsC_night")),
  shotsC_today: load("shotsC_today", () => require("../../app/src/videos/monalisa/shotsC_today")),
  reveal: load("reveal", () => require("../../app/src/videos/monalisa/reveal")),
  overlays: load("overlays", () => require("../../app/src/videos/monalisa/overlays")),
};
const PersonMod = load("Person", () => require("../../app/src/cast3d/Person"));
const RigMod = load("rig", () => require("../../app/src/cast3d/rig"));
const CamMod = load("camera", () => require("../../app/src/engine/camera"))!;
const StageMod = load("Stage", () => require("../../app/src/engine/Stage"));

// ---------------------------------------------------------------- the shot table
type ShotT = { id: string; from: number; to: number; xfade?: number; smooth?: number; cam: unknown[]; kicks?: unknown; scene: (c: unknown) => unknown };
let SHOTS: ShotT[] = [];
let shotSource = "Gh02";
const gh = load("Gh02", () => require("../../app/src/videos/monalisa/Gh02"));
if (gh && Array.isArray(gh.GH02_SHOTS)) SHOTS = gh.GH02_SHOTS as ShotT[];
else {
  shotSource = "parts";
  const parts: [string, () => ShotT[]][] = [
    ["shotsA", () => (require("../../app/src/videos/monalisa/shotsA").shotsAShots as () => ShotT[])()],
    ["shotsB", () => (require("../../app/src/videos/monalisa/shotsB").shotsBShots as () => ShotT[])()],
    ["shotsC", () => (require("../../app/src/videos/monalisa/shotsC").shotsCShots as () => ShotT[])()],
  ];
  for (const [name, fn] of parts) {
    try { SHOTS.push(...fn().map((s) => ({ ...s, smooth: s.smooth ?? 12 }))); } catch (e) { errors.push(`${name} table: ${String((e as Error)?.message ?? e).slice(0, 160)}`); }
  }
  SHOTS.sort((a, b) => a.from - b.from);
}

// ---------------------------------------------------------------- beat tables: every exported object of numbers
const tables: Record<string, Record<string, number>> = {};
const scalars: Record<string, number> = {};
for (const [file, m] of Object.entries(MODS)) {
  if (!m) continue;
  for (const [k, v] of Object.entries(m)) {
    if (typeof v === "number" && Number.isFinite(v) && /^[A-Z][A-Z0-9_]*$/.test(k)) scalars[k] = v;
    else if (v && typeof v === "object" && !Array.isArray(v)) {
      const nums: Record<string, number> = {};
      for (const [kk, vv] of Object.entries(v as Record<string, unknown>)) {
        if (typeof vv === "number" && Number.isFinite(vv)) nums[kk] = vv;
        else if (Array.isArray(vv) && vv.length === 2 && vv.every((x) => typeof x === "number")) { nums[`${kk}0`] = vv[0]; nums[`${kk}1`] = vv[1]; }
      }
      const nk = Object.keys(nums).length, all = Object.keys(v as object).length;
      if (nk >= 2 && nk >= 0.6 * all) tables[k] = nums;            // a beat table (not a spec / material / pose object)
    }
  }
  void file;
}

// ---------------------------------------------------------------- a stub hook dispatcher (no rendering, no effects)
const RI = (React as unknown as Record<string, { H: unknown }>).__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE;
const id = <T,>(v: T) => v;
const STUB = {
  useMemo: (f: () => unknown) => f(), useCallback: id, useState: (v: unknown) => [typeof v === "function" ? (v as () => unknown)() : v, () => {}],
  useRef: (v: unknown) => ({ current: v }), useEffect: () => {}, useLayoutEffect: () => {}, useInsertionEffect: () => {},
  useContext: (c: { _currentValue: unknown }) => c._currentValue, useReducer: (_r: unknown, i: unknown, init?: (x: unknown) => unknown) => [init ? init(i) : i, () => {}],
  useId: () => "id", useSyncExternalStore: (_s: unknown, g: () => unknown) => g(), useDebugValue: () => {}, useTransition: () => [false, (f: () => void) => f()],
  useDeferredValue: id, useImperativeHandle: () => {}, use: (p: { _currentValue?: unknown }) => p?._currentValue,
};
const Person = PersonMod?.Person;
type Found = { key: string; pos: number[]; t: number; w: number };
const V = new THREE.Vector3();
function walkWeight(pose: unknown, t0: number): [number, number] | null {
  const L = (Array.isArray(pose) ? pose : [pose]) as ({ pose?: unknown; w?: number; t?: number; mask?: string } | string)[];
  const norm = L.map((l) => (typeof l === "string" ? { pose: l } : l ?? {}));
  if (!norm.length || norm[0].pose !== "walk") return null;
  let w = 1;
  const t = norm[0].t ?? t0;
  for (let i = 1; i < norm.length; i++) {
    const l = norm[i];
    if (l.mask && !/leg|lower|all/i.test(l.mask)) continue;     // arms / upper-body layers leave the legs walking
    w *= 1 - Math.min(1, Math.max(0, l.w ?? 1));
  }
  return [t, w];
}
function expand(node: unknown, M: THREE.Matrix4, out: Found[], seen: Map<string, number>, depth = 0): void {
  if (node == null || typeof node !== "object") return;
  if (Array.isArray(node)) { for (const n of node) expand(n, M, out, seen, depth); return; }
  const el = node as { type?: unknown; props?: Record<string, unknown> };
  if (!el.type || !el.props) return;
  const P = el.props;
  if (Person && el.type === Person) {
    const ww = walkWeight(P.pose, (P.t as number) ?? 0);
    if (!ww) return;
    const spec = P.spec as { id?: string } | undefined;
    const base = spec?.id ?? "p";
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    const p = (P.position as number[]) ?? [0, 0, 0];
    V.set(p[0], p[1], p[2]).applyMatrix4(M);
    out.push({ key: n ? `${base}#${n}` : base, pos: [+V.x.toFixed(3), +V.y.toFixed(3), +V.z.toFixed(3)], t: +ww[0].toFixed(4), w: +ww[1].toFixed(3) });
    return;
  }
  if (depth > 60) return;
  const T = el.type as { (p: unknown): unknown; render?: (p: unknown, r: unknown) => unknown; type?: unknown };
  try {
    if (typeof T === "function") return expand(T(P), M, out, seen, depth + 1);
    if (typeof T === "object" && T.render) return expand(T.render(P, null), M, out, seen, depth + 1);
    if (typeof T === "object" && typeof T.type === "function") return expand((T.type as (p: unknown) => unknown)(P), M, out, seen, depth + 1);
  } catch {
    return;                                                    // needs the canvas / the DOM: not a cast member
  }
  let M2 = M;
  if (el.type === "group" && (P.position || P.rotation || P.scale || P.matrix)) {
    const L = new THREE.Matrix4();
    if (P.matrix && (P.matrix as { elements?: number[] }).elements) L.fromArray((P.matrix as { elements: number[] }).elements);
    else {
      const pp = (P.position as number[]) ?? [0, 0, 0], rr = (P.rotation as number[]) ?? [0, 0, 0];
      const s = P.scale as number | number[] | undefined, ss = typeof s === "number" ? [s, s, s] : s ?? [1, 1, 1];
      L.compose(new THREE.Vector3(pp[0], pp[1], pp[2]), new THREE.Quaternion().setFromEuler(new THREE.Euler(rr[0], rr[1], rr[2])), new THREE.Vector3(ss[0], ss[1], ss[2]));
    }
    M2 = M.clone().multiply(L);
  }
  expand(P.children, M2, out, seen, depth + 1);
}

// ---------------------------------------------------------------- per frame
type Cam = { pos: ArrayLike<number>; look: ArrayLike<number>; fov: number };
const camOf = (s: ShotT, f: number): Cam => {
  const sm = s.smooth ?? 12;
  if (sm > 0 && typeof CamMod.cameraSmooth === "function") return (CamMod.cameraSmooth as (...a: unknown[]) => Cam)(s.cam, f, s.kicks, sm, s.from, s.to);
  return (CamMod.cameraAt as (...a: unknown[]) => Cam)(s.cam, f, s.kicks);
};
const layers = (f: number): { shot: ShotT; alpha: number }[] => {
  const i = SHOTS.findIndex((s) => f >= s.from && f < s.to);
  if (i < 0) return [];
  const s = SHOTS[i];
  if (i > 0 && s.xfade && f < s.from + s.xfade && SHOTS[i - 1].to === s.from) return [{ shot: SHOTS[i - 1], alpha: 1 }, { shot: s, alpha: (f - s.from + 1) / (s.xfade + 1) }];
  return [{ shot: s, alpha: 1 }];
};
void StageMod;
const r3 = (v: ArrayLike<number>) => [0, 1, 2].map((i) => +(+v[i]).toFixed(3));
const yearAt = MODS.overlays?.yearAt as ((f: number) => number | null) | undefined;
const eraAt = MODS.shotsC_today?.eraAt as ((f: number) => number) | undefined;
const prevH = RI.H;
RI.H = STUB;
const cams: unknown[] = [], walkers: Found[][] = [], shotAt: (string | number | null)[][] = [], era: number[] = [], years: (number | null)[] = [];
let walkErr = 0;
for (let f = 0; f < TOTAL; f++) {
  const L = layers(f);
  if (!L.length) { cams.push(null); shotAt.push([null, 0]); walkers.push([]); }
  else {
    const top = L[L.length - 1];
    try { const c = camOf(top.shot, f); cams.push([r3(c.pos), r3(c.look), +c.fov.toFixed(2)]); } catch { cams.push(null); }
    shotAt.push([top.shot.id, +top.alpha.toFixed(3)]);
    const out: Found[] = [];
    for (const { shot } of L) {
      try {
        const cc = camOf(shot, f);
        expand(shot.scene({ f, lf: f - shot.from, cam: cc, shot }), new THREE.Matrix4(), out, new Map());
      } catch {
        walkErr++;
      }
    }
    walkers.push(out);
  }
  let e = 0;
  try { e = eraAt ? eraAt(f) : 0; } catch { e = 0; }
  era.push(+e.toFixed(4));
  let y: number | null = null;
  try { y = yearAt ? yearAt(f) : null; } catch { y = null; }
  years.push(y);
}
RI.H = prevH;
console.log(JSON.stringify({
  FPS, SEG, TOTAL, VOICE_END, WALK: (RigMod?.WALK as unknown) ?? { period: 1.05, speed: 0.78 }, errors, shotSource, walkErr,
  YEAR_KEYS: (MODS.overlays?.YEAR_KEYS as unknown) ?? [],
  shots: SHOTS.map((s) => [s.id, s.from, s.to, s.xfade ?? 0]),
  tables, scalars,
  frames: { cam: cams, shot: shotAt, walkers, era, years },
}));
