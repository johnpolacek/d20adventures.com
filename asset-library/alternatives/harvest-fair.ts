// Harvest Square as Opus 5.6 builds it, beside the played one. It stands every part of the set where the set has it,
// with the same footprints, marks and cameras, but for the south: the South Gate itself stands there, as the played look
// joins it, with its rolling doors, windlasses and raised portcullis (plans/kordavos-gate-to-square.md). Shapes: packages/stage/src/builders/fair.ts. Surfaces and sky:
// harvest-fair-surfaces.ts. The paintings it was built toward: public/stage/paintings/kordavos-harvest-square.
import { LOOKS, type Look } from "../looks"
import type { LookSet } from "../play"
import { FAIR_FILES, FAIR_MATERIALS } from "./harvest-fair-surfaces"

const KEY = "realm-of-myr/kordavos-harvest-square"
const PLAYED = LOOKS[KEY]

type Part = LookSet["objects"][number] & Record<string, unknown>
type House = [x: number, z: number, w: number, d: number, h: number, dress?: Record<string, unknown>]

// The set draws its rows by lot. These are the lots it drew, so each house can be dressed by hand.
const ROWS: Record<string, { yaw: number; all: Record<string, unknown>; of: House[] }> = {
  "houses-north-west": { yaw: 0, all: { fine: 2, sides: 1, bay: 1.72, storey: 5 }, of: [
    [-44, -29.736, 9.725, 8.48, 15.043, { fine: 0 }], [-34.441, -28.81, 8.632, 9.348, 11.623, { fine: 1, tone: 0.8 }],
    [-24.749, -27.876, 8.796, 8.853, 13.387, { tone: 0.95 }], [-14.979, -28.254, 8.49, 8.356, 14.595, { tone: 0.82, chimney: true }]] },
  "houses-north-east": { yaw: 0, all: { fine: 2, sides: 1, bay: 1.72, storey: 5 }, of: [
    [8.5, -29.116, 9.375, 8.312, 13.887, { tone: 0.84 }], [18.838, -29.536, 9.283, 9.318, 14.021, { tone: 0.74, chimney: true }],
    [28.916, -28.946, 8.535, 8.106, 13.452, { fine: 1 }], [39.057, -27.718, 8.607, 8.622, 15.934, { fine: 0 }]] },
  "street-north-west": { yaw: 90, all: { hip: true }, of: [
    [-9.656, -40, 9.043, 8.449, 16.561, { tone: 1.05 }], [-8.386, -49.408, 8.774, 7.684, 12.795], [-9.094, -58.024, 8.271, 7.659, 12.989], [-8.626, -67.995, 9.334, 8.817, 14.741], [-9.808, -78.068, 7.866, 8.09, 13.829]] },
  "street-north-east": { yaw: -90, all: { hip: true }, of: [
    [8.928, -40, 8.959, 8.926, 11.996], [8.33, -50.14, 7.966, 8.948, 13.2], [8.816, -59.407, 9.99, 8.759, 17.694], [8.206, -69.388, 9.027, 8.677, 12.577], [8.694, -78.473, 9.787, 8.308, 15.655]] },
  "houses-west": { yaw: 90, all: { fine: 2, tall: true, bay: 1.4, storey: 4.6, windows: 0.75 }, of: [
    [-28.565, -22, 10.451, 9.803, 11.011, { tone: 0.75 }], [-30.728, -13.069, 8.333, 9.851, 10.109, { tone: 0.95, tall: false, bay: 1.9 }], [-30.037, -3.223, 8.242, 9.452, 16.725, { tone: 0.8, tall: false, bay: 1.9 }],
    [-29.973, 5.705, 10.395, 8.482, 12.396, { tone: 0.92, chimney: true, striped: true, windows: 1 }], [-29.569, 15.783, 8.928, 9.911, 13.404, { tone: 0.8 }], [-28.822, 26.007, 7.763, 9.36, 15.053, { tone: 1 }]] },
  "houses-east": { yaw: -90, all: { fine: 2, sides: 1, bay: 1.72, storey: 5 }, of: [
    [30.412, -22, 10.48, 9.415, 12.672, { tone: 0.95 }], [28.862, -13.224, 8.681, 8.332, 10.935, { tone: 0.8 }], [29.442, -4.016, 8.596, 9.599, 11.36, { tone: 0.98, door: true }],
    [30.091, 4.581, 7.694, 8.404, 13.555, { tone: 0.84 }], [30.392, 13.2, 8.083, 9.804, 11.677, { tone: 0.98 }], [29.035, 24.151, 9.548, 9.959, 13.33, { tone: 0.86 }]] },
  "houses-south-west": { yaw: 180, all: { aged: 0.15, fine: 2, sides: 1, sideWindows: 0, bareEnds: true }, of: [
    [-44, 32.558, 8.658, 8.165, 14.48, { fine: 0 }], [-35.475, 35.438, 9.682, 8.649, 15.681, { fine: 1 }], [-25.853, 34.999, 9.486, 8.878, 14.243], [-16.478, 32.72, 9.694, 9.013, 12.973, { tone: 1, hip: true, windows: 1 }]] },
  "houses-south-east": { yaw: 180, all: { aged: 0.15, fine: 2, sides: 1, sideWindows: 0, bareEnds: true }, of: [
    [9, 34.633, 7.682, 8.731, 10.919, { tone: 1, hip: true, windows: 1 }], [18.865, 35.292, 8.419, 9.656, 10.94], [29.326, 34.749, 8.945, 9.508, 13.467, { fine: 1 }], [39.463, 35.049, 8.537, 9.9, 12.51, { fine: 0 }]] },
}

