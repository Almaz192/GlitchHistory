// GH04 agent B props: the burned hole in his boot (a decal in foot space, for <Person attach>), the fishing rod with
// its line, and a brook trout (hanging on the line, or held in a bear's mouth). Geometry / textures built once per
// page; transforms computed during render.
import React, { useMemo } from "react";
import * as THREE from "three";
import { canvasTex } from "../louvre/kit";
import { memo, rng, V3 } from "./kit";

// ---------------------------------------------------------------- boot hole
/** the jagged outline of the burned hole (radius per angle, px in a 128 canvas): irregular, with torn notches */
const HOLE_R = (() => {
  const r = rng(23), n = 72, raw: number[] = [];
  for (let i = 0; i < n; i++) raw.push(0.78 + 0.34 * r() + (r() < 0.16 ? 0.32 * r() : 0) - (r() < 0.1 ? 0.22 : 0));
  return raw.map((v, i) => 0.6 * v + 0.2 * raw[(i + 1) % n] + 0.2 * raw[(i + n - 1) % n]);
})();
const holePath = (g: CanvasRenderingContext2D, cx: number, cy: number, R: number, jag = 1) => {
  g.beginPath();
  HOLE_R.forEach((v, i) => { const a = (i / HOLE_R.length) * Math.PI * 2, rr = R * (1 + (v - 1) * jag) * (1 + 0.12 * Math.sin(a * 2 + 0.7)); const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr; if (i) g.lineTo(x, y); else g.moveTo(x, y); });
  g.closePath();
};
const holeTex = () => canvasTex("lk-boothole3", 128, 128, (g, W, H) => {
  const cx = W / 2, cy = H / 2;
  // a wide charred ring (black-brown, fading out over the leather), the torn hole, the dark grey sock inside it
  const gr = g.createRadialGradient(cx, cy, 18, cx, cy, 63);
  gr.addColorStop(0, "rgba(14,10,8,1)"); gr.addColorStop(0.45, "rgba(22,15,11,0.92)"); gr.addColorStop(0.75, "rgba(40,26,17,0.55)"); gr.addColorStop(1, "rgba(50,32,20,0)");
  g.fillStyle = gr; holePath(g, cx, cy, 62, 0.5); g.fill();
  g.fillStyle = "rgba(8,6,5,1)"; holePath(g, cx, cy, 33); g.fill();
  g.save(); holePath(g, cx, cy, 28); g.clip();
  const sg = g.createRadialGradient(cx - 3, cy - 4, 2, cx, cy, 30);
  sg.addColorStop(0, "#5e5a54"); sg.addColorStop(0.6, "#44413c"); sg.addColorStop(1, "#1a1816");
  g.fillStyle = sg; g.fillRect(0, 0, W, H);
  g.restore();
}, { wrap: false });
/** the ember rim (additive glow, faded by the strike's afterglow) */
const emberTex = () => canvasTex("lk-boothole-ember", 128, 128, (g, W, H) => {
  const cx = W / 2, cy = H / 2;
  g.lineJoin = "round";
  g.strokeStyle = "rgba(255,120,40,0.55)"; g.lineWidth = 9; holePath(g, cx, cy, 31); g.stroke();
  g.strokeStyle = "rgba(255,190,90,1)"; g.lineWidth = 3; holePath(g, cx, cy, 30); g.stroke();
}, { wrap: false });
const holeMats = () => memo("lk-hole-mats", () => ({
  hole: new THREE.MeshStandardMaterial({ map: holeTex(), transparent: true, roughness: 0.95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }),
  ember: new THREE.MeshBasicMaterial({ map: emberTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }),
}));
/** the burned hole on the front-top corner of the toe cap; `k` 0..1 grows it in (the strike), `ember` 0..1 the glowing
 *  rim. Mount in foot space (<group matrix={M.ftR}>). The decal is a strip of cylinder wrapped round the boot's rounded
 *  toe edge (Person.tsx boots: rbox 0.205 long, 0.1 high, corner radius 0.048, centred at y -0.01 / z 0.035). */
