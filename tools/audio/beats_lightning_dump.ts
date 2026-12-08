// Beat dump for the sound of video 04 "Struck Seven Times": every frame the sound syncs to, read straight from the edit
// (the same TS modules the render uses), so a new voice take or a re-timed shot moves the sound with it. Bundled with the
// app's esbuild and run in node by beats_lightning.py -> videos/04-lightning/audio/beats.json. READ-ONLY: imports only.
//   static  SEG / W / TOTAL / VOICE_END / FPS (timeline.ts, must load), the shot table of Gh04 (GH04_SHOTS id/from/to/xfade,
//           when Gh04 bundles), every exported beat table / numeric scalar of the lightning modules that bundle on their
//           own (B2 tower, B9 pond, T5 office, REVEAL_TIMES, ARC, TREE_HIT, YARD_STRIKE, OFFICE_STRIKE ...).
// A module that does not bundle (mid-edit) only loses its own data: its cues fall back to the word anchors in beats_lightning.py.
import { SEG, W, TOTAL, VOICE_END, FPS } from "../../app/src/videos/lightning/timeline";

type Mod = Record<string, unknown>;
const errors: string[] = [];
const load = (name: string, fn: () => Mod): Mod | null => {
  try { return fn(); } catch (e) { errors.push(`${name}: ${String((e as Error)?.message ?? e).slice(0, 160)}`); return null; }
};
/* eslint-disable @typescript-eslint/no-require-imports */
const MODS: Record<string, Mod | null> = {
  /*@MODS@*/
};
const GH: Mod | null = /*@GH@*/ null;

const tables: Record<string, Record<string, number>> = {};
const scalars: Record<string, number> = {};
for (const [file, m] of Object.entries(MODS)) {
  if (!m) continue;
  for (const [k, v] of Object.entries(m)) {
    if (typeof v === "number" && Number.isFinite(v) && /^[A-Z][A-Z0-9_]*$/.test(k)) scalars[k] = v;
    else if (v && typeof v === "object" && !Array.isArray(v)) {
      const nums: Record<string, number> = {};
      for (const [kk, vv] of Object.entries(v as Record<string, unknown>)) {
        if (typeof vv === "number" && Number.isFinite(vv)) nums[kk] = vv;
      }
      const nk = Object.keys(nums).length, all = Object.keys(v as object).length;
      if (nk >= 2 && nk >= 0.6 * all) tables[`${file}.${k}`] = nums;
    }
  }
}
type ShotT = { id: string; from: number; to: number; xfade?: number };
const shots = ((GH?.GH04_SHOTS as ShotT[] | undefined) ?? []).map((s) => [s.id, s.from, s.to, s.xfade ?? 0]);
console.log(JSON.stringify({ FPS, SEG, W, TOTAL, VOICE_END, errors, mods: Object.entries(MODS).filter(([, m]) => m).map(([k]) => k), shots, tables, scalars }));
