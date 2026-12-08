// Part C small props (toy scale, matte, procedural; module-cached materials and geometries, render-safe):
//   PressCamera  1914 press box camera on a wooden tripod (lens toward +z)
//   FlashLamp    the photographer's magnesium flash: a handle with a powder trough on top (origin at the grip)
//   FlashBurst   the burst itself at the trough: a white-hot blob, a short point light (the visible source) and a puff
//                of grey smoke rising; a pure function of the frames since the shots (flashAt)
//   Hanky        a small white handkerchief at a hand
import React from "react";
import * as THREE from "three";
import type { V3 } from "./shotsC_beats";

const MATS = new Map<string, THREE.Material>();
const mat = (key: string, make: () => THREE.Material) => { let m = MATS.get(key); if (!m) { m = make(); MATS.set(key, m); } return m; };
const GEOS = new Map<string, THREE.BufferGeometry>();
const geo = (key: string, make: () => THREE.BufferGeometry) => { let g = GEOS.get(key); if (!g) { g = make(); GEOS.set(key, g); } return g; };
const std = (key: string, color: string, rough = 0.75, metal = 0) => mat(key, () => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal }));
const box = (w: number, h: number, d: number) => geo(`b:${w}:${h}:${d}`, () => new THREE.BoxGeometry(w, h, d));
const cyl = (r0: number, r1: number, h: number, s = 14) => geo(`c:${r0}:${r1}:${h}:${s}`, () => new THREE.CylinderGeometry(r0, r1, h, s));
const sph = (r: number, s = 16) => geo(`s:${r}:${s}`, () => new THREE.SphereGeometry(r, s, Math.max(8, s * 0.7)));

/** a 1914 press camera on a tripod: origin on the floor under the tripod head, lens facing +z, box top at y ~1.08 */
export const PressCamera: React.FC<{ position: V3; yaw?: number }> = ({ position, yaw = 0 }) => {
  const wood = std("pc-wood", "#5a3a22", 0.7), dark = std("pc-dark", "#1d1a18", 0.5), brass = std("pc-brass", "#b8924a", 0.35, 0.6);
  const leg = cyl(0.012, 0.009, 0.98, 6), H = 0.92;
  return (
    <group position={position} rotation={[0, (yaw * Math.PI) / 180, 0]}>
      {[0, 1, 2].map((i) => {
        const a = (i / 3) * Math.PI * 2 + 0.5, sx = Math.sin(a) * 0.26, sz = Math.cos(a) * 0.26;
        const tilt = Math.atan2(0.26, H);
        return <mesh key={i} geometry={leg} material={wood} position={[sx / 2, H / 2, sz / 2]} rotation={[Math.cos(a) * tilt, 0, -Math.sin(a) * tilt]} castShadow />;
      })}
      <mesh geometry={box(0.12, 0.03, 0.12)} material={wood} position={[0, H + 0.015, 0]} castShadow />
      {/* the box, bellows and lens */}
      <mesh geometry={box(0.2, 0.19, 0.2)} material={dark} position={[0, H + 0.125, -0.03]} castShadow receiveShadow />
      <mesh geometry={box(0.16, 0.15, 0.1)} material={std("pc-bellows", "#2a2522", 0.9)} position={[0, H + 0.12, 0.12]} castShadow />
      <mesh geometry={box(0.17, 0.17, 0.02)} material={wood} position={[0, H + 0.12, 0.175]} castShadow />
      <mesh geometry={cyl(0.04, 0.045, 0.05, 18)} material={brass} position={[0, H + 0.12, 0.205]} rotation={[Math.PI / 2, 0, 0]} />
      <mesh geometry={cyl(0.03, 0.03, 0.006, 18)} material={mat("pc-glass", () => new THREE.MeshStandardMaterial({ color: "#20262c", roughness: 0.05, metalness: 0.4 }))} position={[0, H + 0.12, 0.231]} rotation={[Math.PI / 2, 0, 0]} />
    </group>
  );
};

/** the flash lamp: origin at the grip, the handle up +y, the trough across x at the top (trough centre FLASH_TIP) */
export const FLASH_TIP: V3 = [0, 0.5, 0];
export const FlashLamp: React.FC<{ matrix: THREE.Matrix4 }> = ({ matrix }) => {
  const metal = std("fl-metal", "#6a655e", 0.4, 0.6), wood = std("pc-wood", "#5a3a22", 0.7);
  return (
    <group matrixAutoUpdate={false} matrix={matrix}>
      <mesh geometry={cyl(0.014, 0.014, 0.16, 8)} material={wood} position={[0, 0.06, 0]} castShadow />
      <mesh geometry={cyl(0.007, 0.007, 0.36, 6)} material={metal} position={[0, 0.32, 0]} castShadow />
      <mesh geometry={box(0.2, 0.025, 0.045)} material={metal} position={[0, FLASH_TIP[1], 0]} castShadow />
      <mesh geometry={box(0.2, 0.05, 0.006)} material={metal} position={[0, FLASH_TIP[1] + 0.03, -0.022]} castShadow />
    </group>
  );
};

