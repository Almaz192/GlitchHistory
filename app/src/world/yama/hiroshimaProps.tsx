// Video 03, shots 3-6 (owner: agent B) — hand props for the Hiroshima bureau and street, toy scale (people ~1.65 m):
// <Suitcase> (1940s leather case, lid 0..1, lying open on a desk or carried closed), <CalendarPad> (the tear-off
// calendar: the "5" page torn off along calPage(), the "6" page under it), <BoardDrawing> (the tanker drawing on the
// hero's board, rolling up from the near edge), <DrawingRoll> (the rolled drawing), <Hanko> (the name stamp: a small
// boxwood cylinder, its face red once inked), <StampDesk> (document + ink pad + the seal imprint fading in).
// Render-safe: geometry and materials are module-cached or built in useMemo; per-frame values are set during render.
import React, { useMemo } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { std, hmat, calPageTex, drawingTex, docTex, sealTex, SEAL_UV, V3, lerp, sramp, clamp01 } from "./hiroshimaKit";
import { BUREAU, boardMatrix, BOARD } from "./hiroshimaBureau";

const G = new Map<string, THREE.BufferGeometry>();
const geo = <T extends THREE.BufferGeometry>(k: string, make: () => T): T => { let g = G.get(k) as T | undefined; if (!g) { g = make(); G.set(k, g); } return g; };
const rbox = (w: number, h: number, d: number, r: number) => geo(`rb${w},${h},${d},${r}`, () => new RoundedBoxGeometry(w, h, d, 2, r));
const cyl = (r0: number, r1: number, h: number, s = 20) => geo(`cy${r0},${r1},${h},${s}`, () => new THREE.CylinderGeometry(r1, r0, h, s));

type MeshP = { g: THREE.BufferGeometry; m: THREE.Material; p?: V3; r?: V3; s?: V3 | number; sh?: boolean };
const M: React.FC<MeshP> = ({ g, m, p, r, s, sh = true }) => <mesh geometry={g} material={m} position={p} rotation={r} scale={s} castShadow={sh} receiveShadow={sh} />;
type Place = { position?: V3; rotation?: V3; matrix?: THREE.Matrix4 };
const Placed: React.FC<Place & { children: React.ReactNode }> = ({ position, rotation, matrix, children }) =>
  matrix ? <group matrixAutoUpdate={false} matrix={matrix}>{children}</group> : <group position={position} rotation={rotation}>{children}</group>;

// ---------------------------------------------------------------- suitcase
/** size in lying form: x = length, y = thickness (base + lid), z = depth; handle on the +z long side */
export const CASE = { L: 0.44, T: 0.13, D: 0.3 };
/** a leather suitcase lying on its back, origin at the bottom centre; lid 0 = shut, 1 = open (~110 deg). Rotate
 *  [-90 deg, 0, 0] (or use carryMatrix) to stand it up with the handle on top. */
