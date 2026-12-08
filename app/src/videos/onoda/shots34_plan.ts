// Shots 3-4 plan (pure math, no React): beats, where everyone sits in the campfire glade, who does what on which frame,
// time of day / rain / age curves and the one continuous camera (shot 3 orbit -> shot 4 stop, dolly, turn away).
// Glade frame (world/campfire.tsx): fire at the origin, ground y = 0, the village path / gap toward +x.
// Orbit angles: a = 0 on the +z side, 90 on the +x side (path), position = (R sin a, H, R cos a).
// Blocking: the hero sits on the ground on the -x side facing the fire and the path (a = 270). His men sit on short
// logs: A on his right (350), B on his left (228), C on his right (305). A is quietly gone while the camera looks at
// the family on the path; B and C sit through the time-lapse and vanish in one flash on "two of his men were SHOT"
// (seen from the top-down crane). The traveler walks up the path in shot 4 and sits on the ground across the fire.
// Owner notes 2026-11-29: the family beat must read (faces), no wandering companion, tighter purposeful moves, a real
// day/night/weather time-lapse on "search parties hunted him for decades".
import * as THREE from "three";
import { glide, ease } from "../../engine/camera";
import type { CamState, V3 } from "../../engine/camera";
import { personPoint, headWorld } from "../../cast3d/Person";
import type { PersonProps } from "../../cast3d/Person";
import type { PoseDef, PoseInput, IK } from "../../cast3d/rig";
import { DIM, WALK } from "../../cast3d/rig";
import type { ExprInput, ExprName } from "../../cast3d/face";
import { HERO, COMPANIONS, TRAVELER } from "../../cast3d/cast";
import { SEG, T } from "./timeline";
import { daysSmooth, DAYS_FOUND } from "./overlays";

