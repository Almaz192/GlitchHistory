// Cast3D faces, style v2 ("face v2", from video 04): a flat PAINTED face with big, exaggerated mimicry that reads at
// phone size. Big round eyes (white sclera, thin dark outline, big dark pupil + highlight) that can turn heavy-lidded,
// squeeze shut ("> <"), close into happy arcs ("^ ^"), shrink to shock pinpoints or spin into dazed spirals; thick
// brows with a large range (or none: burned off); a bold mouth line that opens into a grin (teeth, tongue), a wail,
// a round "O", a pout; round blush, tears welling and streaming, a sweat drop, a pale "shock" shade with gloom lines,
// soot smudges. Everything is an ANALYTIC shape in the shader (signed distances, anti-aliased with fwidth), so it is
// sharp at any zoom and does not crawl when the head moves. All parameters are plain numbers: expressions blend
// (smile -> surprise -> shock -> crying inside one shot is a lerp, see exprTrack). Uniforms are written DURING RENDER.
// Opt-in: PersonSpec.faceStyle = "v2" (videos 01-03 keep face.ts untouched).
// Face coordinates: front projection of the head, in head radii; (0,0) = head centre, +x = the person's left, +y up.
import * as THREE from "three";

export type Face2 = {
  eyeW: number; eyeH: number;          // eye size multipliers
  pupil: number;                       // pupil size (1 = normal, 0.3 = shock pinpoints)
  gazeX: number; gazeY: number;        // pupils: -1..1 (+x = toward the person's left = screen right when facing us; +y up)
  cross: number;                       // + = cross-eyed (pupils toward the nose), - = wall-eyed
  lidT: number; lidTilt: number;       // upper lid: fraction covered (0..1), slope (+ = inner corner down: angry, - = sad)
  lidB: number; lidBC: number;         // lower lid: fraction covered, arch (+ = smiling cheeks push it up in the middle)
  shut: number; arc: number;           // eyes closed (0..1); closed-line shape: +1 = happy "^", 0 = flat, -1 = peaceful "U"
  squeeze: number;                     // squeezed shut "> <" (with shut = 1)
  hl: number;                          // highlight size
  spiral: number; tremble: number;     // dazed spiral eyes (0..1); pupil tremble (shock), animated by t
  browY: number; browTilt: number; browArch: number; browW: number;   // brow height, slope (+ angry), arch, thickness
  asymBrow: number; asymLid: number;   // one brow up / one eye narrower (suspicious)
  browHide: number;                    // 0..1: eyebrows gone (burned off)
  mouthY: number; mouthX: number; mouthW: number; mouthC: number;     // mouth height / sideways shift / width / curve (+ smile)
  mouthO: number; mouthTop: number;    // open amount; how much of the opening lifts the upper lip (0 = D-grin, 0.5 = wail)
  mouthRound: number; oSize: number;   // morph into a round "O" (0..1) and its size
  mouthWob: number; mouthTilt: number; mouthT: number;                // wobbly line, slant, line thickness
  teeth: number; tongue: number; pout: number;                        // upper teeth band, tongue, pursed lips (pink fill)
  blush: number; wet: number;          // round blush; eyes welling (light-blue pool + bead)
  tears: number; tearW: number;        // tear streams down the cheeks (length 0..1), extra width (sobbing)
  sweat: number; pale: number; gloom: number;                          // sweat drop, pale upper face, gloom lines
  soot: number;                        // charcoal smudges 0..1
};

export const FACE2_0: Face2 = {
  eyeW: 1, eyeH: 1, pupil: 1, gazeX: 0, gazeY: 0, cross: 0,
  lidT: 0.05, lidTilt: 0, lidB: 0, lidBC: 0, shut: 0, arc: 0, squeeze: 0, hl: 1, spiral: 0, tremble: 0,
  browY: 0, browTilt: 0, browArch: 0.35, browW: 1, asymBrow: 0, asymLid: 0, browHide: 0,
  mouthY: 0, mouthX: 0, mouthW: 1, mouthC: 0.15, mouthO: 0, mouthTop: 0.15, mouthRound: 0, oSize: 1,
  mouthWob: 0, mouthTilt: 0, mouthT: 1, teeth: 0, tongue: 0, pout: 0,
  blush: 0.25, wet: 0, tears: 0, tearW: 0, sweat: 0, pale: 0, gloom: 0, soot: 0,
};

