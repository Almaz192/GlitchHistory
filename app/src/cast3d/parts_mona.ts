// Cast3D geometry for video 02 (Mona Lisa, 1911-1913 + Renaissance + 2025): hats, 3D beards, fringe / bun hair, the
// hi-vis vest shell, cloth patterns and the simple painted face of crowd heads. Head-space shapes are in the head
// group of <Person> (head centre at the origin, unit = DIM.headR before the head-shape scale), like parts.ts.
// Everything is procedural and cached per shape (parts.geo); nothing here touches the video 01 shapes.
import * as THREE from "three";
import { DIM } from "./rig";
import { geo, lathe, mergeGeos, TORSO, surfOf } from "./parts";

const R0 = DIM.headR;
const sm = (a: number, b: number, x: number) => { const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const L = (pts: [number, number][]) => pts.map(([r, y]) => [r * R0, y * R0] as [number, number]);
/** a lathe (profile in head radii) whose vertices are then moved by f(x, y, z) (all in metres) */
const latheD = (key: string, pts: [number, number][], segs: number, f?: (v: THREE.Vector3) => void) => geo(`m2lathe:${key}`, () => {
  const g = new THREE.LatheGeometry(L(pts).map(([r, y]) => new THREE.Vector2(Math.max(r, 1e-4), y)), segs);
  if (f) {
    const p = g.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); f(v); p.setXYZ(i, v.x, v.y, v.z); }
  }
  g.computeVertexNormals();
  return g;
});

// ---------------------------------------------------------------- hats (head space)
export type HatPart = { key: string; g: THREE.BufferGeometry; role: "hat" | "band" | "peak" | "trim" | "visor"; pos?: [number, number, number]; rot?: [number, number, number]; scale?: number };

/** a stiff visor (half ellipse, slightly cupped), extending toward +z */
const visorM = (len: number, wid: number, cup = 0.012) => geo(`m2visor:${len}:${wid}:${cup}`, () => {
  const g = new THREE.CylinderGeometry(1, 1, 0.012, 32, 1, false, -Math.PI / 2, Math.PI);
  g.scale(wid, 1, len);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i) / wid; p.setY(i, p.getY(i) - cup * x * x); }
  g.computeVertexNormals();
  return g;
});

