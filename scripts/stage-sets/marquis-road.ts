// Writes The Road to Kordavos's sets from the road kit: the Marquis Road in the
// hill woods where Dmitri's caravan comes by, the road nearer the city where Borina keeps her table, and the stagings for
// all three encounters, the last on the gate set.
//
//   pnpm exec tsx scripts/stage-sets/marquis-road.ts && pnpm stage:check
//
// The JSON it writes is what the app loads. Edit this file and rerun rather than editing the JSON by hand.

import { mkdirSync, writeFileSync } from "node:fs"
import { roadSet, roadX } from "./kits/road"
import type { Obj, V2 } from "./kits/street"

const SETS = "packages/stage/src/sets/realm-of-myr"
const STAGINGS = "packages/stage/src/stagings/the-road-to-kordavos"
const ART = "/stage/fixtures/the-road-to-kordavos"
function write(path: string, data: unknown) {
  writeFileSync(path, `${JSON.stringify(data, null, 2)}\n`)
}

const art = (dir: string, name: string) => ({ front: `${dir}/${name}-front.webp`, back: `${dir}/${name}-back.webp`, portrait: `${dir}/${name}-portrait.jpg` })
type Facing = string | V2 | number
const member = (id: string, name: string, role: string, height: number, file: string, at: V2, facing: Facing) => ({ id, name, role, height, art: art(ART, file), at, facing })
// Stock figures hold the places the app gives the player’s heroes.
const HEROES: [string, string, number][] = [
  ["hero-1", "human-a", 1.8],
  ["hero-2", "elf-b", 1.76],
  ["hero-3", "dwarf-a", 1.4],
  ["hero-4", "human-b", 1.72],
]
const party = (spots: V2[], facing: Facing) =>
  spots.map((at, i) => {
    const [id, figure, height] = HEROES[i]
    return { id, name: `Traveller ${i + 1}`, role: "Hero", height, art: art("/stage/heroes", figure), at, facing }
  })
const partyShot = (offset: [number, number, number], label = "Party", fov = 54, count = 3) => ({
  subjects: HEROES.slice(0, count).map(([id]) => id),
  offset,
  target: [0, 1.2, 0],
  relative: "world",
  fov,
  label,
})
const shotOn = (subject: string, distance: number, angle: number, height: number, lookHeight: number, label: string, fov = 44) => ({ subject, distance, angle, height, lookHeight, fov, label })
function staging(id: string, set: string, cast: Obj[], shots: Obj, shot: string, extra: Obj = {}) {
  write(`${STAGINGS}/${id}.json`, { format: "d20.stage.staging", version: 1, id: `the-road-to-kordavos/${id}`, set: `realm-of-myr/${set}`, cast, shots, shot, ...extra })
}

const DMITRI = "npcs-1749870310278"
const ELARAEN = "npcs-1749870658664"
const MIRA = "npcs-1749870721240"
const BORINA = "npcs-1749870598631"

