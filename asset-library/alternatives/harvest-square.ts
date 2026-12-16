import type { Look } from "../looks"

const stone = "/stage/textures/market-setts"
const lime = "/stage/textures/plaster-lime"
const plaster = {
  type: "image" as const,
  map: `${lime}.jpg`,
  normal: `${lime}-normal.jpg`,
  aoMap: `${lime}-arm.jpg`,
  roughnessMap: `${lime}-arm.jpg`,
  roughness: 1,
  antiTile: true,
  relief: 0.74,
}

// The same afternoon on either side of the quarrel. Keep the sun and lift
// the shaded fronts with light reflected from the street.
type SquareDress = Pick<Look, "materials" | "atmosphere" | "edit" | "join" | "buildId" | "harvestSquare">
export function harvestSquare(base: SquareDress): SquareDress {
  return {
    ...base,
    buildId: "codex-6",
    atmosphere: {
      ...base.atmosphere,
      hemisphere: { sky: "#bfd6ed", ground: "#b89370", intensity: 0.68 },
    },
    harvestSquare: {
      tentGold: { type: "cloth", map: "/stage/textures/sail-canvas.jpg", color: "#fff8ec", tatters: [0, 0], amp: 0.07 },
      tentBlack: { type: "cloth", map: "/stage/textures/sail-canvas.jpg", color: "#94745b", tatters: [0, 0], amp: 0.04 },
      ground: {
        type: "image",
        footstep: "stone",
        map: `${stone}.jpg`,
        normal: `${stone}-normal.jpg`,
        // The scan has roughness in green but no occlusion in red.
        roughnessMap: `${stone}-arm.jpg`,
        size: [2.45, 2.45],
        tint: "#b9aca1",
        relief: 0.94,
        roughness: 0.86,
        antiTile: 0.94,
      },
      plaster: { ...plaster, size: [4.7, 4.7], tint: "#fff3df" },
      plasterB: { ...plaster, size: [3.8, 3.8], tint: "#edcfad" },
      karimTable: {
        type: "painted",
        map: "/stage/textures/boards-weathered.jpg",
        size: [0.35, 1.5],
        tint: "#a6805e",
        plank: [0, 40],
        wear: 0.65,
        relief: 0.045,
        grime: 0.58,
      },
    },
  }
}
