// <FrontYard f storm flash />: 1970, the hero's small rural Virginia house on a summer afternoon (shot 4). White lap
// siding (real sawtooth clapboard), green shutters, a deep front porch with square posts, railing, a rocking
// chair, steps; a dark shingle roof with a brick chimney; mowed lawn, foundation shrubs, a gravel driveway; the
// two-lane country road on the left with the wooden utility pole and its grey pole-top TRANSFORMER (the strike
// target), the line along the road and the service drop to the house; a rural mailbox; oaks / maples / poplars, a
// meadow, tree lines and blue ridges in haze to the horizon. `storm` 0..1 rolls the cloud deck in and dims the sun.
// Coordinates: the house faces +z; the road runs along z on the left (x ~ -5); the hero's mark is YARD.hero.
import React, { useMemo } from "react";
import * as THREE from "three";
import { useStage } from "../../engine/context";
import { Sky, Clouds, type CloudSpec } from "../sky";
import { WorldLights } from "../lights";
import { MATS as FOL, setLeafLight, lumpGeo } from "../foliage";
import { boxMat, kitMeshes } from "../louvre/kit";
import { setClock, useCamRange, instanced } from "../util";
import { blendMood } from "../moods";
import {
  Kit, V3, clamp, clapGeo, addWindow, treeGeos, TreeKind, farTreeGeo, ridgeGeo, ridgeMat, RidgeLayer, memo, rng, lerp,
  shingleTex, VA_SUN, VA_STORM, xf, canvasTex, mixHex,
} from "./kit";
import { useThree } from "@react-three/fiber";

export const YARD = {
  hero: [-0.6, 0, 1.0] as V3,
  pole: [-3.0, 0, -1.6] as V3,
  /** the transformer can (centre) and the point the bolt lands on (its top bushing) */
  transformer: [-2.66, 6.35, -1.6] as V3,
  strikePoint: [-2.6, 6.86, -1.6] as V3,
  house: { x0: -0.8, x1: 7.2, z0: -12.5, z1: -6.5, floor: 0.5, wall: 2.6 },
  porch: { z: -4.6 },
  road: { x: -5.2, w: 5.2 },
};
const H = YARD.house, TOP = H.floor + H.wall;            // wall top (eave line)
const PITCH = 32 * (Math.PI / 180), RIDGE_Z = (H.z0 + H.z1) / 2, RIDGE_Y = TOP + ((H.z1 - H.z0) / 2) * Math.tan(PITCH);
const SIDING = "#f1efe6", TRIM = "#fbfaf4", SHUTTER = "#3f5a3e", DOOR = "#7a3428";

