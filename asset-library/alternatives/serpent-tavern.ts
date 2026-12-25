// The Silver Serpent as Opus 5.6 builds it: a sailors' tavern made out of a broken-up ship, late on a full night. Hull strakes
// and ribs for walls, a tarred deck for a ceiling, a silver sea serpent over the bar, and the moon coming in off the quay
// through a great round arch. The set keeps its plan, its marks and its cameras, and nothing solid moves. Shapes:
// packages/stage/src/builders/serpenthall*.ts. Textures: scripts/stage-textures-serpent.mjs. The company is seated by
// wyrm-company.ts, which sat the Dragonbone Inn's.
import { interiorLighting } from "@d20/stage/interior-lighting"
import type { MaterialSpec } from "@d20/stage/spec/set"
import type { DirectionalLight, Light, Object3D, SpotLight } from "three"
import type { Look } from "../looks"
import type { LookSet } from "../play"
import type { Made } from "./made"
import { named, own, place } from "./high-road"
import { QUAY_LOOK } from "./quayside"
import type { Patron } from "./wyrm-company"

type P2 = [number, number]
type P3 = [number, number, number]
type Spec = Record<string, unknown>
type Part = LookSet["objects"][number] & Spec
const T = "/stage/textures/"
const quay = QUAY_LOOK.made!.materials
const only = (names: string[]) => Object.fromEntries(names.map((n) => [n, quay[n]]))
const plank = (tint: string, roughness: number, more: Spec = {}) => ({ type: "image", map: `${T}serpent-planks.webp`, normal: `${T}serpent-planks-normal.webp`, roughnessMap: `${T}serpent-planks-arm.webp`, aoMap: `${T}serpent-planks-arm.webp`, size: [1, 2.2], relief: 1.5, tint, roughness, shade: true, ...more }) as MaterialSpec
// Tops that hands, elbows and spilt beer have oiled.
const tabled = (tint: string, roughness: number, size: P2, more: Spec = {}) => plank(tint, roughness, { map: `${T}serpent-top.webp`, roughnessMap: `${T}serpent-top-arm.webp`, size, relief: 1.9, ...more })
const oak = (tint: string, roughness: number, more: Spec = {}) => ({ type: "image", map: `${T}serpent-oak.webp`, normal: `${T}serpent-oak-normal.webp`, relief: 1.3, size: [0.85, 1.7], tint, roughness, shade: true, ...more }) as MaterialSpec
// Undyed linen under what is painted, glazed or baked, which its vertices colour.
const goods = (tint: string, roughness: number, more: Spec = {}) => ({ type: "image", floor: false, map: `${T}fair-linen.webp`, size: [0.5, 0.5], tint, roughness, shade: true, ...more }) as MaterialSpec
const clay = (tint: string, roughness: number, more: Spec = {}) => ({ type: "image", floor: false, map: `${T}serpent-clay.webp`, normal: `${T}serpent-clay-normal.webp`, relief: 0.7, size: [0.22, 0.22], tint, roughness, shade: true, ...more }) as MaterialSpec
// Its map is its own glow, so it is warm where a white cloth would light up grey.
const wax = (tint: string, glow: number) => ({ type: "image", floor: false, map: `${T}serpent-wax.webp`, tint, roughness: 0.5, glow, shade: true }) as MaterialSpec
const metal = (tint: string, roughness: number, metalness: number, more: Spec = {}) => ({ type: "image", floor: false, map: `${T}road-tarnish.webp`, size: [0.4, 0.4], tint, roughness, metalness, shade: true, ...more }) as MaterialSpec

