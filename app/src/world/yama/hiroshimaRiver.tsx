// Video 03, shots 4-6 (owner: agent B): a riverside street in Hiroshima, morning of 6 August 1945.
// x runs along the river (-x = toward the station, +x = toward the shipyard), the river is at z < -3,
// the embankment path z in [-3, 0.5], the tram street z in [0.5, 8.5] (one track at z = 4.5, overhead wire), a row of
// two-storey wooden town houses (dark cedar, plaster upper floor, tiled roofs, lattice fronts) and a few concrete
// blocks from z = 9, the city's roofs beyond, the far bank across 40 m of water, hazy hills all round, and the sky.
// The blast is far across the river (BLAST_DIR), beyond the far bank's town and the hills: props `flash` (0..1: the sky
// and a second hard light from the blast direction, never pure white — the shot grade keeps it readable) and `dust`
// (0..1: brown haze after the wave).
// Static geometry is merged once per page (memo); moving parts (tram, flash, sky) are set during render.
import React, { useMemo } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { useStage } from "../../engine/context";
import { untone } from "../../engine/tone";
import { LvLights } from "../louvre/lights";
import { boxMat, xf } from "../louvre/kit";
import { Sky } from "../sky";
import { blendMood } from "../moods";
import { useCamRange } from "../util";
import { Kit, kitMeshes, memo, rng, std, hmat, V3, cedarTex, plasterTex, tileTex, stoneTex, earthTex, canvasTex, clamp01, HIRO_SUN, BLAST_DIR, HIRO_MORNING, HIRO_FLASH, HIRO_DUST } from "./hiroshimaKit";

export const RIVER = {
  edgeZ: -3, waterY: -1.65, farZ: -42, streetZ0: 0.5, streetZ1: 8.5, tramZ: 4.5, houseZ: 9, wireY: 5.0,
};
const R = RIVER;
type G = THREE.BufferGeometry;