// ---------------------------------------------------------------- the house
const houseGeos = () => memo("st-house", () => {
  const k = new Kit(), clap: THREE.BufferGeometry[] = [];
  const W = H.x1 - H.x0, D = H.z1 - H.z0, cx = (H.x0 + H.x1) / 2;
  // foundation (painted block), slightly proud of the siding
  k.box("matte", [W + 0.06, H.floor, D + 0.06], [cx, H.floor / 2, (H.z0 + H.z1) / 2], "#9a8f84");
  // front wall: door + two windows (wall-local x = world x - cx)
  const door: [number, number, number, number] = [-0.5, 0.5, H.floor, H.floor + 2.05];
  const wins = [-2.4, 2.4].map((x) => [x - 0.48, x + 0.48, H.floor + 0.75, H.floor + 2.15] as [number, number, number, number]);
  const front = clapGeo({ x0: -W / 2, x1: W / 2, y0: H.floor, y1: TOP, holes: [door, ...wins], color: SIDING, seed: 3 });
  front.applyMatrix4(xf([cx, 0, H.z1])); clap.push(front);
  for (const [x0, x1, y0, y1] of wins) {
    const x = (x0 + x1) / 2;
    addWindow(k, x, y0, x1 - x0, y1 - y0, { trim: TRIM, m: xf([cx, 0, H.z1]), muntins: [1, 1] });
    for (const s of [-1, 1]) k.box("satin", [0.34, y1 - y0 + 0.06, 0.035], [cx + x + s * ((x1 - x0) / 2 + 0.09 + 0.19), (y0 + y1) / 2, H.z1 + 0.04], SHUTTER, { r: 0.008 });
  }
  // door: casing, the slab, a screen door in front
  k.box("satin", [0.09, 2.14, 0.05], [cx - 0.545, H.floor + 1.07, H.z1 + 0.025], TRIM); k.box("satin", [0.09, 2.14, 0.05], [cx + 0.545, H.floor + 1.07, H.z1 + 0.025], TRIM);
  k.box("satin", [1.2, 0.1, 0.06], [cx, H.floor + 2.1, H.z1 + 0.03], TRIM);
  k.box("satin", [1.0, 2.05, 0.05], [cx, H.floor + 1.025, H.z1 - 0.07], DOOR, { r: 0.01 });
  k.sphere("brass", 0.035, [cx + 0.38, H.floor + 1.0, H.z1 - 0.03], "#c9a24e");
  for (const [w, h, x, y] of [[1.0, 0.05, 0, H.floor + 0.03], [1.0, 0.05, 0, H.floor + 2.02], [1.0, 0.05, 0, H.floor + 0.95], [0.05, 2.05, -0.475, H.floor + 1.025], [0.05, 2.05, 0.475, H.floor + 1.025]] as const)
    k.box("satin", [w, h, 0.04], [cx + x, y, H.z1 + 0.2], TRIM);
  // side walls with a window each, back wall
  const side = (sx: number) => {
    const g = clapGeo({ x0: -D / 2, x1: D / 2, y0: H.floor, y1: TOP, holes: [[-0.45, 0.45, H.floor + 0.75, H.floor + 2.15]], color: SIDING, seed: 7 + sx });
    g.applyMatrix4(xf([sx > 0 ? H.x1 : H.x0, 0, (H.z0 + H.z1) / 2], [0, sx > 0 ? Math.PI / 2 : -Math.PI / 2, 0])); clap.push(g);
    addWindow(k, 0, H.floor + 0.75, 0.9, 1.4, { trim: TRIM, m: xf([sx > 0 ? H.x1 : H.x0, 0, (H.z0 + H.z1) / 2], [0, sx > 0 ? Math.PI / 2 : -Math.PI / 2, 0]) });
    // gable: courses narrowing up to the ridge
    const gab = clapGeo({ x0: -D / 2 - 0.02, x1: D / 2 + 0.02, y0: TOP, y1: RIDGE_Y - 0.05, color: SIDING, seed: 9 + sx, xr: (y) => { const hw = (RIDGE_Y - y) / Math.tan(PITCH); return [-hw, hw]; } });
    gab.applyMatrix4(xf([sx > 0 ? H.x1 : H.x0, 0, (H.z0 + H.z1) / 2], [0, sx > 0 ? Math.PI / 2 : -Math.PI / 2, 0])); clap.push(gab);
  };
  side(1); side(-1);
  const back = clapGeo({ x0: -W / 2, x1: W / 2, y0: H.floor, y1: TOP, color: SIDING, seed: 13 });
  back.applyMatrix4(xf([cx, 0, H.z0], [0, Math.PI, 0])); clap.push(back);
  // corner boards + frieze under the eaves
  for (const x of [H.x0, H.x1]) for (const z of [H.z0, H.z1]) k.box("satin", [0.12, H.wall + 0.02, 0.12], [x, H.floor + H.wall / 2, z], TRIM);
  k.box("satin", [W + 0.1, 0.16, 0.05], [cx, TOP - 0.08, H.z1 + 0.035], TRIM);
  // fascia boards along the eaves and up the rakes
  const roofL = (D / 2 + 0.45) / Math.cos(PITCH);
  for (const s of [-1, 1]) {
    k.box("satin", [W + 0.7, 0.16, 0.05], [cx, TOP - 0.05 - 0.45 * Math.tan(PITCH), RIDGE_Z + s * (D / 2 + 0.45)], TRIM);
    for (const sx of [-1, 1]) k.box("satin", [0.05, 0.16, roofL], [sx > 0 ? H.x1 + 0.36 : H.x0 - 0.36, (TOP + RIDGE_Y) / 2 - 0.08, RIDGE_Z + s * (D / 4 + 0.22)], TRIM, { rot: [s * PITCH, 0, 0] });
  }
  // chimney (brick) through the back slope
  k.box("matte", [0.62, 2.7, 0.62], [5.4, RIDGE_Y - 0.4, RIDGE_Z - 1.0], "#8e4a36");
  k.box("matte", [0.72, 0.1, 0.72], [5.4, RIDGE_Y + 0.98, RIDGE_Z - 1.0], "#6e3a2c");
  // porch: deck, posts, beam, railing, steps, ceiling
  const pz0 = H.z1, pz1 = YARD.porch.z, px0 = 0.2, px1 = 6.2;
  k.box("satin", [px1 - px0, 0.12, pz1 - pz0], [(px0 + px1) / 2, H.floor - 0.06, (pz0 + pz1) / 2], "#8f8a82");
  k.box("matte", [px1 - px0 - 0.1, H.floor - 0.12, 0.08], [(px0 + px1) / 2, (H.floor - 0.12) / 2, pz1 - 0.1], "#6f6a62");
  const posts = [px0 + 0.12, 2.3, 4.1, px1 - 0.12];
  for (const x of posts) k.box("satin", [0.13, 2.3, 0.13], [x, H.floor + 1.15, pz1 - 0.12], TRIM);
  k.box("satin", [px1 - px0 + 0.1, 0.18, 0.14], [(px0 + px1) / 2, H.floor + 2.36, pz1 - 0.12], TRIM);
  const rails: [number, number][] = [[posts[0], posts[1]], [posts[2], posts[3]]];
  for (const [a, b] of rails) {
    k.box("satin", [b - a - 0.13, 0.06, 0.08], [(a + b) / 2, H.floor + 0.78, pz1 - 0.12], TRIM);
    k.box("satin", [b - a - 0.13, 0.05, 0.06], [(a + b) / 2, H.floor + 0.1, pz1 - 0.12], TRIM);
    for (let x = a + 0.16; x < b - 0.1; x += 0.16) k.box("satin", [0.05, 0.64, 0.05], [x, H.floor + 0.43, pz1 - 0.12], TRIM);
  }
  for (let i = 0; i < 3; i++) k.box("satin", [1.7, H.floor - i * 0.16 - 0.02, 0.3], [3.2, (H.floor - i * 0.16 - 0.02) / 2, pz1 + 0.15 + i * 0.3], i % 2 ? "#8a857d" : "#928c84");
  // rocking chair on the porch (left of the door)
  const rc = new Kit(), rcx = 1.3, rcz = -5.6, wd = "#6e4428";
  rc.box("satin", [0.48, 0.04, 0.44], [0, 0.42, 0], wd);
  for (const sx of [-1, 1]) {
    rc.box("satin", [0.04, 0.42, 0.04], [sx * 0.21, 0.21, 0.18], wd); rc.box("satin", [0.04, 0.95, 0.04], [sx * 0.21, 0.5, -0.2], wd);
    rc.box("satin", [0.04, 0.04, 0.72], [sx * 0.21, 0.03, 0], wd, { rot: [0, 0, 0] });
    rc.box("satin", [0.05, 0.035, 0.42], [sx * 0.24, 0.66, 0], wd);
  }
  for (let i = 0; i < 5; i++) rc.box("satin", [0.035, 0.5, 0.025], [-0.16 + i * 0.08, 0.72, -0.2], wd);
  rc.box("satin", [0.48, 0.07, 0.04], [0, 0.98, -0.2], wd);
  k.merge(rc, xf([rcx, H.floor, rcz], [0, 0.5, 0]));
  // porch lamp by the door (off by day)
  k.box("iron", [0.12, 0.2, 0.12], [3.2 + 0.85, H.floor + 1.75, H.z1 + 0.1], "#2a2a2a");
  // potted geraniums on the steps' cheek walls
  for (const x of [2.3, 4.1]) { k.cyl("matte", 0.13, 0.17, 0.24, [x, H.floor + 0.12, pz1 + 0.15], "#a8583a"); k.sphere("matte", 0.18, [x, H.floor + 0.33, pz1 + 0.15], "#3f6a2c", [1, 0.7, 1]); for (let i = 0; i < 5; i++) k.sphere("matte", 0.045, [x + Math.cos(i * 1.3) * 0.12, H.floor + 0.42, pz1 + 0.15 + Math.sin(i * 1.3) * 0.12], "#d8322e"); }
  const built = k.build();
  return { built, clap };
});

