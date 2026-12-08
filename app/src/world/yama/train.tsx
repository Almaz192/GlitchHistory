// Video 03 "Yamaguchi" (owner: agent C) — the dark Japanese steam train of 1945, restyled from the Kenney "Train Kit"
// (CC0, assets/LICENSES.md; GLBs in app/public/assets/models/train/) so it is not recognisable: every vertex is
// recoloured from the kit's palette into a black loco (satin, a dull red buffer beam, brass lamp), a black coal tender
// and grape-brown wooden coaches ("budo-iro"); the bodies are stretched (long coaches, a longer boiler), the loco gets
// JNR-style smoke deflectors beside the smokebox and a headlamp, and a soft coal-steam plume trails from the chimney.
//
// API (stable — agent A uses it for shot 12):
//   <YamaTrain f sAt cars? steam? rails? lamp? steamLit? steamShade? />
//     inside a group the caller places: the line runs along LOCAL +x (the loco leads toward +x), rail tops at y = 0.
//     f: frame; sAt(f): metres the loco FRONT has run along +x at frame f (any function: the plume is read from past
//     frames, so it hangs where it was puffed); cars: passenger coaches (default 3); steam 0..1 (default 1);
//     rails: [x0, x1] draws sleepers + rails + ballast on that stretch (default none); lamp: headlamp glow 0..1.
//   YAMA_TRAIN.length(cars) — total length (m); yamaCarCentre(s, i) — local x of car i's centre when the front is at s
//     (0 = loco, 1 = tender, 2.. = coaches); YAMA_TRAIN.coachWindowY — window sill height of a coach (m).
// Render-safe: geometry / materials are built in memo (module cache) or useMemo; per-frame values are set in render.
import React, { useMemo } from "react";
import * as THREE from "three";
import { useGLB } from "../../engine/assets";
import { memo, rng, vnoise } from "../util";

const S = 2.2;   // model units -> metres
type Kind = "loco" | "tender" | "coach";
type CarDef = { path: string; kind: Kind; stretch: number; z0: number; z1: number };
const LOCO: CarDef = { path: "models/train/train-locomotive-c.glb", kind: "loco", stretch: 1.22, z0: -1.4, z1: 1.4 };
const TENDER: CarDef = { path: "models/train/train-carriage-coal.glb", kind: "tender", stretch: 0.82, z0: -1.35, z1: 1.35 };
const COACH_A: CarDef = { path: "models/train/train-locomotive-passenger-a.glb", kind: "coach", stretch: 1.75, z0: -1.15, z1: 1.45 };
const COACH_B: CarDef = { path: "models/train/train-locomotive-passenger-b.glb", kind: "coach", stretch: 1.75, z0: -1.15, z1: 1.45 };
const GAP = 0.55;
const lenOf = (c: CarDef) => (c.z1 - c.z0) * c.stretch * S;
const carsOf = (n: number) => [LOCO, TENDER, ...Array.from({ length: n }, (_, i) => (i % 2 ? COACH_B : COACH_A))];

export const YAMA_TRAIN = {
  scale: S,
  gauge: 0.96 * S,
  /** total length of the train with n coaches, m */
  length: (cars = 3) => carsOf(cars).reduce((a, c) => a + lenOf(c) + GAP, -GAP),
  /** window sill / top of a coach window above the rail top, m (for cameras looking in) */
  coachWindowY: 0.95 * S, coachWindowTop: 1.3 * S,
  height: 1.75 * S,
};
/** local x of car i's centre when the loco front is at s (0 = loco, 1 = tender, 2.. = coaches) */
export function yamaCarCentre(s: number, i: number, cars = 3) {
  const list = carsOf(cars);
  let x = s;
  for (let k = 0; k < i; k++) x -= lenOf(list[k]) + GAP;
  return x - lenOf(list[i]) / 2;
}

