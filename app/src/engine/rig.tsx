// Light rig from a look (looks.ts RIGS): key light "key" (sun / main lamp, casts shadows, the cards read it),
// hemisphere fill, background colour and fog. The key is CAMERA-RELATIVE and frozen per shot (template world.ts):
// az is measured from the shot's starting camera direction, so every shot gets the intended side light; `sunWorld`
// pins the sun to one world direction instead (one location, one sun across shots).
import React, { useMemo } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { useSceneState } from "./assets";
import { useStage } from "./context";
import { NOINK } from "./ink";
import { RIGS, Rig as RigT, LookName } from "./looks";
import { untone } from "./tone";

export type RigProps = Partial<RigT> & {
  look?: LookName;           // default: the shot's look
  keyColor?: string;         // key light colour (a `key` prop would be eaten by React as the element key)
  target?: [number, number, number]; // what the key light aims at (default: the shot's first look point)
  sunWorld?: [number, number, number]; // fixed world direction from the target toward the sun (overrides az / el), so a
                             // location keeps one sun across all its shots
  shadowSize?: number;       // half-size of the shadow box in m (default 14)
  shadows?: boolean;         // default true
  background?: boolean;      // set scene.background from the rig (default true)
};

const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _t = new THREE.Vector3();

export const LookRig: React.FC<RigProps> = (p) => {
  const st = useStage();
  const { scene } = useThree();
  const r: RigT = { ...RIGS[p.look ?? st.look], ...p, ...(p.keyColor ? { key: p.keyColor } : {}) };
  const { cam0 } = st;
  const target = p.target ?? cam0.look;
  // key direction: az from the shot camera's horizontal forward, el above the horizon
  const fx = cam0.look[0] - cam0.pos[0], fz = cam0.look[2] - cam0.pos[2], fl = Math.hypot(fx, fz) || 1;
  const a = (r.az * Math.PI) / 180, e = (r.el * Math.PI) / 180;
  const fwd = [fx / fl, fz / fl], right = [-fwd[1], fwd[0]];   // right of the view (x = -fz, z = fx)
  const hx = Math.cos(a) * fwd[0] + Math.sin(a) * right[0], hz = Math.cos(a) * fwd[1] + Math.sin(a) * right[1];
  const dir = p.sunWorld ? new THREE.Vector3(...p.sunWorld).normalize() : new THREE.Vector3(hx * Math.cos(e), Math.sin(e), hz * Math.cos(e)).normalize();

  const key = useMemo(() => {
    const l = new THREE.DirectionalLight();
    l.name = "key";
    l.shadow.mapSize.set(2048, 2048);
    l.shadow.bias = -0.0004; l.shadow.normalBias = 0.02;
    l.shadow.camera.layers.enable(NOINK); // cards with castShadow are on NOINK
    return l;
  }, []);
  const hemi = useMemo(() => new THREE.HemisphereLight(), []);
  const S = p.shadowSize ?? 14;
  key.color.set(r.key); key.intensity = r.keyI; key.castShadow = p.shadows ?? true;
  // box centre snapped to whole shadow texels in light space: a moving `target` slides the shadows by whole texels
  // (no crawling edges, 2026-12-07)
  const texel = (2 * S) / key.shadow.mapSize.x;
  const ax = _x.set(0, 1, 0).cross(dir); if (ax.lengthSq() < 1e-8) ax.set(1, 0, 0); else ax.normalize();
  const ay = _y.crossVectors(dir, ax), tv = _t.set(...target);
  const sa = Math.round(tv.dot(ax) / texel) * texel, sb = Math.round(tv.dot(ay) / texel) * texel, sc0 = tv.dot(dir);
  tv.copy(dir).multiplyScalar(sc0).addScaledVector(ax, sa).addScaledVector(ay, sb);
  key.position.set(tv.x + dir.x * 60, tv.y + dir.y * 60, tv.z + dir.z * 60);
  key.target.position.copy(tv);
  const sc = key.shadow.camera;
  if (sc.right !== S) { sc.left = -S; sc.right = S; sc.top = S; sc.bottom = -S; sc.near = 1; sc.far = 160; sc.updateProjectionMatrix(); }
  hemi.color.set(r.sky); hemi.groundColor.set(r.ground); hemi.intensity = r.fillI;

  // background, fog, env intensity: written while rendering (an effect could run after the shot's first frame is drawn).
  // A later <HDRI> in the tree writes its own environmentIntensity after this one, so it wins (as before).
  const bgOn = p.background ?? true;
  useSceneState(scene, JSON.stringify([r.bg, r.fog ?? null, r.envI, bgOn]), () => ({
    ...(bgOn ? { background: untone(r.bg) } : {}),
    fog: r.fog ? new THREE.Fog(untone(r.fog[0]), r.fog[1], r.fog[2]) : null,
    environmentIntensity: r.envI,
  }));

  return (
    <>
      <primitive object={key} dispose={null} />
      <primitive object={key.target} dispose={null} />
      <primitive object={hemi} dispose={null} />
    </>
  );
};
