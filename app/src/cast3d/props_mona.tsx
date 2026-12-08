// Props for video 02 (toy scale, matte, procedural): the Mona Lisa panel (real texture, public domain) in its frame or
// wrapped in cloth / red silk, the four wall hooks, a paper order, newspapers, the trunk with a false bottom, the
// plumber's tool bag, the painter's easel / palette / brush, phones with glowing screens, parasols, a walking staff and
// the painting hidden under the smock. Hand-held props use <Person attach={(M) => ...}> with the placement helpers
// at the bottom (inHands, atHand, phoneMatrix, ...), so they follow the pose on every frame.
// Render-safe: textures load through useAsset (delayRender); materials are module-cached; matrices are computed in render.
import React from "react";
import * as THREE from "three";
import { staticFile } from "remotion";
import { useAsset } from "../engine";
import type { Mats, V3 } from "./rig";
import * as P from "./parts";

/** the panel at toy scale (the real one is 77 x 53 cm; the toy people are ~1.6 m with a 0.65 m head) */
export const MONA = { w: 0.3, h: 0.44, d: 0.022, frame: 0.062, frameD: 0.045 };
/** framed outer size */
export const MONA_FRAMED = { w: MONA.w + 2 * MONA.frame, h: MONA.h + 2 * MONA.frame };
export const MONA_PHOTO = "photos/mona_lisa_pd.jpg";

const loader = new THREE.TextureLoader();
/** the Mona Lisa texture (held render until loaded) */
export function useMonaTexture(): THREE.Texture | null {
  return useAsset(`tex:${MONA_PHOTO}`, async () => {
    const t = await loader.loadAsync(staticFile(MONA_PHOTO));
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return t;
  });
}

// ---------------------------------------------------------------- materials (module cache: few, shared, never disposed)
const MATS = new Map<string, THREE.Material>();
type MO = { rough?: number; metal?: number; map?: THREE.Texture | null; emissive?: string; ei?: number; side?: THREE.Side; emissiveMap?: THREE.Texture | null };
export const pmat = (key: string, color: string, o: MO = {}) => {
  let m = MATS.get(key) as THREE.MeshStandardMaterial | undefined;
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: o.rough ?? 0.85, metalness: o.metal ?? 0, side: o.side ?? THREE.FrontSide, map: o.map ?? null });
    if (o.emissive) { m.emissive.set(o.emissive); m.emissiveIntensity = o.ei ?? 1; m.emissiveMap = o.emissiveMap ?? null; }
    MATS.set(key, m);
  }
  return m;
};
type MeshP = { g: THREE.BufferGeometry; m: THREE.Material; p?: V3; r?: V3; s?: V3 | number; sh?: boolean };
const Mesh: React.FC<MeshP> = ({ g, m, p, r, s, sh = true }) => <mesh geometry={g} material={m} position={p} rotation={r} scale={s} castShadow={sh} receiveShadow={sh} />;
type Place = { position?: V3; rotation?: V3; scale?: number; matrix?: THREE.Matrix4; shadows?: boolean };
const Placed: React.FC<Place & { children: React.ReactNode }> = ({ position, rotation, scale, matrix, children }) =>
  matrix ? <group matrixAutoUpdate={false} matrix={matrix}>{children}</group> : <group position={position} rotation={rotation} scale={scale}>{children}</group>;

