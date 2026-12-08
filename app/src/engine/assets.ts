// Asset loaders that hold the render until loaded (delayRender / continueRender). Files live under public/assets/
// (paths here are relative to it, e.g. "kits/room/sofa.glb"). One fetch per file per page, shared by every canvas;
// GLB scenes are cloned per use (an Object3D has one parent). A failed load cancels the render (never a silent gap).
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { cancelRender, continueRender, delayRender, staticFile } from "remotion";
import { useThree } from "@react-three/fiber";
import { GLTFLoader, GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RGBELoader } from "three/examples/jsm/loaders/RGBELoader.js";

export const assetUrl = (path: string) => staticFile(`assets/${path.replace(/^\/+/, "")}`);

const cache = new Map<string, Promise<unknown>>();
const done = new Map<string, unknown>();   // settled values: a (re)mount gets them on its FIRST render
const once = <T,>(key: string, load: () => Promise<T>) => {
  let p = cache.get(key) as Promise<T> | undefined;
  if (!p) { p = load().then((v) => { done.set(key, v); return v; }); cache.set(key, p); }
  return p;
};

/** generic: run an async load once per key, hold the render until it resolves. An asset already loaded on this page is
 *  returned synchronously (no first frame without it when a shot remounts); a new one holds the render until a frame
 *  WITH it has been committed and drawn (R3F draws on the next animation frame). */
export function useAsset<T>(key: string | null, load: () => Promise<T>): T | null {
  const [, setTick] = useState(0);
  const [handle] = useState(() => (key && !done.has(key) ? delayRender(`asset ${key}`, { timeoutInMilliseconds: 120000 }) : null));
  const released = useRef(false);
  const release = () => { if (handle !== null && !released.current) { released.current = true; continueRender(handle); } };
  const v = key !== null && done.has(key) ? (done.get(key) as T) : null;
  useEffect(() => {
    if (!key) return;
    // loaded by another instance between this render and this effect: re-render so `v` is read and the handle released
    if (done.has(key)) { setTick((n) => n + 1); return; }
    let alive = true;
    once(key, load).then(() => { if (alive) setTick((n) => n + 1); else release(); })
      .catch((e) => cancelRender(new Error(`asset ${key}: ${e?.message ?? e}`)));
    return () => { alive = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const has = v !== null;
  useEffect(() => {
    if (!has) return;
    const id = requestAnimationFrame(() => requestAnimationFrame(release));
    return () => cancelAnimationFrame(id);
  }, [has]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => release(), []); // eslint-disable-line react-hooks/exhaustive-deps
  return v;
}

// ---------------- scene-level state ----------------
type SceneField = "environment" | "environmentIntensity" | "background" | "backgroundBlurriness" | "fog";
export type SceneVals = { [K in SceneField]?: THREE.Scene[K] };
const owners = new WeakMap<THREE.Scene, Partial<Record<SceneField, object>>>();
/** Scene-level state (environment, background, fog, ...) written DURING RENDER, never in an effect (an effect can run
 *  after the frame is drawn: the first frame of a shot rendered without it). `vals` is applied whenever `key` changes;
 *  on unmount each field goes back to what it was before, unless another component has written it since (the next
 *  shot in the same canvas writes its values while rendering, before this one unmounts). */
export function useSceneState(scene: THREE.Scene, key: string, vals: () => SceneVals | null) {
  const ref = useRef<{ key: string | null; prev: SceneVals; mine: Set<SceneField>; token: object } | null>(null);
  ref.current ??= { key: null, prev: {}, mine: new Set(), token: {} };
  const st = ref.current;
  const S = scene as unknown as Record<SceneField, unknown>, P = st.prev as Record<SceneField, unknown>;
  if (st.key !== key) {
    st.key = key;
    const v = (vals() ?? {}) as Record<SceneField, unknown>;
    let own = owners.get(scene);
    if (!own) { own = {}; owners.set(scene, own); }
    for (const f of [...st.mine]) if (!(f in v)) { if (own[f] === st.token) { S[f] = P[f]; delete own[f]; } st.mine.delete(f); }
    for (const f of Object.keys(v) as SceneField[]) {
      if (!st.mine.has(f)) { P[f] = S[f]; st.mine.add(f); }
      S[f] = v[f]; own[f] = st.token;
    }
  }
  useLayoutEffect(() => () => {
    const own = owners.get(scene);
    for (const f of st.mine) if (own?.[f] === st.token) { S[f] = P[f]; delete own[f]; }
  }, [scene]); // eslint-disable-line react-hooks/exhaustive-deps
}

// ---------------- GLB ----------------
const gltfLoader = new GLTFLoader();
export const loadGLB = (path: string) => once(`glb:${path}`, () => gltfLoader.loadAsync(assetUrl(path)));

/** a fresh clone of a GLB's scene (shadows on by default); null while loading */
export function useGLB(path: string, { shadows = true }: { shadows?: boolean } = {}): THREE.Group | null {
  const gltf = useAsset<GLTF>(`glb:${path}`, () => gltfLoader.loadAsync(assetUrl(path)));
  return useMemo(() => {
    if (!gltf) return null;
    const g = gltf.scene.clone(true);
    g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = shadows; m.receiveShadow = shadows; } });
    return g;
  }, [gltf, shadows]);
}

