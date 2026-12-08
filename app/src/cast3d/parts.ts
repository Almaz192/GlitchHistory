// Cast3D geometry and cloth textures: procedural, cached per shape (module-level; shared by every person and canvas).
// All shapes are soft (lathes, capsules, rounded boxes): a toy figure, matte cloth, no sharp CG edges.
import * as THREE from "three";
import { DIM } from "./rig";

const G = new Map<string, THREE.BufferGeometry>();
export const geo = <T extends THREE.BufferGeometry>(key: string, make: () => T): T => {
  let g = G.get(key) as T | undefined;
  if (!g) { g = make(); G.set(key, g); }
  return g;
};
const k3 = (...n: number[]) => n.map((v) => v.toFixed(4)).join(",");

/** a limb from its joint (y = 0) down to y = -L: capsule of radius r (caps hide the joints when bending) */
export const limb = (r: number, L: number) => geo(`limb:${k3(r, L)}`, () => {
  const g = new THREE.CapsuleGeometry(r, L, 8, 20);
  g.translate(0, -L / 2, 0);
  return g;
});
/** a tapered limb r0 (top) -> r1 (bottom) with round ends */
export const taper = (r0: number, r1: number, L: number) => geo(`taper:${k3(r0, r1, L)}`, () => {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 8; i++) { const a = -Math.PI / 2 + (i / 8) * (Math.PI / 2); pts.push(new THREE.Vector2(Math.cos(a) * r1, -L + Math.sin(a) * r1)); }
  for (let i = 0; i <= 8; i++) { const a = (i / 8) * (Math.PI / 2); pts.push(new THREE.Vector2(Math.cos(a) * r0, Math.sin(a) * r0)); }
  return new THREE.LatheGeometry(pts, 22);
});
/** a lathe from [radius, y] points (bottom -> top), scaled in x / z */
export const lathe = (key: string, pts: [number, number][], sx = 1, sz = 1, segs = 40, phi0 = 0, phiL = Math.PI * 2) => geo(`lathe:${key}:${k3(sx, sz, phi0, phiL)}`, () => {
  const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(r, 1e-4), y)), segs, phi0, phiL);
  g.scale(sx, 1, sz);
  g.computeVertexNormals();
  return g;
});
/** rounded box centred at the origin */
export const rbox = (sx: number, sy: number, sz: number, r: number, seg = 5) => geo(`rbox:${k3(sx, sy, sz, r)}:${seg}`, () => {
  const g = new THREE.BoxGeometry(1, 1, 1, seg * 2, seg * 2, seg * 2);
  const p = g.attributes.position as THREE.BufferAttribute, n = g.attributes.normal as THREE.BufferAttribute;
  const h = [sx / 2 - r, sy / 2 - r, sz / 2 - r].map((v) => Math.max(v, 1e-4));
  const v = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.set(p.getX(i) * sx, p.getY(i) * sy, p.getZ(i) * sz);
    c.set(THREE.MathUtils.clamp(v.x, -h[0], h[0]), THREE.MathUtils.clamp(v.y, -h[1], h[1]), THREE.MathUtils.clamp(v.z, -h[2], h[2]));
    d.subVectors(v, c);
    if (d.lengthSq() < 1e-12) d.set(n.getX(i), n.getY(i), n.getZ(i));
    d.normalize();
    p.setXYZ(i, c.x + d.x * r, c.y + d.y * r, c.z + d.z * r);
    n.setXYZ(i, d.x, d.y, d.z);
  }
  return g;
});
export const sphere = (r: number, w = 24, h = 18) => geo(`sph:${k3(r)}:${w}`, () => new THREE.SphereGeometry(r, w, h));
export const cyl = (r0: number, r1: number, h: number, seg = 20, open = false) => geo(`cyl:${k3(r0, r1, h)}:${seg}:${open}`, () => new THREE.CylinderGeometry(r0, r1, h, seg, 1, open));

