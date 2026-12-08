// Cast3D skirts for the video 02 tops (smock, jacket, tunic, robe, dress): a lathe around the hips whose lower part
// follows the thighs (linear-blend "skinning" between the pelvis and both hips, computed on the CPU during render), so
// the smocked thief can walk, sit and kneel without his legs cutting through the coat. When a thigh swings forward
// (sitting) the front panel also tightens onto it so the lap does not float.
// Render-safe: the geometry is created once (useMemo) and its vertices are written during render.
import React, { useMemo } from "react";
import * as THREE from "three";
import { DIM, Mats } from "./rig";

/** prof: [radius, y] in pelvis space, hem (bottom) -> waist (top). follow: how far the hem follows the thighs (0..1) */
export type SkirtDef = { prof: [number, number][]; follow: number; back: number };
export const SKIRTS: Record<string, SkirtDef> = {
  smock: { prof: [[0.272, -0.31], [0.25, -0.18], [0.228, -0.03], [0.218, 0.1]], follow: 1, back: 0.3 },
  jacket: { prof: [[0.236, -0.19], [0.229, -0.09], [0.222, 0.0], [0.216, 0.1]], follow: 0.9, back: 0.3 },
  tunic: { prof: [[0.255, -0.24], [0.236, -0.12], [0.222, 0.0], [0.216, 0.1]], follow: 1, back: 0.3 },
  robe: { prof: [[0.33, -0.505], [0.3, -0.32], [0.258, -0.12], [0.228, 0.01], [0.216, 0.1]], follow: 0.6, back: 0.25 },
  dress: { prof: [[0.3, -0.505], [0.262, -0.3], [0.232, -0.1], [0.212, 0.02], [0.2, 0.1]], follow: 0.5, back: 0.25 },
};

const NU = 40, NV = 12;
const sstep = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const _p = new THREE.Vector3(), _a = new THREE.Vector3(), _l = new THREE.Vector3(), _r = new THREE.Vector3(), _q = new THREE.Vector3();
const _dl = new THREE.Vector3(), _dr = new THREE.Vector3();

/** the skirt mesh in person space (place it as a direct child of the person group) */
export const Skirt: React.FC<{ M: Mats; def: SkirtDef; sx: number; sz: number; mat: THREE.Material; sh: boolean }> = ({ M, def, sx, sz, mat, sh }) => {
  const key = `${JSON.stringify(def.prof)}|${sx.toFixed(3)}|${sz.toFixed(3)}`;
  const data = useMemo(() => {
    const prof = def.prof, y0 = prof[0][1], y1 = prof[prof.length - 1][1];
    const radAt = (y: number) => {
      for (let i = 1; i < prof.length; i++) if (y <= prof[i][1]) { const [r0, a] = prof[i - 1], [r1, b] = prof[i]; return r0 + ((r1 - r0) * (y - a)) / (b - a); }
      return prof[prof.length - 1][0];
    };
    const n = (NU + 1) * (NV + 1);
    const rest = new Float32Array(n * 3), wl = new Float32Array(n), ws = new Float32Array(n), wf = new Float32Array(n), front = new Float32Array(n);
    const uv = new Float32Array(n * 2);
    for (let i = 0; i <= NU; i++) {
      const a = (i / NU) * Math.PI * 2;
      for (let j = 0; j <= NV; j++) {
        const k = i * (NV + 1) + j, y = y0 + (j / NV) * (y1 - y0), r = radAt(y);
        const x = Math.sin(a) * r * sx, z = Math.cos(a) * r * sz;
        rest.set([x, y, z], k * 3);
        uv.set([i / NU, j / NV], k * 2);
        wl[k] = sstep(-0.55, 0.55, Math.sin(a));
        ws[k] = Math.pow((y1 - y) / (y1 - y0), 1.25);
        const fz = sstep(-0.5, 0.5, Math.cos(a));
        front[k] = fz;
        wf[k] = def.follow * (def.back + (1 - def.back) * fz);
      }
    }
    const idx: number[] = [];
    for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) { const a = i * (NV + 1) + j, b = a + NV + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    return { g, rest, wl, ws, wf, front, n };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => () => data.g.dispose(), [data]);

  // ---- deform (during render)
  const { g, rest, wl, ws, wf, front, n } = data;
  const pos = g.attributes.position as THREE.BufferAttribute, arr = pos.array as Float32Array;
  const hjL: [number, number, number] = [DIM.hipX, DIM.hipY, 0], hjR: [number, number, number] = [-DIM.hipX, DIM.hipY, 0];
  // thigh flexion (0 = hanging, 1 = horizontal) per side, in pelvis space
  const invP = M.pelvis.clone().invert();
  const thighDir = (hip: THREE.Matrix4, out: THREE.Vector3) => out.set(0, -1, 0).transformDirection(hip).transformDirection(invP);
  thighDir(M.hipL, _dl); thighDir(M.hipR, _dr);
  const flexL = Math.min(1, Math.acos(THREE.MathUtils.clamp(-_dl.y, -1, 1)) / (Math.PI * 0.45));
  const flexR = Math.min(1, Math.acos(THREE.MathUtils.clamp(-_dr.y, -1, 1)) / (Math.PI * 0.45));
  for (let k = 0; k < n; k++) {
    _p.fromArray(rest, k * 3);
    _a.copy(_p).applyMatrix4(M.pelvis);
    const s = ws[k], f = wf[k] * s;
    if (f > 1e-4) {
      // tighten the front onto the thighs as they come up
      const tight = 1 - 0.55 * front[k] * s;
      _q.set(_p.x - hjL[0], _p.y - hjL[1], _p.z * (1 - (1 - tight) * flexL)); _l.copy(_q).applyMatrix4(M.hipL);
      _q.set(_p.x - hjR[0], _p.y - hjR[1], _p.z * (1 - (1 - tight) * flexR)); _r.copy(_q).applyMatrix4(M.hipR);
      const w = wl[k];
      _l.multiplyScalar(w).addScaledVector(_r, 1 - w);
      _a.multiplyScalar(1 - f).addScaledVector(_l, f);
    }
    arr[k * 3] = _a.x; arr[k * 3 + 1] = _a.y; arr[k * 3 + 2] = _a.z;
  }
  pos.needsUpdate = true;
  g.computeVertexNormals();
  // weld the seam normals (first and last column share positions)
  const nor = g.attributes.normal as THREE.BufferAttribute, na = nor.array as Float32Array;
  for (let j = 0; j <= NV; j++) {
    const a = j * 3, b = (NU * (NV + 1) + j) * 3;
    for (let c = 0; c < 3; c++) { const m = (na[a + c] + na[b + c]) / 2; na[a + c] = m; na[b + c] = m; }
  }
  nor.needsUpdate = true;
  return <mesh geometry={g} material={mat} castShadow={sh} receiveShadow={sh} frustumCulled={false} />;
};
