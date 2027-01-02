import { z } from "zod"
import { coord, deg, matName, num, size, vec2, vec3 } from "../builders/types"
import { PAWN_KINDS } from "../figures/pawns"
import { STAGE_EXPOSURE } from "../render/exposure"
import { HERALDRY } from "../materials/heraldry"
import { floorLevelSchema, levelConnectorSchema, planDropSchema, setHazardSchema, traversalLinkSchema } from "./plan"

// Set spec v1 (`d20.stage.set`): a location, authored once and reused across encounters. JSON only; the kit interprets
// it through parametric builders (see ../builders). Metres, y up, the set faces +z; angles in degrees; colours as hex.
// Every value is bounded: a set is untrusted input (owner decision, 2026-09-29).

export const LIMITS = { objects: 4000, placed: 30000, depth: 6, vertices: 14_000_000, people: 4000, materials: 128 }

const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, "colours are #rrggbb")
// Point lights: warm lamps that pool on surfaces nearby and fade out by `distance`, in metres. No shadows. One that hangs
// `ashore` goes by with the bank past a boat adrift.
const lamps = z
  .array(z.object({ at: vec3, color, intensity: num(0, 500), distance: num(0.5, 200), decay: num(0, 3).default(2), ashore: z.literal(true).optional() }).strict())
  .max(8)
  .default([])
// Angles are half-cones in degrees. Only soft falloff is allowed, even with a cookie.
const spot = z.object({
  at: vec3,
  target: vec3,
  color,
  intensity: num(0, 500),
  distance: num(0.5, 200),
  angle: num(1, 85),
  penumbra: num(0.7, 1).default(0.9),
  decay: num(0, 3).default(2),
  castShadow: z.boolean().default(true),
  shadowIntensity: num(0, 1).default(1),
  shadowSize: z.union([z.literal(512), z.literal(1024)]).default(512),
  map: z.literal("soft").optional(),
}).strict().refine((s) => s.at.some((v, i) => v !== s.target[i]), "Aim the spot away from its source")
const spots = z.array(spot).max(3).optional()
const name = matName
// Loose earth and litter over a set's level ground, so nothing stands on a bare, even floor. `box` is x0, z0, x1, z1.
const GROUND_LITTER = ["pebble", "tuft", "leaf", "straw", "chip"] as const
const ground = z
  .object({
    // The materials that make the ground. What stands on them is soiled at the foot.
    materials: z.array(matName).min(1).max(8),
    // Materials that stand on it and stay clean: the black behind an open door.
    clean: z.array(matName).max(16).default([]),
    level: coord.default(0),
    box: z.tuple([coord, coord, coord, coord]),
    // How much mud lies over the paving, dark and pale, and how far it banks out from a wall, in metres.
    mud: num(0, 1).default(0.5),
    colors: z.tuple([color, color]).default(["#2e241b", "#57462f"]),
    reach: num(0, 1.5).default(0.7),
    // How high it splashes up what stands there, in metres.
    splash: num(0, 1).default(0.25),
    damp: num(0, 1).default(0.3),
    // The shade under and against what stands there.
    contact: num(0, 1).default(0.6),
    // `density` is pieces a square metre at the thickest, on the high tier. `edge` gathers them along walls.
    scatter: z
      .array(
        z
          .object({
            kind: z.enum(GROUND_LITTER),
            density: num(0, 60),
            edge: num(0, 1).default(0.7),
            size: num(0.2, 4).default(1),
            colors: z.array(color).min(1).max(4),
          })
          .strict()
      )
      .max(6)
      .default([]),
  })
  .strict()
  .refine(({ box }) => box[0] < box[2] && box[1] < box[3], "The ground's box runs from its least corner to its greatest")
const slug = z.string().regex(/^[a-z0-9][a-z0-9-]{0,79}$/, "ids are lowercase slugs")
const unit = num(0, 1)
const varnish = { clearcoat: unit.optional(), clearcoatRoughness: unit.optional() }
const fabric = { sheen: unit.optional(), sheenRoughness: unit.optional(), sheenColor: color.optional() }
const wet = { wetness: unit.optional(), rain: unit.optional() }

const masonry = z
  .object({
    type: z.literal("masonry"),
    ...wet,
    a: color,
    b: color,
    c: color,
    mortar: color.optional(),
    block: z.tuple([num(0.05, 200), num(0.05, 200)]).optional(),
    joint: num(0, 1).optional(),
    relief: num(0, 1).optional(),
    grime: num(0, 3).optional(),
    variance: num(0, 2).optional(),
    seed: num(0, 1000).optional(),
    scale: num(0.1, 10).optional(),
    roughness: unit.optional(),
    ground: z.boolean().optional(),
    roads: z.boolean().optional(),
    // Ground only: rounded cobbles of about this size in metres, laid in no courses, in place of the coursed blocks.
    stones: num(0.1, 2).optional(),
    // Walls only: a lime render over the wall, stained and cracked, fallen away over about this share to show brick.
    render: unit.optional(),
    // Ground only: the share of the drifted dust that buries the stones in patches, 1 unless given.
    dust: unit.optional(),
    // Cobbles only: stone faces pitted and mottled, dark at the rim, with moss and straw in the joints.
    worn: unit.optional(),
    doubleSided: z.boolean().optional(),
  })
  .strict()
