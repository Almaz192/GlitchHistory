// GhMonaCast: the video 02 cast / props / crowd test sheets (not part of a video). One sheet per 10 frames:
//   0 lineup | 10 thief poses | 20 thief expressions | 30 other people in action | 40 props | 50 1911 queue to the
//   empty wall | 60 modern phones-up crowd | 70 thousands far away (stress) | 80 skirts in motion (side views) |
//   90 backs (crowd silhouettes)
// Stills: 0 10 20 30 40 50 60 70 80 90
import React, { useMemo } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { Shots, Shot, CamState, applyCamera, useSceneState, untone, HAND } from "../engine";
import { Person, PersonProps } from "./Person";
import { V3, SIT_LOG_SEAT, Mats } from "./rig";
import { EXPRS } from "./face";
import { THIEF, THIEF_STREET, WORKER, PAINTER, GENDARMES, INSPECTORS, POET, YOUNG_ARTIST, DEALER, DIRECTOR, LEONARDO, HELPERS, THIEVES_2025, MONA_EXPRS } from "./cast_mona";
import { MONA_POSES, MONA_REACH, walkCareful, knock, openTrunk } from "./poses_mona";
import { MonaLisa, WallHooks, PaperOrder, Newspaper, ToolBag, Easel, Palette, Brush, Phone, Parasol, Staff, Trunk, HiddenPainting, TRUNK, MONA, inHands, atHand, phoneMatrix, parasolMatrix, staffMatrix, pmat } from "./props_mona";
import { Crowd, CrowdMember, queueLayout, gatherLayout, fieldLayout, person1911, personModern } from "./crowd";

export const GH_MONA_CAST_FRAMES = 100;

// ---------------------------------------------------------------- studio (as the cast 01 sheet)
const Studio: React.FC<{ target?: V3; bg?: string; floor?: string | null; size?: number; shelves?: [number, number, number][]; walls?: boolean }> = ({ target = [0, 1, 0], bg = "#d9c9b1", floor = "#cdb99d", size = 6, shelves = [] }) => {
  const { scene } = useThree();
  useSceneState(scene, `${bg}`, () => ({ background: untone(bg), fog: null }));
  const L = useMemo(() => {
    const key = new THREE.DirectionalLight();
    key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0003; key.shadow.normalBias = 0.015;
    return { key, fill: new THREE.DirectionalLight(), rim: new THREE.DirectionalLight(), hemi: new THREE.HemisphereLight() };
  }, []);
  const [tx, ty, tz] = target;
  L.key.color.set("#fff0dc"); L.key.intensity = 2.5; L.key.position.set(tx - 4.5, ty + 6, tz + 7);
  L.fill.color.set("#dce8ff"); L.fill.intensity = 0.75; L.fill.position.set(tx + 6, ty + 1.5, tz + 5);
  L.rim.color.set("#fff4e0"); L.rim.intensity = 1.6; L.rim.position.set(tx + 3, ty + 5, tz - 7);
  L.hemi.color.set("#fff5e8"); L.hemi.groundColor.set("#9b8670"); L.hemi.intensity = 0.85;
  L.key.target.position.set(tx, ty, tz); L.fill.target.position.set(tx, ty, tz); L.rim.target.position.set(tx, ty, tz);
  const sc = L.key.shadow.camera;
  if (sc.right !== size) { sc.left = -size; sc.right = size; sc.top = size; sc.bottom = -size; sc.near = 0.5; sc.far = 60 + size * 2; sc.updateProjectionMatrix(); }
  L.key.position.set(tx - 4.5 * Math.max(1, size / 6), ty + 6 * Math.max(1, size / 6), tz + 7 * Math.max(1, size / 6));
  const fm = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 1 }), []);
  fm.color.set(floor ?? "#000");
  return (
    <>
      {Object.entries(L).map(([k, l]) => <primitive key={k} object={l} dispose={null} />)}
      {[L.key, L.fill, L.rim].map((l, i) => <primitive key={`t${i}`} object={l.target} dispose={null} />)}
      {floor && <mesh rotation={[-Math.PI / 2, 0, 0]} material={fm} receiveShadow><planeGeometry args={[400, 400]} /></mesh>}
      {shelves.map(([x, y, w], i) => <mesh key={i} position={[x, y - 0.03, 0]} material={fm} receiveShadow castShadow><boxGeometry args={[w, 0.06, 1.3]} /></mesh>)}
    </>
  );
};
const _cam = new THREE.PerspectiveCamera(40, 1080 / 1920, 0.1, 1000);
const project = (c: CamState, p: V3): [number, number] => {
  applyCamera(_cam, c);
  const v = new THREE.Vector3(...p).project(_cam);
  return [(v.x * 0.5 + 0.5) * 1080, (0.5 - v.y * 0.5) * 1920];
};
const Labels: React.FC<{ cam: CamState; items: [string, V3][]; size?: number; color?: string }> = ({ cam, items, size = 28, color = "#3b2f25" }) => (
  <>{items.map(([text, p], i) => { const [x, y] = project(cam, p); return <div key={i} style={{ position: "absolute", left: x - 150, top: y, width: 300, textAlign: "center", fontFamily: HAND, fontSize: size, color, lineHeight: 1, textShadow: "0 0 5px #efe4cf, 0 0 9px #efe4cf" }}>{text}</div>; })}</>
);
const Title: React.FC<{ text: string; color?: string }> = ({ text, color = "#3b2f25" }) => (
  <div style={{ position: "absolute", left: 0, top: 46, width: 1080, textAlign: "center", fontFamily: HAND, fontSize: 50, color }}>{text}</div>
);

