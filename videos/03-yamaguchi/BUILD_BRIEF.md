# Video 03 "Yamaguchi": build brief (2026-12-03)

Read these first:
- `<ROOT>\GlitchHistory\docs\BRIEF.md`: app, render-safety rule, stills command, working rules.
- `docs/DECISIONS.md`: the owner's rules for this channel. All the "Отзыв владельца" sections are hard rules.
- The storyboard `videos/03-yamaguchi/shotlist.md` (Russian), approved by the owner.

**The story:** a young ship engineer is in Hiroshima on 6 August 1945. He forgot his name stamp and turned back, and
the bomb went off 3 km away. He took the train home to Nagasaki. On 9 August he was telling his boss about it when the
second bomb hit, again 3 km away. He survived both. The name stays hidden until the last line.

## Voice and timeline
- **Voice:** `app/public/audio/yamaguchi/voice.wav` (55.0 s) + `videos/03-yamaguchi/voice/words.json`.
- **Timeline:** `app/src/videos/yamaguchi/timeline.ts`. Do not edit it.
  - `SEG` holds the shot beats (all anchors verified). `W` holds the word beats inside shots (flash1, knocked, burned,
    alive, bandages, crazy, flash2, hit, stamp2, trainHome, …).
  - TOTAL = the voice end + 100 frames of photo hold.
- **Edit:** `app/src/videos/yamaguchi/Gh03.tsx`, composition `Gh03`. It concatenates your shot tables and checks that
  they tile the timeline. `CAM_SMOOTH` is 12. Do not edit `Gh03.tsx`, `timeline.ts`, `placeholder.tsx`,
  `Captions.tsx` or `Root.tsx`.

## Owners (each file has one writer)
| agent | files | shots |
|---|---|---|
| **A** (bookends + shared) | `videos/yamaguchi/shotsA.tsx` (`shotsAHook()` = [0, SEG.bureau)), `shotsA_end.tsx` (`shotsAEnd()` = [SEG.rhyme, TOTAL)), `reveal.tsx`, `overlays.tsx`; **shared:** `world/yama/mushroom.tsx`, `cast3d/cast_yama.ts` (+ any `*_yama` cast files), `world/yama/aboveClouds.tsx` | 1, 2, 12, 13 + date label + name reveal |
| **B** (Hiroshima) | `videos/yamaguchi/shotsB*.tsx` (`shotsBShots()` = [SEG.bureau, SEG.train)), `world/yama/hiroshima*.tsx` | 3, 4, 5, 6 |
| **C** (train + Nagasaki) | `videos/yamaguchi/shotsC*.tsx` (`shotsCShots()` = [SEG.train, SEG.rhyme)), `world/yama/nagasaki*.tsx`, `world/yama/train*.tsx` | 7, 8, 9, 10, 11 |

**Shared pieces (agent A builds these FIRST and marks the first line of each file `// READY`):**
- **`world/yama/mushroom.tsx`**: a stylized mushroom cloud seen from far away. Soft, volumetric-looking, slowly rising
  and widening, lit warm at the base and pale at the top. Props: `t` (0..1 growth), `scale`, `pos`. No fireball
  close-up, no destruction.
- **`cast3d/cast_yama.ts`**: the cast in the channel's toy style (our own designs).
  - **Hero, a young engineer (29):** short black hair, white short-sleeve shirt, dark trousers.
  - **Hero variants:**
    - `burned`: a torn left sleeve, the left forearm and left cheek reddened. Soft, no gore.
    - `bandaged`: white bandages on the left forearm and the left side of the face.
    - `old`: 93 years old, grey hair, glasses. Optional, only if A uses it.
  - **Two colleagues:** similar age, a grey shirt and a light-blue shirt, one wearing a cap.
  - **Boss:** older, with a moustache, round glasses and a vest.
  - **Office workers:** 3–4 variants.
  - Clothing is 1945 civilian summer wear. No insignia, no uniforms with badges, no flags anywhere.

Agents B and C: until a shared file starts with `// READY`, use your own temporary stand-in inside your own file, then
switch to the import before you finish. Check again at the end.

## What to show
Follow the storyboard row by row and show what the voice names at that word.

**The bombs, family-safe (hard rule):**
- The flash is light flooding the sky or a window, but the frame stays readable. It never goes pure white and never
  flickers.
- The clouds are always far away, behind the city or the hills.
- The shock wave is dust, leaves and papers, and it knocks him down.
- No blood, no ruins close up, no hurt people besides his own reddened arm and bandages.

**Date label (`overlays.tsx`, agent A):** the channel style from `videos/monalisa/overlays.tsx` (DM Serif Display, big,
top centre, no letter-spacing). The text is a string, not a year number:
- shots 3–6: "August 6, 1945";
- shot 7: "August 7";
- shots 8–11: "August 9";
- none in the hook or from the rhyme on.

**Reveal (`reveal.tsx`, agent A):**
- The name unlock animation in the channel style (see `videos/monalisa/reveal.tsx`) on "His name was Tsutomu
  Yamaguchi".
- Then two real public-domain photos side by side or stacked, framed like prints, with captions "Hiroshima, August 6"
  and "Nagasaki, August 9":
  - `app/public/photos/hiroshima_cloud_1945.jpg` (George R. Caron). Crop away the archive number in its bottom-right
    corner.
  - `app/public/photos/nagasaki_cloud_1945.jpg` (Charles Levy).
- Hold them to TOTAL.

## Camera and quality (hard)
- **Camera:**
  - One slow continuous move per shot (dolly, crane, gentle orbit), glides of at least 40 frames, `smooth: 12`.
  - A new angle every ~3 s comes from a new shot (a 10–15 frame `xfade` or a cut on action), not from a fast swing.
  - Faces are front-on or from the side, never back-only.
  - Every light has a visible source (the sun through windows, lamps).
- **Screen space:** keep faces and key action in the band y ≈ 420–1300. The date label sits at the top and the
  captions at y ≈ 1460.
- **No 3D bugs:**
  - Everyone is in place on the first frame of a shot (no pop-in).
  - No z-fighting or intersecting models, no unexplained shapes.
  - Check the first frame, a mid frame and the key-word frame of every shot.
- **Quality:** good open models (CC0) beat poor hand-built ones (the owner rejected a poor train in video 02). The
  Kenney Train Kit (CC0) is already in the project from video 02: restyle it so it isn't recognisable (a dark Japanese
  steam train).
- **Checks:**
  - `npx tsc --noEmit` clean.
  - Render half-size stills of the `Gh03` composition: tag `ghA_*` / `ghB_*` / `ghC_*` in `videos/03-yamaguchi/stills/`.
    Look at them and iterate until they are good, then make one contact sheet per agent.
- **Report:** ≤ 15 lines.
