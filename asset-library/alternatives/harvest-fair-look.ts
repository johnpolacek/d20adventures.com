// Opus 5.6's Gates of Kordavos, Harvest Square and clan conflict as looks: their materials, light, sky and shots. One place
// on either side of the gate's doors, so they change together. Nothing here loads the renderer. Shapes: harvest-fair.ts and
// gates-fair.ts. How the surfaces are finished: harvest-fair-surfaces.ts.
import type { MaterialSpec } from "@d20/stage/spec/set"
import type { Look } from "../looks"

const GATES = "realm-of-myr/kordavos-south-gate"
const SQUARE = "realm-of-myr/kordavos-harvest-square"
const CONFLICT = `${SQUARE}-conflict`

export const FAIR_FILES = {
  ids: "/stage/textures/fair-cobbles-ids.webp",
  straw: "/stage/textures/fair-straw.webp",
  cloth: "/stage/textures/fair-canvas.webp",
  wall: "/stage/textures/fair-wall.webp",
  brick: "/stage/textures/fair-brick.webp",
  brickRelief: "/stage/textures/fair-brick-relief.webp",
  sky: "/stage/textures/fair-sky.webp",
  stain: "/stage/textures/fair-stain.webp",
  valance: "/stage/textures/fair-valance.webp",
  curtain: "/stage/textures/fair-curtain.webp",
  linen: "/stage/textures/fair-linen.webp",
  crumple: "/stage/textures/fair-crumple.webp",
  grass: "/stage/textures/fair-grass.webp",
}

const file = (name: string) => `/stage/textures/fair-${name}.webp`
const image = (name: string, more: Partial<Extract<MaterialSpec, { type: "image" }>> = {}): MaterialSpec => ({
  type: "image", map: file(name), normal: file(`${name}-relief`), relief: 1, roughness: 0.86, shade: true, ...more,
})
// Pieces from the shared builders, whose boards are drawn along their grain and not cut one by one.
const boards = (tint: string, plank: [number, number], seed: number): MaterialSpec => ({ type: "painted", map: file("oak"), size: [0.9, 1.8], tint, plank, seed, relief: 0.05, variance: 0.5, grime: 0.6, roughness: 0.86 })
const small = (roughness: number, metalness = 0): MaterialSpec => image("plaster", { size: [0.6, 0.6], relief: 0.35, roughness, metalness })

