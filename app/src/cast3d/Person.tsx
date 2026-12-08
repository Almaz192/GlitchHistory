// <Person>: one toy-like 3D person from a spec, posed by named (blendable) poses, with an analytic painted face.
// Render-safe: every matrix, material, colour, texture and uniform is computed or created DURING RENDER (useMemo for
// creation); nothing is set in effects (the only effect disposes materials on unmount).
import React, { useEffect, useMemo } from "react";
import * as THREE from "three";
import { DIM, Bone, Mats, PoseInput, IK, V3, Rig, stackRig, addRot, solveArm, fk, poseRig } from "./rig";
import { applyFace, detailTexture, ExprInput, faceOf, makeHeadMaterial, LAYOUT } from "./face";
import { applyFace2, Expr2Input, Face2, faceOf2, makeHead2Material } from "./face2";
import * as P from "./parts";
import { PersonSpec, mixHex, agedHead, faded, shade, hashId } from "./spec";
import * as PM from "./parts_mona";
import { Skirt, SKIRTS } from "./skirt";
import { HatFxMaterial, makeHatFxMaterial, setHatFx } from "./hatFx";
import { HairFireFx } from "../world/storm/hairFireFx";

export type RifleMode = "hands" | "back" | "ground" | "none";
export type PersonProps = {
  spec: PersonSpec;
  pose?: PoseInput;            // a pose name, or a stack [base, { pose, w, mask }, ...] (rig.ts)
  t?: number;                  // seconds: walk cycle, breathing, automatic blinks, head shake
  expr?: ExprInput;            // expression name / params / weighted mix (face.ts)
  // face v2 (spec.faceStyle = "v2", face2.ts): expression / mix, overrides on top (soot, browHide ...), pupil gaze [x, y]
  expr2?: Expr2Input; faceFx?: Partial<Face2>; gaze?: [number, number];
  look?: [number, number, number?];  // head turn: yaw (+ = to the person's left), pitch (+ = up), roll; degrees
  blink?: number;              // 0..1 (default: automatic blinks from t)
  shake?: number;              // slow "no" head shake amplitude 0..1 (uses t)
  age?: number; wear?: number; // override the spec (0..1)
  position?: V3; rotationY?: number; scale?: number;   // rotationY in degrees
  rifle?: RifleMode; flashlight?: boolean | number;     // number = add a spot light of that intensity to the lamp
  paper?: boolean; book?: "pocket" | "hand" | "none";
  reachL?: IK; reachR?: IK;    // exact wrist goals (person space) applied on top of the pose
  headOnly?: boolean;          // just the head (+hat, hair), its centre at the origin (sheets, inserts)
  hat?: boolean;               // show the hat (default true)
  breathe?: boolean;           // default true
  shadows?: boolean;           // cast / receive shadows (default true)
  catchlight?: number;         // emissive strength of the eye highlights (default 0.55; raise for night scenes)
  attach?: (M: Mats) => React.ReactNode;   // extra props in person space, given this frame's bone matrices (props_mona.tsx)
  // video 04 (campaign hat only): lightning scorch marks on the hat 0..7 (fractional = the newest mark grows in),
  // ember glow on the newest mark 0..1, burning hair under the brim 0..1 (flames + smoke + warm light), and the frame
  // that animates the fire (default round(t * 30))
  scorch?: number; scorchHot?: number; hairFire?: number; fxFrame?: number;
  // soft motivated fill on the face (sky light / a flash's afterglow / a lamp off-screen): a small point light that
  // rides with the head, ~0.9 m in front of the face and a little above, reaching ~2.5 m. Value = candela
  // (illuminance on the face ~ fill / 0.8; the storm key is ~1.5 lux): 0.6-1.2 keeps a face warm apricot in dark storm
  // light without flattening it. fillColor default warm white.
  fill?: number; fillColor?: string;
};

const D2R = Math.PI / 180;
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const q10 = (x: number) => Math.round(clamp01(x) * 10) / 10;

/** automatic blinks: one every ~3-5 s, sometimes double, deterministic per person */
export function autoBlink(t: number, seed: number) {
  const T = 3.1 + (seed % 9) * 0.21, d = 0.17;
  const ph = (((t + (seed % 13) * 0.37) % T) + T) % T;
  if (ph < d) return Math.sin((Math.PI * ph) / d);
  if (seed % 3 === 0 && ph > 0.28 && ph < 0.28 + d) return Math.sin((Math.PI * (ph - 0.28)) / d);
  return 0;
}

type RigArgs = Pick<PersonProps, "spec" | "pose" | "t" | "look" | "shake" | "age" | "reachL" | "reachR" | "breathe">;
/** the final rig of a person on this frame (pose stack + age stoop + breathing + look + shake + reach) */
export function personRig(p: RigArgs): Rig {
  const t = p.t ?? 0, age = clamp01(p.age ?? p.spec.age ?? 0);
  const rig = stackRig(p.pose ?? "stand", t);
  if (age > 0) {
    addRot(rig, "spine", [8 * age, 0, 0]); addRot(rig, "neck", [7 * age, 0, 0]); addRot(rig, "head", [-9 * age, 0, 0]);
    addRot(rig, "knL", [3 * age, 0, 0]); addRot(rig, "knR", [3 * age, 0, 0]);
  }
  if (p.breathe ?? true) { const b = Math.sin((2 * Math.PI * t) / 4.2); addRot(rig, "spine", [-0.9 * b, 0, 0]); addRot(rig, "neck", [0.6 * b, 0, 0]); }
  const [ly, lp, lr = 0] = p.look ?? [0, 0, 0];
  const sy = (p.shake ?? 0) * 17 * Math.sin(2 * Math.PI * t * 1.25);
  if (ly || lp || lr || sy) { addRot(rig, "neck", [-lp * 0.35, (ly + sy) * 0.35, lr * 0.35]); addRot(rig, "head", [-lp * 0.65, (ly + sy) * 0.65, lr * 0.65]); }
  if (p.reachL) solveArm(rig, 1, p.reachL);
  if (p.reachR) solveArm(rig, -1, p.reachR);
  return rig;
}
type Placed = RigArgs & Pick<PersonProps, "position" | "rotationY" | "scale" | "headOnly">;
const rootMatrix = (p: Placed) => new THREE.Matrix4().compose(
  new THREE.Vector3(...(p.position ?? [0, 0, 0])),
  new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (p.rotationY ?? 0) * D2R),
  new THREE.Vector3().setScalar((p.scale ?? 1) * (p.spec.height ?? 1)));