// ---------------- PBR texture sets ----------------
export type PBRSet = {
  albedo?: string;          // colour map (sRGB)
  normal?: string;          // OpenGL-convention normal map
  roughness?: string;       // single roughness map (green channel is read)
  arm?: string;             // packed AO / roughness / metalness (r / g / b)
  ao?: string;
  repeat?: [number, number];
  normalScale?: number;
  color?: THREE.ColorRepresentation;  // albedo multiplier
  roughnessValue?: number;  // multiplier when a map is present, value otherwise (default 1)
  metalness?: number;       // default 0
};
const texLoader = new THREE.TextureLoader();
const loadTex = (path: string) => once(`tex:${path}`, () => texLoader.loadAsync(assetUrl(path)));

/** MeshStandardMaterial from a texture set; textures are cloned per material so each can have its own repeat */
export function usePBR(set: PBRSet): THREE.MeshStandardMaterial | null {
  const key = JSON.stringify(set);
  const maps = useAsset<Record<string, THREE.Texture>>(`pbr:${key}`, async () => {
    const out: Record<string, THREE.Texture> = {};
    await Promise.all((["albedo", "normal", "roughness", "arm", "ao"] as const).filter((k) => set[k]).map(async (k) => { out[k] = await loadTex(set[k]!); }));
    return out;
  });
  return useMemo(() => {
    if (!maps) return null;
    const rep = set.repeat ?? [1, 1];
    const prep = (t: THREE.Texture | undefined, srgb = false) => {
      if (!t) return null;
      const c = t.clone();
      c.wrapS = c.wrapT = THREE.RepeatWrapping; c.repeat.set(rep[0], rep[1]); c.anisotropy = 8;
      c.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; c.needsUpdate = true;
      return c;
    };
    const arm = prep(maps.arm);
    const m = new THREE.MeshStandardMaterial({
      map: prep(maps.albedo, true), normalMap: prep(maps.normal),
      roughnessMap: arm ?? prep(maps.roughness), metalnessMap: arm, aoMap: arm ?? prep(maps.ao),
      roughness: set.roughnessValue ?? 1, metalness: set.metalness ?? (arm ? 1 : 0), color: set.color ?? 0xffffff,
    });
    if (set.normalScale !== undefined) m.normalScale.set(set.normalScale, set.normalScale);
    return m;
  }, [maps]); // eslint-disable-line react-hooks/exhaustive-deps
}

// ---------------- HDRI ----------------
const rgbe = new RGBELoader();
export const loadHDR = (path: string) => once(`hdr:${path}`, async () => {
  const t = await rgbe.loadAsync(assetUrl(path));
  t.mapping = THREE.EquirectangularReflectionMapping;
  return t;
});

export type HDRIProps = {
  path: string;             // e.g. "hdri/studio_1k.hdr"
  background?: boolean;     // also show it as the background (default false: lighting only)
  intensity?: number;       // scene.environmentIntensity (default 1)
  rotation?: number;        // degrees around the vertical axis
  blur?: number;            // background blurriness 0..1
};
/** environment lighting (three converts the equirect HDR to PMREM per renderer); null element */
export function HDRI({ path, background = false, intensity = 1, rotation = 0, blur = 0 }: HDRIProps) {
  const { scene } = useThree();
  const tex = useAsset<THREE.Texture>(`hdr:${path}`, () => loadHDR(path));
  // set while rendering (see useSceneState), so no frame is drawn without it
  useSceneState(scene, tex ? `${tex.uuid}|${background}|${intensity}|${rotation}|${blur}` : "", () => {
    if (!tex) return null;
    scene.environmentRotation.set(0, (rotation * Math.PI) / 180, 0);
    if (background) scene.backgroundRotation.set(0, (rotation * Math.PI) / 180, 0);
    return background
      ? { environment: tex, environmentIntensity: intensity, background: tex, backgroundBlurriness: blur }
      : { environment: tex, environmentIntensity: intensity };
  });
  return null;
}