const MATERIALS: Record<string, MaterialSpec> = {
  ...only(["fairPlaster", "fairTiles", "fairVoid", "quayStone", "quayOak", "quayPlank", "quayHull", "quayTar", "quayPaint", "quayGilt", "quaySack", "quayIron", "quayLit"]),
  // Wood. A plank's width is one strip of the picture, so only its length is in metres.
  serpFloor: { type: "image", footstep: "wood", map: `${T}serpent-floor.webp`, normal: `${T}serpent-planks-normal.webp`, roughnessMap: `${T}serpent-floor-arm.webp`, aoMap: `${T}serpent-floor-arm.webp`, size: [1, 2.6], relief: 1.25, tint: "#b0b0ae", roughness: 0.8, shade: true } as MaterialSpec,
  serpDeck: plank("#a2a09c", 1),
  serpHull: plank("#a9abac", 0.9),
  serpPlank: plank("#b6b0a6", 0.86),
  serpTop: tabled("#fff2e0", 0.72, [1, 1.6]),
  serpPaint: plank("#c8b49a", 0.62, { size: [1, 1.8], relief: 1.7 }),
  serpHelm: oak("#a08c80", 0.55, { size: [0.5, 0.8], relief: 1.2 }),
  // With no shine at all: seen edge on, a gouged face glitters along every ridge.
  serpOak: oak("#d2ccc4", 0.96, { matte: true }),
  serpMap: { type: "image", floor: false, map: `${T}serpent-map.webp`, normal: `${T}serpent-map-normal.webp`, relief: 0.9, tint: "#ecdfca", roughness: 1, shade: true, matte: true } as MaterialSpec,
  // Metal, glass and rope.
  serpSilver: metal("#ddd4c6", 0.36, 0.7),
  serpScale: { type: "image", floor: false, map: `${T}serpent-scales.webp`, normal: `${T}serpent-scales-normal.webp`, relief: 1.2, tint: "#f6ead8", roughness: 0.34, metalness: 0.66, shade: true } as MaterialSpec,
  serpFin: metal("#b9b0a2", 0.33, 0.74, { double: true }),
  serpFang: goods("#efe2c4", 0.4),
  serpEye: { type: "plain", color: "#3a1a04", roughness: 0.12, emissive: "#ff9a2c", emissiveIntensity: 1.6 },
  serpTongue: goods("#8c2a20", 0.35),
  serpBrass: metal("#dda652", 0.38, 0.8),
  serpRust: metal("#6a5648", 0.75, 0.45),
  serpJar: { type: "glass", color: "#d8a878", opacity: 0.3, roughness: 0.08, emissive: "#ff9a40", emissiveIntensity: 0.07 },
  serpWax: wax("#ffe2b8", 0.42),
  serpBlown: goods("#ffffff", 0.2, { clearcoat: 0.45, clearcoatRoughness: 0.15 }),
  serpGlaze: clay("#ffffff", 0.5, { clearcoat: 0.18, clearcoatRoughness: 0.3 }),
  // The harbour's own breath, standing on the quay and come a step or two in under the arch.
  serpMist: { type: "mist", color: "#8fbcd8", opacity: 0.12 },
  serpMistIn: { type: "mist", color: "#6f9cbc", opacity: 0.09 },
  serpGlobe: { type: "glass", color: "#d09a50", opacity: 0.72, roughness: 0.3, emissive: "#ffae52", emissiveIntensity: 1.1 },
  serpFloat: { type: "glass", color: "#6fa392", opacity: 0.5, roughness: 0.12 },
  // What a thing on a table throws from the candle beside it.
  serpShade: { type: "decal", color: "#080402", opacity: 0.72 },
  serpHide: { type: "image", floor: false, map: `${T}serpent-hide.webp`, glow: 0.03, tint: "#c6bcaa", roughness: 0.9 },
  serpSailors: { type: "image", floor: false, map: `${T}serpent-hide-sailors.webp`, glow: 0.05, tint: "#f0ece4", roughness: 0.9 },
  quayRope: { type: "image", floor: false, map: `${T}rope-hemp.jpg`, size: [0.16, 0.16], tint: "#a58f6c", roughness: 1, shade: true, matte: true } as MaterialSpec,
  quayNet: { type: "image", floor: false, map: `${T}rope-hemp.jpg`, size: [0.3, 0.3], tint: "#8f7f60", roughness: 1, shade: true } as MaterialSpec,
  // What the inn's tables, casks, crocks and candles are cut from, in this house's wood.
  wyrmPlanks: plank("#bcae9c", 0.84),
  wyrmTop: tabled("#e6dccc", 0.72, [1, 1.5]),
  wyrmBoard: tabled("#e6dccc", 0.9, [2.9, 1.8], { matte: true }),
  wyrmHewn: oak("#c8beb2", 0.88),
  wyrmDark: { type: "plain", color: "#060505", roughness: 1 },
  wyrmIron: metal("#4c4845", 0.7, 0.4),
  wyrmPewter: metal("#b4b2ae", 0.36, 0.62),
  wyrmGoods: goods("#ffffff", 0.8),
  wyrmGlaze: clay("#d8bca4", 0.42, { clearcoat: 0.2, clearcoatRoughness: 0.3 }),
  wyrmWax: wax("#ffffff", 0.3),
  wyrmHorn: { type: "glass", color: "#a8662a", opacity: 0.5, roughness: 0.5, emissive: "#ff8a2c", emissiveIntensity: 0.75 },
  wyrmFlame: { type: "plain", color: "#000000", roughness: 1, emissive: "#ffa040", emissiveIntensity: 5 },
  wyrmHalo: { type: "fire", color: "#ff983a", intensity: 0.26, form: "halo" },
  // The moon in the panes.
  wyrmGlass: { type: "glass", color: "#10171c", opacity: 0.95, roughness: 0.35, emissive: "#58788f", emissiveIntensity: 0.03, form: "seeded" },
  water: { type: "water", color: "#12303c", reflect: 0.7, ripple: 0.75, flow: [0, 1], glint: 0.1 } as MaterialSpec,
  quayFlagWet: { type: "image", footstep: "stone", map: `${T}quay-slab.webp`, normal: `${T}quay-slab-normal.webp`, relief: 1.2, size: [2.2, 2.2], tint: "#7f8a94", roughness: 0.6, shade: true, antiTile: 0.5 } as MaterialSpec,
}

// ── Who is in tonight ────────────────────────────────────────────────────────

const STOOL = 0.46
const DYE = { navy: "#2f3d52", tar: "#33302c", rust: "#7c4730", ochre: "#96733a", moss: "#4f583c", walnut: "#5b4330", woad: "#46586c", plum: "#5c3f48", oat: "#9c8c72", slate: "#50545a", brick: "#7a3d2e", sage: "#6a7560", sail: "#a89a80", madder: "#8a3a2c" }
const HAIR = { black: "#1c1613", brown: "#4a3020", chestnut: "#6b3a20", sand: "#a88455", grey: "#8b857c", red: "#8a3f1c" }
// Along a table that runs up the hall: `side` is which edge they sit at, west (-1) or east (1).
const beside = (x: number, half: number, side: number, z: number, more: Omit<Patron, "at" | "to" | "seat" | "edge"> & { lean?: number }): Patron => {
  const { lean = 0, ...rest } = more
  return { ...rest, at: [x + side * (half + 0.32 + lean), z], to: [x, z + (((z * 7.3) % 1) - 0.5) * 0.25], seat: STOOL, edge: 0.32 + lean }
}
const W = (z: number, side: number, more: Parameters<typeof beside>[4]) => beside(-3.3, 0.45, side, z, more)
const E = (z: number, side: number, more: Parameters<typeof beside>[4]) => beside(0.6, 0.425, side, z, more)
const counter = (z: number, more: Omit<Patron, "at" | "to" | "edge" | "does"> & { does?: Patron["does"] }): Patron => ({ does: "lean", edge: 0.44, ...more, at: [3.36, z], to: [4.4, z + 0.06] })

