// <StormSky>: a painted thunderstorm sky on a dome that rides with the camera: a low, churning storm deck (domain-warped
// fbm on a cloud plane, lit rims toward the light, dark bellies), a paler band at the horizon (sun glow for dusk /
// sunset), and lightning flashes that light the clouds FROM INSIDE around the bolt's direction (never a white fill).
// Pure function of the frame (clouds drift with f). Optionally sets the scene fog to the palette haze.
import React, { useMemo } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { useSceneState } from "../../engine/assets";
import { useStage } from "../../engine/context";
import { untone, UNTONE_GLSL } from "../../engine/tone";
import { NOISE_GLSL } from "../util";
import { ensureFar, lin3, paletteOf, StormPalette, Tint, V3 } from "./env";

const MAXF = 4;
const skyMat = () => new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: {
    uZen: { value: new THREE.Vector3() }, uHor: { value: new THREE.Vector3() }, uHaze: { value: new THREE.Vector3() },
    uDark: { value: new THREE.Vector3() }, uLit: { value: new THREE.Vector3() }, uMid: { value: new THREE.Vector3() },
    uGlow: { value: new THREE.Vector3() }, uGlowI: { value: 0 }, uGlowDir: { value: new THREE.Vector3(0, 0.1, -1) },
    uFlashCol: { value: new THREE.Vector3(1, 1, 1) },
    uFlash: { value: Array.from({ length: MAXF }, () => new THREE.Vector4(0, 1, 0, 0)) },
    uT: { value: 0 }, uCover: { value: 0.6 }, uScale: { value: 1 }, uWind: { value: new THREE.Vector2(0.02, 0.006) },
  },
  vertexShader: `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform vec3 uZen, uHor, uHaze, uDark, uLit, uMid, uGlow, uGlowDir, uFlashCol; uniform float uGlowI, uT, uCover, uScale;
    uniform vec2 uWind; uniform vec4 uFlash[${MAXF}];
    varying vec3 vDir;
    ${NOISE_GLSL}
    ${UNTONE_GLSL}
    float fbm5(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * ghNoise(p); p = p * 2.02 + vec2(11.3, 7.7); a *= 0.5; } return v; }
    // billowy fbm: rounded cumulus lumps at every scale (1 - |noise|)
    float bfbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * (1.0 - abs(ghNoise(p))); p = p * 2.07 + vec2(5.3, 9.1); a *= 0.52; } return v; }
    float deck(vec2 p) {
      vec2 w = vec2(ghNoise(p * 0.35 + vec2(0.0, uT * 0.01)), ghNoise(p * 0.35 + vec2(4.1, -uT * 0.012)));
      vec2 q = p + w * 0.35 + uWind * uT;
      return bfbm(q) * 0.8 + 0.35 * ghNoise(q * 0.22 + 3.0);
    }
    void main() {
      vec3 d = normalize(vDir);
      float h = d.y;
      // base gradient
      vec3 c = mix(uHor, uZen, pow(smoothstep(-0.02, 0.55, h), 0.7));
      // sun / afterglow band behind the deck
      float gd = max(dot(normalize(vec3(d.x, max(d.y, 0.0), d.z)), normalize(uGlowDir)), 0.0);
      vec3 glow = uGlow * uGlowI * (pow(gd, 5.0) * 0.6 + pow(gd, 40.0) * 0.5) * (1.0 - smoothstep(0.0, 0.35, h));
      c += glow;
      // the deck: a cloud plane, scaled so features shrink toward the horizon
      float hh = max(h, 0.0) + 0.1;
      vec2 p = d.xz / pow(hh, 0.72) * 0.75 * uScale;
      float n = deck(p);
      float nl = deck(p + normalize(uGlowDir.xz + vec2(1e-4)) * 0.05 + vec2(0.0, 0.03));    // toward the light: lower density = lit rim
      float th = 0.42 + (1.0 - uCover) * 0.35;
      float dens = smoothstep(th - 0.05, th + 0.1, n) * mix(0.55, 1.0, smoothstep(0.0, 0.18, h));
      float rim = clamp((n - nl) * 7.0 + 0.15, 0.0, 1.0);
      float belly = smoothstep(th + 0.02, th + 0.3, n);
      vec3 cl = mix(uMid, uDark, belly);
      cl = mix(cl, uLit, rim * (1.0 - belly * 0.6) * 0.75);
      cl += uGlow * uGlowI * pow(gd, 3.0) * (1.0 - smoothstep(0.0, 0.3, h)) * 0.55 * (1.0 - belly);  // lit bellies near the sun
      float fade = smoothstep(-0.01, 0.06, h);                       // clouds melt into the horizon haze
      c = mix(c, cl, dens * fade * 0.97);
      // flashes: glow inside the clouds around each flash direction
      vec3 fl = vec3(0.0);
      for (int i = 0; i < ${MAXF}; i++) {
        vec4 F = uFlash[i];
        if (F.w <= 0.0) continue;
        float k = max(dot(d, normalize(F.xyz)), 0.0);
        float lob = pow(k, 40.0) * 1.3 + pow(k, 10.0) * 0.4 + pow(k, 3.0) * 0.08 + 0.02;
        fl += uFlashCol * F.w * lob * (0.15 + 0.85 * dens * (0.45 + 0.6 * (1.0 - belly)));
      }
      c += fl;
      // below the horizon: haze
      c = mix(c, uHaze, smoothstep(0.015, -0.04, h));
      gl_FragColor = vec4(untoneNeutral(c) + fl * 0.6, 1.0);
    }`,
});

