// VHS tape look for the Gen X world (video 02): its own post pass AFTER the grade, so it works on the picture you see.
//   tracking wobble : gentle per-line horizontal sway + a slow tracking band rolling down the frame (lines torn sideways)
//   chroma          : luma stays sharp (slightly soft), colour is smeared to the right and shifted (VHS colour-under)
//   RGB offset      : small red / blue split
//   scanlines       : `lines` dark lines over the frame height (phase chosen so 0.5x stills and 1x both alias cleanly)
//   tape noise      : 2-px grain, rare white dropout streaks, extra noise inside the tracking band
// Deterministic: everything is a hash of (pixel, frame, seed), no clock time. Pixel-sized values are given at 1080x1920
// and scale with the output height (stills at 0.5 match the final).
// Use: a shot with look "vhs80s" gets it automatically (VHS_LOOKS); `<Post vhs={...}/>` sets it directly; inside a
// <Stage> shot, <VhsTune .../> anywhere in the scene overrides the options for that shot (e.g. animate `amount`).
// A/B in stills: inputProps { post: { vhs: false } }.
import { Effect, EffectAttribute, BlendFunction } from "postprocessing";
import { Uniform, Vector4 } from "three";
import type * as THREE from "three";
import type React from "react";
import { useThree } from "@react-three/fiber";
import { useStage } from "./context";
import type { LookName } from "./looks";

export type VhsOptions = {
  amount?: number;   // 0..1 master mix (default 1); 0 = pass-through
  scan?: number;     // scanline darkening 0..1 (default 0.2)
  lines?: number;    // scanlines over the frame height (default 480)
  bleed?: number;    // chroma smear length, px (default 12)
  shift?: number;    // chroma shift to the right, px (default 3)
  rgb?: number;      // red / blue split, px (default 1.6)
  noise?: number;    // grain amplitude (default 0.05)
  wobble?: number;   // tracking sway, px (default 2.2)
  track?: number;    // tracking band strength 0..1 (default 0.55)
  speed?: number;    // tracking band speed, px per frame (default 5)
  soft?: number;     // horizontal luma softening, px (default 1.2)
  seed?: number;     // phase of the band / noise (default 0)
};
export const VHS_DEFAULT: Required<VhsOptions> = { amount: 1, scan: 0.2, lines: 480, bleed: 12, shift: 3, rgb: 1.6, noise: 0.05, wobble: 2.2, track: 0.55, speed: 5, soft: 1.2, seed: 0 };
/** looks that come with the VHS pass on (options merged over VHS_DEFAULT) */
export const VHS_LOOKS: Partial<Record<LookName, VhsOptions>> = { vhs80s: {} };

const frag = /* glsl */ `
uniform float vFrame;
uniform float vAmount;
uniform vec4 vA;   // scan, lines, bleed, shift
uniform vec4 vB;   // rgb, noise, wobble, track
uniform vec4 vC;   // soft, seed, speed, -

float vh(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec3 vEnc(vec3 c) { c = clamp(c, 0.0, 1.0); return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c)); }
vec3 vDec(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c)); }
vec3 vSamp(vec2 uv) { return vEnc(texture2D(inputBuffer, clamp(uv, vec2(0.0005), vec2(0.9995))).rgb); }
const vec3 VY = vec3(0.299, 0.587, 0.114);
vec2 vIQ(vec3 c) { return vec2(dot(c, vec3(0.596, -0.274, -0.322)), dot(c, vec3(0.211, -0.523, 0.312))); }
vec3 vRGB(float y, vec2 iq) { return vec3(y + 0.956 * iq.x + 0.621 * iq.y, y - 0.272 * iq.x - 0.647 * iq.y, y - 1.106 * iq.x + 1.703 * iq.y); }

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  if (vAmount <= 0.001) { outputColor = inputColor; return; }
  float s = resolution.y / 1920.0;              // output px per design px
  float yd = (1.0 - uv.y) * 1920.0;             // design y from the top
  float F = vFrame + vC.y * 97.0;
  float ln = floor(yd / 2.0);                   // 2-design-px line groups
  // tracking: slow sway + per-line jitter, and a band rolling down the frame (~13 s per pass at speed 5)
  float sway = sin(yd * 0.011 + F * 0.37) * 0.6 + sin(yd * 0.043 - F * 1.3) * 0.25 + (vh(vec2(ln, F)) - 0.5) * 0.5;
  float bandY = mod(F * vC.z, 2600.0) - 340.0;
  float bd = (yd - bandY) / 64.0;
  float band = exp(-bd * bd) * vB.w;
  float dx = (sway * vB.z + band * 22.0 * (vh(vec2(ln, F + 3.0)) - 0.25)) * s;
  vec2 off = vec2(dx * texelSize.x, 0.0);
  // luma, a little soft horizontally
  float sx = vC.x * s * texelSize.x;
  vec3 c0 = vSamp(uv + off), cl = vSamp(uv + off - vec2(sx, 0.0)), cr = vSamp(uv + off + vec2(sx, 0.0));
  float Y = dot(c0 * 0.5 + (cl + cr) * 0.25, VY);
  // chroma: gathered from the left (smears to the right), shifted
  vec2 iq = vec2(0.0); float ws = 0.0;
  for (int i = 0; i < 8; i++) {
    float k = float(i) / 7.0, w = 1.0 - 0.8 * k;
    iq += vIQ(vSamp(uv + off - vec2((vA.w + k * vA.z) * s * texelSize.x, 0.0))) * w; ws += w;
  }
  vec3 col = vRGB(Y, iq / ws * 1.04);
  // red / blue split
  float rs = vB.x * s * texelSize.x;
  col.r = mix(col.r, vSamp(uv + off + vec2(rs, 0.0)).r, 0.5);
  col.b = mix(col.b, vSamp(uv + off - vec2(rs, 0.0)).b, 0.5);
  // scanlines (phase -PI/2: 2-row stripes at 1x, alternating rows at 0.5x)
  float sl = 0.5 + 0.5 * cos(yd / 1920.0 * vA.y * 6.2831853 - 1.5707963);
  col *= 1.0 - vA.x * sl;
  // tape noise
  vec2 gp = floor(uv * resolution / max(1.0, 2.0 * s));
  col += (vh(gp + vec2(F * 13.1, F * 7.7)) - 0.5) * vB.y;
  float dl = floor(yd / 3.0);
  float seg = floor(uv.x * 1080.0 / 60.0);
  float drop = step(0.9991, vh(vec2(dl, F * 1.7))) * step(0.7, vh(vec2(seg, dl + F))) * (0.35 + 0.4 * vh(vec2(seg * 3.1, dl)));
  col = mix(col, vec3(0.9), drop);
  col += band * (vh(gp * 1.37 + F) - 0.5) * 0.3;
  outputColor = vec4(mix(inputColor.rgb, vDec(clamp(col, 0.0, 1.0)), vAmount), inputColor.a);
}`;