export const EXPRS2 = {
  neutral: {},
  calm: { lidT: 0.2, lidB: 0.06, lidBC: 0.3, mouthC: 0.4, mouthW: 0.85, browArch: 0.45, blush: 0.35 },
  content: { lidT: 0.14, lidB: 0.3, lidBC: 0.75, browY: 0.02, browTilt: -0.15, browArch: 0.5, mouthC: 1.0, mouthW: 1.1, blush: 0.65 },
  happy: { shut: 1, arc: 1, browY: 0.04, browTilt: -0.15, browArch: 0.6, mouthC: 0.9, mouthO: 0.45, mouthTop: 0.04, mouthW: 1.15, tongue: 0.8, blush: 0.85 },
  proud: { lidT: 0.3, lidTilt: -0.04, lidB: 0.22, lidBC: 0.7, gazeY: 0.15, browY: 0.05, browArch: 0.7, mouthC: 1.0, mouthW: 1.08, mouthTilt: 0.08, mouthX: 0.02, blush: 0.55 },
  grin: { lidT: 0.1, lidB: 0.32, lidBC: 0.85, browY: 0.06, browArch: 0.7, browTilt: -0.1, mouthC: 0.75, mouthO: 0.85, mouthTop: 0.06, mouthW: 1.25, teeth: 1, tongue: 0.75, blush: 0.75 },
  surprised: { eyeW: 1.1, eyeH: 1.14, pupil: 0.78, lidT: 0, browY: 0.11, browArch: 0.85, browTilt: -0.12, mouthRound: 1, oSize: 0.75, mouthO: 0.4, blush: 0.15 },
  shocked: { eyeW: 1.2, eyeH: 1.26, pupil: 0.3, hl: 0.55, tremble: 1, lidT: 0, browY: 0.15, browArch: 0.95, browTilt: -0.3, mouthRound: 1, oSize: 1.3, mouthO: 0.6, tongue: 0.45, blush: 0, pale: 0.85, gloom: 1, sweat: 0.7 },
  terrified: { eyeW: 1.14, eyeH: 1.2, pupil: 0.42, hl: 0.7, tremble: 1, lidT: 0, browY: 0.1, browTilt: -0.75, browArch: 0.25, mouthO: 0.55, mouthC: -0.6, mouthTop: 0.5, mouthWob: 0.35, mouthW: 1.1, teeth: 1, blush: 0, pale: 0.6, gloom: 0.6, sweat: 1 },
  annoyed: { lidT: 0.48, lidB: 0.1, gazeY: 0.85, gazeX: -0.25, pupil: 0.9, browY: -0.02, browTilt: 0.12, browArch: 0.1, asymBrow: -0.03, mouthC: -0.4, mouthTilt: -0.28, mouthX: 0.07, mouthW: 0.8, blush: 0 },
  suspicious: { lidT: 0.46, lidB: 0.26, asymLid: 0.11, gazeX: 0.65, browTilt: 0.35, asymBrow: 0.1, browArch: 0.2, mouthC: -0.25, mouthTilt: 0.15, mouthW: 0.7, blush: 0.1 },
  sad: { lidT: 0.3, lidTilt: -0.28, gazeY: -0.45, browY: 0.05, browTilt: -0.75, browArch: 0.1, mouthC: -0.85, mouthW: 0.8, wet: 0.45, blush: 0.2 },
  crying: { lidT: 0.26, lidTilt: -0.3, gazeY: -0.1, browY: 0.07, browTilt: -0.9, browArch: 0.05, mouthC: -0.9, mouthO: 0.5, mouthTop: 0.45, mouthWob: 1, mouthW: 1.05, tongue: 0.3, wet: 1, tears: 1, blush: 0.6 },
  sobHappy: { shut: 1, arc: 0.8, browY: 0.06, browTilt: -0.65, browArch: 0.3, mouthC: 0.95, mouthO: 0.5, mouthTop: 0.06, mouthWob: 0.6, mouthW: 1.15, tongue: 0.6, tears: 1, tearW: 1, blush: 0.9 },
  determined: { lidT: 0.3, lidTilt: 0.32, lidB: 0.12, pupil: 0.9, browY: -0.05, browTilt: 0.6, browArch: 0.05, browW: 1.12, mouthC: -0.12, mouthW: 0.85, mouthT: 1.2, blush: 0.15 },
  dazed: { spiral: 1, lidT: 0.22, browY: 0.04, browTilt: -0.25, browArch: 0.45, mouthWob: 1, mouthO: 0.18, mouthTop: 0.3, mouthC: -0.1, mouthTilt: 0.12, mouthW: 0.85, tongue: 0.7, blush: 0 },
  wince: { shut: 1, squeeze: 1, browY: -0.02, browTilt: 0.55, browArch: 0.2, mouthO: 0.45, mouthC: -0.5, mouthTop: 0.5, mouthW: 1.1, teeth: 1, blush: 0.3 },
  angry: { lidT: 0.32, lidTilt: 0.5, pupil: 0.85, browY: -0.07, browTilt: 0.95, browArch: 0.0, browW: 1.15, mouthC: -0.7, mouthO: 0.32, mouthTop: 0.5, mouthW: 1.0, teeth: 1, blush: 0.5 },
  worried: { pupil: 0.8, browY: 0.06, browTilt: -0.65, browArch: 0.2, mouthWob: 1, mouthC: -0.35, mouthW: 0.75, sweat: 0.7, blush: 0.15 },
  smug: { lidT: 0.5, lidTilt: -0.06, lidB: 0.16, lidBC: 0.4, gazeX: -0.35, browY: 0.04, browArch: 0.6, asymBrow: 0.06, mouthRound: 0.85, oSize: 0.55, pout: 1, mouthX: -0.03, blush: 0.7 },
} satisfies Record<string, Partial<Face2>>;
export type Expr2Name = keyof typeof EXPRS2;
export const EXPR2_NAMES = Object.keys(EXPRS2) as Expr2Name[];