export const NIGHT: Patron[] = [
  // Nearest the street door, under the painted sailors: the crew of a herring boat, well on.
  W(0.42, -1, { who: "barok-redbeard", does: "toast", eye: [-2.53, 0.5], tall: 1.76 }),
  W(2.3, -1, { who: "townsman", does: "sup", eye: [-2.53, 2.36], coat: DYE.navy, legs: DYE.tar, hair: HAIR.grey, hat: { is: "cap", dye: "#2c333e" } }),
  W(0.5, 1, { who: "teamster-tunic", does: "laugh", eye: [-4.07, 0.42], coat: DYE.madder, hair: HAIR.black, hat: { is: "kerchief", dye: "#8a3428" } }),
  W(2.36, 1, { who: "teamster", does: "talk", eye: [-4.07, 2.3], coat: DYE.slate, tall: 1.8 }),
  // The dockworkers' own table, and who has squeezed in at its ends.
  W(-1.4, -1, { who: "teamster-tunic", does: "listen", eye: [-2.55, -2], coat: DYE.slate, legs: DYE.tar, hair: HAIR.grey, tall: 1.82 }),
  W(-3.28, -1, { who: "warehouse-thug", does: "sup", eye: [-2.55, -2.95], tall: 1.84 }),
  // Under the sea map.
  W(-4.86, -1, { who: "merchant", does: "chin", eye: [-2.53, -5.1], coat: DYE.plum, hair: HAIR.brown }),
  W(-6.4, -1, { who: "halfling-wayfarer", does: "toast", eye: [-2.53, -6.2], tall: 1.1 }),
  W(-5.0, 1, { who: "barok-sellsword", does: "talk", eye: [-4.07, -4.86], tall: 1.8 }),
  W(-5.75, 1, { who: "townswoman", does: "laugh", eye: [-4.07, -5.6], coat: DYE.brick, hair: HAIR.red, tall: 1.66, hat: { is: "kerchief", dye: "#54636e" } }),
  W(-6.5, 1, { who: "patron-farmer", does: "sup", eye: [-2.53, -5.75], tall: 1.72 }),
  // The long bench at the back.
  W(-8.5, -1, { who: "teamster-tunic", does: "sup", eye: [-2.55, -9.1], coat: DYE.moss, hair: HAIR.sand, hat: { is: "cap", dye: "#54402c" } }),
  W(-9.25, -1, { who: "caravan-guard-b", does: "talk", eye: [-4.07, -8.5], tall: 1.76 }),
  W(-10.05, -1, { who: "townsman", does: "doze", coat: DYE.woad, hair: HAIR.brown }),
  W(-9.9, 1, { who: "oak-warden", does: "listen", eye: [-4.07, -9.25], coat: DYE.walnut, tall: 1.76 }),
  // The three tables up the middle.
  E(-1.55, -1, { who: "townsman", does: "laugh", eye: [1.35, -1.7], coat: DYE.sail, legs: DYE.navy, hair: HAIR.chestnut, hat: { is: "kerchief", dye: "#2f4058" } }),
  E(-2.86, -1, { who: "teamster", does: "chin", eye: [1.35, -2.8], coat: DYE.navy, tall: 1.79 }),
  E(-1.7, 1, { who: "patron-traveller", does: "talk", eye: [-0.15, -1.55], tall: 1.68 }),
  E(-2.8, 1, { who: "merchant", does: "sup", eye: [-0.15, -2.86], coat: DYE.ochre, hat: { is: "brim", dye: "#3c342c" } }),
  E(-5.1, -1, { who: "teamster-tunic", does: "sup", eye: [1.35, -5.2], coat: DYE.oat, legs: DYE.navy, hair: HAIR.black, tall: 1.78 }),
  E(-6.5, -1, { who: "townswoman", does: "talk", eye: [1.35, -6.4], coat: DYE.woad, hair: HAIR.sand, tall: 1.64 }),
  E(-6.4, 1, { who: "half-orc-brawler", does: "laugh", eye: [-0.15, -6.5], tall: 1.9, lean: 0.06 }),
  E(-8.6, 1, { who: "townsman", does: "toast", eye: [-0.15, -9.9], coat: DYE.rust, hair: HAIR.sand, hat: { is: "cap", dye: "#6a2f24" } }),
  E(-9.35, 1, { who: "dwarf-warden", does: "sup", eye: [0.6, -8.2], tall: 1.4 }),
  E(-10.05, 1, { who: "teamster", does: "talk", eye: [-0.15, -9.9], coat: DYE.brick, tall: 1.77 }),
  E(-9.95, -1, { who: "caravan-guard-a", does: "listen", eye: [1.35, -10], tall: 1.79 }),
  // Two and three deep along the bar.
  counter(0.18, { who: "oak-warden", eye: [3.36, -0.5], coat: DYE.navy, tall: 1.79 }),
  counter(-0.5, { who: "teamster-tunic", eye: [3.36, 0.18], coat: DYE.rust, hair: HAIR.brown, hat: { is: "brim", dye: "#2e2a26" }, tall: 1.77 }),
  counter(-1.32, { who: "barok-bruiser", eye: [4.75, -2.6], tall: 1.84 }),
  counter(-4.05, { who: "scarface-alaric", eye: [3.36, -4.72], tall: 1.82 }),
  counter(-4.74, { who: "townsman", eye: [3.36, -4.05], coat: DYE.moss, legs: DYE.tar, hair: HAIR.black, hat: { is: "cap", dye: "#2f3d52" } }),
  counter(-5.6, { who: "merchant", eye: [3.36, -6.25], coat: DYE.madder, tall: 1.72 }),
  counter(-6.3, { who: "teamster", eye: [3.36, -5.6], coat: DYE.slate, tall: 1.8 }),
  { who: "townswoman", at: [4.78, -5.4], to: [3.4, -5.5], eye: [3.36, -4.74], does: "serve", edge: 0.4, coat: DYE.oat, hair: HAIR.chestnut, tall: 1.67, hat: { is: "kerchief", dye: "#7a3d2e" } },
  // On their feet, wherever there is a barrel or a post to put a back to.
  { who: "teamster", at: [2.62, 1.55], to: [1.9, 1.3], eye: [1.75, 2.08], does: "lean", edge: 0.32, top: 1.05, coat: DYE.brick, tall: 1.8 },
  { who: "teamster-tunic", at: [1.72, 2.1], to: [1.9, 1.3], eye: [2.62, 1.55], does: "lean", edge: 0.4, top: 1.05, coat: DYE.sage, hair: HAIR.sand, tall: 1.75 },
  { who: "caravan-guard-b", at: [-1.95, -8.36], to: [-1.95, -7.6], eye: [-1.3, -7.3], does: "lean", edge: 0.36, top: 1.05, tall: 1.77 },
  { who: "townsman", at: [2.75, -8.7], to: [2.0, -9.6], eye: [2.1, -9.75], does: "stand", coat: DYE.navy, hair: HAIR.brown, hat: { is: "brim", dye: "#262320" }, tall: 1.8 },
  { who: "townswoman", at: [2.2, -9.7], to: [2.75, -8.7], eye: [3.36, -9.4], does: "stand", coat: DYE.brick, hair: HAIR.black, tall: 1.66 },
  { who: "oak-warden", at: [3.34, -9.5], to: [2.4, -9.2], eye: [2.2, -9.7], does: "stand", coat: DYE.slate, tall: 1.78 },
  { who: "fiddler", at: [4.6, -10.6], to: [1.5, -7], eye: [2.2, -9.7], does: "stand", tall: 1.76 },
  // Out on the quay in the mist, coming and going.
  { who: "teamster", at: [-1.75, -15.2], to: [-1.1, -16.4], does: "stand", coat: DYE.tar, tall: 1.8 },
  { who: "merchant", at: [0.95, -16.2], to: [0.2, -13], does: "stand", coat: DYE.tar, tall: 1.77, hat: { is: "brim", dye: "#1d1b1a" } },
  { who: "townsman", at: [1.55, -17.4], to: [0.95, -16.2], does: "stand", coat: DYE.navy, tall: 1.75 },
]
// Stools the set does not stand there itself, so nobody sits on air.
const seatsFor = (set: Part[]) => {
  const has = set.filter((p) => p.type === "stool").map((p) => p.at as P2)
  const bench = (p: Patron) => p.at[0] < -3.9 && p.at[1] < -8
  return NIGHT.filter((p) => p.seat && !bench(p) && !has.some(([x, z]) => Math.hypot(x - p.at[0], z - p.at[1]) < 0.22)).map((p) => [p.at[0], p.at[1], p.seat! - 0.01])
}

