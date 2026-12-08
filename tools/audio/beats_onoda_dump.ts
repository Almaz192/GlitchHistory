// Beat dump for the sound of video 01 "Onoda": every frame the sound syncs to, read straight from the edit (the same
// TS modules the render uses), so a new voice take or a re-timed shot moves the sound with it. Bundled with the app's
// esbuild and run in node by beats_onoda.py -> videos/01-onoda/audio/beats.json. Read-only: imports, never edits.
import { SEG, TOTAL, VOICE_END, FPS } from "../../app/src/videos/onoda/timeline";
import { B as B12, hookCam, beachCam } from "../../app/src/videos/onoda/shots12";
import {
  B as B34, TRAV, CRANE, DOLLY, fireAt, rainAt, todAt, windAt, nightAt, ramp, LOGS, heroHead, travelerHead, travelerProps,
  cam34, NEWS_AT, HERO_AT,
} from "../../app/src/videos/onoda/shots34_plan";
import { FAM, familyCall } from "../../app/src/videos/onoda/shots34_family";
import { VANISH, REVEAL } from "../../app/src/videos/onoda/shots34";
import { OV, DAYS_FREEZE, yearAt, daysAt, daysSmooth } from "../../app/src/videos/onoda/overlays";
import { B5 } from "../../app/src/videos/onoda/shots5_beats";
import { K5, heroAt, heroXZ } from "../../app/src/videos/onoda/shots5_cast";
import { CAM5, RISE0 } from "../../app/src/videos/onoda/shots5_cam";
import { GLADE5, G5, SPOT5 } from "../../app/src/videos/onoda/shots5_glade";
import { REVEAL_TIMES } from "../../app/src/videos/onoda/reveal";
import { cameraAt } from "../../app/src/engine/camera";
import { DIVE } from "../../app/src/world/GhWorld";
import { WALK } from "../../app/src/cast3d/rig";

const r3 = (v: ArrayLike<number>) => [0, 1, 2].map((i) => +(+v[i]).toFixed(3));
const cam = (f: number) => (f < B12.cut ? hookCam(f) : f < SEG.years ? beachCam(f) : f < SEG.lastOrder ? cam34(f) : cameraAt(CAM5, f));
const years: number[] = [];
let prev = yearAt(OV.yearIn);
for (let f = OV.yearIn + 1; f < OV.out + 30; f++) { const y = yearAt(f); if (y !== prev) years.push(f); prev = y; }

const F: Record<string, unknown[]> = { fire: [], rain: [], tod: [], wind: [], night: [], search: [], famCall: [], days: [], daysS: [], camPos: [], camLook: [],
  camFov: [], heroHead: [], travHead: [], travWalk: [], hero5: [] };
const walk0 = heroXZ(SEG.lastOrder)[1];
for (let f = 0; f < TOTAL; f++) {
  F.fire.push(+fireAt(f).toFixed(4)); F.rain.push(+rainAt(f).toFixed(4)); F.tod.push(+todAt(f).toFixed(4)); F.wind.push(+windAt(f).toFixed(4));
  F.night.push(+nightAt(f).toFixed(4));
  // the search parties' torch beams (shots34_fx SearchLights: only at night inside the time-lapse window)
  F.search.push(+(nightAt(f) * ramp(f, B34.tl0, B34.tl0 + 6) * (1 - ramp(f, B34.flip - 10, B34.flip))).toFixed(4));
  F.famCall.push(f >= FAM.in && f < FAM.out ? +familyCall(f).toFixed(4) : 0);
  F.days.push(daysAt(f)); F.daysS.push(+daysSmooth(f).toFixed(3));
  const c = cam(f); F.camPos.push(r3(c.pos)); F.camLook.push(r3(c.look)); F.camFov.push(+c.fov.toFixed(2));
  const inS34 = f >= SEG.years && f < SEG.lastOrder;
  F.heroHead.push(inS34 ? r3(heroHead(f)) : null);
  F.travHead.push(inS34 ? r3(travelerHead(f)) : null);
  // the traveler's walk layer (pose[0] = { pose: "walk", t }) and position
  const tp = inS34 ? travelerProps(f) : null;
  F.travWalk.push(tp ? { t: +((tp.pose as { t: number }[])[0].t).toFixed(4), pos: r3(tp.position as number[]) } : null);
  // shot 5: the old soldier's walk-cycle time follows the distance walked (shots5_cast heroAt: tw = walked / speed + 0.3)
  if (f >= SEG.lastOrder) { const h = heroAt(f); F.hero5.push({ t: +((walk0 - heroXZ(f)[1]) / WALK.speed + 0.3).toFixed(4), pos: r3(h.pos) }); }
  else F.hero5.push(null);
}
console.log(JSON.stringify({
  FPS, SEG, TOTAL, VOICE_END, B12, B34, TRAV, CRANE, DOLLY, VANISH, REVEAL, OV, DAYS_FREEZE, B5, K5, RISE0, REVEAL_TIMES,
  yearChanges: years, WALK, LOGS: LOGS.map((l) => r3(l.at)), NEWS_AT, HERO_AT,
  FAM: { in: FAM.in, out: FAM.out, father: FAM.father, brother: FAM.brother, mid: FAM.mid },
  ground1: DIVE.chimney[1], ground5: GLADE5.center[1], lamp5: r3(GLADE5.lamp), officer5: r3(G5(SPOT5.officer[0], 1.3, SPOT5.officer[1])),
  frames: F,
}));