// ---------------------------------------------------------------- body profiles
/** torso (spine space): [radius, y], bottom -> top */
export const TORSO: [number, number][] = [[0,-0.089],[0.12,-0.0854],[0.183,-0.0694],[0.204,-0.0312],[0.21,0.0534],[0.212,0.1691],[0.206,0.2359],[0.19,0.283],[0.165,0.316],[0.12,0.3427],[0.06,0.3569],[0,0.3605]];
/** trousers top (pelvis space) */
export const HIPS: [number, number][] = [[0, -0.155], [0.1, -0.15], [0.165, -0.128], [0.203, -0.08], [0.214, -0.02], [0.215, 0.09], [0.205, 0.103], [0, 0.104]];
export const TORSO_SX = 1.04, TORSO_SZ = 0.72;
const radAt = (prof: [number, number][], y: number) => {
  const body = prof.filter(([r]) => r > 0.05);
  if (y <= body[0][1]) return body[0][0];
  for (let i = 1; i < body.length; i++) if (y <= body[i][1]) { const [r0, y0] = body[i - 1], [r1, y1] = body[i]; return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0); }
  return body[body.length - 1][0];
};
export type Surf = (y: number) => [number, number];
export const surfOf = (prof: [number, number][], sx: number, sz: number): Surf => (y) => { const r = radAt(prof, y); return [r * sx, r * sz]; };

/** a strap / belt hugging a body: the ellipse C + a cos(f) U + b sin(f) V, each point pushed out radially onto the
 *  surface (+off); w wide across the ellipse plane. Two-sided ribbon. */
export const wrapBand = (key: string, surf: Surf, C: [number, number, number], U: [number, number, number], V: [number, number, number], a: number, b: number, w: number, off: number, n = 72) =>
  geo(`band:${key}`, () => {
    const u = new THREE.Vector3(...U).normalize(), v = new THREE.Vector3(...V).normalize(), W = new THREE.Vector3().crossVectors(u, v).normalize();
    const c = new THREE.Vector3(...C), pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
    const put = (P: THREE.Vector3) => {
      const [rx, rz] = surf(P.y);
      const s = 1 / Math.max(1e-4, Math.sqrt((P.x / rx) ** 2 + (P.z / rz) ** 2));
      const N = new THREE.Vector3(P.x / (rx * rx), 0, P.z / (rz * rz)).normalize();
      const Q = new THREE.Vector3(P.x * s, P.y, P.z * s).addScaledVector(N, off);
      pos.push(Q.x, Q.y, Q.z); nor.push(N.x, N.y, N.z);
    };
    for (let i = 0; i <= n; i++) {
      const f = (i / n) * Math.PI * 2;
      const P = c.clone().addScaledVector(u, a * Math.cos(f)).addScaledVector(v, b * Math.sin(f));
      put(P.clone().addScaledVector(W, w / 2)); put(P.clone().addScaledVector(W, -w / 2));
      uv.push(i / n, 0, i / n, 1);
      if (i < n) { const j = i * 2; idx.push(j, j + 1, j + 2, j + 1, j + 3, j + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    return g;
  });
/** a ring band around an ellipse (belts on limbs, puttee wraps, hat bands): outer wall + top + bottom */
export const ring = (rx: number, rz: number, w: number, t: number) => geo(`ring:${k3(rx, rz, w, t)}`, () => {
  const pts: [number, number][] = [[1, -w / 2], [1 + t, -w / 2], [1 + t, w / 2], [1, w / 2]];
  const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 36);
  g.scale(rx, 1, rz);
  g.computeVertexNormals();
  return g;
});
/** an open tube (sleeve end, trouser cuff) with an optional ragged hem */
export const tube = (r0: number, r1: number, L: number, rag = 0, seed = 1) => geo(`tube:${k3(r0, r1, L, rag)}:${seed}`, () => {
  const g = new THREE.CylinderGeometry(r0, r1, L, 28, 4, true);
  g.translate(0, -L / 2, 0);
  if (rag > 0) {
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      if (y < -L + 1e-4) {
        const a = Math.atan2(p.getX(i), p.getZ(i));
        const tooth = Math.abs(((a * 4.5 + seed) / Math.PI) % 1) ; // sawtooth 0..1
        const j = Math.sin(a * 7 + seed * 3) * 0.5 + 0.5;
        p.setY(i, y + rag * (0.25 + 0.75 * Math.abs(tooth - 0.5) * 2 * j));
      }
    }
    g.computeVertexNormals();
  }
  return g;
});

// ---------------------------------------------------------------- head, hair, hats (head space: centre of the head at y = 0)
export type HeadShape = "round" | "egg" | "wide";
export const SHAPE: Record<HeadShape, [number, number, number]> = { round: [1, 1.02, 0.98], egg: [0.97, 1.07, 0.96], wide: [1.06, 0.97, 0.98] };
export const headGeo = (shape: HeadShape) => geo(`head:${shape}`, () => {
  const g = new THREE.SphereGeometry(DIM.headR, 96, 72);
  if (shape === "egg") {
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i) / DIM.headR, k = 1 + 0.06 * (-y); p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k); }
  }
  const s = SHAPE[shape];
  g.scale(s[0], s[1], s[2]);
  g.computeVertexNormals();
  return g;
});