type Stall = [x: number, z: number, yaw: number, w: number, d: number, tall: number, front: number, cloth: string, goods: string, more?: Record<string, unknown>]
const RUST = "#a05a38"
const WINE = "#6b2f33"
const CREAM = "#c4a67c"
const OCHRE = "#b08a46"
const GREEN = "#4b5626"
const STALLS: Record<string, Stall[]> = {
  "karim-stall": [[-15.5, 2.5, 90, 5.6, 3.6, 3.7, 2.9, "#e8bd88", "jewels", { fine: true, top: "#a87c3a", drop: 0.95, sag: 0.3, slant: 0.5, rear: "#573f2c", barrels: true }]],
  "liora-stall": [[15.5, 4.5, -90, 5.4, 3.6, 3.7, 2.8, "#525c28", "spices", { fine: true, hem: OCHRE, drop: 0.6 }]],
  "zephyra-tent": [[-14.5, -9.5, 55, 4.6, 3.4, 3.5, 2.6, "#6a2c2c", "baskets", { fine: true, hem: GREEN, drop: 0.5, rear: "#46302a" }]],
  "game-stall": [[13.5, 16.5, -90, 5, 3.4, 3.896, 2.8, CREAM, "game", { fine: true, drop: 0.66 }]],
  "food-stalls-west": [
    [-20.5, 9.5, 90, 5.247, 3.268, 4.196, 3, RUST, "pots", { fine: true, drop: 0.6 }], [-20.5, 16.102, 90, 5.541, 3.295, 3.68, 2.8, CREAM, "produce"], [-20.5, 23.066, 90, 4.608, 3.496, 3.6, 2.75, CREAM, "produce"]],
  "craft-stall-west": [[-20.5, -21.5, 90, 4.816, 3.423, 4.333, 3, WINE, "pots", { hem: GREEN }]],
  "stall-north-west": [[-13, -21.5, 0, 5.2, 3.4, 4.15, 3, CREAM, "cloth", { drop: 0.55 }]],
  "stalls-north-east": [[12.5, -21.5, 0, 5.011, 3.461, 4.46, 3.05, "#8c3527", "produce", { drop: 0.55 }]],
  "craft-stalls-east": [[20.5, -15, -90, 4.986, 3.348, 4.033, 2.95, CREAM, "pots"], [20.5, -8.304, -90, 4.993, 3.52, 3.981, 2.9, WINE, "cloth"]],
  "food-stalls-east": [
    [20.5, 10.5, -90, 5.327, 3.475, 4.114, 2.95, OCHRE, "produce", { fine: true }], [20.5, 17.417, -90, 5.362, 3.271, 4.48, 3.05, GREEN, "produce", { hem: OCHRE }], [20.5, 23.845, -90, 5.065, 3.523, 3.919, 2.85, RUST, "produce"]],
}

const round = (n: number) => Math.round(n * 1000) / 1000
const houses = (id: string): Part => ({ type: "group", id, children: ROWS[id].of.map(([x, z, w, d, h, more]) => ({ type: "fairHouse", at: [x, z], yaw: ROWS[id].yaw, w, d, h, ...ROWS[id].all, ...more })) }) as unknown as Part
const stall = ([x, z, yaw, w, d, tall, front, cloth, goods, more]: Stall) => ({ type: "fairStall", at: [x, z], yaw, w, d, tall, front, rise: round(tall - front), cloth, goods, ...more })

// Far towers, set where the painting of the square has them over the roofs.
const TOWERS = [
  { at: [-34.6, -80.6], r: 3.7, h: 40.2, cap: 7.6 }, { at: [-56.9, -93.2], r: 3.1, h: 38.4, cap: 6.6 },
  { at: [-65.2, -71.3], r: 1.6, h: 28.6, cap: 4, slate: true }, { at: [11.9, -101.1], r: 2, h: 34.6, cap: 4.4, slate: true },
  { at: [33.2, -97.6], r: 2.4, h: 35, cap: 4.6 }, { at: [57, -66.5], r: 1.8, h: 28.9, cap: 4.2 },
]