/** the meshes of a video-02 hat kind (null for kinds this file does not own) */
export function monaHat(kind: string): HatPart[] | null {
  switch (kind) {
    case "flatCap": {
      // 1911 working man's flat cap: low, flat, the crown slides forward over a short stiff peak
      const crown = latheD("flatCap", [[0.86, 0.5], [0.9, 0.6], [0.96, 0.73], [0.95, 0.85], [0.8, 0.97], [0.45, 1.05], [0, 1.07]], 48, (v) => {
        const k = sm(0.5 * R0, 1.0 * R0, v.y);
        v.z += 0.17 * R0 * k * (0.6 + 0.4 * Math.max(0, v.z / R0));
        v.x *= 1 + 0.04 * k;
        v.y -= 0.05 * R0 * k * Math.max(0, v.z / R0);
      });
      return [
        { key: "fc", g: crown, role: "hat" },
        { key: "fcb", g: lathe("m2fcband", L([[0.86, 0.495], [0.875, 0.495], [0.885, 0.56], [0.87, 0.565]]), 1, 1, 48), role: "band" },
        { key: "fcv", g: visorM(0.1 * 1.0, 0.16, 0.02), role: "hat", pos: [0, 0.52 * R0, 0.84 * R0], rot: [0.32, 0, 0] },
      ];
    }
    case "beret": {
      const b = latheD("beret", [[0.8, 0.6], [0.84, 0.64], [1.0, 0.73], [1.1, 0.83], [1.07, 0.93], [0.86, 1.03], [0.45, 1.09], [0, 1.11]], 48);
      return [
        { key: "br", g: b, role: "hat", pos: [0.05 * R0, 0, 0], rot: [0.06, 0, -0.24] },
        { key: "brs", g: geo("m2beretStalk", () => new THREE.CylinderGeometry(0.008, 0.012, 0.035, 10)), role: "hat", pos: [-0.22 * R0, 1.1 * R0, 0], rot: [0, 0, -0.24] },
      ];
    }
    case "kepi": {
      // gendarme kepi: a stiff cylinder whose flat top slopes down to the front, flat peak, dark band (no badge)
      const body = latheD("kepi", [[0.88, 0.6], [0.875, 0.9], [0.85, 1.22], [0.8, 1.245], [0, 1.25]], 48, (v) => {
        const k = sm(0.6 * R0, 1.2 * R0, v.y);
        v.y -= 0.2 * R0 * k * (v.z / R0);
        v.z -= 0.05 * R0 * k;
      });
      return [
        { key: "kb", g: body, role: "hat" },
        { key: "kband", g: lathe("m2kband", L([[0.875, 0.455], [0.9, 0.455], [0.905, 0.64], [0.885, 0.645]]), 1, 1, 48), role: "band" },
        { key: "kv", g: visorM(0.105, 0.155, 0.006), role: "peak", pos: [0, 0.47 * R0, 0.85 * R0], rot: [0.12, 0, 0] },
      ];
    }
    case "bowler": {
      const crown = latheD("bowler", [[0.9, 0.5], [0.935, 0.62], [0.935, 0.78], [0.87, 0.97], [0.67, 1.13], [0.36, 1.21], [0, 1.23]], 48);
      const brim = latheD("bowlerBrim", [[0.9, 0.49], [1.12, 0.49], [1.27, 0.53], [1.31, 0.575], [1.27, 0.565], [1.12, 0.515], [0.9, 0.515]], 64, (v) => {
        const r = Math.hypot(v.x, v.z) || 1;
        v.y += 0.075 * R0 * (v.x / r) ** 2 * sm(0.95 * R0, 1.3 * R0, r) - 0.02 * R0 * (v.z / r) ** 2;
      });
      return [
        { key: "bc", g: crown, role: "hat" },
        { key: "bb", g: brim, role: "hat" },
        { key: "bband", g: lathe("m2bband", L([[0.93, 0.5], [0.95, 0.5], [0.955, 0.61], [0.94, 0.615]]), 1, 1, 48), role: "band" },
      ];
    }
    case "boater": {
      return [
        { key: "bo", g: lathe("m2boater2", L([[0.86, 0.58], [0.9, 0.59], [0.9, 1.08], [0.87, 1.1], [0, 1.105]]), 1, 1, 48), role: "hat" },
        { key: "bob", g: lathe("m2boaterBrim2", L([[0.86, 0.57], [1.38, 0.57], [1.41, 0.59], [1.38, 0.61], [0.86, 0.61]]), 1, 1, 64), role: "hat" },
        { key: "boband", g: lathe("m2boband2", L([[0.9, 0.605], [0.915, 0.605], [0.915, 0.78], [0.9, 0.78]]), 1, 1, 48), role: "band" },
      ];
    }
    case "ladyHat": {
      // 1911 wide picture hat: a broad soft brim, a puffy crown, ribbon and a cluster of cloth flowers on one side
      const brim = latheD("ladyBrim2", [[0.86, 0.47], [1.1, 0.53], [1.38, 0.53], [1.5, 0.48], [1.53, 0.44], [1.49, 0.425], [1.36, 0.47], [1.1, 0.49], [0.86, 0.44]], 72, (v) => {
        const r = Math.hypot(v.x, v.z) || 1;
        v.y += 0.05 * R0 * (v.x / r) * sm(1.0 * R0, 1.5 * R0, r);
      });
      const crown = latheD("ladyCrown", [[0.86, 0.5], [0.99, 0.68], [0.95, 0.9], [0.66, 1.08], [0, 1.13]], 48);
      const flower = geo("m2flower", () => new THREE.SphereGeometry(0.2 * R0, 14, 10));
      const parts: HatPart[] = [
        { key: "lb", g: brim, role: "hat", rot: [-0.1, 0, 0.06] },
        { key: "lc", g: crown, role: "hat", rot: [-0.1, 0, 0.06] },
        { key: "lr", g: lathe("m2ladyRib", L([[0.97, 0.56], [1.0, 0.58], [0.99, 0.72], [0.96, 0.73]]), 1, 1, 48), role: "band", rot: [-0.1, 0, 0.06] },
      ];
      ([[0.86, 0.72, 0.38, 1], [0.92, 0.66, 0.12, 0.85], [0.78, 0.82, 0.18, 0.8], [0.7, 0.76, 0.5, 0.75]] as [number, number, number, number][]).forEach(([x, y, z, s], i) =>
        parts.push({ key: `lf${i}`, g: flower, role: i % 2 ? "trim" : "band", pos: [x * R0, y * R0, z * R0], scale: s }));
      return parts;
    }
    case "renCap": {
      // Renaissance soft cap (berretta): turned-up band and a puffy crown drooping to one side
      const top = latheD("renCap", [[0.95, 0.66], [1.06, 0.75], [1.09, 0.86], [0.99, 0.98], [0.7, 1.1], [0.3, 1.16], [0, 1.17]], 48, (v) => {
        const k = sm(0.75 * R0, 1.17 * R0, v.y);
        v.x += 0.08 * R0 * k;
        v.y -= 0.04 * R0 * k * (v.x / R0);
      });
      return [
        { key: "rb", g: lathe("m2renBand", L([[0.89, 0.46], [0.97, 0.48], [1.01, 0.6], [0.96, 0.72], [0.9, 0.7]]), 1, 1, 48), role: "band" },
        { key: "rt", g: top, role: "hat" },
      ];
    }
    case "ballCap": {
      return [
        { key: "bc", g: lathe("m2ballCap", L([[0.86, 0.48], [0.88, 0.6], [0.84, 0.8], [0.67, 0.98], [0.36, 1.08], [0, 1.1]]), 1, 1, 48), role: "hat" },
        { key: "bcv", g: visorM(0.165, 0.165, 0.02), role: "hat", pos: [0, 0.5 * R0, 0.8 * R0], rot: [0.26, 0, 0] },
        { key: "bcb", g: geo("m2capButton", () => new THREE.SphereGeometry(0.016, 10, 8)), role: "band", pos: [0, 1.1 * R0, 0] },
      ];
    }
    case "moto": {
      // full-face motorbike helmet with a dark visor (the 2025 thieves: faceless silhouettes)
      const shell = latheD("moto", [[0.55, -1.0], [0.88, -0.82], [1.08, -0.45], [1.15, 0.0], [1.11, 0.45], [0.88, 0.86], [0.46, 1.09], [0, 1.15]], 48);
      const vis = geo("m2motoVisor", () => {
        const g = new THREE.SphereGeometry(1.165 * R0, 40, 16, Math.PI / 2 - 1.05, 2.1, 0.36 * Math.PI, 0.27 * Math.PI);
        return g;
      });
      return [
        { key: "ms", g: shell, role: "hat" },
        { key: "mv", g: vis, role: "visor" },
        { key: "mr", g: lathe("m2motoRim", L([[0.56, -1.02], [0.6, -1.02], [0.9, -0.85], [0.88, -0.82]]), 1, 1, 40), role: "band" },
      ];
    }
  }
  return null;
}
/** hats whose crown covers the hairline: hair stays a shell (it shows below the brim at the back) */
export const MONA_HATS = ["flatCap", "beret", "kepi", "bowler", "boater", "ladyHat", "renCap", "ballCap", "moto"];

