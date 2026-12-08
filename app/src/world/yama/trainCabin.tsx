// Video 03 "Yamaguchi" (owner: agent C) — inside a 1945 third-class coach (toy scale for the cast: seat top 0.22 m):
// varnished wood panelling, cream clerestory ceiling, box seats in dark green moquette with wooden frames, brass
// luggage racks, sash windows (the lower sash raised: open to the sea air), a small shelf under each window.
//   <YamaCabin />   coach frame: x along the line (the train runs toward +x), z+ = the sea-side wall, floor at y = 0.
//   CABIN.heroSeat  where the window-side passenger sits (person origin, facing +x)
// Place it in the coast world at the moving coach: <group position={[coachX, COAST.trackY + CABIN.floorAbove, 0]}>.
import React, { useMemo } from "react";
import * as THREE from "three";
import { memo, rng, V3 } from "../util";

export const CABIN = {
  floorAbove: 0.95,                 // floor height above the rail tops
  x0: -3.3, x1: 3.3, zSea: 1.3, zLand: -1.3, h: 2.35,
  win: { w: 0.62, y0: 0.7, y1: 1.62, mid: 1.17, xs: [-2.92, -1.48, -0.72, 0.72, 1.48, 2.92] },   // one window beside each bench
  bays: [-2.2, 0, 2.2],
  seat: 0.22,
  heroSeat: [-0.8, 0, 0.84] as V3,  // person origin of the window-side passenger on the bench facing +x
};

type Col = string;
class G {
  ps: number[] = []; cs: number[] = []; ns: number[] = [];
  add(g0: THREE.BufferGeometry, col: Col) {
    const g = g0.index ? g0.toNonIndexed() : g0, p = g.attributes.position, n = g.attributes.normal, c = new THREE.Color(col).convertSRGBToLinear();
    for (let i = 0; i < p.count; i++) { this.ps.push(p.getX(i), p.getY(i), p.getZ(i)); this.ns.push(n.getX(i), n.getY(i), n.getZ(i)); this.cs.push(c.r, c.g, c.b); }
  }
  box(w: number, h: number, d: number, at: V3, col: Col) { const b = new THREE.BoxGeometry(w, h, d); b.translate(...at); this.add(b, col); }
  rod(a: V3, b: V3, r: number, col: Col) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), L = A.distanceTo(B);
    const c = new THREE.CylinderGeometry(r, r, L, 8); c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()));
    c.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); this.add(c, col);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.ps, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(this.ns, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.cs, 3));
    return g;
  }
}
const WOOD = "#6b4630", WOOD_D = "#4f3222", WOOD_L = "#8a6142", CREAM = "#ddd2ba", MOQ = "#3e5a4e", MOQ_D = "#304a40", BRASS = "#b8964e";