export const FAIR_MATERIALS: Record<string, MaterialSpec> = {
  ground: { type: "image", map: file("cobbles"), normal: file("cobbles-relief"), relief: 1, roughness: 0.8, footstep: "stone" },
  // The town beyond keeps the set's own shapes, with its walls less streaked and its roofs the brown of the near ones.
  plaster: { type: "masonry", a: "#a98f70", b: "#b89d7c", c: "#94816c", block: [5.5, 4.4], joint: 0.14, mortar: "#4a3a2d", relief: 0.03, grime: 0.3 },
  plasterB: { type: "masonry", a: "#a0845f", b: "#ab8d68", c: "#8c7a64", block: [4.6, 3.8], joint: 0.14, mortar: "#4a3a2d", relief: 0.03, grime: 0.3 },
  // The South Gate's rolling doors, their beam, chains and windlasses: the gate's own parts, in this build's oak and iron.
  door: image("oak", { size: [3.1, 3.1], relief: 1.4, roughness: 0.86, tint: "#8a6a4c" }),
  timber: image("oak", { size: [2.4, 2.4], relief: 1.2, roughness: 0.86, tint: "#44342a" }),
  iron: { type: "metal", color: "#2f2d2b", roughness: 0.5, metalness: 0.4 },
  // Nail heads rubbed bright, or they would be lost on the straps.
  nail: { type: "metal", color: "#8a8279", roughness: 0.45, metalness: 0.3 },
  // The gate's walls and towers, and what stands outside it: the same on both sides of the doors.
  stone: image("castle", { size: [1, 1], relief: 1.3, roughness: 0.92 }),
  stoneRed: image("brick", { size: [1, 1], relief: 1.2, roughness: 0.92 }),
  trim: image("castle", { size: [1, 1], relief: 1, roughness: 0.9 }),
  trimB: image("castle", { size: [1, 1], relief: 1, roughness: 0.9 }),
  dark: image("castle", { size: [1, 1], relief: 1.3, roughness: 0.94 }),
  carve: image("stone", { size: [3, 3], relief: 0.8, roughness: 0.9 }),
  earth: { type: "image", map: file("earth"), normal: file("earth-relief"), relief: 1, roughness: 0.95, footstep: "earth" },
  paving: { type: "image", map: file("cobbles"), normal: file("cobbles-relief"), relief: 1, roughness: 0.8, footstep: "stone" },
  wood: boards("#c2a07e", [0.3, 3.2], 3.1),
  table: boards("#bf9870", [0.24, 1.9], 11.2),
  crate: boards("#c9a67c", [0.2, 1.2], 2.6),
  crateDark: boards("#8a6c54", [0, 40], 8.8),
  barrel: boards("#a07c58", [0.105, 1.4], 4.4),
  pole: boards("#b0906f", [0, 60], 5.7),
  chest: boards("#8a6446", [0.11, 0.9], 23.4),
  wagonWood: boards("#cfab80", [0.22, 2.4], 9.3),
  ...Object.fromEntries(Object.entries({ tentRed: "#8c3f2a", tentRust: "#a05a38", tentWine: "#6b2f33", tentTeal: "#4b5626", tentOchre: "#b08a46", tentOrange: "#a05a38", tentGreen: "#4b5626", tentCream: "#c4a67c", clothDrab: "#8a765a", wagonCanvas: "#d8cbb0" })
    .map(([name, color]) => [name, { type: "cloth", color, ...(name === "wagonCanvas" ? { canvas: false, amp: 0.03 } : { canvas: true, tatters: [4, 0.1], amp: name === "clothDrab" ? 0.12 : 0.2 }) }])) as Record<string, MaterialSpec>,
  roofFar: { type: "masonry", a: "#6e5239", b: "#7d5f41", c: "#5f5640", block: [0.6, 0.4], relief: 0.02, grime: 0.4 },
  fairPlaster: image("limewash", { roughness: 0.93 }),
  fairTimber: image("oak", { relief: 1.6, roughness: 0.84, tint: "#4a3d33" }),
  fairTimberWarm: image("oak", { relief: 1.2, roughness: 0.8, tint: "#7a5f49" }),
  fairLog: image("oak", { relief: 1, roughness: 0.78 }),
  fairBoards: image("oak", { relief: 1.2, roughness: 0.8 }),
  fairTiles: image("tiles", { relief: 1, roughness: 0.88 }),
  fairFarTiles: image("tiles", { size: [3.4, 3.4], relief: 1, roughness: 0.9 }),
  fairStone: image("stone", { size: [2, 2], roughness: 0.92 }),
  fairAshlar: image("stone", { size: [3, 3], relief: 1.2, roughness: 0.92 }),
  fairSlate: image("stone", { size: [3, 3], relief: 0.8, tint: "#8d9095", roughness: 0.85 }),
  fairBrick: image("brick", { size: [2, 2], roughness: 0.9 }),
  fairGlass: image("plaster", { size: [1, 1], relief: 0, roughness: 0.16 }),
  fairCanvas: image("plaster", { relief: 0.2, roughness: 0.94, double: true }),
  fairValance: image("plaster", { relief: 0.2, roughness: 0.95, double: true }),
  fairCurtain: image("plaster", { relief: 0.2, roughness: 0.97, double: true }),
  fairDrape: image("plaster", { relief: 0.2, roughness: 0.96, double: true }),
  fairFlag: image("plaster", { relief: 0.2, roughness: 0.92, double: true }),
  fairBanner: { type: "image", map: file("banners"), roughness: 0.92, double: true, shade: true },
  fairVelvet: small(0.95),
  fairRug: small(0.95),
  fairWicker: { ...small(0.85), double: true } as MaterialSpec,
  fairPot: small(0.62),
  fairProduce: small(0.52),
  fairRope: small(0.95),
  fairStraw: { ...small(0.8), double: true } as MaterialSpec,
  fairGold: { ...small(0.3, 0.7), double: true } as MaterialSpec,
  fairBrass: { ...small(0.34, 1), tint: "#c79a4a", double: true } as MaterialSpec,
  fairPewter: { ...small(0.42, 1), tint: "#a9a7a0", double: true } as MaterialSpec,
  fairGem: small(0.08),
  fairIron: { ...small(0.6, 0.8), tint: "#2c2927", double: true } as MaterialSpec,
  fairVoid: { type: "plain", color: "#0c0a09", roughness: 1 },
  fairLight: { type: "plain", color: "#2a1c10", roughness: 0.4, emissive: "#ffb45e", emissiveIntensity: 1.6 },
}

// The watchhouse desk (packages/stage/src/builders/cell.ts) as it stands outdoors at the Gates: its oak greyed by weather and
// its paper and brass held down for the sun, where the cell has them lit by one lamp.
const texture = (map: string, size: [number, number], tint: string, roughness: number, more: Record<string, unknown> = {}) =>
  ({ type: "image", map: `/stage/textures/${map}.webp`, size, tint, roughness, shade: true, ...more }) as MaterialSpec