// ── The house ────────────────────────────────────────────────────────────────

// Where the beams cross, up the hall.
const BEAMS = [-11.6, -9.3, -7, -4.7, -2.4, -0.1, 2.2, 4.5]
const POSTS: P3[] = [[-2.75, -7.6, 0], [2.4, -7.6, 12], [-2.75, -4, 0], [2.4, -4, 0], [-2.75, -0.4, 13], [2.4, -0.4, 0]]

// The light of the near helm of candles.
const HELM: P3 = [-1.15, 3.2, 0.45]

// Those with a lantern on the side toward the street.
const LAMPS: P2[] = [[-2.75, -7.6], [-2.75, -4], [-2.75, -0.4], [2.4, -7.6], [2.4, -0.4]]

const FAR: Record<string, string> = { quayThorn: "quayStone", quayRelief: "quayStone", quayCarving: "quayOak", quayShield: "quayPaint", quayBand: "quayTar", fairGlass: "wyrmDark", fairBrick: "quayStone", fairDrape: "quaySack", quayWax: "wyrmWax", quayFlame: "wyrmFlame", quaySpar: "quayOak", quayBoard: "quayPlank", quayAshlar: "quayStone", fairCanvas: "quaySack" }

function dressSerpent(set: LookSet) {
  const parts = named(set)
  const under: number[][] = []
  const shade = (p: Part, r: number, deep: number) => under.push([(p.at as P2)[0], (p.at as P2)[1], r, deep])
  const flat = (p: Part) => { const at = p.at as number[]; return at.length > 2 ? [at[0], at[2]] : at }
  const gone = new Set(["beam", "cylinder", "torus", "lathe", "chain", "sphere", "mist", "flame"])
  const held = (part: Part, type = "woodHeld", more: Spec = {}) => ({ type, ...place(part), as: own(part), ...more }) as unknown as Part
  // The inn's builders take a part's own numbers without its name.
  const same = (part: Part, type: string, more: Spec = {}) => { const { type: _, ...as } = own(part) as Spec; return { type, ...place(part), as, ...more } as unknown as Part }

  const walls: Record<string, Spec> = {
    "2": { ribs: BEAMS.map((z) => z + 3.5), bare: [[-3.6, -0.1, 5, 4.44]] },
    "3": { ribs: BEAMS.map((z) => -z - 3.5), bare: [[-3.35, 0.66, 3.5, 4.5], [4.25, 1.75, 5.55, 3.25], [-5.6, 1.65, -3.8, 3.05]] },
    "4": { ribs: [-5.6, -3.2, 0.2, 3.75, 5.6], knees: false },
    "5": { ribs: [-5.55, -4.2, 3.3, 4.55, 5.6], knees: false },
  }
  const out = parts.flatMap((part): Part[] => {
    const id = part.id!
    const at = part.at as number[]
    if (walls[id]) return [{ type: "serpentHull", ...place(part), as: own(part), length: part.length, height: part.height, thick: part.thickness, openings: part.openings, ...walls[id] } as unknown as Part]
    if (part.type === "archHead") return [{ type: "serpentArch", id, at, width: part.width, height: part.height, depth: 0.56 } as unknown as Part]
    if (part.type === "box") {
      if (part.material === "floor") return [{ ...part, at: [at[0], at[1] - 0.08, at[2]] } as Part]
      if (part.solid) return [held(part)]
      if (id === "37") return [{ ...part, material: "quayFlagWet" } as Part]
      return ["ceiling", "timber", "oakDark", "brass"].includes(part.material as string) ? [] : [part]
    }
    if (part.type === "cylinder" && part.radius === 0.22) return [held(part, "quayBollard", { line: true })]
    if (gone.has(part.type)) return []
    if (part.type === "ship") return [held(part, "quayShip", { length: part.length, beam: part.beam, fine: 1, lit: true, sail: "#8d8574", hull: "#8a7a68", masts: id === "42" ? [{ z: -3.4, tall: 14, sails: "furled", yard: 3.8 }, { z: 2.7, tall: 19, sails: "furled", yard: 5.2, low: 4 }, { z: 7.7, tall: 16, sails: "furled", yard: 4.4, low: 4.2 }] : [{ z: -7.4, tall: 14, sails: "furled", yard: 3.4 }, { z: -3.4, tall: 13, sails: "furled", yard: 3.8 }, { z: 2, tall: 16, yard: 4.6, low: 3.8 }] })]
    if (part.type === "house") return [held(part, "quayHouse", { w: part.w, d: part.d, h: part.h, stone: id !== "50", fine: at[1] < -10 ? 1 : 0, lit: 0.35, goods: false })]
    if (part.type === "barrel" && at[1] < -13) return [held(part, "quayCargo", { kind: "cask", size: part.h })]
    if (part.type === "crate") return [held(part, "quayCargo", { kind: "crates", size: part.size })]
    if (part.type === "rope") return []
    if (part.type === "bar") return [held(part, "serpentBar", { length: part.length, back: part.back, gap: part.gap, kegs: part.kegs })]
    if (part.type === "table") {
      shade(part, 0.95, 0.42)
      return [same(part, "wyrmTable", { laid: "bare", candles: 0 }), { type: "serpentSpread", id: `spread-${id}`, at: [at[0], 0.76, at[1]], yaw: part.yaw, length: part.length, width: part.width, lamps: 2, busy: 0.95 } as unknown as Part]
    }
    if (part.type === "bench") return shade(part, 0.6, 0.35), [same(part, "wyrmBench")]
    if (part.type === "stool") return shade(part, 0.28, 0.4), [same(part, "wyrmStool")]
    if (part.type === "barrel") {
      shade(part, 0.5, 0.5)
      const topped = parts.some((p) => p.type === "cylinder" && p.radius === 0.42 && Math.hypot(flat(p)[0] - at[0], flat(p)[1] - at[1]) < 0.05)
      return [same(part, "wyrmCask", topped ? { top: 0.42 } : {})]
    }
    if (id === "sea-map") return [{ type: "serpentMap", id, at: [-5.97, 1.15, -4], yaw: 90, width: 5.6, height: 3.15, candles: [-2.3, -1.2, 0.1, 1.25, 2.35] } as unknown as Part]
    if (part.type === "panel") {
      if (part.material === "net") return []
      const [w, h] = part.size as P2
      const wall = Math.abs(at[0]) > 5
      return [{ type: "serpentAmber", id, at: wall ? [-5.97, at[1], at[2]] : [at[0], at[1], at[2] + (part.yaw ? 0.005 : -0.005)], ...(part.yaw ? { yaw: part.yaw } : {}), picture: part.material === "amberSailors" ? "serpSailors" : "serpHide", width: w, height: h, hung: wall ? 0 : 0.5 } as unknown as Part]
    }
    if (part.type === "serpent") return [{ type: "serpentSign", id, at: [5.94, 3.7, -3], yaw: -90, width: 5.2, height: 1.36 } as unknown as Part]
    if (part.type === "shipWheel") return [{ type: "serpentHelm", id, at: [-3.55, 2.9, 5.94], yaw: 180, radius: 0.55 } as unknown as Part]
    if (part.type === "anchor") return [{ type: "serpentAnchor", id, at: [5.92, 3.6, 4.4], yaw: -90, height: 1.5 } as unknown as Part]
    if (part.type === "chandelier") return [{ type: "serpentHelmLamp", id, at: [at[0], 4.48, at[2]], radius: part.radius, candles: part.candles, drop: part.drop, globe: id === "98" ? 1.05 : 0 } as unknown as Part]
    return [part]
  })
  const add = (type: string, id: string, more: Spec = {}) => out.push({ type, id: `serp-${id}`, ...more } as unknown as Part)

  for (const [x, z] of POSTS) under.push([x, z, 0.4, 0.55])
  add("serpentFloor", "floor", {
    area: [-6, -12.9, 6, 6], under,
    paths: [[-1.4, 6, -1.3, 2, 0.7], [-1.3, 2, -1.2, -6, 0.7], [-1.2, -6, -0.5, -13, 0.8], [-1.2, 3, 1.6, 2.6, 0.6], [1.6, 2.6, 2.9, 0.4, 0.55], [2.9, 0.4, 2.85, -7, 0.6], [2.85, -7, 0.4, -11.8, 0.7], [-1.4, -3.8, 2.6, -3.9, 0.45], [-1.2, -7.6, 2.4, -7.7, 0.45]],
  })
  add("serpentDeck", "deck", { area: [-6.02, -12.95, 6.02, 6.02], y: 4.8, lamps: [[-0.5, -6.6, 1.5], [-1, 0.2, 1.3]] })
  add("serpentFrame", "frame", { cross: BEAMS, girders: [-2.75, 2.4], area: [-6.02, -12.95, 6.02, 6.02], posts: POSTS, lamps: LAMPS })
  add("serpentSeats", "seats", { seats: seatsFor(parts) })

  // Lanterns where the set hangs its own: on the posts' near faces, on the walls and either side of the street door.
  for (const [i, [x, y, z, yaw]] of ([[-2.75, 2.42, -7.6, 0], [-2.75, 2.42, -4, 0], [-2.75, 2.42, -0.4, 0], [2.4, 2.42, -7.6, 0], [2.4, 2.42, -0.4, 0]] as number[][]).entries()) add("serpentLantern", `lantern-post-${i}`, { at: [x, y, z + 0.33], yaw, arm: 0.18 })
  for (const [i, [x, y, z, yaw]] of ([[5.76, 2.1, -7.95, -90], [5.76, 2.1, 1.75, -90], [-5.76, 2.1, -7.35, 90], [-5.76, 2.1, -0.45, 90], [-0.6, 2.05, 5.76, 180], [-3.0, 2.05, 5.76, 180]] as number[][]).entries()) add("serpentLantern", `lantern-wall-${i}`, { at: [x, y, z], yaw, arm: 0.24 })
  for (const [i, z] of [-5.4, -2.5].entries()) add("serpentLantern", `lantern-bar-${i}`, { at: [3.72, 2.35, z], drop: 2.3, size: 1.05 })

  // Floats strung over the tables from girder to girder, and nets slung under the beams where nobody walks.
  add("serpentFloats", "floats-back", { points: [[-2.75, 3.9, -7.0], [-0.2, 3.95, -9.3], [2.4, 3.9, -7.0]], sag: 0.3, count: 3, lit: 0.7 })
  add("serpentFloats", "floats-east", { points: [[2.4, 3.6, -3.7], [5.7, 3.35, -6.2]], sag: 0.3, count: 4, lit: 0.8 })
  add("serpentFloats", "floats-west", { points: [[-2.75, 3.7, -3.6], [-5.8, 3.75, -7.3]], sag: 0.3, count: 4, lit: 0.6 })
  add("serpentNets", "nets", { nets: [
    { a: [-5.86, 4.35, -12.7], b: [-5.86, 4.2, -10.1], drop: 2.5, sag: 0.3, out: [0.35, 0, 0], floats: 5 },
    { a: [5.86, 4.35, -12.7], b: [5.86, 4.1, -7.6], drop: 1.7, sag: 0.5, out: [-0.35, 0, 0], floats: 6 },
    { a: [2.75, 4.35, 5.88], b: [5.7, 4.3, 5.88], drop: 1.9, sag: 0.4, out: [0, 0, -0.3], floats: 5 },
    { a: [3.0, 4.42, 2.2], b: [5.8, 4.42, 2.2], drop: 0.75, sag: 0.5, floats: 3 },
    { a: [-5.8, 4.42, 2.2], b: [-3.1, 4.42, 2.2], drop: 0.6, sag: 0.45, floats: 3 },
  ] })
  add("serpentTackle", "tackle", {
    lines: [
      { a: [2.4, 4.15, -11.6], b: [-0.4, 4.4, -12.5], sag: 0.35 }, { a: [-2.75, 4.15, -11.6], b: [-0.4, 4.4, -12.5], sag: 0.35 }, { a: [2.4, 4.1, -9.3], b: [5.7, 4.2, -11.6], sag: 0.4 }, { a: [2.4, 4.1, 2.2], b: [5.7, 4.2, 4.5], sag: 0.5 },
    ],
    blocks: [{ at: [2.4, 4.18, -2.4], drop: 0.55, size: 1.2 }, { at: [0.9, 4.45, -4.7], drop: 0.5, size: 1.1 }, { at: [-2.75, 4.18, -5.9], drop: 0.6, size: 1.2 }, { at: [1.2, 4.45, -9.3], drop: 0.6, size: 1.1 }, { at: [2.4, 4.18, 1.6], drop: 0.5, size: 1.2 }],
    coils: [{ at: [5.5, 0.02, 3.6], r: 0.36 }, { at: [-5.45, 0.02, 4.9], r: 0.34 }, { at: [4.9, 0.02, 5.3], r: 0.3 }, { at: [-5.5, 0.02, -12.2], r: 0.36 }, { at: [3.6, 0.02, -12.4], r: 0.34 }, { at: [5.4, 0.02, -8.6], r: 0.3 }],
    hanks: [[5.88, 2.35, 3.95, -90], [5.88, 2.35, 3.55, -90], [-5.88, 2.35, 4.4, 90], [-3.3, 2.3, -12.86, 0], [2.95, 2.3, -12.86, 0], [3.35, 2.3, -12.86, 0], [0.55, 2.3, 5.86, 180]],
  })
  add("serpentRelics", "relics-south", { at: [-5.98, 2.95, 3.1], yaw: 90, length: 2, lamp: true })
  add("serpentRelics", "relics-back", { at: [5.98, 1.75, -9.2], yaw: -90, length: 1.8, lamp: true })
  // Stores against the walls, clear of every walk.
  for (const [i, [kind, x, z, size, yaw]] of ([["nets", 5.35, -11.9, 0.7, 20], ["cask", 5.5, -10.9, 0.85, 0], ["sacks", -4.9, -12.45, 0.6, 0], ["crates", 5.45, 4.9, 0.6, 12], ["nets", -5.4, 5.45, 0.62, 0]] as [string, number, number, number, number][]).entries()) add("quayCargo", `store-${i}`, { kind, size, at: [x, z], yaw })

  // Trodden straw and shells, thickest under the tables and along the foot of the bar, and a tankard gone over.
  add("serpentLitter", "litter", {
    spots: [[-3.3, 1.4, 1.2, 1], [-3.3, -2.2, 1.2, 0.9], [-3.3, -5.8, 1.2, 0.8], [0.6, -2.2, 1.2, 1], [0.6, -5.8, 1.2, 0.8], [0.6, -9.4, 1.2, 0.6], [3.3, -0.6, 0.9, 1], [3.3, -3.4, 0.9, 0.8], [3.3, -5.8, 0.9, 0.7], [1.9, 1.3, 0.9, 1], [0.1, 1.5, 1.5, 0.9], [-1.6, 0.6, 1.3, 0.7], [-1, 3.4, 1.6, 0.6], [-1.3, -4, 1.5, 0.5]],
    dropped: [[0.72, 1.02, 158], [-2.02, -3.52, 40]],
  })

  // ── The quay ──
  for (const [i, [x, z, yaw]] of ([[-4.2, -18.8, 20], [3.9, -21.5, -30], [-6.8, -26.5, 0], [6.6, -28.5, 0]] as number[][]).entries()) add("quayLamp", `quay-lamp-${i}`, { at: [x, z], yaw, height: 3.1, lit: true })
  for (const [i, [kind, x, z, size, yaw]] of ([["coil", -1.9, -24.5, 0.9, 0], ["bales", 5.2, -24.6, 1, 20], ["nets", -5, -23.6, 1, 0], ["crates", -7.4, -20.2, 0.9, 14], ["cask", 2.4, -27.6, 0.9, 0], ["sacks", 1.7, -28.4, 0.9, 40]] as [string, number, number, number, number][]).entries()) add("quayCargo", `quay-goods-${i}`, { kind, size, at: [x, z], yaw })
  add("mist", "mist-quay", { at: [-0.4, 0, -21], width: 20, height: 9, layers: 4, spacing: 3.2, materials: { mist: "serpMist" } })
  add("mist", "mist-harbour", { at: [0, -1, -36], width: 46, height: 20, layers: 3, spacing: 5, materials: { mist: "serpMist" } })
  add("mist", "mist-arch", { at: [-0.4, 0, -11.6], width: 7.5, height: 5, layers: 3, spacing: 1.5, materials: { mist: "serpMistIn" } })
  // A ship's boom swung in over the quay with a sling of casks on its fall. The moon behind it lays it up the tavern floor.
  add("serpentTackle", "boom", {
    spars: [{ a: [-3.6, 1.5, -33], b: [0.9, 5.7, -18.6], r: 0.13 }, { a: [2.9, 3.6, -30], b: [1.5, 8.4, -23], r: 0.09 }],
    lines: [{ a: [0.9, 5.7, -18.6], b: [0.9, 4.35, -18.6], sag: 0, r: 0.02 }, { a: [0.9, 5.7, -18.6], b: [-3.4, 12, -31.5], sag: 0.2, r: 0.022 }, { a: [-1.6, 3.4, -26.6], b: [-3.2, 9, -32], sag: 0.1, r: 0.02 }, { a: [-0.9, 4, -24.4], b: [-4.4, 3.4, -23.5], sag: 0.5, r: 0.02 }],
    slings: [{ at: [0.9, 3.3, -18.6], size: 0.9 }],
  })
  add("quaySkiff", "skiff", { at: [2.6, -1.1, -34.4], yaw: 80, length: 5.6, beam: 1.6, load: "nets", stripe: "#46586c", lit: true })

  // What stands out in the mist is cut from fewer cloths: nobody can tell a carving from its plank there.
  for (const part of out) if (["quayShip", "quayHouse", "quaySkiff", "quayLamp", "quayCargo", "quayBollard", "serpentTackle"].includes(part.type)) part.materials = { ...FAR, ...part.materials }
  set.objects = out
  // The game's own surfaces go where nothing here is laid in them, so the page fetches none for nothing.
  const laid = new Set(out.map((part) => part.material))
  set.materials = Object.fromEntries(Object.entries(set.materials ?? {}).filter(([name]) => name in MATERIALS || laid.has(name)))
  if (set.crowd) set.crowd = { ...set.crowd, groups: [] } as LookSet["crowd"]
  const more = set as unknown as { backdrops?: unknown[]; life?: Record<string, Spec> }
  more.backdrops = []
  if (more.life) more.life = { ...more.life, dust: { ...more.life.dust, count: 90 } }
}

