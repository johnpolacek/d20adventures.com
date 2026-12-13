// The isometric look of a set: what to keep, what to leave out, how to light it and where to stand, so a view is asked
// for by name and not by a line of switches.
//
//   /dev/stage-lab?staging=welcome-to-kordavos/the-gates-of-kordavos&tier=high&look=play
//
// `params` are the stage lab's own switches (lab/stage-art/viewer.tsx), given to every shot. A shot adds its camera. Whatever the address
// gives itself wins over both. `materials` changes the set's materials for this view alone: the game's set is untouched.

import type { TreeSwap } from "./trees"

export interface Look {
  params: Record<string, string>
  materials?: Record<string, Record<string, unknown>>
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

export const LOOKS: Record<string, Look> = {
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
      thalbern: "thalbern-hi3d-polish",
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
    params: {
      paint: "0",
      isobox: "-14,-18,14,22",
      isowhole: "1",
      // Bright enough that a fight reads at a glance, as a game's night does, and still dark under the canopy.
      isolight: "3,0.35",
      isosky: "7f9cd0",
      isofill: "0.3",
      // Enough of the set's haze that the far wood goes into the dark, and not so much that the near one does.
      isohaze: "0.38",
      // The canopy's shadow falls with a soft, broken edge, as leaves high overhead throw it.
      isosoft: "9",
      // A faint light on each place to hide, so it is found in the dark: the great oak, the fallen log, the mossy boulders.
      isolamps: "-5.9,2.6,-1.4,3,6,8fa8c8;5.4,1.5,7.5,2.2,5,8fa8c8;-5.5,1.7,12.7,2.2,5,8fa8c8",
      // A wood seen from above is all canopy. The trees over the trail to the south are left out, one that stood
      // between that side and the clearing, and one whose leaves hung across the owlbear's face.
      isoclear: "6.5,22,5;6,4,3;3,13,6;4,22,7;5,31,8;9,-2,2.5",
      // Less of the frame's darkening at its edges: the near ground in the corners went to black.
      isovignette: "0.3",
      // A figure reflects a lit room of its own, which is warm and bright beside a wood at night.
      figenv: "0.04",
      // The moon along a figure's edges, so who stands in the canopy's shadow is still seen.
      figrim: "9db4d8,0.45",
      rings: "thalbern,wollandora",
      bloom: "on",
    },
    // Neither of the set's shafts of light: a beam read as a pane of glass.
    // The grass shorter, so the trail and the feet on it show: knee high, it hid both.
    edit: {
      "oak-shaft": null,
      "clearing-shaft": null,
      "trail-grass": { height: [0.1, 0.3] },
      "clearing-grass": { height: [0.12, 0.32] },
      "verge-grass": { height: [0.16, 0.42] },
      "dry-grass": { height: [0.12, 0.34] },
    },
    // The owlbear's feathers turn every way and caught the rim light all over: it glowed against the wood.
    rim: { owlbear: 0.35 },
    // Its model is a pale slate, and stood out of the dark wood like a lit statue. A grey and not a blue: blued, it went navy
    // close up.
    tint: { owlbear: "#b0b0b0" },
    // Under a canopy nothing is lit at the height of the eye. The set's sky is a bright blue down to the ground, which
    // showed between the trunks as a band of daylight (the owner, 2026-11-15: "it should be almost black as the forest
    // canopy blocks all the light"). Here the sky goes to black at the horizon, the haze is black, and the far wood
    // fades into it. Overhead it stays a night sky with a moon. The haze is a blue a shade off black, so a near trunk
    // stands dark against the wood behind it, and the sky meets it at the horizon in the same blue: no line shows
    // where the far ground ends.
    // The moon comes through the leaves weaker and the night sky fills more of what they shade, so the canopy's shadow
    // on the ground is a darker ground and not a black hole. The frame
    // is no brighter for it: the lit ground and the leaves lose what the shadows gain. The light the camera carries is the moon's colour, not a
    // lamp's: it lit a figure warm against the cold wood.
    atmosphere: {
      sky: { horizon: "#152742", mid: "#0a1424", gain: 0.3 },
      fog: { color: "#060c15" },
      sun: { intensity: 0.7 },
      hemisphere: { sky: "#64799c", ground: "#0e131b", intensity: 3.6 },
      fill: { color: "#8ea6cc" },
    },
    // An old wood: oaks, pines, a few birches, and the dead among them.
    trees: {
      files: "/stage/trees",
      near: [1, 1],
      rings: [16, 38],
      thin: [62, 0.4],
      taller: 1.45,
      kinds: { oak: 0.3, pine: 0.26, ash: 0.18, aspen: 0.1, dead: 0.11, sapling: 0.05 },
      without: ["oak5"],
      hero: { "great-oak": "oak2" },
      leaves: { aspen: "ash" },
      // Leaves seen from below at night are dark against the sky, not pale.
      tint: { "*": "#4c535d", aspen: "#c9d6a0", bark: "#6f6a64" },
      // An old deep wood and not poles on a lawn. Each leaf card is cut smaller, the near ones most, and their edges
      // are smoothed, so the crowns are fine and do not stair-step against the sky.
      play: [-14, -18, 14, 22],
      cards: [4, 1, 1],
      smooth: true,
      // Trunks of every age, some leaning, each with a faint edge of moonlight on its side and moss and roots at its
      // foot; dead branches low on them and a broken limb here and there.
      girth: [0.85, 1.6],
      lean: 0.13,
      bark: { rim: ["#9db4d8", 0.08], moss: "#24301f", roots: true, stubs: 2, limbs: 0.3 },
      // The wood goes on past the set's own into the haze, so between the trunks there is always another trunk.
      beyond: { count: 300, from: 44, to: 140, height: [11, 21], leaves: 0.4 },
      // Under the crowns, outside where the game is played: saplings, young spruce, snags.
      under: { count: 25, from: 12, to: 48, shapes: { sapling1: 0.45, pine4: 0.35, dead2: 0.2 }, height: [3, 7.5] },
    },
    open: "arrival",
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
    params: { paint: "0", isobox: "-20,-20,20,20", isowhole: "1", isohaze: "1", figenv: "0.3", bloom: "on", isolight: "1.15" },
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
    play: true,
    // The whole room, roof and all, lit from within: no light from all round and no key from above, so the corners
    // stay black. A cool night comes in at the street windows and the door, where the hearth and lamps are amber.
    params: {
      ...DRAGONBONE_ROOM.params,
      isolight: "1.6",
      isohaze: "0.06",
      // Three lamps beyond the room's own: a candle low on the dark corner's table, which lights the faces there and
      // leaves the walls and beams above them black, a warm one on the wall left of the hearth, so the shield there
      // shows, and the cool of the street windows over the corner table, held back from the glass so it throws no
      // glare in the panes.
      isolamps: "-5.7,1,-4.1,4,2.4;-5.4,1.9,2.8,4.5,3.4,ffa060;5.7,1.8,3.4,3.5,3.4,7f9cd8",
      // The figures take some of their lit room, so a face reads where the room is let go dark without a pale robe
      // burning white, and a cool edge from the windows keeps a dark coat off the dark wainscot.
      figenv: "0.55",
      figrim: "9fb4e0,0.35",
    },
    // Night over the street: deep blue panes and no sun in them. The moon stands high and faint, so it leaves no
    // window patch on the floor.
    atmosphere: {
      sun: { direction: [0.2, 0.86, 0.47], color: "#9fb4e0", intensity: 0.4 },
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
export function withLook(params: Record<string, string | undefined>, set: string): { params: Record<string, string | undefined>; look: Look | null } {
  const look = params.look ? LOOKS[set] : undefined
  if (!look) return { params, look: null }
  const shot = look.shots[params.look as string] ?? Object.values(look.shots)[0]
  const given = Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined))
  const figure = Object.entries(look.figures ?? {})
    .map(([cast, character]) => `${cast}:@${character}:0:Idle`)
    .join(",")
  return { params: { ...look.params, ...(figure ? { figure } : {}), ...shot, ...given }, look }
}