export type Expr2Input = Expr2Name | Partial<Face2> | [Expr2Name | Partial<Face2>, number][];
const asFace2 = (e: Expr2Name | Partial<Face2>): Face2 => ({ ...FACE2_0, ...(typeof e === "string" ? EXPRS2[e] : e) });
/** an expression, explicit parameters, or a weighted mix [[expr, w], ...] (weights normalised); `over` is applied
 *  on top of the result (soot, browHide, gaze ... that should not be averaged away) */
export function faceOf2(e: Expr2Input | undefined, over?: Partial<Face2>): Face2 {
  let out: Face2;
  if (e === undefined) out = { ...FACE2_0 };
  else if (!Array.isArray(e)) out = asFace2(e);
  else {
    const tot = e.reduce((s, [, w]) => s + Math.max(0, w), 0) || 1;
    out = Object.fromEntries(Object.keys(FACE2_0).map((k) => [k, 0])) as Face2;
    for (const [x, w] of e) {
      const f = asFace2(x), k = Math.max(0, w) / tot;
      for (const key of Object.keys(out) as (keyof Face2)[]) out[key] += f[key] * k;
    }
  }
  return over ? { ...out, ...over } : out;
}

/** in-shot expression changes: keys [frame, expression] (shot-local frames); each change blends over `d` frames
 *  (default 10) starting at its key, eased. Returns a mix for <Person expr2>. */
export function exprTrack(keys: [number, Expr2Name | Partial<Face2>, number?][], f: number): Expr2Input {
  if (!keys.length) return "neutral";
  let i = 0;
  while (i + 1 < keys.length && f >= keys[i + 1][0]) i++;
  if (i === 0) return [[keys[0][1], 1]];
  const [f0, e0, d0 = 10] = keys[i];
  const x = Math.min(1, Math.max(0, (f - f0) / Math.max(1, d0)));
  const k = x * x * (3 - 2 * x);
  return [[keys[i - 1][1], 1 - k], [e0, k]];
}

// ------------------------------------------------------------------ identity + layout
export type Face2Identity = {
  eyeScale?: number; eyeGap?: number; eyeY?: number;    // eye size, extra half-gap, vertical offset (head radii)
  browLen?: number; browW?: number; mouthW?: number; mouthY?: number;
  blush?: number;                                       // minimum blush
  blushCol?: string; ink?: string; pupilCol?: string;
};
/** base layout (head radii) */
export const LAYOUT2 = { eyeX: 0.36, eyeY: 0.0, eyeRX: 0.182, eyeRY: 0.2, eyeT: 0.023, browLen: 0.14, browT: 0.044, browGap: 0.085, mouthY: -0.43, mouthHW: 0.17, mouthT: 0.027 };

