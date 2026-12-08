// Part A, scene 3, v2: the police interrogation room at night (world/journey InterrogationRoom; the green desk lamp is on
// from the start - no transition through the shade). Two calm shots joined by a dissolve:
//   a5-poet    [HOOKS_END, POET_END)  two gendarmes lead the poet in the bowler hat away toward the door (he protests).
//   a5-picasso [POET_END, PICASSO_END) the young PICASSO (1911: short black hair with a fringe, big dark intense eyes,
//              stocky, Breton striped shirt) stands before the inspector, crumpling his cap; slow push on his face. For
//              1.5 s an archive card "Pablo Picasso, 1908" (public-domain photo) sits next to him (PICASSO_PHOTO_OK).
import React from "react";
import { AbsoluteFill, Img, staticFile } from "remotion";
import type { Shot } from "../../engine/Stage";
import type { V3 } from "../../engine/camera";
import { Person, PersonProps, personPoint } from "../../cast3d/Person";
import type { PersonSpec } from "../../cast3d/spec";
import { GENDARMES, INSPECTORS, POET, YOUNG_ARTIST, MONA_EXPRS } from "../../cast3d/cast_mona";
import { MONA_POSES } from "../../cast3d/poses_mona";
import { InterrogationRoom, INTERRO, JGRADES, JBLOOM } from "../../world/journey";
import { HAND } from "../../engine";
import { T } from "./timeline";
import { HOOKS_END } from "./shotsA_salon";
import { CamOut, CamRange, CAP_HANDS, HeldCap, add, clamp01, keyCam, ramp, smooth, talkAmt, toLocal, toV3, tw, walkAt, WalkSpec } from "./shotsA_kit";

const at = T.at;
const camKeys = (c: (f: number) => CamOut, f0: number): Shot["cam"] => [{ f: f0, pos: (f) => c(f).pos, look: (f) => c(f).look, fov: (f) => c(f).fov }];

// ================================================================ beats
export const S5 = {
  start: HOOKS_END,
  poet: at("poet") - 8,            // the poet protests
  young: at("and#2") + 2,          // dissolve: the young Picasso
  card: at("pablo") - 8,           // the archive card slides in ...
  cardOut: at("and#3") - 10,       // ... and out (1.5 s)
  end: at("and#3") - 1,            // -> the WANTED column
};
export const POET_END = S5.young, PICASSO_END = S5.end;
/** the public-domain photo (Wikimedia Commons "Portrait de Picasso, 1908.jpg", anonymous, PD-1923 + PD-anon-70-EU).
 *  The card is drawn only once the file is saved at app/public/photos/picasso_1908.jpg and this flag is true. */
export const PICASSO_PHOTO = "photos/picasso_1908.jpg";
export const PICASSO_PHOTO_OK = true;   // downloaded with the owner's OK (2026-11-30)

/** Picasso in 1911 (generic toy, recognisable by his marks): black hair with a fringe, big dark eyes, heavy brows,
 *  stocky, Breton striped shirt, dark trousers */
export const PICASSO: PersonSpec = {
  ...YOUNG_ARTIST, id: "picasso", head: "#b98256", headShape: "round",
  face: { eyeScale: 1.24, browW: 1.4, browLen: 1.0, stubble: 0 }, brow: "#0d0a08",
  hair: { kind: "fringe", color: "#0d0a08" },
  top: { kind: "shirt", color: "#f1ece0", sleeves: "long", pattern: "stripes" },
  bottom: { kind: "trousers", color: "#2c2b30" }, shoes: { kind: "shoes", color: "#1e1a16" },
  build: 1.12, height: 0.95, seed: 733,
};
/** his face: wide intense eyes, brows down, mouth set */
const INTENSE = { eyeW: 1.12, eyeH: 1.16, lidT: 0.03, lidB: 0.05, hl: 1.1, browY: -0.01, browTilt: 0.22, browArch: 0.1, mouthC: -0.1, mouthW: 0.5, mouthWob: 0.25 };

