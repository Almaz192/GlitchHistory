// <YamaPerson>: <Person> plus the video 03 extras, attached to the bones every frame (Person.attach), so they follow any
// pose: the hero's untucked shirt tail (skinned to the pelvis / spine / thighs like skirt.tsx, fluttering with `wind`),
// the injuries (burned: torn left sleeve flap, reddened left forearm + left cheek; bandaged: wraps on the left forearm and
// hand, a head wrap with a pad over the left cheek), the boss's waistcoat + tie and the clerks' black sleeve covers.
// Render-safe: geometry / materials are created in useMemo (or module-cached) and every vertex / matrix / opacity is
// written DURING RENDER; the only effects dispose on unmount.
import React, { useEffect, useMemo } from "react";
import * as THREE from "three";
import { Person, PersonProps } from "./Person";
import { DIM, Mats } from "./rig";
import * as P from "./parts";
import { PersonSpec, faded, shade, hashId } from "./spec";

export type YamaInjury = "none" | "burned" | "bandaged";
export type YamaSpec = PersonSpec & {
  yama?: { hem?: boolean; injury?: YamaInjury; waistcoat?: string; tie?: string; armCovers?: string };
};
export type YamaPersonProps = Omit<PersonProps, "spec"> & {
  spec: YamaSpec;
  injury?: YamaInjury;   // overrides spec.yama.injury
  injuryK?: number;      // 0..1 how far the injury has appeared (default 1)
  wind?: number;         // 0..1 shirt-tail flutter
  windYaw?: number;      // deg, WORLD direction the wind blows toward (0 = +z, 90 = +x)
};

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const sm = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const R = DIM.headR;

// ---------------------------------------------------------------- canvas textures (module cache)
const TEX = new Map<string, THREE.CanvasTexture>();
const rng = (seed: number) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const ctex = (key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, wrap = false) => {
  let t = TEX.get(key);
  if (t) return t;
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  draw(cv.getContext("2d")!);
  t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (wrap) t.wrapS = THREE.RepeatWrapping;
  TEX.set(key, t);
  return t;
};
/** reddened skin: soft blotches, alpha fading out to the edges. kind "patch" = radial (cheek), "sleeve" = fades at both
 *  ends of v (an arm shell; u wraps around) */