// ---------------------------------------------------------------- canvas textures
const TEX = new Map<string, THREE.CanvasTexture>();
const rng = (seed: number) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const ctex = (key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => {
  let t = TEX.get(key);
  if (t) return t;
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  draw(cv.getContext("2d")!);
  t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  TEX.set(key, t);
  return t;
};
/** typed lines, a round stamp and a signature: an official order (no readable text) */
const orderTex = () => ctex("m2order", 300, 420, (g) => {
  const R = rng(11);
  g.fillStyle = "#efe6cf"; g.fillRect(0, 0, 300, 420);
  g.fillStyle = "rgba(40,34,28,0.75)"; g.fillRect(70, 34, 160, 9); g.fillRect(100, 52, 100, 6);
  g.fillStyle = "rgba(40,34,28,0.5)";
  for (let y = 92; y < 300; y += 15) { let x = 30; while (x < 270) { const w = 8 + R() * 30; if (x + w > 270) break; g.fillRect(x, y, w, 4); x += w + 6; } }
  g.strokeStyle = "rgba(120,40,36,0.75)"; g.lineWidth = 4;
  g.beginPath(); g.arc(80, 352, 34, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.arc(80, 352, 24, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = "rgba(30,28,60,0.8)"; g.lineWidth = 3; g.beginPath(); g.moveTo(170, 360);
  for (let i = 0; i < 9; i++) g.quadraticCurveTo(180 + i * 9, 330 + (i % 2) * 40, 186 + i * 9, 352);
  g.stroke();
});
/** a newspaper page: masthead block, headline (optional real words), columns, a photo box (optionally the Mona Lisa) */
const paperTex = (headline: string, img: HTMLImageElement | ImageBitmap | null, side: 0 | 1) => ctex(`m2news:${headline}:${img ? 1 : 0}:${side}`, 512, 720, (g) => {
  const R = rng(31 + side);
  g.fillStyle = "#e9e1cc"; g.fillRect(0, 0, 512, 720);
  const ink = "rgba(30,26,22,0.85)", grey = "rgba(30,26,22,0.45)";
  if (side === 0) {
    g.fillStyle = ink; g.fillRect(40, 30, 432, 46);            // masthead (no name)
    g.fillStyle = "#e9e1cc"; g.fillRect(56, 44, 400, 18);
    g.fillStyle = ink; g.fillRect(40, 84, 432, 3);
    if (headline) {
      g.fillStyle = ink; g.textAlign = "center"; g.textBaseline = "top";
      let size = 64; g.font = `bold ${size}px Georgia, 'Times New Roman', serif`;
      while (g.measureText(headline).width > 440 && size > 20) { size -= 2; g.font = `bold ${size}px Georgia, 'Times New Roman', serif`; }
      g.fillText(headline, 256, 100);
    } else { g.fillStyle = ink; g.fillRect(60, 104, 392, 30); }
  }
  const top = side === 0 ? 190 : 40;
  // photo box
  const px = side === 0 ? 150 : 40, pw = side === 0 ? 212 : 200, ph = side === 0 ? 300 : 240;
  g.fillStyle = "rgba(60,54,48,0.85)"; g.fillRect(px, top, pw, ph);
  if (img && side === 0) {
    g.save(); g.filter = "grayscale(1) sepia(0.25) contrast(1.1)";
    const iw = (img as { width: number }).width, ih = (img as { height: number }).height;
    const s = Math.min((pw - 10) / iw, (ph - 10) / ih), dw = iw * s, dh = ih * s;
    g.drawImage(img as CanvasImageSource, px + (pw - dw) / 2, top + (ph - dh) / 2, dw, dh);
    g.restore();
  }
  // columns of grey type
  g.fillStyle = grey;
  const cols = side === 0 ? [[40, 100], [372, 100]] : [[260, 210], [40, 450]];
  for (const [cx, cw] of cols) for (let y = top; y < 690; y += 11) { if (side === 1 && cx === 40 && y < top + ph + 10) continue; let x = cx; while (x < cx + cw) { const w = 6 + R() * 24; if (x + w > cx + cw) break; g.fillRect(x, y, w, 3); x += w + 4; } }
  if (side === 0) for (let y = top + ph + 14; y < 690; y += 11) { let x = 150; while (x < 362) { const w = 6 + R() * 24; if (x + w > 362) break; g.fillRect(x, y, w, 3); x += w + 4; } }
});
const sketchTex = () => ctex("m2sketch", 256, 220, (g) => {
  g.fillStyle = "#ece4d0"; g.fillRect(0, 0, 256, 220);
  g.strokeStyle = "rgba(90,70,50,0.45)"; g.lineWidth = 2;
  g.beginPath(); g.moveTo(20, 160); g.quadraticCurveTo(120, 120, 236, 150); g.stroke();
  g.fillStyle = "rgba(150,120,80,0.35)"; g.fillRect(70, 60, 60, 80); g.fillRect(150, 50, 50, 90);
  g.fillStyle = "rgba(90,110,130,0.25)"; g.fillRect(0, 0, 256, 50);
});

// ---------------------------------------------------------------- geometry helpers
const rb = P.rbox;
/** a soft wrapped bundle: rounded box with cloth creases */
const wrapGeo = (w: number, h: number, d: number, seed: number) => P.geo(`m2wrap:${w}:${h}:${d}:${seed}`, () => {
  const g = rb(w, h, d, Math.min(d / 2 - 0.002, 0.02), 6).clone();
  const p = g.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = Math.sin(v.x * 41 + seed) * Math.sin(v.y * 23 + seed * 2) * 0.004 + Math.sin((v.x + v.y) * 70 + seed) * 0.0025;
    v.z += Math.sign(v.z) * n; v.x *= 1 + 0.02 * Math.sin(v.y * 30 + seed);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
});
/** a draped sheet (silk) with soft folds, in the xy plane */
const sheetGeo = (w: number, h: number, seed: number) => P.geo(`m2sheet:${w}:${h}:${seed}`, () => {
  const g = new THREE.PlaneGeometry(w, h, 40, 40);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), e = Math.max(Math.abs(x) / (w / 2), Math.abs(y) / (h / 2));
    p.setZ(i, 0.012 * Math.sin(x * 38 + seed) * Math.cos(y * 17) + 0.03 * Math.max(0, e - 0.6) * (1 + Math.sin(x * 20 + y * 9 + seed)));
  }
  g.computeVertexNormals();
  return g;
});

// ---------------------------------------------------------------- the painting
export type MonaWrap = "none" | "cloth" | "silk" | "silkOpen";
/** the Mona Lisa: panel centre at the origin, the picture facing +z. frame: gilded frame; wrap: in cloth / red silk
 *  (silkOpen = lying on an opened red silk cloth); clothColor overrides the wrap colour */
export const MonaLisa: React.FC<Place & { frame?: boolean; wrap?: MonaWrap; clothColor?: string }> = ({ frame = true, wrap = "none", clothColor, shadows = true, ...pl }) => {
  const tex = useMonaTexture();
  const { w, h, d, frame: f, frameD } = MONA;
  const pic = pmat(`m2mona:${tex ? 1 : 0}`, tex ? "#ffffff" : "#6b5a3a", { map: tex, rough: 0.62 });
  const wood = pmat("m2panel", "#5a4129", { rough: 0.8 });
  const gilt = pmat("m2gilt", "#a27b3e", { rough: 0.42, metal: 0.55 }), giltD = pmat("m2giltD", "#6b4f2a", { rough: 0.5, metal: 0.4 });
  const sh = shadows;
  const wrapped = wrap === "cloth" || wrap === "silk";
  const cloth = wrap === "cloth" ? pmat(`m2cloth:${clothColor ?? "#c9b48e"}`, clothColor ?? "#c9b48e", { rough: 0.95, map: P.wearTexture(0.2, 41) })
    : pmat(`m2silk:${clothColor ?? "#8e2427"}`, clothColor ?? "#8e2427", { rough: 0.36, metal: 0.08, side: THREE.DoubleSide });
  const tie = pmat("m2tie", wrap === "cloth" ? "#6d5638" : "#c9a45a", { rough: 0.7 });
  return (
    <Placed {...pl}>
      {!wrapped && <>
        <Mesh g={rb(w, h, d, 0.004)} m={wood} sh={sh} />
        <Mesh g={P.geo("m2monaPlane", () => new THREE.PlaneGeometry(w * 0.985, h * 0.985))} m={pic} p={[0, 0, d / 2 + 0.0008]} sh={false} />
        {frame && <>
          <Mesh g={rb(w + 2 * f, f, frameD, 0.016)} m={gilt} p={[0, h / 2 + f / 2, 0.006]} sh={sh} />
          <Mesh g={rb(w + 2 * f, f, frameD, 0.016)} m={gilt} p={[0, -h / 2 - f / 2, 0.006]} sh={sh} />
          <Mesh g={rb(f, h + 0.002, frameD, 0.016)} m={gilt} p={[w / 2 + f / 2, 0, 0.006]} sh={sh} />
          <Mesh g={rb(f, h + 0.002, frameD, 0.016)} m={gilt} p={[-w / 2 - f / 2, 0, 0.006]} sh={sh} />
          {/* inner moulding */}
          <Mesh g={rb(w + 0.02, 0.012, 0.03, 0.005)} m={giltD} p={[0, h / 2 + 0.004, 0.016]} sh={false} />
          <Mesh g={rb(w + 0.02, 0.012, 0.03, 0.005)} m={giltD} p={[0, -h / 2 - 0.004, 0.016]} sh={false} />
          <Mesh g={rb(0.012, h, 0.03, 0.005)} m={giltD} p={[w / 2 + 0.004, 0, 0.016]} sh={false} />
          <Mesh g={rb(0.012, h, 0.03, 0.005)} m={giltD} p={[-w / 2 - 0.004, 0, 0.016]} sh={false} />
        </>}
        {wrap === "silkOpen" && <Mesh g={sheetGeo(w * 2.1, h * 1.6, 3)} m={cloth} p={[0, 0, -d / 2 - 0.006]} sh={sh} />}
      </>}
      {wrapped && <>
        <Mesh g={wrapGeo(w + 0.045, h + 0.045, d + 0.03, wrap === "cloth" ? 1 : 2)} m={cloth} sh={sh} />
        {[-0.25, 0.25].map((y) => <Mesh key={y} g={rb(w + 0.055, 0.014, d + 0.04, 0.006)} m={tie} p={[0, y * h, 0]} sh={false} />)}
      </>}
    </Placed>
  );
};

/** four iron hooks on a wall (wall plane z = 0, hooks stick out toward +z), placed around a painting centred at the
 *  origin; with the painting gone, they are the "four empty hooks" */
export const WallHooks: React.FC<Place> = ({ shadows = true, ...pl }) => {
  const iron = pmat("m2iron", "#2e2a27", { rough: 0.5, metal: 0.5 });
  const xs = [-MONA.w * 0.32, MONA.w * 0.32], ys = [MONA_FRAMED.h / 2 + 0.02, -MONA_FRAMED.h / 2 + 0.03];
  return (
    <Placed {...pl}>
      {xs.flatMap((x) => ys.map((y, j) => (
        <group key={`${x}:${y}`} position={[x, y, 0]}>
          <Mesh g={P.cyl(0.006, 0.006, 0.05, 10)} m={iron} p={[0, 0, 0.025]} r={[Math.PI / 2, 0, 0]} sh={shadows} />
          <Mesh g={P.cyl(0.006, 0.006, 0.022, 10)} m={iron} p={[0, j ? -0.009 : 0.009, 0.05]} sh={shadows} />
          <Mesh g={P.sphere(0.011, 10, 8)} m={iron} p={[0, 0, 0.002]} sh={false} />
        </group>
      )))}
    </Placed>
  );
};

/** an official paper order (0.15 x 0.21), facing +z */
export const PaperOrder: React.FC<Place> = (pl) => (
  <Placed {...pl}>
    <Mesh g={P.geo("m2orderF", () => new THREE.PlaneGeometry(0.15, 0.21))} m={pmat("m2orderM", "#ffffff", { map: orderTex(), rough: 0.9 })} p={[0, 0, 0.0008]} sh={false} />
    <Mesh g={P.geo("m2orderB", () => new THREE.PlaneGeometry(0.15, 0.21))} m={pmat("m2paperBack", "#e4dbc4", { rough: 0.9 })} r={[0, Math.PI, 0]} sh={pl.shadows ?? true} />
  </Placed>
);

/** an open newspaper (two pages, 0.46 x 0.32, slightly folded toward the reader at -z). Seen from +z: the front page
 *  (masthead, headline, photo) on the +x half and the back page on the -x half; the reader sees the inner pages.
 *  photo = the Mona Lisa printed in the photo box; headline = real words (optional) */
export const Newspaper: React.FC<Place & { headline?: string; photo?: boolean }> = ({ headline = "", photo = true, ...pl }) => {
  const tex = useMonaTexture();
  const img = photo && tex ? (tex.image as HTMLImageElement) : null;
  const pw = 0.23, ph = 0.32;
  const front = pmat(`m2newsF:${headline}:${img ? 1 : 0}`, "#ffffff", { map: paperTex(headline, img, 0), rough: 0.9 });
  const inner = pmat("m2newsI", "#ffffff", { map: paperTex("", null, 1), rough: 0.9 });
  const pg = P.geo("m2newsPage2", () => new THREE.PlaneGeometry(pw, ph));
  const sh = pl.shadows ?? true;
  return (
    <Placed {...pl}>
      {([[1, front, inner], [-1, inner, inner]] as [number, THREE.Material, THREE.Material][]).map(([s, out, ins]) => (
        <group key={s} rotation={[0, -s * 0.14, 0]}>
          <Mesh g={pg} m={out} p={[(s * pw) / 2, 0, 0.0006]} sh={sh} />
          <Mesh g={pg} m={ins} p={[(s * pw) / 2, 0, -0.0006]} r={[0, Math.PI, 0]} sh={false} />
        </group>
      ))}
    </Placed>
  );
};

/** the plumber's 1911 tool bag: origin at the handle grip, the bag hangs below; a pipe wrench sticks out */
export const ToolBag: React.FC<Place & { color?: string }> = ({ color = "#6e5134", shadows = true, ...pl }) => {
  const bag = pmat(`m2bag:${color}`, color, { rough: 0.8, map: P.wearTexture(0.3, 17) }), dark = pmat("m2bagD", "#3d2c1e", { rough: 0.7 });
  const metal = pmat("m2steel", "#6d6c68", { rough: 0.4, metal: 0.6 });
  return (
    <Placed {...pl}>
      <Mesh g={rb(0.24, 0.13, 0.11, 0.035)} m={bag} p={[0, -0.13, 0]} sh={shadows} />
      <Mesh g={P.geo("m2bagTop", () => new THREE.CylinderGeometry(0.055, 0.055, 0.24, 16, 1, false, 0, Math.PI))} m={bag} p={[0, -0.065, 0]} r={[0, 0, Math.PI / 2]} sh={shadows} />
      <Mesh g={P.geo("m2bagHandle", () => new THREE.TorusGeometry(0.035, 0.007, 8, 16, Math.PI))} m={dark} p={[0, -0.03, 0]} sh={shadows} />
      <Mesh g={rb(0.245, 0.02, 0.115, 0.006)} m={dark} p={[0, -0.17, 0]} sh={false} />
      <Mesh g={P.cyl(0.009, 0.009, 0.16, 8)} m={metal} p={[0.08, 0.0, 0.02]} r={[0, 0, -0.35]} sh={shadows} />
      <Mesh g={rb(0.05, 0.018, 0.018, 0.005)} m={metal} p={[0.105, 0.075, 0.02]} r={[0, 0, -0.35]} sh={shadows} />
    </Placed>
  );
};

/** a painter's easel with a small canvas; origin on the ground, the painter stands at -z facing +z (canvas faces -z) */
export const Easel: React.FC<Place> = ({ shadows = true, ...pl }) => {
  const wood = pmat("m2easel", "#8a6440", { rough: 0.75 });
  const canv = pmat("m2canvas", "#ffffff", { map: sketchTex(), rough: 0.9 });
  return (
    <Placed {...pl}>
      {[-1, 1].map((s) => <Mesh key={s} g={rb(0.025, 1.3, 0.025, 0.008)} m={wood} p={[s * 0.17, 0.63, 0.04]} r={[0.08, 0, s * 0.13]} sh={shadows} />)}
      <Mesh g={rb(0.025, 1.25, 0.025, 0.008)} m={wood} p={[0, 0.6, 0.2]} r={[-0.32, 0, 0]} sh={shadows} />
      <Mesh g={rb(0.46, 0.025, 0.06, 0.008)} m={wood} p={[0, 0.7, 0.0]} sh={shadows} />
      <Mesh g={rb(0.4, 0.32, 0.018, 0.004)} m={wood} p={[0, 0.88, 0.012]} r={[0.08, 0, 0]} sh={shadows} />
      <Mesh g={P.geo("m2canvasF", () => new THREE.PlaneGeometry(0.38, 0.3))} m={canv} p={[0, 0.88, 0.0018]} r={[0.08, Math.PI, 0]} sh={false} />
    </Placed>
  );
};

/** a palette with paint dabs (held flat; origin at the thumb hole) */
export const Palette: React.FC<Place> = ({ shadows = true, ...pl }) => {
  const wood = pmat("m2palette", "#a07a4e", { rough: 0.6 });
  const cols = ["#b8462e", "#d39a2a", "#3f6c8f", "#5f7f3e", "#efe7d6", "#5a3a2a"];
  return (
    <Placed {...pl}>
      <Mesh g={P.geo("m2pal", () => { const g = new THREE.CylinderGeometry(1, 1, 0.008, 28); g.scale(0.11, 1, 0.075); return g; })} m={wood} p={[0.06, 0, 0.0]} sh={shadows} />
      {cols.map((c, i) => { const a = -1.2 + i * 0.48; return <Mesh key={c} g={P.sphere(0.012, 10, 8)} m={pmat(`m2dab:${c}`, c, { rough: 0.4 })} p={[0.06 + Math.cos(a) * 0.075, 0.006, Math.sin(a) * 0.05]} s={[1, 0.45, 1]} sh={false} />; })}
    </Placed>
  );
};
/** a paint brush along -y from the grip (hand space: attach to M.haR) */
export const Brush: React.FC<Place> = (pl) => (
  <Placed {...pl}>
    <Mesh g={P.cyl(0.005, 0.0035, 0.2, 8)} m={pmat("m2brushH", "#6a3f24", { rough: 0.6 })} p={[0, -0.06, 0]} sh={false} />
    <Mesh g={P.cyl(0.006, 0.006, 0.02, 8)} m={pmat("m2ferrule", "#8f8a80", { rough: 0.35, metal: 0.6 })} p={[0, -0.17, 0]} sh={false} />
    <Mesh g={P.geo("m2bristle", () => new THREE.ConeGeometry(0.007, 0.03, 8))} m={pmat("m2bristleM", "#3a2a20", { rough: 0.8 })} p={[0, -0.195, 0]} r={[Math.PI, 0, 0]} sh={false} />
  </Placed>
);

/** a modern phone: origin at its centre, the glowing screen faces -z (toward the holder), back faces +z.
 *  screen: "glow" (bright pale blue) or "mona" (the painting on screen, as when filming it) */
export const Phone: React.FC<Place & { screen?: "glow" | "mona" }> = ({ screen = "glow", shadows = true, ...pl }) => {
  const tex = useMonaTexture();
  const body = pmat("m2phone", "#1c1d21", { rough: 0.35, metal: 0.3 });
  const glow = screen === "mona" && tex
    ? pmat("m2screenMona", "#000000", { emissive: "#ffffff", ei: 1.35, emissiveMap: tex, rough: 0.3 })
    : pmat("m2screen", "#000000", { emissive: "#d7e6ff", ei: 1.9, rough: 0.3 });
  return (
    <Placed {...pl}>
      <Mesh g={rb(0.072, 0.142, 0.011, 0.005)} m={body} sh={shadows} />
      <Mesh g={P.geo("m2screenPlane", () => new THREE.PlaneGeometry(0.062, 0.128))} m={glow} p={[0, 0, -0.0058]} r={[0, Math.PI, 0]} sh={false} />
    </Placed>
  );
};

/** a 1911 parasol: origin at the grip, shaft along +y (tilt it with the matrix from parasolMatrix) */
export const Parasol: React.FC<Place & { color?: string; trim?: string }> = ({ color = "#e6dcc8", trim = "#b9a98c", shadows = true, ...pl }) => {
  const canopy = pmat(`m2para:${color}`, color, { rough: 0.85, side: THREE.DoubleSide }), tr = pmat(`m2paraT:${trim}`, trim, { rough: 0.8 });
  const shaft = pmat("m2paraS", "#5b4530", { rough: 0.6 });
  const cone = parasolCanopy();
  return (
    <Placed {...pl}>
      <Mesh g={P.cyl(0.008, 0.008, 1.1, 8)} m={shaft} p={[0, 0.43, 0]} sh={shadows} />
      <Mesh g={P.geo("m2paraHook", () => new THREE.TorusGeometry(0.03, 0.008, 6, 12, Math.PI))} m={shaft} p={[0.03, -0.12, 0]} r={[0, 0, Math.PI]} sh={shadows} />
      <Mesh g={cone} m={canopy} sh={shadows} />
      <Mesh g={P.ring(0.405, 0.405, 0.014, 0.03)} m={tr} p={[0, PARASOL_RIM, 0]} sh={false} />
      <Mesh g={P.sphere(0.014, 8, 6)} m={shaft} p={[0, 1.02, 0]} sh={false} />
    </Placed>
  );
};

/** the parasol canopy: a scalloped dome (apex at y = 1.0 above the grip) */
const PARASOL_RIM = 0.805;
export const parasolCanopy = () => P.geo("m2paraDome", () => {
  const R = 0.541, th = 0.888;
  const g = new THREE.SphereGeometry(R, 20, 6, 0, Math.PI * 2, 0, th);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), a = Math.atan2(p.getZ(i), p.getX(i));
    if (y < R * Math.cos(th) + 1e-4) p.setY(i, y + 0.025 * Math.abs(Math.sin(a * 5)));
  }
  g.translate(0, 1.0 - R, 0);
  g.computeVertexNormals();
  return g;
});
/** a walking staff, origin at its foot */
export const Staff: React.FC<Place> = ({ shadows = true, ...pl }) => (
  <Placed {...pl}><Mesh g={P.cyl(0.013, 0.016, 1.45, 8)} m={pmat("m2staff", "#6b4b2e", { rough: 0.8 })} p={[0, 0.725, 0]} sh={shadows} /></Placed>
);

