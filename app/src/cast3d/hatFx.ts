// Video 04 campaign hat surface: light straw with a fine woven-ring texture (faded out before it gets sub-pixel, so it
// cannot shimmer) and up to 7 lightning SCORCH marks: a ragged black burn hole with a charred brown halo (the real hat
// in the NPS photo has one big burned hole in the crown). Marks are 3D spots in hat space (head-group space, see
// Person.tsx), so one material marks crown and brim alike, sharp at any zoom (analytic + fwidth anti-aliasing).
// `scorch` 0..7 may be fractional: the newest mark grows in (a strike), `hot` 0..1 makes its rim glow like embers.
// Uniforms are written DURING RENDER (setHatFx); the material is created once per Person (useMemo).
import * as THREE from "three";
import { CAMPAIGN_Y, campaignCrown } from "./parts";
import { DIM } from "./rig";

const R0 = DIM.headR;
export const SCORCH_MAX = 7;

/** the 7 mark sites in strike order: [x, y, z, radius] in hat space (m). Crown sites are taken from the crown mesh
 *  itself (so they sit on the dented surface); brim sites on the brim top. 0 deg = the face side, + = person's left. */
let SITES: THREE.Vector4[] | null = null;
export function scorchSites(): THREE.Vector4[] {
  if (SITES) return SITES;
  const crown = campaignCrown().attributes.position as THREE.BufferAttribute;
  const NP = 41, SEGS = 96;
  const onCrown = (deg: number, j: number, r: number) => {
    const i = Math.round((((deg % 360) + 360) % 360) / 360 * SEGS);
    const k = i * NP + j;
    return new THREE.Vector4(crown.getX(k), crown.getY(k), crown.getZ(k), r);
  };
  const onBrim = (deg: number, rr: number, r: number) => {
    const a = (deg * Math.PI) / 180;
    return new THREE.Vector4(Math.sin(a) * rr * R0, (CAMPAIGN_Y + 0.004) * R0, Math.cos(a) * rr * R0, r);
  };
  SITES = [
    onCrown(28, 21, 0.085),   // 1942: big hole front-left of the crown (like the photo)
    onCrown(-82, 16, 0.07),   // 1969: right side
    onBrim(-38, 1.2, 0.062),  // 1970: brim, front right
    onCrown(150, 23, 0.075),  // 1972: back left
    onCrown(-18, 31, 0.06),   // 1973: high on the front
    onBrim(100, 1.25, 0.065), // 1976: brim, left
    onCrown(0, 37, 0.07),     // 1977: the very top (it hit the crown of his hat)
  ];
  return SITES;
}

const NOISE = /* glsl */ `
float hfHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float hfNoise(vec3 p) {
  vec3 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  float a = mix(mix(hfHash(i), hfHash(i + vec3(1,0,0)), u.x), mix(hfHash(i + vec3(0,1,0)), hfHash(i + vec3(1,1,0)), u.x), u.y);
  float b = mix(mix(hfHash(i + vec3(0,0,1)), hfHash(i + vec3(1,0,1)), u.x), mix(hfHash(i + vec3(0,1,1)), hfHash(i + vec3(1,1,1)), u.x), u.y);
  return mix(a, b, u.z) * 2.0 - 1.0;
}`;

export type HatFxMaterial = THREE.MeshStandardMaterial & { userData: { u: Record<string, THREE.IUniform> } };
export function makeHatFxMaterial(): HatFxMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, side: THREE.DoubleSide }) as HatFxMaterial;
  const u: Record<string, THREE.IUniform> = {
    uScar: { value: Array.from({ length: SCORCH_MAX }, () => new THREE.Vector4()) },
    uN: { value: 0 }, uLast: { value: -1 }, uLastK: { value: 1 }, uHot: { value: 0 }, uStraw: { value: 1 },
  };
  m.userData.u = u;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vHatP;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvHatP = position;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vHatP;
      uniform vec4 uScar[${SCORCH_MAX}]; uniform float uN, uLast, uLastK, uHot, uStraw;
      ${NOISE}
      float gHole = 0.0, gBurn = 0.0, gHot = 0.0;`)
      .replace("#include <map_fragment>", `#include <map_fragment>
      {
        // straw weave: rings up the crown, rings around the brim; faded before a ring gets thinner than ~2 px
        float rad = length(vHatP.xz);
        float s = rad > ${(0.9 * R0).toFixed(4)} ? rad : vHatP.y;
        float per = 0.0055;
        float fw = fwidth(s) / per;
        float weave = sin(s / per * 6.2832) * (1.0 - smoothstep(0.18, 0.45, fw));
        float fib = hfNoise(vHatP * 140.0) * (1.0 - smoothstep(0.1, 0.35, fwidth(vHatP.x * 140.0)));
        diffuseColor.rgb *= 1.0 + uStraw * (0.07 * weave + 0.05 * fib);
        for (int i = 0; i < ${SCORCH_MAX}; i++) {
          if (float(i) >= uN) break;
          vec4 sc = uScar[i];
          float r = sc.w * (float(i) == uLast ? uLastK : 1.0);
          if (r < 1e-4) continue;
          vec3 q = (vHatP - sc.xyz) / r;
          float n = hfNoise(vHatP * 34.0 + float(i) * 7.31) * 0.3 + hfNoise(vHatP * 90.0 + float(i) * 3.1) * 0.12;
          float d = length(q) + n;
          float aa = max(fwidth(d), 1e-4);
          float hole = 1.0 - smoothstep(0.5 - aa, 0.5 + aa, d);
          float burn = 1.0 - smoothstep(0.5, 1.12, d);
          gHole = max(gHole, hole); gBurn = max(gBurn, burn);
          // embers: only the newest mark, a thin broken edge (noise breaks the ring into a few glowing bits)
          if (float(i) == uLast) {
            float ring = smoothstep(0.42, 0.5, d) - smoothstep(0.5, 0.62, d);
            float bits = smoothstep(0.05, 0.35, hfNoise(vHatP * 70.0 + float(i) * 5.7));
            gHot = max(gHot, ring * bits);
          }
        }
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.32, 0.22, 0.14), gBurn * 0.9);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012, 0.009, 0.007), gHole);
      }`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
      totalEmissiveRadiance += vec3(1.0, 0.36, 0.07) * gHot * uHot * uHot * 2.2;`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
      roughnessFactor = mix(roughnessFactor, 1.0, gBurn);`);
  };
  m.customProgramCacheKey = () => "gh04-hatfx";
  return m;
}

/** write this frame's hat state (colour, map, scorch count / growth, ember glow) */
export function setHatFx(m: HatFxMaterial, o: { color: string; map: THREE.Texture | null; scorch: number; hot?: number; straw?: boolean }) {
  m.color.set(o.color);
  if (m.map !== o.map) { m.map = o.map; m.needsUpdate = true; }
  const u = m.userData.u, sites = scorchSites();
  const s = Math.max(0, Math.min(SCORCH_MAX, o.scorch));
  const n = Math.ceil(s - 1e-6);
  (u.uScar.value as THREE.Vector4[]).forEach((v, i) => v.copy(sites[i]));
  u.uN.value = n;
  u.uLast.value = n - 1;
  u.uLastK.value = n > 0 ? Math.sqrt(Math.max(0, Math.min(1, s - (n - 1)))) : 1;
  u.uHot.value = o.hot ?? 0;
  u.uStraw.value = o.straw === false ? 0 : 1;
}