export const Suitcase: React.FC<Place & { lid?: number; color?: string; shadows?: boolean }> = ({ lid = 0, color = "#7a4a2a", shadows = true, ...pl }) => {
  const { L, T, D } = CASE, h = T / 2;
  const leather = std(`hiro-case-${color}`, { color, roughness: 0.62 });
  const strap = std("hiro-case-trim", { color: "#4a2c18", roughness: 0.6 });
  const lining = std("hiro-case-lining", { color: "#b8a27a", roughness: 0.95 });
  const brass = std("hiro-brass", { color: "#c9a04e", roughness: 0.35, metalness: 0.8 });
  const a = -lid * 1.95;
  return (
    <Placed {...pl}>
      <M g={rbox(L, h, D, 0.018)} m={leather} p={[0, h / 2, 0]} sh={shadows} />
      {lid > 0.02 ? <M g={rbox(L - 0.03, 0.004, D - 0.03, 0.001)} m={lining} p={[0, h + 0.001, 0]} sh={false} /> : null}
      <group position={[0, h, -D / 2]} rotation={[a, 0, 0]}>
        <M g={rbox(L, h, D, 0.018)} m={leather} p={[0, h / 2, D / 2]} sh={shadows} />
        {[-1, 1].map((s) => <M key={s} g={rbox(0.03, h + 0.006, D + 0.006, 0.006)} m={strap} p={[s * L * 0.3, h / 2, D / 2]} sh={false} />)}
      </group>
      {[-1, 1].map((s) => <M key={s} g={rbox(0.03, h + 0.006, D + 0.006, 0.006)} m={strap} p={[s * L * 0.3, h / 2, 0]} sh={false} />)}
      {[-1, 1].map((s) => <M key={`l${s}`} g={rbox(0.035, 0.03, 0.012, 0.004)} m={brass} p={[s * L * 0.3, h, D / 2 + 0.006]} sh={false} />)}
      <group position={[0, h, D / 2 + 0.02]}>
        <M g={geo("hiro-case-handle", () => new THREE.TorusGeometry(0.05, 0.012, 8, 16, Math.PI))} m={strap} r={[Math.PI / 2, 0, 0]} p={[0, 0, 0.01]} />
      </group>
    </Placed>
  );
};
/** the suitcase carried closed in a hand (hand bone matrix), hanging below the fist, its length along the walk */
export function carryMatrix(hand: THREE.Matrix4) {
  return hand.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(0, -0.06, 0.0),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0)), new THREE.Vector3(1, 1, 1)))
    .multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2)).multiply(new THREE.Matrix4().makeTranslation(0, -CASE.T / 2, -CASE.D / 2 - 0.075));
}

// ---------------------------------------------------------------- tear-off calendar
export const CAL = { w: 0.27, h: 0.34 };
/** the page at rest on the pad (matrix: page centre, facing -z into the room) */
export const calRest = () => { const c = BUREAU.calendar; return new THREE.Matrix4().compose(new THREE.Vector3(c[0], c[1], c[2] - 0.0105), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI, 0)), new THREE.Vector3(1, 1, 1)); };
/** the pad on the wall: the "6" page, a stack under it, and the "5" page on top (at `page`, or on the pad when null) */
export const CalendarPad: React.FC<{ page: THREE.Matrix4 | null; show5?: boolean }> = ({ page, show5 = true }) => {
  const c = BUREAU.calendar;
  const p6 = std("hiro-cal6", { map: calPageTex(6), roughness: 0.9 });
  const p5 = std("hiro-cal5", { map: calPageTex(5), roughness: 0.9, side: THREE.DoubleSide });
  const stack = std("hiro-cal-stack", { color: "#e8e0cc", roughness: 0.95 });
  const plane = geo("hiro-cal-plane", () => new THREE.PlaneGeometry(CAL.w, CAL.h));
  return (
    <>
      <M g={rbox(CAL.w, CAL.h, 0.022, 0.003)} m={stack} p={[c[0], c[1], c[2] + 0.004]} />
      <mesh geometry={plane} material={p6} position={[c[0], c[1], c[2] - 0.0075]} rotation={[0, Math.PI, 0]} receiveShadow />
      {show5 ? <mesh geometry={plane} material={p5} matrixAutoUpdate={false} matrix={page ?? calRest()} castShadow receiveShadow /> : null}
    </>
  );
};