// ---------------------------------------------------------------- 3D beards (head space)
/** a beard shell hugging the jaw and chin (full / goatee); "long" adds a flowing beard down the chest */
export const beardGeo = (kind: "full" | "long" | "goatee") => geo(`m2beard:${kind}`, () => {
  const nu = 48, nv = 16, PM = kind === "goatee" ? 0.5 : 1.62;
  const pos: number[] = [], idx: number[] = [];
  const elBot = -1.18;
  for (let i = 0; i <= nu; i++) {
    const phi = -PM + (i / nu) * 2 * PM, ap = Math.abs(phi);
    const yTop = kind === "goatee" ? -0.47 + 0.08 * sm(0.2, 0.5, ap)
      : -0.47 + 0.42 * sm(0.14, 0.9, ap) + 0.2 * sm(1.0, 1.4, ap);
    const elTop = Math.asin(THREE.MathUtils.clamp(yTop, -0.99, 0.99));
    for (let j = 0; j <= nv; j++) {
      const el = elTop + (j / nv) * (elBot - elTop);
      const y = Math.sin(el);
      const chin = sm(-0.3, -0.85, y) * (1 - sm(0.5, 1.4, ap));
      const edge = sm(0, 0.14, yTop - y) * (kind === "goatee" ? 1 - sm(PM - 0.15, PM, ap) * 0.8 : 1 - sm(1.45, PM, ap) * 0.85);
      const th = (0.012 + (0.035 + (kind === "long" ? 0.1 : 0.075) * chin) * edge) * (kind === "goatee" ? 1.2 : 1);
      const r = (1 + th) * R0;
      pos.push(r * Math.sin(phi) * Math.cos(el), r * y, r * Math.cos(phi) * Math.cos(el));
      if (i < nu && j < nv) { const a = i * (nv + 1) + j, b = a + nv + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    }
  }
  let g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  if (kind === "long") {
    const tongue = new THREE.LatheGeometry(L([[0, -1.8], [0.14, -1.74], [0.3, -1.55], [0.42, -1.25], [0.5, -0.98], [0.52, -0.8], [0.44, -0.66], [0, -0.6]]).map(([r, y]) => new THREE.Vector2(Math.max(r, 1e-4), y)), 40);
    const p = tongue.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const t = THREE.MathUtils.clamp((-v.y / R0 - 0.6) / 1.2, 0, 1);
      v.z *= 0.46; v.x *= 1 + 0.05 * Math.sin(v.y / R0 * 10);
      v.z += 0.5 * R0 + 0.12 * R0 * t;          // drapes forward over the chest
      v.x += 0.03 * R0 * Math.sin(v.z / R0 * 7 + v.y / R0 * 3) * t;
      p.setXYZ(i, v.x, v.y, v.z);
    }
    tongue.computeVertexNormals();
    const strip = (gg: THREE.BufferGeometry) => { const o = new THREE.BufferGeometry(); o.setAttribute("position", gg.attributes.position); o.setAttribute("normal", gg.attributes.normal); if (gg.index) o.setIndex(gg.index); return o; };
    g = mergeGeos([strip(g), strip(tongue)]);
  }
  return g;
});