/** the two roof slopes + porch roof as textured slabs (shingles, box-projected) */
const roofSlabs = () => memo("st-house-roof", () => {
  const W = H.x1 - H.x0 + 0.72, D = H.z1 - H.z0, cx = (H.x0 + H.x1) / 2, L = (D / 2 + 0.45) / Math.cos(PITCH) + 0.06;
  const gs: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    const g = new THREE.BoxGeometry(W, 0.09, L);
    g.applyMatrix4(xf([cx, (TOP + RIDGE_Y) / 2 - 0.45 * Math.tan(PITCH) / 2 + 0.06, RIDGE_Z + s * (D / 4 + 0.22)], [s * PITCH, 0, 0]));
    gs.push(g);
  }
  // porch roof: a gentle shed slope from the wall to the beam
  const pz0 = H.z1, pz1 = YARD.porch.z + 0.3, y0 = H.floor + 2.75, y1 = H.floor + 2.48, len = Math.hypot(pz1 - pz0, y0 - y1);
  const pr = new THREE.BoxGeometry(6.4, 0.08, len + 0.04);
  pr.applyMatrix4(xf([3.2, (y0 + y1) / 2 + 0.06, (pz0 + pz1) / 2], [Math.atan2(y0 - y1, pz1 - pz0), 0, 0]));
  gs.push(pr);
  return gs;
});

