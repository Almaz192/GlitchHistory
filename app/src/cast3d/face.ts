// Cast3D faces. The face is painted onto the head sphere by its own material (MeshStandardMaterial + an injected
// shader): eyes, lids, highlights, brows and mouth are ANALYTIC shapes (signed distances, anti-aliased per pixel), so
// they stay razor sharp at any distance - the camera can push right into a pupil. Freckles, stubble, hollow cheeks,
// wrinkles and moustaches come from a 1024 px detail canvas (drawn once per look, cached).
// Face coordinates: front projection of the head, in head radii; (0,0) = head centre, +x = the person's left, +y up.
// Expressions are plain parameter sets, so they blend (sad -> crying over 20 frames is just a lerp).
import * as THREE from "three";

export type Face = {
  eyeW: number; eyeH: number;      // eye size multipliers
  lidT: number; lidTilt: number;   // upper lid: fraction of the eye covered (0..1), slope (+ inner corner down = angry, - = sad)
  lidB: number; lidBC: number;     // lower lid: fraction covered, arch (+ = smiling cheeks push it up in the middle)
  shut: number; shutC: number;     // closed amount (0..1) and closed-line curve (+ = U, peaceful; - = n)
  hl: number; wet: number;         // highlight size, glistening (tears welling, never falling)
  bags: number;                    // dark crescents under the eyes
  browY: number; browTilt: number; browArch: number; browW: number;   // brow height, slope (+ angry), arch, thickness
  mouthY: number; mouthW: number; mouthC: number; mouthO: number;      // mouth height, width, curve (+ smile), open
  mouthWob: number; mouthTilt: number; mouthT: number;                  // trembling, slant, line thickness
  asymBrow: number; asymLid: number;  // one brow up / one eye narrower (suspicious)
  blush: number;
};

export const FACE0: Face = {
  eyeW: 1, eyeH: 1, lidT: 0.06, lidTilt: 0, lidB: 0, lidBC: 0, shut: 0, shutC: 0.6, hl: 1, wet: 0, bags: 0,
  browY: 0, browTilt: 0, browArch: 0.3, browW: 1,
  mouthY: 0, mouthW: 0.8, mouthC: 0.08, mouthO: 0, mouthWob: 0, mouthTilt: 0, mouthT: 1,
  asymBrow: 0, asymLid: 0, blush: 0,
};

export const EXPRS = {
  neutral: {},
  determined: { lidT: 0.24, lidTilt: 0.32, browY: -0.035, browTilt: 0.42, browArch: 0.1, browW: 1.15, mouthC: -0.06, mouthW: 0.85, mouthT: 1.2 },
  stern: { lidT: 0.32, lidTilt: 0.18, browY: -0.055, browTilt: 0.6, browArch: 0.0, browW: 1.25, mouthC: -0.22, mouthW: 0.72, mouthT: 1.15 },
  sad: { lidT: 0.3, lidTilt: -0.42, browY: 0.03, browTilt: -0.62, browArch: 0.05, mouthC: -0.42, mouthW: 0.66, hl: 0.9 },
  tired: { lidT: 0.46, lidTilt: -0.06, bags: 0.6, browY: -0.015, browTilt: -0.15, browArch: 0.15, mouthC: -0.12, mouthW: 0.66, hl: 0.85 },
  haunted: { eyeW: 1.05, eyeH: 1.04, lidT: 0.14, hl: 0.32, bags: 0.85, browY: 0.015, browTilt: -0.08, browArch: 0.0, mouthC: -0.06, mouthW: 0.56, mouthT: 0.85 },
  suspicious: { lidT: 0.4, lidB: 0.16, lidTilt: 0.12, asymLid: 0.14, browTilt: 0.28, asymBrow: 0.06, browArch: 0.1, mouthC: -0.1, mouthTilt: 0.18, mouthW: 0.62 },
  surprised: { eyeW: 1.1, eyeH: 1.18, lidT: 0.0, hl: 1.1, browY: 0.085, browTilt: -0.18, browArch: 0.55, mouthO: 0.62, mouthW: 0.36, mouthC: 0 },
  gentle: { lidT: 0.2, lidB: 0.2, lidBC: 0.5, browY: 0.012, browTilt: -0.25, browArch: 0.35, mouthC: 0.42, mouthW: 0.74, blush: 0.55 },
  crying: { lidT: 0.24, lidTilt: -0.5, wet: 1, hl: 1.28, browY: 0.045, browTilt: -0.8, browArch: 0.0, mouthC: -0.36, mouthWob: 1, mouthW: 0.66, blush: 0.35 },
  relieved: { shut: 1, shutC: 0.75, browY: 0.02, browTilt: -0.32, browArch: 0.25, mouthC: 0.32, mouthW: 0.7 },
  proud: { lidT: 0.3, lidTilt: -0.08, lidB: 0.14, lidBC: 0.35, browY: 0.03, browTilt: 0.0, browArch: 0.3, mouthC: 0.3, mouthW: 0.72, blush: 0.2 },
  asleep: { shut: 1, shutC: 0.45, browY: -0.01, browTilt: -0.05, browArch: 0.2, mouthC: 0.0, mouthW: 0.5 },
} satisfies Record<string, Partial<Face>>;
export type ExprName = keyof typeof EXPRS;
export const EXPR_NAMES = Object.keys(EXPRS) as ExprName[];

