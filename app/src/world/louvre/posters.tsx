// Paper posters that age: the WANTED / AVIS poster of the stolen Mona Lisa (title param; DM Serif Display, no letter
// spacing; the public-domain painting printed like an engraving, "LA JOCONDE", lines of small print) and generic
// theatre / concert bills. <Poster> is a flat or cylinder-curved sheet whose material yellows, fades, tears at the
// edges and peels a corner with `age` 0..1 (shader-only, deterministic). Also the Morris column (colonne Morris).
import React, { useMemo } from "react";
import * as THREE from "three";
import { canvasTex, GLSL_NOISE, Kit, kitMeshes, rng, V3 } from "./kit";
import { LV_FONT, useLvFont } from "./font";
import { useMonaTex } from "./paintings";

export type PosterKind = "wanted" | "theatre" | "concert" | "circus" | "notice";
const PW = 512, PH = 720;

/** draws a poster; null until the font (and the painting, for "wanted") are ready */
function usePosterTex(kind: PosterKind, title: string) {
  const font = useLvFont();
  const mona = useMonaTex();
  const need = kind === "wanted";
  return useMemo(() => {
    if (!font || (need && !mona)) return null;
    return canvasTex(`poster-${kind}-${title}`, PW, PH, (g, W, H) => {
      const r = rng(title.length * 7 + kind.length);
      g.fillStyle = "#efe6d0"; g.fillRect(0, 0, W, H);
      g.textAlign = "center"; g.textBaseline = "alphabetic";
      if (kind === "wanted") {
        g.fillStyle = "#1a1612";
        g.font = `${Math.round(W * 0.27)}px "${LV_FONT}"`;
        g.fillText(title, W / 2, H * 0.17, W * 0.9);
        g.fillRect(W * 0.08, H * 0.205, W * 0.84, 5);
        // the painting, printed: sepia, contrasty, inside a ruled box
        const img = (mona as THREE.Texture).image as HTMLImageElement;
        const bw = W * 0.5, bh = bw * (77 / 53), bx = (W - bw) / 2, by = H * 0.24;
        g.save(); g.filter = "grayscale(1) sepia(0.6) contrast(1.35) brightness(1.05)";
        g.drawImage(img, bx, by, bw, bh); g.restore();
        g.strokeStyle = "#1a1612"; g.lineWidth = 4; g.strokeRect(bx - 6, by - 6, bw + 12, bh + 12);
        g.font = `${Math.round(W * 0.085)}px "${LV_FONT}"`;
        g.fillText("LA JOCONDE", W / 2, by + bh + H * 0.075, W * 0.9);
        g.fillStyle = "rgba(26,22,18,0.75)";
        for (let i = 0; i < 4; i++) { const w = W * (0.62 - i * 0.08 + r() * 0.05); g.fillRect((W - w) / 2, by + bh + H * 0.1 + i * 16, w, 6); }
      } else {
        const pal = { theatre: ["#b8402e", "#f0c050", "#2a2a3a"], concert: ["#2a4a7a", "#e8b84a", "#f4ead8"], circus: ["#d8a030", "#c03028", "#1e3a5a"], notice: ["#f2ead8", "#2a2a2a", "#8a2a22"] }[kind];
        const word = { theatre: "THÉÂTRE", concert: "CONCERT", circus: "CIRQUE", notice: "AVIS" }[kind];
        g.fillStyle = pal[0]; g.fillRect(0, 0, W, H);
        if (kind !== "notice") {
          g.fillStyle = pal[1]; g.beginPath(); g.arc(W * 0.5, H * 0.46, W * 0.32, 0, Math.PI * 2); g.fill();
          g.fillStyle = pal[2]; g.beginPath(); g.ellipse(W * 0.5, H * 0.4, W * 0.09, W * 0.11, 0, 0, Math.PI * 2); g.fill();
          g.beginPath(); g.moveTo(W * 0.3, H * 0.75); g.quadraticCurveTo(W * 0.5, H * 0.42, W * 0.7, H * 0.75); g.fill();
        }
        g.fillStyle = kind === "notice" ? pal[1] : pal[1];
        g.font = `${Math.round(W * 0.2)}px "${LV_FONT}"`;
        g.fillText(word, W / 2, H * 0.17, W * 0.9);
        g.fillStyle = kind === "notice" ? "rgba(30,30,30,0.7)" : pal[2];
        for (let i = 0; i < 3; i++) g.fillRect(W * 0.18, H * (0.84 + i * 0.04), W * 0.64, 7);
      }
      // paper grain
      for (let i = 0; i < 1800; i++) { g.fillStyle = `rgba(${r() < 0.5 ? "60,50,30" : "255,250,235"},${0.03 + r() * 0.05})`; g.fillRect(r() * W, r() * H, 2, 2); }
    }, { wrap: false });
  }, [font, mona, kind, title, need]);
}

