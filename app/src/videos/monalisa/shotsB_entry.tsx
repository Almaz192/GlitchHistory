// Part-B-only bundle entry (owner: the shotsB agent) for stills while the other parts are being built:
//   npx remotion bundle src/videos/monalisa/shotsB_entry.tsx --out-dir $STUDIO_TMP/monaB-bundle
// The real video uses src/index.ts -> Root.tsx (GhMonaB is registered there too).
import React from "react";
import { Composition, registerRoot } from "remotion";
import { GhMonaB, GH_MONA_B_FRAMES } from "./shotsB";

const Root: React.FC = () => (
  <Composition id="GhMonaB" component={GhMonaB} durationInFrames={GH_MONA_B_FRAMES} fps={30} width={1080} height={1920} />
);
registerRoot(Root);
