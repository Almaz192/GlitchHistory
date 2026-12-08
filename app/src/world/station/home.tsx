// <FamilyHome f flash />: shot 7b, a 1970s home at night in a thunderstorm, seen from the KITCHEN (reverse angle):
// he sits alone at the kitchen table in the foreground under a warm pendant; through the wide doorway (z = -1.8) the
// living room: warm orange-brown wallpaper, a plaid sofa facing the doorway with the family huddled on it, a tall
// floor lamp (the warm key), a braided rug, the storm window (rain, flashes) in the front wall behind the sofa.
// Kitchen: avocado fridge, harvest-gold counters and cabinets along the back wall (z = KZ).
import React, { useMemo } from "react";
import * as THREE from "three";
import { LvLights } from "../louvre/lights";
import { boxMat, kitMeshes } from "../louvre/kit";
import { useCamRange } from "../util";
import { Kit, V3, memo, xf, canvasTex, rng, floorTex, rugTex, glowTex, clamp, addWindow } from "./kit";

const X0 = -2.6, X1 = 2.6, ZB = -1.8, Z1 = 3.2, HT = 2.4, KZ = -5.8, KX = 0.3;   // KX: the kitchen's left wall
// REVERSE ANGLE (7b r3): the camera is in the kitchen looking +z through the doorway into the living room. He sits at
// the kitchen table in the foreground (facing the camera, his back to the doorway); the family's sofa faces the
// doorway (-z) on the far side of the living room, under the floor lamp, the storm window in the front wall behind it.
export const HOME = {
  door: { x0: 0.45, x1: 2.15, h: 2.05 },
  /** sofa facing -z (toward the kitchen doorway), its back to the front wall */
  sofa: { x0: 0.15, x1: 2.25, z: 1.0, seat: 0.22 },
  lamp: [-0.22, 1.55, 1.05] as V3,
  /** living-room window in the FRONT wall (z = Z1), behind the sofa */
  win: { x0: 0.45, x1: 1.75, y0: 0.95, y1: 1.95 },
  /** his kitchen chair (sitter origin; he faces -z, toward the camera) and the table in front of him */
  hero: [1.65, 0, -2.7] as V3,
  table: { x: 1.35, z: -3.25, top: 0.5, w: 1.3, d: 0.9 },
  /** the pendant over the table */
  pend: [1.85, 1.75, -3.1] as V3,
};
const wallpaperTex = () => canvasTex("st-wallpaper", 256, 256, (g, W, H) => {
  g.fillStyle = "#c8863e"; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const x = i * 64 + (j % 2) * 32, y = j * 64;
    g.fillStyle = "#a8642a"; g.beginPath(); g.ellipse(x + 32, y + 32, 22, 28, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#e0a85a"; g.beginPath(); g.ellipse(x + 32, y + 32, 12, 16, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#7a4a22"; g.beginPath(); g.arc(x + 32, y + 32, 5, 0, Math.PI * 2); g.fill();
  }
});
const kitchenWallTex = () => canvasTex("st-kwall", 128, 128, (g, W, H) => {
  g.fillStyle = "#e6dcb8"; g.fillRect(0, 0, W, H);
  g.strokeStyle = "rgba(160,140,100,0.35)"; g.lineWidth = 2;
  for (let x = 0; x <= W; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
  for (let y = 0; y <= H; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
});
const plaidTex = () => canvasTex("st-plaid", 128, 128, (g, W, H) => {
  g.fillStyle = "#7a5a32"; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 4; i++) { g.fillStyle = "rgba(160,110,50,0.6)"; g.fillRect(i * 32 + 6, 0, 12, H); g.fillRect(0, i * 32 + 6, W, 12); g.fillStyle = "rgba(70,90,50,0.5)"; g.fillRect(i * 32 + 22, 0, 4, H); g.fillRect(0, i * 32 + 22, W, 4); }
});
const stormWin = () => canvasTex("st-home-storm", 256, 256, (g, W, H) => {
  const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, "#141a28"); gr.addColorStop(0.7, "#26304a"); gr.addColorStop(1, "#0c1210");
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  const r = rng(8);
  for (let i = 0; i < 18; i++) { g.fillStyle = "#0e1612"; g.beginPath(); g.ellipse(r() * W, H * 0.78 + r() * 20, 18 + r() * 20, 30 + r() * 30, 0, 0, Math.PI * 2); g.fill(); }
  g.strokeStyle = "rgba(150,170,210,0.16)"; g.lineWidth = 1;
  for (let i = 0; i < 120; i++) { const x = r() * W, y = r() * H; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 3, y + 18 + r() * 14); g.stroke(); }
}, { wrap: false });