/** world position of a point given in a bone's space (for cameras, props and other people) */
export const personPoint = (p: Placed, bone: Bone, local: V3 = [0, 0, 0]) => {
  const rig = personRig(p);
  if (p.headOnly) return new THREE.Vector3(...local).applyMatrix4(headOnlyMatrix(rig)).applyMatrix4(rootMatrix(p));
  return new THREE.Vector3(...local).applyMatrix4(fk(rig)[bone]).applyMatrix4(rootMatrix(p));
};
/** head-only mode: the head bone placed so the head centre sits at the origin, turned by neck + head */
const headOnlyMatrix = (rig: Rig) => new THREE.Matrix4().makeRotationFromQuaternion(rig.q.neck.clone().multiply(rig.q.head)).multiply(new THREE.Matrix4().makeTranslation(0, -DIM.headC, 0));
/** world matrix of the head centre (head bone, origin moved to the head centre; no head-shape scale) */
export const headCentreMatrix = (p: Placed) => {
  const rig = personRig(p);
  const hb = p.headOnly ? headOnlyMatrix(rig) : fk(rig).head;
  return rootMatrix(p).multiply(hb.clone().multiply(new THREE.Matrix4().makeTranslation(0, DIM.headC, 0)));
};
/** world centre of the head */
export const headWorld = (p: Placed) => personPoint(p, "head", [0, DIM.headC, 0]);
/** world position of an eye on the head surface (side 1 = the person's left eye, -1 = right); `out` > 0 moves the
 *  point that far in front of the surface (a camera target / an eye-push end point) */
export function eyeWorld(p: Placed, side: 1 | -1 = 1, out = 0) {
  const s = P.SHAPE[p.spec.headShape ?? "round"], R = DIM.headR;
  const ex = side * (LAYOUT.eyeX + (p.spec.face?.eyeGap ?? 0)), ey = LAYOUT.eyeY + (p.spec.face?.eyeY ?? 0);
  const n = new THREE.Vector3(ex, ey, Math.sqrt(Math.max(0, 1 - ex * ex - ey * ey)));
  const local: V3 = [n.x * R * s[0] + n.x * out, DIM.headC + n.y * R * s[1] + n.y * out, n.z * R * s[2] + n.z * out];
  return personPoint(p, "head", local);
}

// ---------------------------------------------------------------- materials
type MatOpt = { map?: THREE.Texture | null; rough?: number; metal?: number; side?: THREE.Side; emissive?: string; ei?: number };
class Bank {
  m = new Map<string, THREE.MeshStandardMaterial>();
  get(role: string, color: string, o: MatOpt = {}) {
    let mat = this.m.get(role);
    if (!mat) {
      mat = new THREE.MeshStandardMaterial({ roughness: o.rough ?? 0.93, metalness: o.metal ?? 0, side: o.side ?? THREE.FrontSide, map: o.map ?? null });
      this.m.set(role, mat);
    }
    mat.color.set(color);
    if (o.map !== undefined && mat.map !== o.map) { mat.map = o.map; mat.needsUpdate = true; }
    if (o.emissive) { mat.emissive.set(o.emissive); mat.emissiveIntensity = o.ei ?? 1; }
    return mat;
  }
  dispose() { this.m.forEach((x) => x.dispose()); }
}

// rifle: local +y = barrel axis (butt at 0, muzzle at RIFLE.len), +z = top (sights / bolt), grip at RIFLE.grip
export const RIFLE = { len: 1.02, grip: 0.36, fore: 0.66 };
const Zf = new THREE.Vector3(0, 0, 1);
const basis = (origin: THREE.Vector3, yAx: THREE.Vector3, zRef: THREE.Vector3) => {
  const y = yAx.clone().normalize();
  let z = zRef.clone().addScaledVector(y, -zRef.dot(y));
  if (z.lengthSq() < 1e-6) z = new THREE.Vector3(1, 0, 0).addScaledVector(y, -y.x);
  z.normalize();
  const x = new THREE.Vector3().crossVectors(y, z).normalize();
  return new THREE.Matrix4().makeBasis(x, y, z).setPosition(origin);
};
const handCentre = (m: Mats, b: Bone) => new THREE.Vector3(0, -0.045, 0.004).applyMatrix4(m[b]);
/** where the rifle is (person space) for a mode */
export function rifleMatrix(m: Mats, mode: Exclude<RifleMode, "none">) {
  if (mode === "hands") {
    const r = handCentre(m, "haR"), l = handCentre(m, "haL");
    const d = l.clone().sub(r);
    if (d.lengthSq() < 1e-4) d.set(0.5, 1, 0);
    d.normalize();
    return basis(r.clone().addScaledVector(d, -RIFLE.grip), d, Zf);
  }
  if (mode === "back") {
    const local = basis(new THREE.Vector3(0.1, -0.08, -0.21), new THREE.Vector3(-0.33, 1, 0.02), new THREE.Vector3(0, 0, -1));
    return m.spine.clone().multiply(local);
  }
  // on the ground exactly where "layRifle" puts it down (so switching hands -> ground does not pop)
  if (!groundM) {
    const lay = rifleMatrix(fk(poseRig("layRifle")), "hands");
    const o = new THREE.Vector3().setFromMatrixPosition(lay), ax = new THREE.Vector3().setFromMatrixColumn(lay, 1);
    ax.y = 0; ax.normalize(); o.y = 0.035;
    groundM = basis(o, ax, Zf);
  }
  return groundM.clone();
}
let groundM: THREE.Matrix4 | null = null;