// ── Well Met: the Marquis Road in the hill woods ──
// Kordavos lies on up the road (-z). Dmitri's caravan comes up it from behind the camera's end, Dmitri riding at its
// head, two covered wagons with his house's mark, pack horses at the tail and guards alongside. The party has stopped
// at a wayside shrine on the west verge, where Sister Mira rests. Elaraen stands by the milestone across the
// road. The caravan draws level with them.
const HILL_ROAD: V2[] = [
  [1.5, 34],
  [0.6, 20],
  [0, 8],
  [-0.2, -4],
  [0.6, -16],
  [2.4, -30],
  [3.0, -46],
  [1.2, -64],
  [-1.8, -84],
]
const SHRINE: V2 = [-4.6, -4.2]
// Each wagon's horse stands at the end of its tongue, 3 m ahead of the wagon's middle.
const WAGONS: V2[] = [
  [roadX(HILL_ROAD, 9.6), 9.6],
  [roadX(HILL_ROAD, 18.4), 18.4],
]
const WAGON_SPOTS: V2[] = [
  [-2.1, -1.6],
  [-1.0, -2.5],
  [-3.0, -0.4],
]
function hillRoad() {
  const objects: Obj[] = [
    ...WAGONS.map(([x, z]) => ({ type: "wagon", at: [x, z], yaw: 180 })),
    { type: "shrine", at: SHRINE, yaw: 75 },
    { type: "box", id: "offering-stone", at: [-5.68, 0.012, -4.15], size: [0.56, 0.09, 0.42], material: "shrineStone" },
    // A milestone on the east verge: so many leagues to Kordavos.
    { type: "standingStone", at: [3.4, -9], height: 1.0, width: 0.5, depth: 0.32, lean: 3, materials: { stone: "shrineStone" } },
    { type: "log", at: [-6.4, 3.5], yaw: 20, length: 4.5, r: 0.32 },
  ]
  write(
    `${SETS}/marquis-road.json`,
    roadSet({
      id: "marquis-road",
      title: "The Marquis Road",
      seed: 3101,
      woods: "hills",
      road: HILL_ROAD,
      width: 4.4,
      bounds: [-40, 0.4, -80, 40, 30, 40],
      clear: [
        [SHRINE[0], SHRINE[1], 3.2],
        [-2.2, -1.5, 3.4],
        [3.4, -9, 1.6],
        [3.0, -6.3, 2],
        [0.6, -6.2, 2.5],
        [-6.4, 3.5, 3],
        // Camera places.
        [-1.8, -7.5, 3],
        [2.9, -2.6, 3],
        [4.8, 4.5, 3],
        [-4.4, 14, 3],
      ],
      objects,
      // The hills behind the caravan and ahead up the road (scripts/stage-backdrops.ts).
      backdrops: [
        { map: "/stage/textures/marquis-hills.webp", arc: 140, yaw: 180, radius: 160, bottom: -4, top: 30, gain: 0.7, haze: 0.2 },
        { map: "/stage/textures/marquis-hills.webp", arc: 140, yaw: 10, radius: 160, bottom: -4, top: 30, gain: 0.7, haze: 0.2 },
      ],
      marks: {
        shrine: { at: [-3.5, -3.6], label: "the wayside shrine" },
        roadAhead: { at: [1.2, -22], label: "the road on to Kordavos" },
        caravanHead: { at: [1.6, 1.2], label: "the head of the caravan" },
        wagon: { at: [-1.9, WAGONS[0][1]], label: "the lead wagon" },
        tail: { at: [-2.0, 22.6], label: "the pack horses at the tail" },
        milestone: { at: [2.7, -8.2], label: "the milestone" },
        log: { at: [-5.6, 1.6], label: "the fallen log by the verge" },
      },
      shots: {
        caravan: { position: [2.9, 1.0, -2.6], target: [-0.2, 2.3, 3.4], fov: 52, label: "The caravan" },
        road: { position: [0.4, 1.7, 4], target: [1.8, 2.2, -40], fov: 55, label: "The road" },
        wagons: { position: [4.6, 1.7, 4.6], target: [-0.4, 1.6, 14], fov: 55, label: "The wagons" },
        shrine: { position: [0.6, 1.55, -6.2], target: [-4.4, 1.25, -3.5], fov: 50, label: "The shrine" },
      },
    })
  )
  const cast = [
    member(DMITRI, "Dmitri Volkov", "Merchant of the Volkov trading house", 1.8, "dmitri-mounted", [0.1, 2.2], [-1.8, -1.6]),
    member(ELARAEN, "Elaraen Whisperwind", "Half-elf bard", 1.8, "elaraen", [3.0, -6.3], [-1.5, -1.5]),
    member(MIRA, "Sister Mira", "Cleric of Valkara", 1.7, "sister-mira", [-3.9, -2.6], [0.4, -4]),
    member("caravan-guard-a", "Caravan guard", "Volkov house guard", 1.82, "caravan-guard-a", [2.3, 7.6], [6, -4]),
    member("draft-horse-1", "Draft horse", "Wagon horse", 2.15, "draft-horse", [WAGONS[0][0], WAGONS[0][1] - 3.1], [WAGONS[0][0], -10]),
    member("teamster", "Teamster", "Wagon driver", 1.76, "teamster", [WAGONS[0][0] - 1.2, WAGONS[0][1] - 2.9], [-1.6, -2]),
    member("draft-horse-2", "Draft horse", "Wagon horse", 2.15, "draft-horse", [WAGONS[1][0], WAGONS[1][1] - 3.1], [WAGONS[1][0], -10]),
    member("caravan-guard-b", "Caravan guard", "Volkov house guard", 1.72, "caravan-guard-b", [-2.0, 13.6], [-8, 12]),
    member("pack-horse-1", "Pack horse", "Pack horse", 2.0, "pack-horse", [roadX(HILL_ROAD, 22.8) + 0.3, 22.8], [0, -10]),
    member("pack-horse-2", "Pack horse", "Pack horse", 2.0, "pack-horse", [roadX(HILL_ROAD, 25.6) - 0.2, 25.6], [0, -10]),
    ...party(WAGON_SPOTS, DMITRI),
  ]
  staging(
    "well-met",
    "marquis-road",
    cast,
    {
      party: partyShot([2.6, 1.7, -4.6]),
      dmitri: shotOn(DMITRI, 3, 18, 1.55, 1.45, "Dmitri", 44),
      elaraen: shotOn(ELARAEN, 3.0, -20, 1.6, 1.5, "Elaraen"),
      mira: shotOn(MIRA, 3.0, 25, 1.55, 1.4, "Mira"),
    },
    "caravan"
  )
}

