// Shots 3-4 effects: falling papers (instanced), a burnable paper material (noise burn front, glowing edge, char),
// the hero's own paper (caught, read, flicked into the fire), the torn "DECLARED DEAD" newspaper (blows in, burns),
// volumetric torch beams + glows (search parties, the far loudspeaker), the traveler's flashlight beam.
// Render-safe: geometry / materials / textures are created in useMemo; every matrix and uniform is set during render.
import React, { useMemo } from "react";
import { getInputProps } from "remotion";
const FXOFF = new Set<string>(((getInputProps() as { s34off?: string[] }).s34off) ?? []);
import * as THREE from "three";
import { useStage } from "../../engine/context";
import { camQuat } from "../../engine/camera";
import type { V3 } from "../../engine/camera";
import { paperTexture } from "../../cast3d/parts";
import { NOISE_GLSL, rng } from "../../world/util";
import { OV_FONT, useOverlayFont } from "./overlays";
import { T } from "./timeline";
import { B, cam34, clamp01, heroProps, handsAndEye, lerp, mix3, nightAt, ramp, sramp, HERO_AT, LOGS, NEWS_AT } from "./shots34_plan";

const D2R = Math.PI / 180;

// ================================================================ burnable paper material
type BurnU = { uBurn: { value: number }; uSeed: { value: number }; uOrig: { value: THREE.Vector2 }; uGlow: { value: number } };
/** MeshStandardMaterial whose map can burn away from uOrig (uv) as uBurn goes 0 -> 1: charred band + glowing edge */
export function burnMaterial(map: THREE.Texture, seed = 1, alphaTest = 0) {
  const U: BurnU = { uBurn: { value: 0 }, uSeed: { value: seed }, uOrig: { value: new THREE.Vector2(0.5, 0) }, uGlow: { value: 7 } };
  const m = new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: 0.92, alphaTest });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>\nuniform float uBurn, uSeed, uGlow; uniform vec2 uOrig;\n${NOISE_GLSL}`)
      .replace("#include <map_fragment>", `#include <map_fragment>
        {
          vec2 bUv = vMapUv;
          float bn = ghNoise(bUv * 6.0 + uSeed) * 0.55 + ghNoise(bUv * 17.0 - uSeed * 1.7) * 0.25;
          float bd = distance(bUv, uOrig) + bn * 0.2;
          float bt = uBurn * 1.85 - 0.12;
          if (uBurn > 0.0 && bd < bt - 0.03) discard;
          float charB = uBurn > 0.0 ? smoothstep(bt + 0.16, bt, bd) : 0.0;
          diffuseColor.rgb *= 1.0 - 0.9 * charB;
          float edgeB = uBurn > 0.0 ? smoothstep(bt + 0.035, bt + 0.005, bd) * smoothstep(bt - 0.035, bt - 0.012, bd) : 0.0;
          totalEmissiveRadiance += vec3(1.0, 0.36, 0.07) * edgeB * uGlow;
        }`);
  };
  m.customProgramCacheKey = () => "gh-burn-paper";
  return { m, U };
}

// ================================================================ the papers dropped by planes
type PaperP = { x: number; z: number; t0: number; h0: number; v: number; amp: number; w: number; ph: number[]; yaw: number; spin: number; y: number };
const N_PAPERS = 260;
const keepOut: [number, number, number][] = [[HERO_AT[0] + 0.25, HERO_AT[2], 0.6], ...LOGS.map((l) => [l.at[0], l.at[2], 0.55] as [number, number, number]), [0, 0, 0.72]];
const papersPlan = (): PaperP[] => {
  const r = rng(77), out: PaperP[] = [];
  let tries = 0;
  while (out.length < N_PAPERS && tries++ < 5000) {
    const a = r() * Math.PI * 2, d = 0.6 + Math.sqrt(r()) * 6.2, x = Math.sin(a) * d, z = Math.cos(a) * d;
    if (keepOut.some(([kx, kz, kr]) => Math.hypot(x - kx, z - kz) < kr)) continue;
    const k = out.length / N_PAPERS;
    const p: PaperP = {
      x, z, t0: B.planes + 2 + Math.pow(r(), 1.5) * 110 + k * 8, h0: 3.2 + r() * 4, v: 1.4 + r() * 1.0, amp: 0.25 + r() * 0.6, w: 2.4 + r() * 2.4,
      ph: [r() * 6.28, r() * 6.28, r() * 6.28], yaw: r() * 6.28, spin: (r() - 0.5) * 3, y: 0.004 + r() * 0.006,
    };
    if (nearLens(p)) continue;               // never a blurred slab across the lens
    out.push(p);
  }
  return out;
};
/** camera positions over the paper fall (frame -> pos), for rejecting papers that would brush the lens */
let camTrack: V3[] | null = null;
const _pm = new THREE.Matrix4(), _pv = new THREE.Vector3();
function nearLens(p: PaperP) {
  if (!camTrack) { camTrack = []; for (let f = B.planes; f < B.planes + 300; f++) camTrack.push(cam34(f).pos); }
  for (let i = 0; i < camTrack.length; i += 2) {
    const f = B.planes + i;
    if (f < p.t0) continue;
    _pv.setFromMatrixPosition(paperAt(p, f, _pm, 1));
    const c = camTrack[i];
    if (Math.hypot(_pv.x - c[0], _pv.y - c[1], _pv.z - c[2]) < 1.6) return true;
    if ((f - p.t0) / 30 > p.h0 / p.v) break;
  }
  return false;
}
const _q = new THREE.Quaternion(), _qf = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _m = new THREE.Matrix4();
/** paper i at frame f: position + orientation (falling, fluttering, settling flat) */
function paperAt(p: PaperP, f: number, out: THREE.Matrix4, scale: number) {
  const tau = (f - p.t0) / 30, T = p.h0 / p.v;
  if (tau < 0) return out.makeScale(0, 0, 0);
  const u = Math.min(1, tau / T), live = 1 - u;
  const sw = Math.sin(p.w * tau + p.ph[0]) * p.amp * live, sw2 = Math.cos(p.w * 0.8 * tau + p.ph[1]) * p.amp * 0.6 * live;
  _p.set(p.x + sw, Math.max(p.y, p.h0 - p.v * tau + Math.sin(p.w * 2 * tau) * 0.05 * live), p.z + sw2);
  _e.set(-Math.PI / 2 + Math.sin(p.w * 1.1 * tau + p.ph[1]) * 1.1, p.yaw + p.spin * tau, Math.cos(p.w * tau + p.ph[2]) * 0.8, "YXZ");
  _q.setFromEuler(_e);
  _qf.setFromEuler(_e.set(-Math.PI / 2, p.yaw + p.spin * T, 0, "YXZ"));
  _q.slerp(_qf, clamp01((u - 0.82) / 0.18));
  return out.compose(_p, _q, _s.setScalar(scale));
}
export const FallingPapers: React.FC<{ f: number }> = ({ f }) => {
  const plan = useMemo(papersPlan, []);
  const mesh = useMemo(() => {
    const g = new THREE.PlaneGeometry(0.21, 0.28);
    const mat = new THREE.MeshStandardMaterial({ map: paperTexture(), side: THREE.DoubleSide, roughness: 0.9, emissive: "#ffe2bd", emissiveMap: paperTexture(), emissiveIntensity: 0.12 });
    const m = new THREE.InstancedMesh(g, mat, plan.length);
    m.castShadow = false; m.receiveShadow = true; m.frustumCulled = false;
    return m;
  }, [plan]);
  // after the rain the papers go soggy and melt into the floor
  const rot = sramp(f, B.search - 8, B.two - 10);
  const mat = mesh.material as THREE.MeshStandardMaterial;
  mat.color.setRGB(lerp(1, 0.42, rot), lerp(1, 0.4, rot), lerp(1, 0.32, rot));
  const sc = 1 - sramp(f, B.search + 10, B.two);
  for (let i = 0; i < plan.length; i++) mesh.setMatrixAt(i, paperAt(plan[i], f, _m, sc));
  mesh.instanceMatrix.needsUpdate = true;
  mesh.visible = f >= B.planes && sc > 0.001;
  return <primitive object={mesh} dispose={null} />;
};

// ================================================================ the hero's paper: caught, read, flicked into the fire
const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
/** paper matrix held by two hands (or one), printed side toward the eyes (same idea as Person's paper prop) */
function heldMatrix(l: THREE.Vector3, r: THREE.Vector3, eye: THREE.Vector3, twoHands: number, out: THREE.Matrix4, cam?: V3) {
  const c = r.clone().lerp(l, 0.5 * twoHands).add(new THREE.Vector3(0, 0.06 * twoHands - 0.1 * (1 - twoHands), 0));
  _x.copy(l).sub(r);
  if (_x.lengthSq() < 1e-4) _x.set(1, 0, 0);
  _x.normalize();
  _z.copy(eye).sub(c).normalize();
  // cheat the sheet halfway toward the lens: under his big head it would otherwise be seen edge-on
  if (cam) _z.lerp(new THREE.Vector3(...cam).sub(c).normalize(), 0.5).normalize();
  _z.addScaledVector(_x, -_z.dot(_x)).normalize();
  _y.crossVectors(_z, _x);
  return out.makeBasis(_x, _y, _z).setPosition(c);
}
const FIRE_DROP: V3 = [0.06, 0.2, 0.04];
export const HeroPaper: React.FC<{ f: number }> = ({ f }) => {
  const st = useStage();
  const { m, U } = useMemo(() => burnMaterial(paperTexture(), 3.1), []);
  const geo = useMemo(() => new THREE.PlaneGeometry(0.36, 0.27, 8, 6), []);
  const M = useMemo(() => new THREE.Matrix4(), []);
  const f0 = B.catchF - 46, burnEnd = B.inFire + 30;
  if (f < f0 || f > burnEnd) return null;
  const hp = heroProps(Math.min(f, B.release));
  const { l, r, eye } = handsAndEye(hp);
  const held = heldMatrix(l, r, eye, sramp(Math.min(f, B.release), B.catchF + 4, B.read0), new THREE.Matrix4(), st.cam.pos);
  U.uBurn.value = 0;
  if (f < B.catchF) {
    // drifting down into his hand
    const u = ramp(f, f0, B.catchF), tau = (f - f0) / 30;
    const p0 = new THREE.Vector3(r.x + 0.5, 3.6, r.z - 0.35);
    _p.setFromMatrixPosition(held);
    const pos = p0.clone().lerp(_p, 1 - Math.pow(1 - u, 1.3)).add(new THREE.Vector3(Math.sin(tau * 4) * 0.25 * (1 - u), 0, Math.cos(tau * 3.2) * 0.15 * (1 - u)));
    _q.setFromEuler(_e.set(-0.8 + Math.sin(tau * 4.4) * 0.9, tau * 1.5, Math.cos(tau * 3.7) * 0.7));
    _qf.setFromRotationMatrix(held);
    _q.slerp(_qf, Math.pow(u, 3));
    M.compose(pos, _q, _s.setScalar(1));
  } else if (f < B.release) {
    M.copy(held);
  } else if (f < B.inFire) {
    // a short arc into the flames, turning over
    const u = ramp(f, B.release, B.inFire);
    _p.setFromMatrixPosition(held);
    const end = new THREE.Vector3(...FIRE_DROP);
    const pos = _p.clone().lerp(end, u).add(new THREE.Vector3(0, 0.32 * Math.sin(Math.PI * u), 0));
    _qf.setFromRotationMatrix(held);
    _q.setFromEuler(_e.set(-Math.PI / 2 + 0.5, 0.6, 0.3));
    _qf.slerp(_q, u);
    M.compose(pos, _qf, _s.setScalar(1 - 0.15 * u));
  } else {
    // in the fire: lies on the coals and burns from the hot side
    const u = ramp(f, B.inFire, burnEnd);
    _q.setFromEuler(_e.set(-Math.PI / 2 + 0.5, 0.6, 0.3));
    M.compose(new THREE.Vector3(...FIRE_DROP).add(new THREE.Vector3(0, 0.03 * u, 0)), _q, _s.setScalar(0.85 * (1 - 0.25 * u)));
    U.uBurn.value = Math.max(0.001, Math.pow(u, 0.8));
    U.uOrig.value.set(0.6, 0.1);
  }
  return <mesh geometry={geo} material={m} matrixAutoUpdate={false} matrix={M} castShadow receiveShadow />;
};

// ================================================================ the torn newspaper: DECLARED DEAD (no names anywhere)
const NEWS_W = 0.5, NEWS_H = 0.66;
function drawNews(g: CanvasRenderingContext2D, W: number, H: number) {
  const r = rng(19);
  // torn outline: straight-ish top / left, ragged right and bottom edges
  const pts: [number, number][] = [[6, 8], [W * 0.5, 4], [W - 22, 10]];
  for (let y = 30; y < H - 40; y += 18) pts.push([W - 14 - r() * 26 - (y > H * 0.55 ? (y - H * 0.55) * 0.25 : 0), y]);
  for (let x = W - 60; x > 20; x -= 16) pts.push([x, H - 10 - r() * 34 - (x > W * 0.6 ? 18 : 0)]);
  pts.push([8, H - 30]);
  g.clearRect(0, 0, W, H);
  g.save();
  g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath();
  g.fillStyle = "#e6dcc4"; g.fill();
  g.clip();
  // aged newsprint
  for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(120,96,60,${0.03 + r() * 0.05})`; g.fillRect(r() * W, r() * H, 2 + r() * 30, 2 + r() * 30); }
  const ink = "#1d1a17", M = 30;
  // masthead: rules + blank title bars (no name)
  g.fillStyle = ink; g.fillRect(M, 30, W - 2 * M, 5); g.fillRect(M, 92, W - 2 * M, 3); g.fillRect(M, 98, W - 2 * M, 1.5);
  for (let x = M + 40; x < W - M - 150; x += 46) g.fillRect(x, 50, 34, 26);
  // the date only (no names anywhere): the 1959 search, the year he was declared dead
  g.font = `400 40px "${OV_FONT}"`; g.textAlign = "right"; g.textBaseline = "alphabetic";
  g.fillText("1959", W - M - 4, 80);
  // headline
  g.fillStyle = ink;
  g.font = `400 ${Math.round(W * 0.2)}px "${OV_FONT}"`;
  g.textAlign = "center"; g.textBaseline = "alphabetic";
  g.save(); g.translate(W / 2, 214); g.scale(0.84, 1.1); g.fillText("DECLARED", 0, 0); g.restore();
  g.save(); g.translate(W / 2, 334); g.scale(0.84, 1.1); g.fillText("DEAD", 0, 0); g.restore();
  g.fillRect(M, 356, W - 2 * M, 2.5);
  // a grey photo box (just halftone dots) + columns of text bars
  g.fillStyle = "#8f877a"; g.fillRect(M, 374, W * 0.42, 210);
  g.fillStyle = "rgba(40,34,28,0.35)";
  for (let y = 380; y < 580; y += 7) for (let x = M + 4; x < M + W * 0.42 - 4; x += 7) { const k = Math.hypot(x - M - W * 0.21, y - 470) < 60 ? 2.4 : 1.2; g.beginPath(); g.arc(x, y, k, 0, 6.3); g.fill(); }
  g.fillStyle = "rgba(29,26,23,0.78)";
  const col = (x0: number, x1: number, y0: number, y1: number) => { for (let y = y0; y < y1; y += 13) { let x = x0; while (x < x1 - 8) { const w = 10 + r() * 34; if (x + w > x1) break; g.fillRect(x, y, w, 5); x += w + 5; } } };
  col(M + W * 0.42 + 16, W - M, 378, H - 20);
  col(M, M + W * 0.42, 600, H - 20);
  g.restore();
}
/** newspaper flight keys (blows in from the dark jungle on his left, lands at the fire's edge) */
const NEWS_FLIGHT: [number, V3][] = [[B.japan - 24, [-3.4, 1.8, -3.9]], [B.japan - 12, [-2.5, 1.1, -2.7]], [B.japan - 2, [-1.6, 0.75, -1.6]], [B.japan + 6, [-0.95, 0.35, -0.9]], [B.japan + 12, NEWS_AT]];
export const Newspaper: React.FC<{ f: number; camPos: V3 }> = ({ f, camPos }) => {
  const fontOk = useOverlayFont();
  const tex = useMemo(() => {
    if (!fontOk) return null;
    const cv = document.createElement("canvas"); cv.width = 640; cv.height = Math.round(640 * NEWS_H / NEWS_W);
    drawNews(cv.getContext("2d")!, cv.width, cv.height);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return t;
  }, [fontOk]);
  const mat = useMemo(() => (tex ? burnMaterial(tex, 5.7, 0.5) : null), [tex]);
  const geo = useMemo(() => new THREE.PlaneGeometry(NEWS_W, NEWS_H, 8, 10), []);
  const M = useMemo(() => new THREE.Matrix4(), []);
  const f0 = NEWS_FLIGHT[0][0], fLand = NEWS_FLIGHT[NEWS_FLIGHT.length - 1][0], burnEnd = B.dead + 54;
  if (!mat || f < f0 || f > burnEnd) return null;
  // rest pose: flat, tilted up toward the camera, reading upright from where the camera is at "dead"
  const up = new THREE.Vector3(NEWS_AT[0] - camPos[0], 0, NEWS_AT[2] - camPos[2]).normalize();
  const nrm = new THREE.Vector3(0, 1, 0);
  const xr = new THREE.Vector3().crossVectors(up, nrm).normalize();
  const rest = new THREE.Matrix4().makeBasis(xr, up, nrm);
  rest.multiply(new THREE.Matrix4().makeRotationX(-0.1));
  const restQ = new THREE.Quaternion().setFromRotationMatrix(rest);
  let pos: THREE.Vector3;
  if (f < fLand) {
    let i = 0;
    while (i + 2 < NEWS_FLIGHT.length && f >= NEWS_FLIGHT[i + 1][0]) i++;
    const [fa, pa] = NEWS_FLIGHT[i], [fb, pb] = NEWS_FLIGHT[i + 1];
    pos = new THREE.Vector3(...mix3(pa, pb, ramp(f, fa, fb)));
    const tau = (f - f0) / 30, u = ramp(f, f0, fLand);
    _q.setFromEuler(_e.set(Math.sin(tau * 5.1) * 1.3 + 0.4, tau * 2.4, Math.cos(tau * 4.3) * 1.1));
    _q.slerp(restQ, Math.pow(u, 2.2));
  } else {
    pos = new THREE.Vector3(...NEWS_AT).add(new THREE.Vector3(0, 0.08, 0));
    _q.copy(restQ);
    // the wind still lifts the loose corner a little
  }
  M.compose(pos, _q, _s.setScalar(1));
  mat.U.uBurn.value = f < B.dead ? 0 : Math.max(0.001, Math.pow(ramp(f, B.dead, burnEnd), 0.85));
  // burn starts at the edge point nearest the fire
  const loc = new THREE.Vector3(0, 0.3, 0).applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...NEWS_AT), restQ, _s.setScalar(1)).invert());
  mat.U.uOrig.value.set(clamp01(loc.x / NEWS_W + 0.5), clamp01(loc.y / NEWS_H + 0.5));
  return <mesh geometry={geo} material={mat.m} matrixAutoUpdate={false} matrix={M} castShadow receiveShadow />;
};

