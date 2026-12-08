# Video 02 "Mona Lisa" v2 — rework brief (2026-11-30)

The owner reviewed v1 (`videos/02-monalisa/out/gh02_final.mp4`). Read his feedback in `docs/DECISIONS.md`
("Отзыв владельца на ролик 02") and the new storyboard `videos/02-monalisa/shotlist_v2.md` (Russian). Summary:
too long; the camera is too fast and mechanical ("goes left, then stops"), fast moves to keep up with the words;
half-second transitions through unreadable things (the green lamp shade, white flashes) ruin it; the locked-door
scene is unreadable (a silhouette on frosted glass, no idea it's a door or where he is); Picasso should look like
Picasso (+ a real photo); the train and Florence 3D look poor; the knock didn't sound like a knock. He LIKED the hook,
the painting coming back with the photographers' flashes, and the 2025 robbery — keep those.

## Voice v2 (installed): `videos/02-monalisa/voice/voice.wav` (63.1 s) + `words.json` — cut from the approved take
(v1 in `voice/old_v1/`). Removed: "It was a Monday morning, and the museum was closed." / "dressed just like the museum
workers," / "hid it under his coat and walked to the exit," / "but both were innocent," / "The police had even
questioned the man … let him go." / "they took the painting away to check it," / "He said he did it for Italy …
himself," / "And here's the strange part." / "and people even lined up just to stare at the empty wall." / "Today
millions line up to see it,". Anchors to removed words now THROW — re-anchor everything (occurrence numbers changed!).
Clause frames (30 fps): 0 In 1911, | 34 a man walked out … under his coat, | 143 and it could have been the end of the
Mona Lisa. | 215 A man in a white work coat, | 256 lifted the painting off the wall, | 325 but the door was locked, |
358 so a passing worker simply opened it for him. | 428 Nobody noticed for a whole day, | 477 until a painter found
four empty hooks on the wall. | 563 The police arrested a famous poet and even questioned a young Pablo Picasso, |
685 and for two years the trail went cold. | 753 All that time, | 779 the painting was in a tiny room in Paris, |
847 hidden in a trunk with a false bottom. | 912 In 1913 he took it to Florence to sell it, | 991 but the art dealer
brought a museum director, | 1059 and a few hours later the police knocked on his door. | 1146 and the thief served
only seven months. | 1216 Before the theft, | 1243 most visitors walked right past it, | 1299 but for two years it was
in newspapers all over the world. | 1402 It came back as the most famous painting on Earth, | 1486 so it wasn't the
end, | 1522 it was the beginning. | 1557 and the man who made it famous? | 1601 His name was Vincenzo Peruggia. |
1664 Like if you would have kept it, | 1699 and subscribe. | 1742 Wait… | 1755 in 2025, | 1809 the Louvre was robbed
again, | 1843 in just seven minutes. (ends 1882; TOTAL 1927)

## Segments v2 (`app/src/videos/monalisa/timeline.ts` SEG, already updated)
A = [0, SEG.trunk=749): hook, theft, chase (+ overlays.tsx years). B = [749, SEG.twist=1212): trunk, Florence, prison.
C = [1212, TOTAL=1927): twist, name (+ reveal.tsx), 2025. Hand-offs (no flashes):
- A→B at 749: A ends with a slow crane up from the WANTED column to the dusk roofs; B's first shot (above the roofs at
  dusk, gliding toward the lit attic window) has `xfade: 12`.
- B→C at 1212: B ends as the prison door opens into warm light (bright, not pure white); C's first shot (the 1910 salon
  under its skylight) has `xfade: 15`.

## Camera rules v2 (hard)
- The engine now has `Shot.smooth` (Gaussian time-smoothing of the camera, sigma in frames; `engine/camera.ts`
  `cameraSmooth`). Set `smooth: 12` on EVERY shot in your table (Gh02 also defaults it to 12) so your stills match the
  final. Anything you attach to the camera (a newspaper in front of the lens, billboards) must use
  `cameraSmooth(keys, f, kicks, 12, shot.from, shot.to)` instead of `cameraAt`, or set that shot's `smooth: 0`.
- One slow, continuous move per shot (dolly / crane / gentle orbit ≤ ~20°/s), glides `dur` ≥ 40 frames, no stop-start
  chains, no whip pans. New angle every ~3 s = a NEW SHOT joined by a 10-15 frame dissolve (`xfade`) or a straight cut on
  action — not a fast camera swing.
- No transitions through unreadable close-ups (lamp shades, backs, walls, white flashes). The only bright transition is
  B→C (dissolve). Every scene must read: where we are, who is who, what the object is.
- Faces/key action above y≈1350 (captions at y≈1460). Render-safety rule as before. tsc clean. Re-render half-size
  stills of your new beats (`stills/v2A_*.png` / `v2B_*` / `v2C_*`) and look at each; also one short full-size range
  over your longest move to check it is smooth. Report ≤ 15 lines.