// ---------------------------------------------------------------- the component
export const Person: React.FC<PersonProps> = (props) => {
  const { spec } = props;
  const t = props.t ?? 0;
  const age = clamp01(props.age ?? spec.age ?? 0);
  const wear = clamp01(props.wear ?? (spec.wearWithAge ? age : spec.wear ?? 0));
  const seed = spec.seed ?? hashId(spec.id);
  const shape = spec.headShape ?? "round";
  const bank = useMemo(() => new Bank(), []);
  const head = useMemo(() => makeHeadMaterial(), []);
  const v2 = spec.faceStyle === "v2";
  const head2 = useMemo(() => (v2 ? makeHead2Material() : null), [v2]);
  const hatFx = useMemo<HatFxMaterial>(() => makeHatFxMaterial(), []);
  const fillLight = useMemo(() => new THREE.PointLight("#fff1e4", 0, 2.5, 2), []);
  fillLight.intensity = Math.max(0, props.fill ?? 0);
  fillLight.color.set(props.fillColor ?? "#fff1e4");
  fillLight.position.set(0, 0.12, 0.9);
  useEffect(() => () => { bank.dispose(); head.mat.dispose(); head2?.mat.dispose(); hatFx.dispose(); }, [bank, head, head2, hatFx]);
  const sh = props.shadows ?? true;

  // ---------------- rig
  const rig = personRig(props);
  const M = fk(rig);

  // ---------------- colours / materials
  const headCol = mixHex(spec.head, spec.headOld ?? agedHead(spec.head), age);
  const browCol = mixHex(spec.brow ?? "#2b1e17", spec.browOld ?? "#b9b3a9", age);
  const hairCol = spec.hair ? mixHex(spec.hair.color, spec.hair.colorOld ?? "#b8b2a8", age) : "#000";
  head.mat.color.set(headCol);
  const det = detailTexture({
    freckles: q10((spec.face?.freckles ?? 0) * (1 - 0.45 * age)), stubble: q10(((age - 0.12) / 0.55) * (spec.face?.stubble ?? 0.8)), hollow: q10(age * 0.9),
    wrinkles: q10((age - 0.25) * 1.2), moustache: spec.face?.moustache ?? "none",
    stubbleCol: mixHex("#2a221c", "#d2cdc4", q10(age)), moustacheCol: mixHex(spec.brow ?? "#2b1e17", spec.browOld ?? "#b9b3a9", q10(age)),
    skin: mixHex(spec.head, spec.headOld ?? agedHead(spec.head), q10(age)), seed,
  });
  const f = faceOf(props.expr ?? "neutral");
  f.lidT = Math.min(0.92, f.lidT + 0.07 * age); f.bags = Math.max(f.bags, 0.45 * age); f.hl *= 1 - 0.18 * age;
  // hair: a shell for bare heads / headbands; under a cap only painted temples (a shell there reads as a black stripe)
  const capped = (props.hat ?? true) && !!spec.hat && (spec.hat.kind === "fieldCap" || spec.hat.kind === "officerCap" || spec.hat.kind === "campaign");
  const hairShell = !!spec.hair && spec.hair.kind !== "none" && !capped && !((props.hat ?? true) && spec.hat?.kind === "moto");
  if (head2) {
    head2.mat.color.set(headCol);
    const f2 = faceOf2(props.expr2 ?? "neutral", props.gaze ? { ...props.faceFx, gazeX: props.gaze[0], gazeY: props.gaze[1] } : props.faceFx);
    applyFace2(head2, f2, spec.face2 ?? {}, { blink: props.blink ?? autoBlink(t, seed), t, R: DIM.headR, shape: P.SHAPE[shape], browCol, hairCol: spec.hair && capped ? hairCol : null, catchlight: props.catchlight ?? 0.55, seed });
  }
  applyFace(head, f, spec.face ?? {}, { blink: props.blink ?? autoBlink(t, seed), detail: det, browCol, catchlight: props.catchlight ?? 0.55, R: DIM.headR, shape: P.SHAPE[shape], sideHair: spec.hair && capped ? hairCol : null });

  const w = Math.round((spec.build ?? 1) * (1 - 0.1 * age) * 100) / 100;   // quantised: geometries are cached per width
  const ragged = wear > 0.55;
  const skin = bank.get("skin", headCol, { rough: 0.8 });
  const pat2 = spec.top.pattern === "stripes" || spec.top.pattern === "paint" ? PM.patternTexture(spec.top.pattern, spec.top.color) : null;
  const top = bank.get("top", spec.top.pattern ? faded("#ffffff", wear) : faded(spec.top.color, wear), { map: pat2 ?? (spec.top.pattern === "seventies" ? P.seventiesTexture() : P.wearTexture(wear, seed)) });
  const topSide = bank.get("topSide", pat2 ? faded("#ffffff", wear) : faded(spec.top.color, wear), { map: pat2 ?? (spec.top.pattern === "seventies" ? P.seventiesTexture() : P.wearTexture(wear, seed + 3)), side: THREE.DoubleSide });
  const bottom = bank.get("bottom", faded(spec.bottom.color, wear), { map: P.wearTexture(wear, seed + 1) });
  const bottomSide = bank.get("bottomSide", faded(spec.bottom.color, wear), { map: P.wearTexture(wear, seed + 2), side: THREE.DoubleSide });
  const trim = bank.get("trim", shade(faded(spec.top.color, wear), 0.82));
  const button = bank.get("button", spec.top.buttons ?? shade(spec.top.color, 0.55), { rough: 0.6 });
  const leather = bank.get("leather", faded(spec.belt ?? "#6b4a2e", wear * 0.6), { rough: 0.75 });
  const strapM = bank.get("strap", faded(spec.strap ?? "#8a7a55", wear), { side: THREE.DoubleSide });
  const shoe = bank.get("shoe", faded(spec.shoes.color, wear * 0.5), { rough: 0.72 });
  const sole = bank.get("sole", spec.shoes.sole ?? shade(spec.shoes.color, 0.45), { rough: 0.8 });
  const hairM = bank.get("hair", hairCol, { rough: 0.85, side: THREE.DoubleSide });
  const hatM = bank.get("hat", faded(spec.hat?.color ?? "#888", wear), { map: P.wearTexture(wear * 0.45, seed + 4), side: THREE.DoubleSide });
  const hatBand = bank.get("hatBand", faded(spec.hat?.band ?? shade(spec.hat?.color ?? "#888", 0.75), wear));
  const peak = bank.get("peak", spec.hat?.peak ?? "#2a2622", { rough: 0.55 });
  // video 04: straw / scorched campaign hat (only when asked: older videos keep the plain hat material)
  const fxHat = spec.hat?.kind === "campaign" && (spec.hat.straw || props.scorch !== undefined);
  if (fxHat) setHatFx(hatFx, { color: faded(spec.hat!.color, wear), map: hatM.map, scorch: props.scorch ?? 0, hot: props.scorchHot, straw: spec.hat!.straw });
  const crownM = fxHat ? hatFx : hatM;
  const metal = bank.get("metal", "#3c3e42", { rough: 0.45, metal: 0.35 });
  const wood = bank.get("wood", "#7d4c2c", { rough: 0.62 });

  const mk = (key: string, g: THREE.BufferGeometry, m: THREE.Material, pos?: V3, rot?: V3, scale?: V3 | number) =>
    <mesh key={key} geometry={g} material={m} position={pos} rotation={rot} scale={scale} castShadow={sh} receiveShadow={sh} />;
  const bone = (b: Bone, kids: React.ReactNode, mat?: THREE.Matrix4) => <group key={b} matrixAutoUpdate={false} matrix={mat ?? M[b]}>{kids}</group>;

  // ---------------- head (head bone space; centre at headC)
  const R = DIM.headR, hs = P.SHAPE[shape];
  const hatOn = (props.hat ?? true) && spec.hat;
  const headKids = (
    <group position={[0, DIM.headC, 0]}>
      {mk("head", P.headGeo(shape), spec.faceless ? skin : head2 ? head2.mat : head.mat)}
      <group scale={hs}>
        {hairShell && mk("hair", spec.hair!.kind === "fringe" || spec.hair!.kind === "bun" ? PM.hairGeo2(spec.hair!.kind) : P.hairGeo(spec.hair!.kind), hairM)}
        {spec.beard && mk("beard", PM.beardGeo(spec.beard.kind), bank.get("beard", mixHex(spec.beard.color, spec.beard.colorOld ?? "#d9d4cb", age), { rough: 0.92, side: THREE.DoubleSide }))}
        {hatOn && spec.hat!.kind === "fieldCap" && <>
          {mk("cap", P.fieldCapCrown(), hatM)}
          {mk("capBand", P.fieldCapBand(), hatBand)}
          {mk("visor", P.visor(0.11, 0.15), hatBand, [0, R * P.CAP_Y + 0.004, R * 0.74], [0.36, 0, 0])}
          {spec.hat!.flaps !== false && mk("flaps", P.capFlaps(), hatM)}
        </>}
        {hatOn && spec.hat!.kind === "officerCap" && <>
          {mk("pband", P.peakBand(), hatBand)}
          {mk("ptop", P.peakTop(), hatM, [0, 0, 0], [-0.07, 0, 0])}
          {mk("pvisor", P.visor(0.11, 0.17), peak, [0, R * 0.47, R * 0.83], [0.4, 0, 0])}
        </>}
        {hatOn && spec.hat!.kind === "salakot" && mk("salakot", P.salakot(), hatM)}
        {hatOn && spec.hat!.kind === "campaign" && <>
          {mk("cCrown", P.campaignCrown(), crownM)}
          {mk("cBand", P.campaignBand(), hatBand)}
          {/* the wide brim casts no shadow (it would black out the painted eyes); it still receives */}
          <mesh key="cBrim" geometry={P.campaignBrim()} material={crownM} receiveShadow={sh} />
        </>}
        {hatOn && PM.monaHat(spec.hat!.kind)?.map((h) => mk(h.key, h.g,
          h.role === "hat" ? hatM : h.role === "band" ? hatBand : h.role === "peak" ? peak
            : h.role === "visor" ? bank.get("visor", "#16181c", { rough: 0.2, metal: 0.45 }) : bank.get("hatTrim", spec.hat!.peak ?? "#d8cfc0"),
          h.pos, h.rot, h.scale))}
        {hatOn && spec.hat!.kind === "headband" && <>
          {mk("hband", P.ring(R * 0.925, R * 0.925, 0.05, 0.035), hatBand, [0, R * 0.38, 0])}
          {mk("knot1", P.rbox(0.035, 0.09, 0.016, 0.007), hatBand, [0.03, R * 0.38 - 0.045, -R * 0.95], [0.25, 0, 0.35])}
          {mk("knot2", P.rbox(0.035, 0.08, 0.016, 0.007), hatBand, [-0.025, R * 0.38 - 0.04, -R * 0.95], [0.25, 0, -0.3])}
        </>}
        {spec.glasses && (() => {
          const gm = bank.get("glasses", spec.glasses!, { rough: 0.5 });
          const ex = LAYOUT.eyeX * R, ey = LAYOUT.eyeY * R, ez = Math.sqrt(R * R - ex * ex) + 0.016;
          const tor = P.geo("glassRim", () => new THREE.TorusGeometry(0.05, 0.0065, 8, 36));
          return <>
            {mk("gl1", tor, gm, [ex, ey, ez], [0, 0.3, 0])}
            {mk("gl2", tor, gm, [-ex, ey, ez], [0, -0.3, 0])}
            {mk("glb", P.cyl(0.005, 0.005, 0.085), gm, [0, ey + 0.01, ez + 0.012], [0, 0, Math.PI / 2])}
          </>;
        })()}
      </group>
      {(props.fill ?? 0) > 0 && <primitive object={fillLight} dispose={null} />}
      {props.hairFire !== undefined && <HairFireFx amount={props.hairFire} f={props.fxFrame ?? Math.round(t * 30)} seed={seed % 97} />}
    </group>
  );

  if (props.headOnly) {
    const hm = headOnlyMatrix(rig);
    return (
      <group position={props.position} rotation={[0, (props.rotationY ?? 0) * D2R, 0]} scale={(props.scale ?? 1) * (spec.height ?? 1)}>
        {bone("head", headKids, hm)}
      </group>
    );
  }

  // ---------------- torso (spine space)
  const tsx = P.TORSO_SX * w, tsz = P.TORSO_SZ * w;
  const tSurf = P.surfOf(P.TORSO, tsx, tsz);
  /** a point on the torso front (x, y) with the facing angle */
  const onT = (x: number, y: number, back = false): { p: V3; ry: number } => {
    const [rx, rz] = tSurf(y), z = rz * Math.sqrt(Math.max(0, 1 - (x / rx) ** 2)) * (back ? -1 : 1);
    return { p: [x, y, z], ry: Math.atan2(x / (rx * rx), z / (rz * rz)) };
  };
  const isUniform = spec.top.kind === "uniform", isCoat = spec.top.kind === "coat";
  const torsoKids: React.ReactNode[] = [mk("torso", P.lathe("torso", P.TORSO, tsx, tsz, 48), top)];
  if (spec.top.collar || isUniform) {
    torsoKids.push(mk("collar", P.ring(0.118 * w, 0.1 * w, 0.045, 0.12), trim, [0, 0.336, 0.006], [0.22, 0, 0]));
    for (const s of [-1, 1]) torsoKids.push(mk(`cf${s}`, P.rbox(0.07, 0.055, 0.012, 0.01), trim, [s * 0.045, 0.312, 0.098 * w], [0.5, s * 0.35, s * 0.55]));
  }
  if (isUniform || spec.top.kind === "shirt") {
    for (const [i, y] of [0.27, 0.19, 0.11, 0.03].entries()) { const o = onT(0, y); torsoKids.push(mk(`btn${i}`, P.sphere(0.0095, 10, 8), button, [0, y, o.p[2] + 0.004])); }
  }
  if (spec.top.pockets) for (const s of [-1, 1]) {
    const o = onT(s * 0.095, 0.19);
    torsoKids.push(<group key={`pk${s}`} position={o.p} rotation={[-0.08, o.ry, 0]}>
      {mk("p", P.rbox(0.078, 0.085, 0.016, 0.012), top, [0, 0, 0.002])}
      {mk("f", P.rbox(0.084, 0.03, 0.02, 0.009), trim, [0, 0.036, 0.006])}
      {mk("b", P.sphere(0.008, 10, 8), button, [0, 0.03, 0.017])}
    </group>);
  }
  if (isCoat) {
    const inner = bank.get("inner", spec.top.inner ?? "#d8d2c4");
    const o = onT(0, 0.265);
    torsoKids.push(<group key="coatV" position={o.p} rotation={[-0.32, 0, 0]}>
      {mk("v", P.rbox(0.085, 0.15, 0.012, 0.01), inner, [0, -0.01, 0.0])}
      {mk("l1", P.rbox(0.04, 0.2, 0.014, 0.008), trim, [0.05, -0.02, 0.008], [0, 0, 0.32])}
      {mk("l2", P.rbox(0.04, 0.2, 0.014, 0.008), trim, [-0.05, -0.02, 0.008], [0, 0, -0.32])}
    </group>);
    for (const [i, y] of [0.14, 0.05, -0.03].entries()) { const b = onT(0.0, y); torsoKids.push(mk(`cb${i}`, P.sphere(0.012, 10, 8), button, [0.012, y, b.p[2] + 0.004])); }
  }
  monaTorso(spec, w, onT, torsoKids, mk, bank, { top, trim, button, wear });
  if (spec.strap) {
    torsoKids.push(mk("strap", P.wrapBand(`strap:${w.toFixed(3)}`, tSurf, [-0.03, 0.17, 0], [0.62, 0.79, 0], [0, 0, 1], 0.25, 0.2, 0.048, 0.007), strapM));
  }
  if (spec.backpack) {
    const bp = bank.get("pack", faded(spec.backpack, wear)), bpd = bank.get("packD", shade(spec.backpack, 0.78));
    const zb = -tSurf(0.18)[1] - 0.075;
    torsoKids.push(<group key="pack">
      {mk("body", P.rbox(0.32 * w, 0.36, 0.16, 0.055), bp, [0, 0.16, zb])}
      {mk("flap", P.rbox(0.33 * w, 0.13, 0.17, 0.045), bpd, [0, 0.28, zb - 0.004])}
      {mk("pocket", P.rbox(0.2, 0.13, 0.05, 0.03), bpd, [0, 0.08, zb - 0.095])}
      {spec.bedroll && mk("roll", P.cyl(0.058, 0.058, 0.38, 20), bank.get("bedroll", spec.bedroll), [0, 0.39, zb + 0.01], [0, 0, Math.PI / 2])}
      {[-1, 1].map((s) => <React.Fragment key={s}>{mk(`ps${s}`, P.wrapBand(`pstrap${s}:${w.toFixed(3)}`, tSurf, [s * 0.105, 0.18, 0], [0.12 * s, 1, 0], [0, 0, 1], 0.19, 0.2, 0.042, 0.009), bpd)}</React.Fragment>)}
    </group>);
  }

  // ---------------- pelvis (pelvis space)
  const hipSX = 1.04 * w, hipSZ = 0.74 * w;
  const hSurf = P.surfOf(P.HIPS, hipSX, hipSZ);
  const pelvisKids: React.ReactNode[] = [mk("hips", P.lathe("hips", P.HIPS, hipSX, hipSZ, 40), bottom)];
  if (spec.belt) {
    pelvisKids.push(mk("belt", P.wrapBand(`belt:${w.toFixed(3)}`, hSurf, [0, 0.068, 0], [1, 0, 0], [0, 0, 1], 0.2, 0.2, 0.05, 0.004), leather));
    pelvisKids.push(mk("buckle", P.rbox(0.05, 0.042, 0.014, 0.008), bank.get("buckle", "#8c7b52", { rough: 0.5, metal: 0.3 }), [0, 0.068, hSurf(0.068)[1] + 0.008]));
  }
  if (spec.pouches) for (const s of [-1, 1]) {
    const [rx, rz] = hSurf(0.05), x = s * 0.11, z = rz * Math.sqrt(1 - (x / rx) ** 2);
    pelvisKids.push(mk(`pouch${s}`, P.rbox(0.075, 0.065, 0.042, 0.014), bank.get("pouch", faded(spec.pouches, wear * 0.6), { rough: 0.75 }), [x, 0.045, z + 0.018], [0, Math.atan2(x / (rx * rx), z / (rz * rz)), 0]));
  }
  if (spec.satchel) pelvisKids.push(mk("satchel", P.rbox(0.075, 0.17, 0.2, 0.035), bank.get("satchel", faded(spec.satchel, wear)), [-hSurf(0)[0] - 0.035, -0.04, 0.02], [0, 0, -0.06]));
  if (spec.canteen) pelvisKids.push(<group key="canteen" position={[hSurf(0)[0] + 0.03, -0.02, -0.07]} rotation={[0, 0, 0.06]}>
    {mk("c", P.rbox(0.055, 0.15, 0.12, 0.05), bank.get("canteen", faded(spec.canteen, wear)), [0, 0, 0])}
    {mk("cap", P.cyl(0.018, 0.018, 0.03), metal, [0, 0.085, 0])}
  </group>);
  if (isCoat) {
    pelvisKids.push(mk("skirt", P.lathe(`skirt`, [[0.25, -0.33], [0.236, -0.18], [0.222, -0.02], [0.216, 0.1]], hipSX * 1.03, hipSZ * 1.08, 40), topSide));
    const bookOn = (props.book ?? (spec.book ? "pocket" : "none")) === "pocket";
    const [rx, rz] = hSurf(-0.1); const px = -0.11, pz = rz * 1.08 * 1.08 * Math.sqrt(Math.max(0, 1 - (px / (rx * 1.03)) ** 2));
    pelvisKids.push(<group key="pocket" position={[px, -0.16, pz + 0.01]} rotation={[0.05, Math.atan2(px, pz) * 0.8, 0]}>
      {bookOn && mk("book", P.rbox(0.095, 0.13, 0.026, 0.006), bank.get("book", spec.book ?? "#6e2b25", { rough: 0.7 }), [0.0, 0.07, -0.006], [0, 0, 0.08])}
      {mk("pk", P.rbox(0.13, 0.12, 0.022, 0.012), trim, [0, 0, 0.004])}
    </group>);
  }

  // ---------------- arms
  const sleeves = spec.top.sleeves;
  const armKids = (s: 1 | -1) => {
    const up: React.ReactNode[] = [mk("ua", P.taper(0.054 * w, 0.047 * w, DIM.upper), skin)];
    const fo: React.ReactNode[] = [mk("fa", P.taper(0.047 * w, 0.042 * w, DIM.fore), skin)];
    const sm = top;
    up.push(mk("shp", P.sphere(0.066 * w, 20, 14), sm, [0, -0.012, 0]));
    if (sleeves === "short") up.push(mk("sl", ragged ? P.tube(0.07 * w, 0.068 * w, 0.12, 0.03, seed + s) : P.taper(0.07 * w, 0.067 * w, 0.1), ragged ? topSide : sm));
    if (sleeves === "rolled") {
      up.push(mk("sl", ragged ? P.tube(0.069 * w, 0.066 * w, DIM.upper - 0.01, 0.04, seed + s) : P.taper(0.069 * w, 0.064 * w, DIM.upper - 0.04), ragged ? topSide : sm));
      if (!ragged) up.push(mk("roll", P.ring(0.066 * w, 0.066 * w, 0.042, 0.13), trim, [0, -DIM.upper + 0.035, 0]));
    }
    if (sleeves === "long") {
      up.push(mk("sl", P.taper(0.069 * w, 0.064 * w, DIM.upper), sm));
      fo.push(mk("sl2", ragged ? P.tube(0.064 * w, 0.06 * w, DIM.fore - 0.01, 0.035, seed + 5 * s) : P.taper(0.064 * w, 0.058 * w, DIM.fore - 0.025), ragged ? topSide : sm));
      if (!ragged) fo.push(mk("cuff", P.ring(0.058 * w, 0.058 * w, 0.035, 0.12), trim, [0, -DIM.fore + 0.03, 0]));
    }
    const hand: React.ReactNode[] = [
      mk("mitt", P.rbox(0.052 * w, 0.098, 0.078, 0.025), skin, [0, -0.046, 0.004]),
      mk("thumb", P.limb(0.017 * w, 0.03), skin, [0, -0.012, 0.04], [-0.75, 0, 0]),
    ];
    const b = s > 0 ? (["shL", "elL", "haL"] as const) : (["shR", "elR", "haR"] as const);
    return [bone(b[0], up), bone(b[1], fo), bone(b[2], hand)];
  };

  // ---------------- legs
  const legKids = (s: 1 | -1) => {
    const th: React.ReactNode[] = [mk("th", P.taper(0.074 * w, 0.066 * w, DIM.thigh), skin)];
    const sn: React.ReactNode[] = [mk("sn", P.taper(0.064 * w, 0.055 * w, DIM.shin), skin)];
    const ft: React.ReactNode[] = [];
    const kind = spec.bottom.kind;
    if (kind === "shorts") th.push(mk("tr", P.taper(0.09 * w, 0.089 * w, 0.14), bottom));
    else th.push(mk("tr", P.taper(0.088 * w, 0.081 * w, DIM.thigh), bottom));
    if (kind === "trousers" && spec.bottom.wraps) {
      sn.push(mk("blouse", P.taper(0.084 * w, 0.078 * w, 0.065), bottom));
      const wm = bank.get("wraps", faded(spec.bottom.wraps, wear), { map: P.wearTexture(wear, seed + 6) });
      const n = ragged ? 4 : 5;
      for (let i = 0; i < n; i++) {
        const y = -0.085 - i * 0.034, r = (0.064 - (0.009 * (i + 1)) / n) * w + 0.008;
        const loose = ragged && i === 1;
        sn.push(mk(`wr${i}`, P.ring(r, r * 0.97, 0.03, 0.12), wm, [0, y - (loose ? 0.012 : 0), 0], [(i % 2 ? 0.14 : -0.1) + (loose ? 0.25 : 0), 0, i % 2 ? 0.05 : -0.04]));
      }
    } else if (kind === "trousers") {
      sn.push(mk("tr2", ragged ? P.tube(0.08 * w, 0.077 * w, DIM.shin - 0.02, 0.03, seed + 7 * s) : P.taper(0.08 * w, 0.072 * w, DIM.shin - 0.03), ragged ? bottomSide : bottom));
    } else if (kind === "flares") {
      sn.push(mk("tr2", P.tube(0.08 * w, 0.104 * w, DIM.shin + 0.035), bottomSide));
    }
    if (spec.shoes.sock && kind === "shorts") sn.push(mk("sock", P.ring(0.058 * w, 0.058 * w, 0.07, 0.12), bank.get("sock", spec.shoes.sock), [0, -DIM.shin + 0.035, 0]));
    // feet (foot space: ankle at 0, ground at -ankle)
    const gy = -DIM.ankle, k = spec.shoes.kind;
    if (k === "boots") {
      ft.push(mk("shaft", P.taper(0.072 * w, 0.07 * w, 0.06), shoe, [0, 0.055, 0]));
      ft.push(mk("boot", P.rbox(0.125 * w, 0.1, 0.205, 0.048), shoe, [0, gy + 0.06, 0.035]));
      ft.push(mk("sole", P.rbox(0.13 * w, 0.026, 0.215, 0.012), sole, [0, gy + 0.013, 0.036]));
    } else if (k === "shoes") {
      ft.push(mk("boot", P.rbox(0.115 * w, 0.08, 0.2, 0.04), shoe, [0, gy + 0.05, 0.035]));
      ft.push(mk("sole", P.rbox(0.12 * w, 0.02, 0.205, 0.01), sole, [0, gy + 0.01, 0.036]));
    } else if (k === "sneakers") {
      ft.push(mk("boot", P.rbox(0.12 * w, 0.085, 0.205, 0.042), shoe, [0, gy + 0.055, 0.035]));
      ft.push(mk("sole", P.rbox(0.125 * w, 0.03, 0.215, 0.012), sole, [0, gy + 0.015, 0.036]));
      ft.push(mk("toe", P.rbox(0.1 * w, 0.03, 0.05, 0.014), sole, [0, gy + 0.035, 0.12]));
    } else {
      ft.push(mk("foot", P.rbox(0.105 * w, 0.06, 0.19, 0.03), skin, [0, gy + 0.04, 0.03]));
      ft.push(mk("sole", P.rbox(0.115 * w, 0.018, 0.205, 0.008), sole, [0, gy + 0.009, 0.032]));
      ft.push(mk("strapA", P.rbox(0.11 * w, 0.014, 0.025, 0.006), shoe, [0, gy + 0.058, 0.06]));
    }
    const b = s > 0 ? (["hipL", "knL", "ftL"] as const) : (["hipR", "knR", "ftR"] as const);
    return [bone(b[0], th), bone(b[1], sn), bone(b[2], ft)];
  };

  // ---------------- held props (person space)
  const rifleMode: RifleMode = props.rifle ?? spec.rifle ?? "none";
  const flash = props.flashlight ?? spec.flashlight ?? false;
  const handProps: React.ReactNode[] = [];
  if (flash) {
    handProps.push(<group key="flash" matrixAutoUpdate={false} matrix={M.haR}>
      <Flashlight sh={sh} bank={bank} intensity={typeof flash === "number" ? flash : 0} />
    </group>);
  }
  if ((props.book ?? "none") === "hand") {
    handProps.push(<group key="bookHand" matrixAutoUpdate={false} matrix={M.haL}>
      {mk("book", P.rbox(0.095, 0.13, 0.026, 0.006), bank.get("book", spec.book ?? "#6e2b25", { rough: 0.7 }), [-0.035, -0.07, 0.03], [0.2, 0, 0])}
    </group>);
  }
  if (props.paper) {
    const l = handCentre(M, "haL"), r = handCentre(M, "haR");
    const c = l.clone().add(r).multiplyScalar(0.5).add(new THREE.Vector3(0, 0.09, 0.0));
    const eye = new THREE.Vector3(0, DIM.headC, 0.2).applyMatrix4(M.head);
    // x runs hand to hand, z (the printed side) faces the reader's eyes
    // tilted up toward the reader but kept fairly upright, so the sheet reads from the front too
    const xa = l.clone().sub(r).normalize(), back = new THREE.Vector3(0, 0, -1).transformDirection(M.spine);
    const zr = eye.clone().sub(c).normalize().add(back.multiplyScalar(0.9));
    const z = zr.addScaledVector(xa, -zr.dot(xa)).normalize(), y = new THREE.Vector3().crossVectors(z, xa);
    const pm = new THREE.Matrix4().makeBasis(xa, y, z).setPosition(c);
    const paper = bank.get("paper", "#ffffff", { map: P.paperTexture(), rough: 0.9 }), paperB = bank.get("paperB", "#e9e1cd", { rough: 0.9 });
    handProps.push(<group key="paper" matrixAutoUpdate={false} matrix={pm}>
      {mk("front", P.geo("paperPlane2", () => new THREE.PlaneGeometry(0.23, 0.31)), paper, [0, 0, 0.001])}
      {mk("back", P.geo("paperPlaneB2", () => new THREE.PlaneGeometry(0.23, 0.31)), paperB, [0, 0, -0.001], [0, Math.PI, 0])}
    </group>);
  }
  if (rifleMode !== "none") handProps.push(<group key="rifle" matrixAutoUpdate={false} matrix={rifleMatrix(M, rifleMode)}><RifleModel sh={sh} wood={wood} metal={metal} sling={strapM} /></group>);

  return (
    <group position={props.position} rotation={[0, (props.rotationY ?? 0) * D2R, 0]} scale={(props.scale ?? 1) * (spec.height ?? 1)}>
      {bone("pelvis", pelvisKids)}
      {bone("spine", torsoKids)}
      {bone("neck", mk("neck", P.cyl(0.062 * w, 0.066 * w, 0.1), skin, [0, 0.03, 0]))}
      {bone("head", headKids)}
      {armKids(1)}{armKids(-1)}
      {legKids(1)}{legKids(-1)}
      {handProps}
      {SKIRTS[spec.top.kind] && <Skirt M={M} def={SKIRTS[spec.top.kind]} sx={hipSX * 1.03} sz={hipSZ * 1.08} mat={spec.top.kind === "dress" ? bottomSide : topSide} sh={sh} />}
      {props.attach?.(M)}
    </group>
  );
};

