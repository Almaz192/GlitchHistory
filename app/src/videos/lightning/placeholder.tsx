// Glitch History 04: a stand-in shot for a part of the edit whose shots file is not built yet (flat colour + a label).
import React from "react";
import { AbsoluteFill } from "remotion";
import type { Shot } from "../../engine/Stage";
import { LookRig } from "../../engine/rig";
import { HAND } from "../../engine/fonts";

export function placeholderShot(id: string, from: number, to: number, label: string, bg = "#26303f"): Shot {
  return {
    id, from, to, look: "day", bloom: 0,
    cam: [{ f: from, pos: [0, 1, 5], look: [0, 1, 0], fov: 40 }],
    scene: () => <LookRig look="day" bg={bg} />,
    overlay: () => (
      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", padding: 80 }}>
        <div style={{ fontFamily: HAND, fontSize: 60, color: "#f3e5c8", textAlign: "center", lineHeight: 1.2 }}>{label}</div>
      </AbsoluteFill>
    ),
  };
}