// ================================================================ people (room origin = floor centre; the door is in the -x wall)
const POET_WALK: WalkSpec = { path: [[0.95, 0, 1.25], [-0.2, 0, 1.25], [-1.6, 0, 1.12]], dist: [[S5.start - 24, 0], [S5.young + 30, 2.4]], speed: 0.75 };
export function poetA5(f: number): PersonProps {
  const wk = walkAt(POET_WALK, f);
  const talk = talkAmt(f, S5.poet - 6, S5.poet + 24, 0.9);
  return {
    spec: POET, position: wk.pos, rotationY: wk.yaw, t: f / 30,
    pose: [{ pose: "walk", t: wk.t }, { pose: "stand", w: 1 - wk.moving }, { pose: MONA_POSES.headDown, w: 0.3, mask: "arms" }],
    expr: [[MONA_EXPRS.caught, 0.6], ["sad", 0.4], [{ mouthO: 0.5, mouthW: 0.4 }, talk]],
    look: [tw(f, [[S5.start, -30], [S5.poet, -52], [S5.poet + 24, -40]]), tw(f, [[S5.start, 2], [S5.poet, 6]])],
    catchlight: 0.9, shake: 0.35 * smooth(S5.poet, S5.poet + 8, f) * (1 - smooth(S5.poet + 26, S5.poet + 34, f)),
  };
}
/** one walks behind him (hand on his shoulder), one on his far (south) side holding his arm */
function gendarmesA5(f: number): PersonProps[] {
  const p = poetA5(f), wk = walkAt(POET_WALK, f);
  return ([[0.68, 0.12, 0, GENDARMES[0]], [0.1, 0.52, 1, GENDARMES[1]]] as [number, number, number, typeof GENDARMES[0]][]).map(([dx, dz, i, sp]) => {
    const base: PersonProps = { spec: sp, position: add(wk.pos, [dx, 0, dz]), rotationY: wk.yaw, t: f / 30 + i * 0.4 };
    const hand = toLocal(base, toV3(personPoint(p, i ? "elL" : "shR", i ? [0, -0.05, 0] : [0.02, 0.05, 0])));
    return {
      ...base,
      pose: [{ pose: "walk", t: wk.t + 0.25 * i }, { pose: "stand", w: 1 - wk.moving }],
      [i ? "reachR" : "reachL"]: { hand, pole: [i ? -0.8 : 0.8, -0.3, -0.4], rot: [0, 0, 0] },
      expr: "stern", look: [tw(f, [[S5.start, i ? -30 : -10], [S5.poet, i ? -24 : -16]]), -4],
    } as PersonProps;
  });
}
const PA_AT: V3 = [0.1, 0, 0.78];
export function picassoA5(f: number): PersonProps {
  const dart = Math.sin(f * 0.17) * 0.6 + Math.sin(f * 0.43 + 1) * 0.4;
  const fid = Math.sin(f * 0.7) * 0.012;
  return {
    spec: PICASSO, position: PA_AT, rotationY: 186, t: f / 30,
    pose: [{ pose: "stand" }, { pose: { ...CAP_HANDS, ikL: { ...CAP_HANDS.ikL!, hand: [0.06 + fid, 0.5, 0.25] }, ikR: { ...CAP_HANDS.ikR!, hand: [-0.06 - fid, 0.5 + fid, 0.25] } }, mask: "arms" }],
    expr: [[INTENSE, 0.7], [MONA_EXPRS.nervous, 0.3]],
    look: [tw(f, [[S5.young, -14], [S5.card, -8]]) + 10 * dart * (1 - smooth(S5.card, S5.card + 8, f)), tw(f, [[S5.young, -4], [S5.card, 2]])],
    catchlight: 1, blink: f > S5.card && f < S5.cardOut ? 0 : undefined,
    attach: (M) => <HeldCap M={M} squeeze={0.5 + 0.5 * Math.sin(f * 0.45)} />,
  };
}
export function inspectorA5(f: number): PersonProps {
  const talk = talkAmt(f, S5.young + 8, S5.end, 0.7);
  return {
    spec: INSPECTORS[0], position: [0.6, 0, -1.0], rotationY: -14, t: f / 30,
    pose: [{ pose: "stand" }, { pose: MONA_POSES.point, w: ramp(f, S5.young + 6, S5.young + 18), mask: "upper" }],
    expr: [["suspicious", 1], [{ mouthO: 0.4 }, talk]], look: [6, -10],
  };
}