export type HairKind = "crop" | "long" | "none" | "fringe" | "bun";   // fringe / bun: parts_mona.ts
/** hair shell over the scalp. phi = 0 at the face; theta = polar angle from the crown */
export const hairGeo = (kind: HairKind) => geo(`hair:${kind}`, () => {
  const R = DIM.headR * 1.03, nu = 72, nv = 26;
  const pos: number[] = [], idx: number[] = [];
  const sm = (a: number, b: number, x: number) => { const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  for (let i = 0; i <= nu; i++) {
    const phi = -Math.PI + (i / nu) * Math.PI * 2, ap = Math.abs(phi);
    let thMax: number, drop = 0;
    if (kind === "crop") {
      thMax = 0.3 * Math.PI + sm(0.7, 1.5, ap) * 0.09 * Math.PI + sm(1.6, 2.6, ap) * 0.11 * Math.PI;
    } else {
      thMax = 0.3 * Math.PI + sm(0.55, 0.9, ap) * 0.2 * Math.PI;
      drop = sm(0.6, 1.05, ap) * (0.15 + 0.13 * sm(1.1, 2.2, ap));
      drop += Math.sin(phi * 11) * 0.018 * sm(0.7, 1.0, ap);
    }
    const arc = thMax * R, tot = arc + drop;
    for (let j = 0; j <= nv; j++) {
      const s = (j / nv) * tot;
      let x: number, y: number, z: number;
      if (s <= arc) { const th = s / R; x = R * Math.sin(th) * Math.sin(phi); y = R * Math.cos(th); z = R * Math.sin(th) * Math.cos(phi); }
      else { const t = (s - arc) / Math.max(drop, 1e-4), r = R * Math.sin(thMax) * (1 + 0.1 * t); x = r * Math.sin(phi); y = R * Math.cos(thMax) - (s - arc); z = r * Math.cos(phi); }
      pos.push(x, y, z);
      if (i < nu && j < nv) { const a = i * (nv + 1) + j, b = a + nv + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
});

const R0 = DIM.headR;
/** soft field cap (crown + short visor) */
export const CAP_Y = 0.58;  // field cap band height (head radii)
export const fieldCapCrown = () => lathe("fcap", [[R0 * 0.83, R0 * 0.58], [R0 * 0.84, R0 * 0.67], [R0 * 0.83, R0 * 0.84], [R0 * 0.76, R0 * 1.0], [R0 * 0.52, R0 * 1.1], [0, R0 * 1.125]], 1, 1, 48);
export const fieldCapBand = () => lathe("fcapband", [[R0 * 0.83, R0 * 0.575], [R0 * 0.848, R0 * 0.575], [R0 * 0.855, R0 * 0.67], [R0 * 0.84, R0 * 0.672]], 1, 1, 48);
/** cloth neck flaps hanging at the back of the field cap: four panels */
export const capFlaps = () => geo("fcapflaps", () => {
  const parts: THREE.BufferGeometry[] = [];
  const prof: [number, number][] = [[R0 * 1.1, -R0 * 0.36], [R0 * 1.045, -R0 * 0.05], [R0 * 0.99, R0 * 0.25], [R0 * 0.86, R0 * 0.6]];
  // four overlapping panels (alternately a little further out and longer), no gaps onto the head
  const p0 = (98 / 180) * Math.PI, span = (164 / 180) * Math.PI, over = (2.5 / 180) * Math.PI;
  for (let i = 0; i < 4; i++) {
    const k = i % 2 ? 1.018 : 1, dy = i % 2 ? -0.012 : 0;
    const a = p0 + (i * span) / 4 - over;
    parts.push(new THREE.LatheGeometry(prof.map(([r, y], j) => new THREE.Vector2(r * k, y + (j === 0 ? dy : 0))), 8, a, span / 4 + 2 * over));
  }
  const g = mergeGeos(parts);
  g.computeVertexNormals();
  return g;
});
/** peaked (officer) cap: band + wide top */
export const peakBand = () => lathe("pband", [[R0 * 0.9, R0 * 0.46], [R0 * 0.915, R0 * 0.5], [R0 * 0.925, R0 * 0.72], [R0 * 0.9, R0 * 0.74]], 1, 1, 48);
export const peakTop = () => lathe("ptop", [[R0 * 0.88, R0 * 0.7], [R0 * 1.06, R0 * 0.8], [R0 * 1.12, R0 * 0.86], [R0 * 1.08, R0 * 0.93], [R0 * 0.75, R0 * 1.02], [0, R0 * 1.04]], 1, 1, 48);
/** a visor: half an ellipse disc, slightly cupped */
export const visor = (len: number, wid: number) => geo(`visor:${k3(len, wid)}`, () => {
  const g = new THREE.CylinderGeometry(1, 1, 0.012, 32, 1, false, -Math.PI / 2, Math.PI);
  g.scale(wid, 1, len);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i) / wid; p.setY(i, p.getY(i) - 0.012 * x * x); }
  g.computeVertexNormals();
  return g;
});
/** wide conical straw hat (villagers) */
export const salakot = () => lathe("salakot", [[R0 * 1.55, R0 * 0.42], [R0 * 1.5, R0 * 0.47], [R0 * 1.0, R0 * 0.75], [R0 * 0.3, R0 * 1.18], [0, R0 * 1.25]], 1, 1, 48);

/** video 04: park ranger campaign hat (head radii; band bottom at CAMPAIGN_Y). Crown: tall, tapering to a peak with
 *  four pinched dents (front, back, sides) so four ridges run up between them. Brim: flat, stiff, wide, a thin rolled
 *  edge. Band: leather. */
export const CAMPAIGN_Y = 0.5;
export const campaignCrown = () => geo("campaignCrown", () => {
  const y0 = CAMPAIGN_Y;
  const ctl = [[0.875, y0], [0.88, y0 + 0.2], [0.86, y0 + 0.45], [0.79, y0 + 0.7], [0.62, y0 + 0.92], [0.36, y0 + 1.07], [0.13, y0 + 1.14], [0, y0 + 1.16]].map(([r, y]) => new THREE.Vector3(r, y, 0));
  const prof = new THREE.CatmullRomCurve3(ctl, false, "centripetal").getPoints(40);
  const g = new THREE.LatheGeometry(prof.map((v) => new THREE.Vector2(Math.max(v.x, 1e-4) * R0, v.y * R0)), 96);
  const p = g.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const y = v.y / R0, th = Math.atan2(v.x, v.z);
    const k = THREE.MathUtils.smoothstep(y, y0 + 0.3, y0 + 1.0);
    const dent = 0.5 + 0.5 * Math.cos(4 * th);            // 1 at front / sides / back
    const s = 1 - 0.36 * k * dent ** 1.6;
    v.x *= s; v.z *= s;
    v.y -= 0.13 * R0 * k * dent;                              // the dents also press down a little
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
});
export const campaignBrim = () => lathe("campaignBrim", ([[0.83, -0.012], [1.48, -0.012], [1.52, 0.0], [1.5, 0.016], [1.47, 0.02], [0.83, 0.02]] as [number, number][]).map(([r, y]) => [r * R0, (CAMPAIGN_Y + y) * R0] as [number, number]), 1, 1, 96);
export const campaignBand = () => lathe("campaignBand", ([[0.876, 0.02], [0.893, 0.02], [0.898, 0.16], [0.88, 0.165]] as [number, number][]).map(([r, y]) => [r * R0, (CAMPAIGN_Y + y) * R0] as [number, number]), 1, 1, 64);

/** merge non-indexed or indexed geometries (positions / normals / uvs) */
export function mergeGeos(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  let base = 0;
  for (const g0 of list) {
    const g = g0;
    const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n ? n.getX(i) : 0, n ? n.getY(i) : 1, n ? n.getZ(i) : 0); uv.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0); }
    if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(g.index.getX(i) + base);
    else for (let i = 0; i < p.count; i++) idx.push(i + base);
    base += p.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  out.setIndex(idx);
  return out;
}

