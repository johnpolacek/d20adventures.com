// The isometric look of a set: what to keep, what to leave out, how to light it and where to stand, so a view is asked
// for by name and not by a line of switches.
//
//   /dev/stage-lab?staging=welcome-to-kordavos/the-gates-of-kordavos&tier=high&look=play
//
// `params` are the stage lab's own switches (lab/stage-art/viewer.tsx), given to every shot. A shot adds its camera. Whatever the address
// gives itself wins over both. `materials` changes the set's materials for this view alone: the game's set is untouched.

import { interiorLighting, type RoomLights } from "@d20/stage/interior-lighting"
import type { CrowdFigures } from "@d20/stage/figures/crowd-figures"
import type { MaterialSpec, SetSpecInput } from "@d20/stage/spec/set"
import { type FairFinish, fairLooks } from "./alternatives/harvest-fair-look"
import { finishes } from "./alternatives/mansion"
import { harvestSquare } from "./alternatives/harvest-square"
import { crowdAt, withCrowds } from "./crowds"
import inn from "./alternatives/dragonbone-inn-codex.json"
import { BERTH_LOOKS } from "./alternatives/willow-berth"
import { TEMPLE_LOOK } from "./alternatives/temple-look"
import { AUCTION_LOOK } from "./alternatives/auction"
import { BALL_LOOK } from "./alternatives/blackthorn-ballroom"
import { CATACOMB_LOOKS } from "./alternatives/blackthorn-catacombs"
import { CELLAR_LOOK } from "./alternatives/blackthorn-cellar"
import { COURT_LOOK } from "./alternatives/blackthorn-court"
import { CORRIDOR_LOOK, HALL_LOOK } from "./alternatives/blackthorn-house"
import { STUDY_LOOK } from "./alternatives/blackthorn-study"
import { CELL_LOOK } from "./alternatives/cell"
import { DAWN_LOOK, FUNERAL_LOOK } from "./alternatives/city-square"
import { DOCKS_LOOK, WRECK_LOOK } from "./alternatives/docks"
import { HIDEOUT_LOOK } from "./alternatives/hideout"
import { AMBUSH_LOOK, LOWER_LOOK, NIGHT_LOOK, SHORE_LOOK } from "./alternatives/lanes"
import { MARKET_LOOK } from "./alternatives/market"
import { LIBRARY_LOOK } from "./alternatives/old-library"
import { QUAY_LOOK } from "./alternatives/quayside"
import { SERPENT_LOOK } from "./alternatives/serpent-tavern"
import { RIVERSIDE_LOOK } from "./alternatives/valkarr-riverside"
import type { TreeSwap } from "./trees"
import type { Patron } from "./alternatives/wyrm-company"

export interface Look {
  // Identifies a live build after dressing, including when the look came from a desktop package.
  buildId?: string
  undercity?: { room: "powder" | "labyrinth" | "seal" | "hall" | "temple"; materials: Record<string, MaterialSpec> }
  watchhouse?: { grate: string; materials?: Record<string, MaterialSpec> }
  libraryFittings?: boolean
  grandHall?: boolean
  longhouse?: { materials: Record<string, { type: string }>; objects: { type: string; id?: string }[] }
  auctionHall?: Record<string, MaterialSpec>
  blackMarket?: Record<string, MaterialSpec>
  lowerDistricts?: Record<string, MaterialSpec>
  nightLanes?: boolean
  silverhandHideout?: Record<string, MaterialSpec>
  mansion?: { room: string; hemp: string; faces?: Record<string, string>; materials: Record<string, MaterialSpec> }
  blackthorn?: { lid: string; hemp: string; materials: Record<string, MaterialSpec> }
  ambushLanes?: boolean
  riverfront?: Record<string, MaterialSpec>
  waterfront?: { rustIron: MaterialSpec }
  grandSquare?: Record<string, MaterialSpec>
  harvestSquare?: Record<string, MaterialSpec>
  // Opus 5.6's Harvest Square: its materials, and the maps and sky its surfaces are finished with.
  harvestFair?: { materials: Record<string, MaterialSpec> } & FairFinish
  // Opus 5.6's river pier (alternatives/willow-berth.ts): its materials.
  willowBerth?: Record<string, MaterialSpec>
  // Opus 5.6's forest trail (alternatives/wild-wood.ts): its materials.
  wildWood?: Record<string, MaterialSpec>
  // Opus 5.6's Old Standing Stones (alternatives/oath-stones.ts): their materials.
  oathStones?: Record<string, MaterialSpec>
  // Opus 5.6's Forest Home (alternatives/homestead.ts): its materials.
  homestead?: Record<string, MaterialSpec>
  // Opus 5.6's Marquis Road (alternatives/high-road.ts), on the hillside and under the giant trees: its materials.
  highRoad?: Record<string, MaterialSpec>
  // Opus 5.6's old forest path (alternatives/elder-path.ts): its materials.
  elderPath?: Record<string, MaterialSpec>
  // A place in alternatives/made.ts, by its name there, and its materials.
  made?: { place: string; materials: Record<string, MaterialSpec> }
  // Opus 5.6's Dragonbone Inn (alternatives/wyrm-hall.ts): its materials.
  wyrmHall?: Record<string, MaterialSpec>
  // Who fills it (alternatives/wyrm-company.ts), in place of the set's own crowd.
  wyrmCompany?: Patron[]
  silverSerpent?: boolean
  kordavosDocks?: { granite: string }
  forestHome?: { finish?: "weathered"; canvas: string; woods: string; moss: string; stone: string; relief: string; oak: string; grain: string; foliage: string }
  standingStones?: { distance?: string; foliage: string; granite: string; grain: string }
  valkarr?: { soil: string; soilNormal: string; duff: string; foliage: string; distance: string; granite: string; grain: string }
  params: Record<string, string>
  materials?: Record<string, Record<string, unknown>>
  // Surface changes also apply to Stage view, which keeps its own lighting and layout.
  surfaces?: Record<string, Record<string, unknown>>
  decals?: { material: string; at: [number, number, number]; size: [number, number]; yaw?: number; pitch?: number }[]
  // Cast members shown as figures from the library: a cast id, and the character (asset-library/characters) who stands
  // there. One whose figure is not built yet stays a card.
  figures?: Record<string, string>
  crowdFigures?: CrowdFigures
  // The flat cards the far crowd is drawn with, in place of the set's own (public/stage/crowd/<id>, made by pipeline/crowd-cards.mjs).
  crowdLibrary?: string
  // How much of the rim light (`figrim`) each cast member takes, 1 if not named.
  rim?: Record<string, number>
  // How brightly the cast reflect outside the set's rooms, in place of `figenv`, by cast member, and `*` for the rest. A
  // dark wood wants little, or they glow in it.
  outside?: Record<string, number>
  // Cast the camera stands close to, who keep their full detail on High and Ultra however many stand with them.
  close?: string[]
  // The set alone nearly fills the triangle budget, so the cast stand as a crowd does, at lod1, unless `close` names them.
  lean?: boolean
  // Figures without the finish on their cloth, metal, leather and hair (finish.ts), as an earlier look had them.
  plainFigures?: boolean
  // A colour a cast member's figure is multiplied by, to darken a pale model for the place.
  tint?: Record<string, string>
  // Cast members this view adds to the scene, as a staging writes them.
  cast?: Record<string, unknown>[]
  // Other sets that stand in the same world, each with where its middle falls in this one. The parts it `leaves` out
  // are its own stand-ins for what this set builds for real: its ground, its far town, its painted gate.
  // `keep` is a box of this set's ground, x0,z0,x1,z1: of the joined set, only what stands in it is built. Each comes
  // dressed as its own played look dresses it.
  join?: { set: string; at: [number, number]; leave: string[]; keep?: [number, number, number, number] }[]
  // Ground emptied of this set's own people, as boxes x0,z0,x1,z1: where a joined set's people stand, or doors close.
  empty?: [number, number, number, number][]
  // People this view adds to the set's own crowd, as a set writes its crowd groups.
  people?: Record<string, unknown>[]
  // Changes to this set's own parts by id, for this view alone: null leaves one out.
  edit?: Record<string, Record<string, unknown> | null>
  // Changes to the set's atmosphere, for this view alone: its sky's colours, its haze, its light from all round.
  atmosphere?: Record<string, Record<string, unknown> | number | string | NonNullable<SetSpecInput["atmosphere"]["spots"]>>
  // Loose earth and litter over the set's level ground (packages/stage/src/ground-edges.ts).
  ground?: NonNullable<SetSpecInput["ground"]>
  // Indexed like the set's rooms. Use interiorLighting(), a point-only array or null to keep the room.
  roomLights?: (RoomLights | null)[]
  // Modelled trees stood where the set's own are built (trees.ts).
  trees?: TreeSwap
  shots: Record<string, Record<string, string>>
  // The shot a scene with a cast opens on, if not `play`.
  open?: string
  // The game plays the set in this look, built, and not in its paintings (play.ts).
  play?: boolean
}

const PIER_TREES: TreeSwap = {
  files: "/stage/trees",
  near: [4, 3],
  rings: [10, 24],
  thin: [34, 0.3],
  taller: 1,
  // Fewer shapes, so fewer draws: each shape is drawn at its own cost, however many of it stand.
  kinds: { oak: 0.6, ash: 0.25, dead: 0.15 },
  without: ["oak3", "oak5", "ash3", "dead2"],
  leaves: { aspen: "ash" },
  tint: { "*": "#3e4850", bark: "#6f6a64" },
  smooth: true,
  // The set's grey moss still hangs where its own limbs were: the models carry none.
  keep: ["moss"],
}

// The rows of houses about the festival square and down the streets that leave it.
const SQUARE_HOUSES = ["north-west", "north-east", "west", "east", "south-west", "south-east"]
  .map((side) => `houses-${side}`)
  .concat(["north-west", "north-east", "south-west", "south-east"].map((side) => `street-${side}`))

const SQUARE_STALLS = ["karim-stall", "liora-stall", "zephyra-tent", "game-stall", "stall-north-west"]
const SQUARE_STALL_ROWS = ["food-stalls-west", "craft-stall-west", "stalls-north-east", "craft-stalls-east", "food-stalls-east"]
// The cloth of its stalls and its stage.
const SQUARE_CANVAS = ["Rust", "Wine", "Teal", "Ochre", "Orange", "Green", "Cream", "Black", "Gold", "Plum"].map((colour) => `tent${colour}`)

// How the festival square is dressed for the game, which the square of the clan conflict shares: the same set under
// another name, with the same parts and materials. The dawn and funeral squares are built of other parts, tenements on
// flagstones, and can take the plaster and the cobbles alone.
export const ORIGINAL_SQUARE_DRESS = {
  // Grey-brown setts a hand and a half across, pitted, dark in the joint, with little of the dust that buried them.
  // The plaster is an old lime render that has let go of the brick in places. The stalls are sewn canvas.
  materials: {
    ground: { a: "#5d5045", b: "#6a5a49", c: "#4d4843", mortar: "#1f1711", stones: 0.25, joint: 0.02, relief: 0.1, variance: 0.85, grime: 0.3, dust: 0.3, worn: 1 },
    plaster: { render: 0.5, relief: 0.5 },
    plasterB: { render: 0.62, relief: 0.5 },
    ...Object.fromEntries(SQUARE_CANVAS.map((cloth) => [cloth, { canvas: true }])),
  },
  // The Gates' sun on its own bearing, stood higher: at the Gates' height the west row's shadow lay over half the
  // square and the party with it.
  atmosphere: { sun: { direction: [-0.65, 0.72, 0.26] }, fog: { density: 0.0012 } },
  // Houses framed, windowed and gabled on every side, since the game's camera sees their sides and backs. Counters
  // boarded and the jeweller's trays laid out. The temple of Valkara is brought to the end of the north street and
  // raised, so the square has something to look up at.
  edit: {
    ...Object.fromEntries(SQUARE_HOUSES.map((row) => [row, { item: { type: "house", dress: true } }])),
    ...Object.fromEntries(SQUARE_STALLS.map((stall) => [stall, { dress: true }])),
    ...Object.fromEntries(SQUARE_STALL_ROWS.map((row) => [row, { item: { type: "stall", dress: true } }])),
    "temple-valkara": { at: [0, -122], r: 24, drum: 2.1, dress: true },
    // The painted gate and the street that led down to it give way to the gate itself, and the far town keeps north
    // of the wall.
    "city-gate": null,
    "street-south-west": null,
    "street-south-east": null,
    city: {
      exclude: [
        [-48, -46, 48, 46],
        [-16, -100, 16, -38],
        [-240, 40, 240, 240],
      ],
    },
  },
  // The south gate of the Gates stands at the square's back, its passage opening between the south houses: the
  // gatehouse, its towers and the walls, as the Gates' own look has them, with the great doors rolled almost shut.
  // Through the gap, a strip of the road outside and the line waiting on it.
  join: [
    { set: "realm-of-myr/kordavos-south-gate", at: [0, 67], leave: ["groundDisc", "archScreen", "skyline", "farTown", "dome"], keep: [-200, 30, 200, 76] },
    { set: "realm-of-myr/kordavos-south-gate", at: [0, 67], leave: ["groundDisc", "archScreen", "skyline", "farTown", "dome"], keep: [-14, 76, 14, 200] },
  ],
} satisfies Pick<Look, "materials" | "atmosphere" | "edit" | "join">

const SQUARE_DRESS = harvestSquare(ORIGINAL_SQUARE_DRESS)