// Whoever moves is drawn again into every shadow map each frame. The moon only reaches the boards inside the arch, and
// the near helm's shade is lost a few steps from it, so past there nobody is drawn for them. What stands still is untouched.
const REACH: { lamp: (light: Light) => boolean; to: (x: number, z: number) => boolean }[] = [
  { lamp: (light) => light.type === "DirectionalLight", to: (x, z) => z < -12.9 || (z < 1.5 && Math.abs(x + 0.4 - 0.137 * (z + 13)) < 2.9) },
  { lamp: (light) => light.type === "SpotLight" && Math.hypot(light.position.x - HELM[0], light.position.z - HELM[2]) < 0.05, to: (x, z) => Math.hypot(x - HELM[0], z - HELM[2]) < 4.7 },
]
const shadeNear: Made["light"] = async (stage) => {
  const [{ Frustum }, { SHADOW_MOVING_LAYER }] = await Promise.all([import("three"), import("@d20/stage/three-kit")])
  const back: (() => void)[] = []
  stage.scene.traverse((light) => {
    const shadow = (light as Light).isLight && light.castShadow ? (light as DirectionalLight | SpotLight).shadow : undefined
    if (!shadow) return
    // A room's lamps are hung only once the camera is in it, so which one this is is asked each time.
    const reached = (x: number, z: number) => REACH.find((r) => r.lamp(light as Light))?.to(x, z) ?? true
    const seen = shadow.getFrustum
    const near = Object.assign(new Frustum(), {
      intersectsObject: (o: Object3D) => (!o.layers.isEnabled(SHADOW_MOVING_LAYER) || reached(o.matrixWorld.elements[12], o.matrixWorld.elements[14])) && seen.call(shadow).intersectsObject(o),
    })
    shadow.getFrustum = () => near
    back.push(() => { shadow.getFrustum = seen })
  })
  return () => back.forEach((undo) => undo())
}

