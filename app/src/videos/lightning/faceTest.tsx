// Gh04Face: trial sheet of face style v2 (face2.ts) on the video 04 hero, a 1940s-70s Appalachian park ranger.
// Not part of a video. Frames:
//   0-15  head-and-shoulders close-ups, one expression per frame (crop the centre square for the sheet)
//   20    full hero, calm proud pose (3/4) | 21 full hero, shock pose (arms up)
//   30-149 ONE shot: the face changes smile -> surprise -> shock -> crying while the head moves a little
import React, { useMemo } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { Shots, Shot, useSceneState, untone, HAND, V3 } from "../../engine";
import { Person, headWorld } from "../../cast3d/Person";
import type { PersonSpec } from "../../cast3d/spec";
import type { PoseDef } from "../../cast3d/rig";
import { Expr2Input, Face2, exprTrack } from "../../cast3d/face2";

export const GH04_FACE_FRAMES = 150;

/** the hero: a slightly heavy, friendly middle-aged park ranger. No badges, patches, flags or insignia. */
export const RANGER: PersonSpec = {
  id: "ranger", head: "#eeaa7c", faceStyle: "v2", face2: { blushCol: "#ff6f63" },
  brow: "#3b2416", hair: { kind: "crop", color: "#4a2d1b" },
  hat: { kind: "campaign", color: "#e6d6b0", band: "#3e2a1c", straw: true },   // light straw, dark brown band (the real hat)
  top: { kind: "shirt", color: "#9ea48a", sleeves: "long", pockets: true, collar: true, buttons: "#6c6a58" },
  bottom: { kind: "trousers", color: "#3d4a33" },
  shoes: { kind: "boots", color: "#6b4329", sole: "#2e2119" },
  belt: "#5a3a22", build: 1.08, seed: 404,
};

/** proud: chest out, chin up, fists on the hips */
export const PROUD_POSE: PoseDef = {
  spine: [-5, 0, 0], neck: [-2, 0, 0], head: [-6, 0, 0], hipL: [0, 0, 4], hipR: [0, 0, -4],
  ikL: { hand: [0.29, 0.66, 0.02], pole: [0.8, 0.85, -0.35], rot: [0, 0, 20] },
  ikR: { hand: [-0.29, 0.66, 0.02], pole: [-0.8, 0.85, -0.35], rot: [0, 0, -20] },
};
/** shock: arms flung up, hands open beside the head, leaning back */
export const SHOCK_POSE: PoseDef = {
  spine: [-7, 0, 0], neck: [-3, 0, 0], head: [-5, 0, 0], hipL: [0, 0, 7], hipR: [0, 0, -7], knL: 6, knR: 6,
  ikL: { hand: [0.47, 1.45, 0.16], pole: [0.9, 1.0, -0.2], rot: [0, 0, 15] },
  ikR: { hand: [-0.47, 1.45, 0.16], pole: [-0.9, 1.0, -0.2], rot: [0, 0, -15] },
};

// ---------------------------------------------------------------- studio: soft warm light, warm backdrop
const Studio: React.FC<{ target: V3; bg?: string; floor?: string | null; size?: number }> = ({ target, bg = "#e8d2b4", floor = null, size = 3 }) => {
  const { scene } = useThree();
  useSceneState(scene, `f2|${bg}`, () => ({ background: untone(bg), fog: null }));
  const L = useMemo(() => {
    const key = new THREE.DirectionalLight();
    key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0003; key.shadow.normalBias = 0.02; key.shadow.radius = 4;
    return { key, fill: new THREE.DirectionalLight(), rim: new THREE.DirectionalLight(), hemi: new THREE.HemisphereLight() };
  }, []);
  const [tx, ty, tz] = target;
  L.key.color.set("#fff0da"); L.key.intensity = 2.3; L.key.position.set(tx - 3.5, ty + 4.5, tz + 7);
  L.fill.color.set("#e2ebff"); L.fill.intensity = 0.8; L.fill.position.set(tx + 6, ty + 1, tz + 5);
  L.rim.color.set("#fff1dc"); L.rim.intensity = 1.5; L.rim.position.set(tx + 3, ty + 4, tz - 6);
  L.hemi.color.set("#fff6ea"); L.hemi.groundColor.set("#a48c70"); L.hemi.intensity = 1.0;
  for (const l of [L.key, L.fill, L.rim]) l.target.position.set(tx, ty, tz);
  const sc = L.key.shadow.camera;
  if (sc.right !== size) { sc.left = -size; sc.right = size; sc.top = size; sc.bottom = -size; sc.near = 0.5; sc.far = 30; sc.updateProjectionMatrix(); }
  const fm = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide }), []);
  fm.color.set(floor ?? "#000");
  return (
    <>
      {Object.entries(L).map(([k, l]) => <primitive key={k} object={l} dispose={null} />)}
      {[L.key, L.fill, L.rim].map((l, i) => <primitive key={`t${i}`} object={l.target} dispose={null} />)}
      {floor && <mesh geometry={cyc()} material={fm} receiveShadow />}
    </>
  );
};
/** a photo-studio cyclorama: floor curving up into a back wall (no horizon seam) */
let CYC: THREE.BufferGeometry | null = null;
const cyc = () => {
  if (CYC) return CYC;
  const pts: [number, number][] = [];   // (z, y) profile, front -> back
  for (let i = 0; i <= 10; i++) pts.push([12 - i * 1.4, 0]);
  const R = 3.5, z0 = -2.2;
  for (let i = 1; i <= 24; i++) { const a = (i / 24) * (Math.PI / 2); pts.push([z0 - Math.sin(a) * R, R - Math.cos(a) * R]); }
  pts.push([z0 - R, 14]);
  const g = new THREE.PlaneGeometry(40, 1, 8, pts.length - 1);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) { const row = Math.round((0.5 - p.getY(i)) * (pts.length - 1)); const [z, y] = pts[row]; p.setXYZ(i, p.getX(i), y, z); }
  g.computeVertexNormals();
  CYC = g;
  return g;
};
const Vignette: React.FC = () => <div style={{ position: "absolute", inset: 0, background: "radial-gradient(ellipse at 50% 46%, rgba(255,248,236,0.0) 35%, rgba(120,80,40,0.22) 100%)" }} />;
const Label: React.FC<{ text: string; y?: number; size?: number }> = ({ text, y = 1395, size = 58 }) => (
  <div style={{ position: "absolute", left: 0, top: y, width: 1080, textAlign: "center", fontFamily: HAND, fontSize: size, color: "#4a3626", lineHeight: 1 }}>{text}</div>
);