// ---------------------------------------------------------------- small set pieces for the sheets
const Box: React.FC<{ p: V3; s: V3; c: string; r?: V3 }> = ({ p, s, c, r }) => <mesh position={p} rotation={r} material={pmat(`sheetBox:${c}`, c, { rough: 0.9 })} castShadow receiveShadow><boxGeometry args={s} /></mesh>;
const Chair: React.FC<{ p: V3; ry?: number }> = ({ p, ry = 0 }) => (
  <group position={p} rotation={[0, ry, 0]}>
    <Box p={[0, SIT_LOG_SEAT - 0.02, -0.02]} s={[0.36, 0.04, 0.32]} c="#6a4a32" />
    <Box p={[0, SIT_LOG_SEAT + 0.24, -0.17]} s={[0.36, 0.5, 0.035]} c="#6a4a32" />
    {[[-0.16, -0.16], [0.16, -0.16], [-0.16, 0.12], [0.16, 0.12]].map(([x, z], i) => <Box key={i} p={[x, (SIT_LOG_SEAT - 0.04) / 2, z]} s={[0.035, SIT_LOG_SEAT - 0.04, 0.035]} c="#5a3d28" />)}
  </group>
);
const Bed: React.FC<{ p: V3; ry?: number }> = ({ p, ry = 0 }) => (
  <group position={p} rotation={[0, ry, 0]}>
    <Box p={[0, SIT_LOG_SEAT / 2, -0.25]} s={[0.9, SIT_LOG_SEAT, 0.62]} c="#cdbfa6" />
    <Box p={[0, SIT_LOG_SEAT + 0.03, -0.25]} s={[0.92, 0.06, 0.6]} c="#9c8a70" />
  </group>
);
const DoorEdge: React.FC<{ p?: V3 }> = ({ p = [0, 0, 0] }) => (
  <group position={p}>
    <Box p={[MONA_REACH.handle[0] - 0.13, 0.65, MONA_REACH.handle[2] + 0.06]} s={[0.12, 1.3, 0.04]} c="#7a5a3c" />
    <mesh position={[MONA_REACH.handle[0], MONA_REACH.handle[1], MONA_REACH.handle[2] + 0.025]} material={pmat("sheetKnob", "#9a7d45", { rough: 0.4, metal: 0.6 })} castShadow><sphereGeometry args={[0.022, 12, 10]} /></mesh>
    <Box p={[MONA_REACH.handle[0] - 0.035, MONA_REACH.handle[1], MONA_REACH.handle[2] + 0.04]} s={[0.07, 0.012, 0.012]} c="#9a7d45" />
  </group>
);
/** a museum wall (z = 0 plane facing +z), w wide, with an optional painting / hooks at (px, py) */
const Wall: React.FC<{ w: number; h: number; z?: number; x?: number; color?: string; at?: [number, number]; mona?: boolean; hooks?: boolean }> = ({ w, h, z = 0, x = 0, color = "#b9a789", at = [0, 1.25], mona, hooks }) => (
  <group position={[x, 0, z]}>
    <Box p={[0, h / 2, -0.05]} s={[w, h, 0.1]} c={color} />
    <Box p={[0, 0.06, 0.01]} s={[w, 0.12, 0.03]} c="#6b5640" />
    {mona && <MonaLisa position={[at[0], at[1], 0.03]} scale={1.6} />}
    {hooks && <WallHooks position={[at[0], at[1], 0]} scale={1.6} />}
  </group>
);