// The same afternoon on the quay, before and after the escape.
const DOCKS_DRESS = {
  kordavosDocks: { granite: "/stage/textures/inn-granite.webp" },
  buildId: "codex-6",
  params: { paint: "0", isobox: "-40,-30,40,26", isowhole: "1", isohaze: "1", isofill: "0.63", figenv: "0.86", figrim: "ffdda1,0.32", bloom: "off", dof: "off" },
  atmosphere: {
    sun: { direction: [0.24, 0.55, -0.9], color: "#ffda98", intensity: 5.6 },
    sky: { horizon: "#ffd6ad", mid: "#a7c9ee", zenith: "#497ec0", clouds: 0.71 },
    grade: "neutral",
    hemisphere: { sky: "#c1deff", ground: "#937351", intensity: 1.49 },
    fog: { color: "#edd7ba", density: 0.0038, start: 39 },
  },
  surfaces: {
    flags: { a: "#817465", b: "#ad9984", c: "#84817d", mortar: "#46372b", dust: 0.04, wetness: 0.72, joint: 0.019, relief: 0.028, roughness: 0.54, variance: 0.49 },
    paving: { a: "#786855", b: "#988773", c: "#837e75", mortar: "#483f34", dust: 0.025, stones: 0.19, joint: 0.011, relief: 0.024, wetness: 0.7, worn: 1, roughness: 0.6 },
    door: { map: "/stage/textures/wood-hewn.jpg", size: [0.49, 1.15], tint: "#b99673", nails: 1, relief: 0.042, wear: 2.3 },
    iron: { color: "#5a5553", roughness: 0.39 },
    brass: { color: "#c38943", roughness: 0.3 },
    gilt: { color: "#ffc056", roughness: 0.27, metalness: 0.62 },
    band: { color: "#17443d", roughness: 0.38, clearcoat: 0.4 },
    crate: { a: "#937353", b: "#ad8660", c: "#9a8469", wear: 2, relief: 0.026 },
    crateDark: { a: "#67533d", b: "#76573f", wear: 1.7 },
    shaft: { opacity: 0.008 },
    ground: { wetness: 0.64, grime: 0.62, variance: 0.48, dust: 0.32 },
    hull: { map: "/stage/textures/wood-hewn.jpg", tint: "#96714e", wear: 1.9, nails: 0.84, roughness: 0.61 },
    sail: { map: "/stage/textures/sail-canvas.jpg", tint: "#ffba6c", roughness: 0.82 },
    floor: { wear: 1.8, nails: 0.95, relief: 0.014, roughness: 0.72 },
    boards: { map: "/stage/textures/boards-weathered.jpg", tint: "#b08360", size: [0.47, 1.25], variance: 0.48, wear: 2.6, nails: 1, relief: 0.04 },
    crateOak: { tint: "#cbb493", roughness: 0.64 },
    water: { color: "#225966", ripple: 2.5, mirror: 0.97, reflect: 2.55 },
  },
  roomLights: [
    interiorLighting({
      fixtures: [
        { kind: "wall", at: [-25.52, 1.32, 8.22], target: [-28.9, 0.8, 9.1], color: "#ffb568", intensity: 11, distance: 5 },
        { kind: "overhead", at: [-20.85, 3.55, 10], target: [-25, 0, 10], color: "#ffe0b1", intensity: 28, distance: 7 },
      ],
      lights: [
        { at: [-25.11, 1.31, 8.23], color: "#ffb866", intensity: 4, distance: 4 },
        { at: [-21.4, 2.4, 10], color: "#ffe2b8", intensity: 5, distance: 5 },
        { at: [-27.6, 2.6, 12.4], color: "#bcdaff", intensity: 2, distance: 4 },
      ],
      bounce: 0.74,
    }),
  ],
} satisfies Pick<Look, "kordavosDocks" | "buildId" | "params" | "atmosphere" | "surfaces" | "roomLights">

// The Dragonbone Inn's common room, which the night and the next morning share: the whole room, roof and all, and where
// it is seen from. Its surfaces are the sets' own, alike in both. What the hour lights it with, its lamps, its sky and
// its exposure, is each entry's.
export const DRAGONBONE_ROOM: { params: Record<string, string>; shots: Look["shots"] } = {
  params: { paint: "0", isowhole: "1", bloom: "on" },
  shots: {
    // From inside the front door, low, looking up the hall to the hearth and the dragon's skull over it.
    arrival: { iso: "53.9,-10.8,8.3,62", isoat: "-6.19,-0.5,2.5" },
    // The common room from the stairs' corner, as its painting has it.
    wide: { iso: "57.4,3.9,3,66", isoat: "2.08,2.287,1.745" },
    // The hearth and the skull, from the room.
    hearth: { iso: "59.9,-3.9,3,60", isoat: "-5.19,0.1,1.755" },
    // The corner table under the windows, where the party talks.
    table: { iso: "-137.4,11.6,3,72", isoat: "4.789,3.162,1.145" },
    // From high in the corner, to see who stands where.
    play: { iso: "51.8,18.5,8.19,62", isoat: "-0.5,-0.4,0.6" },
  },
}

// A first look can be verified in /dev/stage before the game starts using it.
export function previewLook(key: string, id?: string) {
  const look = LOOKS[key]
  return id && look?.play === false && look.buildId === id ? look : null
}

const varnish = { roughness: 0.63, clearcoat: 0.4, clearcoatRoughness: 0.27 }

// The eastern landing. All its maps must travel in both adventure packages.
const rock = "/stage/textures/stone-field"
const rust = "/stage/textures/rust-coarse"
const lime = "/stage/textures/plaster-lime"
const plaster: MaterialSpec = {
  type: "image", map: lime + ".jpg", normal: lime + "-normal.jpg", roughnessMap: lime + "-arm.jpg",
  size: [4, 4], tint: "#f0d7b8", relief: 0.8, antiTile: true,
}

const riverfront: Look = {
  buildId: "codex-6",
  play: true,
  params: {
    paint: "0", isobox: "-22,-24,14,20", isowhole: "1", isohaze: "1", bloom: "on",
    isosoft: "3", isovignette: "0.28", figrim: "ffdab4,0.25",
  },
  shots: { wide: { iso: "-32,27,46,38", isoat: "-5,3,3" } },
  atmosphere: {
    sun: {
      direction: [-0.72, 0.46, 0.28], color: "#ffe0b4", intensity: 4.2, target: [-5, 0, 1],
      shadow: { left: -32, right: 32, top: 32, bottom: -32, near: 10, far: 700 },
    },
    hemisphere: { sky: "#b8d6f4", ground: "#957861", intensity: 1.13 },
    fog: { density: 0.005, color: "#dfd6c7", ground: { density: 0.023, level: -1.45, height: 1.65, start: 10 } },
    sky: { horizon: "#ffe5c7", mid: "#83b8d9", zenith: "#38639a", clouds: 0.43 },
  },
  surfaces: {
    water: { rain: 0, color: "#224957", mirror: 0.54, ripple: 0.5 },
    sail: { map: "/stage/textures/sail-canvas.jpg", sheen: 0.4, sheenRoughness: 0.76, sheenColor: "#f8d9af" },
    timber: { wear: 1.6, wetness: 0.35 },
  },
  riverfront: {
    plaster, plasterB: { ...plaster, tint: "#d69f76" },
    granite: {
      type: "image", map: rock + ".jpg", normal: rock + "-normal.jpg", roughnessMap: rock + "-arm.jpg",
      size: [2.6, 2.6], tint: "#aba69a", relief: 1.12, roughness: 0.88, antiTile: true,
    },
    rust: {
      type: "image", map: rust + ".jpg", normal: rust + "-normal.jpg", roughnessMap: rust + "-arm.jpg",
      size: [0.89, 0.89], tint: "#9e785f", relief: 1.15, metalness: 0.48, roughness: 0.71, antiTile: true,
    },
    ashlar: { ...plaster, tint: "#ac9c85", size: [1.28, 1.28], relief: 1.18 },
    setts: {
      type: "image", footstep: "stone", map: "/stage/textures/market-setts.jpg", normal: "/stage/textures/market-setts-normal.jpg",
      roughnessMap: "/stage/textures/market-setts-arm.jpg", size: [2.74, 2.74], tint: "#ab9f96",
      relief: 0.89, antiTile: 0.89, roughness: 0.68, clearcoat: 0.38, clearcoatRoughness: 0.31,
    },
    boards: {
      type: "painted", map: "/stage/textures/boards-weathered.jpg", tint: "#ac977b", size: [0.42, 2.2],
      plank: [0, 40], wear: 1.7, nails: 0.9, relief: 0.052, grime: 0.82, wetness: 0.46,
    },
    lamp: { type: "plain", color: "#ffc576", emissive: "#ff983c", emissiveIntensity: 1.25 },
    cabin: { type: "plain", color: "#382f21", emissive: "#ffae51", emissiveIntensity: 0.12 },
  },
}

// Keep the three lots in the authored sets. Only the light and finishes travel between them.
const auctionHall: Look = {
  buildId: "codex-6",
  play: true,
  params: {
    paint: "0", isowhole: "1", isohaze: "1", isolight: "1.28", isofill: "0",
    figenv: "1.15", figrim: "accfff,0.36", dof: "off", bloom: "on",
  },
  shots: {
    arrival: { iso: "164,1.27,11.27,60", isoat: "-2,6.5,1.9" },
    wide: { iso: "-32,23,9.4,64", isoat: "0,0,1.12" },
    rostrum: { iso: "13,21,2.2,41", isoat: "0,-1.9,1.08" },
    door: { iso: "-116,7,5,46", isoat: "7.95,4.23,1.5" },
  },
  atmosphere: {
    sun: { intensity: 0 }, hemisphere: { intensity: 0 },
    fog: { color: "#33425a", density: 0.034, start: 4 }, glow: "#ffae61",
  },
  roomLights: [interiorLighting({
    fixtures: [
      { kind: "overhead", at: [0, 4.95, -3.21], target: [0, 1, -1.65], color: "#ffd29a", intensity: 44, distance: 8, angle: 53 },
      { kind: "overhead", at: [-3.6, 4.7, 2.2], target: [-1, 0.5, 2.9], color: "#ffbb72", intensity: 45, distance: 9 },
      { kind: "overhead", at: [3.6, 4.7, 2.2], target: [2.3, 0.6, 2], color: "#ffd091", intensity: 38, distance: 8 },
    ],
    lights: [
      { at: [-0.43, 1.52, -2.02], color: "#ffb461", intensity: 0.65, distance: 1.8 },
      { at: [2.43, 1.94, -1.43], color: "#ff9d47", intensity: 6, distance: 5 },
      { at: [-2.7, 2.43, -4.53], color: "#ffac51", intensity: 13, distance: 5.4 },
      { at: [-2.15, 1.97, 8.1], color: "#ffad61", intensity: 8, distance: 5.6 },
      { at: [8.22, 2.46, 3.74], color: "#91baff", intensity: 19, distance: 6.8 },
      { at: [0, 6.65, 2.8], color: "#94baff", intensity: 58, distance: 13, decay: 1.5 },
    ],
    bounce: 0.85,
  })],
  auctionHall: {
    stone: {
      type: "image", map: "/stage/textures/stone-field.jpg", normal: "/stage/textures/stone-field-normal.jpg",
      roughnessMap: "/stage/textures/stone-field-arm.jpg", size: [2.5, 2.5], tint: "#a0a4b4", relief: 1.15, roughness: 0.87,
    },
    floor: {
      type: "image", footstep: "stone", map: "/stage/textures/market-setts.jpg", normal: "/stage/textures/market-setts-normal.jpg",
      roughnessMap: "/stage/textures/market-setts-arm.jpg", size: [3, 3], tint: "#898999", roughness: 0.58, relief: 0.8, antiTile: 0.8,
    },
    stageTop: {
      type: "image", footstep: "wood", map: "/stage/textures/wood-dark-planks.jpg", normal: "/stage/textures/wood-dark-planks-normal.jpg",
      roughnessMap: "/stage/textures/wood-dark-planks-arm.jpg", size: [2, 2], roughness: 0.76,
    },
    velvet: { type: "image", map: "/stage/textures/market-jacquard.jpg", size: [0.48, 0.48], tint: "#d0455d", roughness: 0.93, shade: true },
    oakDark: { type: "painted", map: "/stage/textures/wood-hewn.jpg", tint: "#a56b44", size: [0.31, 0.72], plank: [0, 40], relief: 0.02, wear: 1.8, ...varnish },
    blockFace: { type: "image", map: "/stage/textures/wood-hewn.jpg", tint: "#b27145", roughness: 0.97, shade: true },
    lampWash: { type: "fire", color: "#ff9f48", intensity: 0.84, form: "halo" },
    candleHalo: { type: "fire", color: "#ff9739", intensity: 0.42, form: "halo" },
  },
  surfaces: {
    curtainWine: { map: "/stage/textures/market-jacquard.jpg", color: "#c76077", amp: 0.08 },
    brass: { color: "#e6ae61", roughness: 0.34, metalness: 0.57 },
    gilt: { color: "#dca358", roughness: 0.42, metalness: 0.61 },
    candleFlame: { emissive: "#ffbd60", emissiveIntensity: 6 },
    nicheGlow: { emissive: "#572808", emissiveIntensity: 0.19 },
    lamp: { emissive: "#ffaf55", emissiveIntensity: 3.4 },
  },
}

// Keep the party in shadow along Silverhand's moonlit route.
export const NIGHT_PARTY = { "branka-stoneveil": "#869aa2", "1749159962941": "#96a9b2", "1749307435667": "#95a6ae", "milos-radan": "#788b95" }

// Street mud banked against the houses and trodden into the joints, with what the wind and the carts left in it.
const NIGHT_GROUND: Look["ground"] = {
  materials: ["cobbles", "gutter", "ground"],
  box: [-18, -78, 18, 26],
  mud: 0.58, colors: ["#362d24", "#7b6b54"], reach: 0.8, splash: 0.34, damp: 0.6, contact: 0.7,
  scatter: [
    { kind: "pebble", density: 26, edge: 0.75, colors: ["#59564f", "#6d6659", "#47464a"] },
    { kind: "chip", density: 5, edge: 0.8, colors: ["#6b4a37", "#5b5750", "#7a6a52"] },
    { kind: "leaf", density: 22, edge: 0.8, size: 1.3, colors: ["#6a4a24", "#7d5c2c", "#4c3a22", "#5d5a2c"] },
    { kind: "straw", density: 26, edge: 0.6, colors: ["#857446", "#6b5d3a", "#57492c"] },
    { kind: "tuft", density: 30, edge: 0.98, size: 1.1, colors: ["#1a2416", "#57693d"] },
  ],
}

export const NIGHT_STREET = {
  cobbles: { a: "#54585a", b: "#797a72", c: "#3f4446", stones: 0.26, joint: 0.018, worn: 1, variance: 0.83, grime: 0.56, dust: 0.06, wetness: 0.59, roughness: 0.52 },
  gutter: { a: "#363835", b: "#525351", c: "#3f4446", block: [0.48, 0.27], joint: 0.014, relief: 0.034, dust: 0, wetness: 0.62, roughness: 0.5 },
  stone: { size: [2.1, 2.1], tint: "#c1bfaf", roughness: 0.74 },
  stoneTrim: { mossAmount: 0.56, relief: 0.68, wetness: 0.48 },
  plaster: { a: "#a49c86", b: "#b9b1a1", relief: 0.38, mossAmount: 0.37, wetness: 0.24 },
  plasterB: { a: "#84775e", b: "#af9d83", relief: 0.46, mossAmount: 0.47, wetness: 0.29 },
  timber: { a: "#483328", b: "#624739", c: "#382c26", wear: 1.76, grime: 0.68, wetness: 0.33 },
  door: { map: "/stage/textures/boards-weathered.jpg", tint: "#967655", wear: 2, nails: 0.85, relief: 0.034 },
  lamp: { emissive: "#ffca77", emissiveIntensity: 4.9 },
  windowLit: { emissive: "#ffb664", emissiveIntensity: 0.89 },
  shopLit: { emissive: "#ed974e", emissiveIntensity: 0.6 },
  linen: { map: "/stage/textures/sail-canvas.jpg", color: "#d4c6aa" },
  linenB: { map: "/stage/textures/sail-canvas.jpg", color: "#a3a79d" },
}