export type ExprInput = ExprName | Partial<Face> | [ExprName | Partial<Face>, number][];
const asFace = (e: ExprName | Partial<Face>): Face => ({ ...FACE0, ...(typeof e === "string" ? EXPRS[e] : e) });
/** an expression, explicit parameters, or a weighted mix [[expr, w], ...] (weights are normalised) */
export function faceOf(e: ExprInput | undefined): Face {
  if (e === undefined) return { ...FACE0 };
  if (!Array.isArray(e)) return asFace(e);
  const tot = e.reduce((s, [, w]) => s + Math.max(0, w), 0) || 1;
  const out = Object.fromEntries(Object.keys(FACE0).map((k) => [k, 0])) as Face;
  for (const [x, w] of e) {
    const f = asFace(x), k = Math.max(0, w) / tot;
    for (const key of Object.keys(out) as (keyof Face)[]) out[key] += f[key] * k;
  }
  return out;
}

// ------------------------------------------------------------------ identity (per character) + layout
export type FaceIdentity = {
  eyeScale?: number; eyeGap?: number; eyeY?: number;   // eye size, extra half-gap, vertical offset (head radii)
  browW?: number; browLen?: number;                     // brow weight, length
  mouthW?: number;
  freckles?: number;                                    // 0..1
  moustache?: "none" | "brush" | "thin" | "thick" | "curled";   // thick / curled: video 02
  blush?: number;
};
/** base layout (head radii) */
export const LAYOUT = { eyeX: 0.31, eyeY: -0.02, eyeRX: 0.118, eyeRY: 0.168, browLen: 0.105, browT: 0.032, mouthY: -0.35, mouthHW: 0.135 };

// ------------------------------------------------------------------ detail canvas
export type Detail = {
  freckles: number; stubble: number; hollow: number; wrinkles: number; moustache: "none" | "brush" | "thin" | "thick" | "curled";
  stubbleCol: string; moustacheCol: string; skin: string; seed: number;
};
const rng = (seed: number) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const DET = new Map<string, THREE.CanvasTexture>();
const N = 1024;
const X = (x: number) => (x * 0.5 + 0.5) * N, Y = (y: number) => (0.5 - y * 0.5) * N, Lp = (l: number) => l * 0.5 * N;
const rgba = (hex: string, a: number) => { const c = new THREE.Color(hex); return `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${a})`; };
const darker = (hex: string, k: number, hueTo = "#5a2a1a") => { const c = new THREE.Color(hex), h = new THREE.Color(hueTo); c.lerp(h, 0.35).multiplyScalar(k); return `#${c.getHexString()}`; };

