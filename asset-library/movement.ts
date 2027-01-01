// The practice yard behind the library's Movement tab: what heroes get past without a door, each beside a mark where
// they stand, and the legs they go by, as the rules send them in play (packages/stage/src/beats.ts). A new obstacle
// needs its boxes here, its legs and a view.

import type { Crossing } from "@d20/stage/figures/crossings"
import type { Figure } from "./types"

type Point = [number, number]
type Solid = { at: [number, number, number]; size: [number, number, number]; material: string; solid?: boolean }

export type Obstacle = {
  id: string
  name: string
  note: string
  /** Where it stands along the yard. They cross it along x, at nought. */
  z: number
  /** The top of what they go over, in metres, and how far from it they set off and land. */
  top: number
  reach: number
  method: "climb" | "vault"
  view: { position: [number, number, number]; target: [number, number, number]; fov: number }
  solids: Solid[]
}

const upright = (x: number, z: number, height: number, thick = 0.12): Solid => ({ at: [x, 0, z], size: [thick, height, thick], material: "timber" })
// As wide and as high as the windows of Covert Cargo's tug (packages/stage/src/builders/river.ts).
const SILL = 1.05
const WIDE = 0.62 + 0.2
const LINTEL = SILL + 1.2
const WALL = { thick: 0.12, half: 2, high: 2.7 }
const RAIL = 0.9

const windowWall = (z: number): Solid[] => {
  const side = WALL.half - WIDE / 2
  const beside = (way: 1 | -1): Solid => ({ at: [0, 0, z + way * (WIDE / 2 + side / 2)], size: [WALL.thick, WALL.high, side], material: "panel", solid: true })
  return [
    beside(1),
    beside(-1),
    { at: [0, 0, z], size: [WALL.thick, SILL - 0.05, WIDE], material: "panel" },
    { at: [0, SILL - 0.05, z], size: [WALL.thick + 0.1, 0.05, WIDE + 0.12], material: "timber" },
    { at: [0, LINTEL, z], size: [WALL.thick, WALL.high - LINTEL, WIDE], material: "panel" },
    { at: [0, LINTEL - 0.04, z], size: [WALL.thick + 0.06, 0.1, WIDE + 0.2], material: "timber" },
    ...[-1, 1].flatMap((way) => [
      { at: [0, SILL, z + way * (WIDE / 2 + 0.04)], size: [WALL.thick + 0.06, 1.2, 0.08], material: "timber" } as Solid,
      upright(0, z + way * WALL.half, WALL.high, 0.18),
    ]),
    { at: [0, WALL.high, z], size: [0.2, 0.12, WALL.half * 2 + 0.3], material: "timber" },
  ]
}
const openRail = (z: number): Solid[] => [
  { at: [0, RAIL - 0.07, z], size: [0.1, 0.07, 4], material: "timber" },
  { at: [0, 0.42, z], size: [0.05, 0.06, 4], material: "timber" },
  ...[-2, -1, 1, 2].map((along) => upright(0, z + along, RAIL - 0.07, 0.09)),
]

export const OBSTACLES: Obstacle[] = [
  {
    id: "window",
    name: "Cabin Window",
    note: "A sill 1.05 m up, as on the riverboat in Covert Cargo.",
    z: -9,
    top: SILL,
    reach: 0.4,
    method: "climb",
    view: { position: [3.5, 1.75, -6.1], target: [0.25, 1.15, -9], fov: 39 },
    solids: windowWall(-9),
  },
  {
    id: "rail",
    name: "Low Rail",
    note: "An open rail 0.9 m up, with room for the legs to swing.",
    z: 9,
    top: RAIL,
    reach: 0.5,
    method: "vault",
    view: { position: [2.9, 1.5, 11.7], target: [0.1, 0.8, 9], fov: 38 },
    solids: openRail(9),
  },
]
// How far back from it they wait.
const WAIT = 1.7

export type Leg = { to: Point; y?: number; traversal?: { method: string; animation: string; peakY: number } }

/** Where they start on one side of it, and the legs that take them to the other. */
export function crossingOver({ z, top, reach, method }: Obstacle, side: 1 | -1): { start: Point; legs: Leg[] } {
  return {
    start: [-side * WAIT, z],
    legs: [{ to: [-side * reach, z] }, { to: [side * reach, z], y: 0, traversal: { method, animation: method, peakY: top } }, { to: [side * WAIT, z] }],
  }
}

/** The clip of their own a hero could cross it with, by the clips their figure carries. */
export const ownClip = (obstacle: Obstacle, clips: readonly string[] = []): Crossing | undefined =>
  (obstacle.method === "vault" ? (["Vault", "Climb Over"] as const) : (["Climb Over"] as const)).find((c) => clips.includes(c))

const painted = (map: string, tint: string, plank: Point, size: Point) => ({ type: "painted", map: `/stage/textures/${map}.jpg`, tint, plank, size, relief: 0.1, grime: 0.9, variance: 0.3 })

/** The yard itself: boards under everything, a soft sky and no more, so the eye stays on the hero. */
export const yard = () => ({
  format: "d20.stage.set",
  version: 1,
  id: "movement-yard",
  settingId: "asset-library",
  locationId: "movement-yard",
  title: "The Movement Yard",
  seed: 7,
  atmosphere: {
    sun: { direction: [0.62, 0.66, 0.42], color: "#ffe2bd", intensity: 4.2, distance: 60, shadow: { left: -15, right: 15, top: 15, bottom: -15, near: 10, far: 120, size: 2048 } },
    hemisphere: { sky: "#b9c6dc", ground: "#6b5846", intensity: 1.7 },
    sky: { horizon: "#3a3029", mid: "#241e1a", zenith: "#15110e", gain: 0.6, clouds: 0 },
    fog: { density: 0.02, color: "#1a1512", start: 9 },
    fill: { color: "#fff0dc", intensity: 5, distance: 11 },
    environment: 0.7,
    exposure: 1.3,
    grade: "neutral",
    wind: 0,
  },
  camera: { near: 0.05, far: 200, min: [-9, 0.15, -17], max: [9, 7, 17], maxDistance: 9 },
  shots: Object.fromEntries(OBSTACLES.map((o) => [o.id, o.view])),
  materials: {
    floor: { ...painted("floor-worn", "#a8a49c", [0.24, 3.2], [0.6, 1.8]), nails: 0.5 },
    panel: painted("boards-weathered", "#b8a68e", [0.2, 40], [0.5, 1.6]),
    timber: painted("timber-hold", "#a49a90", [0, 40], [0.7, 2.2]),
  },
  objects: [
    { type: "box", id: "floor", at: [0, -0.3, 0], size: [18, 0.3, 34], material: "floor" },
    ...OBSTACLES.flatMap((o) => o.solids.map((s, i) => ({ type: "box", id: `${o.id}-${i}`, ...s }))),
  ],
})

/** One hero in the yard. `folder` is where the figure's files are. */
export const standing = (hero: { id: string; name: string; role: string; height: number }, figure: Pick<Figure, "front" | "motion">, folder: string, at: Point) => ({
  format: "d20.stage.staging",
  version: 1,
  id: "asset-library/movement",
  set: "asset-library/movement-yard",
  cast: [{ ...hero, art: { front: `${folder}/${figure.front}` }, figure: { ...figure.motion, model: `${folder}/lod1.glb` }, at, facing: 90 }],
  shots: {},
})
