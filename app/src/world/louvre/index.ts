// Louvre worlds for video 02 "The Theft That Made the Mona Lisa Famous" (owner: the world agent).
// Places share one world: Salon Carré (floor y = 7) -> back stairs -> passage -> side door -> Paris street (y = 0)
// -> rooftops -> attic (ATTIC); the 2025 night gallery is separate (NIGHT.origin). Test composition: GhLouvre.
export { SalonCarre, SALON, QUEUE_PATH, queueSlots, crowdSlots, eraOfYear } from "./salon";
export type { SalonProps } from "./salon";
export { BackStairs, STAIRS, stairPath } from "./stairs";
export type { StairsProps } from "./stairs";
export { ParisStreet, STREET, exitPath } from "./street";
export type { ParisStreetProps } from "./street";
export { ParisRoofs, ATTIC, Trunk } from "./roofs";
export type { RoofsProps, TrunkProps } from "./roofs";
export { NightGallery, NIGHT } from "./night";
export type { NightGalleryProps } from "./night";
export { MonaLisa, MONA_W, MONA_H, HOOKS, Hang, Plaque, useMonaTex } from "./paintings";
export type { MonaLisaProps, Hung } from "./paintings";
export { Poster, MorrisColumn } from "./posters";
export type { PosterProps, PosterKind } from "./posters";
export { HorseCart, OldCar } from "./vehicles";
export { PhoneGlow } from "./props";
export { seasonMood, seasonAmounts, PARIS_MORNING, PARIS_DUSK, PlaneTrees, FallenLeaves, Snowfall } from "./seasons";
export { LvLights, LV_GRADES, lvGrade } from "./lights";
export type { LvGradeName, LvLightsProps } from "./lights";
export { Shafts, Dust } from "./air";
export { pathCam, salonCrane, salonToDoor, exitFollow, exitU, streetToAttic, trunkHold, morrisArc, eraPush, hooksPush, nightDolly } from "./paths";
export type { PathKey } from "./paths";
