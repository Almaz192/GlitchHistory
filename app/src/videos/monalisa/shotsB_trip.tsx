// Video 02 v2 "Mona Lisa" — part B, scene 5 "the trap" [SEG.trap, SEG.prison) (owner: the shotsB agent). One slow
// move per shot, shots joined by dissolves (v2 camera rules):
//   b-train     1913: inside a train compartment (built here, toy scale): he sits by the window, a hand on the trunk
//               beside him, the snowy Alps (painted 2.5D layers) passing outside; he looks out, content
//   b-florence  (xfade) the hotel room: Florence through the open window (painted 2.5D layers: hills, the Duomo, the
//               campanile, the Palazzo Vecchio tower, the roofs), the camera drifts toward the window (parallax)
//   b-exam      (xfade) the director bends over the painting on the bed with a magnifier, the dealer watches, the two
//               exchange a look; the thief stands proud across the bed
//   b-knock     (xfade, hours later) evening, he lies on the bed; feet shadows under the door; the door shudders with
//               three knocks; he jolts upright
//   b-door      (cut on action) his view: the door swings open — two gendarmes in the lit corridor, faces visible
import React, { useEffect, useMemo } from "react";
import * as THREE from "three";
import type { Shot } from "../../engine/Stage";
import type { CamKey, V3 } from "../../engine/camera";
import { dolly } from "../../engine/camera";
import { LookRig } from "../../engine/rig";
import { useStage } from "../../engine/context";
import { Person, PersonProps } from "../../cast3d/Person";
import { DEALER, DIRECTOR, GENDARMES, MONA_EXPRS, THIEF_STREET } from "../../cast3d/cast_mona";
import { MONA_POSES } from "../../cast3d/poses_mona";
import type { PoseLayer } from "../../cast3d/rig";
import { atHand } from "../../cast3d/props_mona";
import { Trunk } from "../../world/louvre";
import { Kit, kitMeshes } from "../../world/louvre/kit";
import { AlpsWorld, HOTEL, HotelRoom, JBLOOM, JGRADES, JMOODS, railData, trainCam } from "../../world/journey";
import { KenneyTrain } from "./shotsB_kenney";
import { blendMood, sunAt } from "../../world/moods";
import { memo } from "../../world/util";
import { SEG, T } from "./timeline";
import { alpsFar, alpsMid, alpsNear, FLORENCE_PHOTO, paintMat, photoGeometry, PhotoRig } from "./shotsB_paint";
import { staticFile } from "remotion";
import { useAsset } from "../../engine/assets";
import {
  Candle, FramedPerson, Framed, HOTEL_EVE, MAGNIFY, Magnifier,
  bump, faceYaw, framedHead, headOf, inBed, jolts, lerp, mix3, sramp, toPersonSpace,
} from "./shotsB_kit";

const at = T.at;

// ================================================================ beats
export const BT = {
  viaduct: SEG.trap,                 // 908 (xfade from the trunk): the train on the viaduct, side-on
  train: at("florence") + 8,         // (coordinator 2026-11-30: the compartment shot is dropped — three 1-s shots in a row
                                     //  read as the "too fast" cutting the owner disliked; the viaduct now runs to Florence)
  florence: at("florence") + 8,      // xfade to the hotel window
  exam: at("but#2") + 6,             // the dealer + the director at the bed
  look: at("director") + 4,          // they exchange a look
  later: at("few") - 6,              // xfade: hours later, evening
  feet: at("police#2") - 12,         // feet shadows under the door
  knock: at("knocked"),              // knock knock knock
  jolt: at("knocked") + 6,           // cut on action: he jolts upright (his face, from the door side)
  door: at("knocked") + 20,          // cut: the door opens (his view)
  end: SEG.prison,                   // 1142
};
const KNOCKS = [BT.knock, BT.knock + 5, BT.knock + 10];