// ---------------------------------------------------------------- houses
type HouseKits = { cedar: Kit; plaster: Kit; roof: Kit; detail: Kit };
const kits = (): HouseKits => ({ cedar: new Kit(), plaster: new Kit(), roof: new Kit(), detail: new Kit() });
/** a two-storey town house, front at z = zf facing -z (dir = -1) or +z (dir = 1, far bank), centred on x = cx */
function machiya(K: HouseKits, cx: number, w: number, zf: number, dir: -1 | 1, r: () => number, lod: 0 | 1) {
  const d = 7, s = -dir;                // s = +1: the house extends toward +z from its front
  const zc = zf + s * d / 2, tint = 0.85 + r() * 0.3;
  const ced = new THREE.Color("#ffffff").multiplyScalar(tint), pl = new THREE.Color("#fffdf6").multiplyScalar(0.9 + r() * 0.12);
  K.cedar.box("matte", [w, 3.0, d], [cx, 1.5, zc], ced);
  K.plaster.box("matte", [w - 0.1, 2.3, d - 0.8], [cx, 4.15, zc + s * 0.4], pl);
  // pent roof between the floors + main gable roof (ridge along x)
  const pitch = 0.44, half = (d - 0.8) / 2 + 0.7, rise = Math.tan(pitch) * ((d - 0.8) / 2);
  K.roof.box("matte", [w + 0.15, 0.12, 1.15], [cx, 3.22, zf - s * 0.45], "#ffffff", { rot: [s * 0.32, 0, 0] });
  const zr = zc + s * 0.4, yb = 5.3;
  for (const side of [-1, 1]) K.roof.box("matte", [w + 0.5, 0.16, half / Math.cos(pitch)], [cx, yb + rise / 2 + 0.05, zr + side * half / 2], "#ffffff", { rot: [-side * pitch, 0, 0] });
  K.detail.box("matte", [w + 0.6, 0.26, 0.34], [cx, yb + rise + 0.12, zr], "#2e3236", { r: 0.05 });          // ridge
  for (const side of [-1, 1]) K.detail.box("matte", [0.3, 0.42, 0.3], [cx + side * (w / 2 + 0.2), yb + rise + 0.2, zr], "#2e3236", { r: 0.06 }); // ridge ends
  if (lod) return;
  const fz = zf - s * 0.02;
  // ground floor front: posts, lattice (koshi), a dark door opening, sometimes a noren curtain
  const wood = "#4a3424", lat = "#5e4430";
  for (const px of [-w / 2 + 0.1, w / 2 - 0.1]) K.detail.box("matte", [0.16, 3.0, 0.16], [cx + px, 1.5, fz], wood);
  K.detail.box("matte", [w, 0.16, 0.18], [cx, 2.92, fz], wood);
  const doorX = cx + (r() - 0.5) * (w - 2.4), doorW = 1.5;
  K.detail.box("matte", [doorW, 2.2, 0.06], [doorX, 1.1, fz + s * 0.03], "#241a12");
  for (let x = cx - w / 2 + 0.3; x < cx + w / 2 - 0.3; x += 0.13) {
    if (Math.abs(x - doorX) < doorW / 2 + 0.05) continue;
    K.detail.box("matte", [0.045, 1.9, 0.05], [x, 1.25, fz - s * 0.05], lat);
  }
  K.detail.box("matte", [w - 0.3, 0.08, 0.1], [cx, 0.28, fz - s * 0.05], lat);
  K.detail.box("matte", [w - 0.3, 0.08, 0.1], [cx, 2.22, fz - s * 0.05], lat);
  if (r() < 0.55) {
    const nc = ["#2c3a5a", "#efe6d0", "#5a2a26", "#3a4a3a"][Math.floor(r() * 4)];
    for (let i = 0; i < 3; i++) K.detail.box("cloth", [doorW / 3 - 0.03, 0.75, 0.02], [doorX - doorW / 3 + i * doorW / 3, 1.85, fz - s * 0.09], nc);
  }
  // upper floor: a slatted window (mushiko) and a little rail
  const wx = cx + (r() - 0.5) * (w - 2.6);
  K.detail.box("matte", [2.0, 0.9, 0.08], [wx, 4.2, zf + s * 0.38], "#3a2a1e");
  for (let x = -0.9; x <= 0.9; x += 0.2) K.detail.box("matte", [0.08, 0.86, 0.06], [wx + x, 4.2, zf + s * 0.33], "#c9bda4");
  K.detail.box("matte", [w - 0.2, 0.08, 0.1], [cx, 3.55, zf + s * 0.34], wood);
}
/** a three-storey concrete block (offices / bank), front at z = zf */
function concrete(K: HouseKits, cx: number, w: number, zf: number, dir: -1 | 1, r: () => number, lod: 0 | 1) {
  const d = 10, s = -dir, h = 3 * 3.2 + 0.6, zc = zf + s * d / 2;
  const c = new THREE.Color(["#e3d6bc", "#d6cdb8", "#e8dfcc"][Math.floor(r() * 3)]);
  K.plaster.box("matte", [w, h, d], [cx, h / 2, zc], c);
  K.detail.box("matte", [w + 0.2, 0.35, d + 0.2], [cx, h + 0.1, zc], "#b8ad98");
  if (lod) return;
  const fz = zf - s * 0.03;
  for (let fl = 0; fl < 3; fl++) for (let x = -w / 2 + 1.2; x < w / 2 - 0.8; x += 1.8) {
    const y = 1.6 + fl * 3.2 + (fl ? 0.3 : 0);
    if (fl === 0 && Math.abs(x) < 1.6) { K.detail.box("matte", [2.2, 2.6, 0.06], [cx, 1.3, fz], "#2a241e"); continue; }
    K.detail.box("satin", [1.1, 1.6, 0.06], [cx + x, y, fz], "#3a4248");
    K.detail.box("matte", [1.25, 0.1, 0.16], [cx + x, y - 0.85, fz - s * 0.04], "#c8bca4");
    K.detail.box("matte", [0.05, 1.6, 0.08], [cx + x, y, fz - s * 0.02], "#d8d0bc");
  }
  K.detail.box("matte", [w, 0.18, 0.3], [cx, 3.2, fz - s * 0.1], "#c8bca4");
}
/** the near row (behind the street) from x0 to x1 */
function houseRow(K: HouseKits, x0: number, x1: number, zf: number, dir: -1 | 1, seed: number, lod: 0 | 1) {
  const r = rng(seed);
  for (let x = x0; x < x1;) {
    const conc = r() < 0.14, w = conc ? 9 + r() * 4 : 5 + r() * 3.5;
    (conc ? concrete : machiya)(K, x + w / 2, w - 0.15, zf + (r() - 0.5) * 0.3 * (lod ? 4 : 0), dir, r, lod);
    x += w + (r() < 0.1 ? 1.5 : 0);
  }
}
/** the city's roofs beyond the street: low houses with gable roofs, a few concrete blocks, thinning out with distance */
function cityKit(): { walls: Kit; roofs: Kit } {
  const walls = new Kit(), roofs = new Kit(), r = rng(303);
  for (let i = 0; i < 1500; i++) {
    const x = -500 + r() * 1300, z = 20 + Math.pow(r(), 1.3) * 650;
    if (z < 26 && Math.abs(x) < 200) continue;
    const big = r() < 0.06, w = big ? 10 + r() * 14 : 5 + r() * 6, d = big ? 10 + r() * 8 : 6 + r() * 4, h = big ? 8 + r() * 10 : 3.5 + r() * 2.5;
    const rot = (r() - 0.5) * 0.12;
    const cw = new THREE.Color(big ? "#d8ccb4" : ["#6a5444", "#7a6656", "#cfc4ae", "#8a7462"][Math.floor(r() * 4)]);
    walls.add("matte", new THREE.BoxGeometry(w, h, d), cw, xf([x, h / 2, z], [0, rot, 0]));
    if (!big) {
      // a gable roof: a triangular prism, ridge along the house's x, apex up, low pitch
      const rr = d * 0.62, pr = new THREE.CylinderGeometry(rr, rr, w + 0.6, 3, 1).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2).scale(1, 0.42, 1);
      const rc = new THREE.Color("#5a5e62").multiplyScalar(0.85 + r() * 0.3);
      roofs.add("matte", pr, rc, xf([x, h + rr * 0.5 * 0.42 - 0.02, z], [0, rot, 0]));
    }
  }
  // the town across the river (behind the far bank's row), toward the blast bearing
  const r2 = rng(313);
  for (let i = 0; i < 900; i++) {
    const x = -800 + r2() * 1300, z = -62 - Math.pow(r2(), 1.3) * 640;
    const big = r2() < 0.05, w = big ? 10 + r2() * 12 : 5 + r2() * 6, d = big ? 10 + r2() * 8 : 6 + r2() * 4, h = big ? 7 + r2() * 8 : 3.5 + r2() * 2.5;
    const rot = (r2() - 0.5) * 0.12;
    const cw = new THREE.Color(big ? "#d8ccb4" : ["#6a5444", "#7a6656", "#cfc4ae", "#8a7462"][Math.floor(r2() * 4)]);
    walls.add("matte", new THREE.BoxGeometry(w, h, d), cw, xf([x, h / 2, z], [0, rot, 0]));
    if (!big) {
      const rr = d * 0.62, pr = new THREE.CylinderGeometry(rr, rr, w + 0.6, 3, 1).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2).scale(1, 0.42, 1);
      roofs.add("matte", pr, new THREE.Color("#5a5e62").multiplyScalar(0.85 + r2() * 0.3), xf([x, h + rr * 0.5 * 0.42 - 0.02, z], [0, rot, 0]));
    }
  }
  return { walls, roofs };
}
/** street furniture: tram track, wire, poles, embankment kerb, pines on the path, the far-bank wall */
function streetKit(): Kit {
  const k = new Kit(), r = rng(404), X0 = -260, X1 = 260;
  // track: two rails + sleepers (sunk in the road)
  for (const dz of [-0.53, 0.53]) k.box("iron", [X1 - X0, 0.05, 0.07], [0, 0.03, R.tramZ + dz], "#6a6660");
  for (let x = X0; x < X1; x += 0.9) k.box("matte", [0.22, 0.03, 1.6], [x, 0.005, R.tramZ], "#5a4a3a");
  // overhead wire + poles with brackets
  k.rod("iron", [X0, R.wireY, R.tramZ], [X1, R.wireY, R.tramZ], 0.012, "#2a2a2a", 5);
  for (let x = X0 + 17; x < X1; x += 18) {      // ..., -9, 9, ...: clear of the walkers' stretch
    k.cyl("matte", 0.13, 0.11, 7.6, [x, 3.8, R.streetZ0 + 0.2], "#5a4632", { seg: 10 });
    k.rod("matte", [x, 5.3, R.streetZ0 + 0.2], [x, 5.3, R.tramZ], 0.03, "#3a2e22");
    k.box("matte", [0.08, 0.08, 1.6], [x, 7.0, R.streetZ0 + 0.2], "#4a3a2a");
    for (const dz of [-0.6, 0.6]) k.cyl("satin", 0.04, 0.04, 0.1, [x, 7.08, R.streetZ0 + 0.2 + dz], "#e8e4d8", { seg: 8 });
  }
  for (const dz of [-0.6, 0.6]) k.rod("iron", [X0, 7.12, R.streetZ0 + 0.2 + dz], [X1, 7.12, R.streetZ0 + 0.2 + dz], 0.01, "#222222", 4);
  // kerb along the embankment edge, low stone posts
  k.box("matte", [X1 - X0, 0.24, 0.34], [0, 0.12, R.edgeZ + 0.17], "#9a958a", { r: 0.03 });
  for (let x = X0 + 3; x < X1; x += 6) k.box("matte", [0.26, 0.6, 0.26], [x, 0.3, R.edgeZ + 0.17], "#a8a296", { r: 0.04 });
  // street gutter stones
  k.box("matte", [X1 - X0, 0.08, 0.3], [0, 0.04, R.streetZ1 + 0.15], "#8c877c");
  // pines along the path (twisted trunk, cloud-like pads), skipping the hero's stretch
  for (let x = X0 + 10; x < X1; x += 13 + r() * 6) {
    if (Math.abs(x) < 5.5) continue;
    const z = R.edgeZ + 0.9, lean = (r() - 0.5) * 0.6;
    const p0: V3 = [x, 0, z], p1: V3 = [x + lean * 0.6, 1.6, z - 0.3], p2: V3 = [x + lean * 1.4, 3.0, z - 0.8], p3: V3 = [x + lean * 2.0, 4.1, z - 1.0];
    k.rod("matte", p0, p1, 0.17, "#5a4636"); k.rod("matte", p1, p2, 0.14, "#5a4636"); k.rod("matte", p2, p3, 0.11, "#5a4636");
    const pads: V3[] = [p3, [p2[0] + 0.9, p2[1] + 0.3, p2[2] + 0.2], [p2[0] - 1.0, p2[1] - 0.2, p2[2] - 0.3], [p3[0] + 0.5, p3[1] + 0.7, p3[2]]];
    pads.forEach((p, i) => { const s = 1.1 - i * 0.12 + r() * 0.3; k.sphere("matte", 1, p, i % 2 ? "#3e5a3c" : "#355236", [s * 1.2, s * 0.42, s], 14); });
  }
  // far bank: wall top, a few trees
  k.box("matte", [800, 0.3, 0.5], [0, 0.2, R.farZ - 0.25], "#8a867c");
  for (let x = -300; x < 300; x += 9 + r() * 14) { const s = 1.6 + r() * 1.4; k.sphere("matte", 1, [x, 2.2 + r(), R.farZ - 2.5 - r() * 3], r() < 0.5 ? "#4a6a44" : "#56744a", [s, s * 0.8, s], 12); k.rod("matte", [x, 0, R.farZ - 2.5], [x, 1.8, R.farZ - 2.5], 0.12, "#5a4636"); }
  return k;
}
/** hills all round: soft low domes (fog off, painted haze), a few placed across the blast bearing so the far cloud
 *  rises from behind them */