/** a travel trunk with a false bottom. Origin on the ground at its centre, front (lock) facing +z, 0.62 x 0.3 x 0.38.
 *  lid 0..1 (closed -> open), raise 0..1 (false bottom lifted at the front), inside: folded clothes on the board and the
 *  painting wrapped in red silk under it */
export const TRUNK = { w: 0.62, h: 0.3, d: 0.38, t: 0.02, board: 0.1 };
export const Trunk: React.FC<Place & { lid?: number; raise?: number; painting?: boolean }> = ({ lid = 1, raise = 0, painting = true, shadows = true, ...pl }) => {
  const { w, h, d, t, board } = TRUNK;
  const wood = pmat("m2trunk", "#6b4a2d", { rough: 0.75, map: P.wearTexture(0.35, 23) }), strap = pmat("m2trunkS", "#3a2a1c", { rough: 0.7 });
  const brass = pmat("m2brass", "#9a7d45", { rough: 0.4, metal: 0.6 }), inner = pmat("m2trunkIn", "#8a6a4a", { rough: 0.95 });
  const cloth = pmat("m2clothes", "#cfc3a8", { rough: 0.95 }), cloth2 = pmat("m2clothes2", "#6f6458", { rough: 0.95 });
  const sh = shadows;
  const la = -lid * 1.85, ra = -raise * 0.75;
  return (
    <Placed {...pl}>
      <Mesh g={rb(w, t, d, 0.006)} m={wood} p={[0, t / 2, 0]} sh={sh} />
      <Mesh g={rb(w, h, t, 0.006)} m={wood} p={[0, h / 2, d / 2 - t / 2]} sh={sh} />
      <Mesh g={rb(w, h, t, 0.006)} m={wood} p={[0, h / 2, -d / 2 + t / 2]} sh={sh} />
      {[-1, 1].map((s) => <Mesh key={s} g={rb(t, h, d, 0.006)} m={wood} p={[s * (w / 2 - t / 2), h / 2, 0]} sh={sh} />)}
      {[-0.32, 0.32].map((x) => <Mesh key={x} g={rb(0.035, h + 0.004, d + 0.006, 0.004)} m={strap} p={[x * w, h / 2, 0]} sh={false} />)}
      <Mesh g={rb(0.05, 0.05, 0.012, 0.006)} m={brass} p={[0, h - 0.04, d / 2 + 0.004]} sh={false} />
      <Mesh g={rb(w - 2 * t, 0.006, d - 2 * t, 0.002)} m={inner} p={[0, t + 0.004, 0]} sh={false} />
      {painting && <MonaLisa wrap="silk" frame={false} position={[0, t + 0.03, 0.0]} rotation={[-Math.PI / 2, 0, Math.PI / 2]} scale={0.98} shadows={sh} />}
      {/* the false bottom, hinged at the back edge */}
      <group position={[0, board, -d / 2 + t]} rotation={[ra, 0, 0]}>
        <Mesh g={rb(w - 2 * t - 0.006, 0.012, d - 2 * t - 0.006, 0.003)} m={inner} p={[0, 0, (d - 2 * t) / 2]} sh={sh} />
        <Mesh g={rb(0.26, 0.05, 0.2, 0.02)} m={cloth} p={[-0.12, 0.031, (d - 2 * t) / 2]} sh={sh} />
        <Mesh g={rb(0.22, 0.04, 0.18, 0.018)} m={cloth2} p={[0.14, 0.026, (d - 2 * t) / 2 - 0.02]} sh={sh} />
      </group>
      {/* the lid, hinged at the back top edge */}
      <group position={[0, h, -d / 2]} rotation={[la, 0, 0]}>
        <Mesh g={rb(w + 0.01, 0.03, d + 0.01, 0.008)} m={wood} p={[0, 0.015, d / 2]} sh={sh} />
        {[-0.32, 0.32].map((x) => <Mesh key={x} g={rb(0.035, 0.034, d + 0.014, 0.004)} m={strap} p={[x * w, 0.015, d / 2]} sh={false} />)}
      </group>
    </Placed>
  );
};

