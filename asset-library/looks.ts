// The isometric look of a set: what to keep, what to leave out, how to light it and where to stand, so a view is asked
// for by name and not by a line of switches.
//
//   /dev/stage-lab?staging=welcome-to-kordavos/the-gates-of-kordavos&tier=high&look=play
//
// `params` are the stage lab's own switches (lab/stage-art/viewer.tsx), given to every shot. A shot adds its camera. Whatever the address
// gives itself wins over both. `materials` changes the set's materials for this view alone: the game's set is untouched.

import type { RoomLights } from "@d20/stage/interior-lighting"
import type { TreeSwap } from "./trees"

export interface Look {
  // Identifies a live build after dressing, including when the look came from a desktop package.
  buildId?: string
  libraryFittings?: boolean
  grandHall?: boolean
  silverSerpent?: boolean
  kordavosDocks?: { granite: string }
  forestHome?: { canvas: string; woods: string; moss: string; stone: string; relief: string; oak: string; grain: string; foliage: string }
  standingStones?: { foliage: string; granite: string; grain: string }
  valkarr?: { soil: string; soilNormal: string; duff: string; foliage: string; distance: string; granite: string; grain: string }
  params: Record<string, string>
  materials?: Record<string, Record<string, unknown>>
  // Surface changes also apply to Stage view, which keeps its own lighting and layout.
  surfaces?: Record<string, Record<string, unknown>>
  decals?: { material: string; at: [number, number, number]; size: [number, number]; yaw?: number; pitch?: number }[]
  // Cast members shown as figures from the library: a cast id, and the character (asset-library/characters) who stands
  // there. One whose figure is not built yet stays a card.
  figures?: Record<string, string>
  // How much of the rim light (`figrim`) each cast member takes, 1 if not named.
  rim?: Record<string, number>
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
  atmosphere?: Record<string, Record<string, unknown> | number | string>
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

// Patch packs occlusion and roughness in the red and green channels of one linear map.
const stone = "/stage/textures/stone-field-arm.jpg"
const oak = "/stage/textures/wood-dark-planks-arm.jpg"
const plaster = "/stage/textures/plaster-lime-arm.jpg"
const stoneFinish = { roughnessMap: stone, aoMap: stone, aoIntensity: 0.85, antiTile: 0.88 }
const oakFinish = { roughnessMap: oak, aoMap: oak, aoIntensity: 0.8, antiTile: 0.52, clearcoat: 0.3, clearcoatRoughness: 0.28 }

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
const SQUARE_DRESS: Pick<Look, "materials" | "atmosphere" | "edit" | "join"> = {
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
}

// The Dragonbone Inn's common room, which the night and the next morning share: the whole room, roof and all, and where
// it is seen from. Its surfaces are the sets' own, alike in both. What the hour lights it with, its lamps, its sky and
// its exposure, is each entry's.
const DRAGONBONE_ROOM: { params: Record<string, string>; shots: Look["shots"] } = {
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

export const LOOKS: Record<string, Look> = {
  // Keep the authored room available beside the new preview. Both use the same cast and cameras.
  "realm-of-myr/silver-serpent-tavern": {
    buildId: "original",
    play: false,
    params: { paint: "0", isowhole: "1", isolight: "1", isohaze: "1" },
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
      thalbern: "thalbern-skintokens",
      "1749159962941": "lyra-hi3d",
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
  // The three places of The Midnight Summons: a wood at night, twice, and the ranger's home the morning after. A night
  // set carries a light on its camera, which flattens a wide view, so most of it is put out (isofill) and the light
  // is the moon's alone: the set's own, and a second cool light from above that throws the trees' shadows. No lamps
  // and no shafts: the owner turned down pools and beams of light as spotlights, 2026-11-15, and asked for a darker
  // wood. A figure reflects less of its own lit room at night (figenv), or it glows.
  "realm-of-myr/old-standing-stones": {
    surfaces: {
      ground: { wetness: 0.46 },
      stone: { wetness: 0.58 },
      stoneBank: { wetness: 0.7 },
      boulder: { wetness: 0.55 },
      flagstone: { wetness: 0.65 },
    },
    play: true,
    params: {
      paint: "0",
      isobox: "-16,-14,10,16",
      isowhole: "1",
      isolight: "0.9,0.06,0.5",
      isosky: "7f9cd0",
      isofill: "0.25",
      // More of the set's haze than a town keeps: the far bank is bare ground, and the valley wants its distance.
      isohaze: "0.7",
      figenv: "0.15",
      rings: "thalbern,wollandora",
      bloom: "on",
    },
    // Grass a shade nearer the moon's colour: lit from above it went a daylight green.
    // The stones are weathered granite, pale under the moon, with lichen and moss low on them: dark and deeply bumped,
    // they read as lumps of clay with moss in blocks. A blade seen from behind took no light and stood black: its base is
    // lighter.
    materials: {
      grass: { tip: "#3f6650", base: "#26392b" },
      grassTall: { tip: "#4a6c54", base: "#24382b" },
      ground: { grass: "#2f4f33", moss: "#3a5c30" },
      stone: { a: "#4e5450", b: "#6d746e", lichen: "#9ba597", mossAmount: 0.4, lichenAmount: 0.6, relief: 0.28 },
      stoneBank: { a: "#4e5450", b: "#6d746e", lichen: "#9ba597", mossAmount: 0.32, lichenAmount: 0.6, relief: 0.28 },
      boulder: { a: "#4c534f", b: "#6b726c", relief: 0.3 },
    },
    trees: {
      files: "/stage/trees",
      near: [-1.3, 0.4],
      rings: [18, 40],
      thin: [70, 0.45],
      taller: 1.35,
      kinds: { oak: 0.38, ash: 0.24, pine: 0.16, aspen: 0.1, dead: 0.12 },
      // No saplings and no open-grown oak about the circle: their leaves hang at the height of an eye.
      without: ["oak5"],
      leaves: { aspen: "ash" },
      tint: { "*": "#8a93a0", aspen: "#c9d6a0", bark: "#77726c" },
    },
    open: "arrival",
    shots: {
      // From the path, at the height of the grass, looking up at the tallest stone with the moon over the valley.
      arrival: { iso: "19.2,-16.9,12.7,62", isoat: "-2.5,-2,4.2" },
      // The circle between the wood and the river, the valley behind it.
      wide: { iso: "14,5,40,36", isoat: "-1.5,-1,4" },
      // The circle from above, where the two meet.
      play: { iso: "25,32,34,22", isoat: "-0.5,1.5" },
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
  // The morning after, so the set's own sun and sky light it, as the Gates'.
  "realm-of-myr/thalberns-forest-home": {
    play: true,
    // The trees over the path are left out, so the cottage is seen from down it.
    params: { paint: "0", isobox: "-14,-14,14,22", isowhole: "1", isolight: "1.05,0.2", isosky: "9db8e8", isoclear: "0,14,7;0.5,22,8;2,30,8", rings: "thalbern", bloom: "on" },
    // Stones, shingles and boards the size they are on a cottage: at the set's own sizes, seen from a step away, the
    // wall was a few big bevelled blocks and the roof a dozen tiles, a toy's.
    materials: {
      fieldstone: { block: [0.36, 0.24], joint: 0.05, relief: 0.07, variance: 0.9 },
      shingles: { block: [0.22, 0.14], joint: 0.03 },
      logs: { plank: [0.24, 6] },
      path: { block: [0.55, 0.42], joint: 0.05 },
    },
    // The same wood by day. The oak at the door is the set's own tallest tree.
    trees: {
      files: "/stage/trees",
      near: [0, -3],
      rings: [18, 40],
      thin: [60, 0.5],
      taller: 1.2,
      kinds: { oak: 0.3, pine: 0.26, ash: 0.2, aspen: 0.14, dead: 0.04, sapling: 0.06 },
      hero: { "front-oak": "oak5" },
      leaves: { aspen: "ash" },
      tint: { aspen: "#d4e0a4", bark: "#70757a" },
    },
    open: "arrival",
    shots: {
      // From the path, low, looking up at the cottage under its oak.
      arrival: { iso: "7.7,-16.7,13.2,62", isoat: "-0.5,-5,4.5" },
      // Down the path from the wood.
      wide: { iso: "8,12,36,38", isoat: "0,-2,3" },
      // The doorstep, from under the oak's branches.
      play: { iso: "3,22,20,30", isoat: "-1,-2.5,1" },
    },
  },
  // The four places of Covert Cargo, played as the sets already build them: their own sun, sky and haze, with the
  // cast standing as figures. `isohaze` 1 keeps all of the set's haze, where a look seen from afar keeps less.
  "realm-of-myr/mordava-river-pier": {
    play: true,
    params: { paint: "0", isobox: "-20,-20,20,20", isowhole: "1", isohaze: "1", figenv: "0.3", bloom: "on", isolight: "1" },
    // Crossing the cabin threshold restores the outdoor exposure from the atmosphere.
    atmosphere: { exposure: 1.32 },
    // A river wood at night: old oaks and ashes over the banks, a few dead among them. Each crown is a dark shape in
    // the haze with sky between its limbs, where the set's own trees were sheets of leaves.
    trees: PIER_TREES,
    shots: { wide: { iso: "20,25,40,30", isoat: "5,0" } },
  },
  "realm-of-myr/mordava-river-pier-empty": {
    play: true,
    params: { paint: "0", isobox: "-20,-20,20,20", isowhole: "1", isohaze: "1", figenv: "0.3", bloom: "on", isolight: "1.15" },
    // The same wood as the pier's. Its shots look down the river at more of it, so fewer stand far off.
    trees: { ...PIER_TREES, rings: [6, 16], thin: [20, 0.15], without: [...(PIER_TREES.without ?? []), "oak1", "ash1"] },
    shots: { wide: { iso: "20,25,40,30", isoat: "5,0" } },
  },
  "realm-of-myr/kordavos-riverfront": {
    surfaces: {
      paving: { wetness: 0.91, rain: 0.35 },
      sail: { sheen: 0.4, sheenRoughness: 0.76, sheenColor: "#f8d9af" },
      silt: { type: "decal", color: "#372f1e", opacity: 0.75, roughness: 0.35 },
    },
    decals: [
      { material: "silt", at: [-4.68, 0, 5.15], size: [2.55, 1.12], yaw: 32 },
      { material: "silt", at: [-5.9, 0, 8.5], size: [1.8, 4.2], yaw: 16 },
      { material: "silt", at: [-3.5, 0, 11.3], size: [3.5, 1.4], yaw: -22 },
      { material: "silt", at: [-6.6, 0, 2.3], size: [1.6, 5.6], yaw: 9 },
    ],
    play: true,
    params: { paint: "0", isobox: "-20,-20,20,20", isowhole: "1", isohaze: "1", bloom: "on" },
    shots: { wide: { iso: "20,25,50,30" } },
  },
  "realm-of-myr/old-forest-path": {
    play: true,
    params: { paint: "0", isobox: "-14,-14,14,14", isowhole: "1", isohaze: "1", bloom: "on" },
    shots: { wide: { iso: "20,25,40,30" } },
  },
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
  "realm-of-myr/kordavos-docks": {
    buildId: "original",
    play: false,
    params: { paint: "0", isobox: "-40,-30,40,26", isowhole: "1", isohaze: "1" },
    open: "arrival",
    shots: {
      arrival: { iso: "-107.29,-4.63,55.69,62", isoat: "22,-3,6.5" },
      ship: { iso: "-40.76,-16.59,19.98,64", isoat: "10,-8,7.5" },
      warehouse: { iso: "93.01,-0.60,9.51,56", isoat: "-21,10,1.8" },
    },
  },
  // The Kordavos docks after the drake broke out of the Star of Faelendar's hold, by day. Not played yet: Astrid,
  // Petra and the drake have no figures. The party stands as at the Gates.
  "realm-of-myr/kordavos-docks-wrecked": {
    params: {
      paint: "0",
      isobox: "-40,-30,40,26",
      isowhole: "1",
      rings: "branka-stoneveil,1749159962941,1749307435667,milos-radan",
      shade: "0.42",
      bloom: "on",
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
    surfaces: {
      plaster: { roughnessMap: plaster, aoMap: plaster, antiTile: true },
      innStone: stoneFinish,
      innFlag: stoneFinish,
      oak: oakFinish,
      oakDark: oakFinish,
      panel: { ...oakFinish, clearcoat: 0.12 },
      pottery: { clearcoat: 0.55, clearcoatRoughness: 0.2 },
      jugDark: { clearcoat: 0.48, clearcoatRoughness: 0.24 },
      floor: { clearcoat: 0.17, clearcoatRoughness: 0.42 },
      cloth: { sheen: 0.42, sheenColor: "#c48f76", sheenRoughness: 0.78 },
      hearthSoot: { type: "decal", color: "#160e0a", opacity: 0.82 },
    },
    decals: [
      { material: "hearthSoot", at: [-6.82, 0.84, -0.5], size: [1.6, 0.88], pitch: 90, yaw: 90 },
      { material: "hearthSoot", at: [-5.08, 0, -0.53], size: [1.62, 2.9], yaw: -8 },
      { material: "hearthSoot", at: [-4.48, 0, -0.14], size: [1.44, 0.91], yaw: -24 },
    ],
    buildId: "inn-firelight",
    play: true,
    // The common room carries its own lights. Its captured reflections are
    // much dimmer than the figure studio, especially on dark leather.
    params: {
      ...DRAGONBONE_ROOM.params,
      isolight: "1.69",
      isohaze: "0.06",
      isofill: "0",
      figenv: "2",
      figrim: "9fb4e0,0.35",
    },
    // Keep the deep blue panes. The room probe supplies the bounce.
    materials: { fire: { intensity: 1.7 }, innEmber: { emissiveIntensity: 1.15 } },
    atmosphere: {
      sun: { direction: [0.2, 0.86, 0.47], color: "#9fb4e0", intensity: 0 },
      hemisphere: { intensity: 0 },
      sky: { horizon: "#1c2c50", mid: "#141e3c", zenith: "#080e22", gain: 0.6, clouds: 0.3, stars: 0.15, moon: 0 },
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
