# Brief for agents — Glitch History channel

Vertical YouTube Shorts (1080×1920, 30 fps), calm cinematic history drama, rendered with three.js inside Remotion.
Read `<ROOT>\GlitchHistory\CLAUDE.md` and `docs/DECISIONS.md` first. Reference images: `<ROOT>\GlitchHistory\reference\style\1-6.png`
(look at them): toy-like 3D people with a big round single-colour head and a simple face, outdoor-adventure clothes, soft
warm light, atmospheric worlds. We make OUR OWN characters in that spirit — never copy a specific game's characters.

## App
- `<ROOT>\GlitchHistory\app` — Remotion 4 + three 0.175 + @react-three/fiber 9 + postprocessing (same stack as the sister
  channel). Engine `app/src/engine` (index.ts): `<Shots>/<Stage>` with camera keys (`camera.ts`: pos/look/fov keys,
  push, kicks, dolly/tween/ease), looks & grades (`looks.ts`, `post.tsx`: bloom, lens-blur DOF, grade, optional ink
  outline pass — default OFF for this channel's look unless asked), `LookRig`, assets `useGLB/usePBR/HDRI`, word-anchored
  timelines (`words.ts`). Worked examples of shots/locations live in the sister project `<ROOT>\Generations\app\src\videos\`
  (read-only for you).
- `Root.tsx` is shared: add ONLY your import line and your one `<Composition …/>` line with the Edit tool.
- If `app/node_modules` is missing, wait for the install (log: `<ROOT>\remotion-tmp\gh_npm.log`, done when it has "tsc exit").

## Render-safety rule (learned the hard way)
Anything the picture depends on — instance matrices, visibility, layers, materials, textures, scene env/fog — must be set
DURING RENDER or at creation (`useMemo`), NEVER in `useEffect`/`useLayoutEffect`/ref callbacks; async loads must hold the
frame with `delayRender`. Otherwise Remotion captures half-built frames (we got missing sets and black slabs).

## Working rules
- Own only the files your task names. Downloads: CC0/public domain only (Poly Haven, ambientCG…), 1K textures, record
  each in `<ROOT>\GlitchHistory\assets\LICENSES.md`. Prefer procedural/code-built geometry.
- Check: `npx tsc --noEmit` clean in `<ROOT>\GlitchHistory\app`; half-size stills:
  `cd <ROOT>/GlitchHistory/app && source ../tools/env.sh && npx remotion bundle src/index.ts --out-dir $STUDIO_TMP/<tag>-bundle --log=error && npx remotion still $STUDIO_TMP/<tag>-bundle <CompId> <out.png> --frame=N --scale=0.5`
  (`--concurrency=1`; other agents render at the same time). Look at your stills and iterate until good.
- Final report ≤ 20 lines: exports/API, still paths, render time per frame, gaps. Do not paste code.