/** the painting under the smock: a flat bulge on the chest (render in SPINE space: attach with spineMatrix(M)).
 *  color = the smock colour; peek = a corner of the wooden panel showing below the bulge */
export const HiddenPainting: React.FC<Place & { color?: string; peek?: boolean }> = ({ color = "#efebe2", peek = false, shadows = true, ...pl }) => {
  const zf = P.surfOf(P.TORSO, P.TORSO_SX, P.TORSO_SZ)(0.17)[1];
  const smock = pmat(`m2hid:${color}`, color, { rough: 0.93, map: P.wearTexture(0, 5) });
  return (
    <Placed {...pl}>
      <Mesh g={wrapGeo(0.4, 0.3, 0.1, 7)} m={smock} p={[0, 0.16, zf + 0.012]} r={[-0.09, 0, 0]} sh={shadows} />
      {peek && <Mesh g={rb(0.09, 0.045, 0.026, 0.004)} m={pmat("m2panel", "#5a4129", { rough: 0.8 })} p={[-0.17, 0.02, zf + 0.04]} r={[-0.09, 0, -0.18]} sh={false} />}
    </Placed>
  );
};

// ---------------------------------------------------------------- placement helpers (person space, for Person.attach)
const _l = new THREE.Vector3(), _r = new THREE.Vector3();
/** the centre of a mitten hand (person space) */
export const handAt = (M: Mats, side: "L" | "R") => new THREE.Vector3(0, -0.045, 0.004).applyMatrix4(side === "L" ? M.haL : M.haR);
/** a painting gripped by both hands at its sides: centred between the hands, upright; facing "out" = picture away from
 *  the holder (+z), "in" = toward the holder */
