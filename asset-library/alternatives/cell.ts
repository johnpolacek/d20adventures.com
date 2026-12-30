// The watchhouse cell as Opus 5.6 builds it: an undercroft of big damp stones under black oak, one tallow lamp on a chain,
// and the captain at his book beyond the bars. The set keeps its plan, its marks and its cameras, and nothing solid moves.
// Shapes: packages/stage/src/builders/cell.ts. It borrows its stone, oak and cloth
// from the quay, the tavern and the inn. The iron, the hide and the night are its own (scripts/stage-textures-cell.mjs).
import { interiorLighting } from "@d20/stage/interior-lighting"
import type { MaterialSpec } from "@d20/stage/spec/set"
import type { Look } from "../looks"
import type { LookSet } from "../play"
import { FAIR_FILES } from "./harvest-fair-look"
import { named, own, place } from "./high-road"
import type { Made } from "./made"

type Spec = Record<string, unknown>
type Part = LookSet["objects"][number] & Spec
const T = "/stage/textures/"
const image = (map: string, size: number, tint: string, roughness: number, more: Spec = {}) => ({ type: "image", map: `${T}${map}`, size: [size, size], tint, roughness, shade: true, ...more }) as MaterialSpec
const stone = (size: number, tint: string, roughness: number, more: Spec = {}) => image("quay-slab.webp", size, tint, roughness, { normal: `${T}quay-slab-normal.webp`, relief: 1.5, footstep: "stone", ...more })
const oak = (tint: string, roughness: number, more: Spec = {}) => image("serpent-oak.webp", 1, tint, roughness, { normal: `${T}serpent-oak-normal.webp`, relief: 1.5, size: [0.85, 1.7], ...more })
const linen = (tint: string, roughness: number, more: Spec = {}) => image("fair-linen.webp", 0.5, tint, roughness, { floor: false, ...more })
const metal = (tint: string, roughness: number, metalness: number, more: Spec = {}) => image("cell-iron.webp", 0.5, tint, roughness, { floor: false, normal: `${T}cell-iron-normal.webp`, relief: 0.6, metalness, ...more })

