// 1911 street traffic, toy-like: <HorseCart> (a bay horse in harness walking with a four-beat gait, a two-wheeled
// delivery cart with barrels and sacks) and <OldCar> (an early open tourer: coal-scuttle bonnet, wooden-spoke wheels,
// brass lamps, tufted seats, folded hood). Both face +x in local space and are driven by `dist` (metres travelled:
// wheel turns, gait phase) — move them by changing `at` with the same distance. Everything set during render.
import React, { useMemo } from "react";
import * as THREE from "three";
import { Kit, kitMeshes, V3, xf } from "./kit";

// ---------------------------------------------------------------- wheels
const wheelKit = (R: number, tyre: number, spokes: number, rim: string, spoke: string, hub: string, width = 0.08) => {
  const k = new Kit();
  k.add("matte", new THREE.TorusGeometry(R - tyre / 2, tyre / 2, 8, 36), rim);
  for (let i = 0; i < spokes; i++) { const a = (i / spokes) * Math.PI * 2; k.rod("satin", [0, 0, 0], [Math.cos(a) * (R - tyre), Math.sin(a) * (R - tyre), 0], R * 0.045, spoke, 6); }
  k.cyl("satin", R * 0.16, R * 0.16, width * 1.6, [0, 0, 0], hub, { rot: [Math.PI / 2, 0, 0], seg: 12 });
  k.cyl("brass", R * 0.08, R * 0.1, width * 2.1, [0, 0, 0], "#c8a050", { rot: [Math.PI / 2, 0, 0], seg: 10 });
  return k.build();
};
const Wheel: React.FC<{ geos: ReturnType<typeof wheelKit>; at: V3; spin: number }> = ({ geos, at, spin }) => {
  const meshes = useMemo(() => kitMeshes(geos, "street"), [geos]);
  return <group position={at} rotation={[0, 0, spin]}>{meshes.map((m, i) => <primitive key={i} object={m} />)}</group>;
};