// ---------------------------------------------------------------- sheet content
const T = 1.2;
const cellX = (i: number, cols = 4, dx = 1.05) => (i % cols - (cols - 1) / 2) * dx;
const lineup: { spec: PersonProps["spec"]; label: string; props?: Partial<PersonProps> }[] = [
  { spec: THIEF, label: "thief 1911", props: { expr: MONA_EXPRS.innocent } },
  { spec: THIEF_STREET, label: "thief, street", props: { expr: MONA_EXPRS.wary } },
  { spec: WORKER, label: "worker (plumber)", props: { expr: MONA_EXPRS.friendly, pose: MONA_POSES.carryBag, attach: (M: Mats) => <ToolBag matrix={atHand(M, "L")} /> } },
  { spec: PAINTER, label: "painter", props: { expr: "neutral" } },
  { spec: GENDARMES[0], label: "gendarme", props: { expr: "stern" } },
  { spec: GENDARMES[1], label: "gendarme", props: { expr: "determined" } },
  { spec: INSPECTORS[0], label: "inspector", props: { expr: "suspicious" } },
  { spec: INSPECTORS[1], label: "inspector", props: { expr: "stern" } },
  { spec: POET, label: "poet", props: { expr: "gentle" } },
  { spec: YOUNG_ARTIST, label: "young artist", props: { expr: MONA_EXPRS.nervous } },
  { spec: DEALER, label: "art dealer", props: { expr: MONA_EXPRS.wary } },
  { spec: DIRECTOR, label: "museum director", props: { expr: "stern" } },
  { spec: LEONARDO, label: "Leonardo", props: { expr: "gentle" } },
  { spec: HELPERS[0], label: "helper", props: { expr: "neutral" } },
  { spec: HELPERS[1], label: "helper", props: { expr: "tired" } },
  { spec: THIEVES_2025[0], label: "2025 thief", props: {} },
];
const L_ROWS = [5.85, 3.9, 1.95, 0];