const at = T.at;
export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const ramp = (f: number, a: number, b: number) => clamp01((f - a) / Math.max(1, b - a));
export const sramp = (f: number, a: number, b: number) => glide(ramp(f, a, b));
export const mix3 = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const D2R = Math.PI / 180;
/** keys [[frame, value]] with smootherstep between keys */
export function tw(f: number, keys: [number, number][], e: (u: number) => number = glide) {
  if (f <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (f < keys[i][0]) return lerp(keys[i - 1][1], keys[i][1], e((f - keys[i - 1][0]) / Math.max(1, keys[i][0] - keys[i - 1][0])));
  return keys[keys.length - 1][1];
}
type P3 = V3 | ((f: number) => V3);
const v3 = (p: P3, f: number) => (typeof p === "function" ? p(f) : p);
/** moving 3D keys: glides from the value of key i (evaluated at f) to key i+1 */
export function tw3(f: number, keys: [number, P3][], e: (u: number) => number = glide): V3 {
  if (f <= keys[0][0]) return v3(keys[0][1], f);
  for (let i = 1; i < keys.length; i++) if (f < keys[i][0]) return mix3(v3(keys[i - 1][1], f), v3(keys[i][1], f), e((f - keys[i - 1][0]) / Math.max(1, keys[i][0] - keys[i - 1][0])));
  return v3(keys[keys.length - 1][1], f);
}
/** expression crossfades: [[frame, expr]], each change blends over `w` frames starting at its frame */
export function exprAt(f: number, keys: [number, ExprName][], w = 12): ExprInput {
  let i = 0;
  while (i + 1 < keys.length && f >= keys[i + 1][0]) i++;
  const k = ramp(f, keys[i][0], keys[i][0] + w);
  if (i === 0 || k >= 1) return keys[i][1];
  return [[keys[i - 1][1], 1 - k], [keys[i][1], k]];
}

// ================================================================ beats (absolute frames, all from words)
export const B = {
  start: SEG.years,                 // flame fills the frame
  over: at("over#1"),
  planes: at("planes#1"),           // papers start falling through the canopy hole
  papers: at("papers#1"),
  catchF: at("saying#1") + 16,      // a paper drifts into his hands
  read0: at("taught#1") - 6,
  wind: at("called#1") - 4,         // he winds up ...
  release: at("called#1") + 5,      // ... and flicks it into the fire
  inFire: at("trick#1>") - 2,
  father: at("father#1"),
  calls: at("called#2"),
  loud: at("loudspeakers#1"),
  away: at("even#1") + 2,           // he turns away from the voices
  trick2: at("trick#2>"),
  search: at("search#1"),
  two: at("two#1"),
  shot: at("shot#1"),
  flip: at("shot#1") - 4,           // B and C are gone from here (a light flash, seen from above)
  tl0: at("trick#2>") + 6,          // the time-lapse: day / night / weather cycling
  tl1: at("two#1") - 20,
  japan: at("japan#1"),             // the torn newspaper blows in
  dead: at("dead#1"),               // it catches fire
  around: at("around#1"),           // dusk: the empty village path
  lives: at("lives#1"),
  war3: at("war#3"),
  believed: at("believed#1"),
  traveler: SEG.traveler,
  y1974: at("1974#1"),
  young: at("young#1"),
  found: at("found#1"),
  simply: at("simply#1"),
  truth: at("truth#1>"),
  gave: at("gave#1"),
  only: at("only#2"),
  stop: at("stop#1"),
  inP: at("in#6"),
  end: SEG.lastOrder,
};

// ================================================================ where everyone is
/** a point on the glade circle at orbit angle a (deg), radius r */
export const onCircle = (a: number, r: number, y = 0): V3 => [r * Math.sin(a * D2R), y, r * Math.cos(a * D2R)];
export const HERO_AT: V3 = [-1.3, 0, 0];       // on the ground at the fire, facing +x (fire, then the path)
export const HERO_ROT = 90;
/** short sitting logs (1 m) for his three men, tangent to the circle; seat top ~0.344 m */
export const LOG_R = 1.95, LOG_LEN = 1.0, LOG_RAD = 0.2;
export const LOGS = [{ a: 350 }, { a: 228 }, { a: 305 }].map((l, i) => ({ ...l, at: onCircle(l.a, LOG_R), rot: l.a * D2R, seed: 3 + i }));
/** the log seat is a little higher than the "sitLog" pose expects: a matching pose */
export const SIT_HIGH: PoseDef = {
  root: [0, -0.1, -0.03], spine: [12, 0, 0], neck: [3, 0, 0], head: [-5, 0, 0],
  hipL: [-72, 0, 9], knL: 76, ftL: -4, hipR: [-72, 0, -9], knR: 76, ftR: -4,
  ikL: { hand: [0.08, 0.46, 0.25], pole: [0.6, 0.4, 0.0], rot: [0, -20, 0] },
  ikR: { hand: [-0.08, 0.46, 0.25], pole: [-0.6, 0.4, 0.0], rot: [0, 20, 0] },
};
export const seatOf = (i: number) => ({ at: onCircle(LOGS[i].a, LOG_R + 0.03), rot: LOGS[i].a + 180 });

// ================================================================ time of day, rain, age
/** 0 night .. 1 dusk .. 2 day: night (papers, the family) -> a time-lapse on "search parties hunted him for decades"
 *  (day, dusk, night, rain, day, dusk, night in rain, day) -> day (newspaper) -> dusk (the path) -> night (traveler) */
const TL = B.tl0;
export const todAt = (f: number) => tw(f, [[0, 0], [TL, 0], [TL + 7, 2], [TL + 14, 2], [TL + 19, 1], [TL + 24, 0], [TL + 36, 0], [TL + 42, 2], [TL + 49, 1.1],
  [TL + 54, 0], [TL + 66, 0], [TL + 73, 2], [1150, 2], [1186, 1], [1262, 1], [1316, 0]]);
export const rainAt = (f: number) => tw(f, [[0, 0], [TL + 10, 0], [TL + 14, 0.9], [TL + 26, 0.9], [TL + 31, 0], [TL + 44, 0], [TL + 48, 0.3], [TL + 54, 1],
  [TL + 66, 1], [TL + 72, 0]]);
export const windAt = (f: number) => tw(f, [[0, 0.3], [TL, 0.3], [TL + 14, 0.7], [TL + 64, 0.7], [TL + 80, 0.55], [1175, 0.35]]);
const flare = (f: number, f0: number, k: number) => (f < f0 ? 0 : k * (1 - Math.exp(-(f - f0) / 3)) * Math.exp(-(f - f0) / 16));
export const fireAt = (f: number) => tw(f, [[0, 0.84], [TL, 0.84], [TL + 14, 0.62], [TL + 66, 0.62], [1140, 0.84]]) + flare(f, B.inFire, 0.45) + flare(f, B.dead + 6, 0.25);
/** 0 at night .. 1 in daylight (search lights only at night) */
export const nightAt = (f: number) => 1 - clamp01((todAt(f) - 0.2) / 0.7);
/** the hero's age follows the days counter: 0.05 in 1945 -> 0.97 on 20 Feb 1974 */
export const heroAge = (f: number) => 0.05 + 0.92 * clamp01(daysSmooth(f) / DAYS_FOUND);

// ================================================================ the hero
// toy proportions: short arms, a big head -> the paper is held low, below the chin, tilted up to the eyes
const READ_L: V3 = [0.17, 0.5, 0.4], READ_R: V3 = [-0.17, 0.5, 0.4], REST_R: V3 = [-0.15, 0.34, 0.41], REST_L: V3 = [0.15, 0.34, 0.41];
const ik = (hand: V3, side: 1 | -1, rot: V3 = [0, 0, 0]): IK => ({ hand, pole: [side * 0.6, 0.3, -0.2], rot });
/** the hero's props at frame f (pose, hands, head, face) — used by the scene and by the camera */
export function heroProps(f: number): PersonProps {
  const age = heroAge(f), t = f / 30;
  // hands: catch the falling paper, read it, flick it into the fire
  const up = sramp(f, B.catchF - 14, B.catchF), toRead = sramp(f, B.catchF + 4, B.read0), done = sramp(f, B.release + 4, B.release + 26);
  let reachL: IK | undefined, reachR: IK | undefined;
  if (up > 0 && done < 1) {
    let r = mix3(mix3(REST_R, [-0.12, 0.52, 0.44], up), READ_R, toRead);
    const wind = sramp(f, B.wind, B.release - 3), flick = sramp(f, B.release - 3, B.release + 3);
    r = mix3(mix3(r, [-0.24, 0.52, 0.22], wind), [-0.08, 0.4, 0.48], flick);
    r = mix3(r, REST_R, done);
    const l = mix3(REST_L, READ_L, toRead * (1 - sramp(f, B.wind - 2, B.wind + 8)));
    reachR = ik(r, -1);
    if (toRead > 0 && done < 1) reachL = ik(mix3(l, REST_L, done), 1);
  }
  // head: watch the papers fall, read, the voices (to his right), turn away (left, down), the newspaper, the path;
  // shot 4: the beam, the traveler
  const yaw = tw(f, [[0, 0], [B.planes, 0], [B.planes + 30, -12], [B.catchF - 10, 6], [B.read0, 0], [B.release, 4], [B.inFire + 10, 0],
    [B.father - 4, 0], [B.father + 8, -4], [B.loud + 6, -6], [B.away + 2, -4], [B.away + 22, 46], [B.trick2, 40],
    [TL + 10, -30], [TL + 22, 20], [TL + 36, -10], [TL + 48, 34], [TL + 60, -24], [B.two, -4],
    [B.japan + 8, 30], [B.dead, 24], [B.around + 10, 0], [B.traveler + 20, 0], [B.found - 20, 8], [B.found + 10, 16], [B.simply, 18], [B.only, 14]]);
  const pitch = tw(f, [[0, -6], [B.planes, -4], [B.planes + 30, 26], [B.catchF - 14, 10], [B.catchF + 6, -20], [B.read0, -26], [B.wind, -16], [B.inFire + 6, -18],
    [B.father - 4, 0], [B.father + 8, 6], [B.loud + 6, 7], [B.away + 2, 5], [B.away + 22, -24], [B.trick2, -22],
    [TL + 10, 4], [TL + 22, -6], [TL + 36, 8], [TL + 48, -4], [TL + 60, 6], [B.two, -12],
    [B.japan + 8, -34], [B.dead + 20, -30], [B.around + 10, -4], [B.traveler + 20, -6], [B.traveler + 40, 8], [B.found, 2], [B.simply, 0]]);
  const expr = exprAt(f, [[0, "determined"], [B.planes + 25, "suspicious"], [B.wind - 6, "stern"], [B.inFire + 12, "tired"],
    [B.father + 2, "surprised"], [B.father + 20, "sad"], [B.away + 4, "stern"], [TL + 6, "suspicious"], [B.two - 4, "sad"], [B.japan, "tired"],
    [B.dead, "haunted"], [B.traveler + 22, "suspicious"], [B.gave - 10, "stern"], [B.only + 8, "determined"]]);
  const shake = tw(f, [[0, 0], [B.only - 4, 0], [B.only + 4, 1], [B.stop - 2, 1], [B.stop + 6, 0]]);
  return {
    spec: HERO, pose: "sitFire", t, age, expr, look: [yaw, pitch], shake, reachL, reachR,
    position: HERO_AT, rotationY: HERO_ROT, catchlight: 0.9, rifle: "none",
  };
}
export const heroHead = (f: number): V3 => headWorld(heroProps(f)).toArray() as V3;
/** hand centres + eye of a person (paper placement) */
export function handsAndEye(p: PersonProps) {
  const l = personPoint(p, "haL", [0, -0.045, 0.004]), r = personPoint(p, "haR", [0, -0.045, 0.004]);
  const eye = personPoint(p, "head", [0, DIM.headC, 0.2]);
  return { l, r, eye };
}
/** his rifle leans against his right shoulder, butt on the ground, muzzle straight up (never toward the lens) */
export function heroRifleMatrix() {
  const root = new THREE.Matrix4().compose(new THREE.Vector3(...HERO_AT), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), HERO_ROT * D2R), new THREE.Vector3(1, 1, 1));
  const o = new THREE.Vector3(-0.3, 0.02, 0.02), y = new THREE.Vector3(0.07, 1, -0.2).normalize();
  const zr = new THREE.Vector3(-1, 0, 0), z = zr.addScaledVector(y, -zr.dot(y)).normalize(), x = new THREE.Vector3().crossVectors(y, z);
  return root.multiply(new THREE.Matrix4().makeBasis(x, y, z).setPosition(o));
}

