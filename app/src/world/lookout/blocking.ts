// GH04 agent B: blocking helpers — a person running along a Path (flat run / up stairs / down stairs blended by the
// path's slope, the leg cycle advanced by distance so the feet do not slide), head / hat / foot points for cameras and
// the storm kit. Pure maths (render-safe).
import * as THREE from "three";
import type { PoseLayer, Bone } from "../../cast3d/rig";
import { DIM } from "../../cast3d/rig";
import { personPoint } from "../../cast3d/Person";
import type { PersonSpec } from "../../cast3d/spec";
import { Path, clamp01, V3 } from "./kit";
import { run, climbUp, runDown, RUN } from "./poses";

/** -1..1: how much the path goes down / up stairs around d (averaged over ±0.3 m so the pose blends in) */
export function stairMode(p: Path, d: number) {
  let s = 0;
  for (const k of [-0.3, -0.15, 0, 0.15, 0.3]) { const sl = p.slope(d + k); s += Math.abs(sl) > 0.3 ? Math.sign(sl) : 0; }
  return s / 5;
}
/** leg cycles completed after d metres along the path (stairs need ~2.3x as many cycles per metre as the flat) */
export function cyclesAt(p: Path, d: number) {
  let c = 0;
  for (let i = 1; i < p.pts.length; i++) {
    const a = p.cum[i - 1], b = Math.min(p.cum[i], d);
    if (b <= a) break;
    const sl = Math.abs(p.slope((a + p.cum[i]) / 2));
    c += (b - a) / (sl > 0.3 ? RUN.stairStride : RUN.stride);
  }
  return c;
}
/** pose layers, root position and yaw of someone running along `p` at distance d; `ground` lifts flat parts onto the
 *  terrain (y from the ground function where the path is at y = 0) */
export function runAlong(p: Path, d: number, ground?: (x: number, z: number) => number) {
  const pos = p.at(d);
  if (ground && Math.abs(pos[1]) < 1e-4) pos[1] = ground(pos[0], pos[2]);
  const m = stairMode(p, d), up = clamp01(m), down = clamp01(-m);
  const cyc = cyclesAt(p, d);
  const layers: PoseLayer[] = [{ pose: run, t: cyc * 0.64 }];
  if (up > 0) layers.push({ pose: climbUp, t: cyc * 0.72, w: up });
  if (down > 0) layers.push({ pose: runDown, t: cyc * 0.56, w: down });
  return { pos, yaw: p.yaw(d), layers };
}
/** distance for a run that starts at f0 (ease-in over `ease` frames) at v m/s, capped at `max` with a soft stop */
export function runDist(f: number, f0: number, v: number, max = Infinity, ease = 6) {
  const t = Math.max(0, f - f0), u = v / 30;
  let d = t < ease ? (u * t * t) / (2 * ease) : (u * ease) / 2 + u * (t - ease);
  if (d > max - 0.4) { const over = d - (max - 0.4); d = max - 0.4 + 0.4 * (1 - Math.exp(-over / 0.4)); }
  return Math.min(max, d);
}

type Placed = { spec: PersonSpec; pose?: PoseLayer | PoseLayer[]; t?: number; position?: V3; rotationY?: number; look?: [number, number, number?]; age?: number };
const v3 = (v: THREE.Vector3): V3 => [v.x, v.y, v.z];
/** world centre of the head */
export const headPt = (p: Placed): V3 => v3(personPoint(p, "head", [0, DIM.headC, 0]));
/** world point on the very top of the campaign hat (where a bolt lands) */
export const hatTop = (p: Placed): V3 => v3(personPoint(p, "head", [0, DIM.headC + DIM.headR * 1.66, 0]));
/** world point in a bone's space */
export const bonePt = (p: Placed, b: Bone, local: V3): V3 => v3(personPoint(p, b, local));
/** the front-top edge of the right boot's toe cap (foot space) — where the burned hole is (props.tsx BootHole) */
export const BOOT_HOLE_LOCAL: V3 = [0, 0.027, 0.124];
