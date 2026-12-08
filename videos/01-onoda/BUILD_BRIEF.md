# Video 01 "Onoda" — build brief for the shot agents (2026-11-29)

Read first: `<ROOT>\GlitchHistory\docs\BRIEF.md` (stack, render-safety rule, stills command), `docs/DECISIONS.md`,
`videos/01-onoda/SCRIPT.md` (narration v3.1 is the final text), `videos/01-onoda/shotlist.md`,
`app/src/videos/onoda/timeline.ts` (T.at word anchors, SEG boundaries, TOTAL), the cast API
`app/src/cast3d/index.ts` + `cast.ts` (Person, poses, exprs, age/wear, HERO/OFFICER/OFFICER_OLD/TRAVELER/COMPANIONS/
VILLAGERS presets, eyeWorld/headWorld helpers) and the world API `app/src/world/index.ts` + `paths.ts` (IslandWorld,
JungleCanopy/Floor, NightBeach, CampfireClearing tod/rain, NightJungleClearing, Campfire, KeroseneLamp, Rain, Prop,
MOODS/moodGrade/blendMood, diveCam/orbitCam/riseCam). Look at `app/src/world/GhWorld.tsx` and `app/src/cast3d/GhCast.tsx`
for working examples, and the stills in `videos/01-onoda/stills/world_*.png`, `characters/sheets/*.png`.

## Voice (final): `videos/01-onoda/voice/voice.wav` (70.7 s) + `words.json`. Sentence times (s):
0.00 This soldier kept fighting for twenty-nine years, in a war that had already ended. | 4.80 In 1944, at just
twenty-two, he was sent as a spy … with an order that would change his whole life, never surrender, and a promise from his
commander that no matter what happened, they would come back for him. | 18.12 A year later the war was over, and planes
dropped thousands of papers over the island saying so, but he had been taught never to trust the enemy, so he called it a
trick. | 27.00 Then his own father and brother came to the island and called out to him through loudspeakers, and even
that, he decided, was a trick. | 33.96 Search parties hunted him for decades, two of his men were shot, Japan declared him
dead, and around thirty islanders lost their lives to a war that only he still believed in. | 43.96 In 1974 a young
traveler from Japan found him and simply told him the truth, and he gave one answer, only my commander can order me to
stop, in person. | 52.84 So they found that commander, an old man now selling books, and he flew to the jungle to give one
last order, stop fighting, and the soldier finally laid down his rifle. | 62.54 One promise kept him in that jungle for
twenty-nine years, and only the man who made it could bring him home. | 68.78 His name was Hiroo Onoda. (ends 70.40)
Anchor every beat to words with `T.at(...)` (check word occurrence numbers in words.json), never to raw seconds.

## Segments, owners and hand-offs (absolute frames, 30 fps; TOTAL ≈ 2214)
- `shots12.tsx` [0, SEG.years): shot 1 hook + shot 2 the order (1944 beach).
- `shots34.tsx` [SEG.years, SEG.lastOrder): shot 3 the years (campfire 360° orbit) + shot 4 the traveler; ALSO the
  global overlays file `overlays.tsx` (year label, days counter, shot-4 on-screen line).
- `shots5.tsx` [SEG.lastOrder, TOTAL): shot 5 last order + rise to the sky + the name unlock reveal + real photo card.
Each builder exports `xxxShots(): Shot[]` (absolute from/to, cam keys, look/grade, dof, scene, `ink: false`) that tile
its segment exactly. Hand-offs through movement (no hard cuts):
- 12→34 at SEG.years: shots12 ends pushing INTO the beach lantern's flame until warm glow fills the frame (last ~8 f);
  shots34 starts with a campfire flame filling the frame and pulls back into the orbit.
- 34→5 at SEG.lastOrder: shots34 ends turning off the fire into the dark jungle (frame nearly black-green, last ~8 f);
  shots5 starts from that darkness, moving forward behind the walking old soldier.

## Continuity
- Hero age: shot 1 = 1 (old, haunted); shot 2 = 0 (young, clean uniform); shot 3 ages 0.05 → 0.95 continuously; shot 4
  ≈ 0.97; shot 5 = 1. Officer: OFFICER in shot 2, OFFICER_OLD (same face, coat, old cap, book) in shot 5.
- Heads are beige/brown tones (cast.ts presets) — don't recolour. Matte, soft, no outlines (`ink: false`).
- Year labels / counter / on-screen texts are drawn by `overlays.tsx` globally; other segments leave the lower ~12 %
  of the frame clear of key action (captions will sit around y≈1500 later too — keep faces above y≈1350).

## Hard rules
No names on screen before the final reveal (no names on papers/newspapers/labels). No blood, no violence shown, no bodies
(the islanders' deaths only as absence: an empty path, a dropped basket). Rifle never points at the camera. No Rising Sun
flag, no flags/insignia, no real archival footage. Render-safety rule (BRIEF.md). Full-size ≤ 1.5 s/frame.

## Check
`npx tsc --noEmit` clean; a test composition for your segment (full TOTAL length, your segment at its real frames; add
only your import + Composition line to `app/src/Root.tsx`); half-size stills of ~10 key beats into
`videos/01-onoda/stills/<tag>_<frame>.png`; look at every still and iterate. Final report ≤ 20 lines.