const hidden = (M: Mats) => <group matrixAutoUpdate={false} matrix={M.spine}><HiddenPainting color={THIEF.top.color} peek /></group>;
type Cell = { label: string; p: PersonProps; set?: React.ReactNode; ry?: number };
const poseCells: Cell[] = [
  { label: "lift painting", p: { spec: THIEF, pose: MONA_POSES.liftPainting, expr: MONA_EXPRS.focused, attach: (M) => <MonaLisa matrix={inHands(M, "out")} /> } },
  { label: "carry painting", p: { spec: THIEF, pose: [walkCareful, { pose: MONA_POSES.holdPainting, mask: "arms" }], t: 0.3, expr: MONA_EXPRS.nervous, attach: (M) => <MonaLisa matrix={inHands(M, "out")} frame={false} /> } },
  { label: "hidden under coat", p: { spec: THIEF, pose: [walkCareful, { pose: MONA_POSES.carryHidden, mask: "arms" }], t: 0.55, expr: MONA_EXPRS.innocent, attach: hidden } },
  { label: "try locked door", p: { spec: THIEF, pose: ["stand", { pose: MONA_POSES.carryHidden, mask: "armL" }, { pose: MONA_POSES.tryDoor, mask: "armR" }], expr: MONA_EXPRS.nervous, look: [30, 0], attach: hidden }, set: <DoorEdge />, ry: -35 },
  { label: "walk", p: { spec: THIEF, pose: walkCareful, t: 0.26, expr: "neutral" } },
  { label: "sit alone", p: { spec: THIEF_STREET, pose: MONA_POSES.sitAlone, expr: "sad" }, set: <Bed p={[0, 0, 0]} /> },
  { label: "open trunk", p: { spec: THIEF_STREET, pose: MONA_POSES.openTrunk, expr: MONA_EXPRS.focused }, set: <Trunk position={[0, 0, MONA_REACH.trunkFront + TRUNK.d / 2]} rotation={[0, Math.PI, 0]} lid={1} raise={1} /> },
  { label: "questioned", p: { spec: THIEF_STREET, pose: MONA_POSES.sitUpright, expr: MONA_EXPRS.innocent, look: [0, 10] }, set: <Chair p={[0, 0, 0]} /> },
  { label: "caught", p: { spec: THIEF_STREET, pose: MONA_POSES.headDown, expr: MONA_EXPRS.caught } },
  { label: "proud", p: { spec: THIEF_STREET, pose: MONA_POSES.handsOnHips, expr: MONA_EXPRS.proud, look: [0, 8] } },
  { label: "cap off, calm", p: { spec: THIEF, hat: false, pose: "stand", expr: MONA_EXPRS.innocent } },
  { label: "lift (picture in)", p: { spec: THIEF, pose: MONA_POSES.liftPainting, expr: MONA_EXPRS.focused, attach: (M) => <MonaLisa matrix={inHands(M, "in")} /> } },
];
const exprCells: [string, PersonProps["expr"]][] = [
  ["neutral", "neutral"], ["nervous", MONA_EXPRS.nervous], ["innocent", MONA_EXPRS.innocent],
  ["proud", MONA_EXPRS.proud], ["caught", MONA_EXPRS.caught], ["focused", MONA_EXPRS.focused],
  ["wary", MONA_EXPRS.wary], ["sad", "sad"], ["shocked", MONA_EXPRS.shocked],
];
const otherCells: Cell[] = [
  { label: "painter: shocked", p: { spec: PAINTER, pose: MONA_POSES.shocked, expr: MONA_EXPRS.shocked, attach: (M) => <><Palette matrix={atHand(M, "L", [0.0, 0.0, 0.03])} /><group matrixAutoUpdate={false} matrix={M.haR}><Brush /></group></> } },
  { label: "painter at easel", p: { spec: PAINTER, pose: MONA_POSES.paint, expr: "gentle", attach: (M) => <><Palette matrix={atHand(M, "L", [0.0, 0.0, 0.03])} /><group matrixAutoUpdate={false} matrix={M.haR}><Brush /></group></> }, set: <Easel position={[-0.12, 0, 0.62]} />, ry: -55 },
  { label: "worker opens door", p: { spec: WORKER, pose: [MONA_POSES.carryBag, { pose: MONA_POSES.openDoor, mask: "armR" }], expr: MONA_EXPRS.friendly, attach: (M) => <ToolBag matrix={atHand(M, "L")} /> }, set: <DoorEdge />, ry: -35 },
  { label: "gendarme knocks", p: { spec: GENDARMES[0], pose: knock(), t: 0.11, expr: "stern" } },
  { label: "inspector points", p: { spec: INSPECTORS[0], pose: MONA_POSES.point, expr: "stern" } },
  { label: "reads the order", p: { spec: INSPECTORS[1], pose: MONA_POSES.readWide, expr: "suspicious", attach: (M) => <PaperOrder matrix={inHands(M, "in", 0.04)} /> } },
  { label: "poet, newspaper", p: { spec: POET, pose: MONA_POSES.readWide, expr: "sad", attach: (M) => <Newspaper matrix={inHands(M, "out", 0.03)} headline="LA JOCONDE" /> } },
  { label: "young artist, questioned", p: { spec: YOUNG_ARTIST, pose: MONA_POSES.sitUpright, expr: MONA_EXPRS.nervous, look: [0, 8] }, set: <Chair p={[0, 0, 0]} /> },
  { label: "dealer examines", p: { spec: DEALER, pose: MONA_POSES.holdPainting, expr: MONA_EXPRS.focused, attach: (M) => <MonaLisa matrix={inHands(M, "out")} frame={false} /> } },
  { label: "Leonardo travels", p: { spec: LEONARDO, pose: ["walk", { pose: MONA_POSES.staff, mask: "armR" }], t: 0.3, expr: "gentle", attach: (M) => <Staff matrix={staffMatrix(M)} /> } },
  { label: "helper carries it", p: { spec: HELPERS[0], pose: ["walk", { pose: MONA_POSES.carryBundle, mask: "arms" }], t: 0.7, expr: "neutral", attach: (M) => <MonaLisa matrix={inHands(M, "out")} wrap="cloth" /> } },
  { label: "2025, faceless", p: { spec: THIEVES_2025[1], pose: "walk", t: 0.5 } },
];

