// Part-C-only bundle entry for stills (npx remotion bundle src/videos/monalisa/shotsC_entry.tsx): registers just the
// GhMonaC test composition, so other parts being reworked at the same time cannot break part-C stills.
import React from "react";
import { Composition, registerRoot } from "remotion";
import { GhMonaC, GH_MONA_C_FRAMES } from "./shotsC";

const RootC: React.FC = () => <Composition id="GhMonaC" component={GhMonaC} durationInFrames={GH_MONA_C_FRAMES} fps={30} width={1080} height={1920} />;
registerRoot(RootC);
