// Florence, December 1913: a small hotel room on the third floor (pale ochre plaster, terracotta floor tiles, wooden
// ceiling beams), a tall south window with open green shutters onto a sea of terracotta roofs and a generic ribbed dome
// against the low winter sun; a bed where the painting lies wrapped in red silk, the open trunk it travelled in, a
// panelled door that gets knocked (light under the door, the shadows of two pairs of feet).
//   <HotelRoom silk knock feet/>   silk 0..1 unwraps (peels the cloth off to the side); knock -1..1 shakes the door
//                                  (use kit knockAt(f, hits)); feet 0..1 shows the feet under the door
//   HOTEL                          anchor points: window, bed, painting, door (room floor = y 0, street = y -9.5)
import React, { useMemo } from "react";
import * as THREE from "three";
import { useStage } from "../../engine/context";
import { WorldLights } from "../lights";
import { MoodArg, moodOf } from "../moods";
import { Clouds, CloudSpec, Sky } from "../sky";
import { clamp, fbm, lerp, memo, rng, setClock, smooth, useCamRange } from "../util";
import { blockTexture, Geo, JM, JMOODS, paintTex, plasterTexture, texMat, TGeo, useMonaLisa, V3, woodTexture } from "./kit";

export const HOTEL = {
  hx: 2.3, hz: 2.0, h: 3.6, street: -7.8,
  window: { x0: -0.05, x1: 1.25, y0: 0.55, y1: 3.05 },           // hole in the south wall (z = +hz)
  windowCentre: [0.6, 1.8, 2.15] as V3,
  bed: { x: 0.45, z: -1.0, w: 1.45, l: 2.0, top: 0.64 },          // centre of the mattress, headboard at z = -hz
  painting: [0.45, 0.7, -0.85] as V3,                             // centre of the painted face (lying flat, top toward -z)
  door: { z: -0.7, w: 0.92, h: 2.2 },                             // in the west wall (x = -hx), opens into the room
  dome: [-70, -7.8, 300] as V3,
};
const PW = 0.53, PH = 0.77, PT = 0.035;   // the panel (77 x 53 cm)

// ================================================================ materials
const FM = () => memo("jflo-mats", () => ({
  plaster: texMat(plasterTexture("jf-plaster", "#e2c99a", 0.07, 41)),
  dado: texMat(plasterTexture("jf-dado", "#b98d5e", 0.06, 42)),
  ceil: texMat(woodTexture("jf-ceil", ["#8a6440", "#7c5838", "#946c46"], 10, 7)),
  floor: texMat(blockTexture("jf-cotto", { cols: 4, rows: 4, mortar: "#8a5a40", pal: ["#b8643e", "#c0704a", "#a85a38", "#c47a52"], gap: 0.05, noise: 0.07, stagger: false, seed: 6 }), { roughness: 0.75 }),
  facade: texMat(plasterTexture("jf-facade", "#e0c290", 0.08, 43)),
}));

