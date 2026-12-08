// GhCast: the cast test sheet (not part of a video). One sheet per 10 frames:
//   0 lineup | 10 hero emotions | 20 hero ageing 0 / 0.5 / 1 | 30 poses | 40 old eyes ECU | 50 young eyes ECU |
//   60 push into the pupil | 65 inside the pupil | 70 night by the fire (readability) | 80 walk cycle strip |
//   90 identity (officer 1944 vs 1974 faces) + back views | 100-130 blends: attention->salute + look, holdRifle->layRifle,
//   sad->crying->relieved
// Stills: 0 10 20 30 40 50 60 65 70 80 90 100 112 124
import React, { useMemo } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { Shots, Shot, CamState, applyCamera, useSceneState, untone, HAND, V3 } from "../engine";
import { Person, PersonProps, eyeWorld } from "./Person";
import { EXPR_NAMES, ExprName } from "./face";
import { HERO, HERO_OLD, OFFICER, OFFICER_OLD, TRAVELER, COMPANIONS, VILLAGERS } from "./cast";
import { PoseName, SIT_LOG_SEAT } from "./rig";

export const GH_CAST_FRAMES = 130;

// ---------------------------------------------------------------- studio: soft three-point light, warm backdrop
const Studio: React.FC<{ target?: V3; bg?: string; floor?: string | null; size?: number; shelves?: [number, number, number][]; night?: boolean }> = ({ target = [0, 1, 0], bg = "#d9c9b1", floor = "#cdb99d", size = 6, shelves = [], night }) => {
  const { scene } = useThree();
  useSceneState(scene, `${bg}|${night}`, () => ({ background: untone(bg), fog: null }));
  const L = useMemo(() => {
    const key = new THREE.DirectionalLight();
    key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0003; key.shadow.normalBias = 0.015;
    const fill = new THREE.DirectionalLight(), rim = new THREE.DirectionalLight(), hemi = new THREE.HemisphereLight();
    return { key, fill, rim, hemi };
  }, []);
  const [tx, ty, tz] = target;
  if (night) {
    L.key.color.set("#ff9a4a"); L.key.intensity = 3.2; L.key.position.set(tx - 1.2, ty + 0.6, tz + 2.4);
    L.fill.color.set("#6f86c8"); L.fill.intensity = 0.25; L.fill.position.set(tx + 4, ty + 3, tz + 3);
    L.rim.color.set("#a9c2ff"); L.rim.intensity = 1.1; L.rim.position.set(tx + 2, ty + 5, tz - 6);
    L.hemi.color.set("#2c3b66"); L.hemi.groundColor.set("#1a1410"); L.hemi.intensity = 0.35;
  } else {
    L.key.color.set("#fff0dc"); L.key.intensity = 2.5; L.key.position.set(tx - 4.5, ty + 6, tz + 7);
    L.fill.color.set("#dce8ff"); L.fill.intensity = 0.75; L.fill.position.set(tx + 6, ty + 1.5, tz + 5);
    L.rim.color.set("#fff4e0"); L.rim.intensity = 1.6; L.rim.position.set(tx + 3, ty + 5, tz - 7);
    L.hemi.color.set("#fff5e8"); L.hemi.groundColor.set("#9b8670"); L.hemi.intensity = 0.85;
  }
  L.key.target.position.set(tx, ty, tz); L.fill.target.position.set(tx, ty, tz); L.rim.target.position.set(tx, ty, tz);
  const sc = L.key.shadow.camera;
  if (sc.right !== size) { sc.left = -size; sc.right = size; sc.top = size; sc.bottom = -size; sc.near = 0.5; sc.far = 40; sc.updateProjectionMatrix(); }
  const fm = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 1 }), []);
  fm.color.set(floor ?? "#000");
  return (
    <>
      {Object.entries(L).map(([k, l]) => <primitive key={k} object={l} dispose={null} />)}
      {[L.key, L.fill, L.rim].map((l, i) => <primitive key={`t${i}`} object={l.target} dispose={null} />)}
      {floor && <mesh rotation={[-Math.PI / 2, 0, 0]} material={fm} receiveShadow><planeGeometry args={[80, 80]} /></mesh>}
      {shelves.map(([x, y, w], i) => <mesh key={i} position={[x, y - 0.03, 0]} material={fm} receiveShadow castShadow><boxGeometry args={[w, 0.06, 1.3]} /></mesh>)}
    </>
  );
};