export function inHands(M: Mats, facing: "out" | "in" = "out", lift = 0) {
  _l.copy(handAt(M, "L")); _r.copy(handAt(M, "R"));
  const c = _l.clone().add(_r).multiplyScalar(0.5).add(new THREE.Vector3(0, lift, 0));
  const x = _l.clone().sub(_r); x.y = 0;
  if (x.lengthSq() < 1e-6) x.set(1, 0, 0);
  x.normalize();
  const y = new THREE.Vector3(0, 1, 0), z = new THREE.Vector3().crossVectors(x, y).normalize();
  if (facing === "in") { x.negate(); z.negate(); }
  return new THREE.Matrix4().makeBasis(x, y, z).setPosition(c);
}
/** an upright frame at a hand (gravity-aligned, turned with the body): bags, parasol grips, staffs */
export function atHand(M: Mats, side: "L" | "R", offset: V3 = [0, 0, 0], rot: V3 = [0, 0, 0]) {
  const c = handAt(M, side).add(new THREE.Vector3(...offset));
  const yaw = new THREE.Euler().setFromRotationMatrix(M.pelvis, "YXZ").y;
  return new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rot[0], yaw + rot[1], rot[2], "YXZ")).setPosition(c);
}
/** a phone held up in the hand: upright, screen toward the holder, tilted back a little */
export const phoneMatrix = (M: Mats, side: "L" | "R" = "R") => atHand(M, side, [side === "R" ? -0.02 : 0.02, 0.08, 0.0], [-0.18, side === "R" ? 0.2 : -0.2, 0]);
/** a parasol from the right hand, over the shoulder */
export const parasolMatrix = (M: Mats, side: "L" | "R" = "R") => atHand(M, side, [0, 0, 0], [-0.3, 0, side === "R" ? 0.14 : -0.14]);
/** a staff standing on the ground through the hand */
export const staffMatrix = (M: Mats, side: "L" | "R" = "R") => { const c = handAt(M, side); return new THREE.Matrix4().makeTranslation(c.x, 0, c.z); };
/** a bone's own matrix (props that follow the hand / spine exactly) */
export const boneMatrix = (M: Mats, b: keyof Mats) => M[b];