function mansion(room: string, box: string, z: number, iso: string): Look {
  return {
    buildId: "masquerade", play: true, tint: { "forest-drake": "#78a380" },
    // At her own ball Astrid wears the gown. Everywhere else she wears armour (figures.json).
    ...(room === "ballroom" ? { figures: { "astrid-blackthorn": "astrid-ball" } } : {}),
    mansion: {
      room, hemp: "/stage/textures/rope-hemp.jpg", materials: finishes,
      ...(room === "ballroom" ? { faces: {
        "seraphina-valtor": "/stage/fixtures/welcome-to-kordavos/seraphina-front.webp",
        "bishop-nicolai": "/stage/fixtures/welcome-to-kordavos/bishop-nicolai-front.webp",
      } } : {}),
    },
    atmosphere: {
      sun: { intensity: 0 }, hemisphere: { intensity: 0 },
      sky: { horizon: "#7397bc", mid: "#304875", zenith: "#122140", gain: 0.28, moon: 1.8, clouds: 0.3 },
      fog: { color: "#48455a", density: room.startsWith("ballroom") ? 0.016 : 0.027, start: 4 },
      glow: "#ffac58",
    },
    params: {
      paint: "0", isowhole: "1", isobox: box, isohaze: "1", isofill: "0", isolight: "1.18",
      figenv: "0.58", figrim: "ffdcaf,0.34", dof: "off", bloom: "on", isovignette: "0.29",
    },
    shots: { wide: { iso, isoat: `0,${z},1.6` } },
  }
}

function undercity(room: NonNullable<Look["undercity"]>["room"], box: string, iso: string, isoat: string): Look {
  const sanctuary = room === "temple"
  return {
    buildId: "codex-6",
    play: true,
    undercity: {
      room,
      materials: {
        ashlar: { ...finishes.granite, size: [2.25, 2.25], tint: sanctuary ? "#c3cbd8" : "#85898c" },
        setts: { ...finishes.paving, tint: "#888988", clearcoat: 0.19 },
        trim: { ...finishes.lime, a: "#8e8882", b: "#867e72", c: "#aaa399", mortar: "#4e4a46", block: [0.68, 0.36] },
        band: { type: "metal", color: "#374356", roughness: 0.47, metalness: 0.62 },
        brassEdge: { type: "metal", color: "#bd915c", roughness: 0.32, metalness: 0.65 },
        coldFlame: { type: "plain", color: "#caf8ff", roughness: 0.4, emissive: "#77caff", emissiveIntensity: 3.8 },
        torchGold: { type: "plain", color: "#ffe098", roughness: 0.5, emissive: "#ff9a37", emissiveIntensity: 3 },
        scrape: { type: "plain", color: "#211d17", roughness: 0.96 },
        silt: { type: "plain", color: "#ae987b", roughness: 1 },
      },
    },
    atmosphere: {
      sun: { intensity: 0 },
      hemisphere: { intensity: 0 },
      fog: { color: sanctuary ? "#506788" : "#182537", density: sanctuary ? 0.014 : 0.035, start: 4 },
    },
    params: {
      paint: "0",
      isowhole: "1",
      isobox: box,
      isohaze: "1",
      isofill: "0",
      isolight: "1.32",
      figenv: "0.65",
      figrim: "b9dfff,0.46",
      dof: "off",
      bloom: "on",
      isovignette: "0.28",
    },
    shots: { wide: { iso, isoat } },
  }
}

// The Grand Square is up in the Asterian Quarter. Only the paving and
// lime render come from the market. Keep the balcony and the ceremonial aisle.
function grandSquare(ending: "dawn" | "funeral"): Look {
  const dawn = ending === "dawn"
  const { ground, plaster, plasterB } = SQUARE_DRESS.harvestSquare!
  return {
    buildId: "codex-6",
    play: true,
    params: {
      paint: "0", isowhole: "1", isohaze: "1", isobox: "-14,-36,14,1",
      isolight: "1.05", figenv: "0.52", bloom: "on",
    },
    grandSquare: {
      cobbles: ground, plaster, plasterB,
      ...(dawn ? {
        bannerValkaran: { type: "cloth", heraldry: "valkaran", color: "#ffffff", amp: 0.18, shadow: true },
      } : {
        bannerBlack: { type: "cloth", map: "/stage/textures/market-jacquard.jpg", color: "#252336", amp: 0.08, shadow: true },
        pall: { type: "cloth", map: "/stage/textures/market-jacquard.jpg", color: "#292433", amp: 0, shadow: true },
        coffin: { type: "image", map: "/stage/textures/veneer-oak.jpg", size: [1.2, 0.7], tint: "#67372c", roughness: 0.38 },
      }),
    },
    surfaces: {
      ashlar: { a: "#c3b8a7", b: "#e0d7c6", c: "#b9b4ab", grime: 0.68, relief: 0.018 },
      ashlarTrim: { a: "#ebe1cf", b: "#ccc1ac", c: "#e0d6c4", grime: 0.42 },
      gilt: { color: "#e1ac51", metalness: 0.67, roughness: 0.34 },
    },
    atmosphere: dawn ? {
      sun: { direction: [0.32, 0.4, 0.86], color: "#ffbf7b", intensity: 4.2 },
      hemisphere: { sky: "#9dbdf2", ground: "#8a7f88", intensity: 0.86 },
      sky: { horizon: "#ffd19c", mid: "#e9bdb0", zenith: "#738dc7" },
      fog: { color: "#efc7a6", density: 0.008, start: 15 },
      contrast: { cool: 0.8, warm: 0.6, flicker: 0.4 },
    } : {
      sun: { direction: [-0.42, 0.86, 0.55], color: "#e0eafa", intensity: 2.55 },
      hemisphere: { sky: "#c5d3ed", ground: "#817374", intensity: 0.86 },
      sky: { horizon: "#bcc5cd", mid: "#8092aa", zenith: "#526582", gain: 0.72 },
      fog: { color: "#a5b7ca", density: 0.011, start: 14 },
      grade: "neutral", fill: { color: "#e2ebff" },
      contrast: { cool: 0.35, warm: 0.7, flicker: 0.5 },
    },
    // The great house keeps its square weeded, so it has dirt and no grass. The dawn crowd leaves straw off its boots, and
    // dead leaves have blown in for the funeral.
    ground: {
      materials: ["cobbles", "flags", "ground"],
      clean: ["void"],
      box: [-14.5, -36.5, 14.5, 22.5],
      mud: 0.68, colors: dawn ? ["#43372b", "#a8947a"] : ["#35322e", "#8c8474"], reach: 0.9, splash: 0.24, damp: 0.3, contact: 0.7,
      scatter: [
        { kind: "pebble", density: 18, edge: 0.75, size: 0.8, colors: ["#67625a", "#797267", "#5a5751"] },
        { kind: "leaf", density: dawn ? 9 : 22, edge: 0.5, size: 1.4, colors: ["#7d5c2c", "#6a4a24", "#8a6a34", "#5a4a30"] },
        { kind: "straw", density: dawn ? 18 : 6, edge: 0.35, size: 1.6, colors: ["#b09a62", "#8c7a4d", "#6f603a"] },
      ],
    },
    open: "square",
    shots: {
      square: { iso: "-2,-4,35,54", isoat: "0,-32,4.2" },
      play: { iso: "-8,29,27,50", isoat: "0,-17,2" },
      ...(dawn
        ? { balcony: { iso: "9,-24,9,46", isoat: "0,-35.5,5.6" } }
        : { bier: { iso: "24,11,8,48", isoat: "0,-24,1.4" } }),
    },
  }
}

// The Gates as Fable 5.2 built them, and the festival square and its clan conflict as Astra 6.3 did. They play no more, but
// the builds that do stand their people, doors, joins and cameras by these (alternatives/harvest-fair-look.ts), and the
// library keeps them to compare (looks-earlier.ts).
export const GATE_AND_SQUARE: Record<string, Look> = {
  "realm-of-myr/kordavos-south-gate": {
    play: true,
    // A cool fill sets the shadows against the low sun, the brazier and the post lantern throw a pool of their own
    // about the checkpoint, and rings mark the cast out of the crowd.
    params: {
      paint: "0",
      isobox: "-46,-16,46,34",
      // The whole square under its sky, edge to edge, and not a model on a board.
      isowhole: "1",
      isohide: "awning",
      isolight: "1.06,0.22",
      isosky: "9db8e8",
      isolamps: "3.9,1.3,11.6,38,9;4.3,2.3,12.1,16,7",
      rings: "branka,1749159962941,1749307435667,milos,thalbern",
      shade: "0.42",
      bloom: "on",
    },
    // Setts a hand across, not stones a pace across, and dirtier: from above the square is mostly ground. The worn
    // tracks across it are left off: from above they read as painted lines.
    materials: { paving: { stones: 0.2, relief: 0.03, grime: 0.8, variance: 0.45, roads: false } },
    // The party of five: the scene's four, and Thalbern added beside them.
    figures: {
      garlan: "garlan-hi3d",
      branka: "branka-hi3d",
      milos: "milos-hi3d",
      thalbern: "thalbern-hand-sculpt",
      "1749159962941": "lyra-scholar",
      "1749307435667": "poppen-hi3d-bright",
    },
    cast: [
      {
        id: "thalbern",
        name: "Thalbern",
        role: "Ranger of the Valkarr woods",
        height: 1.82,
        art: { front: "/stage/fixtures/the-midnight-summons/thalbern-front.webp", back: "/stage/fixtures/the-midnight-summons/thalbern-back.webp" },
        at: [2.05, 13.75],
        facing: "garlan",
      },
    ],
    // The festival square lies straight inside the gate: its south houses back onto the gatehouse, and its painted gate
    // and the street that led down to it are not built. The square's set has its middle 67 m in from the gate's face.
    join: [{ set: "realm-of-myr/kordavos-harvest-square", at: [0, -67], leave: ["groundDisc", "archScreen", "skyline", "farTown", "dome"], keep: [-200, -400, 200, -28] }],
    // The gate's own people leave the ground behind its doors to the doors, the windlasses and the square's people.
    empty: [[-60, -400, 60, -7]],
    // The great doors are rolled to within a wagon's width of each other behind the raised portcullis. The street of
    // stalls the gate had inside it gives way to the square, and so do the plain roofs that stood in for the city.
    edit: {
      "inner-gate": null,
      "city-blocks": { exclude: [[-64, -172, 64, -28]] },
      // No far tower stands in the gap between the doors, where the square shows.
      "city-towers": { exclude: [[-16, -400, 16, -150]] },
      "great-gate": { slide: 4 },
      // The awning it hung from is hidden in play, so the checkpoint's lantern stands on a post.
      "post-lantern": { post: true },
      ...Object.fromEntries(
        ["bunting", "stalls-west", "stalls-east", "sheaves-west", "sheaves-east", "gourds-west", "gourds-east", "lanterns-west", "lanterns-east"].map((part) => [`festival-${part}`, null])
      ),
    },
    open: "arrival",
    shots: {
      // From the back of the line, low and wide, looking up at the gate over everyone: what it is to arrive. It is
      // the game's own opening shot of the place.
      arrival: { iso: "2.7,-25.7,95.5,72", isoat: "0,0,44" },
      // The whole gatehouse on its board.
      wide: { iso: "-35,30,190,38", isoat: "0,6,17" },
      // The checkpoint and the head of the queue, where the scene is played.
      play: { iso: "-35,35,70,9", isoat: "2,16" },
      // The grille from the line.
      gate: { iso: "-10,10,75,34", isoat: "0,-3,14" },
      // The square inside the walls, seen from over the gate.
      festival: { iso: "0,45,80,40", isoat: "0,-67" },
      // Both at once: the line outside the gate, the gate, and the square behind it.
      city: { iso: "-35,55,230,38", isoat: "0,-30" },
    },
  },
  // The festival square, straight inside the Gates on the same afternoon: the Gates' exposure, fill and sky. The set
  // was built to be painted over, with a painted gate far down a street behind it, so the look dresses it for the game
  // and stands the real gate at its back.
  "realm-of-myr/kordavos-harvest-square": {
    play: true,
    ...crowdAt("kordavos-harvest-square"),
    params: {
      paint: "0",
      isobox: "-30,-30,30,36",
      isowhole: "1",
      isolight: "1.06,0.22",
      isosky: "9db8e8",
      isolamps: "-13.2,2.3,-1.3,16,7;-11.1,2.3,-11.1,16,7;11.6,1.3,-4.6,22,9",
      rings: "branka-stoneveil,1749159962941,1749307435667,milos-radan",
      shade: "0.42",
      bloom: "on",
    },
    // Its dressing, materials, sun, edits and the Gates joined at its back, is SQUARE_DRESS.
    ...SQUARE_DRESS,
    // Nobody strolls the street that is gone. People come in through the gap in the doors instead, and go out by it.
    empty: [[-4, 36, 4, 240]],
    people: [
      {
        type: "walkers",
        path: [
          [0, 57],
          [0, 29],
        ],
        count: 9,
        mode: "pingpong",
        both: true,
        speed: [0.8, 1.2],
        lateral: [-1.5, 1.5],
        mix: { traveler: 2, packer: 1, pilgrim: 1, merchant: 1, woman: 2, porter: 1 },
      },
    ],
    open: "arrival",
    shots: {
      // From the mouth of the gate's passage, in its shade, as the party walk out of it: the south houses to either
      // side, the square in the sun ahead, and the dome over the roofs.
      arrival: { iso: "0,-5,57,64", isoat: "0,-15,8" },
      // From the cobbles behind the party: the bunting overhead, the stage across the square and the dome.
      square: { iso: "1,-13,40,76", isoat: "0,-15,10" },
      // Looking back from the middle of the square at the gate the party came in by.
      gate: { iso: "180,-8,44,62", isoat: "0,36,12" },
      // The whole square on its board.
      wide: { iso: "-20,30,46,66", isoat: "0,-2,4" },
      // The square from over the street the party came up, near and low enough that the crowd are people and not
      // pegs: the party at the foot of it, the stalls round it and the stage at its head.
      play: { iso: "-6,30,40,42", isoat: "0,5,1" },
    },
  },
  // The square of the clan conflict: the festival square later the same afternoon, dressed as it is (SQUARE_DRESS), with
  // the stalls left standing and the fun stopped. Barok and Larya face off in the mouth of the gate street with their
  // people at their backs, the party come up behind, and the festival's crowd is held back round two sides of them to
  // watch, not strolling through.
  "realm-of-myr/kordavos-harvest-square-conflict": {
    play: true,
    ...crowdAt("kordavos-harvest-square-conflict"),
    params: {
      paint: "0",
      isobox: "-30,-30,30,36",
      isowhole: "1",
      isolight: "1.06,0.22",
      isosky: "9db8e8",
      // The festival's lamps at the stalls and the fire-eater's brazier, and a soft warm fill over the standoff, so
      // the leaders' faces are read under the south houses' sky.
      isolamps: "-13.2,2.3,-1.3,16,7;-11.1,2.3,-11.1,16,7;11.6,1.3,-4.6,22,9;1.2,4.2,15.2,10,9",
      rings: "branka-stoneveil,1749159962941,1749307435667,milos-radan",
      shade: "0.42",
      bloom: "on",
    },
    ...SQUARE_DRESS,
    // Nobody walks the street that is gone, nor across the square in front of the party, nor down through the
    // ground where the two sides stand: the set's own crowd there is cleared, and the look's stands in its place.
    empty: [
      [-4, 36, 4, 240],
      [-12, 9.5, 12, 27.5],
      [-23, 8, -21, 10],
    ],
    // The watchers, held back in two banks off either side and a thinner line behind the leaders, every one turned
    // to the standoff. The set keeps a ring clear about it.
    people: [
      {
        type: "scatter",
        area: [5, 12, 11.5, 25],
        count: 26,
        mix: { traveler: 2, merchant: 2, woman: 3, porter: 1, pilgrim: 1, child: 1 },
        face: { toward: [2.1, 17.6], jitter: 25, share: 0.9 },
      },
      {
        type: "scatter",
        area: [-10, 12, -3.5, 25],
        count: 26,
        mix: { traveler: 2, merchant: 2, woman: 3, porter: 1, pilgrim: 1, child: 1 },
        face: { toward: [0.3, 17.6], jitter: 25, share: 0.9 },
      },
      {
        type: "scatter",
        area: [-3.5, 23, 5, 27.5],
        count: 10,
        mix: { traveler: 2, woman: 2, merchant: 1, porter: 1, child: 1 },
        face: { toward: [1.2, 17.6], jitter: 25, share: 0.9 },
      },
    ],
    // The game opens face to face with the two leaders, as the staging does.
    open: "standoff",
    shots: {
      // The set's own painting points, as the paintings frame them. From in front of the party, between the two
      // leaders and down the gate street behind them.
      standoff: { iso: "176.7,2.2,10,70", isoat: "0.883,23.176,1.235" },
      // Toward the gate past Larya's side, the east row's flank beside it.
      sides: { iso: "147.3,4.2,10,62", isoat: "-4.184,22.695,0.966" },
      // From behind the leaders, back over the party to the stage, the stalls and the bunting.
      heroes: { iso: "6,10.4,10,72", isoat: "0.57,6.418,0" },
      // The whole standoff from over the party's shoulders: the two sides, the crowd round them and the gate.
      play: { iso: "195,32,22,44", isoat: "1.2,17,1" },
    },
  },
}