function hillsGeo(): G {
  const r = rng(505), parts: G[] = [];
  const bearing = Math.atan2(BLAST_DIR[0], BLAST_DIR[2]);
  const hill = (a: number, dist: number, h: number, rad: number) => {
    const g = new THREE.SphereGeometry(rad, 28, 7, 0, Math.PI * 2, 0, Math.PI / 2);
    const p = g.attributes.position;
    for (let v = 0; v < p.count; v++) { const y = p.getY(v) / rad; const n = 1 + (Math.sin(p.getX(v) * 0.004 + a * 7) * 0.08 + Math.cos(p.getZ(v) * 0.005 + a * 3) * 0.08) * y; p.setXYZ(v, p.getX(v) * n, y * h, p.getZ(v) * n); }
    g.translate(Math.sin(a) * dist, -6, Math.cos(a) * dist);
    parts.push(g.toNonIndexed());
  };
  for (let i = 0; i < 22; i++) hill((i / 22) * Math.PI * 2 + r() * 0.2, 2000 + r() * 900, 90 + r() * 170, 500 + r() * 500);
  for (const [da, dist, h, rad] of [[-0.09, 2350, 150, 700], [0.07, 2500, 190, 650], [0.2, 2250, 120, 520]]) hill(bearing + da, dist, h, rad);
  const out = new THREE.BufferGeometry();
  const merged = parts.map((g) => g.attributes.position.array as Float32Array);
  const n = merged.reduce((s, a) => s + a.length, 0), pos = new Float32Array(n);
  let o = 0; for (const a of merged) { pos.set(a, o); o += a.length; }
  out.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  out.computeVertexNormals();
  return out;
}

