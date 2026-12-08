// Camera paths that work with these worlds (engine CamKey lists, positions / looks are functions of the frame).
//  diveCam  - shot 1: glide from ~420 m over the sea down to the island, curve into a vertical dive down the canopy
//             chimney (leaves brush the lens), settle at eye height and turn onto the subject. Height falls
//             exponentially (fast high up, slow in the leaves).
//  orbitCam - shot 3: 360-degree orbit around the fire at 2-3 m with a gentle breathing bob.
//  riseCam  - shot 5: from behind the subject up the chimney, out of the canopy, to ~380 m over the night island,
//             then tilt up toward the moon / horizon (reverse of shot 1).
// Mood helpers: diveMix (0 above the canopy .. 1 in the understory) for blending morning -> shade.
import type { CamKey } from "../engine/camera";
import { glide } from "../engine/camera";
import { clamp, lerp, smooth, V3 } from "./util";

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const nrm = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mix = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const lsm = (a: number, b: number, x: number) => smooth(Math.log(a), Math.log(b), Math.log(Math.max(1e-3, x)));
const DOWN: V3 = nrm([0, -1, -0.08]);

export type DiveOpts = {
  ground: V3;              // ground point under the chimney (world) - the dive ends here at eye height
  subject: V3;             // what the camera turns onto at the bottom (e.g. the soldier's eyes)
  f0: number; f1: number;  // descent from f0 to f1
  f2?: number;             // slow push toward the subject until f2 (default f1 + 60)
  start?: V3;              // default ground + (-130, 420, 760)
  islandLook?: V3;         // what the high camera looks at (default the ground point)
  eye?: number;            // eye height at the bottom (default 1.6)
  push?: number;           // metres pushed toward the subject after f1 (default 0.9)
  fov?: [number, number, number];   // high, in the leaves, at the end (default 42, 52, 36)
};
export function diveCam(o: DiveOpts): CamKey[] {
  const start = o.start ?? add(o.ground, [-130, 420, 760]), eye = o.eye ?? 1.6, f2 = o.f2 ?? o.f1 + 60;
  const c0 = start[1] - o.ground[1], look0 = o.islandLook ?? o.ground, fov = o.fov ?? [42, 52, 36];
  const state = (f: number) => {
    const u = glide((f - o.f0) / Math.max(1, o.f1 - o.f0));
    const cl = eye * Math.pow(c0 / eye, 1 - u);
    const g = smooth(0, 1, lsm(c0, 75, cl));
    const h = glide(g);
    let pos: V3 = [lerp(start[0], o.ground[0], h), o.ground[1] + cl, lerp(start[2], o.ground[2], h)];
    const wd = lsm(280, 85, cl), ws = lsm(15, 2.4, cl);
    const dHigh = nrm(sub(look0, pos)), dSub = nrm(sub(o.subject, pos));
    let d = nrm(mix(mix(dHigh, DOWN, wd), dSub, ws));
    if (f > o.f1) {   // settle + push toward the subject
      const p = glide((f - o.f1) / Math.max(1, f2 - o.f1)), dir = nrm(sub(o.subject, pos));
      pos = add(pos, dir, (o.push ?? 0.9) * p);
      d = nrm(sub(o.subject, pos));
    }
    const fv = cl > 40 ? lerp(fov[1], fov[0], lsm(40, 300, cl)) : lerp(fov[2], fov[1], lsm(3, 30, cl));
    return { pos, look: add(pos, d, 8) as V3, fov: fv, cl };
  };
  return [{ f: o.f0, pos: (f) => state(f).pos, look: (f) => state(f).look, fov: (f) => state(f).fov }];
}
/** 0 above the canopy .. 1 in the understory, from the camera's height above the patch ground */
export const diveMix = (camY: number, groundY: number, top = 30, bottom = 13) => smooth(top, bottom, camY - groundY);

export type OrbitOpts = {
  center: V3;              // what we orbit (fire)
  radius: number;          // 2-3 m
  height: number;          // camera height above center
  lookH?: number;          // look point height above center (default 0.55)
  a0: number; a1: number;  // degrees (0 = +z side, 90 = +x side); a1 - a0 = 360 for a full turn
  f0: number; f1: number;
  bob?: number;            // breathing bob amplitude, m (default 0.04)
  ease?: boolean;          // ease in/out (default false = constant speed)
};
export function orbitCam(o: OrbitOpts): CamKey[] {
  const pos = (f: number): V3 => {
    const u = clamp((f - o.f0) / Math.max(1, o.f1 - o.f0)), e = o.ease ? glide(u) : u;
    const a = ((o.a0 + (o.a1 - o.a0) * e) * Math.PI) / 180, b = (o.bob ?? 0.04) * Math.sin(f * 0.07);
    return [o.center[0] + Math.sin(a) * o.radius, o.center[1] + o.height + b, o.center[2] + Math.cos(a) * o.radius];
  };
  return [{ f: o.f0, pos, look: [o.center[0], o.center[1] + (o.lookH ?? 0.55), o.center[2]] }];
}

export type RiseOpts = {
  from: V3;                // start camera position (behind the subject, eye height)
  lookStart: V3;           // what it looks at first (subject / lamp)
  column: V3;              // ground point of the chimney (glade centre)
  f0: number; f1: number;  // rise from f0 to f1 (top)
  f2?: number;             // tilt up to the horizon by f2 (default f1 + 50)
  top?: number;            // height above the column ground at the top (default 380)
  drift?: [number, number];// horizontal pull-back (x, z) during the final tilt, so the island ends up ahead-below (default [40, 650])
  yaw?: number;            // final heading, degrees (0 = -z, toward the moon of "nightHigh"; default -8)
  pitch?: number;          // final pitch, degrees (default -9: island at the bottom, sea, horizon, moon and stars above)
  hold?: number;           // frames to hold at the start before rising (default 0)
};
export function riseCam(o: RiseOpts): CamKey[] {
  const top = o.top ?? 380, f2 = o.f2 ?? o.f1 + 50, h0 = o.from[1] - o.column[1], dr = o.drift ?? [40, 650];
  const yaw = ((o.yaw ?? -8) * Math.PI) / 180, pit = ((o.pitch ?? -9) * Math.PI) / 180;
  const dFin: V3 = [Math.sin(yaw) * Math.cos(pit), Math.sin(pit), -Math.cos(yaw) * Math.cos(pit)];
  const fs = o.f0 + (o.hold ?? 0);
  const state = (f: number) => {
    const u = glide((f - fs) / Math.max(1, o.f1 - fs));
    const cl = h0 * Math.pow(top / h0, u);
    const g = glide(lsm(h0, 9, cl)), gd = glide((f - (o.f1 - 70)) / Math.max(1, f2 - (o.f1 - 70)));
    const pos: V3 = [lerp(o.from[0], o.column[0], g) + dr[0] * gd, o.column[1] + cl, lerp(o.from[2], o.column[2], g) + dr[1] * gd];
    const wd = lsm(h0 * 1.3, 7, cl);
    let d = nrm(mix(nrm(sub(o.lookStart, pos)), DOWN, wd));
    const t = glide((f - (o.f1 - 45)) / Math.max(1, f2 - (o.f1 - 45)));
    d = nrm(mix(d, dFin, t));
    return { pos, look: add(pos, d, 8) as V3, fov: lerp(lerp(40, 50, lsm(3, 30, cl)), 52, lsm(60, 300, cl)) };
  };
  return [{ f: o.f0, pos: (f) => state(f).pos, look: (f) => state(f).look, fov: (f) => state(f).fov }];
}