// ---------------------------------------------------------------- crowds (module constants: stable members)
const WALL_Z = -0.2;
const QUEUE: CrowdMember[] = queueLayout([[0.3, 1.0], [0.3, 4.2], [2.6, 5.6], [2.6, 9.5], [0.0, 11.5], [-3.0, 12.5]], 50, person1911, { seed: 3, faceAt: [0, 1.4, WALL_Z] });
const MODERN: CrowdMember[] = gatherLayout([0, 0, WALL_Z], 170, (s) => personModern(s, 0.75), { rMin: 1.7, rMax: 7.5, dir: 0, arc: 150, minGap: 0.52, seed: 5 });
const MODERN_SCREENS: CrowdMember[] = MODERN.map((m, i) => (i % 5 === 0 ? { ...m, screen: "mona" as const } : m));
const LADY = (() => { for (let i = 1; i < 200; i++) { const g = person1911(i); if (g.spec.top.kind === "dress" && g.parasol) return g; } return person1911(1); })();
const PLAZA: CrowdMember[] = [
  ...fieldLayout([0, 0, -10], 70, 50, 2200, (s) => personModern(s, 0.3), { faceAt: [0, 0, -40], walkers: 0.35, seed: 7 }),
  ...fieldLayout([0, 0, 28], 70, 16, 800, person1911, { walkers: 0.5, seed: 8 }),
];

// ---------------------------------------------------------------- shots
const grid = (cells: Cell[], rotY = 28) => cells.map((c, i) => {
  const x = cellX(i), y = (2 - Math.floor(i / 4)) * 1.85;
  return <group key={c.label} position={[x, y, 0]}>
    <group rotation={[0, ((c.ry ?? rotY) * Math.PI) / 180, 0]}>{c.set}<Person t={T} blink={0} {...c.p} /></group>
  </group>;
});
const gridLabels = (cells: { label: string }[]) => cells.map((c, i) => [c.label, [cellX(i), (2 - Math.floor(i / 4)) * 1.85 - 0.16, 0.7]] as [string, V3]);
const SHELVES3 = [1, 2].map((r) => [0, r * 1.85, 4.4] as [number, number, number]);