// ================================================================ room + building
const roomGeo = () => memo("jflo-room", () => {
  const H = HOTEL, { hx, hz, h } = H, W = H.window, D = H.door, DADO = 1.0;
  const plaster = new TGeo(1.5), dado = new TGeo(1.5), floor = new TGeo(1.0), ceil = new TGeo(1.6), facade = new TGeo(2.0);
  const wall = (x0: number, x1: number, y0: number, y1: number, z: number, axis: "x" | "z", target?: TGeo) => {
    if (x1 - x0 < 1e-3 || y1 - y0 < 1e-3) return;
    const t = target ?? (y1 <= DADO + 1e-3 ? dado : plaster);
    if (axis === "x") t.box(x1 - x0, y1 - y0, 0.3, [(x0 + x1) / 2, (y0 + y1) / 2, z]);
    else t.box(0.3, y1 - y0, x1 - x0, [z, (y0 + y1) / 2, (x0 + x1) / 2]);
  };
  const split = (x0: number, x1: number, z: number, axis: "x" | "z") => { wall(x0, x1, 0, DADO, z, axis); wall(x0, x1, DADO, h, z, axis); };
  // north wall (headboard), east wall
  split(-hx - 0.3, hx + 0.3, -hz - 0.15, "x");
  split(-hz, hz, hx + 0.15, "z");
  // south wall with the window
  split(-hx - 0.3, W.x0, hz + 0.15, "x"); split(W.x1, hx + 0.3, hz + 0.15, "x");
  wall(W.x0, W.x1, 0, W.y0, hz + 0.15, "x", dado); wall(W.x0, W.x1, W.y1, h, hz + 0.15, "x", plaster);
  // west wall with the door
  split(-hz, D.z - D.w / 2, -hx - 0.15, "z"); split(D.z + D.w / 2, hz, -hx - 0.15, "z");
  wall(D.z - D.w / 2, D.z + D.w / 2, D.h, h, -hx - 0.15, "z", plaster);
  floor.box(2 * hx + 0.6, 0.2, 2 * hz + 0.6, [0, -0.1, 0]);
  ceil.box(2 * hx + 0.6, 0.12, 2 * hz + 0.6, [0, h + 0.06, 0]);
  // building facade (outer face z = hz + 0.3): a 14 m x 16 m block, our window open, the rest closed
  const fz = hz + 0.3 + 0.15, bx0 = -7, bx1 = 7, by0 = H.street, by1 = 7.8;
  facade.box(W.x0 - bx0, by1 - by0, 0.3, [(bx0 + W.x0) / 2, (by0 + by1) / 2, fz]);
  facade.box(bx1 - W.x1, by1 - by0, 0.3, [(bx1 + W.x1) / 2, (by0 + by1) / 2, fz]);
  facade.box(W.x1 - W.x0, W.y0 - by0, 0.3, [(W.x0 + W.x1) / 2, (by0 + W.y0) / 2, fz]);
  facade.box(W.x1 - W.x0, by1 - W.y1, 0.3, [(W.x0 + W.x1) / 2, (W.y1 + by1) / 2, fz]);
  facade.box(0.3, by1 - by0, 12, [bx0, (by0 + by1) / 2, fz - 6]); facade.box(0.3, by1 - by0, 12, [bx1, (by0 + by1) / 2, fz - 6]);
  // details: window reveals, sill, ceiling beams, skirting, frieze, closed windows + shutters on the facade, cornice, roof
  const G = new Geo();
  G.box(W.x1 - W.x0 + 0.24, 0.08, 0.5, [(W.x0 + W.x1) / 2, W.y0 - 0.02, hz + 0.3], "#d8c8a8");
  for (let i = 0; i < 6; i++) G.box(0.2, 0.22, 2 * hz + 0.3, [-hx + 0.4 + i * 0.78, h - 0.11, 0], "#6a4a30");
  G.box(2 * hx, 0.1, 0.03, [0, 0.05, -hz + 0.01], "#7a5a40"); G.box(0.03, 0.1, 2 * hz, [hx - 0.01, 0.05, 0], "#7a5a40");
  G.box(2 * hx, 0.12, 0.02, [0, 2.75, -hz + 0.01], "#a8784a"); G.box(0.02, 0.12, 2 * hz, [hx - 0.01, 2.75, 0], "#a8784a");
  const shutter = "#3f6a4e", glass = "#3a4450";
  for (let fl = 0; fl < 4; fl++) for (let i = 0; i < 5; i++) {
    const x = -4.8 + i * 2.7, y = 1.8 + (fl - 2) * 3.9;
    if (fl === 2 && i === 2) continue;   // ours
    if (fl === 0) { G.box(1.6, 2.8, 0.1, [x, H.street + 1.4, fz + 0.12], "#5a3a28"); continue; }
    G.box(1.1, 2.1, 0.06, [x, y, fz + 0.14], glass);
    G.box(0.56, 2.15, 0.06, [x - 0.3, y, fz + 0.2], shutter); G.box(0.56, 2.15, 0.06, [x + 0.3, y, fz + 0.2], shutter);
    G.box(1.4, 0.08, 0.3, [x, y - 1.1, fz + 0.2], "#d8c8a8");
  }
  // our window: shutters folded open against the facade, casements open inward, a little iron rail
  G.box(0.62, 2.45, 0.05, [W.x0 - 0.4, (W.y0 + W.y1) / 2, fz + 0.18], shutter);
  G.box(0.62, 2.45, 0.05, [W.x1 + 0.4, (W.y0 + W.y1) / 2, fz + 0.18], shutter);
  for (let k = 0; k < 4; k++) G.box(0.56, 0.03, 0.06, [W.x0 - 0.4, W.y0 + 0.3 + k * 0.6, fz + 0.22], "#355a42");
  for (let k = 0; k < 4; k++) G.box(0.56, 0.03, 0.06, [W.x1 + 0.4, W.y0 + 0.3 + k * 0.6, fz + 0.22], "#355a42");
  G.box(W.x1 - W.x0, 0.03, 0.03, [(W.x0 + W.x1) / 2, W.y0 + 0.9, fz + 0.1], "#2a2a2a");
  G.box(8 + 6.4, 0.5, 0.9, [0, by1 + 0.1, fz + 0.15], "#d6c49c");
  const roof = new THREE.Shape(); roof.moveTo(-6.6, 0); roof.lineTo(6.6, 0); roof.lineTo(0, 3.2); roof.lineTo(-6.6, 0);
  const rg = new THREE.ExtrudeGeometry(roof, { depth: 14.6, bevelEnabled: false }); rg.translate(0, 0, -7.3); rg.rotateY(Math.PI / 2);
  G.add(rg, "#b05c3a", [0, by1 + 0.3, fz - 6]);
  G.box(14.6, 0.2, 13, [0, by1 + 0.25, fz - 6.2], "#9a4e30");
  return { plaster: plaster.build(), dado: dado.build(), floor: floor.build(), ceil: ceil.build(), facade: facade.build(), details: G.build() };
});
const casementGeo = () => memo("jflo-casement", () => {
  const G = new Geo(), wood = "#d9cbb0", W = (HOTEL.window.x1 - HOTEL.window.x0) / 2, Hh = HOTEL.window.y1 - HOTEL.window.y0;
  G.box(W, 0.06, 0.05, [W / 2, 0.03, 0], wood); G.box(W, 0.06, 0.05, [W / 2, Hh - 0.03, 0], wood);
  G.box(0.06, Hh, 0.05, [0.03, Hh / 2, 0], wood); G.box(0.06, Hh, 0.05, [W - 0.03, Hh / 2, 0], wood);
  for (let k = 1; k < 4; k++) G.box(W, 0.035, 0.04, [W / 2, (k / 4) * Hh, 0], wood);
  return G.build();
});
const furnitureGeo = () => memo("jflo-furniture", () => {
  const G = new Geo(), B = HOTEL.bed, wood = "#6a4428", woodL = "#8a5c36";
  // bed: dark wood frame with a tall headboard, white sheets, a cream cover, a pillow
  const hz0 = -HOTEL.hz;
  G.box(B.w + 0.1, 1.25, 0.08, [B.x, 0.625, hz0 + 0.05], wood, [0, 0, 0], 0.02);
  G.box(B.w + 0.14, 0.08, 0.1, [B.x, 1.27, hz0 + 0.06], woodL, [0, 0, 0], 0.03);
  G.box(B.w + 0.1, 0.6, 0.07, [B.x, 0.3, hz0 + B.l + 0.1], wood, [0, 0, 0], 0.02);
  for (const sx of [-1, 1]) G.box(0.06, 0.25, B.l, [B.x + sx * (B.w / 2 + 0.02), 0.32, hz0 + B.l / 2 + 0.08], wood);
  G.box(B.w, 0.22, B.l, [B.x, 0.5, hz0 + B.l / 2 + 0.08], "#ece6da", [0, 0, 0], 0.06);
  G.box(B.w + 0.06, 0.05, B.l * 0.72, [B.x, 0.615, hz0 + B.l * 0.62 + 0.08], "#d8c9a8", [0, 0, 0], 0.025);
  G.box(B.w - 0.3, 0.14, 0.38, [B.x, 0.66, hz0 + 0.32], "#f4efe6", [0, 0, 0], 0.07);
  // the open trunk at the foot of the bed (lid up), its false bottom board leaning beside it
  const tx = B.x + 0.1, tz = hz0 + B.l + 0.6;
  G.box(0.95, 0.5, 0.55, [tx, 0.25, tz], "#5a3a22", [0, 0, 0], 0.03);
  G.box(0.88, 0.04, 0.48, [tx, 0.44, tz], "#2a1c12");
  G.box(0.95, 0.06, 0.55, [tx, 0.5 + 0.27, tz - 0.3], "#5a3a22", [-1.45, 0, 0], 0.02);
  for (const x of [-0.3, 0.3]) G.box(0.06, 0.52, 0.57, [tx + x, 0.26, tz], "#2c2a28");
  G.box(0.85, 0.45, 0.02, [tx + 0.62, 0.23, tz + 0.05], "#7a5434", [0.15, 0.3, 0.1]);
  // wardrobe (north-west corner), washstand + basin + jug, chair, little table by the window
  G.box(1.1, 2.2, 0.6, [-1.55, 1.1, -1.65], wood, [0, 0, 0], 0.03);
  G.box(1.16, 0.1, 0.66, [-1.55, 2.25, -1.65], woodL, [0, 0, 0], 0.03);
  G.box(0.02, 1.8, 0.02, [-1.55, 1.1, -1.34], "#3a2414");
  for (const x of [-1.62, -1.48]) G.sphere(0.02, [x, 1.15, -1.33], "#c8a050");
  G.box(0.7, 0.8, 0.45, [2.0, 0.4, -0.2], woodL, [0, -Math.PI / 2, 0], 0.02);
  G.box(0.72, 0.03, 0.47, [2.0, 0.81, -0.2], "#e8e2d4", [0, -Math.PI / 2, 0]);
  G.lathe([[0, 0], [0.12, 0], [0.19, 0.06], [0.2, 0.08], [0, 0.08]], [2.0, 0.82, -0.2], "#f0ece4");
  G.lathe([[0, 0], [0.07, 0], [0.09, 0.12], [0.06, 0.2], [0.05, 0.26], [0.07, 0.3], [0, 0.3]], [2.05, 0.9, -0.05], "#f0ece4");
  const ch = (x: number, z: number, ry: number) => {
    for (const a of [-0.18, 0.18]) for (const b of [-0.18, 0.18]) G.cyl(0.02, 0.02, 0.46, [x + a, 0.23, z + b], wood, [0, 0, 0], 6);
    G.box(0.44, 0.04, 0.44, [x, 0.46, z], "#a8784a", [0, ry, 0], 0.01);
    G.box(0.44, 0.5, 0.04, [x - Math.sin(ry) * 0.2, 0.72, z - Math.cos(ry) * 0.2], wood, [0, ry, 0], 0.01);
  };
  ch(-0.9, 1.3, 0.6);
  G.cyl(0.32, 0.32, 0.03, [1.75, 0.72, 1.35], woodL, [0, 0, 0], 20); G.cyl(0.04, 0.06, 0.7, [1.75, 0.36, 1.35], wood, [0, 0, 0], 8);
  G.cyl(0.18, 0.18, 0.02, [1.75, 0.01, 1.35], wood, [0, 0, 0], 12);
  G.lathe([[0, 0], [0.05, 0], [0.06, 0.06], [0.03, 0.09], [0.025, 0.16], [0.045, 0.17], [0, 0.17]], [1.68, 0.735, 1.3], "#b88a48");
  // a framed print on the north wall, a little crucifix-free hook rail
  G.box(0.7, 0.5, 0.03, [-0.6, 1.9, -HOTEL.hz + 0.02], "#5a3a22"); G.box(0.6, 0.4, 0.01, [-0.6, 1.9, -HOTEL.hz + 0.04], "#c8b890");
  return G.build();
});