/** brightness of a flash fired at f0 (1 at f0, gone after ~8 frames), 0 before */
export const flashK = (f: number, f0: number) => (f < f0 ? 0 : Math.exp(-(f - f0) / 1.7));
/** the brightest of several flashes */
export const flashAt = (f: number, times: number[]) => times.reduce((m, t) => Math.max(m, flashK(f, t)), 0);

const SMOKE = 4;
/** a burst at a world point: the white-hot blob, the point light (always mounted: the light count stays fixed) and the
 *  smoke of the LAST flash fired (rises and spreads for ~1.8 s) */
export const FlashBurst: React.FC<{ id: string; at: V3; f: number; times: number[]; power?: number }> = ({ id, at, f, times, power = 1 }) => {
  const k = flashAt(f, times);
  const last = times.filter((t) => t <= f).pop();
  const glow = mat("fb-glow", () => new THREE.MeshBasicMaterial({ color: new THREE.Color("#fff6e4").multiplyScalar(9), transparent: true, depthWrite: false }));
  const age = last === undefined ? 99 : (f - last) / 30;
  return (
    <group>
      <pointLight position={[at[0], at[1] + 0.05, at[2]]} color="#fff2dc" intensity={160 * power * k} distance={16} decay={2} />
      {k > 0.04 ? <mesh geometry={sph(0.06, 16)} material={glow} position={at} scale={0.5 + 0.9 * Math.sqrt(k)} renderOrder={7} /> : null}
      {age < 1.8 ? Array.from({ length: SMOKE }, (_, i) => {
        const a = age + i * 0.06, sc = 0.16 + 0.5 * Math.sqrt(a) + i * 0.04;
        const op = 0.42 * Math.min(1, a * 5) * Math.max(0, 1 - a / 1.8) * (1 - i * 0.15);
        return <sprite key={i} material={smokeMat(`${id}:${i}`, op)} position={[at[0] + (i - 1.5) * 0.06 + 0.1 * a, at[1] + 0.06 + 0.4 * a + i * 0.05, at[2] - 0.02 * i]} scale={[sc, sc, 1]} renderOrder={6} />;
      }) : null}
    </group>
  );
};
/** a soft round puff (radial alpha), shared by all smoke sprites */
let PUFF: THREE.CanvasTexture | null = null;
const puffTex = () => {
  if (PUFF) return PUFF;
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const g = c.getContext("2d")!, gr = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  gr.addColorStop(0, "rgba(255,255,255,0.9)"); gr.addColorStop(0.45, "rgba(255,255,255,0.45)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  PUFF = new THREE.CanvasTexture(c); PUFF.colorSpace = THREE.SRGBColorSpace;
  return PUFF;
};
/** smoke materials: one per puff slot, opacity written during render */
const smokeMat = (i: string, op: number) => {
  const m = mat(`fb-smoke${i}`, () => new THREE.SpriteMaterial({ map: puffTex(), color: "#d9d3c8", transparent: true, opacity: 0.3, depthWrite: false })) as THREE.SpriteMaterial;
  m.opacity = op;
  return m;
};

/** a white handkerchief bunched in a hand (matrix = the hand frame from atHand) */
export const Hanky: React.FC<{ matrix: THREE.Matrix4 }> = ({ matrix }) => {
  const cloth = mat("hanky", () => new THREE.MeshStandardMaterial({ color: "#f2efe8", roughness: 0.95, side: THREE.DoubleSide }));
  const g = geo("hanky-geo", () => {
    const p = new THREE.PlaneGeometry(0.11, 0.13, 6, 6), a = p.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i); a.setZ(i, 0.025 * Math.sin(x * 50) * Math.cos(y * 30) - 0.04 * (y + 0.065) * (y + 0.065) * 8); }
    p.computeVertexNormals();
    return p;
  });
  return (
    <group matrixAutoUpdate={false} matrix={matrix}>
      <mesh geometry={g} material={cloth} position={[0, 0.03, 0.03]} rotation={[0.3, 0, 0.2]} castShadow />
      <mesh geometry={sph(0.035, 10)} material={cloth} position={[0, -0.01, 0.02]} scale={[1, 0.8, 0.9]} />
    </group>
  );
};