const wood = z
  .object({
    type: z.literal("wood"),
    ...wet,
    ...varnish,
    a: color,
    b: color,
    c: color,
    dark: color.optional(),
    plank: z.tuple([num(0, 5), num(0.05, 200)]).optional(),
    relief: num(0, 1).optional(),
    wear: num(0, 3).optional(),
    variance: num(0, 2).optional(),
    seed: num(0, 1000).optional(),
    grime: num(0, 3).optional(),
    roughness: unit.optional(),
  })
  .strict()
// Painted textures from scripts/stage-textures.ts, served from public/stage/textures. A set is untrusted: that folder only.
const texture = z.string().regex(/^\/stage\/textures\/[a-z0-9][a-z0-9-]{0,79}\.(jpg|webp|png)$/, "textures live in /stage/textures")
// Boards painted from an image: `map` is one board's grain, laid along each piece's grain axis with the wood shader's
// seams, worn arrises and grime. size = [across, along] the grain in metres that the image covers; tint multiplies it.
// nails 0..1 sets nail heads near each board's ends.
const painted = z
  .object({
    type: z.literal("painted"),
    ...wet,
    ...varnish,
    map: texture,
    size: z.tuple([num(0.05, 20), num(0.05, 40)]).optional(),
    tint: color.optional(),
    dark: color.optional(),
    plank: z.tuple([num(0, 5), num(0.05, 200)]).optional(),
    relief: num(0, 1).optional(),
    wear: num(0, 3).optional(),
    variance: num(0, 2).optional(),
    seed: num(0, 1000).optional(),
    grime: num(0, 3).optional(),
    nails: unit.optional(),
    roughness: unit.optional(),
  })
  .strict()
// Cut-out cards such as hanging moss: an image with alpha, lit from both sides, casting no shadow.
const card = z.object({ type: z.literal("card"), map: texture, tint: color.optional(), roughness: unit.optional() }).strict()
// A painting laid on a surface by the builder's own uv (a rug, a fresco, a book's spine, stained glass): `tint` multiplies
// it, `glow` lights it from within by its own colours (glass with daylight behind it), `double` shows both sides. `size`
// is the metres one tile covers on surfaces whose uv runs in metres (walls, boxes). `normal` is the same picture's
// normal map (OpenGL green up), `relief` how deep it reads: bark seen from an arm's length needs its furrows. `shade`
// lets a builder darken and tint it by place, as a tree does its bark where moss grows and where it meets the ground.
// `matte` takes off the last of its shine: under a strong sun even a rough surface shines a little, which greys deep moss.
const image = z
  .object({
    type: z.literal("image"),
    // `floor: false` is drawn and never stood on: rushes in the shallows, a slack rope. The floor plan leaves the water
    // under it to swim in (scripts/stage-water.ts).
    floor: z.literal(false).optional(),
    // A texture alone cannot tell the floor what a step should sound like.
    footstep: z.enum(["leaves", "earth", "gravel", "wood", "stone", "soft"]).optional(),
    ...varnish,
    map: texture,
    size: z.tuple([num(0.05, 100), num(0.05, 100)]).optional(),
    tint: color.optional(),
    roughness: unit.optional(),
    metalness: unit.optional(),
    glow: num(0, 20).optional(),
    double: z.boolean().optional(),
    normal: texture.optional(),
    roughnessMap: texture.optional(),
    metalnessMap: texture.optional(),
    aoMap: texture.optional(),
    aoIntensity: num(0, 2).optional(),
    antiTile: z.union([z.boolean(), unit]).optional(),
    relief: num(0, 4).optional(),
    shade: z.boolean().optional(),
    matte: z.literal(true).optional(),
    // `shadow: false` for sprigs and straw, whose shadows from a lamp among them fall as smudges.
    shadow: z.boolean().optional(),
    // `mirrored: false` is left out of still water's reflection: what grows on the near bank, which it never shows.
    mirrored: z.literal(false).optional(),
    // A level floor so polished the room shows in it, 0..1. The stage draws a reflection for it where the tier has one.
    polish: unit.optional(),
    // Moss with depth: how many layers its picture is cut into by the height in its alpha (materials/pile.ts).
    pile: z.number().int().min(2).max(24).optional(),
  })
  .strict()