// ================================================================ the door (panelled, opens inward), light under it
const doorGeo = () => memo("jflo-door", () => {
  const G = new Geo(), D = HOTEL.door, c = "#5a3a22", p = "#6a4630";
  G.box(D.w - 0.02, D.h - 0.04, 0.05, [0, D.h / 2 + 0.015, 0], c, [0, 0, 0], 0.01);
  for (const y of [0.55, 1.55]) for (const x of [-0.2, 0.2]) G.box(0.3, y < 1 ? 0.75 : 0.95, 0.02, [x, y, 0.03], p, [0, 0, 0], 0.008);
  G.sphere(0.035, [0.36, 1.05, 0.06], "#c9a24a"); G.box(0.05, 0.14, 0.012, [0.36, 1.0, 0.03], "#b08a40");
  G.box(0.02, 0.06, 0.02, [0.36, 0.92, 0.04], "#1a1a1a");
  return G.build();
});
const feetTex = () => paintTex("jf-feet", 512, 64, (g, W, H) => {
  const grd = g.createLinearGradient(0, 0, W, 0);
  grd.addColorStop(0, "rgba(255,210,150,0.0)"); grd.addColorStop(0.08, "rgba(255,214,160,1)"); grd.addColorStop(0.92, "rgba(255,214,160,1)"); grd.addColorStop(1, "rgba(255,210,150,0)");
  g.fillStyle = grd; g.fillRect(0, 0, W, H);
  // fades away from the door (canvas top = the door side)
  const v = g.createLinearGradient(0, 0, 0, H);
  v.addColorStop(0, "rgba(0,0,0,1)"); v.addColorStop(0.12, "rgba(0,0,0,0.75)"); v.addColorStop(0.5, "rgba(0,0,0,0.22)"); v.addColorStop(1, "rgba(0,0,0,0)");
  g.globalCompositeOperation = "destination-in"; g.fillStyle = v; g.fillRect(0, 0, W, H);
});
const feetMask = () => paintTex("jf-feetmask", 512, 64, (g, W, H) => {
  g.fillStyle = "#ffffff"; g.fillRect(0, 0, W, H);
  g.fillStyle = "#000000"; g.filter = "blur(7px)";
  for (const x of [0.22, 0.34, 0.6, 0.73]) { g.beginPath(); g.moveTo(W * x - 22, 0); g.lineTo(W * x + 22, 0); g.lineTo(W * x + 34, H * 0.7); g.lineTo(W * x - 34, H * 0.7); g.fill(); }
});