const relief = (map: string, k: number) => ({ normal: `/stage/textures/${map}-normal.webp`, relief: k })
const DESK_MATERIALS: Record<string, MaterialSpec> = {
  cellTop: texture("serpent-oak", [0.42, 1.25], "#b6bcbe", 0.84, relief("serpent-oak", 1.8)),
  cellIron: texture("cell-iron", [0.5, 0.5], "#7d7672", 0.55, { floor: false, metalness: 0.35, ...relief("cell-iron", 0.9) }),
  cellBrass: texture("cell-brass", [0.45, 0.45], "#c9d2ae", 0.46, { floor: false, metalness: 0.4, ...relief("cell-brass", 0.4) }),
  cellCoin: texture("cell-brass", [0.45, 0.45], "#ffe0a0", 0.34, { floor: false, metalness: 0.6 }),
  cellInk: { type: "plain", color: "#4a3626", roughness: 0.8 },
  cellRule: { type: "plain", color: "#7d6040", roughness: 1 },
  cellPage: texture("fair-linen", [0.5, 0.5], "#d2c6ae", 0.94, { floor: false, double: true }),
  cellVellum: texture("cell-paper", [1, 1], "#f2ead8", 0.9, { floor: false, ...relief("cell-paper", 0.8) }),
  cellFeather: texture("fair-linen", [0.5, 0.5], "#cfc8ba", 0.85, { floor: false, double: true }),
  cellHide: texture("cell-hide", [0.17, 0.17], "#a07c62", 0.62, { floor: false, ...relief("cell-hide", 0.5) }),
}

export interface FairFinish {
  files: typeof FAIR_FILES
  // `turn` swings the picture round by so many degrees, to put its clouds where the camera looks.
  // `pale` takes the blue out of it, up to 1.
  // `white` lifts the grey out of its clouds, up to 1.
  // `calm` thins its clouds out to clear sky, up to 1.
  sky: { gain: number; tint?: string; turn?: number; pale?: number; white?: number; calm?: number }
  // Where the square's middle stands in this set, north to south: 0 in the square itself.
  z?: number
  // Materials finished under another name.
  as?: Record<string, string>
  // The set is the Gates, with the square behind its doors (gates-fair.ts).
  gates?: boolean
  // The set's own table, ledger, fence and pots at the checkpoint, as they stood until December 27.
  ownTable?: boolean
  // The finish and the sky alone, for a set that dresses itself.
  alone?: boolean
  // Lay the set's depth down before lighting it (packages/stage/src/render/depth-first.ts). Pays in a crowded street or hall.
  depthFirst?: boolean
}

// The finish for a place that dresses itself: the lanes, the markets and the Forgotten Temple.
export const FINISH: NonNullable<Look["harvestFair"]> = { materials: {}, files: FAIR_FILES, sky: { gain: 0 }, z: -10000, as: { laneGround: "laneSetts", water: "plain", laneStone: "laneWall", laneAshlar: "laneWall", quayStone: "laneWall", quayAshlar: "laneWall", laneFlag: "laneFlags", quayFlag: "laneFlags", laneSlab: "laneWetFlags", laneAlley: "laneFlags" }, alone: true, depthFirst: true }

