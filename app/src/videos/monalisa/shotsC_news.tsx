// Part C, shot 2 [SC.news] (v2): "but for two years it was in newspapers all over the world."
// Dissolve from the salon into the sky over the Paris roofs: one slow glide forward over the zinc roofs while a flock
// of 1911 newspapers drifts away toward the Eiffel Tower and the horizon. On "newspapers" one front page (French,
// the printed portrait) floats up and settles calmly in front of us, readable; on "all over the world" it drifts off to
// the left as a second edition (English) floats in from the right and settles. No flipping, no names anywhere.
// Dissolves into the painting back on its hooks.
import React from "react";
import type { Shot } from "../../engine/Stage";
import { cameraSmooth, CamState } from "../../engine/camera";
import { ParisRoofs, FlyingNewspapers, HeroNewspaper, JGRADES, JBLOOM } from "../../world/journey";
import { pathCam } from "../../world/louvre";
import { BC, SC, ramp, lerp, lerp3, V3 } from "./shotsC_beats";

const [S0, S1] = SC.news;
const SMOOTH = 12;

export const CAM_NEWS = pathCam([
  { t: 0, pos: [2.2, 31, 26], look: [-9, 33.5, -40], fov: 50 },
  { t: 1, pos: [0.2, 33.2, 15], look: [-19, 35.2, -88], fov: 46 },
], S0, S1 - S0, { easeIn: false, easeOut: false });
/** the camera exactly as the Stage draws it (time-smoothed): sheets ride in front of the lens */
const camAt = (f: number) => cameraSmooth(CAM_NEWS, f, undefined, SMOOTH, S0, S1);

const basis = (c: CamState) => {
  const f: V3 = [c.look[0] - c.pos[0], c.look[1] - c.pos[1], c.look[2] - c.pos[2]];
  const l = Math.hypot(...f); f[0] /= l; f[1] /= l; f[2] /= l;
  const r: V3 = [-f[2], 0, f[0]]; const rl = Math.hypot(...r); r[0] /= rl; r[2] /= rl;   // screen right = fwd x up
  const u: V3 = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  return { f, r, u };
};
const out3 = (u: number) => 1 - (1 - Math.min(1, Math.max(0, u))) ** 3;
/** a sheet at distance d in front of the lens, offset sx (screen right) / sy (up) in metres, facing the lens with a
 *  little sway; `tumble` 0..1 adds a slow drifting tumble, `turn` turns it away (rad) */
const sheetAt = (f: number, d: number, sx: number, sy: number, tumble: number, turn: number, seed: number) => {
  const c = camAt(f), B = basis(c);
  const at: V3 = [0, 1, 2].map((i) => c.pos[i] + B.f[i] * d + B.r[i] * sx + B.u[i] * sy) as V3;
  const to: V3 = [c.pos[0] - at[0], c.pos[1] - at[1], c.pos[2] - at[2]];
  const yaw = Math.atan2(to[0], to[2]), pitch = -Math.atan2(to[1], Math.hypot(to[0], to[2]));
  const t = f / 30 + seed;
  const rot: V3 = [pitch + tumble * 0.7 * Math.sin(t * 1.6) + 0.04 * Math.sin(t * 1.3), yaw + turn + tumble * 1.1 * Math.sin(t * 1.1) + 0.05 * Math.sin(t * 0.9), tumble * 0.5 * Math.cos(t * 1.4) + 0.03 * Math.sin(t * 1.2)];
  return { at, rot };
};

// ---------------------------------------------------------------- the two front pages (EDITIONS: 0 French, 1 English)
const A_IN = BC.years - 6, A_SET = BC.newspapers + 4;      // floats up and settles
const A_OUT = BC.all + 8;                                   // drifts off to the left
const B_IN = BC.all, B_SET = BC.world + 4;                  // floats in from the right and settles
export function sheets(f: number) {
  const ka = out3((f - A_IN) / (A_SET - A_IN)), xa = ramp(f, A_OUT, A_OUT + 40);
  const a = sheetAt(f, lerp(13, 2.05, ka) + 0.9 * xa, lerp(0.35, -0.04, ka) * lerp(13, 2.05, ka) / 2.05 - 1.25 * xa, lerp(0.9, 0.18, ka) - 0.25 * xa, (1 - ka) * 0.9, -0.5 * xa, 0.3);
  const kb = out3((f - B_IN) / (B_SET - B_IN));
  const b = sheetAt(f, lerp(9, 2.25, kb), lerp(2.6, 0.05, kb), lerp(-0.5, 0.2, kb), (1 - kb) * 0.8, 0, 2.1);
  return [
    { ...a, variant: 0, flutter: lerp(0.9, 0.25, ka), show: f >= A_IN - 30 && xa < 1 },
    { ...b, variant: 1, flutter: lerp(0.9, 0.25, kb), show: f >= B_IN - 10 },
  ];
}

export function newsShot(): Shot {
  return {
    id: "c2-news", from: S0, to: S1, ink: false, look: "golden", bloom: JBLOOM.paris, grade: JGRADES.paris, cam: CAM_NEWS,
    xfade: 12, smooth: SMOOTH,
    dof: {
      blur: (f) => 5 * ramp(f, A_IN + 10, A_SET),
      focus: (f) => { const [a, b] = sheets(f); return lerp3(a.at, b.at, ramp(f, B_IN + 4, B_SET)); },
    },
    scene: ({ f, cam }) => {
      const sh = sheets(f);
      return (
        <>
          <ParisRoofs />
          <FlyingNewspapers center={[-6, 36, -14]} size={[26, 8, 34]} wind={[-0.7, 0.25, -2.2]} count={90} seed={11} tumble={0.45}
            keepOut={[{ at: cam.pos, r: 2.4 }, ...sh.map((s) => ({ at: s.at, r: 1.0 }))]} />
          {sh.map((s, i) => (s.show ? <HeroNewspaper key={i} at={s.at} rot={s.rot} variant={s.variant} flutter={s.flutter} /> : null))}
        </>
      );
    },
  };
}