// ---------------------------------------------------------------- labels: project world points to the 1080x1920 frame
const _cam = new THREE.PerspectiveCamera(40, 1080 / 1920, 0.1, 1000);
const project = (c: CamState, p: V3): [number, number] => {
  applyCamera(_cam, c);
  const v = new THREE.Vector3(...p).project(_cam);
  return [(v.x * 0.5 + 0.5) * 1080, (0.5 - v.y * 0.5) * 1920];
};
const Labels: React.FC<{ cam: CamState; items: [string, V3][]; size?: number; color?: string }> = ({ cam, items, size = 30, color = "#3b2f25" }) => (
  <>
    {items.map(([text, p], i) => {
      const [x, y] = project(cam, p);
      return <div key={i} style={{ position: "absolute", left: x - 150, top: y, width: 300, textAlign: "center", fontFamily: HAND, fontSize: size, color, lineHeight: 1 }}>{text}</div>;
    })}
  </>
);
const Title: React.FC<{ text: string; color?: string }> = ({ text, color = "#3b2f25" }) => (
  <div style={{ position: "absolute", left: 0, top: 46, width: 1080, textAlign: "center", fontFamily: HAND, fontSize: 52, color }}>{text}</div>
);

// ---------------------------------------------------------------- sheets
const T = 1.2; // fixed time (s) for poses / breathing; blinks off on sheets
const lineup: { spec: PersonProps["spec"]; label: string; x: number; row: number; props?: Partial<PersonProps> }[] = [
  { spec: HERO, label: "hero 1944", x: -1.23, row: 2, props: { rifle: "back" } },
  { spec: HERO_OLD, label: "hero 1974", x: -0.41, row: 2, props: { expr: "haunted", rifle: "back" } },
  { spec: OFFICER, label: "officer 1944", x: 0.41, row: 2, props: { expr: "stern" } },
  { spec: OFFICER_OLD, label: "officer 1974", x: 1.23, row: 2, props: { expr: "gentle" } },
  { spec: TRAVELER, label: "traveler 1974", x: -1.23, row: 1, props: { expr: "gentle", flashlight: true } },
  ...COMPANIONS.map((s, i) => ({ spec: s, label: ["green", "pink", "purple"][i], x: -0.41 + i * 0.82, row: 1, props: { rifle: "back" as const, expr: (["determined", "neutral", "tired"] as ExprName[])[i] } })),
  ...VILLAGERS.map((s, i) => ({ spec: s, label: "villager", x: -0.82 + i * 0.82, row: 0, props: { expr: (["neutral", "gentle", "suspicious"] as ExprName[])[i] } })),
];
const ROW_Y = [0, 1.95, 3.9];

const poseCells: { label: string; p: PersonProps }[] = [
  { label: "stand", p: { spec: HERO, pose: "stand" } },
  { label: "attention", p: { spec: HERO, pose: "attention", expr: "determined" } },
  { label: "salute", p: { spec: HERO, pose: "salute", expr: "determined" } },
  { label: "walk", p: { spec: HERO, pose: "walk", t: 0.26 } },
  { label: "sitFire", p: { spec: HERO_OLD, pose: "sitFire", expr: "tired" } },
  { label: "sitLog", p: { spec: TRAVELER, pose: "sitLog", expr: "gentle" } },
  { label: "holdRifle", p: { spec: HERO, pose: "holdRifle", rifle: "hands", expr: "stern" } },
  { label: "layRifle", p: { spec: HERO_OLD, pose: "layRifle", rifle: "hands", expr: "sad" } },
  { label: "readPaper", p: { spec: OFFICER_OLD, pose: "readPaper", paper: true, expr: "sad" } },
  { label: "handOnShoulder", p: { spec: OFFICER, pose: "handOnShoulder", expr: "gentle" } },
  { label: "shakeHead", p: { spec: HERO_OLD, pose: "shakeHead", shake: 1, t: 0.2, expr: "stern" } },
  { label: "kneel", p: { spec: HERO, pose: "kneel", expr: "tired" } },
  { label: "holdFlashlight", p: { spec: TRAVELER, pose: "holdFlashlight", flashlight: true, expr: "surprised" } },
  { label: "hugKnees (asleep)", p: { spec: HERO_OLD, pose: "hugKnees", expr: "asleep" } },
  { label: "sling", p: { spec: HERO_OLD, pose: "sling", rifle: "back", expr: "haunted" } },
  { label: "rifle on ground", p: { spec: HERO_OLD, pose: "stand", rifle: "ground", expr: "relieved" } },
];