// `was` is the same three places before (GATE_AND_SQUARE in looks.ts). They still say where everything stands: the people,
// the joins between them, the gate's doors and the cameras.
export function fairLooks(was: Record<string, Look>): Record<string, Look> {
  const square: Look = {
    buildId: "opus-5.6",
    play: true,
    // Every quality setting softens what stands far behind whoever the camera looks at. Elsewhere only High and Ultra do.
    // John found the usual width a little too much here, 2026-12-21.
    params: { paint: "0", isowhole: "1", bloom: "on", dof: "on", dofReach: "0.6", isolight: "0.96,0.56,0", isosky: "dcd6cc", isohaze: "1", isobox: "-46,-44,46,44" },
    // The people are the game's own, whichever build they stand in.
    figures: was[SQUARE].figures,
    // The gate, its people and the walkers through its doors are the set's own, so a change to the gate shows here too.
    join: was[SQUARE].join,
    empty: was[SQUARE].empty,
    people: was[SQUARE].people,
    edit: {
      "city-gate": null,
      "street-south-west": null,
      "street-south-east": null,
      // The Church of Valkara, in the Old Quarter up the north street.
      "temple-valkara": { at: [0, -122], r: 24, drum: 2.1 },
      // The far town keeps north of the wall.
      city: { exclude: [[-48, -46, 48, 46], [-16, -100, 16, -38], [-240, 40, 240, 240]] },
    },
    harvestFair: { materials: FAIR_MATERIALS, files: FAIR_FILES, sky: { gain: 1.2 }, as: { paving: "ground" } },
    atmosphere: {
      // Stood higher than the set has it, or the gatehouse would shade the party.
      sun: { direction: [-0.5, 0.78, 0.3], color: "#ffdab0", intensity: 6.9 },
      sky: { clouds: 0, horizon: "#d8cbb8" },
      hemisphere: { sky: "#c8c6c4", ground: "#7a573c", intensity: 0.76 },
      environment: 0.18,
      // Clear air near the eye, or haze would grey the gate's dark wood and iron.
      fog: { density: 0.0012, start: 22 },
      // The sun is strong, so the glow starts higher, or white hair would shine like a lamp.
      post: { contrast: 0.55, saturation: 1.02, vignette: 0.14, bloomThreshold: 1.4 },
    },
    shots: {
      wide: { iso: "-24,34,62,40", isoat: "0,0,2" },
      play: { iso: "-20,28,34,44", isoat: "0,1,6" },
      jewels: { iso: "78,8,7.5,52", isoat: "-15,1.4,2.7" },
      stage: { iso: "-14,12,24,48", isoat: "0,2,-14" },
      // Looking back from the middle of the square at the gate the party came in by.
      gate: { iso: "180,-8,44,62", isoat: "0,36,12" },
    },
  }
  // The clan conflict, later the same afternoon in the same square: its own crowd, cast and cameras.
  const conflict: Look = {
    ...square,
    // The quarrel is watched toward the gate, which stands in shade by now, so the sky gives the shade more light.
    atmosphere: { ...square.atmosphere, hemisphere: { sky: "#c8c6c4", ground: "#7a573c", intensity: 1.9 } },
    figures: was[CONFLICT].figures,
    empty: was[CONFLICT].empty,
    people: was[CONFLICT].people,
    open: was[CONFLICT].open,
    shots: was[CONFLICT].shots,
  }
  const gates: Look = {
    buildId: "opus-5.6",
    play: true,
    params: { ...square.params, isobox: was[GATES].params.isobox, isohide: was[GATES].params.isohide, isolamps: was[GATES].params.isolamps },
    figures: was[GATES].figures,
    cast: was[GATES].cast,
    // The sergeant's own camera stands an arm's length from him.
    close: ["garlan"],
    join: was[GATES].join,
    empty: was[GATES].empty,
    people: was[GATES].people,
    edit: {
      ...was[GATES].edit,
      // The town over the wall is the square's: its roofs, its towers and the Church of Valkara.
      "city-blocks": null, "city-towers": null, "temple-west": null, "temple-east": null, "temple-great": null,
      // The ground's own finish wears the camp to bare earth, so nothing is laid over it.
      "camp-earth": null,
    },
    // Grown trees for the set's own, which read as lollipops against a photographed sky. Oaks and ashes along the road, and
    // spruce in the far woods.
    trees: {
      files: "/stage/trees", kinds: { oak: 0.62, ash: 0.23, pine: 0.15 }, near: [0, 40], rings: [2, 52], thin: [95, 0.4], taller: 1.1,
      without: ["oak3", "pine2", "pine3", "ash3"], tint: { "*": "#c9c08a" },
    },
    // The set's own ground is the country outside, so the square's cobbles are laid as paving.
    harvestFair: { materials: { ...FAIR_MATERIALS, ...DESK_MATERIALS, ground: FAIR_MATERIALS.earth }, files: FAIR_FILES, sky: { gain: 1.2 }, z: -67, as: { ground: "field", paving: "ground" }, gates: true },
    // Pebbles, chips and straw about the checkpoint, where the camera stands low. The earth is its own, so no mud is laid.
    ground: {
      materials: ["ground"], box: [-15, 2, 17, 32], mud: 0, damp: 0, splash: 0, contact: 0.5,
      scatter: [
        { kind: "pebble", density: 18, edge: 0.05, size: 0.75, colors: ["#a08a6c", "#8a7860", "#b59d7c", "#77695a"] },
        { kind: "chip", density: 14, edge: 0.05, size: 0.7, colors: ["#947d60", "#7d6b56", "#ab9372"] },
        { kind: "straw", density: 20, edge: 0.1, size: 1.5, colors: ["#c8a55c", "#b08d48", "#d8bb78"] },
      ],
    },
    // Outside the wall nothing shades the party, so the sun stands lower than in the square and is stronger against less
    // light from the sky. Its shadows are drawn over the checkpoint and the near camp alone, or they are too coarse to
    // show a fence rail or a pair of scales.
    atmosphere: {
      ...square.atmosphere,
      sun: {
        direction: [-0.55, 0.7, 0.32], color: "#ffdfb8", intensity: 8, target: [0, 0, 10],
        shadow: { left: -60, right: 60, top: 60, bottom: -60, near: 10, far: 620 },
      },
      hemisphere: { sky: "#c8c6c4", ground: "#7a573c", intensity: 0.48 },
      environment: 0.13,
    },
    open: was[GATES].open,
    shots: was[GATES].shots,
  }
  return { [GATES]: gates, [SQUARE]: square, [CONFLICT]: conflict }
}