// ---------------------------------------------------------------- the tanker drawing on the hero's board
const PW = 0.78, PL = 0.46, U0 = -BOARD.len * 0.42;   // the hero's sheet: on the near half of his board
const rollR = (roll: number) => 0.012 + 0.028 * Math.sqrt(clamp01(roll));
/** world matrix of the roll's centre on the board (axis = local x of the result) for a roll amount 0..1 */
export function rollOnBoard(roll: number) {
  const hb = BUREAU.heroBoard;
  const u = U0 + clamp01(roll) * PL * 0.96, r = rollR(roll);
  return boardMatrix(hb.at[0], hb.at[2], hb.tilt, hb.top).multiply(new THREE.Matrix4().compose(new THREE.Vector3(u, r + 0.002, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0)), new THREE.Vector3(1, 1, 1)));
}
/** the drawing lying on the hero's board, rolled up from the near edge by `roll` (the roll itself: <DrawingRoll>) */
export const BoardDrawing: React.FC<{ roll: number; showRoll?: boolean }> = ({ roll, showRoll = true }) => {
  const hb = BUREAU.heroBoard;
  const tex = useMemo(() => { const t = drawingTex("tanker").clone(); t.needsUpdate = true; return t; }, []);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }), [tex]);
  const k = clamp01(roll) * 0.96, len = PL * (1 - k);
  tex.offset.set(0, 0); tex.repeat.set(1, 1);
  // the flat part keeps the far end of the sheet (u from k to 1 along the slope = texture v from 1 - ... )
  tex.repeat.set(1, 1 - k); tex.offset.set(0, k);
  const m = boardMatrix(hb.at[0], hb.at[2], hb.tilt, hb.top).multiply(new THREE.Matrix4().compose(new THREE.Vector3(U0 + PL - len / 2, 0.002, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, -Math.PI / 2)), new THREE.Vector3(1, 1, 1)));
  return (
    <>
      {len > 0.01 ? <mesh matrixAutoUpdate={false} matrix={m} material={mat} receiveShadow><planeGeometry args={[PW, len]} /></mesh> : null}
      {showRoll && roll > 0.01 ? <DrawingRoll matrix={rollOnBoard(roll)} r={rollR(roll)} /> : null}
    </>
  );
};
/** the rolled drawing: a paper cylinder (axis = local x), radius r, length = the sheet width */
export const DrawingRoll: React.FC<{ matrix: THREE.Matrix4; r?: number }> = ({ matrix, r = 0.04 }) => {
  const paper = std("hiro-roll", { color: "#efe8d6", roughness: 0.85 });
  const edge = std("hiro-roll-edge", { color: "#d9cfb6", roughness: 0.9 });
  return (
    <group matrixAutoUpdate={false} matrix={matrix}>
      <mesh geometry={cyl(1, 1, 1, 24)} material={paper} rotation={[0, 0, Math.PI / 2]} scale={[r, PW, r]} castShadow receiveShadow />
      {[-1, 1].map((s) => <mesh key={s} geometry={cyl(1, 1, 1, 24)} material={edge} rotation={[0, 0, Math.PI / 2]} position={[s * PW / 2, 0, 0]} scale={[r * 0.55, 0.004, r * 0.55]} />)}
    </group>
  );
};
export const ROLL_LEN = PW;

// ---------------------------------------------------------------- the name stamp
export const HANKO = { r: 0.019, h: 0.1 };
/** the hanko: origin at the centre of its stamping face, axis +y; `inked` reddens the face */
export const Hanko: React.FC<Place & { inked?: number }> = ({ inked = 0, ...pl }) => {
  const body = std("hiro-hanko", { color: "#e6d6ae", roughness: 0.45 });
  const cap = std("hiro-hanko-cap", { color: "#2e2118", roughness: 0.4 });
  const face = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.5 }), []);
  face.color.set("#d9c79c").lerp(new THREE.Color("#b3141e"), clamp01(inked));
  return (
    <Placed {...pl}>
      <M g={cyl(HANKO.r, HANKO.r * 0.94, HANKO.h * 0.8, 20)} m={body} p={[0, HANKO.h * 0.42, 0]} />
      <M g={cyl(HANKO.r * 0.94, HANKO.r * 0.7, HANKO.h * 0.2, 20)} m={cap} p={[0, HANKO.h * 0.9, 0]} />
      <M g={cyl(HANKO.r * 0.25, HANKO.r * 0.25, 0.004, 10)} m={face} p={[HANKO.r * 0.6, HANKO.h * 0.82, 0]} r={[0, 0, Math.PI / 2]} sh={false} />
      <M g={cyl(HANKO.r * 0.99, HANKO.r * 0.99, 0.004, 20)} m={face} p={[0, 0.002, 0]} sh={false} />
    </Placed>
  );
};