// ================================================================ cameras
const camPoet = keyCam([
  { f: S5.start, pos: [-1.72, 1.5, -1.45], look: [0.1, 1.12, 1.15], fov: 46 },
  { f: S5.young + 12, pos: [-1.88, 1.48, -1.15], look: [-0.5, 1.12, 1.15], fov: 44 },
], { free0: true, free1: true });
const camPicasso = keyCam([
  { f: S5.young, pos: [-0.62, 1.46, -1.55], look: [0.22, 1.08, 0.78], fov: 42 },
  { f: S5.end + 12, pos: [-0.4, 1.4, -0.85], look: [0.22, 1.12, 0.78], fov: 40 },
], { free0: true, free1: true });

// ================================================================ the archive card (DOM; style of reveal.tsx's card)
const CARD = { x: 26, y: 372, w: 290, photoW: 252, photoH: 350 };
export const PicassoCard: React.FC<{ f: number }> = ({ f }) => {
  if (!PICASSO_PHOTO_OK || f < S5.card || f > S5.cardOut + 8) return null;
  const inK = smooth(S5.card, S5.card + 9, f), outK = smooth(S5.cardOut, S5.cardOut + 8, f);
  const dy = (1 - inK) * 60, rot = 2.2 - 1.5 * inK;
  const mount = (CARD.w - CARD.photoW) / 2;
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <div style={{
        position: "absolute", left: CARD.x, top: CARD.y + dy, width: CARD.w, height: CARD.photoH + mount + 70, opacity: inK * (1 - outK),
        transform: `rotate(${rot}deg)`, background: "linear-gradient(160deg, #f3ead6 0%, #ece0c6 55%, #e2d3b4 100%)", borderRadius: 3,
        boxShadow: "0 22px 46px rgba(0,0,0,0.55), 0 6px 14px rgba(0,0,0,0.35), inset 0 0 36px rgba(140,105,60,0.22)",
      }}>
        <div style={{ position: "absolute", left: mount, top: mount, width: CARD.photoW, height: CARD.photoH, overflow: "hidden", background: "#2a2622" }}>
          <Img src={staticFile(PICASSO_PHOTO)} style={{ width: "100%", height: "100%", objectFit: "cover", filter: "grayscale(0.85) sepia(0.3) contrast(1.06)" }} />
          <div style={{ position: "absolute", inset: 0, background: "radial-gradient(ellipse 70% 62% at 50% 46%, rgba(0,0,0,0) 55%, rgba(40,26,12,0.42) 100%)" }} />
        </div>
        <div style={{ position: "absolute", left: 0, right: 0, top: mount + CARD.photoH + 10, textAlign: "center", fontFamily: HAND, fontSize: 32, color: "#4a3a2c", opacity: 0.88, transform: "rotate(-1.5deg)" }}>Pablo Picasso, 1908</div>
      </div>
    </AbsoluteFill>
  );
};

// ================================================================ shots
const Room: React.FC<{ f: number; poet?: boolean }> = ({ f, poet }) => (
  <>
    <InterrogationRoom lamp={1} />
    <CamRange near={0.03} far={60} />
    {poet ? <><Person {...poetA5(f)} />{gendarmesA5(f).map((g, i) => <Person key={i} {...g} />)}</> : null}
    <Person {...picassoA5(f)} />
    <Person {...inspectorA5(f)} />
  </>
);
const common = { ink: false, look: "night" as const, bloom: JBLOOM.lamp, grade: JGRADES.lamp, smooth: 12 };
export const poetShot: Shot = {
  ...common, id: "a5-poet", from: S5.start, to: S5.young, xfade: 12, cam: camKeys(camPoet, S5.start),
  dof: { blur: 5, focus: (f) => add(walkAt(POET_WALK, f).pos, [0, 1.25, 0]) }, scene: ({ f }) => <Room f={f} poet />,
};
export const picassoShot: Shot = {
  ...common, id: "a5-picasso", from: S5.young, to: S5.end, xfade: 12, cam: camKeys(camPicasso, S5.young),
  dof: { blur: 6, focus: [PA_AT[0], 1.26, PA_AT[2]] }, scene: ({ f }) => <Room f={f} />,
  overlay: ({ f }) => <PicassoCard f={f} />,
};
void INTERRO; void clamp01;