const Log: React.FC<{ position: V3 }> = ({ position }) => {
  const m = useMemo(() => new THREE.MeshStandardMaterial({ color: "#6a4a32", roughness: 0.9 }), []);
  return <mesh position={position} rotation={[0, 0, Math.PI / 2]} material={m} castShadow receiveShadow><cylinderGeometry args={[SIT_LOG_SEAT / 2, SIT_LOG_SEAT / 2, 0.9, 20]} /></mesh>;
};
const Fire: React.FC<{ position: V3 }> = ({ position }) => {
  const m = useMemo(() => new THREE.MeshStandardMaterial({ color: "#ffb35c", emissive: "#ff8a2a", emissiveIntensity: 4 }), []);
  const w = useMemo(() => new THREE.MeshStandardMaterial({ color: "#4a3324", roughness: 0.9 }), []);
  const light = useMemo(() => new THREE.PointLight("#ff9440", 9, 9, 1.6), []);
  light.position.set(position[0], position[1] + 0.35, position[2]);
  return (
    <>
      <primitive object={light} dispose={null} />
      <mesh position={[position[0], position[1] + 0.16, position[2]]} material={m}><coneGeometry args={[0.16, 0.42, 10]} /></mesh>
      {[0, 1.2, 2.4].map((a) => <mesh key={a} position={position} rotation={[0, a, Math.PI / 2 - 0.25]} material={w} castShadow><cylinderGeometry args={[0.04, 0.04, 0.5, 8]} /></mesh>)}
    </>
  );
};

const ECU_OLD: PersonProps = { spec: HERO_OLD, headOnly: true, expr: "haunted", blink: 0, t: T };
const ECU_YOUNG: PersonProps = { spec: HERO, headOnly: true, expr: "determined", blink: 0, t: T };
const eyeL = eyeWorld(ECU_OLD, 1, 0);