const MATERIALS_DEC_29: Record<string, MaterialSpec> = {
  cellStone: stone(2.1, "#8c9bb6", 0.76, { relief: 0.66 }),
  // Wet through: the lamp lies along it in long broken strokes.
  cellFlag: stone(1.9, "#7a736e", 0.23, { relief: 0.55 }),
  cellGrit: stone(0.5, "#1e1b18", 0.85),
  cellPool: { type: "glass", color: "#1c1a16", opacity: 0.5, roughness: 0.09 },
  cellOak: oak("#aa9c86", 0.7),
  cellBoard: oak("#9a8e7c", 0.82),
  cellTop: oak("#c4a47e", 0.46, { size: [0.42, 1.25], relief: 0.42 }),
  cellIron: metal("#6a625c", 0.46, 0.6, { relief: 0.9 }),
  // The grille, rubbed by hands on both sides, so it takes the lamp.
  cellGate: metal("#aea08a", 0.36, 0.68, { relief: 0.7 }),
  cellBlack: { type: "image", floor: false, map: `${T}rust-coarse.jpg`, normal: `${T}rust-coarse-normal.jpg`, relief: 0.6, size: [0.4, 0.4], tint: "#4c4642", roughness: 0.55, metalness: 0.55, shade: true } as MaterialSpec,
  cellBrass: image("cell-brass.webp", 0.45, "#fff4d0", 0.34, { floor: false, metalness: 0.4, normal: `${T}cell-brass-normal.webp`, relief: 0.4 }),
  cellCoin: image("cell-brass.webp", 0.45, "#ffe9b4", 0.3, { floor: false, metalness: 0.7 }),
  cellSteel: metal("#a9acb0", 0.34, 0.78, { double: true }),
  cellDark: { type: "plain", color: "#040303", roughness: 1 },
  cellInk: { type: "plain", color: "#1c120c", roughness: 0.8 },
  cellRule: { type: "plain", color: "#7d6040", roughness: 1 },
  cellGlass: { type: "glass", color: "#c87c34", opacity: 0.26, roughness: 0.14, emissive: "#ff7a1c", emissiveIntensity: 0.2 },
  cellNight: { type: "image", floor: false, map: `${T}cell-night.webp`, tint: "#d4e2f0", roughness: 1, glow: 0.8 } as MaterialSpec,
  cellPage: linen("#efe0c0", 0.92, { double: true }),
  cellVellum: image("cell-paper.webp", 1, "#fff4e0", 0.86, { floor: false, normal: `${T}cell-paper-normal.webp`, relief: 0.8 }),
  cellFeather: linen("#f4efe4", 0.8, { double: true }),
  cellHide: image("cell-hide.webp", 0.17, "#b08a70", 0.55, { floor: false, normal: `${T}cell-hide-normal.webp`, relief: 0.5 }),
  cellSack: image("quay-hessian.webp", 0.36, "#a0937c", 1, { floor: false, matte: true, normal: `${T}quay-hessian-normal.webp`, relief: 1 }),
  cellBlanket: image("quay-hessian.webp", 0.2, "#c8b8b0", 1, { floor: false, matte: true, double: true, normal: `${T}quay-hessian-normal.webp`, relief: 0.8 }),
  cellWool: image("fair-linen.webp", 0.3, "#ffffff", 1, { floor: false, matte: true, double: true }),
  cellStraw: linen("#e0c890", 0.85, { double: true }),
  cellScratch: linen("#cfc8b8", 1, { matte: true }),
  wyrmPlanks: image("serpent-planks.webp", 1, "#a89880", 0.8, { normal: `${T}serpent-planks-normal.webp`, roughnessMap: `${T}serpent-planks-arm.webp`, aoMap: `${T}serpent-planks-arm.webp`, size: [1, 2.2] }),
  wyrmIron: metal("#5a5450", 0.55, 0.55),
  wyrmGoods: linen("#ffffff", 0.8),
  wyrmGlaze: image("serpent-clay.webp", 0.22, "#d8bca4", 0.45, { floor: false, normal: `${T}serpent-clay-normal.webp`, relief: 0.7 }),
  wyrmWax: { type: "image", floor: false, map: `${T}serpent-wax.webp`, tint: "#ffc486", roughness: 0.5, glow: 0.24, shade: true } as MaterialSpec,
  wyrmFlame: { type: "plain", color: "#000000", roughness: 1, emissive: "#ff9434", emissiveIntensity: 1.9 },
  wyrmHalo: { type: "fire", color: "#ff8420", intensity: 0.26, form: "halo" },
  // The city’s arms, gone nearly black with lamp smoke.
  bannerCity: { type: "cloth", color: "#ffffff", map: `${T}cell-banner.webp`, tatters: [3, 0.08], amp: 0.15 },
} as Record<string, MaterialSpec>
const MATERIALS: Record<string, MaterialSpec> = {
  ...MATERIALS_DEC_29,
  cellStone: stone(2.1, "#989c98", 0.78, { relief: 1.15 }),
  cellFlag: stone(1.9, "#787262", 0.24, { relief: 0.85 }),
  cellGate: metal("#b6b2a8", 0.37, 0.66, { relief: 0.9 }),
  cellIron: metal("#6a625c", 0.62, 0.5, { relief: 0.9 }),
  cellTop: oak("#9c8462", 0.9, { size: [0.42, 1.25], relief: 0.42 }),
  cellLock: image("cell-brass.webp", 0.45, "#e8dcc0", 0.38, { floor: false, metalness: 0.45, normal: `${T}cell-brass-normal.webp`, relief: 0.6 }),
  cellGlass: { type: "glass", color: "#a06a08", opacity: 0.18, roughness: 0.4, emissive: "#ff9a10", emissiveIntensity: 0.5 },
  cellFlame: { type: "fire", color: "#ff9a24", intensity: 1.4 },
  cellRim: { type: "plain", color: "#000000", roughness: 1, emissive: "#ffb24c", emissiveIntensity: 1.1 },
  cellHaze: { type: "fire", color: "#5b78ac", intensity: 0.19, form: "halo" },
  cellShade: { type: "glass", color: "#000000", opacity: 0.5, roughness: 1 },
  cellCloak: image("fair-linen.webp", 0.3, "#ffe6bc", 1, { floor: false, matte: true, double: true }),
  cellScale: image("cell-brass.webp", 0.45, "#f2a466", 0.62, { floor: false, metalness: 0.2, normal: `${T}cell-brass-normal.webp`, relief: 0.4, glow: 0.05 }),
  cellHide: image("cell-hide.webp", 0.17, "#8e6c58", 0.88, { floor: false, normal: `${T}cell-hide-normal.webp`, relief: 0.35 }),
  cellBill: linen("#ddcaa4", 0.92, { double: true }),
  wyrmHalo: { type: "fire", color: "#ff9630", intensity: 0.18, form: "halo" },
  cellPage: linen("#8f8570", 0.92, { double: true }),
  cellNight: { type: "image", floor: false, map: `${T}cell-night.webp`, tint: "#eceef4", roughness: 1, glow: 0.95 } as MaterialSpec,
  cellVellum: image("cell-paper.webp", 1, "#ffefcc", 0.86, { floor: false, glow: 0.05, normal: `${T}cell-paper-normal.webp`, relief: 0.8 }),
} as Record<string, MaterialSpec>