const cloth = z
  .object({
    type: z.literal("cloth"),
    ...fabric,
    color,
    heraldry: z.enum(HERALDRY).optional(),
    map: texture.optional(),
    tatters: z.tuple([z.number().int().min(0).max(40), num(0, 0.6)]).optional(),
    // Sewn canvas, in panels with seams, stitches and water marks, for an awning seen from under it.
    canvas: z.boolean().optional(),
    amp: num(0, 3).optional(),
    freq: num(0.1, 5).optional(),
    shadow: z.boolean().optional(),
  })
  .strict()
const burlap = z.object({ type: z.literal("burlap"), ...fabric, color, roughness: unit.optional() }).strict()
const decal = z.object({ type: z.literal("decal"), color, opacity: unit, roughness: unit.optional() }).strict()
// Light in the air: additive, unlit and shadowless (shafts of moonlight through a canopy).
const glow = z.object({ type: z.literal("glow"), color, opacity: unit.optional() }).strict()
// Mist banks: soft cloud cards in the fog's colour, unlit and shadowless (see the `mist` builder).
const mist = z.object({ type: z.literal("mist"), color, opacity: unit.optional() }).strict()
// Live flame on upright cards (a brazier's fire): additive, unlit and shadowless, licking upward. `color` is the body
// of the flame, between the white-gold root and the red tips.
// `form` (default `cards`): `tongues` draws separate licking tongues over a hot bed that stack to a bright fire,
// `blaze` a ragged sheet of fire torn by its own draught, for a hearth seen from in front,
// `halo` a soft round glow about a candle flame, `glint` a still round light far out of focus (see `fire` in
// materials/surfaces.ts).
const fire = z.object({ type: z.literal("fire"), color: color.optional(), intensity: num(0, 4).optional(), form: z.enum(["cards", "tongues", "blaze", "halo", "glint"]).optional() }).strict()
// A seer's crystal ball, for spheres: dark glass with light swirling inside. `glow` is the light's colour. `lens` is a round
// picture of what is seen through it, which turns to face whoever looks, as the view through a real ball does.
const orb = z.object({ type: z.literal("orb"), color: color.optional(), glow: color.optional(), lens: texture.optional() }).strict()
// Leaves: painted leaf clusters with gaps, for tree crowns, bushes and ferns.
// With `map` (painted leaf clumps from scripts/stage-textures.ts) crowns and bushes are built from crossed leaf cards.
// `shadow: false` keeps low growth (bushes, ferns) out of the shadow map, where dense foliage costs the most.
// `sway` (0..2, default 0) opts the foliage into a 2-layer woodland wind sway and near-camera leaf flutter.
// `round: true` lights both faces of a card by its own normals, for growth whose normals follow the whole crown.
// `edges: false` thins a card away as it turns edge on to the eye, where its leaves would smear into streaks.
const foliage = z.object({ type: z.literal("foliage"), edges: z.literal(false).optional(), mirrored: z.literal(false).optional(), backlight: unit.optional(), round: z.boolean().optional(), color, roughness: unit.optional(), map: texture.optional(), shadow: z.boolean().optional(), sway: num(0, 2).optional() }).strict()
const metal = z.object({ type: z.literal("metal"), color, roughness: unit.optional(), metalness: unit.optional() }).strict()
const plain = z.object({ type: z.literal("plain"), ...varnish, color, roughness: unit.optional(), emissive: color.optional(), emissiveIntensity: num(0, 20).optional() }).strict()
// Window glass: see-through, seen from the front of each pane only, so a lit window glows from outside while the room
// behind it shows through, and from inside the night shows through it.
// `form: "seeded"`: each pane its own tone, with rain specks and less of the sky's reflection (see `seededGlass`).
const glass = z
  .object({ type: z.literal("glass"), color, opacity: unit.default(0.35), roughness: unit.optional(), emissive: color.optional(), emissiveIntensity: num(0, 20).optional(), form: z.enum(["clear", "seeded"]).optional() })
  .strict()
// Field stone with moss and lichen, painted from world position (menhirs, boulders, flagstones).
const rock = z
  .object({
    type: z.literal("rock"),
    ...wet,
    a: color.optional(),
    b: color.optional(),
    moss: color.optional(),
    mossLight: color.optional(),
    lichen: color.optional(),
    mossAmount: unit.optional(),
    lichenAmount: unit.optional(),
    relief: num(0, 3).optional(),
    scale: num(0.1, 10).optional(),
    seed: num(0, 1000).optional(),
  })
  .strict()
// A meadow floor: grass, moss, bare earth, pebbles, fallen leaves and wildflowers.
const meadow = z
  .object({
    type: z.literal("meadow"),
    ...wet,
    grass: color.optional(),
    grassDark: color.optional(),
    moss: color.optional(),
    dry: color.optional(),
    dirt: color.optional(),
    litter: color.optional(),
    dirtAmount: unit.optional(),
    pebbles: unit.optional(),
    litterAmount: unit.optional(),
    flowers: unit.optional(),
    relief: num(0, 3).optional(),
    seed: num(0, 1000).optional(),
    // A worn track painted into the floor along these points, `pathWidth` metres across, its edges soft and broken.
    path: z.array(vec2).min(2).max(32).optional(),
    pathWidth: num(0.2, 10).optional(),
    // Ground trodden bare inside these rectangles [x0, z0, x1, z1], the edge fraying into the grass over `wornEdge` metres.
    worn: z.array(z.tuple([coord, coord, coord, coord])).min(1).max(8).optional(),
    wornEdge: num(0.5, 40).optional(),
  })
  .strict()