// ---------------------------------------------------------------- cloth textures (white-based; the material colour tints them)
const TEX = new Map<string, THREE.CanvasTexture>();
const rng = (seed: number) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const canvasTex = (key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat: [number, number] = [1, 1]) => {
  let t = TEX.get(key);
  if (t) return t;
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  draw(cv.getContext("2d")!);
  t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  t.anisotropy = 8;
  TEX.set(key, t);
  return t;
};

/** worn cloth: fabric grain, then (with wear) sun-faded streaks, stains, sewn patches, frayed holes. Quantised to 0.1. */
export function wearTexture(wear: number, seed: number): THREE.CanvasTexture {
  const wq = Math.round(THREE.MathUtils.clamp(wear, 0, 1) * 10) / 10;
  return canvasTex(`wear:${wq}:${seed}`, 512, 512, (g) => {
    const R = rng(seed * 7919 + 13), S = 512;
    g.fillStyle = "#ffffff"; g.fillRect(0, 0, S, S);
    // fabric grain (always)
    for (let i = 0; i < 2200; i++) { g.fillStyle = `rgba(0,0,0,${0.025 + R() * 0.03})`; g.fillRect(R() * S, R() * S, 1 + R() * 3, 1); }
    for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(255,255,255,${0.04 + R() * 0.05})`; g.fillRect(R() * S, R() * S, 1, 1 + R() * 3); }
    const items: { at: number; draw: () => void }[] = [];
    // stains
    for (let i = 0; i < 9; i++) {
      const x = R() * S, y = R() * S, r = 18 + R() * 50, at = 0.15 + R() * 0.6;
      items.push({ at, draw: () => { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, "rgba(70,50,30,0.16)"); gr.addColorStop(1, "rgba(70,50,30,0)"); g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r); } });
    }
    // patches
    for (let i = 0; i < 6; i++) {
      const x = R() * S, y = R() * S, w = 40 + R() * 60, h = 34 + R() * 50, rot = (R() - 0.5) * 0.5, sh = 0.72 + R() * 0.2, at = 0.3 + R() * 0.55, tint = R();
      items.push({ at, draw: () => {
        g.save(); g.translate(x, y); g.rotate(rot);
        const c = Math.round(255 * sh);
        g.fillStyle = tint < 0.5 ? `rgb(${c},${Math.round(c * 0.97)},${Math.round(c * 0.9)})` : `rgb(${Math.round(c * 0.95)},${c},${Math.round(c * 0.93)})`;
        g.fillRect(-w / 2, -h / 2, w, h);
        g.strokeStyle = "rgba(40,30,20,0.55)"; g.lineWidth = 2; g.setLineDash([5, 4]);
        g.strokeRect(-w / 2 + 4, -h / 2 + 4, w - 8, h - 8); g.setLineDash([]);
        g.restore();
      } });
    }
    // holes / tears
    for (let i = 0; i < 6; i++) {
      const x = R() * S, y = R() * S, r = 8 + R() * 16, at = 0.5 + R() * 0.45, pts = Array.from({ length: 9 }, (_, k) => [k / 9 * Math.PI * 2, r * (0.55 + R() * 0.7)] as [number, number]);
      items.push({ at, draw: () => {
        g.fillStyle = "rgba(30,22,16,0.85)"; g.beginPath();
        pts.forEach(([a, rr], k) => { const px = x + Math.cos(a) * rr * 1.4, py = y + Math.sin(a) * rr; if (k) g.lineTo(px, py); else g.moveTo(px, py); });
        g.closePath(); g.fill();
        g.strokeStyle = "rgba(255,255,255,0.35)"; g.lineWidth = 1.5;
        for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2; g.beginPath(); g.moveTo(x + Math.cos(a) * r * 1.3, y + Math.sin(a) * r); g.lineTo(x + Math.cos(a) * r * 1.75, y + Math.sin(a) * r * 1.3); g.stroke(); }
      } });
    }
    // faded streaks
    for (let i = 0; i < 5; i++) {
      const x = R() * S, w = 30 + R() * 80, at = 0.2 + R() * 0.5;
      items.push({ at, draw: () => { g.fillStyle = "rgba(255,250,235,0.12)"; g.fillRect(x, 0, w, S); } });
    }
    for (const it of items.sort((a, b) => a.at - b.at)) if (wq >= it.at) it.draw();
  });
}

/** 1970s shirt print: cream ground, brown / mustard / teal flowers (no letters, no logos) */
export const seventiesTexture = () => canvasTex("print70s", 512, 512, (g) => {
  const S = 512, R = rng(70);
  g.fillStyle = "#f1e3c4"; g.fillRect(0, 0, S, S);
  const cols = ["#8a4b22", "#d79a2b", "#2f8c8a", "#b8552e"];
  for (let i = 0; i < 22; i++) {
    const x = R() * S, y = R() * S, r = 18 + R() * 22, c = cols[i % cols.length];
    for (const [dx, dy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S]]) {
      g.fillStyle = c;
      for (let p = 0; p < 6; p++) { const a = (p / 6) * Math.PI * 2; g.beginPath(); g.ellipse(x + dx + Math.cos(a) * r * 0.62, y + dy + Math.sin(a) * r * 0.62, r * 0.42, r * 0.28, a, 0, Math.PI * 2); g.fill(); }
      g.fillStyle = "#f1e3c4"; g.beginPath(); g.arc(x + dx, y + dy, r * 0.28, 0, Math.PI * 2); g.fill();
      g.fillStyle = cols[(i + 2) % cols.length]; g.beginPath(); g.arc(x + dx, y + dy, r * 0.16, 0, Math.PI * 2); g.fill();
    }
  }
}, [3, 2]);

/** a sheet of paper with typed lines (no readable text) */
export const paperTexture = () => canvasTex("paper", 256, 340, (g) => {
  const R = rng(5);
  g.fillStyle = "#f2ead6"; g.fillRect(0, 0, 256, 340);
  g.fillStyle = "rgba(40,34,28,0.55)";
  for (let y = 40; y < 300; y += 16) { let x = 26; while (x < 230) { const w = 8 + R() * 26; if (x + w > 230) break; g.fillRect(x, y, w, 4); x += w + 6; } }
  g.fillRect(150, 305, 70, 3);
}, [1, 1]);