/** the detail texture (cached per look); null when there is nothing to draw */
export function detailTexture(d: Detail): THREE.CanvasTexture | null {
  if (d.freckles <= 0.01 && d.stubble <= 0.01 && d.hollow <= 0.01 && d.wrinkles <= 0.01 && d.moustache === "none") return null;
  const key = JSON.stringify(d);
  let tex = DET.get(key);
  if (tex) return tex;
  const cv = document.createElement("canvas");
  cv.width = cv.height = N;
  const g = cv.getContext("2d")!;
  const R = rng(d.seed);
  const shadow = darker(d.skin, 0.62);
  // hollow cheeks: soft shade under the cheekbones
  if (d.hollow > 0.01) {
    for (const s of [-1, 1]) {
      const gr = g.createRadialGradient(X(s * 0.5), Y(-0.3), 0, X(s * 0.5), Y(-0.3), Lp(0.3));
      gr.addColorStop(0, rgba(shadow, 0.34 * d.hollow)); gr.addColorStop(1, rgba(shadow, 0));
      g.save(); g.translate(X(s * 0.5), Y(-0.3)); g.scale(0.7, 1.25); g.rotate(s * -0.35); g.translate(-X(s * 0.5), -Y(-0.3));
      g.fillStyle = gr; g.fillRect(0, 0, N, N); g.restore();
    }
  }
  // wrinkles: forehead, crow's feet, smile folds
  if (d.wrinkles > 0.01) {
    g.strokeStyle = rgba(shadow, 0.5 * d.wrinkles); g.lineCap = "round"; g.lineWidth = Lp(0.014);
    for (const yy of [0.42, 0.5]) { g.beginPath(); g.moveTo(X(-0.3), Y(yy)); g.quadraticCurveTo(X(0), Y(yy + 0.035), X(0.3), Y(yy)); g.stroke(); }
    for (const s of [-1, 1]) {
      for (const [a, l] of [[-0.25, 0.1], [0.05, 0.11], [0.32, 0.09]]) {
        const x0 = X(s * 0.5), y0 = Y(0.0 + a * 0.12);
        g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + s * Lp(l) * Math.cos(a), y0 - Lp(l) * Math.sin(a)); g.stroke();
      }
    }
  }
  // freckles: a few dots on each cheek
  if (d.freckles > 0.01) {
    g.fillStyle = rgba(darker(d.skin, 0.55, "#7a3a12"), 0.7 * Math.min(1, d.freckles * 1.2));
    for (const s of [-1, 1]) for (const [fx, fy] of [[0.27, -0.19], [0.35, -0.16], [0.42, -0.21], [0.31, -0.26], [0.39, -0.28]]) {
      g.beginPath(); g.arc(X(s * fx), Y(fy), Lp(0.017), 0, Math.PI * 2); g.fill();
    }
  }
  // moustache (drawn before stubble so stubble dots sit on the skin around it)
  if (d.moustache === "thick" || d.moustache === "curled") drawMoustache2(g, d.moustache, d.moustacheCol);
  else if (d.moustache !== "none") {
    g.fillStyle = d.moustacheCol;
    const y = LAYOUT.mouthY + 0.085, w = d.moustache === "brush" ? 0.1 : 0.15, h = d.moustache === "brush" ? 0.05 : 0.026;
    g.beginPath();
    g.moveTo(X(-w), Y(y - h * 0.4));
    g.quadraticCurveTo(X(-w * 0.9), Y(y + h * 0.9), X(-w * 0.2), Y(y + h * 0.6));
    g.quadraticCurveTo(X(0), Y(y + h * 0.35), X(w * 0.2), Y(y + h * 0.6));
    g.quadraticCurveTo(X(w * 0.9), Y(y + h * 0.9), X(w), Y(y - h * 0.4));
    g.quadraticCurveTo(X(0), Y(y - h * 0.2), X(-w), Y(y - h * 0.4));
    g.fill();
  }
  // stubble: fine dots over upper lip, chin, jaw and lower cheeks
  if (d.stubble > 0.01) {
    const n = Math.round(2300 * d.stubble);
    g.fillStyle = rgba(d.stubbleCol, 0.62);
    for (let i = 0; i < n; i++) {
      const x = (R() * 2 - 1) * 0.86, y = -0.12 - R() * 0.82;
      const e = (x / 0.86) ** 2 + ((y + 0.36) / 0.62) ** 2;
      if (e > 1 || (Math.abs(x) < 0.2 && Math.abs(y - LAYOUT.mouthY) < 0.045)) continue;
      if (y > -0.2 && Math.abs(x) > 0.22 && Math.abs(x) < 0.48) continue;   // keep the freckle cheeks clear
      if (R() > 0.45 + 0.55 * Math.min(1, (-0.12 - y) * 3)) continue;     // thins out upward
      g.beginPath(); g.arc(X(x), Y(y), Lp(0.0035 + R() * 0.003), 0, Math.PI * 2); g.fill();
    }
  }
  tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  DET.set(key, tex);
  return tex;
}

