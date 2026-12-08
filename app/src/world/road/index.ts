// GH04 mountain road (agent C): world, truck, can, poses, moods. See layout.ts for the road coordinates.
export * from "./layout";
export * from "./moods";
export { RoadWorld } from "./RoadWorld";
export type { RoadWorldProps } from "./RoadWorld";
export { Truck, TRUCK, Placed, truckToWorld } from "./truck";
export type { TruckProps } from "./truck";
export { WaterCan, Pour, Slosh, CAN, SPOUT } from "./can";
export { RPOSE, liftCan, touchHair, stepDown, relieved, cower, crawl, kneelReach, kneelPour, kneelRelief, standPour, pourBent, patCan, sitWheel, sitPour, kneelReachR, rim } from "./poses";
export { Ranger, truckOnRoad, integrate, TW, camRoad, CabFill } from "./stage";
export type { TruckPose } from "./stage";
export { crownTop } from "./oak";
export { Sky69, CabRain, flashOf } from "./weather";
export type { Strike } from "./weather";