// ---------------------------------------------------------------- the stamp desk (document, ink pad, seal)
const SD = BUREAU.stampDesk;
export const DOC = { w: 0.3, h: 0.41, at: [SD.at[0] - 0.12, SD.top + 0.001, SD.at[2] + 0.05] as V3, yaw: 0.12 };
export const PAD = { r: 0.058, at: [SD.at[0] + 0.2, SD.top, SD.at[2] - 0.03] as V3 };
/** world point of the seal on the document */
export const sealPoint = (): V3 => {
  const v = new THREE.Vector3((SEAL_UV[0] - 0.5) * DOC.w, 0, -(SEAL_UV[1] - 0.5) * DOC.h).applyAxisAngle(new THREE.Vector3(0, 1, 0), DOC.yaw);
  return [DOC.at[0] + v.x, DOC.at[1], DOC.at[2] + v.z];
};
/** where the hanko rests on the desk before it is picked up (lying on its side) */
export const HANKO_REST: { at: V3; rot: V3 } = { at: [SD.at[0] + 0.17, SD.top + HANKO.r, SD.at[2] + 0.13], rot: [0, 0.5, Math.PI / 2] };
export const StampDesk: React.FC<{ seal: number; padOpen?: number }> = ({ seal, padOpen = 1 }) => {
  const doc = std("hiro-doc", { map: docTex(), roughness: 0.92 });
  const sealM = hmat("hiro-seal", () => new THREE.MeshStandardMaterial({ map: sealTex(), transparent: true, roughness: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })) as THREE.MeshStandardMaterial;
  sealM.opacity = clamp01(seal);
  const tin = std("hiro-tin", { color: "#2a2826", roughness: 0.35, metalness: 0.6 });
  const pad = std("hiro-pad", { color: "#a8121c", roughness: 0.75 });
  const sp = sealPoint();
  return (
    <>
      <group position={DOC.at} rotation={[0, DOC.yaw, 0]}>
        <mesh geometry={geo("hiro-docp", () => new THREE.PlaneGeometry(DOC.w, DOC.h))} material={doc} rotation={[-Math.PI / 2, 0, 0]} receiveShadow />
        {[0.003, 0.006].map((dy, i) => <mesh key={i} geometry={geo("hiro-docp", () => new THREE.PlaneGeometry(DOC.w, DOC.h))} material={std("hiro-doc-under", { color: "#ece4d0", roughness: 0.95 })} position={[0.008 * (i + 1), -dy, -0.006 * (i + 1)]} rotation={[-Math.PI / 2, 0, 0.02 * (i + 1)]} receiveShadow />)}
      </group>
      {seal > 0.001 ? <mesh geometry={geo("hiro-sealp", () => new THREE.PlaneGeometry(0.052, 0.052))} material={sealM} position={[sp[0], sp[1] + 0.0015, sp[2]]} rotation={[-Math.PI / 2, 0, DOC.yaw]} renderOrder={3} /> : null}
      <group position={PAD.at}>
        <M g={cyl(PAD.r, PAD.r, 0.022, 28)} m={tin} p={[0, 0.011, 0]} />
        <M g={cyl(PAD.r * 0.86, PAD.r * 0.86, 0.004, 28)} m={pad} p={[0, 0.0225, 0]} sh={false} />
        <group position={[0, 0.022, -PAD.r]} rotation={[-lerp(0, 1.95, padOpen), 0, 0]}>
          <M g={cyl(PAD.r * 1.02, PAD.r * 1.02, 0.012, 28)} m={tin} p={[0, 0.006, PAD.r]} />
        </group>
      </group>
    </>
  );
};