// Grass blades and heather, dark at the root and `tip` coloured at the top.
// `backlight` (0..1, default 0) adds subtle warm sun-through-blade translucency when looking toward the sun.
const grass = z.object({ type: z.literal("grass"), base: color.optional(), tip: color.optional(), roughness: unit.optional(), backlight: num(0, 1).optional() }).strict()
// Running water that mirrors the sky. `flow` is the downstream direction [x, z].
// `mirror` 0..1 blends in a true planar reflection of the set (lit windows, hulls, trees) where the tier draws one.
// `rain` 0..1 adds expanding raindrop rings across the surface.
const water = z
  .object({
    type: z.literal("water"),
    color: color.optional(),
    reflect: num(0, 20).optional(),
    ripple: num(0, 5).optional(),
    flow: z.tuple([num(-1, 1), num(-1, 1)]).optional(),
    mirror: unit.optional(),
    // False leaves the cast out of the mirror, for water nobody is ever seen in. Three heroes cost it 600,000 triangles.
    mirrorCast: z.boolean().optional(),
    // Ripples lean toward the eye, so water throws back more of the sky than a flat mirror does. 0.5 shows at each place
    // what a flat one would show half as far off.
    rise: num(0, 0.8).optional(),
    rain: unit.optional(),
    // The brightest a lamp's or the sun's glint may be, where 1 is white. Without it, lamps near still water flash as the camera moves.
    glint: num(0.1, 20).optional(),
    // The moon's path on the water: which way it lies, as `disc` gives the moon, its colour and how bright it is.
    glade: z.object({ way: vec3, color: color.default("#cfe2f4"), gain: num(0, 10).default(1) }).strict().optional(),
  })
  .strict()
export const materialSpec = z.discriminatedUnion("type", [masonry, wood, painted, card, image, cloth, burlap, foliage, decal, glow, mist, fire, orb, metal, plain, glass, rock, meadow, grass, water])
export type MaterialSpec = z.infer<typeof materialSpec>

// An object is `{ type, id?, at?, yaw?, materials?, ...params }`; params are checked by the builder named by `type`.
export const objectEnvelope = z.looseObject({
  type: z.string().regex(/^[a-zA-Z][a-zA-Z0-9]{0,39}$/),
  id: z.string().max(80).optional(),
  at: z.union([vec2, vec3]).optional(),
  yaw: deg.optional(),
  materials: z.record(name, name).optional(),
  // The room this part roofs over, by its place in `rooms`: it fades with that room's roof (`cutaway` there). For what
  // starts below the roof, such as beams on braces. `false` holds a part back. What a layout places takes its layout's.
  cutawayRoom: z.union([z.number().int().min(0).max(3), z.literal(false)]).optional(),
  // Which side of the water it is on, in a set with a `vessel`. Left out, a part placed (`at` or `from`) within the
  // vessel's outline is aboard and any other ashore. `moored` is a rope that holds the boat, gone once it casts off, and
  // `cut` what is left of one ashore, seen only then.
  vessel: z.enum(["aboard", "ashore", "moored", "cut"]).optional(),
})
export type ObjectSpec = z.infer<typeof objectEnvelope>