// ------------------------------------------------------------------ shader
const GLSL2 = /* glsl */ `
uniform float uR; uniform vec3 uShape; uniform float uTime; uniform float uSeed;
uniform vec4 uEyeL; uniform vec4 uLid; uniform vec4 uShut; uniform vec4 uPup; uniform vec4 uPup2;
uniform vec4 uBrow; uniform vec4 uBrow2;
uniform vec4 uMouth; uniform vec4 uMouth2; uniform vec4 uMouth3; uniform vec4 uMouth4;
uniform vec4 uFx; uniform vec4 uFx2;
uniform vec3 uInk; uniform vec3 uPupCol; uniform vec3 uBrowCol; uniform vec3 uBlushCol; uniform vec3 uMouthIn; uniform vec3 uTongue;
uniform vec3 uTear; uniform vec3 uTearEdge; uniform vec3 uSoot; uniform vec3 uHairCol; uniform float uSideHair;
varying vec3 vHeadP;

float f2Ell(vec2 q, vec2 r) {            // approximate signed distance to an ellipse
  float k0 = length(q / r), k1 = length(q / (r * r));
  return k1 > 1e-6 ? k0 * (k0 - 1.0) / k1 : -min(r.x, r.y);
}
float f2Fill(float d, float px) { return 1.0 - smoothstep(-px, px, d); }
float f2H31(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float f2Vn(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(f2H31(i), f2H31(i + vec3(1, 0, 0)), f.x), mix(f2H31(i + vec3(0, 1, 0)), f2H31(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(f2H31(i + vec3(0, 0, 1)), f2H31(i + vec3(1, 0, 1)), f.x), mix(f2H31(i + vec3(0, 1, 1)), f2H31(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float f2Fbm(vec3 x) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * f2Vn(x); x = x * 2.03 + vec3(1.7, 9.2, 3.1); a *= 0.5; } return s; }
float f2Blob(vec2 p, vec2 c, vec2 r) { return 1.0 - smoothstep(0.25, 1.0, length((p - c) / r)); }

// one eye. side = +1: the person's left eye (+x). Outputs: white (sclera), pupil, highlight, outline ink, wet pool
void f2Eye(vec2 p, float side, float px, inout float W, inout float P, inout float H, inout float K, inout float Wt, inout float WtH) {
  vec2 c = vec2(side * uEyeL.x, uEyeL.y);
  vec2 r = uEyeL.zw;
  vec2 q = p - c;
  vec2 m = vec2(q.x * side, q.y);            // m.x + = outer corner
  float t = max(uPup2.w, px * 1.6);          // outline width
  float shut = uShut.x, arc = uShut.y, sq = uShut.z;
  float lidT = clamp(uLid.x + side * uShut.w, 0.0, 1.0);
  float u = clamp(m.x / r.x, -1.0, 1.0);
  // where the lids meet when closed: a flat line, a happy arch (^) or a U
  float base = r.y * (arc * (0.62 * (1.0 - u * u) - 0.22) - 0.08);
  float topOpen = r.y * (1.0 - 2.0 * lidT) + uLid.y * m.x;
  float botOpen = -r.y * (1.0 - 2.0 * uLid.z) + uLid.w * r.y * 0.9 * (1.0 - u * u);
  float topL = mix(topOpen, base, shut), botL = mix(botOpen, base, shut);
  float kT = uLid.y * (1.0 - shut);
  float dT = (m.y - topL) * inversesqrt(1.0 + kT * kT);
  float dB = botL - m.y;
  float dE = f2Ell(m, r);
  float dR = max(dE, max(dT, dB));           // the visible eye: ellipse between the lids
  float open = 1.0 - smoothstep(0.86, 1.0, shut);
  float inside = f2Fill(dR, px);
  W = max(W, inside * open);
  // outline (centred on the edge; a closing eye degenerates into a line)
  float ol = 1.0 - smoothstep(t * 0.5 - px, t * 0.5 + px, abs(dR));
  K = max(K, ol * open);
  // closed eye: one stroke along the meeting line, split into a chevron ">" by squeeze
  float cs = smoothstep(0.72, 0.95, shut);
  if (cs > 0.001) {
    float h = r.y * 0.62 * sq, s01 = u * 0.5 + 0.5;
    float slope = 0.5 * h / r.x;
    float ex = max(abs(m.x) - r.x * 0.97, 0.0);
    float da = 1e3;
    for (int i = 0; i < 2; i++) {
      float sg = i == 0 ? 1.0 : -1.0;
      float y = base + sg * h * s01;
      float sl = sg * slope - arc * r.y * 1.24 * u / r.x;
      da = min(da, length(vec2(ex, (m.y - y) * inversesqrt(1.0 + sl * sl))) - t * 0.62);
    }
    K = max(K, cs * f2Fill(da, px));
  }
  // pupil (gaze, cross, tremble), clipped by the lids
  float pr = uPup.x * 0.62 * min(r.x, r.y);
  vec2 rng = max(r - vec2(pr) - t * 0.6, vec2(0.0)) * vec2(0.92, 0.85);
  vec2 g = vec2(uPup.y - side * uPup.w, uPup.z);
  g += uPup2.z * 0.07 * vec2(sin(uTime * 41.0 + side * 1.3), cos(uTime * 37.0 + side * 2.1));
  vec2 pc = g * rng;
  float inner = f2Fill(dR + t * 0.35, px);
  float spiral = uPup2.y;
  float pm = f2Fill(length(q - pc) - pr, px) * inner * open;
  P = max(P, pm * (1.0 - spiral));
  // dazed: a spiral drawn in ink, spinning
  if (spiral > 0.001) {
    float rr = length(m);
    float pitch = r.y * 0.34;
    float a = atan(m.y, m.x);
    float s = rr / pitch - a / 6.2831853 + uTime * 0.9;
    float dd = abs(fract(s) - 0.5) * pitch - t * 0.45;
    float rim = 1.0 - smoothstep(0.78, 0.9, rr / min(r.x, r.y));
    K = max(K, f2Fill(dd, px) * inside * rim * spiral * open);
  }
  // highlights: same screen side on both eyes (upper right of the pupil) + a small one lower left
  float hs = uPup2.x;
  float hr = 0.34 * pr * hs;
  vec2 hc = pc + vec2(0.36, 0.38) * pr;
  float h1 = f2Fill(length(q - hc) - hr, px);
  float h2 = f2Fill(length(q - (pc + vec2(-0.42, -0.4) * pr)) - 0.15 * pr * min(hs, 1.4), px);
  H = max(H, max(h1, h2 * 0.9) * inner * open * (1.0 - spiral));
  // welling tears: a light-blue pool in the lower eye, a shine line on it, a bead at the lower rim
  float wet = uFx.y;
  if (wet > 0.001) {
    float lvl = botOpen + wet * r.y * 0.5 + 0.012 * sin(m.x * 38.0 + uTime * 2.5);
    float pool = (1.0 - smoothstep(-px, px, m.y - lvl)) * inner * open * wet;
    Wt = max(Wt, pool);
    float shine = (1.0 - smoothstep(t * 0.22 - px, t * 0.22 + px, abs(m.y - lvl + t * 0.45))) * inner * open * smoothstep(0.2, 0.6, wet) * step(-0.75 * r.x, m.x) * step(m.x, 0.35 * r.x);
    WtH = max(WtH, shine);
    vec2 bc = vec2(0.52 * r.x, botOpen - 0.02 * r.y);
    float bead = f2Fill(f2Ell(m - bc, vec2(0.16, 0.2) * r.x * (0.4 + 0.6 * wet)), px) * smoothstep(0.3, 0.7, wet) * open;
    Wt = max(Wt, bead);
    WtH = max(WtH, f2Fill(length(m - bc - vec2(-0.04, 0.04) * r.x) - 0.045 * r.x, px) * bead);
  }
}

float f2Brow(vec2 p, float side, float px) {
  float hw = uBrow2.x;
  vec2 c = vec2(side * (uEyeL.x + uBrow2.y), uEyeL.y + uEyeL.w + LAYOUT_BROWGAP + uBrow.x + side * uBrow2.z);
  vec2 q = p - c;
  float mx = q.x * side;
  float u = clamp(mx / hw, -1.0, 1.0);
  float yc = uBrow.y * mx + uBrow.z * hw * 0.5 * (1.0 - u * u);
  float sl = uBrow.y - uBrow.z * u;
  float th = uBrow.w * (1.0 - 0.38 * (u * 0.5 + 0.5));
  float d = length(vec2(max(abs(mx) - hw, 0.0), (q.y - yc) * inversesqrt(1.0 + sl * sl))) - th;
  return f2Fill(d, px);
}

// the mouth: a region between an upper and a lower lip curve (zero height = a line), morphing into a round O
void f2Mouth(vec2 p, float px, out float line, out float inner, out float teeth, out float tongue) {
  vec2 q = p - vec2(uMouth2.w, uMouth.x);
  float hw = uMouth.y, C = uMouth.z, th = max(uMouth.w, px * 1.6);
  float O = uMouth2.x, wob = uMouth2.y, tilt = uMouth2.z;
  float u = clamp(q.x / hw, -1.0, 1.0);
  float wa = wob * 0.015 * (1.0 - 0.45 * smoothstep(0.0, 0.5, O));
  float mid = C * hw * 0.5 * (u * u - 0.3) + tilt * q.x + wa * sin(u * 6.9 + 0.6) * (1.0 - 0.3 * u * u);
  float s = sqrt(max(1.0 - u * u, 0.0));
  float Hh = 0.2 * O;
  float down = Hh * pow(s, 0.65) * (1.0 - uMouth4.x);
  float up = Hh * uMouth4.x * pow(s, 0.8);
  float topY = mid + up, botY = mid - down;
  float sl = C * u + tilt + wa * 6.9 / hw * cos(u * 6.9 + 0.6);
  float dv = max(q.y - topY, botY - q.y) * inversesqrt(1.0 + sl * sl);
  float dh = abs(q.x) - hw;
  float dA = length(max(vec2(dh, dv), 0.0)) + min(max(dh, dv), 0.0);
  vec2 orr = vec2(0.085, 0.105) * uMouth4.y * (0.55 + 0.45 * smoothstep(0.0, 0.5, O + 0.15));
  vec2 oq = q - vec2(0.0, -0.02 * uMouth4.y);
  float dB = f2Ell(oq, orr);
  float rnd = uMouth3.x;
  float d = mix(dA, dB, rnd);
  line = 1.0 - smoothstep(th * 0.5 - px, th * 0.5 + px, abs(d));
  inner = f2Fill(d + th * 0.3, px);
  // upper teeth: a band under the upper lip
  float tb = 0.045 * smoothstep(0.0, 0.4, O);
  teeth = uMouth3.y * inner * (1.0 - rnd) * f2Fill(topY - tb - q.y, px);
  // tongue: a soft ellipse resting on the lower lip
  float ty = mix(mid - Hh * 0.95, -0.02 * uMouth4.y - orr.y * 0.62, rnd);
  vec2 tr = mix(vec2(hw * 0.55, 0.075 * smoothstep(0.0, 0.5, O)), vec2(orr.x * 0.7, orr.y * 0.5), rnd);
  tongue = uMouth3.z * inner * f2Fill(f2Ell(q - vec2(0.0, ty), max(tr, vec2(1e-3))), px);
}
`;