// ================================================================ the companions
/** A is quietly gone while the camera looks at the family (vanish frame in shots34.tsx); B / C sit until B.flip */
export function companionProps(i: number, f: number): PersonProps | null {
  if (i > 0 && f >= B.flip) return null;
  const spec = COMPANIONS[i], s = seatOf(i), t = f / 30 + i * 1.3;
  const exprs: ExprName[] = ["tired", "neutral", "determined"];
  const tlLook = (k: number) => tw(f, [[0, 0], [TL, 0], [TL + 14 + k, 28], [TL + 30 + k, -22], [TL + 50 + k, 18], [TL + 66, 0]]);
  return {
    spec, pose: SIT_HIGH, t, age: 0.05 + 0.4 * ramp(f, B.start, B.flip), expr: f > TL ? (i === 1 ? "tired" : "suspicious") : exprs[i],
    position: s.at, rotationY: s.rot, rifle: "back", catchlight: 0.8,
    look: [tw(f, [[0, 0], [B.planes + 30, 0], [B.planes + 50, (i - 1) * 12], [TL, 0]]) + tlLook(i * 6), tw(f, [[0, -8], [B.planes + 20, -8], [B.planes + 50, 22], [B.catchF + 20, -6]])],
  };
}

// ================================================================ the traveler (shot 4): up the path, sits across the fire
export const TRAV_SEAT: V3 = [1.32, 0, 0.05];
export const TRAV_ROT = -90;
export const TRAV = {
  in0: B.traveler + 2,                  // walking up the dark path, flashlight on (the beam cuts through the trees)
  stop: B.found + 26,                   // at his spot across the fire
  sit0: B.found + 24, sit1: B.found + 50,
  lightOff: B.found + 40,
  from: [7.4, 0, 0.7] as V3,
};
export function travelerProps(f: number): PersonProps | null {
  if (f < TRAV.in0 - 2) return null;
  const t = f / 30, seat = { at: TRAV_SEAT, rot: TRAV_ROT };
  const stopAt: V3 = [seat.at[0] + 0.3, 0, seat.at[2]];
  const u = ramp(f, TRAV.in0, TRAV.stop), ue = lerp(u, ease.out(u), 0.45);
  const pos = mix3(TRAV.from, stopAt, ue);
  const sit = sramp(f, TRAV.sit0, TRAV.sit1);
  const position = mix3(pos, seat.at, sit);
  const walkW = 1 - sramp(f, TRAV.stop - 14, TRAV.stop + 2);
  const dist = Math.hypot(stopAt[0] - TRAV.from[0], stopAt[2] - TRAV.from[2]);
  const walkT = (ue * dist) / (WALK.speed * 1.35);
  const heading = Math.atan2(stopAt[0] - TRAV.from[0], stopAt[2] - TRAV.from[2]) / D2R;
  const torch = 1 - sramp(f, TRAV.lightOff - 4, TRAV.lightOff + 8);
  const pose: PoseInput = [{ pose: "walk", t: walkT }, { pose: "stand", w: 1 - walkW }, { pose: "sitFire", w: sit },
    { pose: "holdFlashlight", w: torch * (1 - sit), mask: "armR" }];
  const rot = lerp(heading, seat.rot, sramp(f, TRAV.stop - 22, TRAV.sit0 + 6));
  return {
    spec: TRAVELER, pose, t, position, rotationY: rot,
    expr: exprAt(f, [[0, "surprised"], [TRAV.stop - 6, "gentle"], [B.only, "sad"]]),
    look: [tw(f, [[0, 0], [TRAV.stop, 4], [B.simply, 2]]), tw(f, [[0, -4], [TRAV.stop, -10], [TRAV.sit1, 4]])],
    flashlight: torch > 0.02 ? 6 * torch : false, catchlight: 0.9,
  };
}
export const travelerHead = (f: number): V3 => { const p = travelerProps(f); return p ? (headWorld(p).toArray() as V3) : [TRAV_SEAT[0], 0.85, TRAV_SEAT[2]]; };

