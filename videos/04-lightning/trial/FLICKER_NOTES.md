# Flicker / shimmer: what we measured, what the engine now does, what a shot author must still do
2026-12-07. Picture: `flicker_before_after.png` (this folder). Check script: `app/scripts/flicker_check.py`.

## What was measured
8 runs of 20 consecutive frames at 1080x1920 (Gh03 coast train x2, bureau, street, harbour, river turn; Gh01 jungle
dive; Gh02 viaduct), each also rendered 2x supersampled as a reference. Metric: per-pixel "zigzag" (a pixel that goes
up then down, or down then up, across 3 frames), `hot%` = share of pixel-frames with a visible flip (>= 6 of 255).

## Causes, ranked
1. **Fast camera, no motion blur (strobing).** The biggest share by far: on fast moves the zigzag is the same in the
   2x-supersampled reference, so it is not aliasing but fine detail jumping several px per frame (b5-turn orbit up to
   ~50 px/frame, Gh01 canopy dive, train coast). Each frame was a perfectly sharp instant.
2. **World ink outline pass (`engine/ink.ts`) — "black contours flickering in the background".** All GH shots set
   `ink: false`, but the engine default was ON, so any new shot that forgot it got near-black depth/crease lines on
   every distant house, roof, tree and wire; those lines are 1-3 px and swap on/off as the camera moves.
   Forcing ink on: motion-compensated flicker +53 % on b4-street (0.69 -> 1.06 hot%), +16 % harbour, +11 % coast.
   (The sister channels that use ink keep this risk on distant busy geometry.)
3. **Spatial aliasing of thin high-contrast edges** (window bars, eaves, rails, wires, fine canvas lines): small but
   real at 1x — excess over the 2x reference 0.05–0.42 hot% (worst: jungle 0.42, coast 0.21, harbour 0.13, bureau 0.13).
4. **Shadow box following a moving target with the wrong texel snap** (train shots: `shadowTarget` moves with the
   train; Alps / street / island follow `cam.look`). The snap was on world x/y/z, which only works for an axis-aligned
   sun, so shadow edges could crawl. Measured effect on the GH03 coast runs: tiny (no change in hot%), fixed anyway.
5. Not causes (checked): video encoding (PNG vs 7 Mbps vs 1.8 Mbps phone mp4 flicker identical), depth precision
   (24-bit depth texture, near/far ratios OK), lens-blur DOF (fixed taps, no noise), canvas textures (mip-mapped,
   anisotropy 8). Alpha-tested cut-outs are few (Louvre railings / posters, Nagasaki hill card) — now covered (below).

## What the engine now does by default (no shot changes needed)
- **Camera motion blur** (`engine/mblur.ts`, wired in `post.tsx` + `Stage.tsx`): 180-degree shutter (`mblur: 0.5`).
  The frame is the average of N full renders with the camera at sub-frame times; N follows the camera's on-screen
  speed (still / slow camera -> N = 1, identical picture and cost; ~10 px blur -> 4; whip pan -> up to 16). Only the
  camera is blurred; never across a `cut` key. Per shot: `mblur: 0` off, or another shutter.
- **2x2 supersampling** (`Stage.tsx`, `SS_DEFAULT = 2`): the canvas renders at 2x and the browser box-filters it down,
  on top of MSAA 4. Removes the aliasing excess (bureau 0.125 -> 0.006, coast 0.209 -> 0.033, jungle 0.42 -> 0.06).
  Per shot `ss`, per video `<Shots ss>`.
- **Ink OFF by default** (`Stage.tsx`, `post.tsx`): outlines only if a shot sets `ink: true` / options.
- **Alpha-to-coverage** for every `alphaTest` material (post.tsx): cut-out edges get MSAA instead of a hard 1-px stair.
- **Shadow boxes snapped in light space** (`engine/rig.tsx`, `world/lights.tsx` `snapToTexels`, `world/louvre/lights.tsx`):
  a moving shadow target slides by whole texels.
- Look of approved slow shots: unchanged (c8-bureau frame: mean |diff| 0.56/255, only on edges). Fast shots of old
  videos WILL get motion blur if re-rendered; to reproduce an old approved render exactly use `{ post: { mblur: 0, ss: 1 } }`.

## Render-time cost (20-frame runs, concurrency 1, RTX)
old engine ~0.5 s/frame; ss 2 alone ~0.9 s/frame (1.6-3x); ss 2 + motion blur: slow shots ~1-1.5 s/frame, fast moves
up to ~4 s/frame (jungle dive, whip orbit). A 58-s video: roughly 15 min -> 35-45 min. Internal quick checks only:
`--props='{"post":{"ss":1,"mblur":0}}'` (never for what the owner sees). Half-size stills (`post.dpr: 0.5`) are unchanged.

## Rules for shot authors (still needed)
- **Camera speed:** keep fine-detail backgrounds under ~10 px/frame of screen motion (1080x1920). Motion blur hides
  strobing, it does not make a whip pan pleasant. Orbits around a character: slow, or the background goes to mush.
- **Never put two surfaces in the same plane** (road on ground, water on sand, decal on wall, paper on desk): lift by
  >= 1-2 cm at close range, more far away (~0.1 % of the camera distance), or use `polygonOffset: true,
  polygonOffsetFactor: -2, polygonOffsetUnits: -2` (decals, roads, painted lines, seals, posters).
- **Near plane as large as the shot allows** (`useCamRange`): near 0.05 with far 4000+ is the limit; for wide
  landscape shots use near >= 0.5. z-fighting is NOT fixed by supersampling.
- **No sub-pixel high-contrast geometry far away** (single wires, thin rails, fence slats, distant window bars): make
  them thicker, lower their contrast, or let fog / DOF soften them; tiny dark details are what reads as "black
  contours flickering".
- **Cut-outs:** use `alphaTest` (gets alpha-to-coverage automatically), not `transparent` with hard alpha.
- **Shadows:** keep the shadow box (`shadowSize`) as small as the shot needs; a moving `shadowTarget` is fine now.
- **Ink:** do not switch it on in GH. If ever needed, give it `fadeNear/fadeFar` so it stops before busy background.
- **Object motion is not blurred** (trains, falling papers): keep them under ~15 px/frame or add blur in the asset.

## How to run the check
```
cd <ROOT>/GlitchHistory/app && source ../tools/env.sh
npx remotion bundle src/index.ts --out-dir $STUDIO_TMP/<tag>-bundle --log=error
npx remotion render $STUDIO_TMP/<tag>-bundle Gh04 $STUDIO_TMP/<tag>-run --sequence --image-format=png \
    --frames=400-419 --concurrency=1 --log=error
python scripts/flicker_check.py $STUDIO_TMP/<tag>-run --mc --out $STUDIO_TMP/<tag>-heat.png
python scripts/flicker_check.py --scan videos/.../out/draft.mp4        # whole video: which 1-s windows are hottest
```
Calm shot: `--mc` hot% < ~0.5. Look at WHERE the heat map is red: fire, dust, rain and flashes flicker on purpose;
red outlines on distant geometry, roofs, wires or shadow edges are bugs. For aliasing specifically, render the same
frames with `--scale=2` and pass them as `--ref` (prints only the flicker the supersampled picture does not have).