const BEAMS = [-3.02, -0.55, 0.5, 3.91]
const PIERS = [-3.02, -0.55, 3.91]
// The walls each take the solid they are laid over, so the plan and the cameras find the room they know.
const WALLS: Record<string, Spec> = {
  "2": { side: "west", from: -5.42, to: 4.02 },
  "4": { side: "east", from: -4.02, to: 5.42, door: { u: -1.78, w: 0.94, high: 2.24 } },
  "6": { side: "north", from: -3.62, to: 3.62, window: { u: -2.24, w: 0.96, foot: 1.7, spring: 2.46 } },
  "17": { side: "south", from: -3.62, to: 3.62, window: { u: -1.5, w: 0.96, foot: 1.7, spring: 2.36 } },
}
// `was` leaves it as it stood on December 29, for its dated look.
function dressCell(set: LookSet, was = false) {
  const make = (type: string, id: string, more: Spec = {}) => ({ type, id, ...more }) as unknown as Part
  const over = (part: Part, type: string, more: Spec = {}) => ({ type, ...place(part), as: own(part), ...more }) as unknown as Part
  const out = named(set).flatMap((part): Part[] => {
    const id = part.id!
    if (WALLS[id]) return [make("woodHeld", id, { at: part.at, as: own(part) }), make("cellWall", `stone-${id}`, { ...WALLS[id], ...(was || id !== "6" ? {} : { haze: true }) })]
    if (part.type === "cellBars") return [over(part, "cellGrille", was ? {} : { materials: { cellBrass: "cellLock" } })]
    if (part.type === "tallowLantern") return [over(part, "cellLamp", { drop: 0.68, ...(was ? {} : { bright: true }) })]
    if (part.type === "ledgerTable") return [over(part, "cellDesk", was ? {} : { candle: true })]
    if (part.type === "stool") return [over(part, "cellStool", { high: part.height })]
    if (part.type === "strawPallet") return [over(part, "cellPallet")]
    if (part.type === "banner") return [make("cellBanner", id, { at: part.at, as: own(part), w: part.w, h: part.h, cloth: "bannerCity", ...(was ? {} : { shaded: true }) })]
    if (id === "drainGrate") return [make("cellDrain", id, { at: part.at })]
    // The bare ground stays a finger lower, for feet and the plan.
    if (part.type === "box" && part.material === "ground") return [{ ...part, at: [0, -0.24, 0.7], material: "cellGrit" } as unknown as Part]
    return []
  })
  out.push(
    make("cellFloor", "flags", { ...(was ? {} : { deep: true }), from: [-3.62, -4.02], to: [3.62, 5.42], pools: [[-0.7, 3.5, 1.5, 0.95], [1.9, 1.3, 1.3, 0.8], [-2.3, 0.9, 0.9, 1.1], [0.5, 0.35, 1.7, 0.5], [2.5, 4.6, 0.9, 0.6], [-1.3, -1.7, 1.6, 0.9], [-2.3, -3.3, 0.9, 0.6]] }),
    make("cellFrame", "frame", { piers: PIERS, beams: BEAMS, from: -4.02, to: 5.42 }),
    make("cellStraw", "litter", { heaps: [[-3.3, 1.4, 0.45, 0.8, 330], [3.3, 2.1, 0.42, 0.9, 330], [3.1, 4.7, 0.6, 0.6, 260], [-1.9, 4.9, 0.9, 0.5, 260], [-2.2, 2.6, 0.7, 0.9, 120], [0.6, 4.5, 1.4, 0.8, 130], [0.4, 1.4, 2.4, 0.9, 110], [-3.2, -2.1, 0.35, 0.9, 70]] }),
    make("cellGear", "shackles-1", { kind: "shackles", side: "west", u: -1.5, v: 1.75 }),
    make("cellGear", "shackles-2", { kind: "shackles", side: "west", u: -2.75, v: 1.82 }),
    make("cellGear", "shackles-3", { kind: "shackles", side: "east", u: 1.9, v: 1.78 }),
    make("cellGear", "tally-1", { kind: "tally", side: "west", u: -4.5, v: 1.15, n: 43 }),
    make("cellGear", "tally-2", { kind: "tally", side: "east", u: 2.9, v: 1.42, n: 27 }),
    make("cellGear", "tally-3", { kind: "tally", side: "south", u: 0.55, v: 1.35, n: 38 }),
    make("cellGear", "bills", { kind: "bills", side: "north", u: -0.92, v: 1.62, n: 4, ...(was ? {} : { materials: { cellPage: "cellBill" } }) }),
    make("cellGear", "halberds", { kind: "halberds", side: "east", u: -3.5, v: 0 }),
    make("cellGear", "shield", { kind: "shield", side: "north", u: 2.72, v: 2.05 }),
    make("cellGear", "cloak", { kind: "cloak", side: "north", u: 3.02, v: 1.62, ...(was ? {} : { materials: { cellWool: "cellCloak" } }) }),
    make("cellGear", "shelf", { kind: "shelf", side: "west", u: 1.75, v: 1.2 }),
    make("cellGear", "bucket", { kind: "bucket", spot: [3.18, 0.004, 5.02] }),
    make("cellGear", "supper", { kind: "supper", spot: [-1.98, 0.004, 4.72] })
  )
  set.objects = out
  const air = set as unknown as { life?: Record<string, Spec> }
  if (air.life) air.life = { ...air.life, dust: { ...air.life.dust, ...(was ? { count: 18, color: "#ffb45c" } : { count: 12, color: "#9a7044" }) } }
  const laid = new Set(out.map((part) => part.material))
  set.materials = Object.fromEntries(Object.entries(set.materials ?? {}).filter(([name]) => name in MATERIALS || laid.has(name) || name === "bannerCity"))
}