const homeGeos = () => memo("st-home", () => {
  const k = new Kit(), cloth = new Kit();
  // sofa: plaid cushions on a wooden frame, seat top 0.22 (toy scale), back to 0.62, rolled arms
  const S = HOME.sofa, sw = S.x1 - S.x0, sx = (S.x0 + S.x1) / 2;
  cloth.box("cloth", [sw, 0.12, 0.5], [sx, 0.16, S.z - 0.02], "#ffffff", { r: 0.04 });
  cloth.box("cloth", [sw, 0.6, 0.18], [sx, 0.5, S.z + 0.26], "#ffffff", { r: 0.06 });
  for (const x of [S.x0 - 0.08, S.x1 + 0.08]) cloth.box("cloth", [0.2, 0.46, 0.64], [x, 0.27, S.z + 0.02], "#ffffff", { r: 0.08 });
  k.box("satin", [sw + 0.32, 0.1, 0.62], [sx, 0.05, S.z + 0.03], "#4a2e1a");
  // floor lamp: base, pole, pleated shade
  const [lx, ly, lz] = HOME.lamp;
  k.cyl("brass", 0.14, 0.16, 0.03, [lx, 0.015, lz], "#7a6440", { seg: 20 });
  k.cyl("brass", 0.014, 0.014, ly, [lx, ly / 2, lz], "#9a8050", { seg: 8 });
  // console TV (off) at the right front, end table with a phone
  k.box("satin", [0.42, 0.42, 0.42], [2.62 - 0.21 - 0.02, 0.21, 0.9], "#6a4426");
  k.box("satin", [0.16, 0.08, 0.2], [2.38, 0.46, 0.9], "#d0b048", { r: 0.02 });
  // the doorway casing (into the kitchen)
  const D = HOME.door;
  for (const x of [D.x0 - 0.05, D.x1 + 0.05]) k.box("satin", [0.1, D.h + 0.05, 0.16], [x, D.h / 2, ZB], "#6a4426");
  k.box("satin", [D.x1 - D.x0 + 0.2, 0.1, 0.16], [(D.x0 + D.x1) / 2, D.h + 0.05, ZB], "#6a4426");
  // living-room window casing on the back wall
  const Wn = HOME.win;
  const wcx = (Wn.x0 + Wn.x1) / 2;
  addWindow(k, 0, Wn.y0, Wn.x1 - Wn.x0, Wn.y1 - Wn.y0, { trim: "#efe6d2", m: xf([wcx, 0, Z1], [0, Math.PI, 0]), muntins: [1, 1] });
  // curtains (orange) pulled to the sides, a rod above
  for (const x of [Wn.x0 - 0.2, Wn.x1 + 0.2]) cloth.box("cloth", [0.3, 1.75, 0.07], [x, 1.12, Z1 - 0.1], "#d88a3a", { r: 0.03 });
  k.rod("brass", [Wn.x0 - 0.45, 2.1, Z1 - 0.1], [Wn.x1 + 0.45, 2.1, Z1 - 0.1], 0.012, "#9a8050");
  // kitchen: fridge, counter run with cabinets, table + chairs, pendant lamp, window
  k.box("satin", [0.6, 1.55, 0.6], [KX + 0.38, 0.775, KZ + 0.35], "#8a9a4a", { r: 0.05 });
  k.box("iron", [0.03, 0.4, 0.04], [KX + 0.6, 1.1, KZ + 0.67], "#c8c8c8");
  k.box("satin", [1.8, 0.5, 0.55], [1.9, 0.25, KZ + 0.3], "#9a6a3a");
  k.box("satin", [1.84, 0.04, 0.58], [1.9, 0.52, KZ + 0.3], "#d8a838");
  k.box("satin", [1.8, 0.5, 0.32], [1.9, 1.5, KZ + 0.17], "#9a6a3a");
  const T = HOME.table;
  k.box("satin", [T.w, 0.035, T.d], [T.x, T.top - 0.0175, T.z], "#e8e0c8", { r: 0.01 });
  k.box("iron", [T.w + 0.02, 0.03, T.d + 0.02], [T.x, T.top - 0.05, T.z], "#b8b8b0");
  for (const sxx of [-1, 1]) for (const sz of [-1, 1]) k.cyl("iron", 0.015, 0.015, T.top - 0.06, [T.x + sxx * (T.w / 2 - 0.06), (T.top - 0.06) / 2, T.z + sz * (T.d / 2 - 0.06)], "#c8c8c8");
  const [hx, , hz] = HOME.hero;
  k.box("satin", [0.34, 0.04, 0.32], [hx, 0.2, hz + 0.03], "#c84a2a", { r: 0.02 });
  for (const sxx of [-1, 1]) for (const sz of [-1, 1]) k.cyl("iron", 0.012, 0.012, 0.18, [hx + sxx * 0.14, 0.09, hz + 0.03 + sz * 0.13], "#c8c8c8");
  k.box("satin", [0.34, 0.22, 0.04], [hx, 0.48, hz + 0.2], "#c84a2a", { r: 0.02 });
  for (const sxx of [-1, 1]) k.cyl("iron", 0.012, 0.012, 0.3, [hx + sxx * 0.14, 0.35, hz + 0.2], "#c8c8c8");
  const [qx, qy, qz] = HOME.pend;
  k.rod("iron", [qx, HT, qz], [qx, qy + 0.07, qz], 0.006, "#2a2a2a");
  k.cyl("satin", 0.06, 0.2, 0.18, [qx, qy - 0.02, qz], "#d0a030", { seg: 20, open: true });
  k.cyl("satin", 0.05, 0.05, 0.12, [T.x + 0.45, T.top + 0.06, T.z - 0.18], "#f0ece0", { seg: 14 });          // a mug
  return { k: k.build(), cloth: cloth.build() };
});