// ================================================================ volumetric beams + glows
const beamMat = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
  uniforms: { uI: { value: 1 }, uCol: { value: new THREE.Color("#fff1d6") }, uTime: { value: 0 }, uL: { value: 10 }, uRain: { value: 0 } },
  vertexShader: `uniform float uL; varying float vL; varying vec3 vN, vV, vW;
    void main(){ vL = clamp(-position.y / uL, 0.0, 1.0); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
      vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: `uniform float uI, uTime, uRain; uniform vec3 uCol; varying float vL; varying vec3 vN, vV, vW; ${NOISE_GLSL}
    void main(){
      float dn = abs(dot(vN, vV)) / max(1e-4, length(vN) * length(vV));
      float e = dn * sqrt(dn) ;
      float vl = clamp(vL, 0.0, 1.0), fall = (1.0 - vl) * (1.0 - vl) * smoothstep(0.0, 0.05, vl);
      float n = 0.7 + 0.3 * ghNoise(vW.xz * 1.1 + vec2(vW.y * 0.6, uTime * 0.4));
      float streak = 1.0 + uRain * 0.6 * smoothstep(0.55, 0.95, ghNoise(vec2(vW.x * 9.0 + vW.z * 9.0, vW.y * 0.8 + uTime * 9.0)));
      vec3 c = uCol * uI * clamp(e * fall * n * streak, 0.0, 4.0);
      if (!(c.r >= 0.0 && c.r < 100.0) || !(c.g >= 0.0 && c.g < 100.0) || !(c.b >= 0.0 && c.b < 100.0)) c = vec3(0.0);   // NaN guard (bloom spreads it)
      gl_FragColor = vec4(c, 1.0);
    }`,
});
const glowMat = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  uniforms: { uI: { value: 1 }, uCol: { value: new THREE.Color("#fff1d6") } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform float uI; uniform vec3 uCol; varying vec2 vUv;
    void main(){ float d = length(vUv * 2.0 - 1.0); float a = exp(-d * d * 9.0) * 1.6 + exp(-d * 3.2) * 0.35; a *= 1.0 - smoothstep(0.85, 1.0, d);
      vec3 c = uCol * uI * a; if (!(c.r >= 0.0 && c.r < 100.0)) c = vec3(0.0); gl_FragColor = vec4(c, 1.0); }`,
});
const _up = new THREE.Vector3(0, -1, 0);
/** a light cone from `from` along `dir` (length L, end radius r1) + a glow at the source */
export const Beam: React.FC<{ from: V3; dir: V3; L?: number; r0?: number; r1?: number; I: number; color?: string; glow?: number; rain?: number }> = ({ from, dir, L = 12, r0 = 0.04, r1 = 1.6, I, color = "#fff1d6", glow = 0.5, rain = 0 }) => {
  const st = useStage();
  const geo = useMemo(() => { const g = new THREE.CylinderGeometry(r0, r1, L, 28, 1, true); g.translate(0, -L / 2, 0); return g; }, [L, r0, r1]);
  const m = useMemo(beamMat, []);
  const gm = useMemo(glowMat, []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  if (I <= 0.002) return null;
  if (FXOFF.has("beams")) return null;
  const d = new THREE.Vector3(...dir).normalize();
  q.setFromUnitVectors(_up, d);
  // distance fade (the jungle haze) so far beams stay subtle
  const dist = Math.hypot(from[0] - st.cam.pos[0], from[1] - st.cam.pos[1], from[2] - st.cam.pos[2]);
  const k = I * Math.exp(-dist / 40);
  m.uniforms.uI.value = 1.3 * k; m.uniforms.uL.value = L; m.uniforms.uTime.value = st.f / 30; m.uniforms.uRain.value = rain; (m.uniforms.uCol.value as THREE.Color).set(color);
  gm.uniforms.uI.value = 4.5 * k; (gm.uniforms.uCol.value as THREE.Color).set(color);
  const cq = camQuat(st.cam);
  return (
    <>
      <mesh geometry={geo} material={m} position={from} quaternion={q} renderOrder={20} frustumCulled={false} />
      {glow > 0 && <mesh material={gm} position={from} quaternion={cq} scale={glow} renderOrder={21}><planeGeometry args={[1, 1]} /></mesh>}
    </>
  );
};
/** a soft camera-facing glow (the far loudspeaker / lamp between the trees) */
export const Glow: React.FC<{ at: V3; size: number; I: number; color?: string }> = ({ at, size, I, color = "#ffe6c0" }) => {
  const st = useStage();
  const gm = useMemo(glowMat, []);
  if (I <= 0.002 || FXOFF.has("glows")) return null;
  gm.uniforms.uI.value = I; (gm.uniforms.uCol.value as THREE.Color).set(color);
  return <mesh material={gm} position={at} quaternion={camQuat(st.cam)} scale={size} renderOrder={21}><planeGeometry args={[1, 1]} /></mesh>;
};

// ================================================================ search parties (the time-lapse nights in shot 3 c)
type Party = { at: V3; aim: V3; sweep: number; w: number; ph: number };
const PARTIES: Party[] = [
  { at: [-2.5, 1.6, 9.5], aim: [-0.8, 0.2, 3], sweep: 26, w: 0.9, ph: 0.0 },
  { at: [-8.5, 1.5, 6.5], aim: [-3, 0.1, 2], sweep: 22, w: 0.8, ph: 1.7 },
  { at: [6, 1.6, 8.5], aim: [2, 0.0, 3], sweep: 28, w: 0.85, ph: 3.1 },
  { at: [9.5, 1.5, 4.5], aim: [3.5, 0.1, 1.5], sweep: 24, w: 0.9, ph: 4.4 },
  { at: [-9, 1.5, -5.5], aim: [-3.5, 0.1, -1.5], sweep: 24, w: 0.85, ph: 5.1 },
  { at: [4, 1.6, -9.5], aim: [1.2, 0.1, -3.5], sweep: 22, w: 0.8, ph: 2.2 },
];
/** torch beams sweeping the jungle around his fire, only while it is night inside the time-lapse */
export const SearchLights: React.FC<{ f: number; rain: number }> = ({ f, rain }) => {
  const t = f / 30;
  const win = ramp(f, B.tl0, B.tl0 + 6) * (1 - ramp(f, B.flip - 10, B.flip));
  const night = nightAt(f) * win;
  if (night <= 0.01) return null;
  return (
    <>
      {PARTIES.map((p, i) => {
        const base = new THREE.Vector3(p.aim[0] - p.at[0], p.aim[1] - p.at[1], p.aim[2] - p.at[2]);
        const yaw = Math.sin(t * p.w + p.ph) * p.sweep * D2R, pitch = Math.sin(t * p.w * 1.7 + p.ph * 2) * 4 * D2R;
        base.applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
        base.y += Math.tan(pitch) * base.length();
        // every night of the time-lapse a different party is out
        const k = Math.floor(f / 26 + i * 0.7) % 3 === 0 ? 0.35 : 1;
        const walk: V3 = [p.at[0] + Math.sin(t * 0.6 + p.ph) * 1.2, p.at[1], p.at[2] + Math.cos(t * 0.5 + p.ph) * 1.2];
        return <Beam key={i} from={walk} dir={base.toArray() as V3} L={16} r1={2.3} I={night * k} rain={rain} glow={0.8} />;
      })}
    </>
  );
};

/** the traveler's flashlight beam (world from / dir from his hand) */
export const TorchBeam: React.FC<{ from: V3; dir: V3; I: number }> = ({ from, dir, I }) => <Beam from={from} dir={dir} L={9} r0={0.03} r1={1.25} I={I} glow={0.32} color="#fff3dc" />;