const FRAG2 = /* glsl */ `
float f2HL = 0.0; float f2Wh = 0.0;
{
  vec3 hp = vHeadP / (uR * uShape);
  // pale "shock" shade draining the upper head
  float pale = uFx2.x;
  if (pale > 0.001) {
    float k = pale * smoothstep(-0.32, 0.3, hp.y);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.6, 0.68, 0.92) + vec3(0.1, 0.12, 0.24), k * 0.85);
  }
  // soot smudges (whole head; heavier on the cheeks, forehead, chin)
  float soot = uFx2.z;
  if (soot > 0.001) {
    vec2 p0 = hp.xy;
    float fr = smoothstep(0.0, 0.4, hp.z);
    float pl = max(max(f2Blob(p0, vec2(-0.5, -0.28), vec2(0.34, 0.26)), f2Blob(p0, vec2(0.36, 0.58), vec2(0.42, 0.24))),
                   max(f2Blob(p0, vec2(0.22, -0.66), vec2(0.34, 0.2)), f2Blob(p0, vec2(0.66, -0.12), vec2(0.22, 0.32)))) * fr;
    float n = f2Fbm(hp * vec3(2.2, 4.2, 2.6) + vec3(uSeed * 0.37, 1.3, 0.0));
    float v = 0.85 * n + 0.45 * pl + 0.6 * (soot - 1.0);
    float sm = smoothstep(0.5, 0.74, v);
    float core = smoothstep(0.62, 0.9, v);
    diffuseColor.rgb = mix(diffuseColor.rgb, uSoot, sm * 0.6 + core * 0.38);
  }
  // painted short hair below a hat: sides and back, short sideburns
  if (uSideHair > 0.0) {
    float phi = abs(atan(hp.x, hp.z));
    float aw = max(fwidth(phi), 1e-4), yw = max(fwidth(hp.y), 1e-4);
    float yLow = mix(0.08, -0.3, smoothstep(1.1, 2.6, phi)) + 0.012 * sin(phi * 7.0);
    float hm = smoothstep(1.0 - aw, 1.0 + aw, phi + 0.12 * smoothstep(0.1, 0.5, hp.y)) * smoothstep(yLow - yw, yLow + yw, hp.y);
    diffuseColor.rgb = mix(diffuseColor.rgb, uHairCol, hm * uSideHair);
  }
  float front = smoothstep(0.18, 0.45, hp.z);
  if (front > 0.0) {
    vec2 p = hp.xy;
    float px = max(length(fwidth(p)), 1e-5) * 0.7;
    // blush
    float bl = 0.0;
    for (int i = 0; i < 2; i++) { float s = i == 0 ? -1.0 : 1.0; vec2 bq = vec2((p.x - s * 0.55) / 0.15, (p.y + 0.29) / 0.105); bl = max(bl, 1.0 - smoothstep(0.45, 1.0, length(bq))); }
    diffuseColor.rgb = mix(diffuseColor.rgb, uBlushCol, bl * uFx.x * 0.62 * front);
    // gloom lines on the forehead
    float gl = uFx2.y * pale;
    if (gl > 0.001) {
      float cell = floor((p.x + 0.2) / 0.1);
      float lx = (fract((p.x + 0.2) / 0.1) - 0.5) * 0.1;
      float yEnd = 0.22 + 0.1 * fract(sin(cell * 12.9898 + 3.0) * 43758.5453);
      float dl = length(vec2(abs(lx), max(yEnd - p.y, 0.0))) - 0.01;
      float on = step(0.0, cell) * step(cell, 3.0) * step(p.y, 0.9);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.36, 0.38, 0.62), f2Fill(dl, px) * on * gl * 0.7 * front);
    }
    // tear streams (drawn under the eyes so the lower outline stays on top)
    float tears = uFx.z;
    if (tears > 0.001) {
      for (int i = 0; i < 2; i++) {
        float side = i == 0 ? -1.0 : 1.0;
        float x0 = side * (uEyeL.x + 0.2 * uEyeL.z);
        float y0 = uEyeL.y - uEyeL.w * 0.72;
        float len = tears * 1.05;
        float yy = y0 - p.y;
        float w = (0.032 + 0.03 * uFx.w) * (0.55 + 0.45 * smoothstep(0.0, 0.25, tears)) + 0.014 * smoothstep(0.0, 0.7, yy);
        float xw = x0 + side * (0.02 * sin(yy * 11.0) + 0.04 * yy * yy);
        float dx = abs(p.x - xw) - w;
        float dy = max(-yy, yy - len);
        float d = length(max(vec2(dx, dy), 0.0)) + min(max(dx, dy), 0.0);
        d = min(d, length(p - vec2(xw, y0 - len)) - w * 1.3);
        float sm = f2Fill(d, px) * front;
        diffuseColor.rgb = mix(diffuseColor.rgb, uTear, sm * 0.92);
        float edge = (1.0 - smoothstep(0.006 - px, 0.006 + px, abs(d))) * front;
        diffuseColor.rgb = mix(diffuseColor.rgb, uTearEdge, edge * 0.85);
        // a bright core streak + drops sliding down it
        float core = f2Fill(abs(p.x - xw + side * w * 0.35) - w * 0.2, px) * sm * step(0.0, yy) * step(yy, len - 0.02);
        float flow = smoothstep(0.55, 0.85, fract(yy / 0.16 - uTime * 1.4 + side * 0.3));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), core * (0.45 + 0.55 * flow));
        f2HL = max(f2HL, core * flow * 0.5);
      }
    }
    // sweat drop at the person's right temple
    float sw = uMouth4.z;
    if (sw > 0.001) {
      float R = 0.065 * (0.5 + 0.5 * sw);
      vec2 v = p - vec2(-0.7, 0.3);
      float Ht = R * 2.1;
      vec2 nrm = normalize(vec2(Ht, R));
      float d1 = length(v) - R;
      float d2 = abs(v.x) * nrm.x + (v.y - Ht) * nrm.y;
      float yt = R * R / Ht;
      float d = min(d1, max(d2, yt - v.y));
      float m0 = f2Fill(d, px) * front * smoothstep(0.0, 0.25, sw);
      diffuseColor.rgb = mix(diffuseColor.rgb, uTear, m0);
      diffuseColor.rgb = mix(diffuseColor.rgb, uTearEdge, (1.0 - smoothstep(0.007 - px, 0.007 + px, abs(d))) * m0);
      float g = f2Fill(length(v - vec2(-0.3, -0.1) * R) - 0.24 * R, px) * m0;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), g);
    }
    float W = 0.0, P = 0.0, H = 0.0, K = 0.0, Wt = 0.0, WtH = 0.0;
    f2Eye(p, 1.0, px, W, P, H, K, Wt, WtH);
    f2Eye(p, -1.0, px, W, P, H, K, Wt, WtH);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.985, 0.975, 0.96), W * front);
    diffuseColor.rgb = mix(diffuseColor.rgb, uPupCol, P * front);
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb, uTear, 0.75), Wt * front);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), max(H, WtH) * front);
    diffuseColor.rgb = mix(diffuseColor.rgb, uInk, K * front);
    float br = max(f2Brow(p, 1.0, px), f2Brow(p, -1.0, px)) * uBrow2.w;
    diffuseColor.rgb = mix(diffuseColor.rgb, uBrowCol, br * front);
    float ml, mi, mt, mg;
    f2Mouth(p, px, ml, mi, mt, mg);
    vec3 inCol = mix(uMouthIn, mix(uBlushCol, vec3(0.93, 0.45, 0.45), 0.5), uMouth3.w);
    diffuseColor.rgb = mix(diffuseColor.rgb, inCol, mi * front);
    diffuseColor.rgb = mix(diffuseColor.rgb, uTongue, mg * front);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.98, 0.96, 0.92), mt * front);
    diffuseColor.rgb = mix(diffuseColor.rgb, uInk, ml * front);
    f2HL = max(f2HL, H * front); f2Wh = W * front;
  }
}
`;