// ================================================================ b-viaduct: 1913, the train crosses the viaduct against the sky (Kenney CC0)
const trainS = (f: number) => railData().sA + 92 + (f - BT.viaduct) * 0.42;
const viaduct: Shot = {
  id: "b-viaduct", from: BT.viaduct, to: BT.florence, ink: false, look: "day", bloom: JBLOOM.alps, grade: JGRADES.alps, xfade: 12, smooth: 12,
  cam: trainCam({ sAt: trainS, f0: BT.viaduct, f1: BT.train + 12, back: [30, 24], side: [70, 66], up: [-2, -1.5], lookBack: [10, 8], fov: [28, 27] }),
  scene: ({ f, cam }) => (
    <>
      <AlpsWorld era={0} train={null} shadowTarget={cam.look} />
      <KenneyTrain f={f} sAt={trainS} />
    </>
  ),
};

// ================================================================ b-train: the compartment (toy scale: seat 0.24 m)
const CMP = { x0: -1.1, x1: 1.1, z0: -0.85, z1: 0.85, h: 2.1, win: { x0: -0.55, x1: 0.55, y0: 0.55, y1: 1.5 } };
const compartmentKit = () => memo("b2-compartment", () => {
  const k = new Kit(), wood = "#6a4630", woodL = "#8a6040", plush = "#7a2e2c", plushD = "#5e2422", brass = "#c9a24a";
  const { x0, x1, z0, z1, h, win } = CMP;
  // floor, ceiling, walls (the window wall in four pieces around the opening)
  k.box("matte", [x1 - x0 + 0.2, 0.06, z1 - z0 + 0.2], [0, -0.03, 0], "#4a3a2e");
  k.box("matte", [x1 - x0 + 0.2, 0.06, z1 - z0 + 0.2], [0, h + 0.03, 0], "#e6dcc6");
  k.box("satin", [0.08, h, z1 - z0], [x0 - 0.04, h / 2, 0], wood); k.box("satin", [0.08, h, z1 - z0], [x1 + 0.04, h / 2, 0], wood);
  k.box("satin", [x1 - x0, h, 0.08], [0, h / 2, z1 + 0.04], woodL);
  k.box("satin", [x1 - x0, win.y0, 0.08], [0, win.y0 / 2, z0 - 0.04], wood);
  k.box("satin", [x1 - x0, h - win.y1, 0.08], [0, (win.y1 + h) / 2, z0 - 0.04], wood);
  k.box("satin", [win.x0 - x0, win.y1 - win.y0, 0.08], [(x0 + win.x0) / 2, (win.y0 + win.y1) / 2, z0 - 0.04], wood);
  k.box("satin", [x1 - win.x1, win.y1 - win.y0, 0.08], [(x1 + win.x1) / 2, (win.y0 + win.y1) / 2, z0 - 0.04], wood);
  // window frame, sill, a leather strap, panel mouldings
  k.box("satin", [win.x1 - win.x0 + 0.1, 0.05, 0.16], [0, win.y0 - 0.02, z0 + 0.04], woodL, { r: 0.01 });
  for (const x of [win.x0, win.x1]) k.box("satin", [0.05, win.y1 - win.y0, 0.1], [x, (win.y0 + win.y1) / 2, z0 + 0.01], woodL);
  k.box("satin", [win.x1 - win.x0, 0.05, 0.1], [0, win.y1, z0 + 0.01], woodL);
  k.box("matte", [0.05, 0.4, 0.02], [0.32, win.y1 - 0.25, z0 + 0.06], "#5a3a26");
  for (const x of [-0.85, 0.85]) for (const y of [0.8, 1.6]) k.box("satin", [0.3, 0.5, 0.02], [x, y, z1 - 0.01], wood, { r: 0.01 });
  // two benches facing each other (seat 0.24, upholstered), luggage racks (brass rails)
  for (const s of [-1, 1]) {
    const bx = s * 0.85;
    k.box("matte", [0.5, 0.2, z1 - z0 - 0.02], [bx, 0.1, 0], wood);
    k.box("cloth", [0.5, 0.06, z1 - z0 - 0.04], [bx, 0.22, 0], plush, { r: 0.025 });
    k.box("cloth", [0.1, 0.72, z1 - z0 - 0.04], [s * 1.04, 0.62, 0], plushD, { r: 0.03 });
    for (let i = 0; i < 3; i++) k.box("cloth", [0.02, 0.6, 0.02], [s * 0.99, 0.62, -0.5 + i * 0.5], "#4a1c1a");
    for (const y of [1.62, 1.74]) k.rod("brass", [s * 0.98, y, z0 + 0.05], [s * 0.98, y, z1 - 0.05], 0.012, brass);
    k.box("matte", [0.3, 0.02, z1 - z0 - 0.1], [s * 0.94, 1.6, 0], "#3a2a20");
  }
  k.cyl("brass", 0.12, 0.08, 0.06, [0, h - 0.04, 0], brass, { seg: 16 });
  return k.build();
});
/** the Alps passing outside: three painted strips at three depths, scrolled with the train's speed */
const AlpsWindow: React.FC<{ f: number }> = ({ f }) => {
  const L = useMemo(() => {
    const mk = (t: THREE.Texture, key: string, tr: boolean, gain: number) => {
      const m = paintMat(t, key, tr, gain).clone(); m.map = t.clone(); m.map.wrapS = THREE.RepeatWrapping; m.map.needsUpdate = true;
      return m;
    };
    return { far: mk(alpsFar(), "af", false, 1.0), mid: mk(alpsMid(), "am", true, 0.95), near: mk(alpsNear(), "an", true, 0.8) };
  }, []);
  const t = f / 30;
  L.far.map!.offset.x = (t * 0.008) % 1; L.mid.map!.offset.x = (t * 0.05) % 1; L.near.map!.offset.x = (t * 0.42) % 1;
  L.far.map!.repeat.x = 1; L.mid.map!.repeat.x = 1; L.near.map!.repeat.x = 1;
  return (
    <group>
      <mesh material={L.far} position={[0, 7, -40]}><planeGeometry args={[110, 41]} /></mesh>
      <mesh material={L.mid} position={[0, -0.6, -12]}><planeGeometry args={[30, 7.5]} /></mesh>
      <mesh material={L.near} position={[0, -0.2, -3.2]} renderOrder={2}><planeGeometry args={[12, 3]} /></mesh>
    </group>
  );
};
const Compartment: React.FC<{ f: number }> = ({ f }) => {
  const meshes = useMemo(() => kitMeshes(compartmentKit(), "warm"), []);
  const glass = useMemo(() => new THREE.MeshStandardMaterial({ color: "#e8f0f0", transparent: true, opacity: 0.08, roughness: 0.05, depthWrite: false }), []);
  const sway = 0.004 * Math.sin(f * 0.9) + 0.003 * Math.sin(f * 2.3);   // the carriage rocks a little
  return (
    <group position={[0, sway, 0]}>
      {meshes.map((m, i) => <primitive key={i} object={m} />)}
      <mesh material={glass} position={[0, (CMP.win.y0 + CMP.win.y1) / 2, CMP.z0 - 0.02]} renderOrder={4}><planeGeometry args={[CMP.win.x1 - CMP.win.x0, CMP.win.y1 - CMP.win.y0]} /></mesh>
    </group>
  );
};
const RIDER_AT: V3 = [-0.82, 0.02, -0.4];
const TRUNK_AT: V3 = [-0.8, 0.25, 0.22];
function rider(f: number): PersonProps {
  const base: PersonProps = { spec: THIEF_STREET, position: RIDER_AT, rotationY: 90, t: f / 30 + 0.6 };
  const out = sramp(f, BT.train + 22, BT.train + 36);
  const glance = bump(f, BT.train + 6, BT.train + 12, BT.train + 20, BT.train + 28);
  const hand = toPersonSpace(base, [TRUNK_AT[0] + 0.12, TRUNK_AT[1] + 0.33, TRUNK_AT[2] - 0.18]);
  return {
    ...base, catchlight: 0.9, pose: [{ pose: MONA_POSES.sitUpright }],
    reachR: { hand: hand, pole: [-0.8, 0.3, -0.3], rot: [-70, 0, 0] },
    expr: [[MONA_EXPRS.proud, 0.7], [MONA_EXPRS.friendly, 0.4 * out], [MONA_EXPRS.wary, 0.4 * glance]],
    look: [-36 * glance + 50 * out, -14 * glance + 4 * out],
  };
}
const cabinCam: CamKey[] = [{ f: BT.train, pos: dolly([0.2, 1.2, 0.74], [0.02, 1.12, 0.46], BT.train, BT.florence + 12), look: (f) => mix3([-0.42, 0.95, -0.52], [-0.38, 0.98, -0.58], sramp(f, BT.train, BT.florence)), fov: 58 }];
const train: Shot = {
  id: "b-train", from: BT.train, to: BT.florence, ink: false, look: "day", bloom: 0.45, xfade: 12, smooth: 12, cam: cabinCam,
  grade: JGRADES.alps,
  dof: { blur: 4, focus: () => headOf(rider(BT.train + 30)) },
  scene: ({ f }) => (
    <>
      <LookRig look="day" sunWorld={[0.35, 0.55, -0.76]} target={[0, 0.8, 0]} shadowSize={3} fillI={0.75} keyI={2.6} bg="#b9d3ee" fog={undefined} />
      <Compartment f={f} />
      <AlpsWindow f={f} />
      <group position={TRUNK_AT} scale={0.6}><Trunk at={[0, 0, 0]} yaw={Math.PI / 2} lid={0} painting={false} /></group>
      <Person {...rider(f)} />
    </>
  ),
};