// Pennants strung along the house fronts, as the paintings have them.
const FRONTS: [number[], number[], number][] = [
  [[-24.35, 9.6, 13.2], [-25.5, 9.4, 4.4], 0.6], [[-25.05, 8.25, 0.6], [-25.05, 8.4, -6.9], 0.75], [[-24.9, 7.5, 0.6], [-24.9, 6.6, -6.9], 0.5],
  [[-25.1, 7.4, -5.6], [-12, 6.4, -23.8], 1.6], [[24.35, 7.2, -4], [16, 7, -24.6], 1.4],
]

export function dressFair(set: LookSet) {
  const mild = (p: Part): Part[] => {
    const { id, at, yaw } = p as { id?: string; at?: number[]; yaw?: number }
    const as = (type: string, more: Record<string, unknown> = {}) => [{ type, ...(id ? { id } : {}), at, ...(yaw === undefined ? {} : { yaw }), ...more } as unknown as Part]
    if (id && ROWS[id]) return [houses(id)]
    if (id && STALLS[id]) {
      const of = STALLS[id].map(stall)
      return [(of.length > 1 ? { type: "group", id, children: of } : { id, ...of[0] }) as unknown as Part]
    }
    if (id === "music-stage") return as("fairStage")
    if (id?.startsWith("music-stage")) return []
    switch (p.type) {
      case "skyline": return [{ type: "group", id, children: TOWERS.map((t) => ({ type: "fairTower", ...t })) } as unknown as Part]
      case "dome": return as("fairTemple", { r: p.r, drum: p.drum })
      case "lantern": return as("fairLamp", { height: p.height })
      case "standard": return as("fairStandard", { height: p.height, colour: p.pennant === "pennantGreen" ? "#4a5f26" : "#b8571f" })
      case "bannerPole": return as("fairBannerPole", { height: p.height, w: p.w, h: p.h, banner: p.banner })
      case "banner": return as("fairBanner", { w: p.w, h: p.h, banner: p.material })
      case "bunting": return [{ type: "fairBunting", from: p.from, to: p.to, sag: p.sag } as unknown as Part]
      case "sheaf": return as("fairSheaf", { size: p.size, pair: p.pair })
      case "gourds": return as("fairGourds", { count: p.count })
      case "crate": return as("fairCrates", { size: p.size, stack: p.stack })
      case "sack": return as("fairSack", { size: p.size })
      case "basket": return as("fairBasket", { size: p.size })
      case "cart": return as("fairCargo", { kind: "cask", hx: 1.6, hz: 2.2, ox: 0.3, oz: 0.5, tall: 1.56 })
      case "goodsPile": return as("fairCargo", { kind: "crates", hx: 1.6, hz: 1, ox: 0.1, oz: 0.2, tall: at?.[1] === 6 ? 1.48 : 1.44 })
      default: return [p]
    }
  }
  // The canopy carries the two banners that hung at the back of the stage.
  set.objects = [...(set.objects as Part[]).flatMap(mild), ...FRONTS.map(([from, to, sag]) => ({ type: "fairBunting", from, to, sag, spacing: 0.5, hooks: true }) as unknown as Part)]
  // No dust in the air, and smoke that can be seen from across the square.
  const life = set.life as { dust?: { count: number }; smoke?: { opacity: number; height: number; count: number } } | undefined
  if (life) delete life.dust
  if (life?.smoke) Object.assign(life.smoke, { opacity: 0.5, height: 5.4, count: 90, span: 1.75 })
}

export const HARVEST_FAIR: Look = {
  buildId: "opus-5.6",
  play: true,
  params: { paint: "0", isowhole: "1", bloom: "on", dof: "off", isolight: "0.96,0.56,0", isosky: "dcd6cc", isohaze: "1", isobox: "-46,-44,46,44" },
  // The people are the game's own, whichever build they stand in.
  figures: PLAYED.figures,
  crowdFigures: PLAYED.crowdFigures,
  // The gate, its people and the walkers through its doors are the played look's, so a change to the gate shows here too.
  join: PLAYED.join,
  empty: PLAYED.empty,
  people: PLAYED.people,
  edit: {
    "city-gate": null,
    "street-south-west": null,
    "street-south-east": null,
    // The Church of Valkara, in the Old Quarter up the north street, where the played square has it.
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
const STANDOFF = LOOKS[`${KEY}-conflict`]
export const HARVEST_FAIR_CONFLICT: Look = {
  ...HARVEST_FAIR,
  figures: STANDOFF.figures,
  crowdFigures: STANDOFF.crowdFigures,
  empty: STANDOFF.empty,
  people: STANDOFF.people,
  open: STANDOFF.open,
  shots: STANDOFF.shots,
}
