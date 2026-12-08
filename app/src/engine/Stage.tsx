// Shots -> pictures. A video is a table of shots (frames, camera keys, look, DOF, scene content); <Shots> renders the
// shot of the current frame in one 1080x1920 ThreeCanvas and, only during a crossfade, stacks the next shot's canvas
// on top (template Bridge.tsx approach: two WebGL canvases for the fade frames only).
// Stills at --scale 0.5 can force a half-size buffer with inputProps `{ post: { dpr: 0.5 } }` (R3F clamps dpr >= 1).
// Supersampling (2026-12-07, flicker work): the canvas buffer is `ss` x the output size and the browser box-filters it
// down when the frame is captured (ss 2 = 4 shading samples per output pixel on top of MSAA 4). Per shot `ss`, per video
// <Shots ss>, engine default SS_DEFAULT; inputProps `{ post: { ss: 1 } }` overrides all (fast drafts / A-B).
// Ink (world outline pass) is OFF unless a shot asks for it (`ink: true` or options): Glitch History has no outlines.
import React from "react";
import * as THREE from "three";
import { AbsoluteFill, getInputProps, useCurrentFrame } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { applyCamera, cameraSmooth, CamKey, CamState, Kick, NumFn, V3Fn } from "./camera";
import { StageCtx, StageInfo } from "./context";
import { Post, GradeArg } from "./post";
import type { InkOptions } from "./ink";
import type { LookName } from "./looks";
import { useFonts } from "./fonts";

export type Dof = {
  blur: NumFn;                 // cInf px at 1080x1920: CU 12-16, MS 10-12, wide 0
  focus?: V3Fn | NumFn;        // world point to keep sharp, or a distance in m (default: the camera's look point)
};
export type ShotCtx = { f: number; lf: number; cam: CamState; shot: Shot };
export type Shot = {
  id: string;
  from: number; to: number;    // frames [from, to)
  cam: CamKey[];               // camera.ts keys (absolute frames)
  kicks?: Kick[];              // [frame, strength]
  look?: LookName;             // grade + card light + rig preset (default "day")
  grade?: GradeArg | ((f: number) => GradeArg);  // overrides the look's grade
  dof?: Dof;
  bloom?: NumFn;               // default 0.5
  ink?: boolean | InkOptions;  // world outlines (default OFF for this channel; true / options to switch them on)
  mblur?: number;              // camera motion blur shutter, fraction of a frame (default 0.5 = 180 deg; 0 = off), mblur.ts
  ss?: number;                 // supersampling factor (1 = off, 2 = 2x2); default: <Shots ss> or SS_DEFAULT
  xfade?: number;              // crossfade INTO this shot over this many frames (the previous shot keeps rendering)
  fov?: number;                // default camera fov when keys omit it
  smooth?: number;             // camera time-smoothing, Gaussian sigma in frames (camera.ts cameraSmooth; 0/undefined = raw keys)
  scene: (c: ShotCtx) => React.ReactNode;   // world content: location, rig, cast, labels (inside the canvas)
  overlay?: (c: ShotCtx) => React.ReactNode; // DOM on top of this shot (captions, cards)
};

const num = (v: NumFn | undefined, f: number, d: number) => (v === undefined ? d : typeof v === "function" ? v(f) : v);
const postProps = () => (getInputProps() as { post?: { dpr?: number; ss?: number } }).post ?? {};
/** supersampling factor used when neither the shot nor the video sets one (see header) */
export const SS_DEFAULT = 2;
/** canvas device-pixel ratio: an explicit `post.dpr` wins (half-size stills), else the page's ratio x the supersampling */
const dprFor = (ss: number) => {
  const p = postProps();
  if (p.dpr) return p.dpr;
  const k = Math.max(1, p.ss ?? ss);
  const base = typeof window !== "undefined" && window.devicePixelRatio > 0 ? window.devicePixelRatio : 1;
  return k > 1 ? base * k : undefined;   // undefined: R3F's own default (unchanged pre-2026-12-07 behaviour)
};
const _fwd = new THREE.Vector3(), _p = new THREE.Vector3();

/** shot layers at frame f: the base shot, plus the incoming one with its alpha during a crossfade */
export function layersAt(shots: Shot[], f: number): { shot: Shot; alpha: number }[] {
  const i = shots.findIndex((s) => f >= s.from && f < s.to);
  if (i < 0) return f < (shots[0]?.from ?? 0) ? [] : [{ shot: shots[shots.length - 1], alpha: 1 }];
  const s = shots[i];
  if (i > 0 && s.xfade && f < s.from + s.xfade) return [{ shot: shots[i - 1], alpha: 1 }, { shot: s, alpha: (f - s.from + 1) / (s.xfade + 1) }];
  return [{ shot: s, alpha: 1 }];
}