const posterMat = () => {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide, alphaTest: 0.5, transparent: false });
  const u = { uAge: { value: 0 }, uPeel: { value: 0 }, uSeed: { value: 0 } };
  m.userData.u = u;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", `#include <common>
      uniform float uPeel; varying vec2 vPU;`).replace("#include <begin_vertex>", `#include <begin_vertex>
      vPU = uv;
      {
        // bottom-right corner curls off the wall
        float t = max(0.0, (uv.x - uv.y) - (1.0 - 1.3 * uPeel));
        transformed += normal * t * t * 0.55;
        transformed.y += t * t * 0.12;
      }`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
      uniform float uAge, uSeed; varying vec2 vPU;
      ${GLSL_NOISE}`).replace("#include <map_fragment>", `#include <map_fragment>
      {
        float n = ghNoise(vPU * 9.0 + uSeed * 13.0) * 0.5 + 0.5, n2 = ghNoise(vPU * 31.0 + uSeed * 7.0) * 0.5 + 0.5;
        float e = min(min(vPU.x, 1.0 - vPU.x), min(vPU.y, 1.0 - vPU.y));
        // torn edges, then a big rip from the top as it gets old
        float tear = e - uAge * 0.12 * (0.35 + n * 0.9 + n2 * 0.3);
        float rip = (1.0 - vPU.y) - max(0.0, uAge - 0.62) * 1.5 * (0.55 + 0.6 * ghNoise(vec2(vPU.x * 5.0 + uSeed, 1.0)));
        diffuseColor.a = (tear > 0.0 && rip > 0.0) ? 1.0 : 0.0;
        // sun-faded ink, yellowed paper, water stains
        vec3 paper = vec3(0.86, 0.80, 0.66);
        diffuseColor.rgb = mix(diffuseColor.rgb, paper, uAge * 0.45);
        diffuseColor.rgb *= mix(vec3(1.0), vec3(1.0, 0.92, 0.74), uAge * 0.8);
        diffuseColor.rgb *= 1.0 - uAge * 0.25 * smoothstep(0.55, 0.9, n);
        if (!gl_FrontFacing) diffuseColor.rgb = paper * 0.9;
      }`);
  };
  m.customProgramCacheKey = () => "lv-poster";
  return m;
};

export type PosterProps = {
  kind?: PosterKind; title?: string;
  at: V3; yaw?: number;          // flat: centre on the wall, facing yaw (0 = +z)
  w?: number; h?: number;
  age?: number;                  // 0 fresh .. 1 almost gone
  peel?: number;                 // corner curl 0..1 (default follows age)
  seed?: number;
  curve?: { radius: number; a0: number };   // wrap on a cylinder (Morris column): centre `at`, start angle a0 (rad)
};
export const Poster: React.FC<PosterProps> = ({ kind = "wanted", title = "WANTED", at, yaw = 0, w = 0.62, h = 0.87, age = 0, peel, seed = 1, curve }) => {
  const tex = usePosterTex(kind, title);
  const mat = useMemo(posterMat, []);
  const geo = useMemo(() => {
    if (!curve) return new THREE.PlaneGeometry(w, h, 12, 12);
    const span = w / curve.radius;
    // cylinder u runs with theta (theta 0 = +z, increasing toward +x): left -> right seen from outside
    return new THREE.CylinderGeometry(curve.radius, curve.radius, h, 16, 6, true, curve.a0, span);
  }, [w, h, curve?.radius, curve?.a0]); // eslint-disable-line react-hooks/exhaustive-deps
  if (tex && mat.map !== tex) { mat.map = tex; mat.needsUpdate = true; }
  const u = mat.userData.u;
  u.uAge.value = age; u.uPeel.value = peel ?? Math.max(0, age - 0.2) * 1.1; u.uSeed.value = seed;
  return <mesh geometry={geo} material={mat} position={at} rotation={[0, yaw, 0]} castShadow receiveShadow />;
};

