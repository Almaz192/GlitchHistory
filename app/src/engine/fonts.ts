// Channel fonts (public/fonts, licences in LICENSES.md). Loaded once with the FontFace API; rendering waits for them
// (delayRender), so canvas labels and DOM overlays never fall back to a system font.
import { useEffect, useState } from "react";
import { cancelRender, continueRender, delayRender, staticFile } from "remotion";

export const DISPLAY = "Luckiest Guy";   // counters, captions, title cards, name tag first line
export const HAND = "Patrick Hand";      // small hand-written text (years, sub-titles)

const FILES: [string, string][] = [[DISPLAY, "fonts/LuckiestGuy-Regular.ttf"], [HAND, "fonts/PatrickHand-Regular.ttf"]];
let ready = false;
let loading: Promise<void> | null = null;

export function loadFonts(): Promise<void> {
  if (!loading) {
    loading = Promise.all(FILES.map(async ([family, file]) => {
      const face = new FontFace(family, `url(${staticFile(file)})`);
      await face.load();
      (document.fonts as unknown as Set<FontFace>).add(face);
    })).then(() => { ready = true; });
  }
  return loading;
}
export const fontsReady = () => ready;

/** true once both fonts are usable; holds the render until then */
export function useFonts() {
  const [ok, setOk] = useState(ready);
  const [handle] = useState(() => (ready ? null : delayRender("fonts")));
  useEffect(() => {
    if (ok) return;
    loadFonts().then(() => { setOk(true); if (handle !== null) continueRender(handle); }).catch((e) => cancelRender(e));
  }, [ok, handle]);
  return ok;
}