const mix = z.partialRecord(z.enum(PAWN_KINDS), num(0, 1000))
const pathRef = z.union([name, z.array(vec2).min(2).max(256)])
const rect = z.tuple([coord, coord, coord, coord])
const crowdGroup = z.discriminatedUnion("type", [
  // People at random in an area; `density` rects multiply the chance of standing there (factors multiply where rects overlap).
  z
    .object({
      type: z.literal("scatter"),
      area: rect,
      count: z.number().int().min(1).max(LIMITS.people),
      mix,
      density: z
        .array(z.object({ rect, factor: num(0, 20) }).strict())
        .max(24)
        .default([]),
      face: z
        .object({ toward: vec2, jitter: num(0, 180).default(50), share: unit.default(0.7) })
        .strict()
        .optional(),
      avoid: z.boolean().default(true),
    })
    .strict(),
  // A rank: evenly spaced from `from` to `to`, all facing `yaw`.
  z.object({ type: z.literal("line"), from: vec2, to: vec2, count: z.number().int().min(1).max(400), mix, yaw: deg.default(0), scale: num(0.5, 2).optional() }).strict(),
  // Hand-placed people.
  z
    .object({
      type: z.literal("points"),
      people: z.array(z.object({ kind: z.enum(PAWN_KINDS), at: vec2, yaw: deg.default(0), scale: num(0.5, 2).optional(), y: num(-10, 300).optional() }).strict()).max(1000),
    })
    .strict(),
  // A standing line along a path, facing its start (a queue).
  z
    .object({
      type: z.literal("path"),
      id: name.optional(),
      path: pathRef,
      count: z.number().int().min(1).max(1000),
      start: num(0, 2000).default(0),
      spacing: z.tuple([num(0.3, 20), num(0.3, 20)]).default([0.75, 1.25]),
      lateral: num(0, 5).default(0.14),
      mix,
    })
    .strict(),
  // People walking a path: `loop` wraps at the end, `pingpong` turns around.
  z
    .object({
      type: z.literal("walkers"),
      path: pathRef,
      count: z.number().int().min(1).max(1000),
      mode: z.enum(["loop", "pingpong"]).default("loop"),
      speed: z.tuple([num(0.1, 5), num(0.1, 5)]).default([0.8, 1.2]),
      lateral: z.tuple([num(-20, 20), num(-20, 20)]).default([0, 0]),
      both: z.boolean().default(false),
      mix,
    })
    .strict(),
  // One person on each builder anchor with this tag (parapet lookouts).
  z.object({ type: z.literal("anchors"), tag: z.string().max(40), mix, jitter: num(0, 5).default(0.5), yaw: z.tuple([deg, deg]).default([-35, 35]) }).strict(),
])
export type CrowdGroup = z.infer<typeof crowdGroup>

// Ambient loops the set can run. A queue: an official works a line (a `path` crowd group with an id) at a station;
// those who pass follow `pass` to a point in `passEnd` (cast members to `castEnd`), and are recycled: they reappear in a
// `spawn` rectangle, walk by the nearest `via` point and park near `park` until there is room at the tail.
const rect4 = z.tuple([coord, coord, coord, coord])
export const queueLoopSpec = z
  .object({
    type: z.literal("queue"),
    id: name,
    crowd: name,
    path: name,
    station: name,
    counter: vec3,
    pass: z.array(vec2).min(1).max(16),
    passEnd: rect4,
    castEnd: vec2,
    recycle: z.object({ spawn: z.array(rect4).min(1).max(8), via: z.array(vec2).min(1).max(8), park: vec2, parkJitter: z.tuple([num(0, 20), num(0, 20)]).default([0.6, 1.7]) }).strict(),
    spacing: z
      .object({ within: num(0.3, 5).default(0.75), between: num(0.3, 10).default(1.25), pair: num(0.3, 5).default(0.85), abreast: z.number().int().min(1).max(3).default(1) })
      .strict()
      .default({ within: 0.75, between: 1.25, pair: 0.85, abreast: 1 }),
  })
  .strict()
export type QueueLoopSpecInput = z.infer<typeof queueLoopSpec>

const shot = z
  .object({
    position: vec3,
    target: vec3,
    fov: num(10, 120),
    label: z.string().max(80).optional(),
  })
  .strict()

// A painted set. The camera stands only at `points`, tripods it turns and zooms
// on. Each point carries up to three paintings made from it: `map` is the picture, `quaternion`, `fov` (vertical,
// degrees) and `aspect` the camera it was painted for. The first is the widest. Later ones are closer views of part of
// it, which the engine prefers wherever they are sharper. `clear` is the same view painted with the flags, banners and
// awnings taken down, shown where the wind moves that cloth aside. Pictures live in /stage/paintings.
const picture = z.string().regex(/^\/stage\/paintings\/[a-z0-9][a-z0-9/-]{0,119}\.(jpg|webp|png)$/, "paintings live in /stage/paintings")
export const PAINTINGS_PER_POINT = 3
const painting = z
  .object({ map: picture, clear: picture.optional(), quaternion: z.tuple([num(-1, 1), num(-1, 1), num(-1, 1), num(-1, 1)]), fov: num(4, 120), aspect: num(0.3, 4).default(1.5) })
  .strict()
const paintedSet = z
  .object({
    // A painting is display colour and the frame is tone mapped after, so `gain` and `sat` bring it back out near where
    // it went in. By eye.
    gain: num(0, 4).default(1.3),
    sat: num(0, 2).default(0.9),
    // How much a figure's sun shadow darkens the paint under it. The set's own shadows are in the paintings.
    shadows: unit.default(0.55),
    // How far from its point the camera starts when it drifts in, in metres, with motion on. 0 for no drift.
    drift: num(0, 0.4).default(0.15),
    // The colour of the light the figures stand in, where it is not the paintings' morning sun: a firelit room. Cards
    // show their art evenly lit, so in a dim amber room they read as cut-outs in daylight. This tints and dims them
    // all alike, as a grade and not as light: no highlights, no shade.
    light: color.optional(),
    // The crowd's art to match the paintings, in place of `crowd.library`.
    crowd: slug.optional(),
    points: z.record(name, z.object({ position: vec3, label: z.string().max(80).optional(), paintings: z.array(painting).min(1).max(PAINTINGS_PER_POINT) }).strict()),
  })
  .strict()