// ---------------------------------------------------------------- Morris column
export const MORRIS_R = 0.66;
const morrisKit = () => {
  const k = new Kit(), g = "#2c4636", R = MORRIS_R;
  k.cyl("satin", R + 0.12, R + 0.12, 0.35, [0, 0.175, 0], g, { seg: 32 });
  k.cyl("satin", R + 0.06, R + 0.06, 0.12, [0, 0.41, 0], g, { seg: 32 });
  k.cyl("matte", R, R, 2.9, [0, 1.9, 0], "#d8d0bc", { seg: 32 });          // paper-covered body
  k.cyl("satin", R + 0.1, R + 0.06, 0.18, [0, 3.42, 0], g, { seg: 32 });
  k.cyl("satin", R + 0.04, R + 0.12, 0.5, [0, 3.76, 0], g, { seg: 32 });
  k.add("satin", new THREE.SphereGeometry(R + 0.12, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), g, new THREE.Matrix4().compose(new THREE.Vector3(0, 4.0, 0), new THREE.Quaternion(), new THREE.Vector3(1, 0.62, 1)));
  k.cyl("satin", 0.16, 0.22, 0.28, [0, 4.5, 0], g, { seg: 16 });
  k.sphere("satin", 0.12, [0, 4.72, 0], g, [1, 1.2, 1], 14);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; k.box("satin", [0.08, 0.32, 0.08], [Math.cos(a) * (R + 0.11), 3.78, Math.sin(a) * (R + 0.11)], "#22382a", { r: 0.02 }); }
  return k.build();
};
/** yaw 0: the main WANTED bill faces -z (the street side when the column stands on the far pavement) */
export const MorrisColumn: React.FC<{ at: V3; yaw?: number; age?: number; title?: string; seed?: number }> = ({ at, yaw = 0, age = 0, title = "WANTED", seed = 1 }) => {
  const meshes = useMemo(() => kitMeshes(morrisKit(), "street"), []);
  const R = MORRIS_R + 0.005;
  // six bills around the column; the stolen painting on three of them (front at angle 0 faces +z in column space)
  const P = Math.PI;
  const bills: { kind: PosterKind; a: number; y: number; h: number; w: number; s: number }[] = [
    { kind: "wanted", a: P, y: 2.05, h: 0.95, w: 0.68, s: 1 }, { kind: "theatre", a: P + 1.1, y: 2.2, h: 1.05, w: 0.6, s: 2 },
    { kind: "wanted", a: P + 2.05, y: 2.0, h: 0.95, w: 0.66, s: 3 }, { kind: "concert", a: 0.06, y: 2.25, h: 1.1, w: 0.6, s: 4 },
    { kind: "wanted", a: P - 2.05, y: 1.95, h: 0.95, w: 0.66, s: 5 }, { kind: "circus", a: P - 1.1, y: 2.15, h: 1.05, w: 0.6, s: 6 },
  ];
  return (
    <group position={at} rotation={[0, yaw, 0]}>
      {meshes.map((m, i) => <primitive key={i} object={m} />)}
      {bills.map((b, i) => (
        <Poster key={i} kind={b.kind} title={title} at={[0, b.y, 0]} w={b.w} h={b.h} seed={seed * 10 + b.s}
          age={Math.min(1, age * (b.kind === "wanted" ? 1 : 0.6))} curve={{ radius: R + i * 0.002, a0: b.a - b.w / R / 2 }} />
      ))}
    </group>
  );
};