// ---------------------------------------------------------------- recolouring the kit palette
const _c = new THREE.Color(), hsl = { h: 0, s: 0, l: 0 };
/** palette of the kit (sRGB 0..255) -> our 1945 colours (sRGB hex) */
function remap(kind: Kind, r: number, g: number, b: number, y: number): string {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), sat = mx ? (mx - mn) / mx : 0, L = (0.3 * r + 0.59 * g + 0.11 * b) / 255;
  _c.setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace).getHSL(hsl);
  const glass = b > 240 && g > 220 && r > 190 && r < 225;          // the kit's window blue
  const yellow = sat > 0.5 && hsl.h > 0.09 && hsl.h < 0.16;
  const red = sat > 0.45 && (hsl.h < 0.03 || hsl.h > 0.95);
  if (kind === "loco") {
    if (glass) return "#2b2f33";
    if (yellow) return "#a8843c";                                   // brass bits
    if (red && y < 0.55) return "#6a2420";                           // buffer beam / low red trim: dull JNR red
    if (sat > 0.3) return L > 0.55 ? "#2a292b" : "#1f1e20";          // the painted body -> black
    if (L > 0.9) return "#8a8378";
    if (L > 0.7) return "#4e4c4b";
    if (L > 0.45) return "#363537";
    return "#161517";
  }
  if (kind === "tender") {
    if (yellow) return "#a8843c";
    if (red && y < 0.55) return "#6a2420";
    if (sat > 0.3) return "#1f1e20";
    if (L > 0.7) return "#4a4847";
    if (L > 0.45) return "#2f2e30";
    return "#151416";
  }
  // coach: grape-brown wooden body, dark roof, dull glass, cream window frames
  if (glass) return "#3a464f";
  if (yellow) return "#8a6a34";
  if (sat > 0.3) return L > 0.62 ? "#5b322b" : "#4b2924";
  if (L > 0.95) return "#9a8c76";
  if (L > 0.8) return "#6e5f50";
  if (L > 0.5) return "#3a3634";
  return "#1b1a1c";
}
type Pixels = { data: Uint8ClampedArray; w: number; h: number };
function pixelsOf(tex: THREE.Texture | null): Pixels | null {
  const img = tex?.image as (CanvasImageSource & { width: number; height: number }) | undefined;
  if (!img || !img.width) return null;
  return memo(`yama-train-px-${tex!.uuid}`, () => {
    const cv = document.createElement("canvas"); cv.width = img.width; cv.height = img.height;
    const g = cv.getContext("2d", { willReadFrequently: true })!;
    g.drawImage(img, 0, 0);
    return { data: g.getImageData(0, 0, cv.width, cv.height).data, w: cv.width, h: cv.height };
  });
}
/** a recoloured copy of a kit geometry (vertex colours from the palette at each vertex's UV) */
function recolour(src: THREE.BufferGeometry, px: Pixels | null, kind: Kind, yScale = 1): THREE.BufferGeometry {
  return memo(`yama-train-geo-${src.uuid}-${kind}`, () => {
    const g = src.clone(), uv = g.attributes.uv, pos = g.attributes.position, n = pos.count;
    const col = new Float32Array(n * 3), c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      let r = 128, gg = 128, b = 128;
      if (px && uv) {
        const u = uv.getX(i), v = uv.getY(i);
        const x = Math.min(px.w - 1, Math.max(0, Math.floor((u - Math.floor(u)) * px.w)));
        const yy = Math.min(px.h - 1, Math.max(0, Math.floor((v - Math.floor(v)) * px.h)));   // GLB textures: flipY false (v = 0 at the top row)
        const k = (yy * px.w + x) * 4; r = px.data[k]; gg = px.data[k + 1]; b = px.data[k + 2];
      }
      c.set(remap(kind, r, gg, b, pos.getY(i) * yScale)).convertSRGBToLinear();
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    return g;
  });
}
const MATS = () => memo("yama-train-mats", () => ({
  loco: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.25 }),
  tender: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.2 }),
  coach: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.02 }),
  steel: new THREE.MeshStandardMaterial({ color: "#2a2a2c", roughness: 0.45, metalness: 0.5 }),
  red: new THREE.MeshStandardMaterial({ color: "#6a2420", roughness: 0.6, metalness: 0.05 }),
  brass: new THREE.MeshStandardMaterial({ color: "#a8843c", roughness: 0.35, metalness: 0.6 }),
  lamp: new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffe2a8"), toneMapped: true }),
  coal: new THREE.MeshStandardMaterial({ color: "#121113", roughness: 0.95, metalness: 0, flatShading: true }),
}));