// ---------------------------------------------------------------- video 02 torso details (smock, jacket, tunic, robe, dress, overalls, hi-vis vest)
type Mk = (key: string, g: THREE.BufferGeometry, m: THREE.Material, pos?: V3, rot?: V3, scale?: V3 | number) => React.ReactNode;
function monaTorso(spec: PersonSpec, w: number, onT: (x: number, y: number) => { p: V3; ry: number }, kids: React.ReactNode[], mk: Mk, bank: Bank,
  m: { top: THREE.Material; trim: THREE.Material; button: THREE.Material; wear: number }) {
  const k = spec.top.kind;
  const btn = (i: number, y: number, x = 0, r = 0.0095) => { const o = onT(x, y); kids.push(mk(`m2b${i}`, P.sphere(r, 10, 8), m.button, [x, y, o.p[2] + 0.004])); };
  if (k === "smock") {
    // turn-down collar, a placket of buttons, a chest pocket
    kids.push(mk("m2col", P.ring(0.118 * w, 0.1 * w, 0.045, 0.12), m.trim, [0, 0.336, 0.006], [0.22, 0, 0]));
    for (const s of [-1, 1]) kids.push(mk(`m2cf${s}`, P.rbox(0.075, 0.06, 0.012, 0.01), m.trim, [s * 0.047, 0.31, 0.098 * w], [0.5, s * 0.35, s * 0.55]));
    [0.26, 0.17, 0.08, -0.01].forEach((y, i) => btn(i, y));
    const o = onT(0.1, 0.19);
    kids.push(<group key="m2pk" position={o.p} rotation={[-0.06, o.ry, 0]}>{mk("p", P.rbox(0.075, 0.075, 0.014, 0.01), m.trim, [0, 0, 0.002])}</group>);
  }
  if (k === "jacket") {
    // lapels over a white shirt + tie, three buttons, breast pocket line
    const inner = bank.get("inner", spec.top.inner ?? "#ece6d8");
    const o = onT(0, 0.265);
    const tie = spec.top.tie ? bank.get("tie", spec.top.tie) : null;
    kids.push(<group key="m2v" position={o.p} rotation={[-0.32, 0, 0]}>
      {mk("v", P.rbox(0.08, 0.15, 0.012, 0.01), inner, [0, -0.01, 0.0])}
      {tie && mk("tie", P.rbox(0.026, 0.13, 0.012, 0.006), tie, [0, -0.02, 0.008])}
      {tie && mk("knot", P.rbox(0.03, 0.025, 0.016, 0.008), tie, [0, 0.05, 0.01])}
      {mk("l1", P.rbox(0.042, 0.2, 0.014, 0.008), m.trim, [0.05, -0.02, 0.009], [0, 0, 0.34])}
      {mk("l2", P.rbox(0.042, 0.2, 0.014, 0.008), m.trim, [-0.05, -0.02, 0.009], [0, 0, -0.34])}
    </group>);
    [0.11, 0.03, -0.05].forEach((y, i) => btn(i, y, 0.006, 0.011));
    const pk = onT(0.105, 0.2);
    kids.push(<group key="m2pk" position={pk.p} rotation={[-0.06, pk.ry, 0]}>{mk("p", P.rbox(0.07, 0.012, 0.012, 0.005), m.trim, [0, 0, 0.004])}</group>);
  }
  if (k === "tunic") {
    kids.push(mk("m2neck", P.ring(0.11 * w, 0.085 * w, 0.03, 0.12), m.trim, [0, 0.33, 0.004], [0.12, 0, 0]));
    const o = onT(0, 0.2);
    kids.push(mk("m2lace", P.rbox(0.012, 0.16, 0.01, 0.005), m.trim, [0, 0.2, o.p[2] + 0.004], [-0.05, 0, 0]));
  }
  if (k === "robe") {
    // a wide soft collar (trim) and a long front band
    const tr = bank.get("robeTrim", spec.top.trim ?? shade(spec.top.color, 0.7));
    kids.push(mk("m2rcol", P.ring(0.135 * w, 0.115 * w, 0.06, 0.2), tr, [0, 0.32, 0.0], [0.18, 0, 0]));
    const o = onT(0, 0.12);
    kids.push(mk("m2band", P.rbox(0.045, 0.42, 0.012, 0.01), tr, [0, 0.12, o.p[2] + 0.006], [-0.06, 0, 0]));
  }
  if (k === "dress") {
    kids.push(mk("m2hcol", P.cyl(0.075 * w, 0.085 * w, 0.06, 24), m.top, [0, 0.355, 0.0]));
    [0.25, 0.19, 0.13, 0.07].forEach((y, i) => btn(i, y, 0, 0.007));
  }
  if (spec.overalls) {
    const ov = bank.get("overalls", faded(spec.overalls, m.wear));
    const metal = bank.get("ovMetal", "#9a8f7a", { rough: 0.45, metal: 0.4 });
    const o = onT(0, 0.1);
    kids.push(<group key="m2bib" position={[0, 0.1, o.p[2] - 0.004]} rotation={[-0.08, 0, 0]}>
      {mk("bib", P.rbox(0.2 * w, 0.2, 0.024, 0.012), ov, [0, 0, 0.006])}
      {mk("bp", P.rbox(0.1, 0.07, 0.012, 0.006), ov, [0, 0.02, 0.02])}
    </group>);
    for (const s of [-1, 1]) {
      const top = onT(s * 0.085 * w, 0.2);
      kids.push(mk(`m2br${s}`, P.rbox(0.035, 0.2, 0.012, 0.006), ov, [s * 0.088 * w, 0.27, top.p[2] - 0.03], [-0.62, s * 0.05, 0]));
      kids.push(mk(`m2bk${s}`, P.sphere(0.011, 10, 8), metal, [s * 0.082 * w, 0.195, top.p[2] + 0.012]));
    }
  }
  if (spec.vest) {
    const vm = bank.get("vest", faded(spec.vest, m.wear * 0.4), { rough: 0.75 });
    const refl = bank.get("vestRefl", "#d6dad8", { rough: 0.35, metal: 0.25 });
    const sx = P.TORSO_SX * w, sz = P.TORSO_SZ * w;
    kids.push(mk("m2vest", PM.vestGeo(sx, sz), vm));
    for (const y of [0.0, 0.1]) { const r = PM.torsoR(y) * 1.06; kids.push(mk(`m2vr${y}`, P.ring(r * sx, r * sz * 1.06, 0.032, 0.022), refl, [0, y, 0])); }
  }
}

