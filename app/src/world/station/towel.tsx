// The wet towel of shot 5a: <towelLumpGeo> — bunched and dripping in the basin / in his hand; <TowelCap> — the towel
// slapped over his campaign hat, draped like a cloth over a round table: it follows the hat's crown, tents down to the
// brim edge and hangs past it (corners longest). Head-local (head centre at the origin, head radii as in parts.ts,
// scaled by the head shape like the hat), always ~2 cm OUTSIDE the hat (no intersections, no coplanar faces).
import React, { useMemo } from "react";
import * as THREE from "three";
import { canvasTex, memo, rng, clamp, lerp } from "./kit";
import { lumpGeo } from "../foliage";
import { slim } from "../util";

const towelTex = () => canvasTex("st-towel", 256, 256, (g, W, H) => {
  g.fillStyle = "#f2efe6"; g.fillRect(0, 0, W, H);
  for (const y of [0.1, 0.88]) { g.fillStyle = "#3f78b0"; g.fillRect(0, y * H, W, H * 0.02); }
  const r = rng(17);
  for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(${r() < 0.5 ? "190,186,176" : "255,255,255"},0.35)`; g.fillRect(r() * W, r() * H, 1, 2); }
}, { wrap: false });
export const towelMat = () => memo("st-towel-mat", () => new THREE.MeshStandardMaterial({ map: towelTex(), roughness: 0.95, side: THREE.DoubleSide, color: "#ffffff" }));

/** a bunched wet towel (~0.22 m), base at the origin */
export const towelLumpGeo = () => memo("st-towel-lump", () => {
  const gs: THREE.BufferGeometry[] = [];
  const r = rng(9);
  for (let i = 0; i < 5; i++) {
    const g = lumpGeo(40 + i, { lump: 0.35, seg: [12, 8], colour: new THREE.Color("#dfe4e8"), under: 0.35 });
    const s = 0.05 + r() * 0.025;
    g.scale(s * 1.3, s * 0.8, s).translate((r() - 0.5) * 0.09, s * 0.6 + r() * 0.03, (r() - 0.5) * 0.07);
    gs.push(slim(g));
  }
  const g = new THREE.BufferGeometry();
  const merged = gs.reduce((acc, x) => acc.concat(Array.from(x.attributes.position.array as Float32Array)), [] as number[]);
  g.setAttribute("position", new THREE.Float32BufferAttribute(merged, 3));
  g.computeVertexNormals();
  return g;
});
export const lumpMat = () => memo("st-towel-lump-mat", () => new THREE.MeshStandardMaterial({ color: "#f4f2ea", roughness: 0.9 }));

// the hat's outer envelope (parts.ts campaignCrown profile, undented, in metres for headR 0.32)
const R0 = 0.32;
const CROWN: [number, number][] = [[0.875, 0.5], [0.88, 0.7], [0.86, 0.95], [0.79, 1.2], [0.62, 1.42], [0.36, 1.57], [0.13, 1.64], [0, 1.66]];
function crownY(r: number) {
  const q = r / R0;
  if (q > 0.88) return -Infinity;
  for (let i = CROWN.length - 1; i > 0; i--) {
    const [r1, y1] = CROWN[i], [r0, y0] = CROWN[i - 1];
    if (q >= r1 && q <= Math.max(r0, r1 + 1e-6)) return (y1 + ((q - r1) / Math.max(1e-6, r0 - r1)) * (y0 - y1)) * R0;
  }
  return 0.5 * R0;
}
const BRIM = 1.52 * R0, BRIM_Y = 0.52 * R0;
/** the towel surface height over the hat at radius r (crown, then a tent to the brim edge), + margin */
function envelope(r: number) {
  // wet: it clings to the crown, then drops in a short sag from the crown's shoulder to the brim edge
  const c = crownY(Math.min(r, 0.27));
  if (r <= 0.27) return c + 0.022;
  const u = (r - 0.27) / (BRIM - 0.27);
  return lerp(crownY(0.27) + 0.022, BRIM_Y + 0.02, u) - 0.035 * Math.sin(Math.PI * u);
}

/** the draped towel (0.95 x 0.62 m: it covers the crown, the four corners hang over the brim at the sides), head-local; `settle` 0..1 (0 = just landing, puffed; 1 = clinging, wet) */
export const towelCapGeo = () => memo("st-towel-cap", () => {
  const NU = 48, NV = 34, Wd = 0.95, Dp = 0.62, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const r = rng(3);
  const wob = Array.from({ length: 8 }, () => r() * 6.28);
  for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) {
    const u = i / NU - 0.5, v = j / NV - 0.5;
    // laid out on the plane: the towel's long side across the hat (x), turned a little
    let x = u * Wd, z = v * Dp;
    const a = 0.0; [x, z] = [x * Math.cos(a) - z * Math.sin(a), x * Math.sin(a) + z * Math.cos(a)];
    // follow the hat while r <= BRIM (geodesic-ish: keep the plane radius), then hang
    const rp = Math.hypot(x, z), ang = Math.atan2(z, x);
    let px: number, py: number, pz: number;
    if (rp <= BRIM) { px = x; pz = z; py = envelope(rp); }
    else {
      const d = rp - BRIM, out = BRIM + 0.03 + 0.04 * Math.min(1, d / 0.1);
      px = Math.cos(ang) * out; pz = Math.sin(ang) * out; py = envelope(BRIM) - d * 1.3;
    }
    // soft folds
    py += 0.012 * Math.sin(ang * 5 + wob[0]) * clamp(rp / 0.3) + 0.008 * Math.sin(ang * 9 + wob[1]);
    pos.push(px, py, pz); uv.push(i / NU, j / NV);
  }
  for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const a = j * (NU + 1) + i, b = a + 1, c = a + NU + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
});

/** the towel on the hat, in HEAD-BONE space: centre offset + head-shape scale like the hat. `land` 0..1: it slaps
 *  down (scaled from a bunch above the crown to the full drape) */
export const TowelCap: React.FC<{ headC: number; hs: [number, number, number]; land: number }> = ({ headC, hs, land }) => {
  const g = towelCapGeo();
  const k = clamp(land);
  const s = 0.35 + 0.65 * k;
  const mat = useMemo(() => towelMat(), []);
  if (k <= 0) return null;
  return (
    <group position={[0, headC, 0]} scale={hs}>
      <group position={[0, (1 - k) * 0.25, 0]} scale={[s, 0.6 + 0.4 * k, s]}>
        <mesh geometry={g} material={mat} castShadow receiveShadow />
      </group>
    </group>
  );
};