const redTex = (kind: "patch" | "sleeve") => ctex(`yamaRed:${kind}`, 256, 256, (g) => {
  const S = 256, r = rng(kind === "patch" ? 31 : 37);
  const id = g.createImageData(S, S);
  const blobs = Array.from({ length: 26 }, () => [r() * S, r() * S, 12 + r() * 34, 0.45 + r() * 0.55] as [number, number, number, number]);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    let m = 0;
    for (const [x, y, rr, k] of blobs) {
      const dx = kind === "sleeve" ? Math.min(Math.abs(i - x), S - Math.abs(i - x)) : i - x;
      m = Math.max(m, k * Math.exp(-(dx * dx + (j - y) ** 2) / (rr * rr)));
    }
    let a: number;
    if (kind === "patch") { const u = i / S * 2 - 1, v = j / S * 2 - 1; a = (1 - sm(0.35, 1.0, Math.hypot(u, v))) * (0.55 + 0.45 * m); }
    else { const v = j / (S - 1); a = sm(0.0, 0.18, v) * (1 - sm(0.82, 1.0, v)) * (0.6 + 0.4 * m); }
    const o = (j * S + i) * 4;
    // deeper red in the blotches, pinker around
    id.data[o] = 214 - 30 * m; id.data[o + 1] = 92 - 40 * m; id.data[o + 2] = 72 - 30 * m; id.data[o + 3] = Math.round(255 * clamp01(a));
  }
  g.putImageData(id, 0, 0);
}, kind === "sleeve");
/** gauze: off-white with a faint weave and a few creases (tinted by the material colour) */
const gauzeTex = () => ctex("yamaGauze", 128, 128, (g) => {
  const r = rng(5);
  g.fillStyle = "#ffffff"; g.fillRect(0, 0, 128, 128);
  g.fillStyle = "rgba(120,110,95,0.10)";
  for (let i = 0; i < 128; i += 4) { g.fillRect(i, 0, 1, 128); g.fillRect(0, i, 128, 1); }
  for (let i = 0; i < 9; i++) { g.strokeStyle = `rgba(110,98,84,${0.08 + r() * 0.08})`; g.lineWidth = 2; g.beginPath(); const y = r() * 128; g.moveTo(0, y); g.bezierCurveTo(40, y + (r() - 0.5) * 20, 90, y + (r() - 0.5) * 20, 128, y + (r() - 0.5) * 10); g.stroke(); }
}, true);
/** the torn sleeve flap: cloth with a scorched, frayed lower edge */
const flapTex = () => ctex("yamaFlap", 128, 128, (g) => {
  const r = rng(9);
  g.fillStyle = "#ffffff"; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(0,0,0,${0.03 + r() * 0.04})`; g.fillRect(r() * 128, r() * 128, 1 + r() * 3, 1); }
  const gr = g.createLinearGradient(0, 128, 0, 60);
  gr.addColorStop(0, "rgba(48,30,18,0.92)"); gr.addColorStop(0.3, "rgba(96,66,40,0.55)"); gr.addColorStop(0.7, "rgba(130,100,70,0.18)"); gr.addColorStop(1, "rgba(120,90,60,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
});

// ---------------------------------------------------------------- head-space shapes (head centre at 0, before the head-shape scale)
/** the crop hair shell's lower edge (polar angle from the crown, per azimuth phi; phi = 0 at the face): parts.ts hairGeo */
const cropTh = (phi: number) => { const ap = Math.abs(phi); return 0.3 * Math.PI + sm(0.7, 1.5, ap) * 0.09 * Math.PI + sm(1.6, 2.6, ap) * 0.11 * Math.PI; };
/** radius of what is under a bandage at a direction: the scalp, or the hair shell where the hair covers it */
const underR = (d: THREE.Vector3, hair: boolean) => {
  if (!hair) return R;
  const th = Math.acos(THREE.MathUtils.clamp(d.y, -1, 1)), phi = Math.atan2(d.x, d.z), lim = cropTh(phi);
  return R * (1 + 0.032 * (1 - sm(lim - 0.06, lim + 0.04, th)));
};
/** a cloth band lying on the head: dirAt(u, v) -> unit direction (u along, v across -1..1), with thickness and closed
 *  side rims tucked into the surface */
function headBand(key: string, nu: number, nv: number, dirAt: (u: number, v: number) => THREE.Vector3, thick: number, hair: boolean) {
  return P.geo(`yamaBand:${key}`, () => {
    const rows = nv + 3, pos: number[] = [], uv: number[] = [], idx: number[] = [];
    for (let i = 0; i <= nu; i++) {
      const u = i / nu;
      for (let j = 0; j < rows; j++) {
        const jj = Math.min(nv, Math.max(0, j - 1)), v = (jj / nv) * 2 - 1;
        const d = dirAt(u, v).normalize(), rr = underR(d, hair) + (j === 0 || j === rows - 1 ? -0.004 : thick * (1 - 0.25 * v * v));
        pos.push(d.x * rr, d.y * rr, d.z * rr);
        uv.push(u * 4, (j / (rows - 1)));
        if (i < nu && j < rows - 1) { const a = i * rows + j, b = a + rows; idx.push(a, b, a + 1, b, b + 1, a + 1); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  });
}
/** the head wrap: round the head above the brows, dipping on the left (+x) side */
const HEAD_WRAP = () => headBand("wrap", 96, 4, (u, v) => {
  const phi = u * Math.PI * 2 - Math.PI, yc = 0.5 - 0.1 * Math.sin(phi) + 0.02 * Math.cos(phi), y = THREE.MathUtils.clamp(yc + v * 0.075, -0.99, 0.99);
  const rxz = Math.sqrt(1 - y * y);
  return new THREE.Vector3(Math.sin(phi) * rxz, y, Math.cos(phi) * rxz);
}, 0.012, true);
/** a strip down the left side of the face from the wrap to the cheek pad */
const SIDE_STRIP = () => headBand("strip", 10, 3, (u, v) => {
  const y = 0.37 - u * 0.57, rxz = Math.sqrt(1 - y * y), phi = ((66 - 22 * u) * Math.PI) / 180 + (v * 0.065) / rxz;
  return new THREE.Vector3(Math.sin(phi) * rxz, y, Math.cos(phi) * rxz);
}, 0.01, true);
/** a patch of the face surface (face coords: +x = the person's left, +y up, in head radii) lifted by `lift` (fraction of R) */
const facePatch = (key: string, cx: number, cy: number, hx: number, hy: number, lift: number) => P.geo(`yamaPatch:${key}`, () => {
  const n = 16, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const u = (i / n) * 2 - 1, v = (j / n) * 2 - 1, x = cx + u * hx, y = cy + v * hy, z = Math.sqrt(Math.max(0, 1 - x * x - y * y));
    const d = new THREE.Vector3(x, y, z).normalize().multiplyScalar(R * (1 + lift));
    pos.push(d.x, d.y, d.z); uv.push(i / n, j / n);
    if (i < n && j < n) { const a = j * (n + 1) + i, b = a + n + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
});
/** the cheek pad: a soft squashed ellipsoid half-sunk into the cheek (centre at the face point, axes along the surface) */
const PAD_AT: [number, number] = [0.56, -0.33];
const padMatrix = (() => {
  const [x, y] = PAD_AT, n = new THREE.Vector3(x, y, Math.sqrt(1 - x * x - y * y)).normalize();
  const t = new THREE.Vector3(0, 1, 0).cross(n).normalize(), b = n.clone().cross(t).normalize();
  return new THREE.Matrix4().makeBasis(t, b, n).setPosition(n.clone().multiplyScalar(R * 0.995)).multiply(new THREE.Matrix4().makeScale(0.21 * R, 0.17 * R, 0.07 * R));
})();

// ---------------------------------------------------------------- arm shells (bone space: joint at 0, the limb runs down -y)
/** a lathe shell over a taper(r0 -> r1, L) between y0 and y1 (both <= 0), `out` m outside it */
const limbShell = (key: string, r0: number, r1: number, L: number, y0: number, y1: number, out: number) => P.geo(`yamaShell:${key}:${[r0, r1, L, y0, y1, out].map((v) => v.toFixed(4)).join(",")}`, () => {
  const pts: THREE.Vector2[] = [];
  for (let j = 0; j <= 12; j++) { const y = y1 + ((y0 - y1) * j) / 12; pts.push(new THREE.Vector2(r0 + ((r1 - r0) * -y) / L + out, y)); }
  return new THREE.LatheGeometry(pts, 28);
});
/** the torn flap of the left sleeve: an open arc of cloth on the outer side, ragged scorched lower edge */
const sleeveFlap = (w: number) => P.geo(`yamaFlapG:${w.toFixed(2)}`, () => {
  const arc = 2.1, h = 0.13, g = new THREE.CylinderGeometry(0.072 * w, 0.095 * w, h, 18, 6, true, Math.PI / 2 - arc / 2 + 0.3, arc);
  g.translate(0, -0.093 - h / 2, 0);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), k = sm(-0.093, -0.093 - h, y), a = Math.atan2(p.getX(i), p.getZ(i));
    const tooth = Math.abs(Math.sin(a * 11.0 + 0.7)) * 0.6 + Math.abs(Math.sin(a * 23.0 + 2.1)) * 0.4;
    p.setY(i, y + k * k * 0.04 * tooth);
    const s = 1 + 0.06 * k * Math.sin(a * 7);                      // a little crumpled
    p.setX(i, p.getX(i) * s); p.setZ(i, p.getZ(i) * s);
  }
  g.computeVertexNormals();
  return g;
});

// ---------------------------------------------------------------- waistcoat (spine space)
const TSURF = P.surfOf(P.TORSO, 1, 1);
const waistcoatGeo = (w: number) => P.geo(`yamaVest:${w.toFixed(2)}`, () => {
  const NU = 56, NV = 14, y0 = -0.085, y1 = 0.292, pos: number[] = [], idx: number[] = [], uv: number[] = [];
  const sx = P.TORSO_SX * w, sz = P.TORSO_SZ * w;
  for (let j = 0; j <= NV; j++) {
    const y = y0 + ((y1 - y0) * j) / NV;
    // outside the shirt everywhere and outside the trousers' waist (hips r 0.215 / 0.221 in these units) at the bottom
    const r = Math.max(TSURF(y)[0] * 1.06 + 0.004, y < 0.07 ? 0.236 - 0.06 * Math.max(0, y - 0.02) : 0);
    const gap = 0.02 + 0.62 * sm(0.1, y1, y);                      // the V opening (half angle at the front)
    for (let i = 0; i <= NU; i++) {
      const a = gap + ((Math.PI * 2 - 2 * gap) * i) / NU;
      pos.push(Math.sin(a) * r * sx, y, Math.cos(a) * r * sz * 1.04);
      uv.push(i / NU, j / NV);
      if (i < NU && j < NV) { const A = j * (NU + 1) + i, B = A + NU + 1; idx.push(A, B, A + 1, B, B + 1, A + 1); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
});
const vestFront = (w: number, y: number) => {
  const r = Math.max(TSURF(y)[0] * 1.06 + 0.004, y < 0.07 ? 0.236 - 0.06 * Math.max(0, y - 0.02) : 0);
  return r * P.TORSO_SZ * w * 1.04;
};

// ---------------------------------------------------------------- the shirt tail (pelvis space, skinned like skirt.tsx)
const HEM_PROF: [number, number][] = [[0.229, -0.078], [0.226, -0.02], [0.223, 0.05], [0.221, 0.104], [0.212, 0.13], [0.19, 0.162]];
const HEM_HINGE = 0.104, NU = 44, NV = 10;
type Hem = { g: THREE.BufferGeometry; rest: Float32Array; ang: Float32Array; ws: Float32Array; wt: Float32Array; wf: Float32Array; front: Float32Array; wl: Float32Array; n: number };
function makeHem(w: number): Hem {
  const prof = HEM_PROF, y0 = prof[0][1], y1 = prof[prof.length - 1][1];
  const radAt = (y: number) => { for (let i = 1; i < prof.length; i++) if (y <= prof[i][1]) { const [r0, a] = prof[i - 1], [r1, b] = prof[i]; return r0 + ((r1 - r0) * (y - a)) / (b - a); } return prof[prof.length - 1][0]; };
  const sx = 1.04 * w, sz = 0.745 * w;
  const n = (NU + 1) * (NV + 1);
  const rest = new Float32Array(n * 3), ang = new Float32Array(n), ws = new Float32Array(n), wt = new Float32Array(n), wf = new Float32Array(n), front = new Float32Array(n), wl = new Float32Array(n);
  const uv = new Float32Array(n * 2);
  for (let i = 0; i <= NU; i++) {
    const a = (i / NU) * Math.PI * 2;
    for (let j = 0; j <= NV; j++) {
      const k = i * (NV + 1) + j, y = y0 + (j / NV) * (y1 - y0), r = radAt(y);
      rest.set([Math.sin(a) * r * sx, y, Math.cos(a) * r * sz], k * 3);
      uv.set([i / NU, j / NV], k * 2);
      ang[k] = a;
      ws[k] = Math.pow(clamp01((HEM_HINGE - y) / (HEM_HINGE - y0)), 1.25);
      wt[k] = sm(0.11, 0.16, y);
      const fz = sm(-0.5, 0.5, Math.cos(a));
      front[k] = fz; wf[k] = 0.95 * (0.3 + 0.7 * fz); wl[k] = sm(-0.55, 0.55, Math.sin(a));
    }
  }
  const idx: number[] = [];
  for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) { const a = i * (NV + 1) + j, b = a + NV + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  return { g, rest, ang, ws, wt, wf, front, wl, n };
}
const _p = new THREE.Vector3(), _a = new THREE.Vector3(), _s = new THREE.Vector3(), _l = new THREE.Vector3(), _r = new THREE.Vector3(), _q = new THREE.Vector3();
const _dl = new THREE.Vector3(), _dr = new THREE.Vector3(), _inv = new THREE.Matrix4();
/** deform the tail for this frame's bones (+ wind in person space: dir (x, z), strength, time s) */
function poseHem(h: Hem, M: Mats, wind: number, wx: number, wz: number, t: number) {
  const pos = h.g.attributes.position as THREE.BufferAttribute, arr = pos.array as Float32Array;
  const hjL = [DIM.hipX, DIM.hipY, 0], hjR = [-DIM.hipX, DIM.hipY, 0];
  _inv.copy(M.pelvis).invert();
  const thighDir = (hip: THREE.Matrix4, out: THREE.Vector3) => out.set(0, -1, 0).transformDirection(hip).transformDirection(_inv);
  thighDir(M.hipL, _dl); thighDir(M.hipR, _dr);
  const flexL = Math.min(1, Math.acos(THREE.MathUtils.clamp(-_dl.y, -1, 1)) / (Math.PI * 0.45));
  const flexR = Math.min(1, Math.acos(THREE.MathUtils.clamp(-_dr.y, -1, 1)) / (Math.PI * 0.45));
  // the wind in pelvis space (horizontal)
  const wd = new THREE.Vector3(wx, 0, wz).transformDirection(_inv); wd.y = 0; if (wd.lengthSq() > 1e-6) wd.normalize();
  const gust = 0.75 + 0.25 * Math.sin(t * 1.7) * Math.sin(t * 0.63 + 1.3);
  for (let k = 0; k < h.n; k++) {
    _p.fromArray(h.rest, k * 3);
    const s = h.ws[k], a = h.ang[k];
    if (wind > 0 && s > 0) {
      const nx = Math.sin(a), nz = Math.cos(a), lee = Math.max(0, nx * wd.x + nz * wd.z);
      const flut = Math.sin(5 * a - 13 * t + 1.6 * Math.sin(3.1 * t)) * 0.5 + Math.sin(9 * a + 17 * t) * 0.25;
      const dr = wind * gust * Math.pow(s, 1.2) * (0.006 + 0.022 * lee + 0.007 * flut * (0.4 + lee));
      _p.x += nx * dr + wd.x * wind * s * 0.008; _p.z += nz * dr + wd.z * wind * s * 0.008;
      _p.y += wind * s * s * (0.004 + 0.008 * lee * (0.6 + 0.4 * Math.sin(11 * t + a * 3)));
    }
    _a.copy(_p).applyMatrix4(M.pelvis);
    if (h.wt[k] > 0) { _s.set(_p.x, _p.y - DIM.spineY, _p.z).applyMatrix4(M.spine); _a.lerp(_s, h.wt[k]); }
    const f = h.wf[k] * s;
    if (f > 1e-4) {
      const tight = 1 - 0.5 * h.front[k] * s;
      _q.set(_p.x - hjL[0], _p.y - hjL[1], _p.z * (1 - (1 - tight) * flexL)); _l.copy(_q).applyMatrix4(M.hipL);
      _q.set(_p.x - hjR[0], _p.y - hjR[1], _p.z * (1 - (1 - tight) * flexR)); _r.copy(_q).applyMatrix4(M.hipR);
      _l.multiplyScalar(h.wl[k]).addScaledVector(_r, 1 - h.wl[k]);
      _a.multiplyScalar(1 - f).addScaledVector(_l, f);
    }
    arr[k * 3] = _a.x; arr[k * 3 + 1] = _a.y; arr[k * 3 + 2] = _a.z;
  }
  pos.needsUpdate = true;
  h.g.computeVertexNormals();
  const nor = h.g.attributes.normal as THREE.BufferAttribute, na = nor.array as Float32Array;
  for (let j = 0; j <= NV; j++) {
    const a = j * 3, b = (NU * (NV + 1) + j) * 3;
    for (let c = 0; c < 3; c++) { const m = (na[a + c] + na[b + c]) / 2; na[a + c] = m; na[b + c] = m; }
  }
  nor.needsUpdate = true;
}

// ---------------------------------------------------------------- materials (per person)
type MO = { map?: THREE.Texture | null; rough?: number; side?: THREE.Side; transparent?: boolean; opacity?: number; offset?: boolean };
class Mats2 {
  m = new Map<string, THREE.MeshStandardMaterial>();
  get(key: string, color: string, o: MO = {}) {
    let mat = this.m.get(key);
    if (!mat) {
      mat = new THREE.MeshStandardMaterial({ roughness: o.rough ?? 0.9, metalness: 0, side: o.side ?? THREE.FrontSide, map: o.map ?? null, transparent: !!o.transparent, depthWrite: !o.transparent });
      if (o.offset) { mat.polygonOffset = true; mat.polygonOffsetFactor = -2; mat.polygonOffsetUnits = -2; }
      this.m.set(key, mat);
    }
    mat.color.set(color);
    if (o.opacity !== undefined) mat.opacity = o.opacity;
    return mat;
  }
  dispose() { this.m.forEach((x) => x.dispose()); }
}

// ---------------------------------------------------------------- the component
export const YamaPerson: React.FC<YamaPersonProps> = (props) => {
  const { spec, injury: injuryProp, injuryK = 1, wind = 0, windYaw = 0, attach, ...rest } = props;
  const y = spec.yama ?? {};
  const injury: YamaInjury = injuryProp ?? y.injury ?? "none";
  const k = clamp01(injuryK);
  const age = clamp01(props.age ?? spec.age ?? 0);
  const wear = clamp01(props.wear ?? spec.wear ?? 0);
  const w = Math.round((spec.build ?? 1) * (1 - 0.1 * age) * 100) / 100;
  const seed = spec.seed ?? hashId(spec.id);
  const sh = props.shadows ?? true;
  const mats = useMemo(() => new Mats2(), []);
  const hem = useMemo(() => (y.hem ? makeHem(w) : null), [y.hem, w]);
  useEffect(() => () => { mats.dispose(); hem?.g.dispose(); }, [mats, hem]);

  // wind direction in person space
  const yaw = ((windYaw - (props.rotationY ?? 0)) * Math.PI) / 180, wx = Math.sin(yaw), wz = Math.cos(yaw);
  const shirt = faded(spec.top.color, wear);
  const hs = P.SHAPE[spec.headShape ?? "round"];

  const extra = (M: Mats): React.ReactNode => {
    const out: React.ReactNode[] = [];
    const at = (b: keyof Mats, key: string, kids: React.ReactNode) => <group key={key} matrixAutoUpdate={false} matrix={M[b]}>{kids}</group>;
    const mesh = (key: string, g: THREE.BufferGeometry, m: THREE.Material, pos?: [number, number, number], rot?: [number, number, number], cast = sh) =>
      <mesh key={key} geometry={g} material={m} position={pos} rotation={rot} castShadow={cast} receiveShadow={sh} />;

    // ---- the shirt tail
    if (hem) {
      poseHem(hem, M, wind, wx, wz, props.t ?? 0);
      const m = mats.get("hem", shirt, { map: P.wearTexture(wear, seed), side: THREE.DoubleSide });
      out.push(<mesh key="hem" geometry={hem.g} material={m} castShadow={sh} receiveShadow={sh} frustumCulled={false} />);
      // the lowest shirt button, on the tail (front centre)
      const bz = 0.2245 * 0.745 * w + 0.006;
      out.push(at("pelvis", "hemBtn", mesh("b", P.sphere(0.0095, 10, 8), mats.get("btn", spec.top.buttons ?? shade(spec.top.color, 0.55), { rough: 0.6 }), [0, 0.03, bz])));
    }

    // ---- waistcoat + tie
    if (y.waistcoat) {
      const vm = mats.get("vest", y.waistcoat, { side: THREE.DoubleSide, map: P.wearTexture(0.05, seed + 9) });
      const btn = mats.get("vestBtn", shade(y.waistcoat, 0.55), { rough: 0.55 });
      const kids: React.ReactNode[] = [mesh("vest", waistcoatGeo(w), vm)];
      [-0.04, 0.0, 0.04, 0.08].forEach((yy, i) => kids.push(mesh(`vb${i}`, P.sphere(0.0085, 10, 8), btn, [0, yy, vestFront(w, yy) + 0.003])));
      if (y.tie) {
        const tm = mats.get("tie", y.tie, { rough: 0.7 });
        const zf = (yy: number) => TSURF(yy)[1] * P.TORSO_SZ * w;
        kids.push(mesh("tie", P.rbox(0.03, 0.15, 0.01, 0.005), tm, [0, 0.235, zf(0.235) + 0.008], [-0.42, 0, 0]));
        kids.push(mesh("knot", P.rbox(0.032, 0.026, 0.016, 0.007), tm, [0, 0.318, zf(0.318) + 0.012], [-0.6, 0, 0]));
      }
      out.push(at("spine", "vest", kids));
    }

    // ---- clerks' sleeve covers (over long sleeves)
    if (y.armCovers) {
      const cm = mats.get("covers", y.armCovers, { side: THREE.DoubleSide, rough: 0.8 });
      for (const b of ["elL", "elR"] as const) out.push(at(b, `cv${b}`, <>
        {mesh("t", P.tube(0.071 * w, 0.067 * w, 0.14), cm, [0, -0.028, 0])}
        {mesh("r0", P.ring(0.07 * w, 0.07 * w, 0.02, 0.1), cm, [0, -0.03, 0])}
        {mesh("r1", P.ring(0.066 * w, 0.066 * w, 0.022, 0.12), cm, [0, -0.165, 0])}
      </>));
    }

    // ---- injuries (left side)
    if (injury === "burned" && k > 0.001) {
      const red = mats.get("redArm", "#ffffff", { map: redTex("sleeve"), transparent: true, opacity: 0.92 * k, rough: 0.75 });
      const redFace = mats.get("redFace", "#ffffff", { map: redTex("patch"), transparent: true, opacity: 0.85 * k, rough: 0.75, offset: true });
      out.push(at("elL", "redFore", mesh("s", limbShell("fore", 0.047 * w, 0.042 * w, DIM.fore, -0.004, -0.196, 0.0016), red, undefined, undefined, false)));
      out.push(at("shL", "redUp", mesh("s", limbShell("up", 0.054 * w, 0.047 * w, DIM.upper, -0.13, -0.205, 0.0016), red, undefined, undefined, false)));
      if (k > 0.05) {
        const fm = mats.get("flap", shirt, { map: flapTex(), side: THREE.DoubleSide });
        out.push(at("shL", "flap", <group scale={[1, 0.25 + 0.75 * sm(0.05, 0.5, k), 1]} position={[0, -0.093 * (1 - (0.25 + 0.75 * sm(0.05, 0.5, k))), 0]}>{mesh("f", sleeveFlap(w), fm)}</group>));
      }
      out.push(at("head", "redCheek", <group position={[0, DIM.headC, 0]} scale={hs}>{mesh("c", facePatch("cheek", 0.56, -0.2, 0.26, 0.22, 0.004), redFace, undefined, undefined, false)}</group>));
    }
    if (injury === "bandaged" && k > 0.001) {
      const gz = mats.get("gauze", "#f3eee2", { map: gauzeTex(), rough: 0.95 });
      const wraps: React.ReactNode[] = [];
      for (let i = 0; i < 6; i++) {
        const yy = -0.03 - i * 0.03, r = 0.047 * w + ((0.042 - 0.047) * w * -yy) / DIM.fore;
        wraps.push(mesh(`w${i}`, P.ring(r - 0.0015, r - 0.0015, 0.034, 0.16), gz, [0, yy, 0], [(i % 2 ? 0.16 : -0.12), 0, i % 2 ? 0.06 : -0.05]));
      }
      out.push(at("elL", "wrapFore", wraps));
      out.push(at("haL", "wrapHand", mesh("h", P.ring(0.03 * w, 0.042, 0.03, 0.2), gz, [0, -0.07, 0.004], [0.08, 0, 0])));
      out.push(at("head", "headBand", <group position={[0, DIM.headC, 0]} scale={hs}>
        {mesh("wrap", HEAD_WRAP(), gz)}
        {/* a flat gauze pad on the left cheek (the old side strip + round pad read as a headset microphone) */}
        {mesh("pad", facePatch("gauzePad", 0.5, -0.2, 0.2, 0.17, 0.03), gz)}
      </group>));
    }
    if (attach) out.push(<React.Fragment key="user">{attach(M)}</React.Fragment>);
    return out;
  };

  return <Person {...rest} spec={spec} attach={extra} />;
};
