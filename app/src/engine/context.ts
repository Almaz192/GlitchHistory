// What every in-world component of a shot can read: the frame, the camera of this frame, the output height and the look.
import { createContext, useContext } from "react";
import type { CamState } from "./camera";
import type { LookName } from "./looks";

export type StageInfo = {
  f: number;        // absolute frame of the video
  lf: number;       // frame inside the shot (f - shot.from)
  cam: CamState;    // camera of this frame (after kicks)
  cam0: CamState;   // camera at the shot's first frame (light rigs freeze the sun relative to it)
  pxH: number;      // drawing-buffer height in px (1920 normal, 960 for half-size stills, 2560 for the 2K final)
  look: LookName;
  shotId: string;
};
export const StageCtx = createContext<StageInfo | null>(null);
export const useStage = (): StageInfo => {
  const s = useContext(StageCtx);
  if (!s) throw new Error("engine: in-world components must be inside a <Stage> shot");
  return s;
};