// The river pier as Opus 5.5 built it. It plays no more, and the library keeps it to compare (looks-earlier.ts).
export const PIERS: Record<string, Look> = {
  "realm-of-myr/mordava-river-pier": {
    play: true,
    buildId: "opus-5.5",
    params: { paint: "0", isobox: "-20,-20,20,20", isowhole: "1", isohaze: "1", figenv: "0.3", bloom: "on", isolight: "1" },
    // Crossing the cabin threshold restores the outdoor exposure from the atmosphere.
    atmosphere: { exposure: 1.2 },
    // A river wood at night: old oaks and ashes over the banks, a few dead among them. Each crown is a dark shape in
    // the haze with sky between its limbs, where the set's own trees were sheets of leaves.
    trees: PIER_TREES,
    shots: { wide: { iso: "20,25,40,30", isoat: "5,0" } },
  },
  "realm-of-myr/mordava-river-pier-empty": {
    play: true,
    buildId: "opus-5.5",
    params: { paint: "0", isobox: "-20,-20,20,20", isowhole: "1", isohaze: "1", figenv: "0.3", bloom: "on", isolight: "1.15" },
    // The same wood as the pier's. Its shots look down the river at more of it, so fewer stand far off.
    trees: { ...PIER_TREES, rings: [6, 16], thin: [20, 0.15], without: [...(PIER_TREES.without ?? []), "oak1", "ash1"] },
    shots: { wide: { iso: "20,25,40,30", isoat: "5,0" } },
  },
}

// The Forgotten Temple as Codex 6 built it, kept to compare as the pier is.
export const TEMPLES: Record<string, Look> = {
  "realm-of-myr/forgotten-temple": undercity("temple", "-9,-30,9,5", "8,21,14,64", "0,-15,2"),
}

// The 28 Kordavos and Blackthorn places as Opus 5.6 builds them, now played by default.
const OPUS_KORDAVOS: Record<string, Look> = {
  "realm-of-myr/kordavos-riverfront": QUAY_LOOK,
  "realm-of-myr/kordavos-docks": DOCKS_LOOK,
  "realm-of-myr/kordavos-docks-wrecked": WRECK_LOOK,
  "realm-of-myr/kordavos-waterfront": SHORE_LOOK,
  "realm-of-myr/kordavos-lower-districts": LOWER_LOOK,
  "realm-of-myr/kordavos-night-lanes": NIGHT_LOOK,
  "realm-of-myr/kordavos-square-dawn": DAWN_LOOK,
  "realm-of-myr/kordavos-square-funeral": FUNERAL_LOOK,
  "realm-of-myr/kordavos-ambush-lanes": AMBUSH_LOOK,
  "realm-of-myr/kordavos-watchhouse-cell": CELL_LOOK,
  "realm-of-myr/silverhand-hideout": HIDEOUT_LOOK,
  "realm-of-myr/kordavos-black-market": MARKET_LOOK,
  "realm-of-myr/black-market-auction": AUCTION_LOOK,
  "realm-of-myr/black-market-auction-relic": AUCTION_LOOK,
  "realm-of-myr/black-market-auction-sold": AUCTION_LOOK,
  "realm-of-myr/silver-serpent-tavern": SERPENT_LOOK,
  "realm-of-myr/old-grand-library": LIBRARY_LOOK,
  "realm-of-myr/blackthorn-ballroom": BALL_LOOK,
  "realm-of-myr/blackthorn-ballroom-drake": BALL_LOOK,
  "realm-of-myr/blackthorn-stair-hall": HALL_LOOK,
  "realm-of-myr/blackthorn-corridor": CORRIDOR_LOOK,
  "realm-of-myr/blackthorn-study": STUDY_LOOK,
  "realm-of-myr/blackthorn-wine-cellar": CELLAR_LOOK,
  "realm-of-myr/blackthorn-grounds": COURT_LOOK,
  "realm-of-myr/catacombs-powder": CATACOMB_LOOKS["catacombs-powder"],
  "realm-of-myr/catacombs-labyrinth": CATACOMB_LOOKS["catacombs-labyrinth"],
  "realm-of-myr/catacombs-sealed-door": CATACOMB_LOOKS["catacombs-sealed-door"],
  "realm-of-myr/catacombs-hall": CATACOMB_LOOKS["catacombs-hall"],
}