/** video 02 moustaches: "thick" = full bushy moustache with drooping ends (covers the upper lip), "curled" = waxed
 *  handlebar with upturned tips (1911 gendarmes / inspectors) */
function drawMoustache2(g: CanvasRenderingContext2D, kind: "thick" | "curled", col: string) {
  g.fillStyle = col;
  const y = LAYOUT.mouthY + 0.075;
  if (kind === "thick") {
    const w = 0.2, h = 0.085;
    g.beginPath();
    g.moveTo(X(-w), Y(y - h * 0.75));
    g.bezierCurveTo(X(-w * 1.05), Y(y + h * 0.3), X(-w * 0.6), Y(y + h * 0.95), X(-w * 0.12), Y(y + h * 0.78));
    g.quadraticCurveTo(X(0), Y(y + h * 0.6), X(w * 0.12), Y(y + h * 0.78));
    g.bezierCurveTo(X(w * 0.6), Y(y + h * 0.95), X(w * 1.05), Y(y + h * 0.3), X(w), Y(y - h * 0.75));
    g.bezierCurveTo(X(w * 0.7), Y(y - h * 0.35), X(w * 0.3), Y(y - h * 0.1), X(0), Y(y - h * 0.15));
    g.bezierCurveTo(X(-w * 0.3), Y(y - h * 0.1), X(-w * 0.7), Y(y - h * 0.35), X(-w), Y(y - h * 0.75));
    g.fill();
    // a few darker hair strokes for texture
    g.strokeStyle = "rgba(0,0,0,0.18)"; g.lineWidth = Lp(0.006); g.lineCap = "round";
    for (let i = -5; i <= 5; i++) { if (!i) continue; const x = (i / 5.5) * w; g.beginPath(); g.moveTo(X(x * 0.92), Y(y + h * 0.55)); g.lineTo(X(x * 1.05), Y(y - h * 0.3)); g.stroke(); }
  } else {
    const w = 0.14, h = 0.042;
    g.beginPath();
    g.moveTo(X(0), Y(y + h * 0.7));
    for (const s of [1, -1]) {
      g.moveTo(X(0), Y(y + h * 0.75));
      g.bezierCurveTo(X(s * w * 0.5), Y(y + h * 1.05), X(s * w * 0.95), Y(y + h * 0.2), X(s * w * 1.18), Y(y + h * 1.6));
      g.bezierCurveTo(X(s * w * 1.22), Y(y + h * 1.95), X(s * w * 1.05), Y(y + h * 1.9), X(s * w * 1.1), Y(y + h * 1.55));
      g.bezierCurveTo(X(s * w * 0.95), Y(y - h * 0.35), X(s * w * 0.45), Y(y - h * 0.2), X(0), Y(y + h * 0.1));
    }
    g.fill();
  }
}