// ── The Fortune Teller: the Marquis Road nearer the city ──
// The road runs wider here between giant old trees, busy with travellers and carts both ways. Borina sits at her
// carved table on the west verge under one of the giants, facing the road, and beckons the party over.
const BUSY_ROAD: V2[] = [
  [0.4, 34],
  [0, 18],
  [-0.4, 4],
  [0.2, -10],
  [1.2, -26],
  [0.8, -44],
  [-0.6, -64],
  [-1.4, -86],
]
const TABLE: V2 = [-5.2, -1.6]
// Either side of the line from the table to the road, so the close views of her table stay clear.
const FORTUNE_SPOTS: V2[] = [
  [-3.25, -2.48],
  [-3.25, -0.72],
  [-3.15, -3.62],
  [-3.15, 0.42],
]
function busyRoad() {
  const giants: [number, number, number, number][] = [
    [-8.6, -0.6, 24, 1.7],
    [6.4, -4, 26, 1.8],
    [-7.2, -14, 22, 1.5],
    [6.8, -20, 25, 1.7],
    [-6.6, 12, 22, 1.5],
    [6.2, 10, 23, 1.6],
    [-6.2, -32, 21, 1.4],
    [6.0, -38, 22, 1.5],
  ]
  const objects: Obj[] = [
    ...giants.map(([x, z, h, girth]) => ({ type: "tree", at: [x, z], kind: "ancient", height: h, girth: girth * 0.85, lean: 3, footMoss: "rootMoss", near: true })),
    // The track bends behind the oak. Two impressions per boot leave a gap at the arch.
    { type: "trail", id: "ferry-track", points: [[-1.9, 3], [-5.6, 2.5], [-9.8, 3.1], [-14, 1], [-21, 0]], width: 1.05, material: "rut" },
    ...Array.from({ length: 11 }, (_, i) => {
      const x = -3.4 - i * 0.57
      const z = 2.5 + (i % 2 ? 0.12 : -0.12) + Math.abs(x + 5.6) * 0.14
      return [
        { type: "box", at: [x, 0.032, z], yaw: 7, size: [0.15, 0.01, 0.098], material: "litterC" },
        { type: "box", at: [x + 0.15, 0.032, z - 0.02], yaw: 7, size: [0.078, 0.01, 0.084], material: "litterC" },
      ]
    }).flat(),
    // Low, so she sits at it as in the painting, her arms on the carpet.
    { type: "fortuneTable", at: TABLE, yaw: 90, height: 0.56 },
    // The carpet she sits on, and a crate of her trinkets with a lantern hung on an iron pole by her shoulder.
    { type: "box", at: [TABLE[0] - 0.25, 0.01, TABLE[1]], size: [1.9, 0.02, 1.3], material: "carpet" },
    { type: "plankCrate", at: [TABLE[0] - 0.3, TABLE[1] + 1.1], yaw: 102, width: 0.56, height: 0.52, depth: 0.5 },
    { type: "poleLantern", at: [TABLE[0] - 0.9, TABLE[1] + 1.2], yaw: 180, height: 2.2, reach: 0.3, materials: { pole: "iron" } },
    { type: "lightShaft", at: [-3.6, -1.8], height: 24, top: 1.0, bottom: 2.8, tilt: 8, material: "sunbeam" },
    { type: "lightShaft", at: [1.2, -12], height: 24, top: 1.2, bottom: 3.2, tilt: -8, material: "sunbeam" },
    { type: "lightShaft", at: [-0.8, 10], height: 22, top: 0.9, bottom: 2.4, tilt: 6, material: "sunbeam" },
  ]
  // The ground by her table: fine short turf, fallen leaves in drifts and against the roots, and ferns at the foot of
  // the giant. None of it grows through her carpet, and the verge's tall grass keeps out from between the table and the
  // camera that looks at it.
  // Her carpet is longer than it is wide, so a row of small circles keeps it clear and the grass comes up to its edge.
  const RUG = [-0.95, -0.48, -0.02, 0.45].map((dx) => [TABLE[0] + dx, TABLE[1], 0.72])
  const ground: Obj[] = [
    {
      type: "grass",
      id: "turf",
      area: [-11.5, -7, -2.4, 4.5],
      count: 8000,
      height: [0.04, 0.12],
      blades: [5, 8],
      spread: 0.1,
      lean: [0.2, 0.9],
      width: 0.012,
      clump: 0.12,
      vary: 0.5,
      feather: 1.2,
      rim: [0.5, 1.6],
      clear: RUG,
      material: "turf",
    },
    { type: "leafLitter", id: "litter", area: [-12.5, -12, 4, 9], count: 3500, clear: RUG },
    ...(
      [
        [-6.7, -3.5, 0.7],
        [-5.9, -4.1, 0.5],
        [-6.5, 1.9, 0.65],
        [-7.6, 3.0, 0.8],
        [-5.6, 2.7, 0.45],
        [-9.9, -4.2, 0.8],
      ] as const
    ).map(([x, z, size]) => ({ type: "fern", at: [x, z], size, fronds: true, arch: 0.5, material: "frond" })),
  ]
  const mix = { traveler: 3, packer: 2, pilgrim: 1, merchant: 2, woman: 2, porter: 1, child: 1 }
  write(
    `${SETS}/marquis-road-fortune.json`,
    roadSet({
      id: "marquis-road-fortune",
      title: "The Marquis Road near Kordavos",
      seed: 3102,
      woods: "giants",
      road: BUSY_ROAD,
      width: 5.0,
      bounds: [-40, 0.4, -80, 40, 30, 40],
      clear: [
        [TABLE[0], TABLE[1], 3.0],
        [-3.6, -1.6, 2.4],
        // Camera places.
        [-2.6, -1.65, 1.6],
        [2.6, 9, 3],
      ],
      objects,
      // Thinner blades in clumps that grow taller at a root or a trunk, and ferns with fronds.
      verge: {
        blades: [8, 15],
        width: 0.02,
        clump: 0.5,
        vary: 0.7,
        rim: [0.9, 1.7],
        clear: [[-3.9, -1.6, 1.5], [-2.6, -1.65, 1.3], ...RUG],
      },
      fern: { fronds: true, arch: 0.45, material: "frond" },
      after: ground,
      // Deeper shade than the old forest path, as in the painting: brown trunks, a thinner haze, less green in the air.
      atmosphere: {
        hemisphere: { sky: "#b4c492", ground: "#2e3420", intensity: 0.95 },
        fog: { density: 0.013, color: "#76805c", start: 8 },
        exposure: 1.0,
      },
      // Oak bark from a photograph, with its furrows: Borina's table stands at the foot of a giant and the camera with it,
      // where the wood shader's grain read as pleated cloth. Moss lies on the roots.
      materials: {
        bark: { type: "image", map: "/stage/textures/bark-oak.jpg", size: [3.2, 3.2], tint: "#d8bc9c", roughness: 0.95, normal: "/stage/textures/bark-oak-normal.jpg", relief: 3.4, shade: true },
        rootMoss: { type: "rock", a: "#3a3626", b: "#4a4630", moss: "#2c4a1c", mossLight: "#5a8030", lichen: "#8a9070", mossAmount: 0.9, lichenAmount: 0.2, relief: 0.7 },
        grass: { type: "grass", base: "#263a18", tip: "#6f9638", backlight: 0.35 },
        turf: { type: "grass", base: "#3a5a22", tip: "#84a846", backlight: 0.3 },
        frond: { type: "grass", base: "#1a2a12", tip: "#5a8a32", backlight: 0.3 },
        litterA: { type: "plain", color: "#5a4526", roughness: 1 },
        litterB: { type: "plain", color: "#74612e", roughness: 1 },
        litterC: { type: "plain", color: "#463420", roughness: 1 },
        // Her things: a weathered box, the carpet's fringe, the ball's brass stand, a copper cup, and amber panes that
        // glow less than the flame behind them.
        crate: { type: "painted", map: "/stage/textures/hull-planks.jpg", size: [0.6, 0.9], tint: "#b0a088", plank: [0, 40], relief: 0.1, grime: 0.8, variance: 0.5, wear: 1 },
        carpet: { type: "image", map: "/stage/textures/library-rug.jpg", roughness: 1, tint: "#8e5e56", double: true },
        cards: { type: "plain", color: "#b9aa88", roughness: 0.8 },
        fringe: { type: "plain", color: "#6e3c2e", roughness: 1 },
        brass: { type: "metal", color: "#b08c3e", roughness: 0.38, metalness: 0.9 },
        copper: { type: "metal", color: "#a8623a", roughness: 0.42, metalness: 0.9 },
        lanternGlass: { type: "glass", color: "#c86a1c", roughness: 0.2, opacity: 0.55, emissive: "#ff7a1a", emissiveIntensity: 1.9 },
      },
      // Giant trunks fading into the haze where the scatter ends, ahead and behind (scripts/stage-backdrops.ts).
      backdrops: [
        { map: "/stage/textures/forest-path-depths.webp", arc: 120, yaw: 180, radius: 90, bottom: -7, top: 43, haze: 0.45 },
        { map: "/stage/textures/forest-path-depths.webp", arc: 120, yaw: 0, radius: 90, bottom: -7, top: 43, haze: 0.45 },
      ],
      crowd: {
        library: "realm-of-myr",
        avoid: {
          circles: [
            [TABLE[0], TABLE[1], 2.4],
            [-3.4, -1.6, 2.2],
            [-2.6, -1.65, 1.4],
          ],
          rects: [],
        },
        groups: [
          { type: "walkers", path: BUSY_ROAD.map(([x, z]) => [x + 1.2, z]), count: 34, mode: "pingpong", both: true, speed: [0.7, 1.2], lateral: [-0.9, 0.9], mix },
          { type: "walkers", path: BUSY_ROAD.map(([x, z]) => [x - 1.2, z]), count: 26, mode: "pingpong", both: true, speed: [0.7, 1.1], lateral: [-0.6, 0.6], mix },
          { type: "scatter", area: [-9, -60, 9, 30], count: 18, mix, density: [{ rect: [-2.6, -60, 2.6, 30], factor: 0 }], face: { toward: [0, -80], jitter: 60, share: 0.5 } },
        ],
      },
      marks: {
        table: { at: [-4.1, -1.6], label: "Borina's table" },
        reedPath: { at: [-5.7, 2.45], label: "the reed path to the river ferry" },
        roadAhead: { at: [1.0, -24], label: "the road on to Kordavos" },
        roadBack: { at: [0.6, 22], label: "the road back" },
        farVerge: { at: [3.6, -2], label: "the far side of the road" },
        giant: { at: [-6.0, 3.4], label: "the great tree" },
      },
      shots: {
        fortune: { position: [-2.6, 1.05, -1.65], target: [-5.6, 0.92, -1.6], fov: 42, label: "The fortune teller" },
        road: { position: [0.8, 1.7, 16], target: [0.4, 2.4, -40], fov: 55, label: "The road" },
        reeds: { position: [-2.25, 1.45, 3.32], target: [-6.25, 0.14, 2.56], fov: 49, label: "Ferry trail" },
        ball: { position: [-3.6, 1.0, -1.75], target: [-5.2, 0.72, -1.6], fov: 40, label: "The crystal ball" },
      },
    })
  )
  const cast = [{ ...member(BORINA, "Borina Runetongue", "Dwarf fortune teller", 1.2, "borina", [TABLE[0] - 0.52, TABLE[1]], [0, TABLE[1]]), seated: true }, ...party(FORTUNE_SPOTS, BORINA)]
  staging(
    "the-fortune-teller",
    "marquis-road-fortune",
    cast,
    {
      party: partyShot([-3.22, 2.05, 0.09], "Party", 65, FORTUNE_SPOTS.length),
      borina: shotOn(BORINA, 2.4, 0, 1.25, 0.95, "Borina", 44),
    },
    "fortune",
    { opening: { from: "borina", to: "ball", duration: 3200, ease: "glide" } }
  )
}

// ── The Gates Ahead: the road before the south gate ──
// The gate set from out on the road, where the party comes over the last rise and joins the end of the line.
const GATE_SPOTS: V2[] = [
  [-1.5, 130.3],
  [-0.1, 131.1],
  [-0.9, 129.4],
]
function gatesAhead() {
  staging(
    "the-gates-ahead",
    "kordavos-south-gate",
    party(GATE_SPOTS, [0, 0]),
    {
      // From behind them, the gate ahead beyond their shoulders.
      party: partyShot([1.8, 1.9, 4.6], "Party", 58),
    },
    "queue"
  )
}

mkdirSync(STAGINGS, { recursive: true })
hillRoad()
busyRoad()
gatesAhead()
console.log("Wrote 2 sets and 3 stagings for The Road to Kordavos.")
