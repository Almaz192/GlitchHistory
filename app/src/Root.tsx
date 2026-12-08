// Glitch History: all compositions. Each video / test adds ONE import line and ONE <Composition> line here.
import React from "react";
import { Composition } from "remotion";
import { GhWorld, GH_WORLD_FRAMES } from "./world/GhWorld";
import { GhCast, GH_CAST_FRAMES } from "./cast3d/GhCast";
import { GhOnoda12, GH_ONODA12_FRAMES } from "./videos/onoda/shots12";
import { GhOnoda5, GH_ONODA5_FRAMES } from "./videos/onoda/shots5";
import { GhOnoda34, GH_ONODA34_FRAMES } from "./videos/onoda/shots34";
import { Gh01, Gh01Captions, GH01_FRAMES } from "./videos/onoda/Gh01";
import { GhLouvre, GH_LOUVRE_FRAMES } from "./world/louvre/GhLouvre";
import { GhMonaCast, GH_MONA_CAST_FRAMES } from "./cast3d/GhMonaCast";
import { GhJourney, GH_JOURNEY_FRAMES } from "./world/journey/GhJourney";
import { GhMonaB, GH_MONA_B_FRAMES } from "./videos/monalisa/shotsB";
import { GhMonaC, GH_MONA_C_FRAMES } from "./videos/monalisa/shotsC";
import { GhMonaA, GH_MONA_A_FRAMES } from "./videos/monalisa/shotsA";
import { Gh02, Gh02Captions, GH02_FRAMES } from "./videos/monalisa/Gh02";
import { Gh03, Gh03Captions, GH03_FRAMES } from "./videos/yamaguchi/Gh03";
import { Gh04Face, GH04_FACE_FRAMES } from "./videos/lightning/faceTest";
import { Gh04D, GH04_D_FRAMES } from "./videos/lightning/testD";
import { Gh04A, GH04A_FRAMES } from "./videos/lightning/gh04A";
import { Gh04B, GH04B_FRAMES } from "./world/lookout/Gh04B";
import { Gh04C, GH04C_FRAMES } from "./videos/lightning/shots6_chase";
import { Gh04, Gh04Captions, GH04_FRAMES } from "./videos/lightning/Gh04";

export const RemotionRoot: React.FC = () => (
  <>
    <Composition id="Empty" component={() => null} durationInFrames={1} fps={30} width={1080} height={1920} />
    <Composition id="Gh04A" component={Gh04A} durationInFrames={GH04A_FRAMES} fps={30} width={1080} height={1920} />
    <Composition id="Gh04B" component={Gh04B} durationInFrames={GH04B_FRAMES} fps={30} width={1080} height={1920} />
    <Composition id="Gh04C" component={Gh04C} durationInFrames={GH04C_FRAMES} fps={30} width={1080} height={1920} />
    <Composition id="Gh04D" component={Gh04D} durationInFrames={GH04_D_FRAMES} fps={30} width={1080} height={1920} />
    <Composition id="Gh04Face" component={Gh04Face} durationInFrames={GH04_FACE_FRAMES} fps={30} width={1080} height={1920} />
    <Composition id="GhWorld" component={GhWorld} durationInFrames={GH_WORLD_FRAMES} fps={30} width={1080} height={1920} />
    <Composition id="GhCast" component={GhCast} durationInFrames={GH_CAST_FRAMES} fps={30} width={1080} height={1920} />
    <Composition id="GhOnoda12" component={GhOnoda12} durationInFrames={GH_ONODA12_FRAMES} fps={30} width={1080} height={1920} />
    <Composition id="GhOnoda5" component={GhOnoda5} durationInFrames={GH_ONODA5_FRAMES} fps={30} width={1080} height={1920} />
    <Composition id="GhOnoda34" component={GhOnoda34} durationInFrames={GH_ONODA34_FRAMES} fps={30} width={1080} height={1920} />
    <Composition id="Gh01" component={Gh01} durationInFrames={GH01_FRAMES} fps={30} width={1080} height={1920} defaultProps={{ captions: false, voice: true }} />
    <Composition id="Gh01Captions" component={Gh01Captions} durationInFrames={GH01_FRAMES} fps={30} width={1080} height={1920} />
    <Composition id="GhLouvre" component={GhLouvre} durationInFrames={GH_LOUVRE_FRAMES} fps={30} width={1080} height={1920} />
    <Composition id="GhMonaCast" component={GhMonaCast} durationInFrames={GH_MONA_CAST_FRAMES} fps={30} width={1080} height={1920} />
    <Composition id="GhJourney" component={GhJourney} durationInFrames={GH_JOURNEY_FRAMES} fps={30} width={1080} height={1920} />
    <Composition id="GhMonaB" component={GhMonaB} durationInFrames={GH_MONA_B_FRAMES} fps={30} width={1080} height={1920} />
    <Composition id="GhMonaC" component={GhMonaC} durationInFrames={GH_MONA_C_FRAMES} fps={30} width={1080} height={1920} />
    <Composition id="GhMonaA" component={GhMonaA} durationInFrames={GH_MONA_A_FRAMES} fps={30} width={1080} height={1920} />
    <Composition id="Gh02" component={Gh02} durationInFrames={GH02_FRAMES} fps={30} width={1080} height={1920} defaultProps={{ captions: false, voice: true }} />
    <Composition id="Gh02Captions" component={Gh02Captions} durationInFrames={GH02_FRAMES} fps={30} width={1080} height={1920} />
    <Composition id="Gh03" component={Gh03} durationInFrames={GH03_FRAMES} fps={30} width={1080} height={1920} defaultProps={{ captions: false, voice: true }} />
    <Composition id="Gh03Captions" component={Gh03Captions} durationInFrames={GH03_FRAMES} fps={30} width={1080} height={1920} />
    <Composition id="Gh04" component={Gh04} durationInFrames={GH04_FRAMES} fps={30} width={1080} height={1920} defaultProps={{ captions: false, voice: true }} />
    <Composition id="Gh04Captions" component={Gh04Captions} durationInFrames={GH04_FRAMES} fps={30} width={1080} height={1920} />
  </>
);
