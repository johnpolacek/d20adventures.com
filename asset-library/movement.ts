// The practice yard behind the library's Movement tab: what heroes get past without a door, each beside a mark where
// they stand, and the legs they go by, as the rules send them in play (packages/stage/src/beats.ts). A new obstacle
// needs its boxes here, the stops of its way and a view.

import { TRAVELS, vaults } from "@d20/stage/figures/travel"
import type { Figure } from "./types"

type Point = [number, number]
type Solid = { at: [number, number, number]; size: [number, number, number]; material: string; solid?: boolean }
type Way = "climb" | "vault" | "jump" | "swim" | "crawl" | "walk"
/** A point on the way, how high it is where that is not the floor they came by, and how they get to it from the one before, or back. */
type Stop = { at: Point; y?: number; by?: Way; peakY?: number }

export type Obstacle = {
  id: string
  name: string
  note: string
  /** The clips that take a figure past it, the best first. */
  clips: string[]
  stops: Stop[]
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

// A hole in the boards, as wide along x and z as its halves, lined down to its bed.
type Hole = { z: number; x: number; half: number; deep: number }
const POOL: Hole = { z: -4.5, x: 2.3, half: 1.6, deep: 2.3 }
const GAP: Hole = { z: 4.5, x: 0.9, half: 1.6, deep: 1.9 }
const WATER = -0.35
const YARD: Point = [18, 40]
const lining = ({ z, x, half, deep }: Hole): Solid[] => [
  { at: [0, -deep - 0.1, z], size: [x * 2, 0.1, half * 2], material: "panel" },
  ...[-1, 1].flatMap((way): Solid[] => [
    { at: [way * (x + 0.05), -deep, z], size: [0.1, deep - 0.01, half * 2], material: "panel" },
    { at: [0, -deep, z + way * (half + 0.05)], size: [x * 2 + 0.2, deep - 0.01, 0.1], material: "panel" },
  ]),
]
const boards = (holes: Hole[]): Solid[] => {
  const slab = (x0: number, x1: number, z0: number, z1: number): Solid => ({ at: [(x0 + x1) / 2, -0.3, (z0 + z1) / 2], size: [x1 - x0, 0.3, z1 - z0], material: "floor" })
  const [w, d] = [YARD[0] / 2, YARD[1] / 2]
  const ends = [-d, ...holes.flatMap((h) => [h.z - h.half, h.z + h.half]), d]
  return [
    ...holes.map((_, i) => slab(-w, w, ends[i * 2], ends[i * 2 + 1])),
    slab(-w, w, ends[ends.length - 2], d),
    ...holes.flatMap((h) => [slab(-w, -h.x, h.z - h.half, h.z + h.half), slab(h.x, w, h.z - h.half, h.z + h.half)]),
  ]
}

// A tower with a ladder up one face and a rope down the other, over a wall of planks.
const TOWER = { top: 3, half: 1.1, deep: 1.2 }
const RUNG = 0.36
const tower: Solid[] = [
  { at: [0, TOWER.top - 0.14, 0], size: [TOWER.half * 2, 0.14, TOWER.deep * 2], material: "floor" },
  ...[-1, 1].flatMap((x) => [-1, 1].map((z) => upright(x * (TOWER.half - 0.1), z * (TOWER.deep - 0.1), TOWER.top - 0.14, 0.18))),
  { at: [TOWER.half - 0.04, 0, 0], size: [0.06, TOWER.top - 0.14, TOWER.deep * 2], material: "panel" },
]
const ladder: Solid[] = [
  ...[-1, 1].map((way): Solid => ({ at: [-TOWER.half - 0.05, 0, way * 0.24], size: [0.07, TOWER.top, 0.06], material: "timber" })),
  ...Array.from({ length: Math.floor((TOWER.top - 0.1) / RUNG) }, (_, i): Solid => ({ at: [-TOWER.half - 0.05, RUNG * (i + 1) - 0.02, 0], size: [0.04, 0.04, 0.46], material: "timber" })),
]

const STAIR = { rise: 0.17, run: 0.28, steps: 6, half: 0.6, wide: 1.6 }
const LANDING = STAIR.rise * STAIR.steps
// The line up the stairs goes through the middle of every tread.
const FOOT = STAIR.half + STAIR.run * (STAIR.steps - 0.5)
const stairs = (z: number): Solid[] => [
  { at: [0, 0, z], size: [STAIR.half * 2, LANDING, STAIR.wide], material: "floor" },
  ...[-1, 1].flatMap((way) =>
    Array.from({ length: STAIR.steps - 1 }, (_, i): Solid => ({ at: [way * (STAIR.half + STAIR.run * (i + 0.5)), 0, z], size: [STAIR.run, STAIR.rise * (STAIR.steps - 1 - i), STAIR.wide], material: "floor" }))
  ),
]

const CRAWL = { half: 1.4, wide: 0.6, high: 0.75 }
const crawlway = (z: number): Solid[] => [
  { at: [0, CRAWL.high, z], size: [CRAWL.half * 2, 0.12, CRAWL.wide * 2 + 0.1], material: "panel" },
  { at: [0, 0, z - CRAWL.wide], size: [CRAWL.half * 2, CRAWL.high, 0.08], material: "panel" },
  ...[-1, 0, 1].map((x) => upright(x * (CRAWL.half - 0.06), z + CRAWL.wide, CRAWL.high, 0.1)),
]

const over = (z: number, reach: number, by: Way, peakY: number): Stop[] => [{ at: [-1.7, z] }, { at: [-reach, z] }, { at: [reach, z], y: 0, by, peakY }, { at: [1.7, z] }]
export const OBSTACLES: Obstacle[] = [
  {
    id: "window",
    name: "Cabin Window",
    note: "A sill 1.05 m up, as on the riverboat in Covert Cargo.",
    clips: ["Climb Over"],
    stops: over(-9, 0.4, "climb", SILL),
    view: { position: [3.5, 1.75, -6.1], target: [0.25, 1.15, -9], fov: 39 },
    solids: windowWall(-9),
  },
  {
    id: "rail",
    name: "Low Rail",
    note: "An open rail 0.9 m up, with room for the legs to swing.",
    clips: ["Vault", "Climb Over"],
    stops: over(9, 0.5, "vault", RAIL),
    view: { position: [2.9, 1.5, 11.7], target: [0.1, 0.8, 9], fov: 38 },
    solids: openRail(9),
  },
  {
    id: "gap",
    name: "Gap",
    note: "A drop 1.8 m across.",
    clips: ["Jump"],
    stops: [{ at: [-2.5, 4.5] }, { at: [-1.25, 4.5] }, { at: [1.25, 4.5], y: 0, by: "jump" }, { at: [2.5, 4.5] }],
    view: { position: [2.4, 1.9, 9.4], target: [0, 0.6, 4.5], fov: 46 },
    solids: lining(GAP),
  },
  {
    id: "pool",
    name: "Deep Water",
    note: "Too deep to stand in, with an edge to climb out over.",
    clips: ["Swim"],
    stops: [{ at: [-3.5, -4.5] }, { at: [-2.9, -4.5] }, { at: [2.9, -4.5], y: 0, by: "swim" }, { at: [3.5, -4.5] }],
    view: { position: [2.9, 2.2, -0.7], target: [0.1, -0.2, -4.5], fov: 52 },
    solids: lining(POOL),
  },
  {
    id: "stairs",
    name: "Stairs",
    note: "Six steps up, a landing, and six down.",
    clips: ["Walk"],
    stops: [{ at: [-3.4, 13.5] }, { at: [-FOOT, 13.5] }, { at: [STAIR.run / 2 - STAIR.half, 13.5], y: LANDING, by: "walk" }, { at: [STAIR.half - STAIR.run / 2, 13.5], y: LANDING }, { at: [FOOT, 13.5], y: 0, by: "walk" }, { at: [3.4, 13.5] }],
    view: { position: [2.2, 1.9, 18.6], target: [0, 0.8, 13.5], fov: 46 },
    solids: stairs(13.5),
  },
  {
    id: "crawlway",
    name: "Crawlway",
    note: "A passage 0.75 m high, as under the Blackthorn catacombs.",
    clips: ["Crawl"],
    stops: [{ at: [-3, -13.5] }, { at: [-2.3, -13.5] }, { at: [2.3, -13.5], y: 0, by: "crawl" }, { at: [3, -13.5] }],
    view: { position: [1.9, 1.3, -10.2], target: [0.1, 0.35, -13.5], fov: 58 },
    solids: crawlway(-13.5),
  },
  {
    id: "ladder",
    name: "Ladder",
    note: "Three metres up, over the top, and back down.",
    clips: ["Climb Ladder"],
    stops: [{ at: [-2.9, 0] }, { at: [-1.6, 0] }, { at: [-0.3, 0], y: TOWER.top, by: "climb" }],
    view: { position: [-5, 2.7, 5.4], target: [-0.9, 2.3, 0], fov: 48 },
    solids: [...tower, ...ladder],
  },
  {
    id: "rope",
    name: "Rope",
    note: "Three metres up a wall, as at the Blackthorn balcony.",
    clips: ["Climb Rope"],
    stops: [{ at: [2.9, 0] }, { at: [1.6, 0] }, { at: [0.3, 0], y: TOWER.top, by: "climb" }],
    view: { position: [5, 2.7, 5.4], target: [0.9, 2.3, 0], fov: 48 },
    solids: [],
  },
]

export type Leg = { to: Point; y?: number; traversal?: { method: string; animation: string; peakY?: number } }

/** Where they start on one side of it, and the legs that take them to the other. */
export function crossingOver({ stops }: Obstacle, side: 1 | -1): { start: Point; y?: number; legs: Leg[] } {
  const way = side === 1 ? stops : stops.toReversed()
  return {
    start: way[0].at,
    y: way[0].y,
    legs: way.slice(1).map(({ at, y }, i) => {
      // How they go between two stops is written at the later of them.
      const { by, peakY } = side === 1 ? way[i + 1] : way[i]
      return { to: at, ...(by ? { y: y ?? 0, traversal: { method: by, animation: by, peakY } } : y === undefined ? {} : { y }) }
    }),
  }
}

/** The clip of their own a hero gets past it with, if they have one. */
export const ownClip = ({ clips }: Obstacle, hero: { id: string; height: number }) =>
  clips.find((c) => c === "Walk" || (TRAVELS.has(hero.id) && (c !== "Vault" || vaults(hero.id, hero.height))))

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
    sun: { direction: [0.22, 0.66, 0.72], color: "#ffe2bd", intensity: 4.2, distance: 60, shadow: { left: -19, right: 19, top: 19, bottom: -19, near: 10, far: 120, size: 2048 } },
    hemisphere: { sky: "#b9c6dc", ground: "#6b5846", intensity: 1.7 },
    sky: { horizon: "#3a3029", mid: "#241e1a", zenith: "#15110e", gain: 0.6, clouds: 0 },
    fog: { density: 0.02, color: "#1a1512", start: 9 },
    fill: { color: "#fff0dc", intensity: 5, distance: 11 },
    environment: 0.7,
    exposure: 1.3,
    grade: "neutral",
    wind: 0,
  },
  camera: { near: 0.05, far: 200, min: [-9, 0.15, -20], max: [9, 7, 20], maxDistance: 9 },
  shots: Object.fromEntries(OBSTACLES.map((o) => [o.id, o.view])),
  traversal: {
    links: [{ id: "rope", label: "the rope", kind: "rope", from: { x: 1.6, z: 0, y: 0 }, to: { x: 0.3, z: 0, y: TOWER.top }, methods: ["climb"] }],
  },
  materials: {
    floor: { ...painted("floor-worn", "#a8a49c", [0.24, 3.2], [0.6, 1.8]), nails: 0.5 },
    panel: painted("boards-weathered", "#b8a68e", [0.2, 40], [0.5, 1.6]),
    timber: painted("timber-hold", "#a49a90", [0, 40], [0.7, 2.2]),
    water: { type: "water", color: "#12343a", reflect: 0.6, ripple: 0.35, flow: [1, 0], glint: 0.2 },
    rope: { type: "plain", color: "#8d7650", roughness: 0.95 },
  },
  objects: [
    ...boards([POOL, GAP]).map((s, i) => ({ type: "box", id: `floor-${i}`, ...s })),
    { type: "box", id: "water", at: [0, WATER - 0.02, POOL.z], size: [POOL.x * 2, 0.02, POOL.half * 2], material: "water" },
    // Made fast to a post on the tower, over the edge and down to the boards.
    { type: "box", id: "post", at: [0.35, TOWER.top, 0.75], size: [0.14, 0.7, 0.14], material: "timber" },
    {
      type: "sweep",
      id: "rope-line",
      at: [0, 0, 0],
      material: "rope",
      curveSteps: 32,
      stations: [[0.42, TOWER.top + 0.35, 0.68], [0.9, TOWER.top + 0.1, 0.12], [TOWER.half + 0.02, TOWER.top + 0.03, 0], [TOWER.half + 0.08, TOWER.top - 0.3, 0], [TOWER.half + 0.08, 1.5, 0], [TOWER.half + 0.08, 0.05, 0]].map((at) => ({ at, r: 0.022 })),
    },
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