// ------------------------------------------------------------------ the head material
const GLSL_HEAD = /* glsl */ `
uniform float uR; uniform vec3 uShape; uniform sampler2D uDetail; uniform float uHasDetail;
uniform vec4 uEye; uniform vec4 uLid; uniform vec4 uEye2; uniform vec4 uBrow; uniform vec4 uBrow2;
uniform vec4 uMouth; uniform vec4 uMouth2; uniform vec4 uMisc;
uniform vec3 uInk; uniform vec3 uIris; uniform vec3 uBrowCol; uniform vec3 uBlushCol; uniform vec3 uMouthIn; uniform vec3 uWetCol;
uniform vec3 uHairCol; uniform float uSideHair;
varying vec3 vHeadP;

void ghEye(vec2 p, float side, float px, inout float eyeM, inout float hlM, inout float inkM, inout float wetM, inout float bagM, inout float irisM) {
  float lidT = clamp(uLid.x + side * uBrow2.w, 0.0, 0.95);
  vec2 c = vec2(side * uEye.x, uEye.y);
  vec2 r = uEye.zw;
  float shut = uEye2.x;
  vec2 q = p - c;
  vec2 m = vec2(q.x * side, q.y);
  float ry = max(r.y * (1.0 - shut), 1e-3);
  float yc = -0.45 * r.y * shut;
  vec2 e = vec2(m.x / r.x, (m.y - yc) / ry);
  float el = length(e);
  float body = 1.0 - smoothstep(-px, px, (el - 1.0) * min(r.x, ry));
  float k = uLid.y;
  float top = yc + ry * (1.0 - 2.0 * lidT);
  float dl = (m.y - (top + k * m.x)) / sqrt(1.0 + k * k);
  float under = 1.0 - smoothstep(-px, px, dl);
  float xb = m.x / r.x;
  float yb = yc - ry * (1.0 - 2.0 * uLid.z) + uLid.w * ry * max(0.0, 1.0 - xb * xb);
  float above = smoothstep(-px, px, m.y - yb);
  float eye = body * under * above;
  eyeM = max(eyeM, eye);
  irisM = max(irisM, eye * smoothstep(0.42, 0.8, el) * (1.0 - smoothstep(0.86, 0.98, el)));
  // upper lid line
  float lidOn = smoothstep(0.05, 0.16, lidT) * (1.0 - smoothstep(0.6, 0.85, shut));
  float lw = 0.024;
  vec2 ei = vec2(m.x / (r.x + 0.028), (m.y - yc) / (ry + 0.03));
  float infl = 1.0 - smoothstep(-px, px, (length(ei) - 1.0) * (r.x + 0.028));
  float band = 1.0 - smoothstep(lw * 0.5 - px, lw * 0.5 + px, abs(dl - lw * 0.4));
  inkM = max(inkM, band * infl * lidOn);
  // closed eye: a curved line
  float cs = smoothstep(0.62, 0.93, shut);
  float xa = clamp(m.x / r.x, -1.0, 1.0);
  float ya = yc + uEye2.y * r.y * 0.42 * (xa * xa - 0.45);
  float da = length(vec2(max(abs(m.x) - r.x * 0.95, 0.0), m.y - ya)) - 0.021;
  inkM = max(inkM, cs * (1.0 - smoothstep(-px, px, da)));
  // highlights: light from the viewer's upper left on both eyes (not mirrored), kept under the lid
  float hs = uEye2.z;
  float hr = 0.3 * r.x * hs;
  vec2 hc = vec2(-0.27 * r.x, yc + 0.36 * ry);
  float lidAt = top + k * (hc.x * side);
  hc.y = min(hc.y, lidAt - hr * 1.15);
  float h1 = 1.0 - smoothstep(hr - px, hr + px, length(q - hc));
  float hr2 = 0.12 * r.x * max(hs, 0.6);
  vec2 hc2 = vec2(0.3 * r.x, yc - 0.42 * ry);
  float h2 = 1.0 - smoothstep(hr2 - px, hr2 + px, length(q - hc2));
  float hlOn = 1.0 - smoothstep(0.45, 0.75, shut);
  hlM = max(hlM, max(h1, h2 * 0.8 * smoothstep(0.5, 0.8, hs)) * eye * hlOn);
  // glistening: a bright water line along the lower rim + small sparkles
  float wet = uEye2.w;
  if (wet > 0.001) {
    float lower = 1.0 - smoothstep(-0.55, -0.15, (m.y - yc) / ry);
    float rim = smoothstep(0.66, 0.84, el) * (1.0 - smoothstep(0.93, 0.995, el)) * lower;
    float sp = 0.0;
    vec2 s1 = vec2(-0.34 * r.x, yc - 0.56 * ry), s2 = vec2(0.06 * r.x, yc - 0.7 * ry), s3 = vec2(0.42 * r.x, yc - 0.5 * ry);
    float sr = 0.055 * r.x;
    sp = max(sp, 1.0 - smoothstep(sr - px, sr + px, length(q - s1)));
    sp = max(sp, 1.0 - smoothstep(sr * 0.8 - px, sr * 0.8 + px, length(q - s2)));
    sp = max(sp, 1.0 - smoothstep(sr * 0.7 - px, sr * 0.7 + px, length(q - s3)));
    wetM = max(wetM, wet * eye * hlOn * rim * 0.8);
    hlM = max(hlM, wet * eye * hlOn * sp);
  }
  // bags: soft shade under the open eye
  vec2 bq = vec2(m.x / (r.x * 1.35), (m.y + r.y * 1.02) / (r.y * 0.55));
  float b = (1.0 - smoothstep(0.45, 1.0, length(bq))) * smoothstep(1.0, 1.08, length(m / r));
  bagM = max(bagM, b);
}

float ghBrow(vec2 p, float side, float px) {
  float hw = uBrow2.x;
  vec2 c = vec2(side * (uEye.x + uBrow2.y), uEye.y + uEye.w + 0.11 + uBrow.x + side * uBrow2.z);
  vec2 q = p - c;
  float mx = q.x * side;
  float u = clamp(mx / hw, -1.0, 1.0);
  float yc = uBrow.y * mx + uBrow.z * hw * 0.45 * (1.0 - u * u);
  float th = uBrow.w * (1.0 - 0.3 * (u * 0.5 + 0.5));
  float d = length(vec2(max(abs(mx) - hw, 0.0), q.y - yc)) - th;
  return 1.0 - smoothstep(-px, px, d);
}

float ghMouth(vec2 p, float px, out float inner) {
  vec2 q = p - vec2(uMouth2.w, uMouth.x);
  float hw = uMouth.y;
  float u = clamp(q.x / hw, -1.0, 1.0);
  float yc = uMouth.z * hw * 0.55 * (u * u - 0.33) + uMouth2.z * q.x + uMouth2.y * 0.011 * sin(u * 9.42);
  float th = uMouth.w;
  float d = length(vec2(max(abs(q.x) - hw, 0.0), q.y - yc)) - th;
  float line = 1.0 - smoothstep(-px, px, d);
  inner = 0.0;
  float o = uMouth2.x;
  if (o > 0.001) {
    vec2 er = vec2(max(hw * 0.95, 0.05), 0.12 * o + 0.01);
    vec2 oq = vec2(q.x / er.x, (q.y + er.y * 0.35) / er.y);
    float od = (length(oq) - 1.0) * min(er.x, er.y);
    float om = 1.0 - smoothstep(-px, px, od);
    inner = 1.0 - smoothstep(-px, px, od + th * 0.9);
    line = max(line * (1.0 - smoothstep(0.0, 0.3, o)), om);
  }
  return line;
}
`;