// The sound a set plays under everything, up to three beds at once. The stage only names them: the UI plays them.
export const AMBIENCE_BEDS = ["hearth", "crowd", "wind", "night", "birds", "river", "dawn", "dungeon", "drip", "rain", "roof-rain", "storm", "hull", "festival"] as const
export type AmbienceBed = (typeof AMBIENCE_BEDS)[number]
export const ambienceSchema = z.array(z.enum(AMBIENCE_BEDS)).max(3).optional()

// What drifts through a set's air, drawn by the graphics card alone (`ambient` in ../life.ts), and how much the set stirs
// with it. Each layer is a preset by name: `density` is a share of the preset's own thickness. A `box` (x0, y0, z0, x1,
// y1, z1) keeps a layer to a room or a glade. Without one it hangs round whatever the camera looks at, from `level` up.
// Embers rise from `sources`, or from every fire the set's builders light. Rain, snow, leaves and petals stop while the
// camera stands in a room.
export const AMBIENT_PRESETS = ["dust", "embers", "mist", "leaves", "petals", "rain", "snow"] as const
export type AmbientPreset = (typeof AMBIENT_PRESETS)[number]
const ambientLayer = z
  .object({
    preset: z.enum(AMBIENT_PRESETS),
    density: num(0.05, 4).default(1),
    colors: z.array(color).min(1).max(4).optional(),
    box: z.tuple([coord, coord, coord, coord, coord, coord]).optional(),
    sources: z.array(vec3).min(1).max(16).optional(),
  })
  .strict()
  .refine(({ box: b }) => !b || (b[0] < b[3] && b[1] < b[4] && b[2] < b[5]), "A layer's box runs from its least corner to its greatest")
  .refine(({ preset, sources }) => !sources || preset === "embers", "Only embers rise from sources")
  .refine(({ preset, box }) => !box || preset !== "embers", "Embers take sources, not a box")
export const ambientMotionSchema = z
  .object({
    layers: z.array(ambientLayer).max(4).default([]),
    // The ground the open layers fall to.
    level: coord.default(0),
    // How far leaves bend in the wind where their own material does not say (`sway`), and how far warm lamps waver where
    // `atmosphere.contrast` does not say (`flicker`).
    sway: num(0, 2).default(0.3),
    flicker: unit.default(0.4),
  })
  .strict()
export type AmbientMotion = z.output<typeof ambientMotionSchema>