// ---------------------------------------------------------------- pole, transformer, wires, mailbox
/** catenary sag points between a and b */
const sag = (a: V3, b: V3, s: number, n = 16): THREE.Vector3[] => Array.from({ length: n + 1 }, (_, i) => {
  const t = i / n; return new THREE.Vector3(lerp(a[0], b[0], t), lerp(a[1], b[1], t) - s * 4 * t * (1 - t), lerp(a[2], b[2], t));
});
const lineGeos = () => memo("st-line", () => {
  const k = new Kit(), w = new Kit();
  const [px, , pz] = YARD.pole, top = 8.6, R = 0.026, wcol = "#2c2c2e";
  const poles: V3[] = [[px, 0, pz - 40], [px, 0, pz], [px, 0, pz + 38]];
  const tube = (pts: THREE.Vector3[], r = R) => w.add("iron", new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 2, r, 5, false), wcol);
  for (const [x, , z] of poles) {
    k.cyl("matte", 0.15, 0.12, top, [x, top / 2, z], "#5e4a3a", { seg: 12 });
    k.box("satin", [2.1, 0.12, 0.12], [x, top - 0.45, z], "#5a4636");
    k.rod("satin", [x - 0.05, top - 1.15, z], [x - 0.75, top - 0.5, z], 0.025, "#5a4636");
    k.rod("satin", [x + 0.05, top - 1.15, z], [x + 0.75, top - 0.5, z], 0.025, "#5a4636");
    for (const dx of [-0.9, 0, 0.9]) k.cyl("satin", 0.05, 0.035, 0.16, [x + dx, top - 0.31, z], "#6d8f7a");
    k.cyl("satin", 0.05, 0.035, 0.16, [x, top + 0.08, z], "#6d8f7a");
  }
  for (let i = 0; i < 2; i++) {
    const a = poles[i], b = poles[i + 1];
    for (const dx of [-0.9, 0, 0.9]) tube(sag([a[0] + dx, top - 0.22, a[2]], [b[0] + dx, top - 0.22, b[2]], 0.6));
    tube(sag([a[0], top + 0.17, a[2]], [b[0], top + 0.17, b[2]], 0.5));
  }
  // the transformer: grey can strapped to the house side of the pole
  const [tx, ty, tz] = YARD.transformer;
  k.cyl("iron", 0.27, 0.27, 0.78, [tx, ty, tz], "#9ca2a6", { seg: 24 });
  k.cyl("iron", 0.29, 0.29, 0.05, [tx, ty + 0.41, tz], "#8a9094", { seg: 24 });
  k.cyl("iron", 0.28, 0.28, 0.04, [tx, ty - 0.4, tz], "#8a9094", { seg: 24 });
  for (let i = 0; i < 4; i++) { const a = Math.PI * (0.35 + i * 0.1); k.box("iron", [0.025, 0.56, 0.07], [tx + Math.cos(a) * 0.28, ty - 0.02, tz + Math.sin(a) * 0.28], "#8a9094", { rot: [0, -a, 0] }); }
  k.box("iron", [0.28, 0.08, 0.1], [px + 0.14, ty + 0.25, tz], "#3c3c3c"); k.box("iron", [0.28, 0.08, 0.1], [px + 0.14, ty - 0.25, tz], "#3c3c3c");
  k.cyl("satin", 0.045, 0.03, 0.22, [tx + 0.05, ty + 0.54, tz], "#5e7f6c");
  k.cyl("satin", 0.035, 0.025, 0.16, [tx - 0.12, ty + 0.5, tz + 0.12], "#2e2e2e");
  // the fuse cutout on the pole + the tap wire up to the middle line wire
  k.box("satin", [0.06, 0.32, 0.06], [px + 0.2, top - 1.4, pz + 0.12], "#9aa69e", { rot: [0, 0, 0.35] });
  tube([new THREE.Vector3(tx + 0.05, ty + 0.65, tz), new THREE.Vector3(px + 0.3, top - 1.2, pz + 0.12), new THREE.Vector3(px + 0.3, top - 0.6, pz + 0.05), new THREE.Vector3(px + 0.9, top - 0.22, pz)], 0.012);
  // the service drop: twisted cable from the transformer's secondary to the house eave (a sagging run)
  const hx = H.x0 + 0.5, hy = TOP + 0.35, hz = H.z1 - 0.4;
  tube(sag([tx + 0.25, ty + 0.1, tz - 0.1], [hx, hy, hz], 0.45, 20), 0.02);
  k.cyl("iron", 0.02, 0.02, 0.7, [hx, hy - 0.2, hz], "#6a6a6a");
  k.cyl("iron", 0.06, 0.06, 0.5, [hx, H.floor + 1.4, H.z1 + 0.05], "#7a7a7a");                 // meter base
  // ground wire down the pole
  tube([new THREE.Vector3(px + 0.13, 0.2, pz + 0.05), new THREE.Vector3(px + 0.13, ty - 0.4, pz + 0.05), new THREE.Vector3(tx - 0.1, ty - 0.35, tz + 0.05)], 0.008);
  // the rural mailbox on a post at the road edge, and a split-rail fence along the far side of the road
  const [mx, mz] = [-2.25, 3.6];
  k.box("satin", [0.09, 1.0, 0.09], [mx, 0.5, mz], "#6b5440");
  k.box("satin", [0.5, 0.05, 0.2], [mx, 1.02, mz], "#6b5440");
  k.box("iron", [0.48, 0.17, 0.2], [mx, 1.13, mz], "#7f8a8e", { r: 0.02 });
  k.cyl("iron", 0.1, 0.1, 0.48, [mx, 1.21, mz], "#7f8a8e", { rot: [0, 0, Math.PI / 2], seg: 18 });
  k.box("matte", [0.03, 0.13, 0.04], [mx + 0.12, 1.32, mz + 0.11], "#c4362c");
  for (let z = -60; z < 30; z += 3.2) {
    const fx = YARD.road.x - YARD.road.w / 2 - 1.2;
    k.box("satin", [0.12, 1.0, 0.12], [fx, 0.5, z], "#7a6a58");
    k.box("satin", [0.08, 0.09, 3.3], [fx, 0.75, z + 1.6], "#8a7a66", { rot: [0, 0.04, 0] });
    k.box("satin", [0.08, 0.09, 3.3], [fx, 0.4, z + 1.6], "#82725e", { rot: [0, -0.03, 0] });
  }
  return { k: k.build(), w: w.build() };
});