export const SERPENT_TAVERN: Made = { dress: dressSerpent, light: shadeNear }

export const SERPENT_LOOK: Look = {
  play: true,
  buildId: "opus-5.6",
  made: { place: "serpent-tavern", materials: MATERIALS },
  wyrmCompany: NIGHT,
  params: { paint: "0", isowhole: "1", isohaze: "1", isolight: "1.6", isofill: "0", figenv: "1.5", figrim: "a8c4e8,0.07", bloom: "on" },
  open: "arrival",
  shots: {
    arrival: { iso: "-0.98,-0.65,17.604,60", isoat: "-0.3,-13,1.9" },
    counter: { iso: "-47.12,0.75,7.643,56", isoat: "5.2,-4.6,1.6" },
    chart: { iso: "68.46,-4.55,8.196,58", isoat: "-6,-4.6,2.4" },
  },
  atmosphere: {
    // The moon, over the harbour and a little west of the arch, so it lies up the boards as far as the middle tables.
    sun: { direction: [-0.13, 0.29, -0.95], color: "#9cc0ea", intensity: 0.85, target: [0, 0, -6], distance: 200, shadow: { left: -24, right: 24, top: 24, bottom: -24, near: 120, far: 300, size: 4096 } },
    hemisphere: { sky: "#8fa8c4", ground: "#a6b8d0", intensity: 3.8 },
    sky: { horizon: "#7fb0d0", mid: "#548ab2", zenith: "#22405e", gain: 0.68, clouds: 0.3, stars: 0.1, moon: 0 },
    fog: { density: 0.0145, color: "#5888a6", start: 9 },
    environment: 0.12,
    exposure: 1,
    grade: "neutral",
    // So much brown under so many candles goes red. Held back, the timber is timber and the quay is still blue.
    post: { saturation: 0.95, contrast: 0.38, temperature: -0.18 },
    wind: 0.3,
  },
  roomLights: [
    interiorLighting({
      fixtures: [
        // The near helm of candles, the candles on the near table, which throw every pot on it, and the lantern turned on the serpent.
        { kind: "overhead", at: HELM, target: [-1.3, 0, 0.9], color: "#ffe0c0", intensity: 18, distance: 9, angle: 78 },
        { kind: "overhead", at: [0.6, 1.44, -2.05], target: [0.6, 0.76, -2.05], color: "#ffb878", intensity: 2.9, distance: 3, angle: 66, shadowIntensity: 0.95 },
        { kind: "wall", at: [3.3, 3.35, -2.4], target: [5.75, 3.55, -3.2], color: "#ffdcb4", intensity: 18, distance: 6.5, angle: 56 },
      ],
      lights: [
        // The sea map's candles, stood off so the carving is lit across and not from under its nose.
        { at: [-4.35, 2.5, -3.6], color: "#ffdcb8", intensity: 8.5, distance: 6.5, decay: 1.5 },
        // The street door's pair of lanterns, for whoever has just come in.
        { at: [-2.3, 2.35, 3.7], color: "#ffc590", intensity: 11, distance: 6, decay: 1.5 },
        // The bar's own, on the drinkers' side where nobody stands, for the counter's front and the wet boards before it.
        { at: [3.35, 2.3, -2.75], color: "#ffd2a6", intensity: 10, distance: 6, decay: 1.6 },
        // The far helm of candles with its globe, low, so the beams over it stay dark and blue.
        { at: [-0.5, 2.15, -6.6], color: "#ffdcba", intensity: 6.5, distance: 5.5, decay: 1.6 },
        // The nearer flame on that table itself, for the faces round it and the shine on its boards.
        { at: [0.6, 1.34, -1.7], color: "#ffae6c", intensity: 1.9, distance: 2.6, decay: 2 },
        // The quay's own light, come in under the arch and up the back walls.
        { at: [-0.4, 3, -10.4], color: "#86b8dc", intensity: 9, distance: 11.5, decay: 1.4 },
      ],
      bounce: 1.25,
    }),
  ],
}