export const setSpecSchema = z
  .object({
    format: z.literal("d20.stage.set"),
    version: z.literal(1),
    id: slug,
    settingId: slug,
    locationId: slug,
    title: z.string().min(1).max(120),
    seed: z.number().int().min(0).max(4294967295),
    ambience: ambienceSchema,
    atmosphere: z
      .object({
        sun: z
          .object({
            direction: vec3,
            // Where the disc shows in the sky, if not where the light comes from.
            disc: vec3.optional(),
            color,
            intensity: num(0, 20),
            target: vec3.default([0, 0, 0]),
            distance: num(10, 2000).default(260),
            // `size` caps the shadow map below the tier's: a misty or moonlit set with dense foliage gains little from 4096.
            shadow: z.object({ left: coord, right: coord, top: coord, bottom: coord, near: num(0.1, 1000), far: num(1, 5000), size: z.number().int().min(512).max(4096).optional() }).strict(),
          })
          .strict(),
        hemisphere: z.object({ sky: color, ground: color, intensity: num(0, 5) }).strict(),
        // `gain` dims the whole painted sky, clouds and sun glow included: below 1 for dusk and night. `clouds` thins the
        // cumulus, and `stars` fades in a star field for night. `moon` draws a crisp moon of that radius in degrees at the
        // sun's disc, in place of the soft sun.
        sky: z.object({ horizon: color, mid: color, zenith: color, gain: num(0, 2).default(1), clouds: unit.default(1), stars: unit.default(0), moon: num(0, 10).default(0), night: unit.optional() }).strict(),
        // `color` sets mist apart from the sky: pale mist glowing between dark trees on a moonlit night.
        // `start` keeps the near ground clear: haze builds only beyond it, in metres, as in a painting's aerial depth.
        // `ground` adds a volumetric low-lying mist layer that hugs `level` (e.g. a river) and thins with `height`,
        // broken into drifting pockets by 3D world-space noise — natural from every camera angle, with no flat cards.
        fog: z
          .object({
            density: num(0, 0.05),
            color: color.optional(),
            start: num(0, 200).default(0),
            ground: z
              .object({
                density: num(0, 0.25),
                level: num(-20, 20).default(0),
                height: size(40).default(3.5),
                color: color.optional(),
                start: num(0, 200).default(6),
                wisp: unit.default(0.65),
              })
              .strict()
              .optional(),
          })
          .strict(),
        // The sky's glow around the sun (or moon) and the haze toward it. Warm sunlight when unset.
        glow: color.optional(),
        // A soft light that travels with the camera, keeping nearby characters readable at night (a game convention):
        // warm against cool moonlight. `distance` is where it fades out, in metres.
        fill: z
          .object({ color, intensity: num(0, 50), distance: size(100).default(14) })
          .strict()
          .optional(),
        // Lamps and lit windows: warm point lights that pool on decks and walls and glint in water. No shadows.
        lights: lamps,
        spots,
        environment: num(0, 3).default(0.32),
        exposure: num(0.1, 4).default(STAGE_EXPOSURE),
        // A scripted time cut already accounts for elapsed adventure time. Keep the authored sun and sky.
        fixedHour: z.number().min(0).lt(24).optional(),
        // The paint pass's colour grade: warm umber shadows and parchment highlights, or neutral for moonlight.
        grade: z.enum(["warm", "neutral"]).default("warm"),
        // A look can override individual fields via its atmosphere. Positive temperature warms,
        // positive tint adds magenta. Contrast is the S-curve mix and saturation is a multiplier.
        post: z.object({
          temperature: num(-1, 1).optional(),
          tint: num(-1, 1).optional(),
          contrast: unit.optional(),
          saturation: num(0, 2).optional(),
          gradeStrength: unit.optional(),
          vignette: unit.optional(),
          hud: unit.optional(),
          bloomThreshold: num(0.1, 8).optional(),
          bloomStrength: num(0, 1).optional(),
        }).strict().optional(),
        // Sets warm firelight against cool shade, all through the set and its rooms (contrast.ts). `cool` takes light out
        // of the sky's fill and turns it blue, `warm` lifts and widens the flames, and `flicker` is how far they waver.
        contrast: z.object({ cool: unit.default(0), warm: unit.default(0), flicker: unit.default(0) }).strict().optional(),
        wind: num(0, 3).default(0.8),
      })
      .strict(),
    ground: ground.optional(),
    // Rooms the camera can stand in, such as a boat's saloon. While it is inside one (`box` is [x0, y0, z0, x1, y1, z1]),
    // the sky's light (hemisphere and environment) drops to `ambient` of itself, the camera's fill to `fill`, and the
    // room's own lamps replace the set's lights, so the room is dark but for its lamps, as in a painting.
    rooms: z
      .array(
        z
          .object({
            box: z.tuple([coord, coord, coord, coord, coord, coord]),
            ambient: unit.default(0.25),
            // The light in its shadows, in the sky's colours (the hemisphere), over what `ambient` lets in.
            shade: num(0, 2).optional(),
            fill: num(0, 50).optional(),
            exposure: num(0.1, 4).optional(),
            lights: lamps,
            spots,
            probe: z.object({ intensity: num(0, 4).default(0.5), reflections: z.boolean().default(true) }).strict().optional(),
            // The beds heard while the camera is in the room, in place of the set's.
            ambience: ambienceSchema,
            // The roof comes away when the camera looks down into the room from among its rafters or over them
            // (`RoofCutaway` in ../room-visibility.ts). Its roof is whatever the set places at `above` or higher over
            // the room, its boards, beams and loft, and the parts tagged with its `cutawayRoom`. Set `above` just under
            // the lowest rafter. A roof out of sight still throws its shadows, and the room keeps its own light.
            cutaway: z.object({ above: coord }).strict().optional(),
          })
          .strict()
      )
      .max(4)
      .default([]),
    camera: z
      .object({
        near: num(0.05, 10).default(0.3),
        far: num(100, 10000).default(2400),
        min: vec3,
        max: vec3,
        maxDistance: num(1, 2000).default(320),
      })
      .strict(),
    materials: z.record(name, materialSpec),
    objects: z.array(objectEnvelope).max(LIMITS.objects),
    land: z
      .object({ inner: size(5000), outer: size(10000), palette: z.array(color).min(1).max(12), hills: num(0, 5).default(1) })
      .strict()
      .optional(),
    // Painted panoramas of far scenery, keyed to alpha (scripts/stage-backdrops.ts), each on a cylinder of `radius` round
    // the set's centre. One covers `arc` degrees centred on `yaw` (0 looks down -z, 90 down -x), from `bottom` to `top`
    // degrees of elevation. The sky shows through where it is clear, and the land in front hides what lies below the
    // horizon. Later ones draw over earlier ones, so a nearer, lower painting can overlap a farther one's edge. A painting
    // is already display colour, so `gain` brings it back down after AgX, and `haze` blends it toward the fog.
    backdrops: z
      .array(
        z
          .object({
            map: texture,
            arc: num(10, 360),
            yaw: deg.default(0),
            bottom: num(-45, 45).default(-16),
            top: num(-45, 80).default(30),
            radius: num(50, 1400).default(520),
            feather: num(0, 0.5).default(0.06),
            gain: num(0, 2).default(0.6),
            haze: unit.default(0.3),
          })
          .strict()
      )
      .max(4)
      .default([]),
    crowd: z
      .object({
        library: slug,
        avoid: z
          .object({
            rects: z
              .array(z.tuple([coord, coord, num(0, 1000), num(0, 1000), deg]))
              .max(64)
              .default([]),
            circles: z
              .array(z.tuple([coord, coord, num(0, 1000)]))
              .max(64)
              .default([]),
          })
          .strict()
          .default({ rects: [], circles: [] }),
        groups: z.array(crowdGroup).max(64),
      })
      .strict()
      .optional(),
    // A boat that may cast off and drift in play (src/bank.ts): what it is called, its outline on the water in metres, and
    // a unit step downstream and out from where it lies. The scene stays with the boat, and all that is ashore goes by.
    vessel: z.object({ name: z.string().min(1).max(60), outline: z.array(vec2).min(3).max(64), down: vec2, out: vec2 }).strict().optional(),
    // Named spots. A `label` makes a mark a place players can refer to ("the gap in the barrier"): the floor plan
    // names it, and the engine may move characters to it. `obscured` says whoever stands at a labelled place is hard to
    // see at all, in thick growth or the like (the rules' Heavily Obscured): one may take the Hide action there.
    marks: z.record(name, z.object({ at: vec2, yaw: deg.optional(), label: z.string().max(80).optional(), obscured: z.literal(true).optional() }).strict()).default({}),
    // Optional authored traversal geometry for elevated surfaces, links, drops, and water depth that primitive
    // builders alone do not emit (rooftops, raised stages, hanging ropes, cell doors, grates, crawlspaces).
    traversal: z
      .object({
        levels: z.array(floorLevelSchema).max(32).optional(),
        connectors: z.array(levelConnectorSchema).max(64).optional(),
        links: z.array(traversalLinkSchema).max(128).optional(),
        drops: z.array(planDropSchema).max(64).optional(),
        // Fire, ice or rubble that no part says by its type, such as frost under a played look's mist.
        hazards: z.array(setHazardSchema).max(32).optional(),
        waterDepth: num(0.1, 50).optional(),
      })
      .strict()
      .optional(),
    loops: z.array(queueLoopSpec).max(8).default([]),
    paths: z.record(name, z.array(vec2).min(2).max(256)).default({}),
    shots: z.record(name, shot),
    painted: paintedSet.optional(),
    life: z
      .object({
        birds: z
          .object({ count: z.number().int().min(1).max(400), center: vec2, spread: vec2, radius: z.tuple([size(1000), size(1000)]), height: z.tuple([num(0, 1000), num(0, 1000)]) })
          .strict()
          .optional(),
        dust: z
          .object({ count: z.number().int().min(1).max(6000), box: z.tuple([coord, coord, coord, coord, coord, coord]), color: color.optional(), pulse: z.boolean().optional() })
          .strict()
          .optional(),
        embers: z
          .object({ count: z.number().int().min(1).max(600), span: size(200).optional(), height: size(100).optional(), center: vec3.optional(), color: color.optional(), sources: z.array(vec3).min(1).max(16).optional() })
          .strict()
          .optional(),
        smoke: z.object({
          count: z.number().int().min(1).max(160), sources: z.array(vec3).min(1).max(16),
          height: size(30), span: size(10), opacity: unit.optional(),
        }).strict().optional(),
        rain: z.object({
          count: z.number().int().min(1).max(6000), span: size(100), height: size(60), opacity: unit.optional(),
        }).strict().optional(),
      })
      .strict()
      .default({}),
    ambientMotion: ambientMotionSchema.optional(),
  })
  .strict()
  .superRefine((s, ctx) => {
    if (Object.keys(s.materials).length > LIMITS.materials) ctx.addIssue({ code: "custom", message: `at most ${LIMITS.materials} materials`, path: ["materials"] })
    if (!Object.keys(s.shots).length) ctx.addIssue({ code: "custom", message: "a set needs at least one shot", path: ["shots"] })
    if (s.painted) {
      const n = Object.keys(s.painted.points).length
      if (n < 1 || n > 16) ctx.addIssue({ code: "custom", message: "a painted set has 1 to 16 points", path: ["painted", "points"] })
    }
    const people = (s.crowd?.groups ?? []).reduce((n, g) => n + ("count" in g ? g.count : g.type === "points" ? g.people.length : 0), 0)
    if (people > LIMITS.people) ctx.addIssue({ code: "custom", message: `at most ${LIMITS.people} people`, path: ["crowd"] })
  })

export type SetSpecInput = z.input<typeof setSpecSchema>
export type SetSpec = z.output<typeof setSpecSchema>
export type GroundSpec = z.output<typeof ground>