export type Head2Uniforms = {
  uR: { value: number }; uShape: { value: THREE.Vector3 }; uTime: { value: number }; uSeed: { value: number };
  uEyeL: { value: THREE.Vector4 }; uLid: { value: THREE.Vector4 }; uShut: { value: THREE.Vector4 }; uPup: { value: THREE.Vector4 }; uPup2: { value: THREE.Vector4 };
  uBrow: { value: THREE.Vector4 }; uBrow2: { value: THREE.Vector4 };
  uMouth: { value: THREE.Vector4 }; uMouth2: { value: THREE.Vector4 }; uMouth3: { value: THREE.Vector4 }; uMouth4: { value: THREE.Vector4 };
  uFx: { value: THREE.Vector4 }; uFx2: { value: THREE.Vector4 };
  uInk: { value: THREE.Color }; uPupCol: { value: THREE.Color }; uBrowCol: { value: THREE.Color }; uBlushCol: { value: THREE.Color };
  uMouthIn: { value: THREE.Color }; uTongue: { value: THREE.Color }; uTear: { value: THREE.Color }; uTearEdge: { value: THREE.Color };
  uSoot: { value: THREE.Color }; uHairCol: { value: THREE.Color }; uSideHair: { value: number };
};
export type Head2Material = { mat: THREE.MeshStandardMaterial; u: Head2Uniforms };