/** everything inside one canvas for one shot at the current frame */
const ShotScene: React.FC<{ shot: Shot }> = ({ shot }) => {
  const f = useCurrentFrame();
  const { camera, gl } = useThree();
  const cam = cameraSmooth(shot.cam, f, shot.kicks, shot.smooth, shot.from, shot.to);
  const cam0 = cameraSmooth(shot.cam, shot.from, undefined, shot.smooth, shot.from, shot.to);
  if (shot.fov && !shot.cam.some((k) => k.fov !== undefined)) { cam.fov = shot.fov; cam0.fov = shot.fov; }
  const pc = camera as THREE.PerspectiveCamera;
  applyCamera(pc, cam);
  const info: StageInfo = { f, lf: f - shot.from, cam, cam0, pxH: gl.domElement.height || 1920, look: shot.look ?? "day", shotId: shot.id };
  // focus distance along the view axis
  pc.getWorldDirection(_fwd);
  const fo = shot.dof?.focus, fv = typeof fo === "function" ? fo(f) : fo;
  const focus = typeof fv === "number" ? fv : _p.set(...(fv ?? cam.look)).sub(pc.position).dot(_fwd);
  const grade = typeof shot.grade === "function" ? shot.grade(f) : shot.grade ?? info.look;
  // camera at a fractional frame, for motion blur; clamped to this frame's cut segment (never blends across a cut key)
  let segA = shot.from, segB = shot.to - 1;
  for (const k of shot.cam) if (k.cut) { if (k.f <= f) segA = Math.max(segA, k.f); else segB = Math.min(segB, k.f - 1); }
  const poseAt = (t: number) => {
    const c = cameraSmooth(shot.cam, Math.min(segB, Math.max(segA, t)), shot.kicks, shot.smooth, shot.from, shot.to);
    if (shot.fov && !shot.cam.some((k) => k.fov !== undefined)) c.fov = shot.fov;
    applyCamera(pc, c);
  };
  const ctx: ShotCtx = { f, lf: info.lf, cam, shot };
  return (
    <StageCtx.Provider value={info}>
      {shot.scene(ctx)}
      <Post focusDist={focus} blur={num(shot.dof?.blur, f, 0)} grade={grade} bloom={num(shot.bloom, f, 0.5)} ink={shot.ink ?? false} poseAt={poseAt} mblur={shot.mblur} />
    </StageCtx.Provider>
  );
};

/** one shot in its own ThreeCanvas (opacity for crossfades) */
export const Stage: React.FC<{ shot: Shot; alpha?: number; ss?: number }> = ({ shot, alpha = 1, ss }) => {
  const dpr = dprFor(shot.ss ?? ss ?? SS_DEFAULT);
  return (
    <AbsoluteFill style={{ opacity: alpha }}>
      <ThreeCanvas width={1080} height={1920} {...(dpr ? { dpr } : {})} shadows
        gl={{ antialias: false, stencil: false, powerPreference: "high-performance", toneMappingExposure: 1.0 }}
        camera={{ fov: shot.fov ?? 40, near: 0.1, far: 1000 }}>
        <ShotScene key={shot.id} shot={shot} />
      </ThreeCanvas>
    </AbsoluteFill>
  );
};

/** the whole video: shots in order, crossfades, per-shot overlays, plus an optional global overlay */
export const Shots: React.FC<{ shots: Shot[]; background?: string; overlay?: (f: number) => React.ReactNode; ss?: number }> = ({ shots, background = "#000", overlay, ss }) => {
  const f = useCurrentFrame();
  const fonts = useFonts();
  if (!fonts) return null;
  const layers = layersAt(shots, f);
  return (
    <AbsoluteFill style={{ background }}>
      {layers.map((l, i) => <Stage key={i ? "over" : "base"} shot={l.shot} alpha={l.alpha} ss={ss} />)}
      {layers.map((l) => {
        if (!l.shot.overlay) return null;
        const cam = cameraSmooth(l.shot.cam, f, l.shot.kicks, l.shot.smooth, l.shot.from, l.shot.to);
        return <AbsoluteFill key={`ov-${l.shot.id}`} style={{ opacity: l.alpha }}>{l.shot.overlay({ f, lf: f - l.shot.from, cam, shot: l.shot })}</AbsoluteFill>;
      })}
      {overlay ? overlay(f) : null}
    </AbsoluteFill>
  );
};