const PREVIOUS_LOOKS: Record<string, Look> = {
  "realm-of-myr/kordavos-square-dawn": grandSquare("dawn"),
  "realm-of-myr/kordavos-square-funeral": grandSquare("funeral"),
  "realm-of-myr/catacombs-powder": undercity("powder", "-7,-24,7,26", "12,16,7,58", "0,0,1.1"),
  "realm-of-myr/catacombs-labyrinth": undercity("labyrinth", "-10,-24,10,22", "-12,15,5,64", "0,0,1.2"),
  "realm-of-myr/catacombs-sealed-door": undercity("seal", "-10,-24,10,22", "-38,13,4,52", "-4.4,-20.3,1.3"),
  "realm-of-myr/catacombs-hall": undercity("hall", "-10,-24,10,25", "6,17,14,62", "0,0,1.2"),
  // White marble oaks under a painted heaven, as Opus 5.6 builds it.
  "realm-of-myr/forgotten-temple": TEMPLE_LOOK,
  "realm-of-myr/blackthorn-ballroom": mansion("ballroom", "-10,-26,13,8", -9, "6,14,15,55"),
  "realm-of-myr/blackthorn-ballroom-drake": mansion("ballroom-drake", "-10,-26,13,8", -9, "6,14,15,55"),
  "realm-of-myr/blackthorn-stair-hall": mansion("stair-hall", "-6,-18,6,1", -9, "5,19,8,60"),
  "realm-of-myr/blackthorn-corridor": mansion("corridor", "-2,-30,2,1", -15, "2,8,11,54"),
  "realm-of-myr/blackthorn-study": mansion("study", "-5,-9,5,1", -4, "12,14,4.8,63"),
  "realm-of-myr/blackthorn-wine-cellar": mansion("wine-cellar", "-4,-22,4,3", -11, "4,13,10,60"),
  "realm-of-myr/black-market-auction": auctionHall,
  "realm-of-myr/black-market-auction-relic": auctionHall,
  "realm-of-myr/black-market-auction-sold": auctionHall,
  "realm-of-myr/silver-serpent-tavern": {
    play: true,
    buildId: "codex-6",
    silverSerpent: true,
    params: {
      paint: "0",
      isowhole: "1",
      isohaze: "1",
      isolight: "1.56",
      isofill: "0",
      figenv: "1.5",
      figrim: "bcdfff,0.38",
      bloom: "off",
      dof: "off",
    },
    atmosphere: {
      // The arch faces the water. Keep the sun low enough to rake the boards.
      sun: { direction: [-0.13, 0.4, -0.92], color: "#d1ecff", intensity: 0.96 },
      hemisphere: { sky: "#b6d6ff", ground: "#806653", intensity: 1.86 },
      fog: { color: "#70abd3", density: 0.009, start: 7 },
    },
    roomLights: [
      interiorLighting({
        fixtures: [
          { kind: "overhead", at: [-1, 3.75, 0.2], target: [-3.4, 0.76, 1.25], color: "#ffc47e", intensity: 41, distance: 8 },
          { kind: "overhead", at: [-0.5, 2.98, -6.6], target: [0.6, 0.76, -5.8], color: "#ffbf73", intensity: 19, distance: 6 },
          { kind: "wall", at: [-2.66, 2.73, -3.59], target: [-4.55, 1.72, -2.58], color: "#ffc477", intensity: 21, distance: 5 },
        ],
        lights: [
          { at: [-0.4, 3.9, -10.8], color: "#c0e6ff", intensity: 26, distance: 11, decay: 1.6 },
          { at: [3.05, 2.45, -3.24], color: "#ffcb8e", intensity: 14, distance: 7, decay: 1.6 },
          { at: [2.01, 2.61, 0.22], color: "#ffbc70", intensity: 3.2, distance: 6, decay: 1.55 },
          { at: [0.6, 0.97, -2.33], color: "#ffaf48", intensity: 0.93, distance: 1.4, decay: 2 },
        ],
        bounce: 1.06,
      }),
    ],
    surfaces: {
      oak: { ...varnish, map: "/stage/textures/wood-hewn.jpg", tint: "#dfaa78", size: [0.45, 0.81], relief: 0.021, wear: 2, nails: 1, roughness: 0.49 },
      oakDark: { ...varnish, map: "/stage/textures/wood-hewn.jpg", tint: "#b58c6b", size: [0.43, 0.86], wear: 1.6 },
      timber: { map: "/stage/textures/wood-hewn.jpg", tint: "#c3a17e", relief: 0.1, size: [0.48, 1.05], wear: 2.2 },
      ceiling: { map: "/stage/textures/wood-hewn.jpg", size: [0.5, 0.86], tint: "#74614d", wear: 2 },
      floor: { map: "/stage/textures/wood-hewn.jpg", size: [0.54, 0.86], tint: "#bfad9d", roughness: 0.62, relief: 0.012, grime: 1.3, variance: 0.41, nails: 1, wear: 2.4 },
      panel: { ...varnish, map: "/stage/textures/wood-hewn.jpg", tint: "#bc936e", size: [0.52, 0.89], wear: 2 },
      iron: { color: "#504c49", roughness: 0.42 },
      brass: { color: "#e4ac61", roughness: 0.32 },
      pewter: { color: "#b0a99e", roughness: 0.31 },
      amberSerpent: { glow: 0.28, tint: "#b48963", roughness: 0.93 },
      bottleGreen: { clearcoat: 0.75, clearcoatRoughness: 0.15 },
      bottleBrown: { clearcoat: 0.75, clearcoatRoughness: 0.15 },
      pottery: { color: "#705344", clearcoat: 0.38, clearcoatRoughness: 0.22 },
      silver: { color: "#a4adbd", roughness: 0.36, metalness: 0.78 },
      lamp: { emissive: "#ffad4c", emissiveIntensity: 2.5 },
      candleFlame: { emissive: "#ffae53", emissiveIntensity: 3.4 },
      smoke: { color: "#b1cbda", opacity: 0.05 },
    },
    open: "arrival",
    shots: {
      arrival: { iso: "-0.98,-0.65,17.604,60", isoat: "-0.3,-13,1.9" },
      counter: { iso: "-47.12,0.75,7.643,56", isoat: "5.2,-4.6,1.6" },
      chart: { iso: "68.46,-4.55,8.196,58", isoat: "-6,-4.6,2.4" },
    },
  },
  "realm-of-myr/old-grand-library": {
    buildId: "codex-6.1",
    libraryFittings: true,
    grandHall: true,
    rim: { "1749159962941": 0.14, "milos-radan": 0.55 },
    play: true,
    params: {
      paint: "0",
      isowhole: "1",
      // The candle crowns carry their own glow, keeping the full-screen blur off both tiers.
      bloom: "off",
      dof: "off",
      isolight: "1.73,0.18",
      isofill: "0.34",
      isosky: "c2d8ff",
      isohaze: "0.18",
      figenv: "0.52",
      figrim: "d4e8ff,0.28",
    },
    roomLights: [
      [
        // Sun under the dome, cool light from the high windows, candles at the reading desks and chandeliers down the nave.
        { at: [0, 7, 0.4], color: "#ffe4bd", intensity: 79, distance: 16, decay: 1.6 },
        { at: [7, 7, 4], color: "#aecfff", intensity: 47, distance: 15, decay: 1.6 },
        { at: [-7, 7, -3], color: "#bcdcff", intensity: 46, distance: 15, decay: 1.6 },
        { at: [-1.65, 1.65, 5.1], color: "#ffc07d", intensity: 9, distance: 5, decay: 1.6 },
        { at: [0, 4, -8], color: "#ffbd7c", intensity: 32, distance: 10, decay: 1.6 },
        { at: [0, 7, 9], color: "#ffc078", intensity: 32, distance: 12, decay: 1.6 },
        { at: [0, 7, 19], color: "#ffce94", intensity: 65, distance: 16, decay: 1.6 },
        { at: [0, 7, 31], color: "#ffd494", intensity: 65, distance: 16, decay: 1.6 },
      ],
      [
        // The archivist stands in cold window light beyond the closed door.
        { at: [-2.3, 1.9, -17.4], color: "#ffb870", intensity: 8, distance: 6 },
        { at: [-0.6, 1.2, -15.4], color: "#ffbc78", intensity: 6, distance: 5 },
        { at: [2.35, 1.5, -15.6], color: "#8ab4ff", intensity: 4.5, distance: 4.5 },
        { at: [0.2, 3.8, -14.6], color: "#c8c4bc", intensity: 4, distance: 7 },
        { at: [0.8, 2.4, -15.8], color: "#acccff", intensity: 8, distance: 4.5, decay: 1.6 },
      ],
    ],
    materials: {
      shaft: { opacity: 0.009 },
      shaftDome: { opacity: 0.018 },
      stoneTrim: { scale: 1.45, relief: 0.16, mossAmount: 0.04, lichenAmount: 0.01 },
      oak: { tint: "#806c59", size: [0.61, 0.94], plank: [0.31, 5.5], variance: 0.08, relief: 0.032, wear: 0.12, roughness: 0.69 },
      oakDark: { tint: "#695544", relief: 0.035, wear: 0.15, size: [0.66, 1.1] },
      floor: { a: "#44392e", b: "#5c5247", c: "#483e32", joint: 0.014, relief: 0.026, roughness: 0.79, grime: 1.2, dust: 0.34, variance: 0.65, block: [1.05, 0.68] },
      stone: { a: "#484448", b: "#5c5754", c: "#514945", mortar: "#383235", joint: 0.012, relief: 0.01 },
      soffit: { tint: "#685349", relief: 0.34 },
      leather: { color: "#10282a", roughness: 0.36 },
      doorRed: { tint: "#bb7570", roughness: 0.84 },
      paper: { color: "#d4ba8a" },
      saint: { glow: 1.85 },
    },
    shots: {
      wide: { iso: "9,10,26,65", isoat: "0,1,4" },
      wayfinder: { iso: "7,5,6.02,66", isoat: "2.24,3.59,0.8" },
      staircase: { iso: "-28,12,12,61", isoat: "9.5,-7,3.8" },
    },
  },
  // The Gates of Kordavos, the festival square inside them and the clan conflict there, as Opus 5.6 builds them.
  ...fairLooks(GATE_AND_SQUARE),
  // The three places of The Midnight Summons: a wood at night, twice, and the ranger's home the morning after. A night
  // set carries a light on its camera, which flattens a wide view, so most of it is put out (isofill) and the light
  // is the moon's alone: the set's own, and a second cool light from above that throws the trees' shadows. No lamps
  // and no shafts: the owner turned down pools and beams of light as spotlights, 2026-11-15, and asked for a darker
  // wood. A figure reflects less of its own lit room at night (figenv), or it glows.
  "realm-of-myr/old-standing-stones": {
    play: true,
    buildId: "astra-6.3",
    standingStones: {
      distance: "/stage/valkarr-forest-trail/distance.png",
      foliage: "/stage/valkarr-forest-trail/woodland.png",
      granite: "/stage/standing-stones/mossy_rock_baseColor.jpg",
      grain: "/stage/standing-stones/mossy_rock_displacement.jpg",
    },
    params: {
      isobox: "-12,-12,12,21",
      isowhole: "1",
      isohaze: "1",
      isofill: "0.57",
      isovignette: "0.3",
      paint: "0",
      bloom: "off",
      figenv: "0.29",
      figrim: "a4ceff,0.48",
    },
    shots: {
      wide: { iso: "22,21,30,42", isoat: "-1,1.8,2" },
      play: { iso: "8,33,32,27", isoat: "0,2" },
    },
    atmosphere: {
      fog: { density: 0.028, color: "#1e344c" },
      sun: { direction: [0.85, 0.8, -0.08], color: "#accfff", intensity: 2.65 },
      hemisphere: { sky: "#7798bf", ground: "#273039", intensity: 1.06 },
      sky: { horizon: "#253956", mid: "#142543", zenith: "#040917", gain: 0.48 },
    },
    materials: {
      stone: { a: "#434547", b: "#878778", mossAmount: 0.56, lichen: "#b2b79a", lichenAmount: 1, relief: 0.31, scale: 1.65 },
      stoneBank: { a: "#343d43", b: "#838373", mossAmount: 0.65, lichenAmount: 1, relief: 0.35, scale: 1.45 },
      grass: { base: "#415438", tip: "#729055", backlight: 0.52 },
      grassTall: { base: "#394d30", tip: "#668b49", backlight: 0.58 },
      ground: { grass: "#384b30", grassDark: "#1a281e", moss: "#415634", litterAmount: 0.52, relief: 1.1 },
      mist: { color: "#648cb4", opacity: 0.32 },
      water: { color: "#071525", ripple: 0.88, reflect: 4.4 },
    },
    trees: {
      files: "/stage/trees",
      near: [0, 3],
      rings: [13, 30],
      thin: [48, 0.34],
      taller: 1.25,
      kinds: { oak: 0.38, pine: 0.3, ash: 0.22, dead: 0.1 },
      hero: { "river-oak": "oak" },
      tint: { "*": "#687569", bark: "#858079" },
    },
  },
  "realm-of-myr/valkarr-forest-trail": {
    play: true,
    buildId: "astra-6.3",
    // These paths also go into each encounter's download list in the desktop package.
    valkarr: {
      soil: "/stage/valkarr-forest-trail/mud_forest_baseColor.jpg",
      soilNormal: "/stage/valkarr-forest-trail/mud_forest_normal.jpg",
      duff: "/stage/valkarr-forest-trail/forest_leaves_02_baseColor.jpg",
      foliage: "/stage/valkarr-forest-trail/woodland.png",
      distance: "/stage/valkarr-forest-trail/distance.png",
      granite: "/stage/standing-stones/mossy_rock_baseColor.jpg",
      grain: "/stage/standing-stones/mossy_rock_displacement.jpg",
    },
    params: {
      isobox: "-12,-15,12,22",
      isowhole: "1",
      isohaze: "1",
      isofill: "0.68",
      isovignette: "0.36",
      paint: "0",
      bloom: "off",
      figenv: "0.2",
      figrim: "a4c3ef,0.46",
    },
    rim: { owlbear: 0.32 },
    shots: {
      // From the trail, low, looking up the great oak against the moon, with the clearing beyond the fallen log.
      arrival: { iso: "9,-17.6,20.2,62", isoat: "0.5,0,7" },
      // Back down the trail and above head height: the oak, the trail and the clearing.
      wide: { iso: "6,14,44,36", isoat: "0.5,1,2.5" },
      // From over the trail, looking down on where it is fought out.
      play: { iso: "8,32,36,26", isoat: "0.5,2.5" },
    },
  },
  // The morning after the meeting at the stones.
  "realm-of-myr/thalberns-forest-home": {
    play: true,
    buildId: "astra-6.3",
    forestHome: {
      finish: "weathered",
      canvas: "/stage/textures/sail-canvas.jpg",
      woods: "/stage/textures/home-woods.webp",
      moss: "/stage/standing-stones/mossy_rock_baseColor.jpg",
      stone: "/stage/textures/stone-field.jpg",
      relief: "/stage/textures/stone-field-normal.jpg",
      oak: "/stage/textures/wood-hewn.jpg",
      grain: "/stage/textures/wood-hewn-normal.jpg",
      foliage: "/stage/valkarr-forest-trail/woodland.png",
    },
    params: {
      isobox: "-14,-14,14,22",
      isowhole: "1",
      isoclear: "0,14,7;0.5,22,8;2,30,8",
      isohaze: "1",
      isosoft: "3",
      isolight: "1.08,0.18",
      isosky: "bed5e9",
      isolamps: "1.05,2.35,-2.51,2.05,1.65,ffad56",
      paint: "0",
      bloom: "on",
      figenv: "0.25",
      figrim: "ffdfa9,0.12",
      isovignette: "0.22",
    },
    tint: { thalbern: "#eee6dd" },
    shots: { wide: { iso: "-31,21,26,40", isoat: "0,-3,1.8" }, play: { iso: "17,28,22,32", isoat: "0,-1,1.4" } },
    atmosphere: {
      // Both endings already show the morning after the long rest.
      fixedHour: 8,
      sun: { direction: [0.39, 0.49, 0.88], color: "#ffd395", intensity: 5.6, shadow: { left: -18, right: 18, top: 18, bottom: -18, near: 10, far: 420 } },
      // Sun through gaps in the canopy at the threshold, the bend and the clearing.
      // Keep all three parallel to the sun. Its shadow map already covers the path.
      spots: [
        { at: [3.8, 4.9, 7.1], target: [-0.1, 0, -1.7], color: "#ffcb81", angle: 3.6, intensity: 6, distance: 24, decay: 0, castShadow: false },
        { at: [4.45, 4.9, 14.9], target: [0.55, 0, 6.1], color: "#ffcf88", angle: 4.8, intensity: 7, distance: 24, decay: 0, castShadow: false },
        { at: [-2.8, 4.9, 13.4], target: [-6.7, 0, 4.6], color: "#ffcf88", angle: 7, intensity: 6, distance: 24, decay: 0, castShadow: false },
      ],
      hemisphere: { sky: "#c6e1ff", ground: "#796246", intensity: 1.04 },
      fog: { start: 13, density: 0.014, color: "#678e91" },
      post: { hud: 0.16, bloomThreshold: 1.2, bloomStrength: 0.09, saturation: 0.98 },
      grade: "neutral",
      wind: 0.33,
    },
    materials: {
      stone: { a: "#47463c", b: "#6b7069", moss: "#283820", mossLight: "#576130", mossAmount: 0.45, lichenAmount: 0.95, relief: 0.18, scale: 1.7 },
      grass: { base: "#324329", tip: "#808f43", backlight: 0.34 },
      ground: { grass: "#354621", grassDark: "#23341e", moss: "#455730", dry: "#716039", dirt: "#493a29", litterAmount: 0.63, relief: 1.2 },
    },
    trees: {
      files: "/stage/trees",
      near: [0, 0],
      rings: [16, 27],
      thin: [48, 0.4],
      girth: [0.72, 0.91],
      taller: 1.05,
      tint: { "*": "#c7c999", bark: "#bcae97" },
      beyond: { count: 200, from: 40, to: 90, height: [14, 26], leaves: 0.25 },
      under: { count: 80, from: 15, to: 40, shapes: { sapling1: 0.5, pine4: 0.4, dead2: 0.1 }, height: [3, 8] },
      bark: { roots: true, moss: "#454e28", stubs: 2 },
      hero: { "front-oak": "oak4" },
      kinds: { oak: 0.28, ash: 0.2, aspen: 0.15, pine: 0.32, dead: 0.05 },
    },
  },
  // The four places of Covert Cargo, played as the sets already build them: their own sun, sky and haze, with the
  // cast standing as figures. `isohaze` 1 keeps all of the set's haze, where a look seen from afar keeps less.
  // Covert Cargo's river pier, with the tug and after it has gone, as Opus 5.6 builds it.
  ...BERTH_LOOKS,
  "realm-of-myr/kordavos-riverfront": riverfront,
  "realm-of-myr/old-forest-path": {
    play: true,
    params: { paint: "0", isobox: "-14,-14,14,14", isowhole: "1", isohaze: "1", bloom: "on" },
    shots: { wide: { iso: "20,25,40,30" } },
  },
  // Where the same adventure ends by the river. No scene opens on it yet.
  "realm-of-myr/valkarr-riverside": RIVERSIDE_LOOK,
  // The Marquis Road of The Road to Kordavos, played as the sets already build them: their own sun, sky and haze,
  // with the cast standing as figures.
  "realm-of-myr/marquis-road": {
    surfaces: {
      leaves: { backlight: 0.78 },
      leavesLight: { backlight: 0.72 },
      road: { wetness: 0.42 },
      rut: { wetness: 0.58 },
      wagonCanvas: { sheen: 0.35, sheenRoughness: 0.8 },
    },
    play: true,
    params: { paint: "0", isobox: "-20,-20,20,24", isowhole: "1", isohaze: "1", bloom: "on" },
    shots: { wide: { iso: "20,25,45,30", isoat: "0,4" } },
  },
  // Borina's table, in a late sun that comes through the giants in pools. The set's own sun stood high over a closed
  // canopy, so the place was one flat shade and the table, the cloth and the bark by it never saw it. Here the sun is
  // lower, warmer and three times as strong, and from where the edge of one of its pools crosses the table and a
  // limb's shadow crosses the trunk behind it: with the table whole in the pool the shot read as flat. The light from all
  // round is cooler and about half what it was, so shade stays shade: at the set's own it was a pale wash and the
  // pools did not read. One leaf mass in four throws no shadow, which is what lets the pools through: with all of them
  // the floor was dark, and with half it was a lawn. The haze is thinner and starts farther off, so the near wood is
  // not a grey wall behind the tree. The turf's relief is halved, since raking sun drew it as a weave, and the bark
  // and the moss on the roots are darker, since in sun the set's own went the colour of sandstone. A lamp at the
  // lantern throws its pool on the bark beside it.
  "realm-of-myr/marquis-road-fortune": {
    play: true,
    params: { paint: "0", isobox: "-16,-16,16,16", isowhole: "1", isohaze: "1", bloom: "on", isolight: "1.08", isosoft: "1.5", isolamps: "-6.1,1.76,-0.7,12,5" },
    atmosphere: {
      sun: { direction: [0.47, 0.645, -0.6], color: "#ffdcae", intensity: 9 },
      hemisphere: { sky: "#8fb07c", ground: "#1e2818", intensity: 0.52 },
      fog: { color: "#7c8a4e", density: 0.008, start: 20 },
      environment: 0.24,
    },
    materials: {
      leavesLight: { shadow: false },
      ground: { relief: 0.45, grass: "#3f6426", grassDark: "#24401a", dry: "#56602e" },
      bark: { tint: "#a8917a" },
      rootMoss: { moss: "#22401a", mossLight: "#3f6a22", lichenAmount: 0 },
    },
    shots: { wide: { iso: "20,25,36,30", isoat: "-3,-2" } },
  },
  "realm-of-myr/kordavos-black-market": {
    buildId: "codex-6",
    play: true,
    params: {
      paint: "0", isowhole: "1", isohaze: "1", isobox: "-14,-36,15,20",
      isolight: "1.08", isofill: "0.6", figenv: "0.8", figrim: "abcbff,0.39", dof: "off", bloom: "on",
    },
    atmosphere: {
      sun: { color: "#9abef6", intensity: 0.86 },
      hemisphere: { sky: "#a6c6ef", ground: "#967363", intensity: 1.05 },
      fog: { color: "#4c627d", density: 0.044, start: 6 },
      fill: { color: "#d5e0ff" },
      glow: "#ff9b51",
      contrast: { cool: 0.5, warm: 0.5, flicker: 0.6 },
    },
    // A lane walked by hundreds each night: dirt between the stalls, and packing straw kicked under them.
    ground: {
      materials: ["cobbles", "gutter", "ground"],
      clean: ["void"],
      box: [-15, -38, 16, 21],
      mud: 0.52, colors: ["#30271f", "#6f5c48"], reach: 0.7, splash: 0.26, damp: 0.5, contact: 0.7,
      scatter: [
        { kind: "pebble", density: 14, edge: 0.85, size: 0.8, colors: ["#66625c", "#776f65", "#5c5a5e"] },
        { kind: "chip", density: 8, edge: 0.75, colors: ["#6b4a37", "#7a5a3c", "#5b5058"] },
        { kind: "leaf", density: 5, edge: 0.85, size: 1.2, colors: ["#6a4a24", "#4c3a22", "#57482c"] },
        { kind: "straw", density: 50, edge: 0.55, colors: ["#94814e", "#76673f", "#5d4f30"] },
        { kind: "tuft", density: 8, edge: 0.98, colors: ["#1a2416", "#4d5d38"] },
      ],
    },
    // The court uses a separate rig. The bracket grazes the folds and the open sky lights the party.
    roomLights: [interiorLighting({
      fixtures: [
        { kind: "wall", at: [1.35, 2.14, 7.34], target: [0.1, 1.42, 6.38], angle: 83, color: "#ffb563", intensity: 10, distance: 4.8 },
      ],
      lights: [
        { at: [1.58, 2.17, 7.15], color: "#ffb563", intensity: 1.7, distance: 2.5 },
        { at: [-1.72, 2.15, 9.1], color: "#ffb979", intensity: 9, distance: 5.2 },
        { at: [0, 4, 12.2], color: "#a2c9ff", intensity: 19, distance: 10 },
        { at: [0.6, 4, 17], color: "#7399d8", intensity: 11, distance: 9 },
      ],
      bounce: 0.44,
    })],
    blackMarket: {
      bead: { type: "metal", color: "#955424", metalness: 0.55, roughness: 0.32 },
      cobbles: {
        type: "image", footstep: "stone", map: "/stage/textures/market-setts.jpg", normal: "/stage/textures/market-setts-normal.jpg",
        roughnessMap: "/stage/textures/market-setts-arm.jpg", size: [2.1, 2.1], tint: "#979aa0", relief: 1.1,
        roughness: 0.58, clearcoat: 0.4, clearcoatRoughness: 0.3, antiTile: 0.85,
      },
      timber: { type: "painted", map: "/stage/textures/wood-hewn.jpg", tint: "#8b715c", size: [0.48, 1.6], plank: [0, 40], relief: 0.032, wear: 1.7 },
      table: { type: "painted", map: "/stage/textures/wood-hewn.jpg", tint: "#b99267", size: [0.38, 1.25], plank: [0.16, 1.7], nails: 0.6, relief: 0.027, wear: 1.55 },
      stone: {
        type: "image", map: "/stage/textures/stone-field.jpg", normal: "/stage/textures/stone-field-normal.jpg",
        roughnessMap: "/stage/textures/stone-field-arm.jpg", size: [2.9, 2.9], tint: "#958e84", relief: 1.12, antiTile: true,
      },
    },
    surfaces: {
      lamp: { emissive: "#ffad53", emissiveIntensity: 2.6 },
      globe: { emissive: "#ffb964", emissiveIntensity: 2.1 },
      ...Object.fromEntries(["Red", "Green", "Blue", "Amber", "Violet"].map(hue => [`potion${hue}`, { emissiveIntensity: 0.045, roughness: 0.21 }])),
      smoke: { color: "#687da0", opacity: 0.09 },
      brass: { color: "#dfab63", metalness: 0.63 },
      gold: { color: "#ffcc64", metalness: 0.54, roughness: 0.35 },
      shutter: { map: "/stage/textures/wood-hewn.jpg" },
      door: { map: "/stage/textures/wood-hewn.jpg", tint: "#917055", nails: 1, wear: 2, relief: 0.03 },
      curtainGold: { map: "/stage/textures/market-jacquard.jpg", color: "#bdaf96", amp: 0.1 },
      curtainWine: { map: "/stage/textures/market-jacquard.jpg", color: "#dfbfe7", amp: 0.08 },
      tablecloth: { map: "/stage/textures/market-jacquard.jpg", color: "#ac96ab" },
      ...Object.fromEntries(["tentRust", "tentWine", "tentOchre", "tentGreen", "tentBlack", "tentTeal", "tentPlum", "canvasOld"].map(name => [name, { canvas: true }])),
    },
    open: "arrival",
    shots: {
      arrival: { iso: "0,9,6,54", isoat: "0,7,1.55" },
      charms: { iso: "-32,16,4.5,58", isoat: "1.45,1.2,1.3" },
      covered: { iso: "0,9,7,58", isoat: "0,-12,1.45" },
      facade: { iso: "0,6,8,60", isoat: "0,-35,2.8" },
    },
  },
  "realm-of-myr/kordavos-watchhouse-cell": {
    buildId: "codex-6.1",
    play: true,
    watchhouse: {
      grate: "/stage/blackthorn/grate.glb",
      materials: {
        ground: {
          type: "image", footstep: "stone", map: "/stage/textures/market-setts.jpg", normal: "/stage/textures/market-setts-normal.jpg",
          roughnessMap: "/stage/textures/market-setts-arm.jpg", size: [6.4, 5.8], tint: "#88909c", roughness: 0.47, relief: 0.71,
        },
        stone: {
          type: "image", map: "/stage/textures/stone-old.jpg", normal: "/stage/textures/stone-field-normal.jpg",
          size: [3.3, 3.3], tint: "#aaa9ae", relief: 0.92, roughness: 0.87,
        },
        table: {
          type: "painted", map: "/stage/textures/wood-hewn.jpg", tint: "#c08a62", size: [0.38, 1.35],
          plank: [0.22, 3.6], nails: 0.7, relief: 0.024, wear: 1.6, roughness: 0.54,
        },
        parchment: { type: "image", map: "/stage/textures/sail-canvas.jpg", size: [0.8, 0.8], tint: "#ffe4bc" },
        paperEdge: { type: "plain", color: "#bda37b" },
        ashlar: {
          type: "image", map: "/stage/textures/stone-field.jpg", normal: "/stage/textures/stone-field-normal.jpg",
          size: [1.34, 1.34], tint: "#aab7ca", relief: 1.34, roughness: 0.76,
        },
        brass: { type: "metal", color: "#dc962f", metalness: 0.78, roughness: 0.41 },
        pane: { type: "glass", form: "seeded", color: "#ffbc70", opacity: 0.22, emissive: "#ff922e", emissiveIntensity: 0.65 },
      },
    },
    edit: { lamp: { glazed: true }, cellDoor: { fitted: true }, pallet: { tied: true } },
    atmosphere: { post: { bloomStrength: 0.073, bloomThreshold: 1.65 } },
    surfaces: {
      timber: { tint: "#d6b18f", size: [0.35, 1.47], relief: 0.04, wear: 1.7, nails: 0.7 },
      iron: { tint: "#b7b9c3", metalness: 0.48, roughness: 0.42 },
      flame: { emissiveIntensity: 3 },
    },
    roomLights: [interiorLighting({
      fixtures: [
        { kind: "overhead", at: [-0.28, 2.19, 0.55], target: [0, 0.35, 1.9], angle: 73, color: "#ffbe72", intensity: 13, distance: 6, shadowIntensity: 0.87 },
        { kind: "overhead", at: [-0.48, 2.22, 0.35], target: [0.78, 0.98, -2.42], color: "#ffcd88", intensity: 19, distance: 6.5, shadowIntensity: 0.85 },
        { kind: "wall", at: [-0.32, 2.22, -0.75], target: [-0.36, 2.15, -4], color: "#ffb767", intensity: 11, distance: 5.1, angle: 34 },
      ],
      lights: [
        { at: [-0.48, 2.42, 0.53], color: "#ffb05b", intensity: 2.9, distance: 6.4 },
        { at: [-2.24, 2.53, -3.6], color: "#86b9ff", intensity: 5, distance: 5 },
        { at: [1.5, 2.45, 4.9], color: "#96bfff", intensity: 7.7, distance: 6.4 },
        { at: [-2.17, 1.92, 3.55], color: "#a1c1ee", intensity: 2.9, distance: 4.6 },
        { at: [0.15, 2.1, -1.6], color: "#ffc780", intensity: 2.2, distance: 3.9 },
        { at: [2.7, 1.7, -3.1], color: "#91acda", intensity: 0.64, distance: 3.4 },
      ],
      bounce: 0.74,
    })],
    params: {
      paint: "0", isowhole: "1", isofill: "0", isolight: "1.65", isohaze: "1",
      figenv: "1.55", figrim: "e3daff,0.23", bloom: "on", dof: "off",
    },
    open: "cell",
    shots: {
      cell: { iso: "-4.38,3.2,5.91,58", isoat: "0,-0.72,1.27" },
      lock: { iso: "-29.42,2.62,1.53,39", isoat: "-0.32,-0.55,1.14" },
      captain: { iso: "-32.68,10.2,1.92,40", isoat: "0.84,-2.51,1.08" },
      pallet: { iso: "101,34.07,2.21,50", isoat: "-2.84,4.22,0.2" },
    },
  },
  "realm-of-myr/kordavos-lower-districts": {
    buildId: "codex-6",
    play: true,
    params: {
      paint: "0", isowhole: "1", isohaze: "1", isobox: "-26,-82,3,13",
      isolight: "1.08", isofill: "0.67", isosoft: "4", figenv: "0.85", figrim: "bde1ff,0.33", dof: "off", bloom: "on",
    },
    atmosphere: {
      sun: { direction: [-0.12, 0.48, -0.91], color: "#ccddf4", intensity: 1.26 },
      hemisphere: { sky: "#b1d0ee", ground: "#806e60", intensity: 1.48 },
      sky: { horizon: "#a8c2ce", mid: "#73869d", zenith: "#465669", gain: 0.71 },
      fog: { color: "#8096a9", density: 0.017, start: 8 },
      fill: { color: "#e2eeff" },
      glow: "#9cb6cc",
      contrast: { cool: 0.4, warm: 0.7, flicker: 0.5 },
    },
    // Nobody sweeps here: deep mud at the walls, straw off the carts, broken crocks, and weeds where no one treads.
    ground: {
      materials: ["cobbles", "gutter", "ground"],
      box: [-32, -78, 4, 14],
      mud: 0.62, colors: ["#352c22", "#786852"], reach: 0.85, splash: 0.4, damp: 0.7, contact: 0.7,
      scatter: [
        { kind: "pebble", density: 22, edge: 0.85, size: 0.8, colors: ["#6d6960", "#7f786b", "#625f5c"] },
        { kind: "chip", density: 10, edge: 0.75, colors: ["#7a4c36", "#8a7458", "#5b5750"] },
        { kind: "leaf", density: 8, edge: 0.85, size: 1.2, colors: ["#6a4a24", "#5d5a2c", "#4c3a22"] },
        { kind: "straw", density: 44, edge: 0.55, colors: ["#94814e", "#76673f", "#5d4f30"] },
        { kind: "tuft", density: 26, edge: 0.98, size: 1.1, colors: ["#1e2a18", "#66794a"] },
      ],
    },
    lowerDistricts: {
      cobbles: {
        type: "image", footstep: "stone", map: "/stage/textures/market-setts.jpg", normal: "/stage/textures/market-setts-normal.jpg",
        roughnessMap: "/stage/textures/market-setts-arm.jpg", size: [2.24, 2.24], tint: "#878685", relief: 0.92,
        roughness: 0.51, clearcoat: 0.45, clearcoatRoughness: 0.23, antiTile: 0.9,
      },
      stone: {
        type: "image", map: "/stage/textures/plaster-lime.jpg", normal: "/stage/textures/plaster-lime-normal.jpg",
        roughnessMap: "/stage/textures/plaster-lime-arm.jpg", aoMap: "/stage/textures/plaster-lime-arm.jpg",
        size: [3.2, 3.2], tint: "#918b78", relief: 1.22, antiTile: true,
      },
      dark: {
        type: "image", map: "/stage/textures/stone-field.jpg", normal: "/stage/textures/stone-field-normal.jpg",
        roughnessMap: "/stage/textures/stone-field-arm.jpg", size: [1.34, 1.34], tint: "#626858", relief: 1.25, antiTile: true,
      },
      crate: { type: "painted", map: "/stage/textures/boards-weathered.jpg", tint: "#b0906f", size: [0.46, 1.25], plank: [0.18, 1.2], wear: 1.4, relief: 0.028, nails: 0.64 },
      crateDark: { type: "painted", map: "/stage/textures/wood-hewn.jpg", tint: "#786048", size: [0.43, 1.2], plank: [0, 40], relief: 0.026 },
      timber: { type: "painted", map: "/stage/textures/wood-hewn.jpg", tint: "#806451", size: [0.38, 1.6], plank: [0, 40], wear: 1.8, relief: 0.035, grime: 0.76 },
    },
    surfaces: {
      gutter: { a: "#545558", b: "#666364", c: "#393d40", joint: 0.014, wetness: 0.93, dust: 0, relief: 0.024, roughness: 0.46 },
      plaster: { a: "#a59d83", b: "#c2b79f", moss: "#465432", mossAmount: 0.43, relief: 0.39, wetness: 0.27 },
      plasterB: { a: "#83775e", b: "#b39d81", mossAmount: 0.51, relief: 0.44, wetness: 0.32 },
      stoneTrim: { mossAmount: 0.52, relief: 0.69, wetness: 0.5 },
      door: { map: "/stage/textures/boards-weathered.jpg", tint: "#95785d", nails: 1, wear: 2, relief: 0.034 },
      lamp: { emissive: "#ffb454", emissiveIntensity: 4.8 },
      windowLit: { emissive: "#ffad55", emissiveIntensity: 1.16 },
      shopLit: { emissive: "#ed8c41", emissiveIntensity: 0.64 },
      gilt: { color: "#e1ac59", metalness: 0.47 },
      signDagger: { roughness: 0.62, glow: 0.12 },
      signSerpent: { roughness: 0.85, tint: "#bbd5ed", glow: 0.36 },
      linen: { map: "/stage/textures/sail-canvas.jpg", color: "#e5dabf" },
      linenB: { map: "/stage/textures/sail-canvas.jpg", color: "#c3baa1" },
    },
    open: "arrival",
    shots: {
      arrival: { iso: "-5,14,9,58", isoat: "0,4,1.6" },
      crossing: { iso: "5,24,6.2,58", isoat: "-0.35,-2.5,1" },
      passage: { iso: "90,12,6,55", isoat: "-15,-7.5,1.15" },
    },
  },
  "realm-of-myr/kordavos-night-lanes": {
    buildId: "codex-6",
    play: true,
    nightLanes: true,
    tint: NIGHT_PARTY,
    params: {
      paint: "0", isowhole: "1", isohaze: "1", isobox: "-21,-78,21,24",
      isolight: "1.04", isofill: "0.72", isosoft: "3", isovignette: "0.41",
      figenv: "0.36", figrim: "b4e4f5,0.2", dof: "off", bloom: "on",
      // The lamps at the turn and in the blind alley have no pool in the base set.
      isolamps: "2.55,2.26,1.5,6,6,ffbb74;9.5,2.17,-3.08,9,5,ffb762",
    },
    atmosphere: {
      sun: { direction: [0.008, 0.42, -0.93], color: "#caeeff", intensity: 1.04 },
      hemisphere: { sky: "#99bfd0", ground: "#566674", intensity: 1.09 },
      sky: { horizon: "#9abfc8", mid: "#527c8c", zenith: "#17293e", moon: 2.1, clouds: 0.42 },
      fog: { color: "#52737b", density: 0.03, start: 8 },
      glow: "#b6e1df",
      fill: { color: "#c3dceb" },
      contrast: { cool: 0.5, warm: 0.7, flicker: 0.6 },
    },
    ground: NIGHT_GROUND,
    surfaces: NIGHT_STREET,
    open: "lanes",
    shots: {
      lanes: { iso: "-1.30,-5.12,53.23,54", isoat: "0.3,-40,6.4" },
      crossing: { iso: "7.59,-1.26,13.62,56", isoat: "-0.8,-26,1.9" },
      sideAlley: { iso: "-90,-0.92,12.4,56", isoat: "14,-6,1.8" },
      bridge: { iso: "2.45,-9.72,14.22,58", isoat: "0,-46,4" },
    },
  },
  "realm-of-myr/silverhand-hideout": {
    buildId: "codex-6",
    play: true,
    tint: NIGHT_PARTY,
    params: {
      paint: "0", isowhole: "1", isohaze: "1",
      isolight: "1.17", isofill: "0", isovignette: "0.32", figenv: "0.64",
      figrim: "94d2dd,0.28", dof: "off", bloom: "on",
    },
    atmosphere: {
      sun: { intensity: 0 }, hemisphere: { intensity: 0 },
      fog: { color: "#233641", density: 0.024, start: 4 }, glow: "#ffc479",
    },
    roomLights: [interiorLighting({
      fixtures: [
        // The entry lamp washes the party. Light leaking through the boards crosses the captain's chair.
        { kind: "overhead", at: [-0.6, 1.79, -1.02], target: [0.2, 0.68, -3.8], intensity: 7, distance: 6, color: "#ffbe7e" },
        { kind: "wall", at: [-2.96, 2.04, -7.7], target: [0.3, 0.95, -8.58], intensity: 24, distance: 6, color: "#77dbf0" },
        { kind: "wall", at: [0.69, 1.8, -10.36], target: [0.58, 1.42, -11], intensity: 1.1, distance: 2.5, color: "#ffae51" },
      ],
      lights: [
        { at: [-0.12, 1.02, -7.64], color: "#ffb659", intensity: 0.56, distance: 2.5 },
        { at: [1.83, 1.52, -8.68], color: "#ffc68b", intensity: 4.4, distance: 3.2 },
        { at: [0.69, 2.04, -7.58], color: "#56cfe4", intensity: 7.6, distance: 4.2 },
        { at: [1.67, 1.65, -4.36], color: "#7dbbcc", intensity: 6.3, distance: 5.6 },
        { at: [-1.47, 1.64, -1.8], color: "#98d2ed", intensity: 4.4, distance: 5.3 },
        { at: [-0.48, 1.58, -4.52], color: "#ffc788", intensity: 5.1, distance: 4.2 },
      ],
      bounce: 0.74,
    })],
    silverhandHideout: {
      timber: { type: "painted", map: "/stage/textures/wood-hewn.jpg", tint: "#977555", size: [0.36, 1.54], plank: [0, 40], wear: 1.75, relief: 0.024 },
      table: { type: "painted", map: "/stage/textures/wood-hewn.jpg", tint: "#af855b", size: [0.48, 1.5], plank: [0.25, 4.4], wear: 1.92, relief: 0.022, roughness: 0.65, clearcoat: 0.35, clearcoatRoughness: 0.35 },
      crate: { type: "painted", map: "/stage/textures/crate-oak.jpg", tint: "#c29a75", size: [0.65, 1.1], plank: [0.18, 1.3], nails: 0.8, relief: 0.025 },
      crateDark: { type: "painted", map: "/stage/textures/wood-hewn.jpg", tint: "#825e41", size: [0.36, 1.1], plank: [0, 40], wear: 1.65, relief: 0.019 },
      leatherRed: { type: "image", map: "/stage/textures/rust-coarse.jpg", tint: "#90482e", size: [0.24, 0.24], roughness: 0.58, shade: true },
    },
    surfaces: {
      deck: { tint: "#99826d", grime: 0.88, nails: 0.83, wear: 1.7, relief: 0.038 },
      weatherboard: { tint: "#9e907f", grime: 0.94, wear: 1.65, relief: 0.035 },
      ceilingBoards: { grime: 1.1, tint: "#716453" },
      whiskey: { color: "#301707", roughness: 0.13 },
      windowLit: { emissive: "#9de5ff", emissiveIntensity: 1.25 },
      flame: { emissive: "#ffc176", emissiveIntensity: 1.8 },
      lamp: { emissive: "#ffbc5e", emissiveIntensity: 2.8 },
      candleFlame: { emissive: "#ffcc74", emissiveIntensity: 6.5 },
      brass: { color: "#b58a52", metalness: 0.79, roughness: 0.35 },
      linen: { map: "/stage/textures/sail-canvas.jpg", color: "#403f3a", amp: 0.01 },
    },
    open: "room",
    shots: {
      room: { iso: "3.62,4.33,7.94,44", isoat: "0,-8.6,1" },
      table: { iso: "-16.70,12.16,4.27,50", isoat: "0.3,-7.4,0.8" },
      crates: { iso: "-128.29,5.90,4.87,54", isoat: "2.8,-3,1" },
    },
  },
  "realm-of-myr/blackthorn-grounds": {
    buildId: "codex-6",
    play: true,
    tint: NIGHT_PARTY,
    params: {
      paint: "0", isowhole: "1", isohaze: "1", isobox: "-32,-36,32,27",
      isolight: "1.13", isofill: "0.94", isosoft: "3", isovignette: "0.32",
      figenv: "0.5", figrim: "b8d9ff,0.42", dof: "off", bloom: "on",
    },
    atmosphere: {
      sun: { direction: [-0.45, 0.8, 0.39], color: "#bfdfff", intensity: 1.36 },
      hemisphere: { sky: "#90b6df", ground: "#514854", intensity: 0.97 },
      sky: { horizon: "#8aacc4", mid: "#35547a", zenith: "#12243c", gain: 0.31, moon: 1.8, clouds: 0.32 },
      fog: { color: "#48617c", density: 0.012, start: 15 },
      fill: { color: "#cedcf0" },
    },
    blackthorn: {
      lid: "/stage/blackthorn/grate.glb", hemp: "/stage/textures/rope-hemp.jpg",
      materials: {
        cobbles: {
          type: "image", footstep: "stone", map: "/stage/textures/market-setts.jpg", normal: "/stage/textures/market-setts-normal.jpg",
          roughnessMap: "/stage/textures/market-setts-arm.jpg", size: [2.8, 2.8], tint: "#aba6a2", roughness: 0.47, relief: 0.91, antiTile: 0.72,
          clearcoat: 0.41, clearcoatRoughness: 0.42,
        },
        oldWall: {
          type: "image", map: "/stage/textures/stone-field.jpg", normal: "/stage/textures/stone-field-normal.jpg",
          roughnessMap: "/stage/textures/stone-field-arm.jpg", size: [2.7, 2.7], tint: "#a6aaa1", relief: 1.2, roughness: 0.86, antiTile: 0.42,
        },
        hinge: {
          type: "image", map: "/stage/textures/rust-coarse.jpg", normal: "/stage/textures/rust-coarse-normal.jpg",
          size: [0.48, 0.48], tint: "#968471", roughness: 0.57, metalness: 0.62,
        },
        walk: {
          type: "rock", a: "#afa999", b: "#c1bca9", mossAmount: 0.056, lichenAmount: 0.12, relief: 0.64, scale: 0.49,
        },
        gravel: {
          type: "rock", a: "#7c766a", b: "#b0aea4", mossAmount: 0.16, lichenAmount: 0.13, relief: 0.66, scale: 0.31,
        },
        leaves: { type: "foliage", color: "#688554", map: "/stage/textures/leaves-broad.webp", shadow: false, sway: 0.18 },
        leavesDark: { type: "foliage", color: "#375847", map: "/stage/textures/leaves-oak.webp", shadow: false },
        bronze: { type: "metal", color: "#d59847", roughness: 0.33, metalness: 0.73 },
        fanlight: { type: "plain", color: "#59230d", emissive: "#ffad54", emissiveIntensity: 1.6 },
        glove: { type: "plain", color: "#382820", roughness: 0.73 },
        poison: { type: "plain", color: "#68833b", emissive: "#94ec52", emissiveIntensity: 0.85 },
      },
    },
    surfaces: {
      ashlar: { a: "#c3b8a7", b: "#e0d7c6", c: "#b9b4ab", grime: 0.68, relief: 0.018 },
      ashlarTrim: { a: "#ebe1cf", b: "#ccc1ac", c: "#e0d6c4", grime: 0.42 },
      roof: { a: "#243344", b: "#334055", c: "#232539", relief: 0.044, wetness: 0.31 },
      lamp: { emissiveIntensity: 3.25 },
      windowWarm: { emissive: "#ff984e", emissiveIntensity: 0.88 },
    },
    open: "mansion",
    shots: {
      wide: { iso: "29,31,66,52", isoat: "0,-2,4" },
      garden: { iso: "34,34,25,48", isoat: "18,-6,1" },
      grate: { iso: "-44,33,5.3,48", isoat: "23.7,-9.4,0.3" },
    },
  },
  "realm-of-myr/kordavos-ambush-lanes": {
    buildId: "codex-6",
    play: true,
    ambushLanes: true,
    tint: NIGHT_PARTY,
    params: {
      paint: "0", isowhole: "1", isohaze: "1", isobox: "-21,-78,21,24",
      isolight: "1.08", isofill: "0.86", isosoft: "3", isovignette: "0.36",
      figenv: "0.4", figrim: "adcce0,0.3", dof: "off", bloom: "on",
      // Lantern spill on the embedded shaft and the side lane. Cold light across both parapets.
      isolamps: "-2.06,2.12,-0.4,4,3.6,ffbc78;9.5,2.2,-1.45,7,6,ffbd69;-3.18,13.65,-0.24,10,2.65,c1e3ff;2.1,14,-10.4,5,4,b5dcff",
    },
    atmosphere: {
      sun: { direction: [0.02, 0.29, -0.96], color: "#c5e7fa", intensity: 1.1 },
      hemisphere: { sky: "#94b9cf", ground: "#526574", intensity: 1.04 },
      sky: { horizon: "#91aebe", mid: "#4f7287", zenith: "#1b2b43", gain: 0.2, moon: 1.8, clouds: 0.24 },
      fog: { color: "#516b7b", density: 0.03, start: 8 },
      glow: "#b5d3e1",
      fill: { color: "#c3dceb" },
      contrast: { cool: 0.5, warm: 0.7, flicker: 0.6 },
    },
    ground: NIGHT_GROUND,
    surfaces: {
      ...NIGHT_STREET,
      stoneTrim: { ...NIGHT_STREET.stoneTrim, a: "#50545a", b: "#70737b", scale: 0.66, mossAmount: 0.24 },
      roof: { a: "#384655", b: "#435061", c: "#343e4a", joint: 0.014, grime: 0.66, relief: 0.045, wetness: 0.43 },
      arrowShaft: { color: "#bd9260" },
      fletching: { color: "#10131a" },
    },
    open: "lanes",
    shots: {
      lanes: { iso: "-3.93,13.17,43.44,58", isoat: "0.6,-40,4" },
      crossing: { iso: "7.59,-1.26,13.62,56", isoat: "-0.8,-26,1.9" },
      sideAlley: { iso: "-90.00,-0.92,12.40,56", isoat: "14,-6,1.8" },
      bridge: { iso: "2.45,-9.72,14.22,58", isoat: "0,-46,4" },
      spires: { iso: "0.20,-12.78,57.42,60", isoat: "0.2,-80,14" },
      arrow: { iso: "46.97,2.79,2.05,40", isoat: "-2.9,-1.2,1.5" },
    },
  },
  "realm-of-myr/kordavos-waterfront": {
    buildId: "codex-6",
    play: true,
    tint: NIGHT_PARTY,
    params: {
      paint: "0", isowhole: "1", isohaze: "1", isobox: "-16,-46,16,20",
      isolight: "1.08", isofill: "0.76", isosoft: "4", isovignette: "0.36",
      figenv: "0.38", figrim: "b3e2ef,0.27", dof: "off", bloom: "on",
    },
    atmosphere: {
      sun: { direction: [-0.29, 0.52, -0.87], color: "#c2ebff", intensity: 1.24 },
      hemisphere: { sky: "#98cce2", ground: "#546b79", intensity: 1.18 },
      sky: { horizon: "#6d99ac", mid: "#39566d", zenith: "#142139", gain: 0.54, clouds: 0.32 },
      fog: { color: "#496876", density: 0.05, start: 4, ground: { density: 0.067, height: 1.85, level: -0.65, start: 5, wisp: 0.72 } },
      glow: "#bae5ea",
      fill: { color: "#c6dce7" },
      contrast: { cool: 0.45, warm: 0.7, flicker: 0.6 },
    },
    // River silt left by the last high water, gravel and splinters along the quay, and weed at the foot of the walls.
    ground: {
      materials: ["cobbles", "flags", "ground"],
      clean: ["void"],
      box: [-22, -37, 22, 21],
      mud: 0.5, colors: ["#2b2a26", "#66604f"], reach: 0.8, splash: 0.38, damp: 0.85, contact: 0.7,
      scatter: [
        { kind: "pebble", density: 30, edge: 0.7, colors: ["#56585a", "#6a6860", "#43474b"] },
        { kind: "chip", density: 9, edge: 0.75, size: 1.1, colors: ["#5f4a38", "#75624b", "#4a4340"] },
        { kind: "straw", density: 14, edge: 0.7, colors: ["#6f6646", "#57513a", "#474532"] },
        { kind: "tuft", density: 26, edge: 0.98, size: 1.1, colors: ["#17241c", "#4d6446"] },
      ],
    },
    waterfront: {
      rustIron: {
        type: "image", map: "/stage/textures/rust-coarse.jpg", normal: "/stage/textures/rust-coarse-normal.jpg",
        roughnessMap: "/stage/textures/rust-coarse-arm.jpg", size: [0.85, 0.85], tint: "#ae9482", relief: 1.25,
        roughness: 0.86, metalness: 0.36, antiTile: true,
      },
    },
    surfaces: {
      mist: { color: "#889fab", opacity: 0.12 },
      cobbles: { stones: 0.32, joint: 0.017, worn: 1, variance: 0.92, grime: 0.62, dust: 0.08, wetness: 0.63, roughness: 0.48 },
      flags: { block: [0.67, 0.44], joint: 0.016, relief: 0.05, variance: 0.82, grime: 0.68, dust: 0.12, wetness: 0.7 },
      harbour: { color: "#14323f", ripple: 0.56, mirror: 0.42 },
      stone: { size: [1.95, 1.95], tint: "#aaafa8", roughness: 0.72 },
      stoneTrim: { a: "#675e55", b: "#847b6e", mossAmount: 0.47, relief: 0.62, wetness: 0.44 },
      weatherboard: { map: "/stage/textures/boards-weathered.jpg", tint: "#a59788", size: [0.55, 1.7], wear: 1.9, nails: 0.89, relief: 0.046, grime: 1.2 },
      timber: { a: "#45382e", b: "#5d4637", c: "#352a24", wear: 1.5, wetness: 0.4 },
      lampRed: { emissive: "#ff1608", emissiveIntensity: 3.6 },
      lamp: { emissive: "#ffbc6d", emissiveIntensity: 3.6 },
      windowLit: { emissive: "#ffc478", emissiveIntensity: 0.64 },
    },
    open: "waterfront",
    shots: {
      waterfront: { iso: "-3.55,-3.55,29.11,56", isoat: "1.4,-30,3.4" },
      hideout: { iso: "-64.11,-4.54,7.58,50", isoat: "4.4,-21.3,2.2" },
      lantern: { iso: "-127.57,-6.95,3.30,46", isoat: "4.2,-22.7,2.6" },
      quay: { iso: "3.97,-2.06,36.11,58", isoat: "-2,-60,3" },
    },
  },
  "realm-of-myr/kordavos-docks": {
    play: true,
    ...DOCKS_DRESS,
    open: "arrival",
    shots: {
      arrival: { iso: "-107.29,-4.63,55.69,62", isoat: "22,-3,6.5" },
      ship: { iso: "-40.76,-16.59,19.98,64", isoat: "10,-8,7.5" },
      warehouse: { iso: "93.01,-0.60,9.51,56", isoat: "-21,10,1.8" },
    },
  },
  "realm-of-myr/kordavos-docks-wrecked": {
    ...DOCKS_DRESS,
    play: true,
    tint: { "forest-drake": "#a3c483" },
    rim: { "forest-drake": 0.52 },
    surfaces: {
      ...DOCKS_DRESS.surfaces,
      etch: { type: "decal", color: "#211912", opacity: 0.97, roughness: 0.97 },
      runoff: { type: "decal", color: "#7c8838", opacity: 0.86, roughness: 0.19 },
      acid: { color: "#87983e", roughness: 0.24, emissiveIntensity: 0.06 },
      slag: { color: "#465032", roughness: 0.57, metalness: 0.36 },
      scorch: { color: "#30251b" },
      silk: { color: "#214e40", sheen: 0.36, sheenColor: "#bdffde" },
      silkB: { color: "#742f21", sheen: 0.38, sheenColor: "#ffbc92" },
      sailTorn: { map: DOCKS_DRESS.surfaces.sail.map, color: DOCKS_DRESS.surfaces.sail.tint },
    },
    open: "arrival",
    shots: {
      // Low on the quay behind the party, looking up past the drake and the broken crane to the Star's sails and the
      // city on its hill.
      arrival: { iso: "-79.7,-14.5,23.1,58", isoat: "8,2,7" },
      // The quay from over the harbour's end: the warehouses, the wreck of cargo and the ship along it.
      wide: { iso: "70.4,33.8,70,38", isoat: "0,2,0" },
      // The fight, from over the quay's end: the party, the drake in the wreckage, the hold it broke out of.
      play: { iso: "71.6,30.9,33.2,40", isoat: "1,5,0" },
    },
  },
  "realm-of-myr/dragonbone-inn": {
    buildId: "astra",
    // Keep Firelight's common-room rig and cameras with the longhouse furnishings.
    longhouse: { materials: inn.dressing.materials, objects: inn.dressing.objects },
    edit: { hearth: { roomEmbers: true } },
    play: true,
    // The common room carries its own lights. Its captured reflections are
    // much dimmer than the figure studio, especially on dark leather.
    params: {
      ...DRAGONBONE_ROOM.params,
      isolight: "1.69",
      isohaze: "0.06",
      isofill: "0",
      // A faint warm edge, enough to read a dark coat by. A cool one was blue glare on hair and leather (the owner, 2026-12-27).
      figenv: "2",
      figrim: "ffc890,0.12",
    },
    // The room probe supplies the bounce.
    atmosphere: {
      sun: { direction: [0.2, 0.86, 0.47], color: "#9fb4e0", intensity: 0 },
      // Off outdoors. Its blue is what the contrast puts in the room's shade.
      hemisphere: { sky: "#6c9ad8", ground: "#3c5684", intensity: 0 },
      sky: { horizon: "#1c2c50", mid: "#141e3c", zenith: "#080e22", gain: 0.6, clouds: 0.3, stars: 0.15, moon: 0 },
      contrast: { cool: 0.6, warm: 0.6, flicker: 0.6 },
    },
    // The day's boots: dirt trodden along the walls and under the tables, and rushes and hearth chips swept to the sides.
    ground: {
      materials: ["floor"],
      clean: ["void"],
      box: [-7.1, -8.7, 7.1, 5.1],
      mud: 0.8, colors: ["#241a11", "#5c472f"], reach: 0.6, splash: 0.14, damp: 0.1, contact: 0.7,
      scatter: [
        { kind: "straw", density: 60, edge: 0.6, size: 1.1, colors: ["#8f7848", "#6f5c38", "#5a482b"] },
        { kind: "chip", density: 7, edge: 0.8, size: 0.7, colors: ["#4b3524", "#2c241e", "#75583a"] },
      ],
    },
    open: "arrival",
    shots: DRAGONBONE_ROOM.shots,
  },
  // The same room the next morning (DRAGONBONE_ROOM), quiet: the hearth banked to coals, the candles out, and the low
  // sun in at the street windows as its only key. No lamps and no shafts: the set's window beams were hard-edged cones,
  // and the owner turns down pools and beams of light as spotlights. The fill is the sky's, cool and soft, so the
  // corners go deep and stay readable, and the wood keeps its warmth where the sun falls.
  "realm-of-myr/dragonbone-inn-morning": {
    play: true,
    params: {
      ...DRAGONBONE_ROOM.params,
      isolight: "1.95,0.42",
      isosky: "c4d4ea",
      // A dim neutral-warm fill before the hearth, so the banked firebox, its pot and grate and the chimney stones keep
      // their form without the coals washing them red.
      isolamps: "-4.5,1.4,-0.5,3,3.2,e0cdb6",
      // A soft cool edge from the windows, so a dark coat stands off the wainscot.
      figrim: "d8e4f4,0.2",
    },
    materials: {
      // The night's lime plaster, which the dark let go brown, is pale by day, a shade under the sunlit floor, and its
      // stains sit flatter.
      plaster: { tint: "#8a7e70", relief: 0.5 },
      // The boards warm where the sun finds them, not the grey of a floor seen by candle.
      floor: { tint: "#ab937c" },
      // The ceiling boards warm brown and matt, so the sky does not lie on them as a grey sheen. The light meets them
      // edge-on from below, so each seam's worn arris (a flat lift, pale on dark wood) and its groove relief lit as a
      // pale and a grey stripe per board: both all but off, the boards closer in tone, so the dark joint and the grain
      // are what show.
      ceiling: { tint: "#7a5a40", roughness: 1, wear: 0.1, relief: 0.02, variance: 0.12 },
      // The door and the long table's board taken out of their raw orange into the room's wood.
      door: { tint: "#7a7470" },
      // The set's own painted boards on the tables, stools, bar, settle backs and wainscot, which keep their planks by
      // day, brought down from orange and red. Their seams' worn arrises lit as pale lines on the dark wood, so wear is
      // all but off and relief low: a plank reads by its dark joint. The oak's streaky painting is laid larger, a few
      // streaks to a board, not a candy stripe.
      oakBoard: { tint: "#9a8c84", variance: 0.08, wear: 0.15, relief: 0.04, size: [1.4, 2.8] },
      oak: { tint: "#a08a7a", variance: 0.08, wear: 0.15, relief: 0.04, size: [1.4, 2.8] },
      oakDark: { tint: "#82705f", variance: 0.08, wear: 0.15, relief: 0.04, size: [1.4, 2.8] },
      panel: { tint: "#706660", relief: 0.03, wear: 0.1, variance: 0.12 },
      // The settles' worn boards lifted, so their slats read.
      settleWorn: { tint: "#b47c4c" },
      // Panes of old glass that glow pale with the morning, with their leading and some tone, not holes on a white sky.
      glass: { color: "#5c676c", opacity: 0.86, roughness: 0.5, emissive: "#9aa6ac", emissiveIntensity: 0.05 },
      glassOut: { color: "#586368", opacity: 0.84, roughness: 0.5, emissive: "#96a2a8", emissiveIntensity: 0.05 },
    },
    // The light the room carries on its camera is the sky's, not a lamp's.
    atmosphere: { fill: { color: "#dde6f2", intensity: 1.4 } },
    open: "morning",
    shots: {
      ...DRAGONBONE_ROOM.shots,
      // The set's own opening view, from the hearth's corner toward the front door: the party's table, the bar and
      // the door Elara comes in by.
      morning: { iso: "-138.6,4.1,9.09,56", isoat: "1,4.2,1.1" },
    },
  },
}

