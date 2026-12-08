// Cast3D: toy-like 3D people for Glitch History (big round single-colour heads, painted analytic faces, simple rig).
export { Person, Rifle, RIFLE, rifleMatrix, autoBlink, personRig, personPoint, headWorld, eyeWorld } from "./Person";
export type { PersonProps, RifleMode } from "./Person";
export { POSES, POSE_NAMES, WALK, SIT_LOG_SEAT, DIM, poseRig, stackRig, fk, solveArm, blendInto } from "./rig";
export type { PoseName, PoseDef, PoseInput, PoseLayer, Mask, IK, Bone, V3 } from "./rig";
export { EXPRS, EXPR_NAMES, FACE0, faceOf } from "./face";
export type { Face, ExprName, ExprInput, FaceIdentity } from "./face";
export { HERO, HERO_OLD, OFFICER, OFFICER_OLD, TRAVELER, COMPANIONS, VILLAGERS, CAST } from "./cast";
export type { PersonSpec, HatKind } from "./spec";
export { mixHex, tone, shade, faded } from "./spec";
// video 04: hat on its own, head-centre matrix (attach world-space effects to a head), scorch mark sites
export { CampaignHat } from "./CampaignHat";
export type { CampaignHatProps } from "./CampaignHat";
export { headCentreMatrix } from "./Person";
export { scorchSites, SCORCH_MAX } from "./hatFx";