export const FamilyHome: React.FC<{ f: number; flash?: number }> = ({ f, flash = 0 }) => {
  useCamRange(0.05, 80);
  void f;
  const G = homeGeos();
  const M = useMemo(() => ({
    k: kitMeshes(G.k, "warm"),
    sofa: new THREE.Mesh(G.cloth.cloth, boxMat(plaidTex(), { scale: 3.5, rough: 0.95, vcol: true })),
    paper: boxMat(wallpaperTex(), { scale: 2.2, rough: 0.9, color: "#e8dccc" }),
    kwall: boxMat(kitchenWallTex(), { scale: 4, rough: 0.6, color: "#d8d4c4" }),
    floor: boxMat(floorTex("st-home-floor", "#7a4a2a"), { scale: 0.9, rough: 0.5, bump: 0.3, env: "warm", envI: 0.2, color: "#d8c8b8" }),
    lino: boxMat(kitchenWallTex(), { scale: 2.5, rough: 0.5, color: "#c8b888" }),
    ceil: new THREE.MeshStandardMaterial({ color: "#d8cfc0", roughness: 0.95 }),
    rug: new THREE.MeshStandardMaterial({ map: rugTex(), roughness: 1, transparent: true, alphaTest: 0.5 }),
    shade: new THREE.MeshStandardMaterial({ color: "#f2e2c0", emissive: "#ffcf8a", emissiveIntensity: 1.4, roughness: 0.9, side: THREE.DoubleSide }),
    halo: new THREE.MeshBasicMaterial({ map: glowTex(), color: "#ffc070", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.35 }),
    storm: new THREE.MeshBasicMaterial({ map: stormWin(), fog: false }),
    glass: new THREE.MeshStandardMaterial({ color: "#a8b8c8", transparent: true, opacity: 0.1, roughness: 0.05, depthWrite: false }),
    pend: new THREE.MeshBasicMaterial({ color: "#ffe0a8" }),
  }), [G]);
  M.sofa.castShadow = true; M.sofa.receiveShadow = true;
  const F = clamp(flash), sk = 1 + 3 * F;
  M.storm.color.setRGB(sk, sk, sk * 1.1);
  const D = HOME.door, W = HOME.win;
  const [lx, ly, lz] = HOME.lamp;
  return (
    <>
      <LvLights
        sun={{ dir: [0.2, 0.55, 1], col: "#9fb2d8", I: 0.25 + 4 * F, target: [1.2, 0.6, 0.6], size: 3.6, map: 2048 }}
        hemi={{ sky: "#7a6a58", ground: "#2a1e16", I: 0.55 + 0.4 * F }}
        bg="#0e121c"
        points={[
          { at: [lx, ly - 0.05, lz + 0.05], col: "#ffc27a", I: 6.5, dist: 6, decay: 2, shadow: true },
          { at: [HOME.pend[0], HOME.pend[1] - 0.1, HOME.pend[2]], col: "#ffd9a8", I: 0.95, dist: 3.2, decay: 2 },
          // his face: a soft warm fill from the camera side; the family: a warm fill in front of the sofa
          { at: [1.45, 1.35, -4.5], col: "#ffe6cc", I: 0.6, dist: 2.2, decay: 2 },
          { at: [1.6, 1.2, KZ + 0.9], col: "#8fa4d0", I: 0.3 + 2 * F, dist: 3, decay: 2 },
          { at: [1.1, 1.5, -0.3], col: "#ffd0a0", I: 1.8, dist: 3.4, decay: 2 },
          { at: [(W.x0 + W.x1) / 2, 1.45, Z1 - 0.35], col: "#b8c8ff", I: 0.05 + 7 * F, dist: 6, decay: 2 },
        ]} />
      {/* living room shell */}
      <mesh material={M.floor} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, (ZB + Z1) / 2]} receiveShadow><planeGeometry args={[X1 - X0, Z1 - ZB]} /></mesh>
      <mesh material={M.ceil} rotation={[Math.PI / 2, 0, 0]} position={[0, HT, (ZB + Z1) / 2]}><planeGeometry args={[X1 - X0, Z1 - ZB]} /></mesh>
      <mesh material={M.ceil} rotation={[Math.PI / 2, 0, 0]} position={[(KX + 2.86) / 2, HT, (KZ + ZB) / 2]}><planeGeometry args={[2.86 - KX, ZB - KZ]} /></mesh>
      {/* back wall (the doorway into the kitchen) */}
      <mesh material={M.paper} position={[(X0 + D.x0) / 2, HT / 2, ZB - 0.06]} receiveShadow><boxGeometry args={[D.x0 - X0, HT, 0.12]} /></mesh>
      <mesh material={M.paper} position={[(D.x1 + X1) / 2, HT / 2, ZB - 0.06]} receiveShadow><boxGeometry args={[X1 - D.x1, HT, 0.12]} /></mesh>
      <mesh material={M.paper} position={[(D.x0 + D.x1) / 2, (D.h + HT) / 2, ZB - 0.06]}><boxGeometry args={[D.x1 - D.x0, HT - D.h, 0.12]} /></mesh>
      {/* front wall with the storm window behind the sofa */}
      <mesh material={M.paper} position={[(X0 + W.x0) / 2, HT / 2, Z1 + 0.06]} receiveShadow><boxGeometry args={[W.x0 - X0, HT, 0.12]} /></mesh>
      <mesh material={M.paper} position={[(W.x1 + X1) / 2, HT / 2, Z1 + 0.06]} receiveShadow><boxGeometry args={[X1 - W.x1, HT, 0.12]} /></mesh>
      <mesh material={M.paper} position={[(W.x0 + W.x1) / 2, W.y0 / 2, Z1 + 0.06]} receiveShadow><boxGeometry args={[W.x1 - W.x0, W.y0, 0.12]} /></mesh>
      <mesh material={M.paper} position={[(W.x0 + W.x1) / 2, (W.y1 + HT) / 2, Z1 + 0.06]}><boxGeometry args={[W.x1 - W.x0, HT - W.y1, 0.12]} /></mesh>
      <mesh material={M.storm} position={[(W.x0 + W.x1) / 2, 1.3, Z1 + 3]} rotation={[0, Math.PI, 0]}><planeGeometry args={[6, 4]} /></mesh>
      <mesh material={M.glass} position={[(W.x0 + W.x1) / 2, (W.y0 + W.y1) / 2, Z1 + 0.035]} renderOrder={4}><planeGeometry args={[W.x1 - W.x0, W.y1 - W.y0]} /></mesh>
      {/* left wall */}
      <mesh material={M.paper} position={[X0 - 0.06, HT / 2, (ZB + Z1) / 2]} receiveShadow><boxGeometry args={[0.12, HT, Z1 - ZB]} /></mesh>
      <mesh material={M.paper} position={[X1 + 0.06, HT / 2, (ZB + Z1) / 2]}><boxGeometry args={[0.12, HT, Z1 - ZB]} /></mesh>
      {/* kitchen shell: floor (lino, 1 mm below the living room boards so the seam never fights), walls, window */}
      <mesh material={M.lino} rotation={[-Math.PI / 2, 0, 0]} position={[(KX + 2.86) / 2, -0.001, (KZ + ZB) / 2]} receiveShadow><planeGeometry args={[2.86 - KX, ZB - KZ]} /></mesh>
      <mesh material={M.kwall} position={[(KX + 2.86) / 2, HT / 2, KZ - 0.06]} receiveShadow><boxGeometry args={[2.86 - KX, HT, 0.12]} /></mesh>
      <mesh material={M.kwall} position={[KX - 0.06, HT / 2, (KZ + ZB) / 2 - 0.06]}><boxGeometry args={[0.12, HT, ZB - KZ - 0.12]} /></mesh>
      <mesh material={M.kwall} position={[2.86, HT / 2, (KZ + ZB) / 2]}><boxGeometry args={[0.12, HT, ZB - KZ]} /></mesh>
      {/* rug (2 mm above the boards), lamp shade + its glow */}
      <mesh material={M.rug} rotation={[-Math.PI / 2, 0, 0]} position={[1.2, 0.003, 0.0]} receiveShadow><planeGeometry args={[2.6, 1.7]} /></mesh>
      <mesh material={M.shade} position={[lx, ly, lz]}><cylinderGeometry args={[0.13, 0.22, 0.28, 24, 1, true]} /></mesh>
      <mesh material={M.halo} position={[lx + 0.05, ly, lz - 0.3]} renderOrder={6}><planeGeometry args={[1.0, 1.0]} /></mesh>
      <mesh material={M.pend} position={[HOME.pend[0], HOME.pend[1] - 0.06, HOME.pend[2]]}><sphereGeometry args={[0.04, 12, 8]} /></mesh>
      {M.k.map((m, i) => <primitive key={i} object={m} />)}
      <primitive object={M.sofa} />
    </>
  );
};