const shots: Shot[] = [
  {
    id: "lineup", from: 0, to: 10, ink: false, cam: [{ f: 0, pos: [0, 3.4, 20], look: [0, 2.68, 0], fov: 20 }],
    scene: () => (<>
      <Studio target={[0, 2.5, 0]} size={7} shelves={[[0, ROW_Y[1], 4], [0, ROW_Y[2], 4]]} />
      {lineup.map((c) => <Person key={c.spec.id} spec={c.spec} position={[c.x, ROW_Y[c.row], 0]} rotationY={-12 + c.x * 6} t={T} blink={0} {...c.props} />)}
    </>),
    overlay: ({ cam }) => (<><Title text="Glitch History · cast 01" /><Labels cam={cam} items={lineup.map((c) => [c.label, [c.x, ROW_Y[c.row] - 0.08, 0.7]])} /></>),
  },
  {
    id: "emotions", from: 10, to: 20, ink: false, cam: [{ f: 10, pos: [0, 0.0, 16], look: [0, 0.0, 0], fov: 17 }],
    scene: () => (<>
      <Studio target={[0, 0, 0]} size={4} floor={null} />
      {EXPR_NAMES.filter((e) => e !== "asleep").map((e, i) => <Person key={e} spec={HERO} headOnly expr={e} blink={0} t={T} position={[(i % 3 - 1) * 0.8, 1.55 - Math.floor(i / 3) * 1.05 + 0.0, 0]} rotationY={8} />)}
    </>),
    overlay: ({ cam }) => (<><Title text="hero · emotions" /><Labels cam={cam} items={EXPR_NAMES.filter((e) => e !== "asleep").map((e, i) => [e, [(i % 3 - 1) * 0.8, 1.55 - Math.floor(i / 3) * 1.05 - 0.4, 0]] as [string, V3])} /></>),
  },
  {
    id: "ages", from: 20, to: 30, ink: false, cam: [{ f: 20, pos: [0, 2.2, 16], look: [0, 2.1, 0], fov: 17 }],
    scene: () => (<>
      <Studio target={[0, 1.6, 0]} size={5} />
      {[0, 0.5, 1].map((a, i) => <React.Fragment key={a}>
        <Person spec={HERO} age={a} position={[(i - 1) * 0.85, 0, 0]} rotationY={14} t={T} blink={0} expr={a > 0.7 ? "haunted" : a > 0.3 ? "tired" : "determined"} rifle="back" />
        <Person spec={HERO} age={a} headOnly position={[(i - 1) * 0.85, 2.75, 0]} scale={1.2} rotationY={10} t={T} blink={0} expr={a > 0.7 ? "haunted" : a > 0.3 ? "tired" : "determined"} />
      </React.Fragment>)}
    </>),
    overlay: ({ cam }) => (<><Title text="hero · age 0 / 0.5 / 1" /><Labels cam={cam} items={[0, 0.5, 1].map((a, i) => [`age ${a}`, [(i - 1) * 0.85, -0.02, 0.5]] as [string, V3])} /></>),
  },
  {
    id: "poses", from: 30, to: 40, ink: false, cam: [{ f: 30, pos: [0, 4.4, 25], look: [0, 3.5, 0], fov: 19 }],
    scene: () => (<>
      <Studio target={[0, 3.5, 0]} size={8} shelves={[1, 2, 3].map((r) => [0, r * 1.85, 4.4] as [number, number, number])} />
      {poseCells.map((c, i) => {
        const x = (i % 4 - 1.5) * 1.05, y = (3 - Math.floor(i / 4)) * 1.85;
        return <React.Fragment key={c.label}>
          <Person t={T} blink={0} {...c.p} position={[x, y, 0]} rotationY={28} />
          {c.label === "sitLog" && <Log position={[x - 0.02, y + SIT_LOG_SEAT / 2, -0.05]} />}
        </React.Fragment>;
      })}
    </>),
    overlay: ({ cam }) => (<><Title text="poses" /><Labels cam={cam} size={26} items={poseCells.map((c, i) => [c.label, [(i % 4 - 1.5) * 1.05, (3 - Math.floor(i / 4)) * 1.85 - 0.08, 0.7]] as [string, V3])} /></>),
  },
  {
    id: "eyesOld", from: 40, to: 50, ink: false, cam: [{ f: 40, pos: [0, -0.006, 1.3], look: [0, -0.006, 0], fov: 31 }],
    scene: () => (<><Studio target={[0, 0, 0]} size={0.6} bg="#2b2420" floor={null} /><Person {...ECU_OLD} /></>),
  },
  {
    id: "eyesYoung", from: 50, to: 60, ink: false, cam: [{ f: 50, pos: [0, -0.006, 1.3], look: [0, -0.006, 0], fov: 31 }],
    scene: () => (<><Studio target={[0, 0, 0]} size={0.6} bg="#2b2420" floor={null} /><Person {...ECU_YOUNG} /></>),
  },
  {
    id: "pupil", from: 60, to: 70, ink: false,
    cam: [{ f: 60, cut: true, pos: [eyeL.x + 0.004, eyeL.y - 0.002, eyeL.z + 0.16], look: [eyeL.x + 0.004, eyeL.y - 0.002, eyeL.z], fov: 26 },
      { f: 65, cut: true, pos: [eyeL.x + 0.006, eyeL.y - 0.006, eyeL.z + 0.13], look: [eyeL.x + 0.006, eyeL.y - 0.006, eyeL.z], fov: 7 }],
    scene: () => (<><Studio target={[0, 0, 0]} size={0.6} bg="#2b2420" floor={null} /><Person {...ECU_OLD} /></>),
  },
  {
    id: "night", from: 70, to: 80, ink: false, look: "night", cam: [{ f: 70, pos: [0.1, 1.6, 6.2], look: [0, 0.62, 0], fov: 32 }],
    scene: () => (<>
      <Studio target={[0, 0.7, 0]} size={4} bg="#141b2e" floor="#2a2a24" night />
      <Fire position={[0, 0.02, 0.2]} />
      <Person spec={HERO_OLD} pose={["sitFire", { pose: "sitFire", mask: "arms" }]} expr="haunted" position={[-0.85, 0, 0.15]} rotationY={70} t={T} blink={0} catchlight={0.9} rifle="ground" />
      <Person spec={TRAVELER} pose={["sitLog", { pose: "holdFlashlight", mask: "armR" }]} flashlight={6} expr="gentle" position={[0.85, 0, 0.15]} rotationY={-70} t={T} blink={0} catchlight={0.9} />
      <Log position={[0.92, SIT_LOG_SEAT / 2, 0.1]} />
    </>),
    overlay: () => <Title text="night by the fire" color="#d9cdb8" />,
  },
  {
    id: "walk", from: 80, to: 90, ink: false, cam: [{ f: 80, pos: [0, 1.0, 19], look: [0, 0.8, 0], fov: 15 }],
    scene: () => (<>
      <Studio target={[0, 0.8, 0]} size={4} />
      {[0, 0.25, 0.5, 0.75].map((ph, i) => <Person key={ph} spec={HERO} pose="walk" t={ph * 1.05} blink={0} position={[(i - 1.5) * 0.7, 0, 0]} rotationY={90} rifle="back" />)}
    </>),
    overlay: () => <Title text="walk cycle (side)" />,
  },
  {
    id: "identity", from: 90, to: 100, ink: false, cam: [{ f: 90, pos: [0, 1.9, 16], look: [0, 1.75, 0], fov: 17 }],
    scene: () => (<>
      <Studio target={[0, 1.4, 0]} size={5} />
      <Person spec={OFFICER} headOnly expr="stern" blink={0} t={T} position={[-0.5, 3.05, 0]} scale={1.45} rotationY={12} />
      <Person spec={OFFICER_OLD} headOnly expr="sad" blink={0} t={T} position={[0.5, 3.05, 0]} scale={1.45} rotationY={-12} />
      <Person spec={TRAVELER} position={[-0.85, 0, 0]} rotationY={160} t={T} blink={0} flashlight />
      <Person spec={HERO} position={[0, 0, 0]} rotationY={180} t={T} blink={0} rifle="back" />
      <Person spec={OFFICER_OLD} position={[0.85, 0, 0]} rotationY={200} t={T} blink={0} />
    </>),
    overlay: ({ cam }) => (<><Title text="officer 1944 / 1974 · backs" /><Labels cam={cam} items={[["1944", [-0.5, 2.5, 0.5]], ["1974", [0.5, 2.5, 0.5]]]} /></>),
  },
  {
    id: "blend", from: 100, to: 130, ink: false, cam: [{ f: 100, pos: [0, 1.1, 17.5], look: [0, 0.9, 0], fov: 17 }],
    scene: ({ lf }) => {
      const k = Math.min(1, lf / 24);
      return (<>
        <Studio target={[0, 0.9, 0]} size={4} />
        <Person spec={HERO} pose={["attention", { pose: "salute", w: k }]} look={[-25 * k, 8 * k]} expr={[["neutral", 1 - k], ["determined", k]]} t={lf / 30} position={[-0.95, 0, 0]} rotationY={20} />
        <Person spec={HERO_OLD} pose={["holdRifle", { pose: "layRifle", w: k }]} rifle="hands" expr="sad" t={lf / 30} position={[0, 0, 0]} rotationY={25} />
        <Person spec={HERO_OLD} headOnly expr={k < 0.5 ? [["sad", 1 - 2 * k], ["crying", 2 * k]] : [["crying", 2 - 2 * k], ["relieved", 2 * k - 1]]} t={lf / 30} blink={0} position={[0.95, 1.25, 0]} scale={1.2} rotationY={-10} />
      </>);
    },
    overlay: () => <Title text="blends: salute · lower rifle · sad > crying > relieved" />,
  },
];

export const GhCast: React.FC = () => <Shots shots={shots} background="#d9c9b1" />;