// ---------------------------------------------------------------- hair: fringe (young artist), bun (1911 women)
export const hairGeo2 = (kind: "fringe" | "bun") => geo(`m2hair:${kind}`, () => {
  const R = R0 * 1.03, nu = 72, nv = 22;
  const pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= nu; i++) {
    const phi = -Math.PI + (i / nu) * Math.PI * 2, ap = Math.abs(phi);
    let thMax: number;
    if (kind === "fringe") {
      const crop = 0.3 * Math.PI + sm(0.7, 1.5, ap) * 0.09 * Math.PI + sm(1.6, 2.6, ap) * 0.11 * Math.PI;
      const tooth = Math.abs(((phi * 9 + 0.4) / Math.PI) % 1 - 0.5) * 2;        // jagged locks
      const front = (1 - sm(0.45, 0.95, ap)) * (0.085 + 0.018 * tooth + 0.03 * sm(-0.5, 0.5, phi)) * Math.PI;   // swept to one side
      thMax = Math.max(crop, 0.3 * Math.PI + front);
    } else {
      thMax = 0.27 * Math.PI + sm(0.6, 1.4, ap) * 0.15 * Math.PI + sm(1.8, 2.8, ap) * 0.06 * Math.PI;
    }
    for (let j = 0; j <= nv; j++) {
      const th = (j / nv) * thMax;
      pos.push(R * Math.sin(th) * Math.sin(phi), R * Math.cos(th), R * Math.sin(th) * Math.cos(phi));
      if (i < nu && j < nv) { const a = i * (nv + 1) + j, b = a + nv + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    }
  }
  let g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  if (kind === "bun") {
    const bun = new THREE.SphereGeometry(0.34 * R0, 20, 14);
    bun.scale(1, 0.85, 0.9);
    bun.translate(0, 0.6 * R0, -0.86 * R0);
    const strip = (gg: THREE.BufferGeometry) => { const o = new THREE.BufferGeometry(); o.setAttribute("position", gg.attributes.position); o.setAttribute("normal", gg.attributes.normal); if (gg.index) o.setIndex(gg.index); return o; };
    g = mergeGeos([strip(g), strip(bun)]);
  }
  return g;
});

