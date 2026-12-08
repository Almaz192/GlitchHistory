# Video 02 "Mona Lisa" — build brief for the shot agents (2026-11-30)

Read first: `<ROOT>\GlitchHistory\docs\BRIEF.md` (stack, render-safety rule, stills command), `docs/DECISIONS.md`,
`videos/02-monalisa/SCRIPT.md` (facts), `videos/02-monalisa/shotlist.md` (THE storyboard, Russian — follow it),
`app/src/videos/monalisa/timeline.ts` (T.at word anchors, SEG, TOTAL ≈ 2686). Assets:
- cast: `app/src/cast3d/index.ts` + `cast_mona.ts` (THIEF, THIEF_STREET, WORKER, PAINTER, GENDARMES, INSPECTORS, POET,
  YOUNG_ARTIST, DEALER, DIRECTOR, LEONARDO, HELPERS, THIEVES_2025, MONA_EXPRS), `poses_mona.ts` (MONA_POSES, openTrunk,
  knock, walkCareful), `props_mona.tsx` (MonaLisa wraps, WallHooks, Trunk, HiddenPainting, Newspaper, Easel, Phone,
  inHands/atHand), `crowd.tsx` (Crowd, person1911/personModern, queue/gather/field layouts). Sheet comp `GhMonaCast`.
- Louvre/Paris: `app/src/world/louvre/index.ts` (SalonCarre era/mona/glassBox, BackStairs, ParisStreet seasons+posters,
  ParisRoofs/ATTIC/Trunk, NightGallery alarm/shatter, MorrisColumn, camera paths pathCam/salonCrane/salonToDoor/
  exitFollow/streetToAttic/trunkHold/morrisArc/eraPush/hooksPush/nightDolly, LvLights/lvGrade). Comp `GhLouvre`.
- Journey: `app/src/world/journey/index.ts` (FlyingNewspapers/HeroNewspaper, Paris roofs, PrisonDoor/Corridor/Cell,
  InterrogationRoom, AlpsWorld + Railway/SteamTrain/trainCam, Chateau/TravelParty (Leonardo 1516), HotelRoom Florence,
  splineCam). Comp `GhJourney`. (The journey agent may still be polishing; import only from index.ts.)
- Stills of all of these: `videos/02-monalisa/stills/louvre_*.png`, `journey_*.png`, `characters/sheets/`.
- The previous video's edit is the quality bar the owner loved: `app/src/videos/onoda/` (shots12/34/5, overlays.tsx,
  reveal.tsx, Captions.tsx, Gh01.tsx). Reuse its patterns (copy code into monalisa/, never import from onoda/).

## Voice: `videos/02-monalisa/voice/voice.wav` (88.4 s) + `words.json`. Clause frames (30 fps):
0 In 1911, | 34 a man walked out of the Louvre … under his coat, | 143 and it could have been the end of the Mona Lisa. |
206 It was a Monday morning, | 234 and the museum was closed. | 288 A man in a white work coat, | 325 dressed just like the
museum workers, | 372 lifted the painting off the wall, | 433 hid it under his coat and walked to the exit, | 504 but the
door was locked, | 536 so a passing worker simply opened it for him. | 606 Nobody noticed for a whole day, | 655 until a
painter found four empty hooks on the wall. | 741 The police arrested a famous poet and even questioned a young Pablo
Picasso, | 849 but both were innocent, | 895 and for two years the trail went cold. | 963 All that time, | 989 the
painting was in a tiny room in Paris, | 1057 hidden in a trunk with a false bottom. | 1116 The police had even questioned
the man who lived there, | 1175 because he had helped build the painting's glass box, | 1252 and they let him go. |
1279 In 1913 he took it to Florence to sell it, | 1359 but the art dealer brought a museum director, | 1419 they took the
painting away to check it, | 1468 and a few hours later the police knocked on his door. | 1549 He said he did it for
Italy, | 1583 because he believed Napoleon had stolen it, | 1657 but Leonardo had brought it to France himself, | 1727 and
the thief served only seven months. | 1791 And here's the strange part. | 1833 Before the theft, | 1860 most visitors
walked right past it, | 1916 but for two years it was in newspapers all over the world, | 2005 and people even lined up
just to stare at the empty wall. | 2106 It came back as the most famous painting on Earth, | 2190 so it wasn't the end, |
2226 it was the beginning. | 2257 Today millions line up to see it, | 2316 and the man who made it famous? | 2361 His name
was Vincenzo Peruggia. | 2423 Like if you would have kept it, | 2458 and subscribe. | (1.2 s pause: alarm) | 2501 Wait… |
2514 in 2025, | 2568 the Louvre was robbed again, | 2602 in just seven minutes. (voice ends ≈ 2641; TOTAL = +45 f)
Anchor every beat to words with `T.at(...)` (check occurrence numbers in words.json), never to raw frames.