// ================================================================ silk (red, peels off to the side) + the painting
const NX = 44, NZ = 48;
const SILK_W = PW + 0.34, SILK_L = PH + 0.34;
function silkPositions(p: number, out: Float32Array) {
  const P = HOTEL.painting, B = HOTEL.bed, top = P[1] + 0.012, bed = B.top + 0.01;
  const edgeR = B.x + B.w / 2 + 0.02 - P[0];                     // bed edge (local x)
  const R0 = 0.05, xf = lerp(-SILK_W / 2 - 0.03, SILK_W / 2 + 0.06, p), lift = Math.sin(Math.PI * clamp(p * 1.15)) * 0.22;
  let k = 0;
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
    const u = (i / NX - 0.5) * SILK_W, v = (j / NZ - 0.5) * SILK_L;
    const dOut = Math.max(Math.abs(u) - PW / 2, Math.abs(v) - PH / 2, 0);
    const wr = 0.004 * Math.sin(u * 37 + v * 13) + 0.006 * fbm(u * 6, v * 6, 2, 3) + 0.003 * Math.sin(v * 51 - u * 9);
    let y = lerp(top, bed, smooth(0.0, 0.075, dOut)) + wr + (dOut > 0.075 ? 0.01 * fbm(u * 9, v * 9, 2, 5) : 0);
    let x = u;
    const d = xf - u;
    if (d > 0) {
      const baseY = lerp(top, bed, smooth(0, 0.075, Math.max(Math.abs(xf) - PW / 2, Math.abs(v) - PH / 2, 0)));
      if (d < Math.PI * R0) { const th = d / R0; x = xf - R0 * Math.sin(th); y = baseY + R0 * (1 - Math.cos(th)) + wr * 0.5; }
      else { const e = d - Math.PI * R0, eM = SILK_W; x = xf + e * (1 - 0.25 * lift); y = baseY + 2 * R0 + wr * 0.6 + lift * (e * e / eM) * 1.4 + lift * 0.02 * Math.sin(v * 14 + e * 9); }
      // hang over the bed edge
      if (x > edgeR) { const o = x - edgeR; x = edgeR + o * 0.25; y = Math.min(y, bed + 2 * R0) - o * 0.95; }
    }
    out[k++] = P[0] + x; out[k++] = y; out[k++] = P[2] + v;
  }
}
const silkGeo = () => {
  const g = new THREE.PlaneGeometry(1, 1, NX, NZ);
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array((NX + 1) * (NZ + 1) * 3), 3));
  return g;
};