// ================================================================ the camera: one continuous move
/** shot-3 orbit (pull back out of the flame, papers, reading): speed keys (deg / frame) integrated per frame */
const SPEED: [number, number][] = [[B.start, 0.1], [B.start + 34, 0.6], [690, 0.5], [740, 0.3], [800, 0.3]];
export const A0 = 40;
const ANG: number[] = (() => {
  const out: number[] = [];
  let a = A0;
  for (let f = B.start; f <= B.end + 40; f++) { out.push(a); a += tw(f + 0.5, SPEED); }
  return out;
})();
export const orbitAngle = (f: number) => {
  const x = Math.min(Math.max(f - B.start, 0), ANG.length - 1.001), i = Math.floor(x);
  return lerp(ANG[i], ANG[i + 1], x - i);
};
const D2R_ = Math.PI / 180;
const onOrbit = (a: number, R: number, H: number): V3 => [R * Math.sin(a * D2R_), H, R * Math.cos(a * D2R_)];
const FIRE_LOOK: V3 = [0, 0.55, 0];
/** a look point between the fire and the hero's head (w = 1: the head) */
const hf = (w: number, dy = 0) => (f: number): V3 => { const h = heroHead(f); return [h[0] * w, lerp(FIRE_LOOK[1], h[1], w) + dy, h[2] * w]; };
/** where the torn newspaper ends up: on the ground at the fire's edge by his left foot (seen from the top-down crane) */
export const NEWS_AT: V3 = [-0.62, 0.02, -0.62];
const PATH_LOOK: V3 = [7.5, 0.7, 0.5];
/** a point just below a person's face (head-local forward), so the face sits a little above the frame centre */
const heroFace = (f: number): V3 => { const v = personPoint(heroProps(f), "head", [0, DIM.headC - 0.04, 0.22]); return [v.x, v.y - 0.1, v.z]; };
/** aim above his head centre: the face sits in the lower middle, under the shot-4 line */
const heroLow = (f: number): V3 => { const h = heroHead(f); return [h[0] + 0.05, h[1] + 0.06, h[2]]; };
const travFace = (f: number): V3 => { const p = travelerProps(f); if (!p) return [TRAV_SEAT[0], 0.75, TRAV_SEAT[2]]; const v = personPoint(p, "head", [0, DIM.headC - 0.04, 0.22]); return [v.x, v.y - 0.1, v.z]; };