export class VhsEffect extends Effect {
  constructor(o: VhsOptions = {}) {
    super("VhsEffect", frag, {
      blendFunction: BlendFunction.NORMAL,
      attributes: EffectAttribute.CONVOLUTION,   // samples other pixels: R3F's <EffectComposer> gives it its own pass
      uniforms: new Map<string, Uniform>([
        ["vFrame", new Uniform(0)], ["vAmount", new Uniform(1)],
        ["vA", new Uniform(new Vector4())], ["vB", new Uniform(new Vector4())], ["vC", new Uniform(new Vector4())],
      ]),
    });
    this.set(o);
  }
  set(o: VhsOptions) {
    const p = { ...VHS_DEFAULT, ...o }, u = this.uniforms;
    u.get("vAmount")!.value = p.amount;
    (u.get("vA")!.value as Vector4).set(p.scan, p.lines, p.bleed, p.shift);
    (u.get("vB")!.value as Vector4).set(p.rgb, p.noise, p.wobble, p.track);
    (u.get("vC")!.value as Vector4).set(p.soft, p.seed, p.speed, 0);
  }
  set frame(f: number) { this.uniforms.get("vFrame")!.value = f; }
  get frame() { return this.uniforms.get("vFrame")!.value as number; }
}

// ---------------- per-shot override without touching the Shot table ----------------
type Tune = { shot: string; o: VhsOptions | false };
/** inside a <Stage> shot: override (or switch off with off) the VHS pass of this shot. Written during render, read by
 *  <Post> in the same render (the scene renders before Post), keyed by shot id so it never leaks into the next shot. */
export function setVhsTune(scene: THREE.Scene, shot: string, o: VhsOptions | false) { scene.userData.vhsTune = { shot, o } as Tune; }
export function readVhsTune(scene: THREE.Scene, shot: string | undefined): VhsOptions | false | undefined {
  const t = scene.userData.vhsTune as Tune | undefined;
  return t && shot !== undefined && t.shot === shot ? t.o : undefined;
}
/** what Post should run: explicit prop > shot tune > look preset; null = no VHS pass */
export function resolveVhs(prop: boolean | VhsOptions | undefined, tune: VhsOptions | false | undefined, look: LookName | undefined): VhsOptions | null {
  if (prop === false) return null;
  if (prop && typeof prop === "object") return prop;
  if (tune === false) return null;
  if (tune) return { ...(look ? VHS_LOOKS[look] : undefined), ...tune };
  if (prop === true) return (look && VHS_LOOKS[look]) || {};
  return (look && VHS_LOOKS[look]) || null;
}
/** <VhsTune amount={...}/> in a shot's scene: per-shot VHS options (merged over the look's preset); `off` removes the pass */
export const VhsTune: React.FC<VhsOptions & { off?: boolean }> = ({ off, ...o }) => {
  const { scene } = useThree();
  const st = useStage();
  setVhsTune(scene, st.shotId, off ? false : o);
  return null;
};