// ================================================================ Florence through the hotel window (painted 2.5D layers)
const W = HOTEL.windowCentre;
const photoLoader = new THREE.TextureLoader();
const PHOTO_RIG: PhotoRig = { eye: [0.55, 1.82, -0.2], anchor: [0.57, 0.514], elev: -1.5, hfov: 76, aspect: 2048 / 1005 };
/** Florence out of the hotel window: the 1897 photochrom on a depth-displaced plane (gentle parallax), a beige sky
 *  backdrop matching its sky behind it; gain / tint dim it for the evening */
const FlorenceView: React.FC<{ gain?: number; tint?: string }> = ({ gain = 0.94, tint = "#fff4e6" }) => {
  const tex = useAsset<THREE.Texture>(`tex:${FLORENCE_PHOTO}`, async () => {
    const t = await photoLoader.loadAsync(staticFile(FLORENCE_PHOTO));
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return t;
  });
  const geo = useMemo(() => photoGeometry(PHOTO_RIG), []);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ map: tex, fog: false, side: THREE.DoubleSide }), [tex]);
  const sky = useMemo(() => new THREE.MeshBasicMaterial({ color: "#dcd0b4", fog: false }), []);
  mat.color.set(tint).multiplyScalar(gain); sky.color.set("#dcd0b4").multiply(new THREE.Color(tint)).multiplyScalar(gain);
  return (
    <>
      <mesh material={sky} position={[0, 60, 700]} rotation={[0, Math.PI, 0]}><planeGeometry args={[3000, 1400]} /></mesh>
      {tex ? <mesh geometry={geo} material={mat} frustumCulled={false} /> : null}
    </>
  );
};
/** HotelRoom's own door leaf can't swing, so for the knock shots we hide it (its cached geometry's draw range, set in
 *  render; every hotel shot sets it explicitly, the unmount restores it) and draw our own leaf that shudders and opens */
