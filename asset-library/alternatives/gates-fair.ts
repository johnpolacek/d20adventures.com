// The Gates of Kordavos as Opus 5.6 builds them, the far side of its Harvest Square (harvest-fair.ts): the same stone,
// oak, canvas, sun and sky, so that walking through the doors is walking through one place. The gate, the line, the camp and
// the country stand where the set has them, by John's rulings in plans/kordavos-gate-to-square.md: rolling doors, a raised
// portcullis, pedlars' pitches and no houses outside the wall.
import { SETS } from "@d20/stage/sets"
import { LOOKS, type Look } from "../looks"
import { editLook, type LookSet } from "../play"
import { dressFair, HARVEST_FAIR } from "./harvest-fair"
import { FAIR_FILES, FAIR_MATERIALS } from "./harvest-fair-surfaces"

const SQUARE = "realm-of-myr/kordavos-harvest-square"
const PLAYED = LOOKS["realm-of-myr/kordavos-south-gate"]
// The square's middle, from the gate's face.
const Z = -67

type Part = LookSet["objects"][number] & Record<string, unknown>

// Cloth for the pitches along the road: the square's colours, with more rust and wine among them.
const CLOTH = ["#8c3f2a", "#a05a38", "#4b5626", "#b08a46", "#6b2f33", "#93492f", "#a05a38"]
const GOODS = ["pots", "produce", "cloth", "baskets", "produce", "spices"]

// What only shows through the gap or from over the wall is built plainly.
const plainly = (p: Part): Part => {
  const more = p.type === "fairHouse" ? { fine: 0, windows: 0.7 } : p.type === "fairStall" ? { fine: false, coarse: true } : p.type === "fairSheaf" || p.type === "fairGourds" ? { fine: false } : p.type === "fairBunting" ? { spacing: 1.1, hooks: false } : {}
  return { ...p, ...more, ...(p.children ? { children: (p.children as Part[]).map(plainly) } : {}) } as Part
}

export async function dressGates(set: LookSet) {
  const square = structuredClone(await SETS[SQUARE]()) as LookSet
  editLook(square, HARVEST_FAIR)
  dressFair(square)
  const inside = set.objects.find((p) => p.id === "join-kordavos-harvest-square") as Part | undefined
  if (inside) inside.children = (square.objects as Part[]).filter((p) => p.type !== "groundDisc" && p.type !== "dome").map(({ id: _, ...p }) => plainly(p as Part))
  const swap = (p: Part): Part => {
    const { id, at, yaw } = p as { id?: string; at?: number[]; yaw?: number }
    const as = (type: string, more: Record<string, unknown> = {}) => ({ type, ...(id ? { id } : {}), at, ...(yaw === undefined ? {} : { yaw }), ...more }) as unknown as Part
    if (id?.startsWith("stalls-")) {
      const { frontHeight, backRise, ...vary } = p.vary as Record<string, number[]>
      return { ...p, item: { type: "fairStall", coarse: true }, vary: { ...vary, front: frontHeight, rise: backRise }, choose: { cloth: CLOTH, goods: GOODS } } as unknown as Part
    }
    if (id?.startsWith("clutter-")) {
      const own: Record<string, string> = { crate: "fairCrates", sack: "fairSack" }
      return { ...p, items: (p.items as { item: Part }[]).map((i) => ({ ...i, item: { ...i.item, type: own[i.item.type] ?? i.item.type } })) } as unknown as Part
    }
    switch (p.type) {
      case "lantern": return as("fairLamp", { height: p.height })
      case "standard": return as("fairStandard", { height: p.height, colour: p.pennant === "pennantGreen" ? "#4a5f26" : p.pennant === "pennantOrange" ? "#b8571f" : "#27335a" })
      case "bunting": return { type: "fairBunting", from: p.from, to: p.to, sag: p.sag } as unknown as Part
      case "sheaf": return as("fairSheaf", { size: p.size, pair: p.pair })
      case "gourds": return as("fairGourds", { count: p.count })
      default: return p
    }
  }
  set.objects = (set.objects as Part[]).map(swap)
}

export const GATES_FAIR: Look = {
  buildId: "opus-5.6",
  play: true,
  params: { ...HARVEST_FAIR.params, isobox: PLAYED.params.isobox, isohide: PLAYED.params.isohide, isolamps: PLAYED.params.isolamps },
  figures: PLAYED.figures,
  crowdFigures: PLAYED.crowdFigures,
  cast: PLAYED.cast,
  join: PLAYED.join,
  empty: PLAYED.empty,
  people: PLAYED.people,
  edit: {
    ...PLAYED.edit,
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
  harvestFair: { materials: { ...FAIR_MATERIALS, ground: FAIR_MATERIALS.earth }, files: FAIR_FILES, sky: { gain: 1.2 }, z: Z, as: { ground: "field", paving: "ground" }, gates: true },
  atmosphere: HARVEST_FAIR.atmosphere,
  open: PLAYED.open,
  shots: PLAYED.shots,
}
