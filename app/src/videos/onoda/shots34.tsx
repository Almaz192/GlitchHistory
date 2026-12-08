// Video 01 "Onoda" — shots 3-4, segment [SEG.years, SEG.lastOrder) (owner of this file + shots34_*.ts(x) + overlays.tsx).
//   SHOT 3 THE YEARS [SEG.years, SEG.traveler): out of a campfire flame filling the frame (hand-off from the beach
//     lantern) the camera pulls back into one slow continuous orbit of the hero at the jungle fire; time passes inside
//     the shot (night -> rain -> dawn -> day -> dusk -> night; he ages 0.05 -> 0.95, his uniform rots with him):
//     papers drift down into the firelight, he catches one, reads it, flicks it into the flames ("a trick"); the camera
//     turns to the jungle edge: his father and brother stand in a searchlight beam calling through a megaphone; back to
//     him watching from the fire, he turns away; "search parties hunted him for decades": a time-lapse (day, dusk,
//     night with torch beams, rain, day ...) as the camera rises round the fire; from straight above, his two men vanish
//     in a flash on "were SHOT"; a torn newspaper "DECLARED DEAD" (no name) blows in and burns at his feet; at dusk the
//     camera looks out through the gap at the empty village path and a dropped basket, then back to him alone.
//   SHOT 4 THE TRAVELER [SEG.traveler, SEG.lastOrder): night again, the orbit has slowed to a stop; a flashlight beam
//     comes up the dark path, the young traveler steps into the firelight and sits down across the fire; slow dolly
//     between the two faces (the flames pass between them); on "only my commander can order me to stop" he shakes his
//     head; the camera turns off the fire into the dark jungle (frame nearly dark -> shots5).
// Shot ids: "s34-years", "s34-traveler" (one continuous camera, cam34 in shots34_plan.ts). Test-only inputProps:
// { s34debug: true } prints vanish / reveal frames, { s34off: ["world" | "papers" | "lights" | "beams" | "glows"] }.
import React, { useMemo } from "react";
import * as THREE from "three";
import { AbsoluteFill, getInputProps } from "remotion";
import { Shots } from "../../engine/Stage";
import type { Shot, Dof } from "../../engine/Stage";
import type { CamKey, CamState, V3 } from "../../engine/camera";
import { applyCamera } from "../../engine/camera";
import { Person, Rifle, personPoint } from "../../cast3d/Person";
import { CampfireClearing, campGrade } from "../../world/campfire";
import { MATS } from "../../world/foliage";
import { sitLogGeo } from "../../world/props";
import { MOOD_BLOOM } from "../../world/moods";
import { SEG, TOTAL } from "./timeline";
import { OnodaOverlays } from "./overlays";
import { FallingPapers, HeroPaper, Newspaper, SearchLights, TorchBeam } from "./shots34_fx";
import { Family } from "./shots34_family";
import {
  B, cam34, clamp01, companionProps, focus34, heroProps, heroRifleMatrix, lerp, LOG_LEN, LOG_RAD, LOGS, ramp, rainAt, sramp, seatOf,
  todAt, travelerProps, TRAV, tw, windAt, fireAt,
} from "./shots34_plan";

// ================================================================ vanishing between passes
const _pc = new THREE.PerspectiveCamera(40, 1080 / 1920, 0.05, 500);
const _v = new THREE.Vector3();
/** is any of these world points inside the frame of camera state c (with a margin)? */
export function inFrame(c: CamState, pts: V3[], margin = 1.08) {
  _pc.fov = c.fov; _pc.updateProjectionMatrix();
  applyCamera(_pc, c);
  return pts.some((p) => { _v.set(...p).project(_pc); return _v.z < 1 && Math.abs(_v.x) < margin && Math.abs(_v.y) < margin; });
}
const seatPts = (i: number): V3[] => { const s = seatOf(i).at; return [[s[0], 0.35, s[2]], [s[0], 0.75, s[2]], [s[0], 1.15, s[2]]]; };
/** first frame >= from at which the seat is off-screen (the man is gone from then on) */
function vanishFrame(i: number, from: number) {
  for (let f = from; f < B.traveler; f++) if (!inFrame(cam34(f), seatPts(i))) return f;
  return from;
}
/** A is gone while the camera looks at the family (off-screen); B and C vanish in a flash on "were shot" (B.flip) */
export const VANISH: Record<number, number> = { 0: vanishFrame(0, B.father + 4), 1: B.flip, 2: B.flip };
/** first frame A's empty seat is seen again (QA) */
export const REVEAL: Record<number, number> = (() => {
  for (let f = VANISH[0]; f < B.traveler; f++) if (inFrame(cam34(f), seatPts(0), 0.95)) return { 0: f };
  return { 0: -1 };
})();