/** (b) the family: turn off him to the jungle edge where the path enters the trees, push on the two calling faces,
 *  swing back to him in the firelight as he turns away */
const FAM0: V3 = [1.7, 1.62, -1.85], FAM1: V3 = [2.35, 1.5, -1.55], FAM_LOOK: V3 = [6.14, 1.02, -0.06];
const HC0: V3 = [1.05, 1.45, -1.95], HC1: V3 = [0.82, 1.38, -1.78];
/** (c) the time-lapse: a quick rising half-orbit round the fire while days, nights and rain flick past */
const TL_LOOK: V3 = [-0.8, 0.3, 0.05];
const tlPos = (f: number): V3 => { const u = ramp(f, B.tl0, B.tl1 + 12); return onOrbit(lerp(122, 192, u), lerp(3.9, 4.4, u), lerp(2.5, 3.5, u)); };
/** "two of his men were shot": up to look straight down on the ring of logs; "declared him dead": down over the
 *  newspaper; "around thirty islanders": down and out through the gap to the empty path */
export const CRANE = { up0: B.tl1 + 12, up1: B.two + 4, low0: B.japan + 2, low1: B.dead + 14, down1: B.around + 24 };
const TOP_HI_C: V3 = [-0.92, 0, 0.12], TOP_LO_C: V3 = [-0.66, 0, -0.5];
const topAt = (c: V3, h: number, off: number) => (f: number): V3 => { const th = lerp(168, 200, ramp(f, CRANE.up0, CRANE.down1)) * D2R_; return [c[0] + off * Math.sin(th), h, c[2] + off * Math.cos(th)]; };
const pathPos = (f: number): V3 => onOrbit(lerp(279, 285, ramp(f, CRANE.down1, B.lives + 8)), 2.75, 1.3);
const lonePos = (f: number): V3 => onOrbit(lerp(287, 292, ramp(f, B.lives + 8, B.traveler)), 4.5, 2.3);
/** shot 4: the beam comes up the path; push toward the traveler; single on him (3/4) -> slide past the fire -> him
 *  (3/4, framed low under the line), push in for the head shake, turn off the fire into the dark */
