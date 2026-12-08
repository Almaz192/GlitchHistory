# GH04 storm kit (agent A) — `app/src/world/storm`

Import: `import { StormSky, BlueRidge, Bolt, strikeEnv, strikeKick, Sparks, Smoke, Steam, HairFire, Rain, RainCurtain, StormCloud, StormLights, PALETTES } from "../../world/storm";`
Full API with every prop: header of `world/storm/index.ts`. Sheet: `stills/A_kit.png`. Test comp: `Gh04A` with inputProps `{ "kit": true }` (frames 0–12).
All components go inside a shot's `scene`, read the stage frame (pass `f` only to override) and are deterministic per frame.
Palettes: `tint = "day" | "dusk" | "sunset" | "night"` (1942 dusk, 1969/73 summer rain = day, 10a sunset).

## Timing
- `strikeEnv(f, at)` 0..1: leader at−2/at−1 (0.12, 0.3), peak at, at+1, at+2 (1, 0.72, 0.95), afterglow → 0 by ~at+14.
  Use it for every flash-driven value (sky `flash`, ridge `flash`, `StormLights flash`, rain `flash`, grade lift).
- `strikeKick(at)` → `Shot.kicks` (one soft jolt). `at` = a `W.*` word frame.

## Pieces
- `<StormSky tint flash={[{ dir, amount: env }]} fog={[near, far]} />` — dome; `dir` = toward the bolt (bolt top − camera).
  `fog` also sets scene fog + background to the haze. Raises `camera.far` to 40 km (needed for the ridges).
- `<BlueRidge center={[x, eyeY, z]} tint />` — ridges all round to the horizon, valley fog, soft canopy on near slopes.
  `crest=[firstDeg, lastDeg]` crest angles above the eye (default [−5, 0.6]), `near`/`far` m, `base` valley y, `arc`.
- `<Bolt from to at seed light over />` — branching bolt + PointLight (`light` = candela at peak, default 10: lux =
  light/d², the storm key is ~1.5, so 7–10 at ~1.5 m is right for a hit on a person; 0 for far bolts; `lightAt`
  default 1.5 m above `to`). `over` = no depth test (strike right on a character in close-up). Detail is automatic:
  the path keeps splitting wherever it is long ON SCREEN (close strikes get the same fine kinks + small twigs as a
  far bolt; kinks stay sideways to the lens), so `detail` is not needed. Close-ups: thin it with `worldWidth≈0.007–0.01`,
  `glow≈18–20`. If the path swings out of frame, try another `seed`. Core ≥ 2.4 px; no full-screen flash ever.
  Keep the sky flash on far bolts ≤ ~0.5×env in narrow views (the 9:16 frame is mostly sky).
- `<Sparks position start />`, `<Smoke position start duration glow loop />`, `<Steam position start />` — position is in
  the PARENT's space (fine inside a moving group).
- `<Rain tint flash />` (box riding with the camera) or `area={{ center, size }}`; `<RainCurtain>` far rain wall;
  `<StormCloud position size tint flash rain />` one movable cloud with a rain shaft (cloud following the truck).
- `<StormLights tint target flash flashDir />` — key + hemisphere for a storm palette (or keep your own rig).

## Agent A's sets (reuse welcome)
- `world/storm/overlook.tsx` `<Overlook tint wall fog />` + `overlookGround(x,z)`: ledge + dry-stone wall over a 390 m
  forested drop (hook 1a/1b, 10a). `world/storm/trail.tsx` `<TrailSet />` + `trailGround`, `trailX(z)`: crest footpath
  (shot 8). `world/storm/porch.tsx` `<LogPorch position groundAt lantern window f />`: log-cabin porch with a lantern
  and a lit window (shot 10a).

## On the hero (`<Person spec={RANGER} …/>`, cast3d)
- `scorch={SCORCH.y19xx}` hat marks 0..7; on the strike frame grow the new one: `scorch={S + clamp01((f - at) / 4)}`,
  `scorchHot={f >= at ? Math.exp(-(f - at) / 8) : 0}` (a few ember bits on the newest mark, gone in ~20 frames).
  Hat is light straw now (RANGER spec).
- `hairFire={0..1}` flames + smoke + warm light under the brim (follows the head), `fxFrame={f}` to animate by frame.
- Face: `expr2` / `exprTrack`, `faceFx={{ soot: 0..1, browHide: 0..1 }}`.
- `fill={0.9}` (`fillColor?`): soft warm fill light riding with the head (sky light / afterglow), keeps the face
  warm apricot in dark storm light. Use 0.6–1.2 in storm shots; leave it off where the set already lights the face.
- `<CampaignHat spec={RANGER} scorch={7} position rotation />` — the hat alone (10b display case).

## Example: a strike on the hero
```tsx
const at = W.six, e = strikeEnv(f, at), top: V3 = [4, 300, -60], hit: V3 = [0, 1.75, 0];
<StormSky tint="day" flash={[{ dir: [top[0] - cam.pos[0], top[1] - cam.pos[1], top[2] - cam.pos[2]], amount: e }]} fog={[40, 1500]} />
<BlueRidge center={[0, 1.6, 0]} tint="day" flash={e} flashAt={hit} />
<StormLights tint="day" target={[0, 1, 0]} flash={e} />
<Bolt from={top} to={hit} at={at} seed={6} light={10} lightAt={[0.5, 2.6, 1.2]} worldWidth={0.01} glow={20} over />
<Person spec={RANGER} scorch={SCORCH.y1976 + clamp01((f - at) / 4)} scorchHot={...} fill={0.9} expr2={exprTrack([...], lf)} faceFx={{ soot: clamp01((f - at) / 3) }} />
<Sparks position={hit} start={at} count={50} />  <Smoke position={hit} start={at} duration={2} glow={0.6} />
<Rain tint="day" flash={e} />
// Shot: kicks: strikeKick(at)
```
Notes: keep the camera near ≥ 0.1 (the far plane is 40 km); for wide landscape shots use `useCamRange(0.5, 40000)`.
