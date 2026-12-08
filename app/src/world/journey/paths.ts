// Camera paths for the journey worlds (engine CamKey lists; positions / looks are functions of the frame).
//   splineCam   one long continuous move through control points (centripetal Catmull-Rom), position and look each on
//               their own spline, one smootherstep over the whole move (no stop-start between points); optional fov keys
//   trainCam    rides beside the train: starts back along the coaches, slides forward to a 3/4 front view of the loco,
//               distance / height / lead are tweened, always outside the curve; reads the line (alpsRail carMatrix)
import * as THREE from "three";
import type { CamKey } from "../../engine/camera";
import { glide, tween } from "../../engine/camera";
import { clamp } from "../util";
import { railAt } from "./alpsTerrain";
import type { V3 } from "./kit";

const curve = (pts: V3[]) => new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, "centripetal");
const v3 = (v: THREE.Vector3): V3 => [v.x, v.y, v.z];

export type SplineCamOpts = {
  pos: V3[]; look: V3[];          // control points (>= 2 each)
  f0: number; f1: number;         // the move
  ease?: (u: number) => number;   // default smootherstep
  fov?: [number, number][];       // [frame, fov] keys (default 40)
  roll?: [number, number][];
  /** time warp per spline: u -> arc fraction (e.g. slow at the end of the flight) */
  warp?: (u: number) => number;
};
export function splineCam(o: SplineCamOpts): CamKey[] {
  const P = curve(o.pos), L = curve(o.look), e = o.ease ?? glide, w = o.warp ?? ((u: number) => u);
  const u = (f: number) => w(e(clamp((f - o.f0) / Math.max(1, o.f1 - o.f0))));
  return [{
    f: o.f0,
    pos: (f) => v3(P.getPointAt(u(f))),
    look: (f) => v3(L.getPointAt(u(f))),
    fov: o.fov ? (f) => tween(f, o.fov!) : 40,
    roll: o.roll ? (f) => tween(f, o.roll!) : 0,
  }];
}

export type TrainCamOpts = {
  sAt: (f: number) => number;     // loco front arc length
  f0: number; f1: number;
  back: [number, number];         // camera station behind the loco front (m) at f0 -> f1 (e.g. 40 -> -8: ends ahead)
  side: [number, number];         // lateral distance (m, + = right of travel)
  up: [number, number];           // height above the rail top
  lookBack?: [number, number];    // look point behind the loco front (default 6 -> 3)
  fov?: [number, number];
};
export function trainCam(o: TrainCamOpts): CamKey[] {
  const k = (f: number) => glide(clamp((f - o.f0) / Math.max(1, o.f1 - o.f0)));
  const L = (a: [number, number], f: number) => a[0] + (a[1] - a[0]) * k(f);
  const lb = o.lookBack ?? [6, 3];
  const at = (f: number) => {
    const s = o.sAt(f), cs = s - L(o.back, f), c = railAt(cs), side = L(o.side, f);
    const pos: V3 = [c.p[0] - c.t[2] * side, c.p[1] + L(o.up, f), c.p[2] + c.t[0] * side];
    const l = railAt(s - L(lb, f)).p;
    return { pos, look: [l[0], l[1] + 2.2, l[2]] as V3 };
  };
  return [{ f: o.f0, pos: (f) => at(f).pos, look: (f) => at(f).look, fov: o.fov ? (f) => L(o.fov!, f) : 40 }];
}
