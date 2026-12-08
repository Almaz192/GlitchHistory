// The composer ends in three's PBR-Neutral tone map, so a colour written to the scene buffer is NOT what lands on
// screen (toe offset, shoulder above 0.76 that desaturates toward white). Things whose on-screen colour is a target
// (character cards, labels, sky) are written as untone(target): the HDR value the Neutral curve maps onto the target.
// Exact analytic inverse (three r175 NeutralToneMapping, exposure 1). Inputs are capped at 0.95 linear (~#f9 sRGB):
// the curve needs infinite HDR for pure white, and the cap keeps cards below the bloom threshold (post.tsx).
import * as THREE from "three";

/** GLSL: display-linear colour -> HDR scene value. Paste into a fragment shader. */
export const UNTONE_GLSL = /* glsl */ `
vec3 untoneNeutral( vec3 o ) {
  o = clamp( o, 0.0, 0.95 );
  vec3 v = o;
  float np = max( o.r, max( o.g, o.b ) );
  if ( np >= 0.76 ) {
    float peak = 0.0576 / ( 1.0 - np ) - 0.24 + 0.76;
    float g = 1.0 - 1.0 / ( 0.15 * ( peak - np ) + 1.0 );
    v = ( o - np * g ) / ( 1.0 - g ) * ( peak / np );
  }
  float m = min( v.r, min( v.g, v.b ) );
  float off = m < 0.04 ? 0.4 * sqrt( max( m, 0.0 ) ) - m : 0.04;
  return v + off;
}`;

/** JS twin of UNTONE_GLSL on linear channels */
export function untoneLinear(r: number, g: number, b: number): [number, number, number] {
  const o = [r, g, b].map((k) => Math.min(0.95, Math.max(0, k)));
  let v = o.slice();
  const np = Math.max(...o);
  if (np >= 0.76) {
    const peak = 0.0576 / (1 - np) - 0.24 + 0.76, gg = 1 - 1 / (0.15 * (peak - np) + 1);
    v = o.map((k) => ((k - np * gg) / (1 - gg)) * (peak / np));
  }
  const m = Math.min(...v), off = m < 0.04 ? 0.4 * Math.sqrt(Math.max(m, 0)) - m : 0.04;
  return [v[0] + off, v[1] + off, v[2] + off];
}

/** sRGB colour (hex / css / THREE.Color) that must appear on screen -> THREE.Color to put in the scene (sky, fog) */
export const untone = (target: THREE.ColorRepresentation, out = new THREE.Color()) => {
  const t = new THREE.Color(target); // linear working space
  return out.setRGB(...untoneLinear(t.r, t.g, t.b));
};