const FRAG_MAIN = /* glsl */ `
float ghHL = 0.0; float ghWetE = 0.0;
if (uSideHair > 0.0) {
  // short hair at the temples, under a cap (side and 3/4 views)
  vec3 hq = vHeadP / (uR * uShape);
  float sideH = smoothstep(0.7, 0.76, abs(hq.x)) * smoothstep(0.22, 0.27, hq.y + 0.5 * (hq.z - 0.1)) * (1.0 - smoothstep(0.56, 0.6, hq.y))
    * smoothstep(0.0, 0.05, hq.z) * (1.0 - smoothstep(0.24, 0.29, hq.z));
  diffuseColor.rgb = mix(diffuseColor.rgb, uHairCol, sideH * uSideHair);
}
{
  vec3 hp = vHeadP / (uR * uShape);
  float front = smoothstep(0.18, 0.45, hp.z);
  if (front > 0.0) {
    vec2 p = hp.xy;
    float px = max(length(fwidth(p)), 1e-5) * 0.7;
    if (uHasDetail > 0.5) { vec4 dt = texture2D(uDetail, p * 0.5 + 0.5); diffuseColor.rgb = mix(diffuseColor.rgb, dt.rgb, dt.a * front); }
    // blush
    float bl = 0.0;
    for (int i = 0; i < 2; i++) { float s = i == 0 ? -1.0 : 1.0; vec2 bq = vec2((p.x - s * 0.43) / 0.16, (p.y + 0.2) / 0.09); bl = max(bl, 1.0 - smoothstep(0.2, 1.0, length(bq))); }
    diffuseColor.rgb = mix(diffuseColor.rgb, uBlushCol, bl * uMisc.z * 0.55 * front);
    float eyeM = 0.0, hlM = 0.0, inkM = 0.0, wetM = 0.0, bagM = 0.0, irisM = 0.0;
    ghEye(p, 1.0, px, eyeM, hlM, inkM, wetM, bagM, irisM);
    ghEye(p, -1.0, px, eyeM, hlM, inkM, wetM, bagM, irisM);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.62, 0.56, 0.62), bagM * uMisc.x * front);
    vec3 eyeCol = mix(uInk, uIris, irisM * uMisc.w);
    diffuseColor.rgb = mix(diffuseColor.rgb, eyeCol, eyeM * front);
    diffuseColor.rgb = mix(diffuseColor.rgb, uWetCol, wetM * front);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), hlM * front);
    diffuseColor.rgb = mix(diffuseColor.rgb, uInk, inkM * front);
    float br = max(ghBrow(p, 1.0, px), ghBrow(p, -1.0, px));
    diffuseColor.rgb = mix(diffuseColor.rgb, uBrowCol, br * front);
    float inner;
    float mo = ghMouth(p, px, inner);
    diffuseColor.rgb = mix(diffuseColor.rgb, uInk, mo * front);
    diffuseColor.rgb = mix(diffuseColor.rgb, uMouthIn, inner * front);
    ghHL = hlM * front; ghWetE = wetM * front;
  }
}
`;