const S4: V3 = [-2.6, 1.6, 1.42], S4b: V3 = [-1.6, 1.42, 1.3], S4_LOOK: V3 = [4.2, 0.95, 0.3];
const D0: V3 = [-0.7, 1.26, 1.7], D0b: V3 = [-0.55, 1.22, 1.52], D1: V3 = [1.3, 1.26, 1.9];
const P1: V3 = [1.02, 1.2, 1.62];
const DARK: V3 = [3.2, 1.9, 7.4];
export const DOLLY = { t0: B.truth - 10, t1: B.only - 4 };

const orbitPos = (f: number): V3 => {
  const a = orbitAngle(f);
  const R = f < 616 ? lerp(0.24, 3.4, ease.out(ramp(f, B.start, 616))) : tw(f, [[616, 3.4], [B.catchF, 3.4], [B.read0 + 8, 2.75], [B.inFire, 2.75]]);
  const H = f < 616 ? lerp(0.55, 2.15, ease.inOut(ramp(f, B.start + 4, 616))) : 2.15;
  return onOrbit(a, R, H);
};
let memoF = NaN, memoC: CamState | null = null;
export function cam34(f: number): CamState {
  if (f === memoF && memoC) return memoC;
  const pos = tw3(f, [[B.start, orbitPos], [B.inFire + 2, orbitPos], [B.father + 2, FAM0], [B.loud + 14, FAM1], [B.away + 4, HC0], [B.trick2 + 4, HC1],
    [B.tl0 + 14, tlPos], [CRANE.up0, tlPos], [CRANE.up1, topAt(TOP_HI_C, 5.0, 2.3)], [CRANE.low0 - 10, topAt(TOP_HI_C, 5.0, 2.3)], [CRANE.low0 + 8, topAt(TOP_LO_C, 2.6, 0.55)],
    [CRANE.low1, topAt(TOP_LO_C, 2.6, 0.55)], [CRANE.down1, pathPos], [B.lives + 8, pathPos], [B.believed - 4, lonePos], [B.traveler - 6, lonePos], [B.traveler + 18, S4], [B.found - 4, S4b],
    [B.found + 30, D0], [DOLLY.t0, D0b], [DOLLY.t1, D1], [B.stop + 2, P1]]);
  const look = tw3(f, [[B.start, FIRE_LOOK], [B.start + 30, FIRE_LOOK], [650, hf(0.72, -0.05)], [B.inFire + 2, hf(0.72, -0.05)], [B.father + 2, FAM_LOOK], [B.loud + 14, FAM_LOOK],
    [B.away + 4, heroFace], [B.trick2 + 4, heroFace], [B.tl0 + 14, TL_LOOK], [CRANE.up0, TL_LOOK], [CRANE.up1, TOP_HI_C], [CRANE.low0 - 10, TOP_HI_C], [CRANE.low0 + 8, TOP_LO_C], [CRANE.low1, TOP_LO_C],
    [CRANE.down1, PATH_LOOK], [B.lives + 8, PATH_LOOK], [B.believed - 4, hf(0.35, -0.1)], [B.traveler - 6, hf(0.35, -0.1)], [B.traveler + 18, S4_LOOK], [B.young, S4_LOOK],
    [B.found - 4, travFace], [B.found + 30, travFace], [DOLLY.t0, travFace], [DOLLY.t1, heroLow], [B.inP - 4, heroLow], [B.end, DARK]]);
  const fov = tw(f, [[B.start, 40], [616, 42], [B.inFire + 2, 42], [B.father + 2, 38], [B.loud + 14, 35], [B.away + 4, 40], [B.trick2 + 4, 38], [B.tl0 + 14, 46], [CRANE.up0, 46],
    [CRANE.up1, 50], [CRANE.low0 - 10, 50], [CRANE.low0 + 8, 46], [CRANE.low1, 46], [CRANE.down1, 32], [B.lives + 8, 32],
    [B.believed - 4, 40], [B.traveler + 18, 36], [B.found - 4, 38], [B.found + 30, 40], [DOLLY.t0, 38], [DOLLY.t1, 44], [B.stop + 2, 41], [B.end, 42]]);
  memoF = f; memoC = { pos, look, fov, roll: 0 };
  return memoC;
}
/** the lens focus target (DOF) */
export const focus34 = (f: number): V3 => tw3(f, [[B.start, FIRE_LOOK], [B.start + 40, FIRE_LOOK], [650, heroHead], [B.inFire + 2, heroHead], [B.father + 2, FAM_LOOK], [B.loud + 14, FAM_LOOK],
  [B.away + 4, heroHead], [B.trick2 + 4, heroHead], [B.tl0 + 14, heroHead], [CRANE.up0, heroHead], [CRANE.up1, TOP_HI_C], [CRANE.low0 - 10, TOP_HI_C], [CRANE.low0 + 8, NEWS_AT], [CRANE.low1, NEWS_AT],
  [CRANE.down1, [4, 0.5, 0.3]], [B.lives + 8, [4, 0.5, 0.3]], [B.believed - 4, heroHead], [B.traveler + 18, heroHead], [B.young, [3, 1, 0.3]], [B.found - 4, travFace], [B.found + 30, travFace], [DOLLY.t0, travFace], [DOLLY.t1, heroHead]]);