## Segments, owners, hand-offs (absolute frames)
- `shotsA.tsx` [0, SEG.trunk): scenes 1-3 (hook, theft, chase); ALSO the global `overlays.tsx` (the year label).
- `shotsB.tsx` [SEG.trunk, SEG.twist): scenes 4-6 (trunk, Florence trap, the reason + prison).
- `shotsC.tsx` [SEG.twist, TOTAL): scenes 7-8 + `reveal.tsx` (name unlock + 1909 mugshot card) + the 2025 cliffhanger.
Each exports `xxxShots(): Shot[]` (absolute from/to, cam keys, look/grade, dof, scene, `ink: false`) tiling its segment
exactly. Hand-offs through movement, agreed here:
- A→B at SEG.trunk: A ends rising over the Paris roofs at dusk and pushing INTO a dark attic window (frame nearly black
  for the last ~6 f); B starts inside the attic, out of that darkness (a warm lamp/shaft comes up).
- B→C at SEG.twist: B ends with the prison door opening into bright white light that fills the frame (last ~6 f); C
  starts from white (a bright window of the Salon Carré, 1910) and settles into the salon.

## The owner's rules (all channels, from his feedback — check every shot against them)
- Something changes every ~3 s: a camera move to a new angle or an event in the frame. No camera holding still > ~3 s.
- Emotions often and readable: nervous glances, shock, relief, pride, fear (MONA_EXPRS). Faces or side views; never only
  the back of a character for long.
- Show what the narrator names, at the moment it is named (the hooks, the poet, the trunk, the glass box, the train,
  Napoleon, Leonardo, the newspapers, the queue…). No text labels explaining things.
- Smooth camera (eased, no jumps without a transition), plausible actions (hands really hold the painting, feet on the
  floor, nobody clips through anything). Every light has a visible source.
- Few numbers: only the year label (overlays) — 1911 (from 0), 1912 at the snow/posters beat, 1913 at "In 1913",
  1516 at "Leonardo", 1914 when it is hung back (scene 7, "came back"), today = hide the year (or "TODAY" — no), 2025 at
  "in 2025"; scene 7 starts with 1910 at "Before the theft". Same look as Onoda: DM Serif Display ~122 px, centred at the
  top, no letter-spacing, soft shadow, the flip animation with a quiet 2-3 f RGB split.

## Hard rules
The thief's name appears NOWHERE before "His name was" (no names on newspapers/posters/labels; WANTED posters show
only the painting). No real people's likeness beyond generic toys (the poet, the young artist, Napoleon = a generic
toy with a bicorne, Leonardo = old man with a white beard). No flags. No violence; the 2025 robbers only break glass,
no weapons. Captions will be added later at y≈1460: keep faces/key action above y≈1350. Render-safety rule (BRIEF.md).
Full-size ≤ 1.5 s/frame. The Mona Lisa texture is public domain (photos/mona_lisa_pd.jpg).

## Check
`npx tsc --noEmit` clean; a test composition for your segment (full TOTAL length, your segment at its real frames; add
only your import + Composition line to `app/src/Root.tsx`); half-size stills of key beats every ~2-3 s into
`videos/02-monalisa/stills/<A|B|C>_<frame>.png`; look at every still and iterate. Also render a short full-size range
across your fastest camera move and check consecutive frames for blur/shimmer (DOF must track the subject). Final report
≤ 20 lines.