// ---------------------------------------------------------------- horse + cart
const HORSE = { body: "#7a4a2a", dark: "#2a1a10", hoof: "#2a2420", harness: "#241a14", blaze: "#e8dcc8" };
const horseBodyKit = () => {
  const k = new Kit(), c = HORSE;
  k.sphere("matte", 1, [0, 1.3, 0], c.body, [0.95, 0.46, 0.4], 24);                    // barrel
  k.sphere("matte", 1, [0.62, 1.38, 0], c.body, [0.42, 0.42, 0.36], 18);               // chest
  k.sphere("matte", 1, [-0.66, 1.35, 0], c.body, [0.42, 0.44, 0.39], 18);              // rump
  k.add("matte", new THREE.CylinderGeometry(0.17, 0.27, 0.85, 14), c.body, xf([0.98, 1.78, 0], [0, 0, -0.62]));   // neck
  k.add("matte", new THREE.CylinderGeometry(0.11, 0.17, 0.62, 14), c.body, xf([1.42, 1.86, 0], [0, 0, -2.05]));   // head
  k.sphere("matte", 1, [1.28, 2.06, 0], c.body, [0.17, 0.15, 0.15], 14);               // poll
  k.sphere("matte", 1, [1.66, 1.67, 0], c.body, [0.12, 0.1, 0.11], 12);                // muzzle
  k.box("matte", [0.05, 0.28, 0.07], [1.5, 1.86, 0], c.blaze, { rot: [0, 0, -2.05 + Math.PI / 2], r: 0.02 });
  for (const s of [-1, 1]) {
    k.add("matte", new THREE.ConeGeometry(0.045, 0.16, 8), c.body, xf([1.24, 2.22, s * 0.07], [s * 0.2, 0, 0.3]));
    k.sphere("matte", 0.028, [1.47, 1.98, s * 0.1], "#1a120c", 1, 8);                 // eyes
    k.box("matte", [0.12, 0.1, 0.02], [1.42, 2.0, s * 0.13], c.harness, { r: 0.01 }); // blinkers
  }
  k.box("matte", [0.62, 0.12, 0.07], [0.98, 2.03, 0], c.dark, { rot: [0, 0, -0.62], r: 0.03 });   // mane
  k.add("matte", new THREE.TorusGeometry(0.27, 0.07, 8, 20), c.harness, xf([0.74, 1.62, 0], [0, Math.PI / 2, -0.62]));  // collar
  k.box("matte", [0.08, 0.95, 0.84], [0.05, 1.3, 0], c.harness, { r: 0.02 });          // girth band
  k.box("matte", [1.4, 0.05, 0.82], [-0.05, 1.42, 0], c.harness);                      // traces (both sides)
  k.box("matte", [0.3, 0.12, 0.3], [0.05, 1.78, 0], c.harness, { r: 0.04 });            // saddle pad
  k.add("matte", new THREE.CylinderGeometry(0.06, 0.03, 0.7, 8), c.dark, xf([-1.05, 1.05, 0], [0, 0, 0.35]));  // tail
  return k.build();
};
const legKit = (front: boolean) => {
  const k = new Kit(), c = HORSE;
  k.add("matte", new THREE.CylinderGeometry(0.1, 0.075, 0.55, 10), c.body, xf([0, -0.27, 0]));
  k.add("matte", new THREE.CylinderGeometry(0.06, 0.055, 0.5, 10), c.body, xf([0, -0.8, 0]));
  k.sphere("matte", 0.075, [0, -0.55, 0], c.body, [1, 1, 1], 8);
  k.cyl("matte", 0.085, 0.07, 0.12, [0, -1.1, 0], c.hoof, { seg: 10 });
  k.cyl("matte", 0.075, 0.075, 0.1, [0, -0.98, 0], front ? "#e6dccc" : c.body, { seg: 10 });   // a white sock
  return k.build();
};
const cartKit = () => {
  const k = new Kit(), wood = "#9a7a52", dark = "#5a4430";
  k.box("satin", [2.3, 0.1, 1.45], [-2.45, 0.95, 0], wood, { r: 0.02 });
  for (const s of [-1, 1]) {
    k.box("satin", [2.3, 0.36, 0.06], [-2.45, 1.18, s * 0.72], wood, { r: 0.015 });
    for (let x = -3.5; x <= -1.4; x += 0.5) k.box("satin", [0.06, 0.42, 0.08], [x, 1.18, s * 0.74], dark);
    k.rod("satin", [-1.3, 0.98, s * 0.56], [0.55, 1.28, s * 0.42], 0.035, dark, 8);    // shafts
  }
  k.box("satin", [0.06, 0.36, 1.45], [-3.58, 1.18, 0], wood);
  k.box("satin", [0.12, 0.08, 1.7], [-2.35, 0.72, 0], dark);                               // axle
  k.box("satin", [0.5, 0.08, 1.2], [-1.4, 1.38, 0], dark, { r: 0.02 });                    // driver's bench
  k.box("satin", [0.08, 0.4, 1.2], [-1.6, 1.15, 0], dark);
  // cargo: barrels, sacks, a crate
  for (const [x, z] of [[-3.1, -0.35], [-3.1, 0.35], [-2.55, -0.38]] as [number, number][]) {
    k.cyl("satin", 0.27, 0.27, 0.62, [x, 1.32, z], "#8a6038", { seg: 16 });
    k.cyl("iron", 0.285, 0.285, 0.05, [x, 1.15, z], "#3a3430", { seg: 16 }); k.cyl("iron", 0.285, 0.285, 0.05, [x, 1.5, z], "#3a3430", { seg: 16 });
  }
  for (const [x, z] of [[-2.0, 0.3], [-2.2, -0.25], [-2.45, 0.35]] as [number, number][]) k.sphere("cloth", 0.3, [x, 1.2, z], "#cdb88e", [1.1, 0.7, 0.85], 12);
  k.box("satin", [0.5, 0.4, 0.45], [-1.95, 1.2, -0.38], "#a8885a", { r: 0.02 });
  return k.build();
};
const CART_WHEEL = () => wheelKit(0.72, 0.07, 12, "#3a2a1e", "#8a6a44", "#5a4430", 0.1);

export const HorseCart: React.FC<{ at: V3; yaw?: number; dist?: number; walking?: boolean }> = ({ at, yaw = 0, dist = 0, walking = true }) => {
  const body = useMemo(() => kitMeshes(horseBodyKit(), "street"), []);
  const legs = useMemo(() => [legKit(true), legKit(false)].map((g) => g), []);
  const legMeshes = useMemo(() => [0, 1, 2, 3].map((i) => kitMeshes(legs[i < 2 ? 0 : 1], "street")), [legs]);
  const cart = useMemo(() => kitMeshes(cartKit(), "street"), []);
  const wheel = useMemo(CART_WHEEL, []);
  const stride = 1.7, ph = (dist / stride) * Math.PI * 2;
  // walk: four-beat (LH, LF, RH, RF), quarter-cycle apart
  const legDefs: [number, number, number][] = [[0.62, 0.22, 0.25], [0.62, -0.22, 0.75], [-0.66, 0.2, 0], [-0.66, -0.2, 0.5]];
  const bob = walking ? Math.sin(ph * 2) * 0.025 : 0;
  return (
    <group position={at} rotation={[0, yaw, 0]}>
      <group position={[0, bob, 0]}>
        {body.map((m, i) => <primitive key={i} object={m} />)}
        {legDefs.map(([x, z, p], i) => (
          <group key={i} position={[x, 1.15, z]} rotation={[0, 0, walking ? Math.sin(ph + p * Math.PI * 2) * 0.38 : 0]}>
            {legMeshes[i].map((m, j) => <primitive key={j} object={m} />)}
          </group>
        ))}
      </group>
      {cart.map((m, i) => <primitive key={`c${i}`} object={m} />)}
      {[-1, 1].map((s) => <Wheel key={s} geos={wheel} at={[-2.35, 0.72, s * 0.86]} spin={-dist / 0.72} />)}
    </group>
  );
};