// ---------------------------------------------------------------- ground: lawn, meadow, road, driveway
const grassTex = () => canvasTex("st-grass", 512, 512, (g, W, Hh) => {
  g.fillStyle = "#5f8238"; g.fillRect(0, 0, W, Hh);
  const r = rng(71);
  for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? "rgba(255,255,220,0.05)" : "rgba(20,40,10,0.05)"; g.fillRect(0, (i * Hh) / 8, W, Hh / 8); }
  for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${r() < 0.5 ? "40,70,20" : "150,180,80"},${0.06 + r() * 0.08})`; g.fillRect(r() * W, r() * Hh, 1 + r() * 2, 2 + r() * 4); }
  for (let i = 0; i < 26; i++) { const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1); void gr; g.fillStyle = `rgba(${r() < 0.5 ? "60,90,30" : "130,150,60"},0.07)`; g.beginPath(); g.ellipse(r() * W, r() * Hh, 20 + r() * 60, 20 + r() * 60, 0, 0, Math.PI * 2); g.fill(); }
});
const asphaltTex = () => canvasTex("st-asphalt", 256, 256, (g, W, Hh) => {
  g.fillStyle = "#4e4d4b"; g.fillRect(0, 0, W, Hh);
  const r = rng(81);
  for (let i = 0; i < 5000; i++) { g.fillStyle = `rgba(${r() < 0.5 ? "20,20,20" : "160,155,150"},${0.08 + r() * 0.1})`; g.fillRect(r() * W, r() * Hh, 1.5, 1.5); }
  for (let i = 0; i < 8; i++) { g.strokeStyle = "rgba(25,25,25,0.25)"; g.lineWidth = 2; g.beginPath(); let x = r() * W, y = r() * Hh; g.moveTo(x, y); for (let j = 0; j < 6; j++) { x += (r() - 0.5) * 40; y += r() * 30; g.lineTo(x, y); } g.stroke(); }
});
const gravelTex = () => canvasTex("st-gravel", 256, 256, (g, W, Hh) => {
  g.fillStyle = "#9c9286"; g.fillRect(0, 0, W, Hh);
  const r = rng(91);
  for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${r() < 0.5 ? "70,64,58" : "200,192,180"},${0.25 + r() * 0.3})`; g.beginPath(); g.arc(r() * W, r() * Hh, 1 + r() * 2.2, 0, Math.PI * 2); g.fill(); }
});