const riverGeos = () => memo("hiro-river-geos", () => {
  const K = kits();
  houseRow(K, -230, 230, R.houseZ, -1, 11, 0);
  houseRow(K, -300, 300, R.farZ - 5, 1, 12, 1);
  houseRow(K, -260, 260, R.houseZ + 14, -1, 13, 1);
  const city = cityKit();
  K.plaster.merge(city.walls); K.roof.merge(city.roofs);
  return { cedar: K.cedar.build().matte!, plaster: K.plaster.build().matte!, roof: K.roof.build().matte!, detail: K.detail.build(), street: streetKit().build(), hills: hillsGeo() };
});

// ---------------------------------------------------------------- water
const rippleTex = () => canvasTex("hiro-ripple-n", 256, 256, (g, W, H) => {
  const img = g.createImageData(W, H), hgt = (x: number, y: number) => Math.sin((x / W) * Math.PI * 8 + Math.sin((y / H) * Math.PI * 6) * 1.5) * 0.5 + Math.sin((y / H) * Math.PI * 14 + (x / W) * Math.PI * 4) * 0.35 + Math.sin(((x + y) / W) * Math.PI * 10) * 0.2;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const dx = hgt(x + 1, y) - hgt(x - 1, y), dy = hgt(x, y + 1) - hgt(x, y - 1);
    const n = new THREE.Vector3(-dx * 2.2, -dy * 2.2, 1).normalize(), k = (y * W + x) * 4;
    img.data[k] = (n.x * 0.5 + 0.5) * 255; img.data[k + 1] = (n.y * 0.5 + 0.5) * 255; img.data[k + 2] = (n.z * 0.5 + 0.5) * 255; img.data[k + 3] = 255;
  }
  g.putImageData(img, 0, 0);
}, { srgb: false });
const skyEnvTex = () => memo("hiro-sky-env", () => {
  const cv = document.createElement("canvas"); cv.width = 256; cv.height = 128;
  const g = cv.getContext("2d")!, gr = g.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, "#8fb8e0"); gr.addColorStop(0.48, "#eae6da"); gr.addColorStop(0.52, "#8a8070"); gr.addColorStop(1, "#4a4438");
  g.fillStyle = gr; g.fillRect(0, 0, 256, 128);
  const t = new THREE.CanvasTexture(cv); t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
});
const Water: React.FC<{ f: number; flash?: number }> = ({ f, flash = 0 }) => {
  const mat = useMemo(() => {
    const n = rippleTex().clone(); n.needsUpdate = true; n.wrapS = n.wrapT = THREE.RepeatWrapping; n.repeat.set(60, 4);
    return new THREE.MeshStandardMaterial({ color: "#2e5258", roughness: 0.12, metalness: 0.1, envMap: skyEnvTex(), envMapIntensity: 0.85, normalMap: n, normalScale: new THREE.Vector2(0.35, 0.35) });
  }, []);
  (mat.normalMap as THREE.Texture).offset.set(f * 0.0008, f * 0.0016);
  mat.roughness = 0.12 + 0.6 * clamp01(flash); mat.envMapIntensity = 0.85 - 0.3 * clamp01(flash);   // the flash's glint spreads into a soft sheen instead of a hot spot
  return <mesh material={mat} position={[0, R.waterY, (R.edgeZ + R.farZ) / 2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[1400, R.edgeZ - R.farZ + 0.6]} /></mesh>;
};

// ---------------------------------------------------------------- the tram (our own design: two-tone wooden-era car)
export const TRAM = { len: 9.6, wid: 2.25 };
const tramGeos = () => memo("hiro-tram", () => {
  const k = new Kit(), L = TRAM.len, Wd = TRAM.wid, y0 = 0.75, green = "#34503f", cream = "#e8dcbc", dark = "#2a2420";
  k.box("satin", [L, 0.95, Wd], [0, y0 + 0.48, 0], green, { r: 0.08 });
  k.box("satin", [L, 1.05, Wd - 0.04], [0, y0 + 1.48, 0], cream, { r: 0.06 });
  k.box("satin", [L - 0.2, 0.12, Wd + 0.02], [0, y0 + 0.97, 0], "#2a3a30", { r: 0.03 });
  k.add("satin", new THREE.CylinderGeometry(Wd * 0.56, Wd * 0.56, L - 0.3, 20, 1, false, -Math.PI / 2 + 0.5, Math.PI - 1.0), "#5a5a56", new THREE.Matrix4().compose(new THREE.Vector3(0, y0 + 1.7, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2)), new THREE.Vector3(1, 1, 1)));
  for (const s of [-1, 1]) {
    for (let i = 0; i < 8; i++) {
      const x = -L / 2 + 0.85 + i * ((L - 1.7) / 7);
      k.box("satin", [0.8, 0.7, 0.04], [x, y0 + 1.55, s * (Wd / 2 + 0.005)], "#2c343a");
      k.box("matte", [0.86, 0.05, 0.06], [x, y0 + 1.18, s * (Wd / 2 + 0.01)], cream);
    }
    k.box("satin", [0.08, 0.95, Wd * 0.3], [s * (L / 2 + 0.02), y0 + 1.55, 0], cream);
    for (const dz of [-0.7, 0, 0.7]) k.box("satin", [0.04, 0.72, 0.6], [s * (L / 2 + 0.03), y0 + 1.6, dz], "#2c343a");
    k.box("satin", [0.3, 0.12, Wd], [s * (L / 2 + 0.1), y0 + 0.2, 0], dark);                                    // fender
    k.sphere("satin", 0.13, [s * (L / 2 + 0.06), y0 + 0.8, 0], "#e8d8a0");                                     // headlamp
    k.box("matte", [1.5, 0.55, Wd - 0.4], [s * (L / 2 - 1.6), y0 - 0.35, 0], dark, { r: 0.05 });                 // bogies
    for (const dz of [-0.6, 0.6]) for (const dx of [-0.45, 0.45]) k.cyl("iron", 0.36, 0.36, 0.1, [s * (L / 2 - 1.6) + dx, 0.36, dz], "#3a3632", { rot: [Math.PI / 2, 0, 0], seg: 16 });
  }
  // trolley pole up to the wire + its base
  k.box("matte", [0.6, 0.15, 0.5], [-L / 4, y0 + 2.3, 0], dark);
  k.rod("iron", [-L / 4, y0 + 2.35, 0], [-L / 4 - 2.6, RIVER.wireY - 0.02, 0], 0.035, "#2a2a2a", 6);
  k.cyl("iron", 0.06, 0.06, 0.12, [-L / 4 - 2.6, RIVER.wireY - 0.03, 0], "#2a2a2a", { rot: [Math.PI / 2, 0, 0] });
  return k.build();
});
/** the tram on the track, its centre at x (faces -x when it drives toward -x: pole trails behind) */
export const Tram: React.FC<{ x: number; dir?: -1 | 1 }> = ({ x, dir = -1 }) => {
  const meshes = useMemo(() => kitMeshes(tramGeos(), "warm"), []);
  return <group position={[x, 0, R.tramZ]} rotation={[0, dir < 0 ? 0 : Math.PI, 0]}>{meshes.map((m, i) => <primitive key={i} object={m} />)}</group>;
};