/** a long bolt-action rifle, generic (no markings). Local +y = barrel, butt at 0. */
const RifleModel: React.FC<{ sh: boolean; wood: THREE.Material; metal: THREE.Material; sling: THREE.Material }> = ({ sh, wood, metal, sling }) => {
  const m = (k: string, g: THREE.BufferGeometry, mat: THREE.Material, pos: V3, rot?: V3) => <mesh key={k} geometry={g} material={mat} position={pos} rotation={rot} castShadow={sh} receiveShadow={sh} />;
  const slingGeo = P.geo("rifleSling", () => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.16, -0.045), new THREE.Vector3(0, 0.3, -0.11), new THREE.Vector3(0, 0.5, -0.12), new THREE.Vector3(0, 0.72, -0.04)]), 24, 0.006, 6, false));
  return (
    <>
      {m("butt", P.rbox(0.042, 0.3, 0.11, 0.018), wood, [0, 0.15, -0.012])}
      {m("wrist", P.rbox(0.036, 0.14, 0.06, 0.016), wood, [0, 0.36, 0.0])}
      {m("fore", P.rbox(0.04, 0.47, 0.058, 0.016), wood, [0, 0.64, 0.004])}
      {m("recv", P.cyl(0.02, 0.02, 0.16, 14), metal, [0, 0.44, 0.03])}
      {m("bolt", P.limb(0.008, 0.035), metal, [0.022, 0.42, 0.036], [0, 0, 1.25])}
      {m("knob", P.sphere(0.013, 10, 8), metal, [0.052, 0.408, 0.036])}
      {m("barrel", P.cyl(0.0115, 0.0115, 0.42, 12), metal, [0, 0.81, 0.026])}
      {m("band1", P.cyl(0.031, 0.031, 0.02, 14), metal, [0, 0.6, 0.006])}
      {m("band2", P.cyl(0.031, 0.031, 0.02, 14), metal, [0, 0.84, 0.01])}
      {m("guard", P.rbox(0.012, 0.07, 0.03, 0.006), metal, [0, 0.4, -0.04])}
      {m("sight", P.rbox(0.01, 0.02, 0.016, 0.004), metal, [0, 1.0, 0.042])}
      {m("sling", slingGeo, sling, [0, 0, 0])}
    </>
  );
};
export const Rifle: React.FC<{ matrix?: THREE.Matrix4; position?: V3; rotation?: V3; shadows?: boolean }> = ({ matrix, position, rotation, shadows = true }) => {
  const bank = useMemo(() => new Bank(), []);
  useEffect(() => () => bank.dispose(), [bank]);
  const inner = <RifleModel sh={shadows} wood={bank.get("wood", "#7d4c2c", { rough: 0.62 })} metal={bank.get("metal", "#3c3e42", { rough: 0.45, metal: 0.35 })} sling={bank.get("sling", "#8a7a55", { side: THREE.DoubleSide })} />;
  return matrix ? <group matrixAutoUpdate={false} matrix={matrix}>{inner}</group> : <group position={position} rotation={rotation}>{inner}</group>;
};

