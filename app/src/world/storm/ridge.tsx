// <BlueRidge>: soft blue mountain ridges layered to the horizon in haze (Blue Ridge / Shenandoah look), all the way
// round the viewer (the world never ends). Each layer is a real 3D ridge band (crest + front slope + spurs) on an arc
// around `center`, so a moving camera gets true parallax. Its own shader: matte light from the palette, aerial haze
// by true distance (near = deep blue-green, far = pale blue), valley fog pooling in the hollows, and on the near
// slopes a deciduous canopy painted as soft crown mottling (smooth noise in world xz that fades out before it gets
// small on screen: cheap and it cannot shimmer). Crests get small rounded tree bumps on the near layers.
// Lightning: `flash` + `flashAt` light the slopes around the strike. Deterministic (seeded, no time dependence).
import React, { useMemo } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { useStage } from "../../engine/context";
import { UNTONE_GLSL } from "../../engine/tone";
import { fbm, NOISE_GLSL } from "../util";
import { ensureFar, lin3, paletteOf, StormPalette, Tint, V3 } from "./env";

type Layer = { geo: THREE.BufferGeometry; r: number };
const D2R = Math.PI / 180;

/** one ridge band: crest at distance r, angular crest height from `ang` (deg above the eye) + noise */
function ridgeGeo(o: { r: number; depth: number; ang: number; amp: number; seed: number; segs: number; a0: number; a1: number; bumps: number; base: number; eye: number; freq: number }) {
  const rows = 14, cols = o.segs;
  const pos = new Float32Array((rows + 1) * (cols + 1) * 3);
  const idx: number[] = [];
  // noise on a circle (periodic in the angle: no seam at azimuth 0)
  const circ = (a: number, k: number, oct: number, s: number) => fbm(Math.cos(a) * k + s, Math.sin(a) * k - s * 0.7, oct, s);
  const crestY = (a: number) => {
    const big = circ(a, o.freq * 0.9 / 6.283 * 6, 4, o.seed) * 1.15 + 0.35 * circ(a, o.freq * 0.25, 2, o.seed + 2);
    const bumps = o.bumps * (0.6 * circ(a, o.freq * 38 / 6.283 * 6, 2, o.seed + 5) + 0.4);
    return o.eye + o.r * Math.tan((o.ang + o.amp * big) * D2R) + bumps;
  };
  for (let i = 0; i <= cols; i++) {
    const a = (o.a0 + ((o.a1 - o.a0) * i) / cols) * D2R;
    const cy = crestY(a);
    const sx = Math.sin(a), sz = -Math.cos(a);
    for (let j = 0; j <= rows; j++) {
      const t = j / rows;                                    // 0 = front foot (toward the viewer), 1 = behind the crest
      const rr = o.r + (t - 0.72) * o.depth;
      // cross-section: rises from the valley to the crest at t = 0.72, falls behind; spurs ripple the front slope
      const k = t < 0.72 ? Math.pow(Math.sin((t / 0.72) * Math.PI * 0.5), 1.35) : 1 - Math.pow((t - 0.72) / 0.28, 2) * 0.6;
      const spur = 0.12 * fbm(Math.cos(a) * o.freq * 5.7 + t * 2.2 + o.seed * 3, Math.sin(a) * o.freq * 5.7 - t * 1.4, 3, o.seed + 9) * Math.sin(t * Math.PI);
      const y = o.base + (cy - o.base) * Math.max(0, k + spur * (t < 0.72 ? 1 : 0));
      const v = (i * (rows + 1) + j) * 3;
      pos[v] = sx * rr; pos[v + 1] = y; pos[v + 2] = sz * rr;
    }
  }
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const a = i * (rows + 1) + j, b = a + rows + 1;
    idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

const ridgeMat = () => new THREE.ShaderMaterial({
  fog: false, side: THREE.DoubleSide,
  uniforms: {
    uNear: { value: new THREE.Vector3() }, uFar: { value: new THREE.Vector3() }, uForest: { value: new THREE.Vector3() },
    uHaze: { value: new THREE.Vector3() }, uFog: { value: new THREE.Vector3() }, uLight: { value: new THREE.Vector3() },
    uLightDir: { value: new THREE.Vector3(0, 1, 0) }, uLightI: { value: 1 }, uHazeD: { value: 9000 },
    uFogY: { value: 0 }, uFogH: { value: 120 }, uFlashCol: { value: new THREE.Vector3(1, 1, 1) },
    uFlash: { value: 0 }, uFlashAt: { value: new THREE.Vector3() }, uFlashR: { value: 1400 }, uLayer: { value: 0 },
    uCenter: { value: new THREE.Vector3() }, uMottle: { value: 1 },
  },
  vertexShader: /* glsl */ `
    varying vec3 vW; varying vec3 vN;
    void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
      gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: /* glsl */ `
    uniform vec3 uNear, uFar, uForest, uHaze, uFog, uLight, uLightDir, uFlashCol, uFlashAt, uCenter;
    uniform float uLightI, uHazeD, uFogY, uFogH, uFlash, uFlashR, uLayer, uMottle;
    varying vec3 vW; varying vec3 vN;
    ${NOISE_GLSL}
    ${UNTONE_GLSL}
    void main() {
      vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
      float dist = length(vW - cameraPosition);
      // surface: near layers are forest green-blue, further layers bluer
      vec3 surf = mix(uNear, uFar, uLayer);
      // deciduous canopy: soft crown mottling in world xz, faded out before the crowns get small on screen
      float px = dist * 0.00045;                         // ~metres per output pixel at fov 40
      float crown = 11.0;
      float fadeM = (1.0 - smoothstep(crown / 6.0, crown / 2.5, px)) * uMottle;
      float m1 = ghNoise(vW.xz / crown), m2 = ghNoise(vW.xz / (crown * 0.45) + 7.3), m3 = ghNoise(vW.xz / (crown * 3.2) + 2.1);
      vec3 canopy = uForest * (0.78 + 0.22 * m1 + 0.12 * m2) * mix(vec3(1.0), vec3(1.12, 1.06, 0.82), smoothstep(0.2, 0.7, m3) * 0.6);
      surf = mix(surf, mix(surf, canopy, 0.75), fadeM);
      // light: soft wrap + sky from above; slopes facing away go deep blue
      // matte, low-contrast light (a layer reads as one soft tone, like the real Blue Ridge)
      float lam = clamp(dot(n, normalize(uLightDir)) * 0.5 + 0.5, 0.0, 1.0);
      vec3 c = surf * (0.8 + 0.22 * lam * uLightI) * (0.9 + 0.1 * n.y);
      // lightning lights the slopes around the strike
      float fd = length(vW - uFlashAt);
      c += uFlashCol * uFlash * (0.3 + 0.7 * max(dot(n, normalize(uFlashAt + vec3(0.0, 600.0, 0.0) - vW)), 0.0)) / (1.0 + pow(fd / uFlashR, 2.0)) * 0.35;
      // aerial haze by true distance
      float hz = 1.0 - exp(-dist / uHazeD);
      c = mix(c, uHaze, clamp(hz * 1.05, 0.0, 0.96));
      // valley fog in the hollows
      float fogK = 1.0 - smoothstep(uFogY - uFogH, uFogY + uFogH, vW.y);
      c = mix(c, uFog, fogK * 0.8 * smoothstep(200.0, 1200.0, dist));
      gl_FragColor = vec4(untoneNeutral(c), 1.0);
    }`,
});

export type BlueRidgeProps = {
  center?: V3;               // the viewer's spot (ridges are arcs around it); y = eye height used for the crest angles
  tint?: Tint | StormPalette;
  layers?: number;           // default 7
  near?: number;             // distance of the first ridge crest, m (default 700)
  far?: number;              // distance of the last one (default 16000)
  crest?: [number, number];  // crest angle above the eye, deg, first -> last layer (default [-5, 0.6])
  amp?: number;              // crest angle variation, deg (default 2.2, scaled down with distance)
  base?: number;             // valley floor y, m (default center.y - 420)
  arc?: [number, number];    // azimuth range, deg (0 = -z, 90 = +x); default full circle
  seed?: number;
  flash?: number; flashAt?: V3;   // lightning: amount 0..~1.5 and the strike point
  fogY?: number;             // valley fog top (default base + 140)
  haze?: number;             // haze distance scale, m (default 7000; smaller = thicker)
  mottle?: number;           // canopy mottling strength (default 1)
};
/** see header */
export const BlueRidge: React.FC<BlueRidgeProps> = (p) => {
  const st = useStage();
  const { camera } = useThree();
  ensureFar(camera);
  const c = p.center ?? [0, 0, 0];
  const L = p.layers ?? 7, near = p.near ?? 700, far = p.far ?? 16000, cr = p.crest ?? [-5, 0.6];
  const base = p.base ?? c[1] - 420, seed = p.seed ?? 11, arc = p.arc ?? [0, 360];
  const key = JSON.stringify([c[1], L, near, far, cr, p.amp, base, seed, arc]);
  const layers = useMemo<Layer[]>(() => {
    const out: Layer[] = [];
    for (let i = 0; i < L; i++) {
      const t = L > 1 ? i / (L - 1) : 0;
      const r = near * Math.pow(far / near, t);
      const gap = near * Math.pow(far / near, Math.min(1, (i + 1) / Math.max(1, L - 1))) - r;
      const span = arc[1] - arc[0];
      const segs = Math.min(2400, Math.max(256, Math.round((span / 360) * (i < 2 ? 2400 : i < 4 ? 1400 : 800))));
      out.push({
        r, geo: ridgeGeo({
          r, depth: Math.max(r * 0.35, gap * 1.4), ang: cr[0] + (cr[1] - cr[0]) * Math.pow(t, 0.8), amp: (p.amp ?? 2.2) * (1 - 0.6 * t),
          seed: seed + i * 17, segs, a0: arc[0], a1: arc[1], bumps: i < 2 ? (i === 0 ? 7 : 10) : 0, base, eye: c[1], freq: 3 + i * 0.8,
        }),
      });
    }
    return out;
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const mats = useMemo(() => layers.map(() => ridgeMat()), [layers]);
  const pal = paletteOf(p.tint ?? "day");
  mats.forEach((m, i) => {
    const u = m.uniforms;
    lin3(pal.ridgeNear, u.uNear.value); lin3(pal.ridgeFar, u.uFar.value); lin3(pal.forest, u.uForest.value);
    lin3(pal.haze, u.uHaze.value); lin3(pal.valleyFog, u.uFog.value); lin3(pal.light, u.uLight.value); lin3(pal.flash, u.uFlashCol.value);
    (u.uLightDir.value as THREE.Vector3).set(...pal.lightDir);
    u.uLightI.value = Math.min(1.3, 0.55 + pal.lightI * 0.4);
    u.uHazeD.value = p.haze ?? 5200;
    u.uFogY.value = p.fogY ?? base + 170; u.uFogH.value = 150;
    u.uLayer.value = L > 1 ? Math.pow(i / (L - 1), 0.7) : 0;
    u.uFlash.value = p.flash ?? 0;
    (u.uFlashAt.value as THREE.Vector3).set(...(p.flashAt ?? [c[0], c[1], c[2] - 3000]));
    u.uMottle.value = p.mottle ?? 1;
  });
  void st;
  return (
    <group position={[c[0], 0, c[2]]}>
      {layers.map((l, i) => <mesh key={i} geometry={l.geo} material={mats[i]} renderOrder={-8 + i * 0} frustumCulled={false} />)}
    </group>
  );
};

/** the ridge surface for your own terrain mesh (forested slopes below an overlook): same canopy mottling, haze and
 *  valley fog as <BlueRidge>, so a near hillside melts into the ridges. Call during render (written every frame). */
export function useLandMaterial(o: { tint?: Tint | StormPalette; haze?: number; fogY?: number; fogH?: number; flash?: number; flashAt?: V3; mottle?: number; layer?: number }) {
  const m = useMemo(ridgeMat, []);
  const pal = paletteOf(o.tint ?? "day"), u = m.uniforms;
  lin3(pal.ridgeNear, u.uNear.value); lin3(pal.ridgeFar, u.uFar.value); lin3(pal.forest, u.uForest.value);
  lin3(pal.haze, u.uHaze.value); lin3(pal.valleyFog, u.uFog.value); lin3(pal.light, u.uLight.value); lin3(pal.flash, u.uFlashCol.value);
  (u.uLightDir.value as THREE.Vector3).set(...pal.lightDir);
  u.uLightI.value = Math.min(1.3, 0.55 + pal.lightI * 0.4);
  u.uHazeD.value = o.haze ?? 5200; u.uFogY.value = o.fogY ?? -250; u.uFogH.value = o.fogH ?? 150;
  u.uLayer.value = o.layer ?? 0; u.uFlash.value = o.flash ?? 0; (u.uFlashAt.value as THREE.Vector3).set(...(o.flashAt ?? [0, 0, -3000]));
  u.uMottle.value = o.mottle ?? 1;
  return m;
}