export type HotelRoomProps = { silk?: number; knock?: number; feet?: number; mood?: MoodArg; city?: boolean };
export const HotelRoom: React.FC<HotelRoomProps> = ({ silk = 0, knock = 0, feet = 0, mood = JMOODS.florence, city = true }) => {
  const st = useStage();
  const m = moodOf(mood);
  const cp = st.cam.pos, outside = cp[2] > HOTEL.hz + 0.35;
  useCamRange(outside ? 0.12 : 0.025, 6000);
  setClock(st.f, 0.25, 0);
  const g = roomGeo(), M = FM(), mona = useMonaLisa();
  const parts = useMemo(() => {
    const geo = silkGeo();
    const mat = new THREE.MeshPhysicalMaterial({ color: "#9a1420", roughness: 0.42, metalness: 0, sheen: 1, sheenColor: new THREE.Color("#ff7a70"), sheenRoughness: 0.35, side: THREE.DoubleSide });
    const silkMesh = new THREE.Mesh(geo, mat); silkMesh.castShadow = true; silkMesh.receiveShadow = true; silkMesh.frustumCulled = false;
    const under = new THREE.MeshBasicMaterial({ map: feetTex(), transparent: true, depthWrite: false });
    const underFeet = new THREE.MeshBasicMaterial({ map: feetTex(), alphaMap: feetMask(), transparent: true, depthWrite: false });
    under.color.setScalar(2.4); underFeet.color.setScalar(2.4);
    return { geo, silkMesh, under, underFeet };
  }, []);
  silkPositions(clamp(silk), parts.geo.attributes.position.array as Float32Array);
  parts.geo.attributes.position.needsUpdate = true;
  parts.geo.computeVertexNormals();
  const paintMat = useMemo(() => (mona ? new THREE.MeshStandardMaterial({ map: mona, roughness: 0.55 }) : null), [mona]);
  const D = HOTEL.door, P = HOTEL.painting, look = st.cam.look;
  const distRoom = Math.hypot(cp[0], cp[1], cp[2]);
  const S = clamp(distRoom * 1.3, 7, 420);
  const tgt: V3 = distRoom < 6 ? [0.3, 0.8, 0] : [look[0], Math.max(HOTEL.street, look[1] - 5), look[2]];
  const kk = clamp(knock, -1, 1);
  const feetShow = clamp(feet);
  parts.under.opacity = 1 - feetShow; parts.underFeet.opacity = feetShow;
  return (
    <>
      <WorldLights mood={m} target={tgt} shadowSize={S} shadowMap={4096} />
      <Sky mood={m} />
      {city ? <FlorenceCity mood={m} /> : null}
      <mesh geometry={g.plaster} material={M.plaster} castShadow receiveShadow />
      <mesh geometry={g.dado} material={M.dado} castShadow receiveShadow />
      <mesh geometry={g.floor} material={M.floor} receiveShadow />
      <mesh geometry={g.ceil} material={M.ceil} castShadow receiveShadow />
      <mesh geometry={g.facade} material={M.facade} castShadow receiveShadow />
      <mesh geometry={g.details} material={JM().matte} castShadow receiveShadow />
      <mesh geometry={furnitureGeo()} material={JM().satin} castShadow receiveShadow />
      {/* casements, open inward */}
      <group position={[HOTEL.window.x0 + 0.02, HOTEL.window.y0, HOTEL.hz - 0.02]} rotation={[0, 1.9, 0]}><mesh geometry={casementGeo()} material={JM().matte} castShadow /></group>
      <group position={[HOTEL.window.x1 - 0.02, HOTEL.window.y0, HOTEL.hz - 0.02]} rotation={[0, Math.PI - 1.9, 0]}><group scale={[-1, 1, 1]}><mesh geometry={casementGeo()} material={JM().matte2} castShadow /></group></group>
      {/* the door: knocked (jolts in its frame), corridor light under it */}
      <group position={[-HOTEL.hx - 0.02 + kk * 0.004, 0, D.z]} rotation={[0, Math.PI / 2 + kk * 0.006, kk * 0.002]}>
        <mesh geometry={doorGeo()} material={JM().satin} castShadow receiveShadow />
      </group>
      {[parts.under, parts.underFeet].map((mt, i) => (
        <mesh key={i} material={mt} position={[-HOTEL.hx + 0.1, 0.004 + i * 0.001, D.z]} rotation={[-Math.PI / 2, 0, Math.PI / 2]} renderOrder={3 + i}>
          <planeGeometry args={[D.w - 0.02, 0.32]} />
        </mesh>
      ))}
      {/* the painting lying on the bed, the silk over it */}
      <mesh position={[P[0], P[1] - PT / 2 - 0.001, P[2]]} castShadow receiveShadow><boxGeometry args={[PW + 0.01, PT, PH + 0.01]} /><meshStandardMaterial color="#6a4a2a" roughness={0.8} /></mesh>
      {paintMat ? <mesh material={paintMat} position={[P[0], P[1], P[2]]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[PW, PH]} /></mesh> : null}
      <primitive object={parts.silkMesh} dispose={null} />
    </>
  );
};