// ---------------------------------------------------------------- vegetation layout
type Tree = { kind: TreeKind; seed: number; h: number; at: V3; rot: number };
const TREES: Tree[] = [
  { kind: "oak", seed: 1, h: 11, at: [10.5, 0, -9.5], rot: 0.3 },
  { kind: "maple", seed: 2, h: 8.5, at: [-1.8, 0, -14.5], rot: 1.1 },
  { kind: "oak", seed: 3, h: 12, at: [3.5, 0, -19], rot: 2.0 },
  { kind: "poplar", seed: 4, h: 14, at: [9.5, 0, -22], rot: 0.7 },
  { kind: "maple", seed: 5, h: 7.5, at: [12.5, 0, 1.5], rot: 2.6 },
  { kind: "oak", seed: 6, h: 10, at: [-10.5, 0, -16], rot: 1.7 },
  { kind: "poplar", seed: 7, h: 13, at: [-12, 0, -30], rot: 0.2 },
  { kind: "maple", seed: 8, h: 9, at: [-8.5, 0, -42], rot: 2.2 },
  { kind: "oak", seed: 9, h: 11, at: [-3, 0, -34], rot: 0.9 },
  { kind: "poplar", seed: 10, h: 12, at: [15, 0, -14], rot: 1.4 },
];
const shrubGeo = () => memo("st-shrub", () => {
  const gs: THREE.BufferGeometry[] = [];
  const r = rng(5);
  for (let x = 0.5; x < 7.0; x += 0.55) {
    if (x > 2.3 && x < 4.1) continue;
    const s = 0.32 + r() * 0.1, c = new THREE.Color(["#3f6430", "#4a7034", "#365a2a"][Math.floor(r() * 3)]);
    const g = lumpGeo(300 + Math.floor(x * 10), { lump: 0.25, seg: [12, 8], colour: c, under: 0.5, top: c.clone().lerp(new THREE.Color("#9ab860"), 0.3) });
    g.scale(s * 1.25, s * 0.85, s * 1.0).translate(x, s * 0.55, YARD.porch.z + 0.55);
    gs.push(g);
  }
  return gs;
});
const farTrees = () => memo("st-far-trees", () => {
  const r = rng(13), mats: THREE.Matrix4[] = [], cols: THREE.Color[] = [];
  const pal = ["#4a6a34", "#56763a", "#3e5e2e", "#62803e", "#4e6e3a"];
  const put = (x: number, z: number, s: number) => {
    mats.push(xf([x, 0, z], [0, r() * 6, 0], [s * (0.9 + r() * 0.3), s * (0.9 + r() * 0.5), s * (0.9 + r() * 0.3)]));
    cols.push(new THREE.Color(pal[Math.floor(r() * pal.length)]).multiplyScalar(0.85 + r() * 0.3));
  };
  // tree lines: along the far meadow edge, behind the house, along the road
  for (let x = -120; x < 140; x += 3 + r() * 3) put(x, -70 - r() * 18, 4 + r() * 2.5);
  for (let x = -200; x < 220; x += 5 + r() * 5) put(x, -150 - r() * 40, 6 + r() * 3);
  for (let z = -60; z > -140; z -= 4 + r() * 4) put(-14 - r() * 6, z, 4 + r() * 2);
  for (let x = 18; x < 60; x += 3.5 + r() * 3) put(x, -28 - r() * 30, 4 + r() * 2.5);
  for (let x = -40; x < -16; x += 3.5 + r() * 3) put(x, -20 - r() * 30, 4 + r() * 2.5);
  return { mats, cols };
});
const RIDGES: RidgeLayer[] = [
  { d: 300, h: 26, amp: 30, col: "#4c6a4c", seed: 3, trees: true },
  { d: 620, h: 70, amp: 55, col: "#5f7c7a", seed: 7, trees: true },
  { d: 1150, h: 150, amp: 90, col: "#7891a4", seed: 11 },
  { d: 2000, h: 260, amp: 120, col: "#93a8bc", seed: 17 },
];
/** ridge colours mix toward the storm haze as the storm comes */
const RIDGE_STORM = ["#3a4e44", "#4c5e62", "#5e6c7a", "#6a7684"];