// Once the drain is found the pallet is dragged off it, toward the bars, and that is what the camera shows.
const findDrain: Made["visit"] = (set, _, changes) => {
  if (!changes.includes("loose-drain-grate:found")) return
  const pallet = set.objects.find((part) => part.id === "pallet")
  if (pallet?.at) pallet.at = [pallet.at[0], pallet.at[1] - 1.26]
  return "pallet"
}
export const WATCH_CELL: Made = { dress: (set) => dressCell(set), visit: findDrain }
export const WATCH_CELL_DEC_29: Made = { dress: (set) => dressCell(set, true), visit: findDrain }

// The lamp's flame, in the cell a step inside the bars.
const FLAME = [-0.48, 2.19, 0.5] as const
// How the cell played until December 29.
export const CELL_DEC_29: Look = {
  play: true,
  buildId: "opus-5.6",
  made: { place: "watch-cell-dec-29", materials: MATERIALS_DEC_29 },
  params: { paint: "0", isowhole: "1", isohaze: "0.1", isolight: "1.75", isofill: "0", figenv: "1.3", figrim: "9fc0f0,0.05", bloom: "on" },
  open: "cell",
  shots: {
    cell: { iso: "-4.4,3.2,5.9,58", isoat: "0,-0.72,1.27" },
    lock: { iso: "-29.4,2.6,1.53,39", isoat: "-0.32,-0.55,1.14" },
    captain: { iso: "-32.7,10.2,1.92,40", isoat: "0.84,-2.51,1.08" },
    pallet: { iso: "101,34,2.21,50", isoat: "-2.84,4.22,0.2" },
  },
  atmosphere: {
    sun: { direction: [0.2, 1, 0.1], color: "#2a2620", intensity: 0 },
    hemisphere: { intensity: 0 },
    sky: { horizon: "#141a26", mid: "#0c1018", zenith: "#06080c", gain: 0.2, clouds: 0, stars: 0, moon: 0 },
    fog: { density: 0.014, color: "#10151c", start: 5 },
    environment: 0,
    exposure: 1.1,
    grade: "neutral",
    post: { contrast: 0.3, saturation: 1.02 },
  },
  roomLights: [
    interiorLighting({
      fixtures: [
        // The lamp, down over the prisoners, then on through the bars to the captain's desk.
        { kind: "overhead", at: [FLAME[0], 2.13, FLAME[2]], target: [-0.1, 0, 2.3], color: "#ffbe78", intensity: 25, distance: 7.5, angle: 76 },
        // From the far side of the bars, or the ones beside it burn white.
        { kind: "overhead", at: [FLAME[0], 2.24, -0.24], target: [0.2, 1.2, -3.5], color: "#ffc484", intensity: 36, distance: 6.6, angle: 46 },
        // The same lamp from the far side of the bars, which lays their shadows down the wet floor toward the prisoners.
        { kind: "overhead", at: [-0.42, 2.72, -1.25], target: [-0.25, 0, 1.7], color: "#ffa650", intensity: 46, distance: 7.5, angle: 62, shadowIntensity: 0.85 },
      ],
      lights: [
        // The same flame on the bars beside it, then on what is over it: the near face of the beam, the boards and the braces.
        { at: [FLAME[0], 1.92, FLAME[2] + 0.7], color: "#ffb668", intensity: 8.5, distance: 4.8, decay: 1.4 },
        { at: [FLAME[0] + 0.1, 2.42, 1.75], color: "#ffb264", intensity: 5.6, distance: 5.6, decay: 1.6 },
        // Night at the far window, down the wall under it.
        { at: [-2.24, 2.25, -3.5], color: "#7f9fcc", intensity: 2.6, distance: 4.2, decay: 1.5 },
        // The moon in at the cell's own window, along a shoulder and a skirt.
        { at: [1.6, 2.4, 4.9], color: "#8fb6f4", intensity: 1.9, distance: 4.6, decay: 1.4 },
        // The lamp come back off the wall behind, along the near beam and the backs of heads.
        { at: [0.1, 2.5, 4.7], color: "#e2e4e8", intensity: 4.6, distance: 5.6, decay: 1.2 },
        // Night again in the captain's far corner, and down the steel of one shoulder.
        { at: [2.5, 2.3, -2.7], color: "#8fa0bc", intensity: 0.9, distance: 3.6, decay: 1.4 },
      ],
      bounce: 0.95,
    }),
  ],
}
export const CELL_LOOK: Look = {
  ...CELL_DEC_29,
  made: { place: "watch-cell", materials: MATERIALS },
  params: { ...CELL_DEC_29.params, figenv: "0.64" },
  // The iron, the brass, the mud between the flags and the city's colours each have a finish of their own.
  harvestFair: { materials: {}, files: FAIR_FILES, sky: { gain: 0 }, z: -10000, as: { cellGate: "cellBars", cellLock: "cellGold", cellGrit: "cellMud", cellFlag: "cellWet", bannerCity: "cellColours" }, alone: true },
  atmosphere: { ...CELL_DEC_29.atmosphere, post: { contrast: 0.54, saturation: 1.04, bloomThreshold: 1.15, bloomStrength: 0.26 } } as Look["atmosphere"],
  roomLights: [
    interiorLighting({
      fixtures: [
        // Turned a little away from the bars, or the one behind the lamp burns white.
        { kind: "overhead", at: [FLAME[0], 2.13, FLAME[2]], target: [-0.1, 0, 2.3], color: "#ffcb8a", intensity: 24, distance: 7.5, angle: 66 },
        { kind: "overhead", at: [FLAME[0], 2.24, -0.24], target: [0.2, 1.2, -3.5], color: "#ffbe68", intensity: 28, distance: 6.6, angle: 46 },
        { kind: "overhead", at: [-0.42, 2.72, -1.25], target: [-0.25, 0, 1.7], color: "#ffba70", intensity: 48, distance: 7.5, angle: 62, shadowIntensity: 0.92 },
      ],
      lights: [
        { at: [FLAME[0], 1.92, FLAME[2] + 0.7], color: "#ffc67e", intensity: 7, distance: 4.8, decay: 1.4 },
        { at: [FLAME[0] + 0.1, 2.42, 1.75], color: "#ffb76c", intensity: 4.5, distance: 5.6, decay: 1.6 },
        // Night at the far window, over the guardroom's floor and wall.
        { at: [-2.24, 2.2, -3.1], color: "#86a2cc", intensity: 6.2, distance: 5.2, decay: 1.3 },
        // The moon in at the cell’s own window, over the wall behind the prisoners and along their shoulders.
        { at: [-0.3, 2.45, 4.7], color: "#ccd4e6", intensity: 6.8, distance: 5.8, decay: 1.2 },
        // The lamp again, off the wall to the right of it.
        { at: [2.7, 1.7, 1.9], color: "#e0a468", intensity: 1.1, distance: 3.2, decay: 1.2 },
        // What light there is in the captain's far corner, on the stone, the cloak and the rack.
        { at: [2.5, 2.25, -2.5], color: "#98a0b8", intensity: 5.4, distance: 3.6, decay: 1.2 },
      ],
      bounce: 0.9,
    }),
  ],
}