export type HeadUniforms = {
  uR: { value: number }; uShape: { value: THREE.Vector3 }; uDetail: { value: THREE.Texture | null }; uHasDetail: { value: number };
  uEye: { value: THREE.Vector4 }; uLid: { value: THREE.Vector4 }; uEye2: { value: THREE.Vector4 }; uBrow: { value: THREE.Vector4 }; uBrow2: { value: THREE.Vector4 };
  uMouth: { value: THREE.Vector4 }; uMouth2: { value: THREE.Vector4 }; uMisc: { value: THREE.Vector4 };
  uInk: { value: THREE.Color }; uIris: { value: THREE.Color }; uBrowCol: { value: THREE.Color }; uBlushCol: { value: THREE.Color }; uMouthIn: { value: THREE.Color }; uWetCol: { value: THREE.Color };
  uHairCol: { value: THREE.Color }; uSideHair: { value: number };
};
export type HeadMaterial = { mat: THREE.MeshStandardMaterial; u: HeadUniforms };

const BLANK = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
BLANK.needsUpdate = true;

/** a head material with the face shader (one per person: uniforms are per material, the GL program is shared) */
export function makeHeadMaterial(): HeadMaterial {
  const V4 = () => ({ value: new THREE.Vector4() });
  const u: HeadUniforms = {
    uR: { value: 0.3 }, uShape: { value: new THREE.Vector3(1, 1, 1) }, uDetail: { value: BLANK }, uHasDetail: { value: 0 },
    uEye: V4(), uLid: V4(), uEye2: V4(), uBrow: V4(), uBrow2: V4(), uMouth: V4(), uMouth2: V4(), uMisc: V4(),
    uInk: { value: new THREE.Color("#1a120e") }, uIris: { value: new THREE.Color("#4a3428") }, uBrowCol: { value: new THREE.Color("#2a1d16") },
    uBlushCol: { value: new THREE.Color("#ff6f7d") }, uMouthIn: { value: new THREE.Color("#5a1f1c") }, uWetCol: { value: new THREE.Color("#a9c4d8") },
    uHairCol: { value: new THREE.Color("#2a1f19") }, uSideHair: { value: 0 },
  };
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.78, metalness: 0 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vHeadP;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvHeadP = position;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>\n${GLSL_HEAD}`)
      .replace("#include <color_fragment>", `#include <color_fragment>\n${FRAG_MAIN}`)
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(ghHL * uMisc.y + ghWetE * 0.12);");
  };
  mat.customProgramCacheKey = () => "gh-face-2";
  return { mat, u };
}