/** the walls with window holes (both sides), floor, ceiling, partitions */
const shellGeo = () => memo("yama-cabin-shell", () => {
  const k = new G(), { x0, x1, zSea, zLand, h, win } = CABIN, T = 0.08;
  k.box(x1 - x0, 0.06, zSea - zLand + 0.2, [0, -0.03, 0], "#4a3a2c");                 // floor
  // ceiling: flat sides + raised clerestory middle
  k.box(x1 - x0, 0.05, 0.75, [0, h, zSea - 0.37], CREAM); k.box(x1 - x0, 0.05, 0.75, [0, h, zLand + 0.37], CREAM);
  k.box(x1 - x0, 0.05, 1.2, [0, h + 0.28, 0], CREAM);
  for (const s of [-1, 1]) k.box(x1 - x0, 0.3, 0.04, [0, h + 0.13, s * 0.6], CREAM);
  for (let x = x0 + 0.4; x < x1; x += 1.1) k.box(0.05, 0.05, zSea - zLand, [x, h - 0.04, 0], WOOD_L);   // roof ribs
  for (const [z, s] of [[zSea, 1], [zLand, -1]] as [number, number][]) {
    const zc = z + s * T / 2;
    // below the windows (wainscot), above them, and the piers between them
    k.box(x1 - x0, win.y0, T, [0, win.y0 / 2, zc], WOOD_D);
    k.box(x1 - x0, h - win.y1, T, [0, (win.y1 + h) / 2, zc], WOOD);
    const edges = [x0, ...win.xs.slice().sort((a, b) => a - b).flatMap((x) => [x - win.w / 2, x + win.w / 2]), x1];
    for (let i = 0; i < edges.length; i += 2) if (edges[i + 1] > edges[i]) k.box(edges[i + 1] - edges[i], win.y1 - win.y0, T, [(edges[i] + edges[i + 1]) / 2, (win.y0 + win.y1) / 2, zc], WOOD);
    // window frames, mid rails (the lower sash is raised behind the upper one), sills
    for (const x of win.xs) {
      const zi = z - s * 0.03;
      for (const dx of [-1, 1]) k.box(0.06, win.y1 - win.y0 + 0.06, 0.06, [x + dx * win.w / 2, (win.y0 + win.y1) / 2, zi], WOOD_L);
      k.box(win.w + 0.06, 0.06, 0.06, [x, win.y1, zi], WOOD_L);
      k.box(win.w, 0.07, 0.07, [x, win.mid, zi + s * 0.015], WOOD_L);
      k.box(win.w + 0.12, 0.035, 0.18, [x, win.y0 - 0.01, z - s * 0.06], WOOD_L);
      k.box(0.5, 0.025, 0.16, [x, win.y0 - 0.12, z - s * 0.12], WOOD_L);                    // the little shelf
      k.box(0.03, 0.1, 0.03, [x, win.y0 - 0.18, z - s * 0.06], WOOD_D);
      k.box(win.w - 0.04, 0.12, 0.05, [x, win.y1 - 0.08, z - s * 0.01], "#5a4a38");          // the rolled-up blind
    }
    // a thin moulding at the sill line and below the ceiling
    k.box(x1 - x0, 0.03, 0.03, [0, win.y0 - 0.25, z - s * 0.02], WOOD_L);
    k.box(x1 - x0, 0.04, 0.04, [0, h - 0.03, z - s * 0.03], WOOD_L);
  }
  // end partitions (to the vestibules) with a door frame
  for (const x of [x0, x1]) { k.box(0.08, h, zSea - zLand, [x, h / 2, 0], WOOD); k.box(0.1, 1.9, 0.75, [x, 0.95, 0], WOOD_D); }
  return k.build();
});
/** benches: pairs facing each other on both sides of the aisle, around each window */
const seatsGeo = () => memo("yama-cabin-seats", () => {
  const k = new G(), m = new G(), S = CABIN.seat;
  for (const wx of CABIN.bays) for (const side of [1, -1]) {
    const z0 = side > 0 ? 0.32 : -1.25, z1 = side > 0 ? 1.25 : -0.32, zc = (z0 + z1) / 2, zw = z1 - z0;
    for (const f of [-1, 1]) {     // f = -1: the bench on the -x side (faces +x)
      const bx = wx + f * 0.79;
      k.box(0.42, S - 0.06, zw, [bx, (S - 0.06) / 2, zc], WOOD_D);                // base
      m.box(0.44, 0.07, zw - 0.02, [bx, S - 0.035, zc], MOQ);                     // cushion
      k.box(0.07, 0.86, zw, [wx + f * 1.05, 0.43, zc], WOOD);                      // back frame
      m.box(0.05, 0.5, zw - 0.06, [wx + f * 1.0, S + 0.33, zc], MOQ_D);            // back cushion
      k.box(0.1, 0.05, zw + 0.02, [wx + f * 1.05, 0.88, zc], WOOD_L);              // top rail
      // arm rest on the aisle end
      const za = side > 0 ? z0 : z1;
      k.box(0.42, 0.05, 0.05, [bx, 0.4, za], WOOD_L); k.box(0.05, 0.4, 0.05, [bx + f * -0.15, 0.2, za], WOOD_L);
    }
  }
  // luggage racks along both walls: brass rails on brackets with a slatted shelf
  for (const s of [1, -1]) {
    const z = s * (CABIN.zSea - 0.2);
    for (let x = CABIN.x0 + 0.5; x < CABIN.x1; x += 1.1) k.box(0.04, 0.04, 0.4, [x, 1.88, s * (CABIN.zSea - 0.2)], BRASS);
    for (const dz of [-0.16, 0.0, 0.16]) k.rod([CABIN.x0 + 0.1, 1.9, z + dz], [CABIN.x1 - 0.1, 1.9, z + dz], 0.012, BRASS);
    k.rod([CABIN.x0 + 0.1, 1.98, z - s * 0.2], [CABIN.x1 - 0.1, 1.98, z - s * 0.2], 0.014, BRASS);
  }
  // lamps on the clerestory (off by day)
  for (const x of [-2.2, 0, 2.2]) k.box(0.18, 0.06, 0.18, [x, CABIN.h + 0.23, 0], "#e8e0cc");
  return { wood: k.build(), cloth: m.build() };
});
/** a bag and a wrapped bundle on the racks, a hat on a hook: lived-in */
const luggageGeo = () => memo("yama-cabin-luggage", () => {
  const k = new G(), r = rng(5);
  k.box(0.42, 0.2, 0.3, [-2.6, 2.02, 1.08], "#6a5236"); k.box(0.36, 0.16, 0.28, [1.5, 2.0, -1.08], "#5a4632");
  k.box(0.5, 0.22, 0.3, [2.6, 2.03, 1.08], "#8a7a5e"); k.box(0.3, 0.18, 0.26, [-1.6, 2.0, -1.08], "#3e4a5a");
  void r;
  return k.build();
});
const MATS = () => memo("yama-cabin-mats", () => ({
  wood: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.02 }),
  cloth: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0 }),
  glass: new THREE.MeshStandardMaterial({ color: "#dfe8ea", transparent: true, opacity: 0.1, roughness: 0.05, metalness: 0, depthWrite: false, side: THREE.DoubleSide }),
}));
export const YamaCabin: React.FC<{ shadows?: boolean }> = ({ shadows = true }) => {
  const M = MATS(), shell = shellGeo(), seats = seatsGeo(), lug = luggageGeo();
  const panes = useMemo(() => CABIN.win.xs.flatMap((x) => [CABIN.zSea, CABIN.zLand].map((z) => ({ x, z }))), []);
  return (
    <group>
      <mesh geometry={shell} material={M.wood} castShadow={shadows} receiveShadow={shadows} />
      <mesh geometry={seats.wood} material={M.wood} castShadow={shadows} receiveShadow={shadows} />
      <mesh geometry={seats.cloth} material={M.cloth} castShadow={shadows} receiveShadow={shadows} />
      <mesh geometry={lug} material={M.cloth} castShadow={shadows} receiveShadow={shadows} />
      {panes.map((p, i) => (
        <mesh key={i} material={M.glass} position={[p.x, (CABIN.win.mid + CABIN.win.y1) / 2, p.z - Math.sign(p.z) * 0.04]} renderOrder={3}>
          <planeGeometry args={[CABIN.win.w, CABIN.win.y1 - CABIN.win.mid]} />
        </mesh>
      ))}
    </group>
  );
};