// ================================================================ the city outside
const cityBlocks = () => memo("jflo-city", () => {
  const r = rng(12), out: { x: number; z: number; w: number; d: number; h: number; ry: number; col: THREE.Color }[] = [];
  const pal = ["#e2c494", "#d8b282", "#e8d2a8", "#cf9e72", "#e0b890", "#d4a878", "#ead8b6"];
  for (let gz = 10; gz < 900; gz += 16) for (let gx = -700; gx < 700; gx += 16) {
    const x = gx + (r() - 0.5) * 6, z = gz + (r() - 0.5) * 6;
    if (Math.hypot(x - HOTEL.dome[0], z - HOTEL.dome[2]) < 70) continue;
    if (Math.abs(x) < 9 && z < 20) continue;
    if (Math.hypot(x, z) > 950) continue;
    if (r() < 0.12) continue;
    const near = Math.hypot(x, z) < 120;
    out.push({ x, z, w: 11 + r() * 6, d: 10 + r() * 6, h: near ? 5 + r() * 4 : 8 + r() * 9, ry: (r() - 0.5) * 0.25, col: new THREE.Color(pal[Math.floor(r() * pal.length)]) });
  }
  for (let gz = -60; gz < 10; gz += 16) for (let gx = -700; gx < 700; gx += 16) {
    if (Math.abs(gx) < 30) continue;
    if (r() < 0.2) continue;
    out.push({ x: gx + (r() - 0.5) * 6, z: gz, w: 11 + r() * 6, d: 10 + r() * 6, h: 8 + r() * 8, ry: (r() - 0.5) * 0.2, col: new THREE.Color(pal[Math.floor(r() * pal.length)]) });
  }
  return out;
});
const cityWallGeo = () => memo("jflo-cwall", () => {
  const G = new Geo();
  G.box(1, 1, 1, [0, 0.5, 0], "#ffffff");
  // rows of small dark windows with shutters on the four sides (unit box: windows scaled with it, ok at a distance)
  for (let fl = 0; fl < 3; fl++) for (let i = 0; i < 4; i++) for (const s of [1, -1]) {
    const y = 0.25 + fl * 0.24, x = -0.35 + i * 0.233;
    G.box(0.08, 0.12, 0.02, [x, y, s * 0.505], "#4a5040");
    G.box(0.02, 0.12, 0.08, [s * 0.505, y, x], "#4a5040");
  }
  return G.build();
});
const cityRoofGeo = () => memo("jflo-croof", () => {
  // hipped roof over a unit footprint, terracotta with tile courses
  const G = new Geo(), g = new THREE.CylinderGeometry(0.0, Math.SQRT1_2 * 1.08, 0.32, 4, 3);
  g.rotateY(Math.PI / 4);
  const p = g.attributes.position, c = new Float32Array(p.count * 3), a = new THREE.Color("#b8603c"), b = new THREE.Color("#9a4a2e");
  for (let i = 0; i < p.count; i++) { const k = 0.5 + 0.5 * Math.sin(p.getY(i) * 90); const col = a.clone().lerp(b, k * 0.5); c.set([col.r, col.g, col.b], i * 3); }
  g.setAttribute("color", new THREE.BufferAttribute(c, 3));
  G.add(g, null, [0, 1.16, 0], [0, 0, 0], [1, 1, 1]);
  G.box(1.08, 0.04, 1.08, [0, 1.0, 0], "#a05232");
  return G.build();
});
const domeGeo = () => memo("jflo-dome", () => {
  const G = new Geo(), stone = "#e4d6bc", terr = "#b4603e";
  G.box(46, 28, 120, [0, 14, -40], stone); G.box(90, 26, 40, [0, 13, 0], stone);
  const roofP = (w: number, d: number, h: number, at: V3, ry = 0) => { const s = new THREE.Shape(); s.moveTo(-d / 2, 0); s.lineTo(d / 2, 0); s.lineTo(0, h); s.lineTo(-d / 2, 0); const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }); g.translate(0, 0, -w / 2); G.add(g, terr, at, [0, ry, 0]); };
  roofP(120, 48, 12, [0, 28, -40]); roofP(90, 42, 11, [0, 26, 0], Math.PI / 2);
  G.cyl(25, 25, 16, [0, 34, 0], stone, [0, Math.PI / 8, 0], 8);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + Math.PI / 8; G.box(4, 5, 1, [Math.sin(a) * 25.2, 36, Math.cos(a) * 25.2], "#cfc0a4", [0, a, 0]); }
  // dome: slightly pointed, terracotta, white ribs, lantern
  const prof: [number, number][] = [];
  for (let k = 0; k <= 16; k++) { const t = k / 16, a = t * Math.PI / 2; prof.push([24 * Math.cos(a), 42 + 22 * Math.sin(a)]); }
  prof.push([0, prof[prof.length - 1][1]]);
  G.lathe(prof, [0, 0, 0], terr, [0, 0, 0], 32);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; G.tube(prof.slice(0, 15).map(([rr, y]) => [Math.sin(a) * (rr + 0.25), y, Math.cos(a) * (rr + 0.25)] as V3), 0.45, "#c47a56", 4); }
  G.cyl(3, 3.4, 5, [0, 66, 0], "#e4d6bc", [0, 0, 0], 12); G.add(new THREE.SphereGeometry(3.2, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), "#b4603e", [0, 68.5, 0]);
  G.cyl(0.25, 0.25, 3, [0, 72.5, 0], "#3a3a3a", [0, 0, 0], 6);
  return G.build();
});
const towerGeo = () => memo("jflo-tower", () => {
  const G = new Geo();
  G.box(9, 62, 9, [0, 31, 0], "#d8c6a4"); G.box(10, 2, 10, [0, 62, 0], "#c8b490");
  for (const a of [0, Math.PI / 2]) G.box(a ? 0.5 : 6, 7, a ? 6 : 0.5, [0, 57, 0], "#3a3a3a", [0, a, 0]);
  G.add(new THREE.ConeGeometry(6.6, 12, 4), "#a85a3a", [0, 69, 0], [0, Math.PI / 4, 0]);
  return G.build();
});
const hillsGeo = () => memo("jflo-hills", () => {
  const g = new THREE.PlaneGeometry(9000, 9000, 160, 160); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position, c = new Float32Array(p.count * 3), col = new THREE.Color(), a = new THREE.Color("#7a8a56"), b = new THREE.Color("#9a9a62"), o = new THREE.Color("#5e7046");
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), d = Math.hypot(x, z - 200);
    const hgt = smooth(900, 2200, d) * (140 + 220 * (fbm(x * 0.0008, z * 0.0008, 4, 3) * 0.5 + 0.5)) + smooth(950, 1200, d) * fbm(x * 0.004, z * 0.004, 3, 4) * 12;
    p.setY(i, HOTEL.street - 0.4 + hgt);
    col.copy(a).lerp(b, fbm(x * 0.003, z * 0.003, 2, 9) * 0.5 + 0.5).lerp(o, smooth(0.1, 0.5, fbm(x * 0.01, z * 0.01, 2, 2)));
    c.set([col.r, col.g, col.b], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(c, 3));
  g.computeVertexNormals();
  return g;
});
export const FLORENCE_CLOUDS: CloudSpec[] = [
  { at: [-600, 480, 1800], size: 320, flat: 0.25 }, { at: [500, 520, 2200], size: 380, flat: 0.25 }, { at: [1400, 560, 1400], size: 360, flat: 0.25 },
  { at: [-1500, 600, 1200], size: 420, flat: 0.25 },
];
const FlorenceCity: React.FC<{ mood: ReturnType<typeof moodOf> }> = ({ mood }) => {
  const meshes = useMemo(() => {
    const L = cityBlocks(), walls = new THREE.InstancedMesh(cityWallGeo(), JM().matte, L.length), roofs = new THREE.InstancedMesh(cityRoofGeo(), JM().matte, L.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), y = new THREE.Vector3(0, 1, 0), r = rng(4);
    L.forEach((b, i) => {
      m.compose(p.set(b.x, HOTEL.street, b.z), q.setFromAxisAngle(y, b.ry), s.set(b.w, b.h, b.d));
      walls.setMatrixAt(i, m); walls.setColorAt(i, b.col);
      roofs.setMatrixAt(i, m); roofs.setColorAt(i, new THREE.Color().setScalar(0.9 + r() * 0.2));
    });
    for (const im of [walls, roofs]) { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; }
    const street = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: "#8a7a64", roughness: 0.95 }));
    street.position.y = HOTEL.street; street.receiveShadow = true;
    const dome = new THREE.Mesh(domeGeo(), JM().matte); dome.position.set(...HOTEL.dome); dome.rotation.y = 0.2; dome.castShadow = true; dome.receiveShadow = true;
    const tower = new THREE.Mesh(towerGeo(), JM().matte); tower.position.set(160, HOTEL.street, 470); tower.castShadow = true; tower.receiveShadow = true;
    const hills = new THREE.Mesh(hillsGeo(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })); hills.receiveShadow = true;
    return { walls, roofs, street, dome, tower, hills };
  }, []);
  return (
    <>
      <Clouds mood={mood} clouds={FLORENCE_CLOUDS} />
      <primitive object={meshes.walls} dispose={null} />
      <primitive object={meshes.roofs} dispose={null} />
      <primitive object={meshes.street} dispose={null} />
      <primitive object={meshes.dome} dispose={null} />
      <primitive object={meshes.tower} dispose={null} />
      <primitive object={meshes.hills} dispose={null} />
    </>
  );
};