// ---------------------------------------------------------------- early motor car
const CAR = { paint: "#2c4a3c", dark: "#1c1e1e", leather: "#6a2a22", brass: "#c8a050" };
const carKit = () => {
  const k = new Kit(), c = CAR;
  // chassis
  for (const s of [-1, 1]) k.box("satin", [3.3, 0.12, 0.08], [0.1, 0.55, s * 0.42], c.dark);
  // coal-scuttle bonnet (side profile extruded across)
  const sh = new THREE.Shape();
  sh.moveTo(0.55, 0.6); sh.lineTo(0.55, 1.12); sh.quadraticCurveTo(1.2, 1.12, 1.55, 0.92); sh.lineTo(1.8, 0.72); sh.lineTo(1.8, 0.6); sh.lineTo(0.55, 0.6);
  const bon = new THREE.ExtrudeGeometry(sh, { depth: 0.78, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2 });
  bon.translate(0, 0, -0.39);
  k.add("satin", bon, c.paint);
  // radiator behind the bonnet (Renault style): brass frame
  k.box("brass", [0.08, 0.62, 0.86], [0.5, 0.95, 0], c.brass, { r: 0.02 });
  k.box("matte", [0.09, 0.5, 0.72], [0.5, 0.95, 0], "#2a2a28");
  // body tub with doors line, seats
  k.box("satin", [2.05, 0.55, 1.28], [-0.55, 0.92, 0], c.paint, { r: 0.08 });
  k.box("satin", [2.06, 0.06, 1.3], [-0.55, 1.2, 0], c.dark, { r: 0.02 });
  k.box("cloth", [0.5, 0.18, 1.1], [0.0, 1.2, 0], c.leather, { r: 0.06 });               // front seat
  k.box("cloth", [0.16, 0.5, 1.12], [-0.28, 1.42, 0], c.leather, { r: 0.06 });
  k.box("cloth", [0.6, 0.18, 1.12], [-1.05, 1.22, 0], c.leather, { r: 0.06 });           // rear seat
  k.box("cloth", [0.2, 0.62, 1.2], [-1.42, 1.5, 0], c.leather, { r: 0.08 });
  k.sphere("cloth", 1, [-1.68, 1.45, 0], "#2a2620", [0.22, 0.24, 0.66], 14);             // folded hood
  // fenders + running boards
  for (const s of [-1, 1]) {
    for (const x of [1.2, -1.0]) k.add("satin", new THREE.TorusGeometry(0.5, 0.03, 4, 16, Math.PI), c.dark, xf([x, 0.42, s * 0.72], [0, 0, 0], [1, 1, 5]));
    k.box("satin", [1.25, 0.04, 0.24], [0.1, 0.5, s * 0.74], c.dark);
  }
  // lamps, horn, steering
  for (const s of [-1, 1]) {
    k.cyl("brass", 0.1, 0.11, 0.18, [1.86, 0.98, s * 0.38], c.brass, { rot: [0, 0, Math.PI / 2], seg: 14 });
    k.cyl("glow", 0.085, 0.085, 0.01, [1.96, 0.98, s * 0.38], "#fff2d0", { rot: [0, 0, Math.PI / 2], seg: 14 });
    k.cyl("brass", 0.06, 0.07, 0.2, [0.48, 1.32, s * 0.5], c.brass, { seg: 10 });
  }
  k.add("brass", new THREE.TorusGeometry(0.06, 0.018, 6, 14), c.brass, xf([0.7, 1.3, 0.48], [0, Math.PI / 2, 0]));
  k.sphere("cloth", 0.06, [0.6, 1.36, 0.5], "#1a1a1a", 1, 10);
  k.rod("satin", [0.42, 0.75, 0.25], [0.18, 1.42, 0.25], 0.025, c.dark);
  k.add("satin", new THREE.TorusGeometry(0.19, 0.02, 6, 20), "#3a2618", xf([0.18, 1.44, 0.25], [0, Math.PI / 2, 0.55]));
  return k.build();
};
const CAR_WHEEL = () => wheelKit(0.42, 0.11, 10, "#1e1c1a", "#b8935c", "#8a6a44", 0.08);
export const OldCar: React.FC<{ at: V3; yaw?: number; dist?: number }> = ({ at, yaw = 0, dist = 0 }) => {
  const body = useMemo(() => kitMeshes(carKit(), "street"), []);
  const wheel = useMemo(CAR_WHEEL, []);
  return (
    <group position={at} rotation={[0, yaw, 0]}>
      {body.map((m, i) => <primitive key={i} object={m} />)}
      {[[1.2, -0.72], [1.2, 0.72], [-1.0, -0.72], [-1.0, 0.72]].map(([x, z], i) => <Wheel key={i} geos={wheel} at={[x, 0.42, z]} spin={-dist / 0.42} />)}
    </group>
  );
};