const TOE_EDGE = { y: -0.008, z: 0.0895, r: 0.0492 };
const holeGeo = (k: number) => {
  const q = Math.round(k * 10) / 10;
  return memo(`lk-hole-geo-${q}`, () => {
    const s = 0.11 * (0.35 + 0.65 * q), th = s / TOE_EDGE.r;
    const g = new THREE.CylinderGeometry(TOE_EDGE.r, TOE_EDGE.r, s, 12, 1, true, Math.PI / 4 - th / 2, th);
    g.rotateZ(Math.PI / 2);                       // axis along x; theta 0 -> +z (front), pi/2 -> +y (top)
    g.translate(0, TOE_EDGE.y, TOE_EDGE.z);
    return g;
  });
};
export const BootHole: React.FC<{ k: number; ember?: number }> = ({ k, ember = 0 }) => {
  if (k <= 0.001) return null;
  const M = holeMats();
  M.ember.opacity = Math.min(1, ember * 1.2);
  return (<>
    <mesh geometry={holeGeo(k)} material={M.hole} renderOrder={3} />
    {ember > 0.01 && <mesh geometry={holeGeo(k)} material={M.ember} renderOrder={4} />}
  </>);
};

// ---------------------------------------------------------------- fishing rod + line
const rodMats = () => memo("lk-rod-mats", () => ({
  rod: new THREE.MeshStandardMaterial({ color: "#c8a868", roughness: 0.45 }),
  grip: new THREE.MeshStandardMaterial({ color: "#6a4a30", roughness: 0.8 }),
  reel: new THREE.MeshStandardMaterial({ color: "#3a3a3e", roughness: 0.4, metalness: 0.6 }),
  line: new THREE.MeshStandardMaterial({ color: "#e8e4da", roughness: 0.6, emissive: "#40403c", emissiveIntensity: 0.4 }),
}));
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Quaternion(), _y = new THREE.Vector3(0, 1, 0);
const along = (a: V3, b: V3) => {
  _a.set(...a); _b.set(...b);
  const L = _a.distanceTo(_b);
  _q.setFromUnitVectors(_y, _b.clone().sub(_a).normalize());
  return { pos: _a.clone().lerp(_b, 0.5).toArray() as V3, quat: _q.clone(), L };
};
/** rod from the right hand through the left hand, `len` m long, bending a little toward the tip (`bend` m of droop);
 *  returns its tip (world) through `onTip` for the line. Line: from the tip to `hook` (world), a slight sag. */
/** the rod's points (butt -> tip), 7 points */
export function rodPoints(handR: V3, handL: V3, len = 2.1, bend = 0.12): V3[] {
  const d = new THREE.Vector3(...handL).sub(new THREE.Vector3(...handR)).normalize();
  const butt = new THREE.Vector3(...handR).addScaledVector(d, -0.28);
  const pts: V3[] = [];
  for (let i = 0; i <= 6; i++) { const t = i / 6; const p = butt.clone().addScaledVector(d, (len + 0.28) * t); p.y -= bend * t * t; pts.push(p.toArray() as V3); }
  return pts;
}
export const FishingRod: React.FC<{ handR: V3; handL: V3; len?: number; bend?: number; hook: V3 | null }> = ({ handR, handL, len = 2.1, bend = 0.12, hook }) => {
  const M = rodMats();
  const d = new THREE.Vector3(...handL).sub(new THREE.Vector3(...handR)).normalize();
  const butt = new THREE.Vector3(...handR).addScaledVector(d, -0.28);
  const pts = rodPoints(handR, handL, len, bend);
  const tip = pts[6];
  const segs = pts.slice(1).map((p, i) => ({ ...along(pts[i], p), r0: 0.012 * (1 - (i / 6) * 0.75), r1: 0.012 * (1 - ((i + 1) / 6) * 0.75) }));
  const grip = along(butt.toArray() as V3, new THREE.Vector3(...handR).addScaledVector(d, 0.1).toArray() as V3);
  const reelAt = new THREE.Vector3(...handR).addScaledVector(d, -0.08).add(new THREE.Vector3(0, -0.05, 0));
  // line: 8 segments with a small sag
  const lp: V3[] = [];
  const end = hook ?? [tip[0], tip[1] - 0.3, tip[2]] as V3;   // no hook: a short loose end of line
  for (let i = 0; i <= 8; i++) { const t = i / 8; const p = new THREE.Vector3(...tip).lerp(new THREE.Vector3(...end), t); p.y -= 0.04 * Math.sin(Math.PI * t); lp.push(p.toArray() as V3); }
  const lines = lp.slice(1).map((p, i) => along(lp[i], p));
  return (
    <group>
      {segs.map((s, i) => <mesh key={i} position={s.pos} quaternion={s.quat} material={M.rod} castShadow><cylinderGeometry args={[s.r1, s.r0, s.L, 8]} /></mesh>)}
      <mesh position={grip.pos} quaternion={grip.quat} material={M.grip} castShadow><cylinderGeometry args={[0.02, 0.022, grip.L, 10]} /></mesh>
      <mesh position={reelAt.toArray() as V3} quaternion={along(handR, handL).quat} material={M.reel} castShadow><cylinderGeometry args={[0.035, 0.035, 0.03, 16]} /></mesh>
      {lines.map((s, i) => <mesh key={`l${i}`} position={s.pos} quaternion={s.quat} material={M.line}><cylinderGeometry args={[0.0028, 0.0028, s.L, 5]} /></mesh>)}
    </group>
  );
};