// ================================================================ the scene
const NEWS_CAM = cam34(B.dead).pos;
const RIFLE_M = heroRifleMatrix();
const Logs: React.FC = () => {
  const geos = useMemo(() => LOGS.map((l) => sitLogGeo(l.seed, LOG_LEN, LOG_RAD)), []);
  return <>{LOGS.map((l, i) => <mesh key={i} geometry={geos[i]} material={MATS().bark} position={[l.at[0], -0.04, l.at[2]]} rotation={[0, l.rot, 0]} castShadow receiveShadow />)}</>;
};
/** test-only switches (inputProps { s34off: ["lights", "papers", ...] }) */
const OFF = new Set<string>(((getInputProps() as { s34off?: string[] }).s34off) ?? []);
const Scene34: React.FC<{ f: number }> = ({ f }) => {
  const tod = todAt(f), rain = rainAt(f);
  const tp = travelerProps(f);
  let torch: React.ReactNode = null;
  if (tp) {
    const I = ramp(f, TRAV.in0, TRAV.in0 + 10) * (1 - sramp(f, TRAV.lightOff - 4, TRAV.lightOff + 8));
    if (I > 0.01) {
      const a = personPoint(tp, "haR", [0, -0.16, 0.004]), b = personPoint(tp, "haR", [0, -1.16, 0.004]);
      torch = <TorchBeam from={a.toArray() as V3} dir={b.sub(a).toArray() as V3} I={I} />;
    }
  }
  return (
    <>
      {!OFF.has("world") && <CampfireClearing tod={tod} rain={rain} wind={windAt(f)} fire={fireAt(f)} logs={false} basket={f >= B.flip} />}
      <Family f={f} />
      <Logs />
      <Person {...heroProps(f)} />
      <Rifle matrix={RIFLE_M} />
      {[0, 1, 2].map((i) => {
        if (f >= VANISH[i]) return null;
        const p = companionProps(i, f);
        return p ? <Person key={i} {...p} /> : null;
      })}
      {!OFF.has("papers") && <FallingPapers f={f} />}
      <HeroPaper f={f} />
      <Newspaper f={f} camPos={NEWS_CAM} />
      {!OFF.has("lights") && <SearchLights f={f} rain={rain} />}
      {tp && <Person {...tp} />}
      {torch}
    </>
  );
};

// ================================================================ shots
const CAM: CamKey[] = [{ f: SEG.years, pos: (f) => cam34(f).pos, look: (f) => cam34(f).look, fov: (f) => cam34(f).fov }];
const grade = (f: number) => campGrade(todAt(f), rainAt(f));
const bloom = (f: number) => lerp(MOOD_BLOOM.campfire, 0.45, clamp01(todAt(f) / 2));
const dof: Dof = { blur: (f) => tw(f, [[B.start, 2], [B.start + 50, 5], [B.japan - 14, 5], [B.japan + 8, 6], [B.around + 22, 3], [B.believed, 5], [B.found, 6]]), focus: focus34 };
/** the last frames dip toward black-green so shots5 starts from the dark */
const dip = (f: number) => ramp(f, B.end - 12, B.end) * 0.7;
/** a pale flash as the two men vanish ("were shot"), like a skipped frame of the time-lapse */
const flash = (f: number) => (f >= B.flip && f < B.flip + 5 ? [0.55, 0.38, 0.22, 0.1, 0.04][f - B.flip] : 0);

export function shots34Shots(): Shot[] {
  const common = { cam: CAM, look: "night" as const, grade, bloom, dof, ink: false, scene: ({ f }: { f: number }) => <Scene34 f={f} /> };
  return [
    { id: "s34-years", from: SEG.years, to: SEG.traveler, ...common, overlay: ({ f }) => (flash(f) > 0 ? <AbsoluteFill style={{ background: "#fff6e8", opacity: flash(f) }} /> : null) },
    { id: "s34-traveler", from: SEG.traveler, to: SEG.lastOrder, ...common, overlay: ({ f }) => (dip(f) > 0 ? <AbsoluteFill style={{ background: "#020604", opacity: dip(f) }} /> : null) },
  ];
}

// ================================================================ test composition: full length, shots 3-4 at their real frames + the overlays
export const GH_ONODA34_FRAMES = TOTAL;
const SHOTS = shots34Shots();
const DEBUG = !!(getInputProps() as { s34debug?: boolean }).s34debug;
export const GhOnoda34: React.FC = () => (
  <Shots shots={SHOTS} overlay={(f) => (<>
    <OnodaOverlays />
    {DEBUG && <div style={{ position: "absolute", left: 20, top: 20, color: "#fff", font: "28px monospace", background: "rgba(0,0,0,0.5)" }}>
      f {f} · vanish A {VANISH[0]} B/C {VANISH[1]} · reveal A {REVEAL[0]} · cam {cam34(f).pos.map((v) => v.toFixed(2)).join(",")}</div>}
  </>)} />
);