export type Flash = { dir: V3; amount: number };
export type StormSkyProps = {
  f?: number;                     // frame (default: the stage frame)
  tint?: Tint | StormPalette;     // default "day"
  flash?: number | Flash[];       // a number = one flash straight ahead-up of the camera; or up to 4 directed flashes
  cover?: number;                 // deck coverage 0..1 (default 0.62)
  scale?: number;                 // cloud feature scale (default 1; >1 = smaller clouds)
  fog?: [number, number] | false; // set scene fog to the palette haze [near, far] m (default: leave the scene fog alone)
  glow?: number;                  // multiply the palette's sun / afterglow (default 1)
  glowDir?: V3;                   // override the glow direction (toward it)
};
/** see header */
export const StormSky: React.FC<StormSkyProps> = (p) => {
  const st = useStage();
  const { camera, scene } = useThree();
  ensureFar(camera);
  const pal = paletteOf(p.tint ?? "day");
  const mat = useMemo(skyMat, []);
  const u = mat.uniforms;
  const set = (k: string, hex: string) => lin3(hex, u[k].value as THREE.Vector3);
  set("uZen", pal.zen); set("uHor", pal.hor); set("uHaze", pal.haze); set("uDark", pal.cloudDark); set("uLit", pal.cloudLit);
  set("uMid", pal.cloudMid); set("uGlow", pal.glow); set("uFlashCol", pal.flash);
  u.uGlowI.value = pal.glowI * (p.glow ?? 1);
  (u.uGlowDir.value as THREE.Vector3).set(...(p.glowDir ?? pal.glowDir));
  u.uT.value = (p.f ?? st.f) / 30;
  u.uCover.value = p.cover ?? 0.62;
  u.uScale.value = p.scale ?? 1;
  const fl: Flash[] = typeof p.flash === "number"
    ? [{ dir: [st.cam.look[0] - st.cam.pos[0], Math.abs(st.cam.look[1] - st.cam.pos[1]) + 0.5 * Math.hypot(st.cam.look[0] - st.cam.pos[0], st.cam.look[2] - st.cam.pos[2]), st.cam.look[2] - st.cam.pos[2]], amount: p.flash }]
    : p.flash ?? [];
  (u.uFlash.value as THREE.Vector4[]).forEach((v, i) => { const x = fl[i]; if (x) v.set(x.dir[0], x.dir[1], x.dir[2], x.amount); else v.set(0, 1, 0, 0); });
  const fogArg = p.fog;
  const flashSum = fl.reduce((s, x) => s + x.amount, 0);
  const fogCol = new THREE.Color(pal.haze).lerp(new THREE.Color(pal.flash), Math.min(0.15, flashSum * 0.1));
  useSceneState(scene, fogArg ? `storm-fog|${fogCol.getHexString()}|${fogArg[0]}|${fogArg[1]}` : "", () =>
    fogArg ? { fog: new THREE.Fog(untone("#" + fogCol.getHexString()), fogArg[0], fogArg[1]), background: untone(pal.haze) } : null);
  const R = (camera as THREE.PerspectiveCamera).far * 0.9;
  return (
    <mesh material={mat} position={st.cam.pos} scale={R} renderOrder={-10} frustumCulled={false}>
      <sphereGeometry args={[1, 64, 32]} />
    </mesh>
  );
};