/** flashlight in the hand (hand space: beam along -y, out of the fist); optional spot light */
const Flashlight: React.FC<{ sh: boolean; bank: Bank; intensity: number }> = ({ sh, bank, intensity }) => {
  const body = bank.get("flBody", "#4b5a4a", { rough: 0.6, metal: 0.2 }), rim = bank.get("flRim", "#9a9a92", { rough: 0.4, metal: 0.5 });
  const lens = bank.get("flLens", "#fff6dc", { emissive: "#fff1cf", ei: 3.2, rough: 0.3 });
  const spot = useMemo(() => {
    const s = new THREE.SpotLight("#fff1d6", 0, 14, 0.38, 0.55, 1.4);
    s.castShadow = false;
    return s;
  }, []);
  spot.intensity = intensity;
  spot.position.set(0, -0.15, 0.004);
  spot.target.position.set(0, -3.2, 0.004);
  const m = (k: string, g: THREE.BufferGeometry, mat: THREE.Material, pos: V3, rot?: V3) => <mesh key={k} geometry={g} material={mat} position={pos} rotation={rot} castShadow={sh} receiveShadow={sh} />;
  return (
    <>
      {m("body", P.cyl(0.02, 0.02, 0.13, 16), body, [0, -0.05, 0.004])}
      {m("head", P.cyl(0.031, 0.022, 0.05, 18), rim, [0, -0.13, 0.004])}
      {m("lens", P.geo("flLensDisc", () => new THREE.CircleGeometry(0.027, 24)), lens, [0, -0.1555, 0.004], [Math.PI / 2, 0, 0])}
      {intensity > 0 && <><primitive object={spot} dispose={null} /><primitive object={spot.target} dispose={null} /></>}
    </>
  );
};

/** the rig of a pose (re-export for tools / tests) */
export { poseRig };
