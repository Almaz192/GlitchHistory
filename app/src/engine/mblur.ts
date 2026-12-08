// Camera motion blur (2026-12-07, flicker work). A frame rendered as one sharp instant makes fine detail that moves
// more than ~3 px per frame strobe ("shimmer", flickering dark edges in the background): measured on Gh03, the 2x
// supersampled render flickers exactly as much, so it is NOT spatial aliasing but missing motion blur.
// Like a film camera with a 180-degree shutter, the frame is the average of N renders of the whole post chain with
// the camera at sub-frame times spread over `shutter` of a frame around f (centred, so the frame stays where it was).
// N follows the camera's on-screen motion: still or slow camera -> N = 1 (the exact old picture, no extra cost);
// ~10 px of blur -> N = 4; a whip pan -> up to 16. Only the CAMERA is blurred (the world stays at frame f).
// Averaging is done on the final display-referred frames (copied from the canvas, summed in a half-float target).
import * as THREE from "three";

const VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

export type PoseAt = (t: number) => void;   // puts the camera at (fractional) frame t

const _p = new THREE.Vector3(), _v = new THREE.Vector2();
const NDC: [number, number][] = [[0, 0], [-0.85, -0.85], [0.85, -0.85], [-0.85, 0.85], [0.85, 0.85], [0, 0.85], [0, -0.85]];

/** on-screen motion of the camera between frames f - 0.5 and f + 0.5, in px of a `pxH`-high frame (max over sample
 *  points at 0.5x, 1x and 8x the look distance) */
export function cameraMotionPx(cam: THREE.PerspectiveCamera, poseAt: PoseAt, f: number, lookDist: number, pxH: number) {
  const pts: THREE.Vector3[] = [];
  poseAt(f - 0.5);
  cam.updateMatrixWorld();
  const near = cam.near, far = cam.far;
  for (const k of [0.5, 1, 8]) {
    const d = THREE.MathUtils.clamp(lookDist * k, near * 2, far * 0.9);
    // NDC z of a point at view distance d
    const z = (far + near) / (far - near) - (2 * far * near) / ((far - near) * d);
    for (const [x, y] of NDC) pts.push(new THREE.Vector3(x, y, z).unproject(cam));
  }
  poseAt(f + 0.5);
  cam.updateMatrixWorld();
  let m = 0, i = 0;
  for (const k of [0.5, 1, 8]) {
    void k;
    for (const [x, y] of NDC) {
      _p.copy(pts[i++]).project(cam);
      if (_p.z < -1 || _p.z > 1) continue;
      m = Math.max(m, Math.hypot((_p.x - x) * cam.aspect, _p.y - y) * 0.5 * pxH);
    }
  }
  poseAt(f);
  cam.updateMatrixWorld();
  return m;
}

/** samples for a blur streak of `blurPx` px (a step of <= ~2.5 px between copies reads as a smooth streak) */
export const samplesFor = (blurPx: number, max = 16) => (blurPx < 2.5 ? 1 : Math.min(max, Math.ceil(blurPx / 2.5)));

export class MotionBlur {
  private snap: THREE.FramebufferTexture | null = null;
  private acc: THREE.WebGLRenderTarget | null = null;
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private addMat = new THREE.ShaderMaterial({
    uniforms: { t: { value: null }, w: { value: 1 } }, vertexShader: VERT,
    fragmentShader: /* glsl */ `uniform sampler2D t; uniform float w; varying vec2 vUv; void main() { gl_FragColor = texture2D(t, vUv) * w; }`,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation,
    blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, depthTest: false, depthWrite: false,
  });
  private outMat = new THREE.ShaderMaterial({
    uniforms: { t: { value: null } }, vertexShader: VERT,
    fragmentShader: /* glsl */ `uniform sampler2D t; varying vec2 vUv; void main() { gl_FragColor = texture2D(t, vUv); }`,
    blending: THREE.NoBlending, depthTest: false, depthWrite: false,
  });
  private addScene = new THREE.Scene();
  private outScene = new THREE.Scene();
  private clear = new THREE.Color();

  constructor() {
    const g = new THREE.PlaneGeometry(2, 2);
    const a = new THREE.Mesh(g, this.addMat), o = new THREE.Mesh(g, this.outMat);
    a.frustumCulled = o.frustumCulled = false;
    this.addScene.add(a); this.outScene.add(o);
  }

  private ensure(gl: THREE.WebGLRenderer) {
    gl.getDrawingBufferSize(_v);
    const w = _v.x, h = _v.y;
    if (!this.snap || this.snap.image.width !== w || this.snap.image.height !== h) {
      this.snap?.dispose(); this.acc?.dispose();
      this.snap = new THREE.FramebufferTexture(w, h);
      this.acc = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
    }
  }

  /** draw() renders one full frame to the canvas; it is called once per time in `times` (after poseAt(time)) */
  render(gl: THREE.WebGLRenderer, draw: () => void, poseAt: PoseAt, times: number[]) {
    this.ensure(gl);
    const snap = this.snap!, acc = this.acc!;
    const autoClear = gl.autoClear, alpha = gl.getClearAlpha();
    gl.getClearColor(this.clear);
    const w = 1 / times.length;
    for (let i = 0; i < times.length; i++) {
      poseAt(times[i]);
      draw();
      gl.setRenderTarget(null);
      gl.copyFramebufferToTexture(snap);
      gl.setRenderTarget(acc);
      if (i === 0) { gl.setClearColor(0x000000, 0); gl.clear(true, false, false); }
      gl.autoClear = false;
      this.addMat.uniforms.t.value = snap; this.addMat.uniforms.w.value = w;
      gl.render(this.addScene, this.cam);
      gl.autoClear = autoClear;
    }
    gl.setRenderTarget(null);
    gl.setClearColor(this.clear, alpha);
    gl.autoClear = false;
    this.outMat.uniforms.t.value = acc.texture;
    gl.render(this.outScene, this.cam);
    gl.autoClear = autoClear;
  }

  dispose() { this.snap?.dispose(); this.acc?.dispose(); this.addMat.dispose(); this.outMat.dispose(); }
}