/** write a face into the uniforms (call during render) */
export function applyFace(h: HeadMaterial, f: Face, id: FaceIdentity, o: { blink: number; detail: THREE.Texture | null; browCol: string; catchlight: number; R: number; shape: [number, number, number]; sideHair?: string | null }) {
  const u = h.u, L = LAYOUT, es = id.eyeScale ?? 1;
  u.uR.value = o.R; u.uShape.value.set(...o.shape);
  u.uDetail.value = o.detail ?? BLANK; u.uHasDetail.value = o.detail ? 1 : 0;
  u.uEye.value.set(L.eyeX + (id.eyeGap ?? 0), L.eyeY + (id.eyeY ?? 0), L.eyeRX * es * f.eyeW, L.eyeRY * es * f.eyeH);
  u.uLid.value.set(f.lidT, f.lidTilt, f.lidB, f.lidBC);
  u.uEye2.value.set(Math.min(1, Math.max(f.shut, o.blink)), f.shutC, f.hl, f.wet);
  u.uBrow.value.set(f.browY, f.browTilt, f.browArch, L.browT * f.browW * (id.browW ?? 1));
  u.uBrow2.value.set(L.browLen * (id.browLen ?? 1), 0.005, f.asymBrow, f.asymLid);
  u.uMouth.value.set(L.mouthY + f.mouthY, L.mouthHW * f.mouthW * (id.mouthW ?? 1), f.mouthC, 0.019 * f.mouthT);
  u.uMouth2.value.set(f.mouthO, f.mouthWob, f.mouthTilt, 0);
  u.uMisc.value.set(f.bags, o.catchlight, Math.max(f.blush, id.blush ?? 0), 0.85);
  u.uBrowCol.value.set(o.browCol);
  u.uSideHair.value = o.sideHair ? 1 : 0;
  if (o.sideHair) u.uHairCol.value.set(o.sideHair);
}