const HotelDoorCtl: React.FC<{ hide: boolean }> = ({ hide }) => {
  const g = memo<unknown>("jflo-door", () => null);
  if (g instanceof THREE.BufferGeometry) g.setDrawRange(0, hide ? 0 : Infinity);
  useEffect(() => () => { if (g instanceof THREE.BufferGeometry) g.setDrawRange(0, Infinity); }, [g]);
  return null;
};
const D = HOTEL.door;   // west wall x = -hx, centre z, width, height; hinge on the +z side, opens into the room
const DoorLeaf: React.FC<{ open: number; jolt: number }> = ({ open, jolt }) => {
  const meshes = useMemo(() => {
    const k = new Kit(), c = "#5a3a22", p = "#6a4630";
    k.box("satin", [0.05, D.h - 0.04, D.w - 0.02], [0.025, D.h / 2, -(D.w - 0.02) / 2], c, { r: 0.01 });
    for (const y of [0.55, 1.55]) for (const z of [-0.25, -0.65]) k.box("satin", [0.02, y < 1 ? 0.75 : 0.95, 0.3], [0.058, y, z], p, { r: 0.008 });
    k.sphere("brass", 0.035, [0.09, 1.05, -(D.w - 0.1)], "#c9a24a");
    return kitMeshes(k.build(), "warm");
  }, []);
  const hinge: V3 = [-HOTEL.hx - 0.04 + 0.006 * jolt, 0, D.z + D.w / 2 - 0.01];
  return <group position={hinge} rotation={[0, -open * 1.62 - 0.018 * jolt, 0.004 * jolt]}>{meshes.map((m, i) => <primitive key={i} object={m} />)}</group>;
};
/** the corridor behind the door: plaster walls, a wall lamp near the door (lights the gendarmes' faces) */
const Corridor: React.FC<{ police: number; f: number }> = ({ police, f }) => {
  const meshes = useMemo(() => {
    const k = new Kit(), pl = "#cdbf9f";
    k.box("matte", [2.0, 0.1, 2.6], [-3.4, -0.05, -0.7], "#7a5a40");
    k.box("matte", [0.1, 2.8, 2.6], [-4.4, 1.4, -0.7], pl);
    k.box("matte", [2.0, 2.8, 0.1], [-3.4, 1.4, 0.6], pl); k.box("matte", [2.0, 2.8, 0.1], [-3.4, 1.4, -2.0], pl);
    k.box("matte", [2.0, 0.1, 2.6], [-3.4, 2.85, -0.7], "#e2d6bc");
    k.box("matte", [2.0, 0.9, 0.02], [-3.4, 0.45, 0.54], "#8a6a4a"); k.box("matte", [0.02, 0.9, 2.6], [-4.34, 0.45, -0.7], "#8a6a4a");
    k.cyl("brass", 0.05, 0.07, 0.12, [-2.7, 1.95, 0.5], "#c9a24a", { seg: 12 });
    return kitMeshes(k.build(), "warm");
  }, []);
  const bulb = useMemo(() => new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffd6a0").multiplyScalar(4) }), []);
  return (
    <>
      {meshes.map((m, i) => <primitive key={i} object={m} />)}
      <mesh material={bulb} position={[-2.7, 2.07, 0.46]}><sphereGeometry args={[0.06, 14, 10]} /></mesh>
      <pointLight position={[-2.72, 2.0, 0.3]} color="#ffd2a0" intensity={5} distance={6} decay={1.7} />
      {police > 0 ? GENDARMES.map((g, i) => (
        <Person key={g.id} spec={g} position={[-2.78 - i * 0.18, 0, -0.98 + i * 0.6]} rotationY={92 - i * 18} pose="stand" t={f / 30 + i * 0.7} expr={[["stern", 1], ["suspicious", 0.4]]} look={[i ? 8 : -6, -4]} catchlight={0.9} />
      )) : null}
    </>
  );
};
/** an oil lamp on the little table by the window (the evening's light source) */
const TableLamp: React.FC<{ f: number }> = ({ f }) => <Candle at={[1.68, 0.735, 1.3]} k={1} f={f} I={2.6} shadow={false} />;

const florenceCam: CamKey[] = [{ f: BT.florence, pos: dolly([0.2, 1.78, -0.75], [0.8, 1.86, 0.45], BT.florence, BT.exam + 10), look: (f) => mix3([1.0, 4.5, 60], [0.3, 4.7, 60], sramp(f, BT.florence, BT.exam + 10)), fov: 44 }];
const florence: Shot = {
  id: "b-florence", from: BT.florence, to: BT.exam, ink: false, look: "golden", bloom: JBLOOM.florence, grade: JGRADES.florence, xfade: 12, smooth: 12,
  cam: florenceCam, dof: { blur: 2.2, focus: 2.6 },
  scene: () => (
    <>
      <HotelRoom city={false} silk={1} />
      <HotelDoorCtl hide={false} />
      <FlorenceView />
    </>
  ),
};

// ================================================================ b-exam: the dealer and the director with the magnifier
const PNT = HOTEL.painting;
const DIR_AT: V3 = [1.45, 0, -0.95], DEAL_AT: V3 = [1.5, 0, -0.2], THIEF_AT: V3 = [-0.62, 0, -0.9];
function director(f: number): PersonProps {
  const look = bump(f, BT.look, BT.look + 8, BT.later - 4, BT.later + 4);
  return {
    spec: DIRECTOR, position: DIR_AT, rotationY: -90, t: f / 30 + 0.4, catchlight: 0.8,
    pose: [{ pose: "stand" }, { pose: MAGNIFY, w: 1 - 0.6 * look }],
    expr: [[MONA_EXPRS.focused, 1 - look], [MONA_EXPRS.wary, look], ["suspicious", 0.5 * look]],
    look: [38 * look, 8 * look],
    attach: (M) => <Magnifier matrix={atHand(M, "R", [0.0, 0.02, 0.04], [-1.3, 0, 0])} />,
  };
}
function dealer(f: number): PersonProps {
  const look = bump(f, BT.look + 3, BT.look + 10, BT.later - 4, BT.later + 4);
  return {
    spec: DEALER, position: DEAL_AT, rotationY: faceYaw(DEAL_AT, [PNT[0], 0, PNT[2]]), t: f / 30 + 1.1, catchlight: 0.8,
    pose: [{ pose: "stand" }, { pose: MONA_POSES.handsBack, mask: "arms" }, { pose: { spine: [12, 0, 0], neck: [6, 0, 0] }, w: 1 - 0.6 * look, mask: "trunk" }],
    expr: [[MONA_EXPRS.wary, 0.7 + 0.3 * look], ["suspicious", look]], look: [-30 * look, -8 + 10 * look],
  };
}
function thiefH(f: number): PersonProps {
  return {
    spec: THIEF_STREET, position: THIEF_AT, rotationY: 90, t: f / 30 + 2.2, pose: MONA_POSES.handsOnHips, catchlight: 0.8,
    expr: [[MONA_EXPRS.proud, 1]], look: [-12, 8],
  };
}
const DIRH = (f: number): V3 => headOf(director(f));
const examCam: CamKey[] = [{ f: BT.exam, pos: dolly([-0.62, 1.62, 1.22], [-0.3, 1.5, 0.72], BT.exam, BT.later + 10), look: (f) => mix3([0.55, 0.98, -0.72], DIRH(f), sramp(f, BT.exam, BT.later)), fov: (f) => lerp(50, 44, sramp(f, BT.exam, BT.later)) }];
const exam: Shot = {
  id: "b-exam", from: BT.exam, to: BT.later, ink: false, look: "golden", bloom: JBLOOM.florence, grade: JGRADES.florence, xfade: 12, smooth: 12,
  cam: examCam,
  dof: { blur: 5, focus: (f) => mix3(DIRH(f), [PNT[0], PNT[1], PNT[2]], 0.3) },
  scene: ({ f }) => (
    <>
      <HotelRoom city={false} silk={1} />
      <HotelDoorCtl hide={false} />
      <FlorenceView />
      <Person {...director(f)} />
      <Person {...dealer(f)} />
      <Person {...thiefH(f)} />
    </>
  ),
};

// ================================================================ b-knock: evening, reclining, feet under the door, the door shudders, he jolts up
const EVE = blendMood(JMOODS.florence, { ...JMOODS.florence, sunDir: sunAt(176, 4), sunCol: "#ff8a5a", sunI: 2.0, hemiI: 0.62, hemiSky: "#8a90b0", glowI: 0.4, zenith: "#4a5a86", horizon: "#e89a7a" }, 1);
const BED_HIP: V3 = [HOTEL.bed.x, 0.73, -0.92];
function lying(f: number): Framed {
  const up = sramp(f, BT.knock + 7, BT.knock + 15);
  const content = 1 - sramp(f, BT.knock, BT.knock + 3);
  const turn = sramp(f, BT.knock + 6, BT.knock + 16);
  return {
    pivot: BED_HIP, pivotLocal: [0, 0.5, 0], tilt: lerp(70, 0, up), yaw: 0,
    p: {
      spec: THIEF_STREET, pose: inBed(lerp(20, 90, up), up < 0.4 ? 1 : 0), t: f / 30 + 0.3, catchlight: 0.9,
      expr: [["relieved", content * (1 - sramp(f, BT.feet - 10, BT.feet))], [MONA_EXPRS.proud, content * sramp(f, BT.feet - 10, BT.feet)], [MONA_EXPRS.shocked, 1 - content]],
      look: [-62 * turn, -6 + 8 * (1 - up)], blink: f < BT.feet - 14 ? 1 : f < BT.knock + 30 && f > BT.knock ? 0 : undefined,
    },
  };
}
const LHEAD = (f: number): V3 => framedHead(lying(f));
const knockCam: CamKey[] = [{ f: BT.later, pos: dolly([1.55, 2.3, -1.78], [1.45, 2.12, -1.68], BT.later, BT.jolt), look: [-1.2, 0.62, -0.78], fov: 50 }];
const knock: Shot = {
  id: "b-knock", from: BT.later, to: BT.jolt, ink: false, look: "golden", bloom: 0.75, xfade: 14, smooth: 12, cam: knockCam,
  grade: HOTEL_EVE,
  dof: { blur: 3, focus: [-1.0, 0.8, -0.8] },
  scene: ({ f }) => (
    <>
      <HotelRoom city={false} silk={0} mood={EVE} feet={sramp(f, BT.feet, BT.feet + 10)} />
      <HotelDoorCtl hide />
      <DoorLeaf open={0} jolt={jolts(f, KNOCKS, 7)} />
      <Corridor police={0} f={f} />
      <FlorenceView gain={0.5} tint="#a8b0d0" />
      <TableLamp f={f} />
      <FramedPerson o={lying(f)} />
    </>
  ),
};
// ================================================================ b-jolt: cut on action — his face from the door side as he jolts upright
const joltCam: CamKey[] = [{ f: BT.jolt, pos: dolly([-1.22, 1.38, -0.28], [-1.12, 1.4, -0.36], BT.jolt, BT.door), look: (f) => mix3(LHEAD(f), [0.45, 1.42, -0.95], 0.5), fov: 40 }];
const jolt: Shot = {
  id: "b-jolt", from: BT.jolt, to: BT.door, ink: false, look: "golden", bloom: 0.75, smooth: 12, cam: joltCam,
  grade: HOTEL_EVE,
  dof: { blur: 4, focus: (f) => LHEAD(f) },
  scene: ({ f }) => (
    <>
      <HotelRoom city={false} silk={0} mood={EVE} feet={1} />
      <HotelDoorCtl hide />
      <DoorLeaf open={0} jolt={jolts(f, KNOCKS, 7)} />
      <Corridor police={0} f={f} />
      <FlorenceView gain={0.5} tint="#a8b0d0" />
      <TableLamp f={f} />
      <FramedPerson o={lying(f)} />
    </>
  ),
};
// ================================================================ b-door: his view — the door opens on the gendarmes
const doorCam: CamKey[] = [{ f: BT.door, pos: dolly([0.12, 1.44, -0.86], [-0.08, 1.4, -0.84], BT.door, BT.end), look: [-2.6, 1.28, -0.68], fov: 40 }];
const door: Shot = {
  id: "b-door", from: BT.door, to: BT.end, ink: false, look: "golden", bloom: 0.8, smooth: 12, cam: doorCam,
  grade: HOTEL_EVE,
  dof: { blur: 3, focus: [-2.8, 1.3, -0.7] },
  scene: ({ f }) => (
    <>
      <HotelRoom city={false} silk={0} mood={EVE} feet={1} />
      <HotelDoorCtl hide />
      <DoorLeaf open={sramp(f, BT.door + 1, BT.door + 13)} jolt={0} />
      <Corridor police={1} f={f} />
      <FlorenceView gain={0.5} tint="#a8b0d0" />
      <TableLamp f={f} />
      <FramedPerson o={lying(f)} />
    </>
  ),
};

export const tripShots = (): Shot[] => [viaduct, florence, exam, knock, jolt, door];   // `train` (compartment) kept in code, unused
void LHEAD; void useStage; void lerp;
