// Remotion settings for the Generations project.
// "angle" lets headless Chrome use the GPU (RTX) for three.js/WebGL on Windows.
import { Config } from "@remotion/cli/config";

Config.setVideoImageFormat("jpeg");
Config.setChromiumOpenGlRenderer("angle");
Config.setOverwriteOutput(true);