// ---------------------------------------------------------------- the clouds
const CLOUDS_FAIR: CloudSpec[] = [
  { at: [-300, 420, -1100], size: 260, flat: 0.4 }, { at: [260, 520, -1500], size: 320, flat: 0.4 }, { at: [600, 380, -900], size: 200, flat: 0.4 },
];
/** the storm deck: a towering bank that starts behind the ridges (offset back) and rolls over the yard */
const CLOUDS_STORM: CloudSpec[] = (() => {
  const r = rng(29), out: CloudSpec[] = [];
  for (let i = 0; i < 20; i++) out.push({ at: [-1400 + i * 150 + r() * 80, 380 + r() * 220, -300 - r() * 500], size: 340 + r() * 220, puffs: 18, flat: 0.5 });
  for (let i = 0; i < 6; i++) out.push({ at: [-500 + i * 200, 900 + r() * 200, -700 - r() * 300], size: 520, puffs: 14, flat: 0.6 });
  return out;
})();

export type FrontYardProps = {
  f: number;
  storm: number;              // 0 sunny .. 1 the storm overhead
  flash?: number;             // 0..1 strike envelope (agent A strikeEnv): lifts the fill, cold
  stormRoll?: number;         // 0..1 how far the deck has rolled in (default = storm)
};
export const FrontYard: React.FC<FrontYardProps> = ({ f, storm, flash = 0, stormRoll }) => {
  useCamRange(0.08, 3200);
  const st = useStage();
  const { camera } = useThree();
  const s = clamp(storm), roll = clamp(stormRoll ?? storm);
  setClock(f, lerp(0.25, 0.95, s), 0);
  const mood = blendMood(VA_SUN, VA_STORM, s);
  const moodF = flash > 0 ? { ...mood, hemiI: mood.hemiI + 1.6 * flash, hemiSky: mixHex(mood.hemiSky, "#cfe0ff", flash) } : mood;
  setLeafLight(mood.sunDir, mood.leafLift, camera);
  const G = houseGeos(), L = lineGeos();
  const M = useMemo(() => ({
    house: kitMeshes(G.built, "street"),
    clap: G.clap.map((g) => { const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 })); m.castShadow = true; m.receiveShadow = true; return m; }),
    line: kitMeshes(L.k, "street"),
    wires: kitMeshes(L.w, "street", [false, false]),
    roof: boxMat(shingleTex(), { scale: 1.6, rough: 0.9, bump: 0.6, color: "#c8c8c8" }),
    grass: boxMat(grassTex(), { scale: 0.3, rough: 0.97, color: "#e4e8d0" }),
    meadow: boxMat(grassTex(), { scale: 0.06, rough: 1, color: "#b4b890" }),
    road: boxMat(asphaltTex(), { scale: 0.35, rough: 0.92, color: "#ffffff" }),
    gravel: boxMat(gravelTex(), { scale: 0.7, rough: 0.95, color: "#ffffff" }),
    paint: new THREE.MeshStandardMaterial({ color: "#e8c64a", roughness: 0.7 }),
    edge: new THREE.MeshStandardMaterial({ color: "#e6e4dc", roughness: 0.7 }),
  }), [G, L]);
  const trees = useMemo(() => TREES.map((t) => ({ t, g: treeGeos(t.kind, t.seed, t.h) })), []);
  const shrubs = useMemo(() => shrubGeo().map((x) => { const mm = new THREE.Mesh(x, FOL().crown); mm.castShadow = true; mm.receiveShadow = true; return mm; }), []);
  const far = useMemo(() => {
    const d = farTrees();
    return instanced(farTreeGeo(), FOL().crown, d.mats, d.cols, [false, true]);
  }, []);
  const ridges = RIDGES.map((L2, i) => ({ ...L2, col: mixHex(L2.col, RIDGE_STORM[i], s * 0.85) }));
  // the storm deck slides in from behind the ridges toward the yard
  const deck = lerp(-1400, 0, roll);
  void st;
  return (
    <>
      <WorldLights mood={moodF} target={[0, 1.5, -2]} shadowSize={16} shadowMap={4096} />
      <Sky mood={mood} />
      <group position={[0, 0, 0]}><Clouds mood={mood} clouds={CLOUDS_FAIR} seed={3} opacity={1 - 0.8 * s} /></group>
      <group position={[0, 0, deck]}><Clouds mood={mood} clouds={CLOUDS_STORM} seed={7} opacity={0.15 + 0.85 * clamp(roll * 1.6)} /></group>
      {ridges.map((L2, i) => <mesh key={i} geometry={ridgeGeo([0, -4, 0], L2, -95, 95)} material={ridgeMat()} renderOrder={-4} />)}
      {/* ground */}
      <mesh material={M.meadow} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow><circleGeometry args={[700, 48]} /></mesh>
      <mesh material={M.grass} rotation={[-Math.PI / 2, 0, 0]} position={[3, 0, -4]} receiveShadow><planeGeometry args={[30, 32]} /></mesh>
      <mesh material={M.road} position={[YARD.road.x, 0.015, -100]} receiveShadow><boxGeometry args={[YARD.road.w, 0.07, 400]} /></mesh>
      {[-0.07, 0.07].map((dx) => <mesh key={dx} material={M.paint} position={[YARD.road.x + dx, 0.056, -100]}><boxGeometry args={[0.08, 0.012, 400]} /></mesh>)}
      {[-1, 1].map((sx) => <mesh key={sx} material={M.edge} position={[YARD.road.x + sx * (YARD.road.w / 2 - 0.2), 0.056, -100]}><boxGeometry args={[0.1, 0.012, 400]} /></mesh>)}
      <mesh material={M.gravel} position={[3.0, 0.012, -2.4]} receiveShadow><boxGeometry args={[11.2, 0.04, 2.5]} /></mesh>
      <mesh material={M.gravel} position={[8.9, 0.014, -6.4]} receiveShadow><boxGeometry args={[2.6, 0.04, 9.0]} /></mesh>
      {/* the house */}
      {M.house.map((m, i) => <primitive key={`h${i}`} object={m} />)}
      {M.clap.map((m, i) => <primitive key={`c${i}`} object={m} />)}
      {roofSlabs().map((g, i) => <mesh key={`r${i}`} geometry={g} material={M.roof} castShadow receiveShadow />)}
      {/* pole, transformer, wires, mailbox, fence */}
      {M.line.map((m, i) => <primitive key={`l${i}`} object={m} />)}
      {M.wires.map((m, i) => <primitive key={`w${i}`} object={m} />)}
      {/* trees, shrubs, far tree lines */}
      {trees.map(({ t, g }, i) => (
        <group key={`t${i}`} position={t.at} rotation={[0, t.rot, 0]}>
          <mesh geometry={g.bark} material={FOL().bark} castShadow receiveShadow />
          <mesh geometry={g.crown} material={FOL().crown} castShadow receiveShadow />
        </group>
      ))}
      {shrubs.map((m, i) => <primitive key={`s${i}`} object={m} />)}
      <primitive object={far} />
    </>
  );
};