/** one car: the recoloured kit model, stretched along its length (wheels keep their shape), centred on its origin */
const Car: React.FC<{ def: CarDef; x: number; roll: number; shadows: boolean; lamp: number }> = ({ def, x, roll, shadows, lamp }) => {
  const g = useGLB(def.path, { shadows });
  const M = MATS();
  const obj = useMemo(() => {
    if (!g) return null;
    let px: Pixels | null = null;
    g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && !px) px = pixelsOf((m.material as THREE.MeshStandardMaterial).map); });
    g.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.geometry = recolour(m.geometry, px, def.kind);
      m.material = def.kind === "loco" ? M.loco : def.kind === "tender" ? M.tender : M.coach;
      if (/wheel/i.test(o.name)) o.scale.z = 1 / def.stretch;   // round wheels on a stretched body
      m.castShadow = shadows; m.receiveShadow = shadows;
    });
    return g;
  }, [g, def, shadows, M]);
  if (!obj) return null;
  // wheels turn with the distance run
  const turn = roll / (0.27 * S);
  obj.traverse((o) => { if (/^wheel/i.test(o.name) && (o as THREE.Mesh).isMesh) o.rotation.x = turn; });
  const zc = (def.z0 + def.z1) / 2;
  return (
    <group position={[x, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
      <group scale={[S, S, S * def.stretch]} position={[0, 0, -zc * S * def.stretch]}>
        <primitive object={obj} />
      </group>
      {def.kind === "loco" ? <LocoExtras len={lenOf(def)} lamp={lamp} shadows={shadows} /> : null}
      {def.kind === "tender" ? <mesh material={M.coal} geometry={coalGeo()} position={[0, 1.18 * S, 0]} castShadow={shadows} /> : null}
    </group>
  );
};
/** a heaped coal load for the tender (flat-shaded lumps) */
const coalGeo = () => memo("yama-train-coal", () => {
  const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position;
  // jitter by position (non-indexed: equal corners move together, no cracks)
  for (let i = 0; i < p.count; i++) { const k = 0.85 + 0.3 * (vnoise(p.getX(i) * 3.1, p.getZ(i) * 3.1 + p.getY(i) * 2.3, 7) * 0.5 + 0.5); p.setXYZ(i, p.getX(i) * k, Math.max(0, p.getY(i)) * k, p.getZ(i) * k); }
  g.scale(0.5 * S, 0.16 * S, 1.0 * S); g.computeVertexNormals();
  return g;
});
/** JNR-style smoke deflectors beside the smokebox, a headlamp on the smokebox top, the red buffer beam (car space:
 *  +z = forward, front at +len/2) */
const LocoExtras: React.FC<{ len: number; lamp: number; shadows: boolean }> = ({ len, lamp, shadows }) => {
  const M = MATS(), F = len / 2;
  return (
    <group>
      {[-1, 1].map((s) => (
        <mesh key={s} material={M.loco} position={[s * 0.6 * S, 1.02 * S, F - 0.42 * S]} castShadow={shadows} receiveShadow={shadows}>
          <boxGeometry args={[0.03 * S, 0.52 * S, 0.62 * S]} />
        </mesh>
      ))}
      <mesh material={M.red} position={[0, 0.36 * S, F + 0.02 * S]} castShadow={shadows}><boxGeometry args={[1.3 * S, 0.12 * S, 0.06 * S]} /></mesh>
      <group position={[0, 1.42 * S, F - 0.2 * S]}>
        <mesh material={M.steel} rotation={[Math.PI / 2, 0, 0]} castShadow={shadows}><cylinderGeometry args={[0.09 * S, 0.1 * S, 0.16 * S, 14]} /></mesh>
        <mesh material={M.lamp} position={[0, 0, 0.081 * S]}><circleGeometry args={[0.07 * S, 16]} /></mesh>
      </group>
      {lamp > 0 ? <LampGlow at={[0, 1.42 * S, F - 0.11 * S]} k={lamp} /> : null}
    </group>
  );
};
const LampGlow: React.FC<{ at: [number, number, number]; k: number }> = ({ at, k }) => {
  const mat = MATS().lamp;
  mat.color.set("#ffe2a8").multiplyScalar(1 + 5 * k);
  const l = useMemo(() => new THREE.PointLight("#ffd9a0", 1, 9, 2), []);
  l.intensity = 6 * k;
  return <primitive object={l} position={at} />;
};

// ---------------------------------------------------------------- steam
const puffTex = () => memo("yama-train-puff", () => {
  const cv = document.createElement("canvas"); cv.width = cv.height = 128;
  const g = cv.getContext("2d")!, r = rng(3);
  for (let i = 0; i < 11; i++) {
    const x = 64 + (r() - 0.5) * 56, y = 64 + (r() - 0.5) * 44, rr = 16 + r() * 20;
    const gr = g.createRadialGradient(x, y, 2, x, y, rr);
    gr.addColorStop(0, "rgba(255,255,255,0.8)"); gr.addColorStop(0.55, "rgba(255,255,255,0.5)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
});
const N_PUFF = 44, EVERY = 2, LIFE = N_PUFF * EVERY;
const CHIMNEY_Y = 1.78 * S, CHIMNEY_BACK = 0.62 * S;   // chimney top: height, and distance behind the loco front

export type YamaTrainProps = {
  f: number;
  sAt: (f: number) => number;
  cars?: number;
  steam?: number;
  rails?: [number, number] | false;
  lamp?: number;
  steamLit?: string;      // plume colour where the sun hits it (default warm white)
  steamShade?: string;    // plume colour at its dense core (default grey)
  shadows?: boolean;
};
export const YamaTrain: React.FC<YamaTrainProps> = ({ f, sAt, cars = 3, steam = 1, rails = false, lamp = 0.6, steamLit = "#ffdcc4", steamShade = "#9c8a88", shadows = true }) => {
  const list = useMemo(() => carsOf(cars), [cars]);
  const puffs = useMemo(() => {
    const t = puffTex();
    return Array.from({ length: N_PUFF }, () => new THREE.Sprite(new THREE.SpriteMaterial({ map: t, color: "#ffffff", transparent: true, depthWrite: false, fog: true })));
  }, []);
  const s = sAt(f);
  const lit = new THREE.Color(steamLit), shade = new THREE.Color(steamShade);
  const ph = ((f % EVERY) + EVERY) % EVERY;
  puffs.forEach((p, i) => {
    const a = ph + i * EVERY, born = f - a, k = a / LIFE;
    const cx = sAt(born) - CHIMNEY_BACK;
    // rises, drifts back a little and to the land side, swells
    p.position.set(cx - 0.04 * a, CHIMNEY_Y + 0.4 + 0.15 * a - 0.0008 * a * a, -0.012 * a + 0.4 * Math.sin(i * 2.3));
    const r = 1.1 + 0.11 * a;
    p.scale.set(r * 1.15, r, r);
    const m = p.material as THREE.SpriteMaterial;
    m.color.copy(shade).lerp(lit, Math.min(1, 0.25 + k * 1.4));
    m.opacity = steam * 0.95 * Math.min(1, a / 3) * Math.pow(1 - k, 1.2);
    m.rotation = i * 1.7;
    p.renderOrder = 5;
  });
  let x = s;
  const cx = list.map((c) => { const mid = x - lenOf(c) / 2; x -= lenOf(c) + GAP; return mid; });
  return (
    <group>
      {list.map((c, i) => <Car key={i} def={c} x={cx[i]} roll={s} shadows={shadows} lamp={i === 0 ? lamp : 0} />)}
      {steam > 0 ? puffs.map((p, i) => <primitive key={i} object={p} />) : null}
      {rails ? <Track x0={rails[0]} x1={rails[1]} shadows={shadows} /> : null}
    </group>
  );
};

// ---------------------------------------------------------------- the track (sleepers, rails, ballast)
const trackGeo = (x0: number, x1: number) => memo(`yama-track-${x0}-${x1}`, () => {
  const G = YAMA_TRAIN.gauge / 2, len = x1 - x0, mid = (x0 + x1) / 2, r = rng(11);
  const sleepers: THREE.BufferGeometry[] = [], rails: THREE.BufferGeometry[] = [];
  for (let x = x0; x <= x1; x += 0.95) {
    const b = new THREE.BoxGeometry(0.28, 0.16, G * 2 + 0.9);
    b.translate(x + (r() - 0.5) * 0.05, -0.27, 0); b.rotateY(0);
    sleepers.push(b);
  }
  for (const s of [-1, 1]) {
    const head = new THREE.BoxGeometry(len, 0.08, 0.1); head.translate(mid, -0.04, s * G); rails.push(head);
    const web = new THREE.BoxGeometry(len, 0.12, 0.05); web.translate(mid, -0.13, s * G); rails.push(web);
  }
  // ballast: a low trapezoid prism along x
  const sh = new THREE.Shape([new THREE.Vector2(-G - 1.6, -0.9), new THREE.Vector2(G + 1.6, -0.9), new THREE.Vector2(G + 0.7, -0.3), new THREE.Vector2(-G - 0.7, -0.3)]);
  const bal = new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false });
  bal.rotateY(Math.PI / 2); bal.translate(x0, 0, 0);
  return { sleepers: mergeAll(sleepers), rails: mergeAll(rails), ballast: bal };
});
function mergeAll(gs: THREE.BufferGeometry[]) {
  // tiny local merge (positions + normals only)
  let n = 0; for (const g of gs) n += (g.index ? g.index.count : g.attributes.position.count);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
  let o = 0;
  for (const g0 of gs) {
    const g = g0.index ? g0.toNonIndexed() : g0, p = g.attributes.position, q = g.attributes.normal;
    for (let i = 0; i < p.count; i++, o++) { pos.set([p.getX(i), p.getY(i), p.getZ(i)], o * 3); nor.set([q.getX(i), q.getY(i), q.getZ(i)], o * 3); }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(pos, 3)); out.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  return out;
}
const TRACK_MATS = () => memo("yama-track-mats", () => ({
  sleeper: new THREE.MeshStandardMaterial({ color: "#3e2f24", roughness: 0.95 }),
  rail: new THREE.MeshStandardMaterial({ color: "#5a5654", roughness: 0.35, metalness: 0.65 }),
  ballast: new THREE.MeshStandardMaterial({ color: "#5e5850", roughness: 1 }),
}));
export const Track: React.FC<{ x0: number; x1: number; shadows?: boolean }> = ({ x0, x1, shadows = true }) => {
  const g = trackGeo(x0, x1), M = TRACK_MATS();
  return (
    <group>
      <mesh geometry={g.ballast} material={M.ballast} receiveShadow={shadows} />
      <mesh geometry={g.sleepers} material={M.sleeper} receiveShadow={shadows} castShadow={shadows} />
      <mesh geometry={g.rails} material={M.rail} receiveShadow={shadows} castShadow={shadows} />
    </group>
  );
};