// ---------------------------------------------------------------- hi-vis vest (spine space)
const TS = surfOf(TORSO, 1, 1);
export const VEST_Y: [number, number] = [-0.06, 0.3];
/** a closed vest shell over the torso between VEST_Y (scaled like the torso of width w) */
export const vestGeo = (sx: number, sz: number) => geo(`m2vest:${sx.toFixed(3)}:${sz.toFixed(3)}`, () => {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 10; i++) { const y = VEST_Y[0] + (i / 10) * (VEST_Y[1] - VEST_Y[0]); pts.push(new THREE.Vector2(TS(y)[0] * 1.06, y)); }
  const g = new THREE.LatheGeometry(pts, 40);
  g.scale(sx, 1, sz * 1.06);
  g.computeVertexNormals();
  return g;
});
/** torso radius at height y (spine space, before width scaling) */
export const torsoR = (y: number) => TS(y)[0];

// ---------------------------------------------------------------- cloth patterns (canvas; the material colour is white)
const TEX = new Map<string, THREE.CanvasTexture>();
const rng = (seed: number) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const canvasTex = (key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat: [number, number] = [1, 1]) => {
  let t = TEX.get(key);
  if (t) return t;
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  draw(cv.getContext("2d")!);
  t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  t.anisotropy = 8;
  TEX.set(key, t);
  return t;
};
/** "stripes": Breton shirt (ground = cloth colour, dark navy stripes); "paint": the cloth with dabs and smears of paint */
export function patternTexture(kind: "stripes" | "paint", ground: string): THREE.CanvasTexture {
  if (kind === "stripes") return canvasTex(`m2stripes:${ground}`, 64, 256, (g) => {
    g.fillStyle = ground; g.fillRect(0, 0, 64, 256);
    g.fillStyle = "#2c3346";
    for (let y = 0; y < 256; y += 32) g.fillRect(0, y + 4, 64, 13);
  }, [1, 5]);
  return canvasTex(`m2paint:${ground}`, 512, 512, (g) => {
    const R = rng(77), S = 512;
    g.fillStyle = ground; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 1800; i++) { g.fillStyle = `rgba(0,0,0,${0.02 + R() * 0.03})`; g.fillRect(R() * S, R() * S, 1 + R() * 3, 1); }
    const cols = ["#b8462e", "#d39a2a", "#3f6c8f", "#5f7f3e", "#7a4a8a", "#c9b27a", "#2f2a26"];
    for (let i = 0; i < 46; i++) {
      const x = R() * S, y = R() * S, r = 4 + R() * 13, c = cols[Math.floor(R() * cols.length)];
      g.fillStyle = c; g.globalAlpha = 0.75 + R() * 0.25;
      g.beginPath(); g.ellipse(x, y, r * (1 + R()), r, R() * 3, 0, Math.PI * 2); g.fill();
      if (R() < 0.4) { g.strokeStyle = c; g.lineWidth = 3 + R() * 4; g.lineCap = "round"; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (R() - 0.5) * 60, y + (R() - 0.5) * 40); g.stroke(); }
    }
    g.globalAlpha = 1;
  });
}

// ---------------------------------------------------------------- crowd heads: a simple painted face on a UV sphere
/** white skin with dark eyes, highlights, brows and a small mouth, at the +z front of a THREE.SphereGeometry
 *  (u = 0.25 faces +z). Multiplied by the instance colour. */
export const crowdFaceTexture = () => canvasTex("m2crowdFace", 512, 256, (g) => {
  const W = 512, H = 256;
  g.fillStyle = "#ffffff"; g.fillRect(0, 0, W, H);
  const cx = 0.25 * W;
  const ink = "#2a1d17";
  for (const s of [-1, 1]) {
    const ex = cx + s * 0.05 * W, ey = 0.508 * H;
    g.fillStyle = ink; g.beginPath(); g.ellipse(ex, ey, 0.0185 * W, 0.054 * H, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#ffffff"; g.beginPath(); g.arc(ex - 0.006 * W, ey - 0.02 * H, 0.0062 * W, 0, Math.PI * 2); g.fill();
    g.strokeStyle = ink; g.lineWidth = 0.011 * H; g.lineCap = "round";
    g.beginPath(); g.moveTo(ex - 0.017 * W, 0.42 * H); g.quadraticCurveTo(ex, 0.405 * H, ex + 0.017 * W, 0.42 * H); g.stroke();
  }
  g.strokeStyle = ink; g.lineWidth = 0.012 * H; g.lineCap = "round";
  g.beginPath(); g.moveTo(cx - 0.018 * W, 0.61 * H); g.quadraticCurveTo(cx, 0.625 * H, cx + 0.018 * W, 0.61 * H); g.stroke();
});