// The Kordavos and Blackthorn places as they played before Opus 5.6's took their place, kept to compare (looks-earlier.ts).
export const KORDAVOS_EARLIER: Record<string, Look> = withCrowds<Look>(
  Object.fromEntries(Object.keys(OPUS_KORDAVOS).map((key) => [key, PREVIOUS_LOOKS[key]]))
)

export const LOOKS: Record<string, Look> = withCrowds<Look>({
  ...PREVIOUS_LOOKS,
  ...OPUS_KORDAVOS,
  // The combat demo's arena. It is built and lit in its own set, so its look adds the figures and little else: without
  // one, the nine who fight there stood as cards.
  "realm-of-myr/iron-forge-span": {
    play: true,
    params: { paint: "0", isobox: "-10,-27,10,10", isowhole: "1", isohaze: "1", isofill: "0.4", figenv: "0.25", figrim: "ffb27a,0.25" },
    // The Covenant's black and the dead's old bronze, which their models hold paler than they were painted.
    tint: { "covenant-assassin": "#6f6a68", "covenant-cultist": "#6a6668", "covenant-cultist-2": "#6a6668", "ancient-undead": "#b09c86", "ancient-undead-2": "#b09c86" },
    rim: { "covenant-assassin": 0.4, "covenant-cultist": 0.4, "covenant-cultist-2": 0.4 },
    shots: { wide: { iso: "-33,27,18,52", isoat: "0,-1,0.8" } },
  },
})

// The lab's switches for a set's look and one of its shots, under whatever the address gave.
export function withLook(params: Record<string, string | undefined>, set: string, dated?: Look): { params: Record<string, string | undefined>; look: Look | null } {
  const look = dated ?? (params.look ? LOOKS[set] : undefined)
  if (!look) return { params, look: null }
  const shot = look.shots[(dated ? params.shot ?? "play" : params.look) as string] ?? Object.values(look.shots)[0]
  const given = Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined))
  const figure = Object.entries(look.figures ?? {})
    .map(([cast, character]) => `${cast}:@${character}:0:Idle`)
    .join(",")
  return { params: { ...look.params, ...(figure ? { figure } : {}), ...shot, ...given }, look }
}