// ---------------------------------------------------------------- close-ups
const T = 1.2;
type Cell = { label: string; expr: Expr2Input; fx?: Partial<Face2>; look?: [number, number, number?]; pose?: PoseDef };
export const CELLS: Cell[] = [
  { label: "calm", expr: "calm" },
  { label: "proud", expr: "proud", look: [0, 6] },
  { label: "shocked", expr: "shocked", look: [0, 3] },
  { label: "terrified", expr: "terrified", look: [0, -3, 4] },
  { label: "“not again…”", expr: "annoyed", look: [-6, 4, -4] },
  { label: "crying", expr: "crying", look: [0, -4] },
  { label: "dazed · soot · no brows", expr: "dazed", fx: { soot: 1, browHide: 1 }, look: [0, 0, 8] },
  { label: "determined", expr: "determined", look: [0, -2] },
  { label: "grin", expr: "grin" },
  { label: "surprised", expr: "surprised" },
  { label: "suspicious", expr: "suspicious", look: [8, 0] },
  { label: "happy tears", expr: "sobHappy" },
  { label: "happy", expr: "happy" },
  { label: "wince", expr: "wince" },
  { label: "angry", expr: "angry" },
  { label: "smug", expr: "smug", look: [6, 4, 4] },
];
const CU_ROT = 14;
const cuHead = headWorld({ spec: RANGER, pose: "stand", t: T, rotationY: CU_ROT });

const closeUp = (c: Cell, i: number): Shot => ({
  id: `cu${i}`, from: i, to: i + 1, ink: false, bloom: 0.25,
  cam: [{ f: i, pos: [cuHead.x + 0.5, cuHead.y - 0.02, cuHead.z + 4.6], look: [cuHead.x + 0.02, cuHead.y - 0.04, cuHead.z], fov: 25 }],
  scene: () => (<>
    <Studio target={[cuHead.x, cuHead.y, cuHead.z]} />
    <Person spec={RANGER} pose="stand" t={T} blink={0} rotationY={CU_ROT} expr2={c.expr} faceFx={c.fx} look={c.look} />
  </>),
  overlay: () => (<><Vignette /><Label text={c.label} /></>),
});

// ---------------------------------------------------------------- full hero
const full = (id: string, f: number, pose: PoseDef, expr: Expr2Input, rot: number, label: string, fx?: Partial<Face2>): Shot => ({
  id, from: f, to: f + 1, ink: false, bloom: 0.25,
  cam: [{ f, pos: [0.6, 1.05, 6.4], look: [0, 0.86, 0], fov: 22 }],
  scene: () => (<>
    <Studio target={[0, 0.9, 0]} floor="#e2c9a6" />
    <Person spec={RANGER} pose={pose} t={T} blink={0} rotationY={rot} expr2={expr} faceFx={fx} />
  </>),
  overlay: () => (<><Vignette /><Label text={label} y={1760} /></>),
});

// ---------------------------------------------------------------- one shot, the face changes
const CHANGE: Parameters<typeof exprTrack>[0] = [
  [0, "content"], [28, "surprised", 9], [48, "shocked", 8], [80, "crying", 18],
];
const change: Shot = {
  id: "change", from: 30, to: 150, ink: false, bloom: 0.25,
  cam: [{ f: 30, pos: [cuHead.x + 0.45, cuHead.y + 0.0, cuHead.z + 4.4], look: [cuHead.x + 0.02, cuHead.y - 0.03, cuHead.z], fov: 25 },
    { f: 149, pos: [cuHead.x + 0.35, cuHead.y - 0.01, cuHead.z + 3.9], look: [cuHead.x + 0.02, cuHead.y - 0.03, cuHead.z], fov: 25 }],
  scene: ({ lf }) => {
    const jolt = Math.max(0, Math.min(1, (lf - 48) / 5)) * Math.exp(-Math.max(0, lf - 53) / 14);
    const look: [number, number, number] = [5 * Math.sin(lf / 23), 2.5 * Math.sin(lf / 31) + 6 * jolt - 5 * Math.max(0, Math.min(1, (lf - 80) / 20)), 2 * Math.sin(lf / 41)];
    return (<>
      <Studio target={[cuHead.x, cuHead.y, cuHead.z]} />
      <Person spec={RANGER} pose="stand" t={T + lf / 30} blink={0} rotationY={CU_ROT} expr2={exprTrack(CHANGE, lf)} look={look} />
    </>);
  },
  overlay: ({ lf }) => (<><Vignette /><Label text={`frame ${lf}`} size={44} /></>),
};

const shots: Shot[] = [
  ...CELLS.map(closeUp),
  full("full", 20, PROUD_POSE, "proud", 28, "ranger · proud"),
  full("fullShock", 21, SHOCK_POSE, "shocked", -18, "ranger · shock"),
  change,
];
export const Gh04Face: React.FC = () => <Shots shots={shots} background="#e8d2b4" />;