/** a head material with the v2 face shader (one per person; the GL program is shared) */
export function makeHead2Material(): Head2Material {
  const V4 = () => ({ value: new THREE.Vector4() });
  const C = (c: string) => ({ value: new THREE.Color(c) });
  const u: Head2Uniforms = {
    uR: { value: 0.32 }, uShape: { value: new THREE.Vector3(1, 1, 1) }, uTime: { value: 0 }, uSeed: { value: 0 },
    uEyeL: V4(), uLid: V4(), uShut: V4(), uPup: V4(), uPup2: V4(), uBrow: V4(), uBrow2: V4(),
    uMouth: V4(), uMouth2: V4(), uMouth3: V4(), uMouth4: V4(), uFx: V4(), uFx2: V4(),
    uInk: C("#1d1410"), uPupCol: C("#1d1410"), uBrowCol: C("#2b1d15"), uBlushCol: C("#ff6a5e"),
    uMouthIn: C("#5a1a1e"), uTongue: C("#e8676c"), uTear: C("#a8dcff"), uTearEdge: C("#4f95d8"),
    uSoot: C("#2b2a2c"), uHairCol: C("#3a2618"), uSideHair: { value: 0 },
  };
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vHeadP;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvHeadP = position;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>\n${GLSL2.replace("LAYOUT_BROWGAP", LAYOUT2.browGap.toFixed(4))}`)
      .replace("#include <color_fragment>", `#include <color_fragment>\n${FRAG2}`)
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(f2HL * uFx2.w + f2Wh * 0.07);");
  };
  mat.customProgramCacheKey = () => "gh-face-v2-1";
  return { mat, u };
}

