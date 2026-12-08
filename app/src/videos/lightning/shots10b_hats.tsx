// GH04 shot 10b (agent D) "but it hit him seven times." A museum display case: the light straw ranger hat with SEVEN
// scorch holes on a stand under a warm spotlight, the gallery dark around it. A slow push-in; the hat turns very
// slowly on its stand (a turntable) so the holes on every side pass the light; on "seven" the push arrives on the
// crown. No text anywhere.
import type { Shot } from "../../engine/Stage";
import { dolly } from "../../engine/camera";
import { MuseumCase, MUSEUM } from "../../world/station/museum";
import { ST_GRADES, smooth } from "../../world/station/kit";
import { RANGER, SCORCH } from "./cast";
import { SEG, W } from "./timeline";

const F0 = SEG.hats, F1 = SEG.name;
const [HX, HY, HZ] = MUSEUM.hat;

const caseShot: Shot = {
  id: "d10b-hat", from: F0, to: F1, ink: false, xfade: 12, smooth: 12, grade: ST_GRADES.museum, bloom: 0.45,
  cam: [{
    f: F0,
    pos: dolly([0.3, 2.35, 2.45], [0.08, 2.0, 1.25], F0 - 12, F1 + 12),
    look: dolly([HX, HY + 0.02, HZ], [HX, HY + 0.08, HZ], F0 - 12, F1 + 12),
    fov: (f) => 42 - 4 * smooth(F0, F1, f),
  }],
  dof: { blur: (f) => 3 + 3 * smooth(F0, W.finding, f), focus: () => [HX, HY + 0.14, HZ] },
  scene: ({ f }) => (
    <MuseumCase f={f} spec={RANGER} scorch={SCORCH.museum} turn={-1.2 + 1.35 * smooth(F0 - 12, W.finding + 10, f)} />
  ),
};

export function shots10b(): Shot[] { return [caseShot]; }