// ---------------------------------------------------------------- the street world
export type HiroRiverProps = {
  f: number;
  tramX?: number | null;       // tram centre (null = no tram)
  flash?: number;              // 0..1
  dust?: number;               // 0..1
  shadowTarget: V3; shadowSize?: number;
  sun?: number;
};
/** the second hard light: from the blast direction (shadows) */
const FlashLight: React.FC<{ I: number; target: V3; size: number }> = ({ I, target, size }) => {
  const l = useMemo(() => {
    const d = new THREE.DirectionalLight("#fff4e4");
    d.shadow.mapSize.set(2048, 2048); d.shadow.bias = -0.0003; d.shadow.radius = 1.5;
    return d;
  }, []);
  const D = 80;
  l.intensity = I; l.castShadow = I > 0.05;
  l.position.set(target[0] + BLAST_DIR[0] * D, target[1] + BLAST_DIR[1] * D, target[2] + BLAST_DIR[2] * D);
  l.target.position.set(...target); l.target.updateMatrixWorld();
  const sc = l.shadow.camera;
  if (sc.right !== size) { sc.left = -size; sc.right = size; sc.top = size; sc.bottom = -size; sc.near = 1; sc.far = 2 * D; sc.updateProjectionMatrix(); }
  l.shadow.normalBias = (2 * size) / 2048 * 1.5;
  return <><primitive object={l} dispose={null} /><primitive object={l.target} dispose={null} /></>;
};
/** a soft glare where the flash is, far behind the city (additive, blooms) */
const Glare: React.FC<{ k: number }> = ({ k }) => {
  const st = useStage();
  const mat = useMemo(() => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { uK: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uK; varying vec2 vUv; void main(){ float d = length(vUv - 0.5) * 2.0; float a = exp(-d * d * 7.0) * 1.6 + exp(-d * 2.6) * 0.5; gl_FragColor = vec4(vec3(1.0, 0.93, 0.8) * a * uK, 1.0); }`,
  }), []);
  mat.uniforms.uK.value = k;
  const D = 1400, p = st.cam.pos;
  const at: V3 = [p[0] + BLAST_DIR[0] * D, p[1] + BLAST_DIR[1] * D, p[2] + BLAST_DIR[2] * D];
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(...p), new THREE.Vector3(...at), new THREE.Vector3(0, 1, 0))   /* +z (the plane's front) toward the camera */);
  return k > 0.001 ? <mesh material={mat} position={at} quaternion={q} renderOrder={-4}><planeGeometry args={[1500, 1500]} /></mesh> : null;
};

export const HiroRiver: React.FC<HiroRiverProps> = ({ f, tramX = null, flash = 0, dust = 0, shadowTarget, shadowSize = 12, sun = 1 }) => {
  useCamRange(0.08, 4000);
  const { scene } = useThree();
  void scene;
  const g = riverGeos();
  const mats = useMemo(() => ({
    cedar: boxMat(cedarTex(), { scale: 0.6, rough: 0.85, vcol: true, bump: 0.3 }),
    plaster: boxMat(plasterTex(), { scale: 0.35, rough: 0.95, vcol: true }),
    roof: boxMat(tileTex(), { scale: 1.6, rough: 0.6, vcol: true, bump: 0.6, env: "cool", envI: 0.25 }),
    earth: boxMat(earthTex(), { scale: 0.35, rough: 0.96, bump: 0.4 }),
    road: boxMat(earthTex(), { scale: 0.3, rough: 0.96, bump: 0.3, color: "#c8b8a0" }),
    stone: boxMat(stoneTex(), { scale: 0.55, scaleV: 1.1, rough: 0.9, bump: 0.5 }),
    hills: new THREE.MeshLambertMaterial({ color: "#8fa0a2", fog: false }),
  }), []);
  const meshes = useMemo(() => {
    const mk = (geo: G, m: THREE.Material, sh = true) => { const o = new THREE.Mesh(geo, m); o.castShadow = sh; o.receiveShadow = true; o.frustumCulled = false; return o; };
    return [mk(g.cedar, mats.cedar), mk(g.plaster, mats.plaster), mk(g.roof, mats.roof), ...kitMeshes(g.detail, "warm"), ...kitMeshes(g.street, "warm"), mk(g.hills, mats.hills, false)];
  }, [g, mats]);
  // the mood: morning -> flash (sky, fill) and -> dust (haze)
  let mood = blendMood(HIRO_MORNING, HIRO_FLASH, clamp01(flash) * 0.92);
  mood = blendMood(mood, HIRO_DUST, clamp01(dust));
  mats.hills.color.copy(untone(mood.fog)).lerp(new THREE.Color("#7f949c"), 0.45 * (1 - dust));
  return (
    <>
      <LvLights sun={{ dir: HIRO_SUN, col: mood.sunCol, I: mood.sunI * sun * (1 - 0.7 * clamp01(flash)), target: shadowTarget, size: shadowSize, map: 2048 }}
        hemi={{ sky: mood.hemiSky, ground: mood.hemiGround, I: mood.hemiI }} bg={mood.horizon} fog={[mood.fog, mood.fogNear, mood.fogFar]} />
      <FlashLight I={11 * clamp01(flash)} target={shadowTarget} size={shadowSize} />
      <Sky mood={mood} />
      <Glare k={clamp01(flash) * 1.1} />
      {meshes.map((m, i) => <primitive key={i} object={m} />)}
      {/* ground: the embankment path, the street, the walls down to the water, the far bank */}
      <mesh material={mats.earth} position={[0, 0, (R.edgeZ + R.streetZ0) / 2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[600, R.streetZ0 - R.edgeZ]} /></mesh>
      <mesh material={mats.road} position={[0, 0.001, (R.streetZ0 + R.houseZ + 0.5) / 2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[600, R.houseZ + 0.5 - R.streetZ0]} /></mesh>
      <mesh material={mats.road} position={[0, -0.01, 400]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[2400, 800]} /></mesh>
      <mesh material={mats.stone} position={[0, (R.waterY - 0.3) / 2, R.edgeZ - 0.15]} receiveShadow><boxGeometry args={[600, -R.waterY + 0.3, 0.3]} /></mesh>
      <mesh material={mats.stone} position={[0, (R.waterY - 0.3) / 2 + 0.1, R.farZ + 0.15]} receiveShadow><boxGeometry args={[800, -R.waterY + 0.5, 0.3]} /></mesh>
      <mesh material={mats.road} position={[0, 0.05, R.farZ - 400]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[2400, 800]} /></mesh>
      <Water f={f} flash={flash} />
      {tramX !== null ? <Tram x={tramX} /> : null}
    </>
  );
};
export { std, hmat };
