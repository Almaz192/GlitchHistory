// ============================================================================================================
// STORM KIT (GH04 "Struck Seven Times", agent A) — shared by every set of the video. All components live INSIDE a
// shot's scene (they read the stage frame / camera), are deterministic per frame (Remotion renders frames
// independently) and set everything during render (render-safety rule, docs/BRIEF.md). Colours come from a palette:
// `tint` = "day" | "dusk" | "sunset" | "night" (env.ts PALETTES; or pass your own StormPalette).
// Agent A's sets (import from their files): overlook.tsx <Overlook tint wall fog/> + overlookGround (ledge, stone wall,
// 390 m forested drop), trail.tsx <TrailSet/> + trailGround / trailX (crest footpath), porch.tsx <LogPorch/> (log-cabin
// porch with a lantern and a lit window).
//
// TIMING
//   strikeEnv(f, at) -> 0..1      flash envelope of a strike landing on frame `at`: leader at-2/at-1 (0.12, 0.3),
//                                 peak at..at+2 (1, 0.72, 0.95), afterglow to 0 by ~at+14. Drive lights / sky / ridge
//                                 flash / grade with it. strikesEnv(f, [a, b]) = several strikes.
//   strikeKick(at, s = 0.55)      Kick[] for Shot.kicks: one soft jolt on the peak (no shaking).
//
// SKY, LAND, WEATHER
//   <StormSky f? tint? flash? cover? scale? fog? glow? glowDir? />
//       dome around the camera; flash = number (glow ahead of the camera) or [{ dir, amount }] (toward each bolt,
//       e.g. dir = boltTop - camPos). fog=[near, far] also sets scene.fog + background to the palette haze.
//       Raises camera.far to STORM_FAR (40 km) — everything else in the scene keeps working.
//   <BlueRidge center? tint? layers? near? far? crest? amp? base? arc? flash? flashAt? fogY? haze? mottle? seed? />
//       layered blue ridges to the horizon around `center` (y = eye height). crest = [first, last] crest angle above
//       the eye in degrees (default [-5, 0.6]); near/far = first/last crest distance (700 m / 16 km); base = valley
//       floor y (center.y - 420). Near slopes carry a soft deciduous canopy; valley fog fills the hollows.
//   <Rain area? f? amount? count? wind? speed? tint? color? flash? seed? />
//       area = half-size box riding with the camera (default [8, 6, 8]) or { center, size } fixed in the world.
//       Streak = one frame of fall (no strobing), >= 1.2 px wide with coverage-scaled alpha.
//   <RainCurtain position width height f? opacity? slant? tint? flash? seed? />  a far wall of rain (y-billboard).
//   <StormCloud position f? size? tint? flash? rain? rainHeight? haze? seed? />
//       one movable thunder cloud (base centre at `position`, default 60 m wide) with an optional rain shaft.
//
//   <StormLights tint? target? shadowSize? keyScale? fillScale? keyDir? flash? flashDir? flashI? shadows? />
//       key + hemisphere fill matching the palette (+ a cold flash fill driven by strikeEnv).
//
//   <DeciduousForest id area ground count size? keep? greens? />  instanced oak/maple trees on a ground function;
//   <Terrain id area res ground tint? />  forested hillside painted like the ridges (useLandMaterial for your own mesh).
//
// LIGHTNING + EFFECTS
//   <Bolt from to at f? seed? branches? detail? width? worldWidth? glow? intensity? light? lightAt? lightColor? over? color? />
//       branching blue-white bolt from `from` (cloud) to `to`, landing on frame `at`. Screen-space capsules (core
//       >= `width` px, default 2.4; soft glow `glow` px, default 30) + a PointLight at lightAt (default 1.5 m above
//       `to`, intensity light*strikeEnv in candela, default 10: lux = light/d^2, the storm key is ~1.5; light={0} for far bolts). over = no depth test (a strike right
//       on a character in close-up). Never draws a full-screen flash; the scene brightens from the light.
//       Path detail adapts to the camera: segments keep splitting while > 7 px on screen (close strikes stay finely
//       jagged with small twigs; kinks sideways to the lens); `detail` = minimum levels (default 8), rarely needed.
//   <Sparks position start f? count? speed? life? dir? cone? scale? intensity? seed? />   burst at frame `start`.
//   <Smoke position start f? duration? life? count? spread? rise? wind? size? color? opacity? scale? glow? loop? seed? />
//   <Steam ...same... />          white, faster. `position` is in the PARENT's space (works inside moving groups);
//                                 loop = endless smouldering; glow = ember glow in fresh smoke.
//   <Flames points f amount scale? height? width? />   small upright flame tongues at points (parent space).
//   <HairFire person amount f? smoke? light? />        burning hair under the hat brim of a person, world space.
//       Usually simpler: <Person hairFire={0..1} /> (follows the head; flames at sides + back, smoke, warm light).
//
// ON <Person> (cast3d, video 04 campaign hat):  scorch={0..7} (fractional = newest mark grows in),
//   scorchHot={0..1} (ember bits on the newest mark; use exp(-(f-at)/8)), hairFire={0..1}, fxFrame (fire frame, default t*30),
//   fill={candela} (soft warm face fill riding with the head, 0.6-1.2 in storm shots; fillColor?),
//   expr2 / faceFx={{ soot, browHide }} (face2.ts). <CampaignHat spec scorch /> = the hat alone (display case).
//
// EXAMPLE (a strike on the hero at frame W.seven1; see videos/lightning/shots1_hook.tsx for a full shot):
//   const env = strikeEnv(f, at);
//   <StormSky tint="day" flash={[{ dir: [0, 1, -0.3], amount: env }]} fog={[60, 900]} />
//   <BlueRidge center={[0, 1.6, 0]} tint="day" flash={env} flashAt={[0, 0, -2]} />
//   <Bolt from={[3, 260, -40]} to={[0, 1.75, 0]} at={at} seed={7} light={600} over />
//   <Person spec={RANGER} scorch={SCORCH.y1973 + clamp01((f - at) / 4)} scorchHot={...} faceFx={{ soot }} ... />
//   <Sparks position={[0, 1.75, 0]} start={at} />  <Smoke position={[0, 1.8, 0]} start={at} />
//   <Rain tint="day" flash={env} />                 Shot: kicks: strikeKick(at)
// ============================================================================================================
export * from "./env";
export { StormSky } from "./sky";
export type { StormSkyProps, Flash } from "./sky";
export { BlueRidge } from "./ridge";
export type { BlueRidgeProps } from "./ridge";
export { Bolt } from "./bolt";
export type { BoltProps } from "./bolt";
export { Sparks, Smoke, Steam, Flames } from "./particles";
export type { SparksProps, PuffProps, FlamesProps } from "./particles";
export { Rain, RainCurtain } from "./rain";
export type { RainProps, RainCurtainProps } from "./rain";
export { StormCloud } from "./cloud";
export type { StormCloudProps } from "./cloud";
export { HairFire } from "./hairFire";
export type { HairFireProps } from "./hairFire";
export { HairFireFx } from "./hairFireFx";
export { StormLights } from "./lights";
export { DeciduousForest, Terrain, GREENS } from "./forest";
export type { ForestOpts } from "./forest";
export { useLandMaterial } from "./ridge";
export type { StormLightsProps } from "./lights";
