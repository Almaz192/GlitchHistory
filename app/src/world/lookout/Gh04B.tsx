// Agent B test composition (GH04): shots 2a-2c and 9a-9b at their absolute frames of the video (render only those).
// The first shot of each group has no crossfade here (in Gh04 it fades in from the previous agent's shot).
import React from "react";
import { Shots } from "../../engine";
import type { Shot } from "../../engine/Stage";
import { shots2 } from "../../videos/lightning/shots2_tower";
import { shots9 } from "../../videos/lightning/shots9_pond";
import { SEG } from "../../videos/lightning/timeline";

export const GH04B_FRAMES = SEG.storm;
const strip = (s: Shot[]) => s.map((x, i) => (i === 0 ? { ...x, xfade: undefined } : x));
const SHOTS = [...strip(shots2()), ...strip(shots9())];
export const Gh04B: React.FC = () => <Shots shots={SHOTS} background="#20242e" />;