export type Face2Opts = {
  blink: number; t: number; R: number; shape: [number, number, number]; browCol: string;
  hairCol?: string | null; catchlight?: number; seed?: number;
};
/** write a v2 face into the uniforms (call during render) */
export function applyFace2(h: Head2Material, f: Face2, id: Face2Identity, o: Face2Opts) {
  const u = h.u, L = LAYOUT2, es = id.eyeScale ?? 1;
  u.uR.value = o.R; u.uShape.value.set(...o.shape); u.uTime.value = o.t; u.uSeed.value = o.seed ?? 0;
  u.uEyeL.value.set(L.eyeX + (id.eyeGap ?? 0), L.eyeY + (id.eyeY ?? 0), L.eyeRX * es * f.eyeW, L.eyeRY * es * f.eyeH);
  u.uLid.value.set(f.lidT, f.lidTilt, f.lidB, f.lidBC);
  // a blink closes into a soft U line, whatever the expression's closed shape
  const sh = Math.max(f.shut, o.blink);
  const bw = sh > 1e-4 ? Math.max(0, o.blink - f.shut) / sh : 0;
  u.uShut.value.set(Math.min(1, sh), f.arc * (1 - bw) - 0.25 * bw, f.squeeze * (1 - bw), f.asymLid);
  u.uPup.value.set(f.pupil, f.gazeX, f.gazeY, f.cross);
  u.uPup2.value.set(f.hl, f.spiral, f.tremble, L.eyeT * es);
  u.uBrow.value.set(f.browY, f.browTilt, f.browArch, L.browT * f.browW * (id.browW ?? 1));
  u.uBrow2.value.set(L.browLen * (id.browLen ?? 1), 0.0, f.asymBrow, 1 - Math.min(1, Math.max(0, f.browHide)));
  u.uMouth.value.set(L.mouthY + f.mouthY + (id.mouthY ?? 0), L.mouthHW * f.mouthW * (id.mouthW ?? 1), f.mouthC, L.mouthT * f.mouthT);
  u.uMouth2.value.set(f.mouthO, f.mouthWob, f.mouthTilt, f.mouthX);
  u.uMouth3.value.set(f.mouthRound, f.teeth, f.tongue, f.pout);
  u.uMouth4.value.set(f.mouthTop, f.oSize, f.sweat, 0);
  u.uFx.value.set(Math.max(f.blush, id.blush ?? 0), f.wet, f.tears, f.tearW);
  u.uFx2.value.set(f.pale, f.gloom, f.soot, o.catchlight ?? 0.55);
  u.uBrowCol.value.set(o.browCol);
  if (id.blushCol) u.uBlushCol.value.set(id.blushCol);
  if (id.ink) u.uInk.value.set(id.ink);
  if (id.pupilCol) u.uPupCol.value.set(id.pupilCol);
  u.uSideHair.value = o.hairCol ? 1 : 0;
  if (o.hairCol) u.uHairCol.value.set(o.hairCol);
}
