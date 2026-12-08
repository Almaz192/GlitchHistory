# Fonts

Both fonts come from the official Google Fonts repository (https://github.com/google/fonts), downloaded 2026-11-28.
Both licences allow commercial use and embedding in videos; no on-screen credit is required.

| File | Family | Author | Licence | Source | Used for |
|---|---|---|---|---|---|
| `LuckiestGuy-Regular.ttf` | Luckiest Guy | Astigmatic (Brian J. Bonislawsky) | Apache License 2.0 (`LuckiestGuy-LICENSE.txt`) | `apache/luckiestguy/` | money counters, captions, subtitles, title cards, the first line of name tags |
| `PatrickHand-Regular.ttf` | Patrick Hand | Patrick Wagesreiter | SIL Open Font License 1.1 (`PatrickHand-OFL.txt`) | `ofl/patrickhand/` | small hand-written text (years on name tags, sub-titles of title cards) |

Loaded at render time by `src/engine/fonts.ts` (FontFace + delayRender). Engine names: `DISPLAY` = "Luckiest Guy",
`HAND` = "Patrick Hand".
| `Montserrat-Variable.ttf` | Montserrat (variable, weights 100–900) | Julieta Ulanovsky et al. | SIL Open Font License 1.1 (`Montserrat-OFL.txt`) | `ofl/montserrat/` | captions (weight 900 = Black: a free stand-in for the owner's Gotham Black) |
| `DMSerifDisplay-Regular.ttf` | DM Serif Display | Colophon Foundry, Frank Grießhammer (Google) | SIL Open Font License 1.1 (`DMSerifDisplay-OFL.txt`) | `ofl/dmserifdisplay/` (2026-11-29) | Onoda overlays: the big year, the shot-4 line, the newspaper headline (loaded by `src/videos/onoda/overlays.tsx`) |