const shots: Shot[] = [
  {
    id: "lineup", from: 0, to: 10, ink: false, cam: [{ f: 0, pos: [0, 3.95, 25.5], look: [0, 3.55, 0], fov: 20 }],
    scene: () => (<>
      <Studio target={[0, 3, 0]} size={8} shelves={[1, 2, 3].map((r) => [0, L_ROWS[3 - r], 4.4] as [number, number, number])} />
      {lineup.map((c, i) => <Person key={c.spec.id} spec={c.spec} position={[cellX(i, 4, 0.98), L_ROWS[Math.floor(i / 4)], 0]} rotationY={-12 + cellX(i, 4, 0.98) * 6} t={T} blink={0} {...c.props} />)}
    </>),
    overlay: ({ cam }) => (<><Title text="Glitch History · cast 02" /><Labels cam={cam} size={26} items={lineup.map((c, i) => [c.label, [cellX(i, 4, 0.98), L_ROWS[Math.floor(i / 4)] - 0.17, 0.7]] as [string, V3])} /></>),
  },
  {
    id: "thiefPoses", from: 10, to: 20, ink: false, cam: [{ f: 10, pos: [0, 2.95, 22.5], look: [0, 2.55, 0], fov: 19 }],
    scene: () => (<><Studio target={[0, 2.5, 0]} size={7} shelves={SHELVES3} />{grid(poseCells)}</>),
    overlay: ({ cam }) => (<><Title text="thief · poses" /><Labels cam={cam} size={25} items={gridLabels(poseCells)} /></>),
  },
  {
    id: "thiefFaces", from: 20, to: 30, ink: false, cam: [{ f: 20, pos: [0, 0.0, 16], look: [0, 0.0, 0], fov: 17 }],
    scene: () => (<>
      <Studio target={[0, 0, 0]} size={4} floor={null} />
      {exprCells.map(([n, e], i) => <Person key={n} spec={THIEF} headOnly expr={e} blink={0} t={T} position={[(i % 3 - 1) * 0.82, 1.2 - Math.floor(i / 3) * 1.15, 0]} rotationY={10} />)}
    </>),
    overlay: ({ cam }) => (<><Title text="thief · expressions" /><Labels cam={cam} items={exprCells.map(([n], i) => [n, [(i % 3 - 1) * 0.82, 1.2 - Math.floor(i / 3) * 1.15 - 0.47, 0]] as [string, V3])} /></>),
  },
  {
    id: "others", from: 30, to: 40, ink: false, cam: [{ f: 30, pos: [0, 2.95, 22.5], look: [0, 2.55, 0], fov: 19 }],
    scene: () => (<><Studio target={[0, 2.5, 0]} size={7} shelves={SHELVES3} />{grid(otherCells)}</>),
    overlay: ({ cam }) => (<><Title text="cast 02 · in action" /><Labels cam={cam} size={25} items={gridLabels(otherCells)} /></>),
  },
  {
    id: "props", from: 40, to: 50, ink: false, cam: [{ f: 40, pos: [0.05, 1.3, 15.5], look: [0.05, 1.05, 0], fov: 17 }],
    scene: () => (<>
      <Studio target={[0, 1, 0]} size={4} shelves={[[0, 0.75, 2.8], [0, 1.55, 2.8]]} />
      {/* top shelf: the painting five ways */}
      <MonaLisa position={[-0.92, 1.55 + 0.32, 0]} />
      <MonaLisa position={[-0.45, 1.55 + 0.25, 0]} frame={false} />
      <MonaLisa position={[0.02, 1.55 + 0.26, 0]} wrap="cloth" />
      <MonaLisa position={[0.47, 1.55 + 0.26, 0]} wrap="silk" />
      <MonaLisa position={[0.93, 1.55 + 0.26, 0]} rotation={[-0.12, -0.2, 0]} wrap="silkOpen" frame={false} scale={0.85} />
      {/* middle shelf: paper, newspaper, hooks, phones, toolbag */}
      <PaperOrder position={[-0.98, 0.75 + 0.12, 0.1]} rotation={[-0.15, 0.2, 0]} />
      <Newspaper position={[-0.6, 0.75 + 0.17, 0.1]} headline="LA JOCONDE" rotation={[-0.1, 0, 0]} />
      <group position={[-0.08, 0.75, -0.3]}><Box p={[0, 0.38, -0.02]} s={[0.42, 0.75, 0.04]} c="#b9a789" /><WallHooks position={[0, 0.38, 0]} /></group>
      <Phone position={[0.3, 0.75 + 0.1, 0.1]} rotation={[0, Math.PI - 0.3, 0]} />
      <Phone position={[0.45, 0.75 + 0.1, 0.1]} rotation={[0, Math.PI + 0.3, 0]} screen="mona" />
      <ToolBag position={[0.88, 0.75 + 0.2, 0.05]} rotation={[0, -0.4, 0]} />
      {/* floor: trunk, easel, parasol, staff */}
      <Trunk position={[-0.72, 0, 0.2]} rotation={[0, 0.35, 0]} lid={1} raise={0.75} />
      <Easel position={[0.12, 0, -0.2]} rotation={[0, Math.PI + 0.3, 0]} />
      <Palette position={[0.12, 0.71, 0.0]} rotation={[0, 0.3, 0]} />
      <Parasol position={[0.72, 0.3, 0.1]} rotation={[0, 0, -0.25]} color="#d8cfc0" />
      <Staff position={[1.0, 0, 0]} rotation={[0, 0, -0.08]} />
    </>),
    overlay: ({ cam }) => (<><Title text="props 02" /><Labels cam={cam} size={22} items={[
      ["framed", [-0.92, 1.5, 0.3]], ["panel", [-0.45, 1.5, 0.3]], ["cloth", [0.02, 1.5, 0.3]], ["red silk", [0.47, 1.5, 0.3]], ["unwrapped", [0.93, 1.5, 0.3]],
      ["order", [-0.98, 0.7, 0.3]], ["newspaper", [-0.6, 0.7, 0.3]], ["4 hooks", [-0.08, 0.7, 0.3]], ["phones", [0.38, 0.7, 0.3]], ["tool bag", [0.88, 0.7, 0.3]],
      ["trunk, false bottom", [-0.72, -0.05, 0.6]], ["easel", [0.12, -0.05, 0.3]], ["parasol · staff", [0.86, -0.05, 0.3]]]} /></>),
  },
  {
    id: "queue", from: 50, to: 60, ink: false, cam: [{ f: 50, pos: [3.3, 2.0, -0.1], look: [0.2, 1.05, 4.2], fov: 42 }],
    scene: ({ lf }) => (<>
      <Studio target={[0.5, 1, 5]} size={11} floor="#a8865e" bg="#cbb79a" />
      <Wall w={9} h={3.6} z={WALL_Z} at={[0, 1.4]} hooks />
      <Crowd members={QUEUE} t={T + lf / 30} near={4.5} maxFull={8} />
    </>),
    overlay: () => <Title text="1911 · queue to the empty wall" />,
  },
  {
    id: "modern", from: 60, to: 70, ink: false, cam: [{ f: 60, pos: [0.5, 4.3, 13.8], look: [0, 1.05, 1.2], fov: 30 }],
    scene: ({ lf }) => (<>
      <Studio target={[0, 1, 2]} size={10} floor="#8d7a66" bg="#c9b8a0" />
      <Wall w={10} h={3.8} z={WALL_Z} at={[0, 1.45]} color="#6f5e50" mona />
      {[-1, 1].map((s) => <Box key={s} p={[s * 1.1, 0.45, 1.1]} s={[0.04, 0.9, 0.04]} c="#9a7d45" />)}
      <Box p={[0, 0.85, 1.1]} s={[2.2, 0.03, 0.03]} c="#6e2f2a" />
      <Crowd members={MODERN_SCREENS} t={T + lf / 30} near={3.2} maxFull={10} />
    </>),
    overlay: () => <Title text="today · phones up" color="#f3ead8" />,
  },
  {
    id: "plaza", from: 70, to: 80, ink: false, cam: [{ f: 70, pos: [0, 24, 52], look: [0, 0, 2], fov: 36 }],
    scene: ({ lf }) => (<>
      <Studio target={[0, 0, 5]} size={45} floor="#b8a283" bg="#cdbfa8" />
      <Crowd members={PLAZA} t={T + lf / 30} far={40} />
    </>),
    overlay: () => <Title text={`${PLAZA.length} people · LOD stress test`} />,
  },
  {
    id: "skirts", from: 80, to: 90, ink: false, cam: [{ f: 80, pos: [0, 2.2, 20], look: [0, 1.85, 0], fov: 18 }],
    scene: () => (<>
      <Studio target={[0, 1.8, 0]} size={6} shelves={[[0, 2.1, 4.4]]} />
      {[0, 0.25, 0.5, 0.75].map((ph, i) => <Person key={ph} spec={THIEF} pose={[walkCareful, { pose: MONA_POSES.carryHidden, mask: "arms" }]} t={ph * 1.05} blink={0} position={[(i - 1.5) * 0.8, 2.1, 0]} rotationY={90} attach={hidden} />)}
      <Bed p={[-1.25, 0, 0]} ry={Math.PI / 2} />
      <Person spec={THIEF_STREET} pose={MONA_POSES.sitAlone} expr="sad" t={T} blink={0} position={[-1.25, 0, 0]} rotationY={90} />
      <Person spec={THIEF} pose={openTrunk(0.4)} expr={MONA_EXPRS.focused} t={T} blink={0} position={[-0.5, 0, 0]} rotationY={90} />
      <Person spec={LEONARDO} pose="walk" t={0.3} blink={0} position={[0.35, 0, 0]} rotationY={90} />
      <Person spec={LADY.spec} pose="walk" t={0.55} blink={0} position={[1.2, 0, 0]} rotationY={90} />
    </>),
    overlay: () => <Title text="skirts follow the legs (side)" />,
  },
  {
    id: "backs", from: 90, to: 100, ink: false, cam: [{ f: 90, pos: [0, 1.95, 19.5], look: [0, 1.75, 0], fov: 17 }],
    scene: () => {
      const people: PersonProps[] = [
        { spec: THIEF }, { spec: GENDARMES[0] }, { spec: INSPECTORS[0] }, { spec: LEONARDO },
        { spec: LADY.spec, pose: MONA_POSES.parasol, attach: (M) => <Parasol matrix={parasolMatrix(M)} color={LADY.parasol} /> },
        { spec: personModern(9).spec, pose: MONA_POSES.phoneUp, attach: (M) => <Phone matrix={phoneMatrix(M)} /> },
        { spec: personModern(14).spec, pose: MONA_POSES.phoneUpL, attach: (M) => <Phone matrix={phoneMatrix(M, "L")} screen="mona" /> },
        { spec: THIEVES_2025[0] },
      ];
      return (<>
        <Studio target={[0, 1.4, 0]} size={5} shelves={[[0, 1.95, 4]]} />
        {people.map((p, i) => <Person key={i} t={T} blink={0} {...p} position={[cellX(i, 4, 0.95), i < 4 ? 1.95 : 0, 0]} rotationY={180 + (i % 2 ? 15 : -15)} />)}
      </>);
    },
    overlay: () => <Title text="backs · props from behind" />,
  },
];
void EXPRS; void MONA;

export const GhMonaCast: React.FC = () => <Shots shots={shots} background="#d9c9b1" />;
