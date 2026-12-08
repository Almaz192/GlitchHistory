// In-world lettering font for the Louvre worlds (plaques, posters, shop signs): DM Serif Display (OFL, public/fonts).
// Loaded once with the FontFace API; the render is held until it is usable and a frame with it has been drawn.
import { useEffect, useRef, useState } from "react";
import { cancelRender, continueRender, delayRender, staticFile } from "remotion";

export const LV_FONT = "LV DM Serif Display";
let ready = false;
let loading: Promise<void> | null = null;
const load = () => (loading ??= new FontFace(LV_FONT, `url(${staticFile("fonts/DMSerifDisplay-Regular.ttf")})`).load()
  .then((f) => { (document.fonts as unknown as Set<FontFace>).add(f); ready = true; }));

/** true once the font is usable; holds the render until then */
export function useLvFont() {
  const [ok, setOk] = useState(ready);
  const [handle] = useState(() => (ready ? null : delayRender("louvre font", { timeoutInMilliseconds: 60000 })));
  const released = useRef(false);
  const release = () => { if (handle !== null && !released.current) { released.current = true; continueRender(handle); } };
  useEffect(() => {
    if (ok) return;
    load().then(() => setOk(true)).catch((e) => cancelRender(e));
  }, [ok]);
  useEffect(() => {
    if (!ok) return;
    const id = requestAnimationFrame(() => requestAnimationFrame(release));
    return () => cancelAnimationFrame(id);
  }, [ok]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => release(), []); // eslint-disable-line react-hooks/exhaustive-deps
  return ok;
}