// ---------------------------------------------------------------- trout
/** brook trout ~0.3 m: local +y = head (it hangs head-up from the hook at the origin), belly toward +z */
const TROUT_PAL = { brook: ["#5a6a3a", "#a8a070", "#f0c8a0", "#d87860", "#f4e0a0"], bright: ["#7c8c96", "#e2e4e6", "#fff0ec", "#ff8a92", "#ffffff"] };
const troutGeo = (pal: keyof typeof TROUT_PAL = "brook") => memo(`lk-trout-${pal}`, () => {
  const body = new THREE.SphereGeometry(1, 20, 14);
  const P = TROUT_PAL[pal];
  const p = body.attributes.position, c = new Float32Array(p.count * 3), back = new THREE.Color(P[0]), side = new THREE.Color(P[1]), belly = new THREE.Color(P[2]), band = new THREE.Color(P[3]);
  const r = rng(3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    // elongate along y (length), flatten sideways (x), taper toward the tail (-y)
    const t = (y + 1) / 2, taper = 0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, t * 0.95 + 0.08));
    p.setXYZ(i, x * 0.032 * taper, y * 0.15, z * 0.05 * taper);
    const col = z < -0.2 ? back.clone().lerp(side, (z + 1) / 0.8) : z > 0.45 ? side.clone().lerp(belly, (z - 0.45) / 0.55) : side.clone();
    if (Math.abs(z - 0.15) < 0.16) col.lerp(band, 0.6);
    if (r() < 0.12 && z < 0.3) col.lerp(new THREE.Color(P[4]), 0.7);
    c.set([col.r, col.g, col.b], i * 3);
  }
  body.setAttribute("color", new THREE.BufferAttribute(c, 3));
  body.translate(0, -0.15, 0);
  body.computeVertexNormals();
  return body;
});
const finGeo = () => memo("lk-trout-fin", () => {
  const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(-0.05, -0.07); s.quadraticCurveTo(0, -0.05, 0.05, -0.07); s.lineTo(0, 0);
  const g = new THREE.ShapeGeometry(s); g.rotateY(Math.PI / 2); return g;
});
const fishMats = () => memo("lk-fish-mats", () => ({
  body: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35 }),
  bright: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0.15, emissive: "#3a2a2c", emissiveIntensity: 1 }),
  fin: new THREE.MeshStandardMaterial({ color: "#8a7a50", roughness: 0.6, side: THREE.DoubleSide }),
  eye: new THREE.MeshStandardMaterial({ color: "#151515", roughness: 0.2 }),
}));
/** the trout; `wiggle` 0..1 animates the tail (uses `t` seconds) */
/** `bright`: a silver-pink fish that reads against a black bear (9b) */
export const Trout: React.FC<{ position: V3; quaternion?: THREE.Quaternion; rotation?: V3; t: number; wiggle?: number; scale?: number; bright?: boolean }> = ({ position, quaternion, rotation, t, wiggle = 0.5, scale = 1, bright = false }) => {
  const M = fishMats();
  const sway = Math.sin(t * 9) * 0.35 * wiggle;
  const g = useMemo(() => troutGeo(bright ? "bright" : "brook"), [bright]);
  return (
    <group position={position} quaternion={quaternion} rotation={quaternion ? undefined : rotation} scale={scale}>
      <group rotation={[0, sway * 0.4, 0]}>
        <mesh geometry={g} material={bright ? M.bright : M.body} castShadow />
        <mesh geometry={finGeo()} material={M.fin} position={[0, -0.29, 0]} rotation={[0, sway, 0]} />
        <mesh geometry={finGeo()} material={M.fin} position={[0, -0.16, -0.045]} rotation={[Math.PI * 0.82, 0, 0]} scale={0.55} />
        {[-1, 1].map((s) => <mesh key={s} material={M.eye} position={[s * 0.022, -0.03, 0.012]}><sphereGeometry args={[0.007, 8, 6]} /></mesh>)}
      </group>
    </group>
  );
};
