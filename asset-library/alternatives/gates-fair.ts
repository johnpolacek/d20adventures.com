// The Gates of Kordavos as Opus 5.6 builds them, the far side of its Harvest Square (harvest-fair.ts): the same stone,
// oak, canvas, sun and sky, so that walking through the doors is walking through one place. The gate, the line, the camp and
// the country stand where the set has them, by John's rulings in plans/kordavos-gate-to-square.md: rolling doors, a raised
// portcullis, pedlars' pitches and no houses outside the wall.
import { SETS } from "@d20/stage/sets"
import { LOOKS } from "../looks"
import { editLook, type LookSet } from "../play"
import { dressFair } from "./harvest-fair"

const SQUARE = "realm-of-myr/kordavos-harvest-square"

type Part = LookSet["objects"][number] & Record<string, unknown>

// Cloth for the pitches along the road: the square's colours, with more rust and wine among them.
const CLOTH = ["#8c3f2a", "#a05a38", "#4b5626", "#b08a46", "#6b2f33", "#93492f", "#a05a38"]
const GOODS = ["pots", "produce", "cloth", "baskets", "produce", "spices"]

const SPARE = ["planks", "gourd", "shield", "curtain", "pennantGreen", "tentOrange", "tentGreen", "tentBlack", "tentGold", "tentPlum", "flagOrange", "flagGreen", "flagCream"]

// What only shows through the gap or from over the wall is built plainly.
const plainly = (p: Part): Part => {
  const more = p.type === "fairHouse" ? { fine: 0, windows: 0.7 } : p.type === "fairStall" ? { fine: false, coarse: true } : p.type === "fairSheaf" || p.type === "fairGourds" ? { fine: false } : p.type === "fairBunting" ? { spacing: 1.1, hooks: false } : {}
  return { ...p, ...more, ...(p.children ? { children: (p.children as Part[]).map(plainly) } : {}) } as Part
}

export async function dressGates(set: LookSet, ownTable = false) {
  const square = structuredClone(await SETS[SQUARE]()) as LookSet
  editLook(square, LOOKS[SQUARE])
  dressFair(square)
  const inside = set.objects.find((p) => p.id === "join-kordavos-harvest-square") as Part | undefined
  if (inside) inside.children = (square.objects as Part[]).filter((p) => p.type !== "groundDisc" && p.type !== "dome").map(({ id: _, ...p }) => plainly(p as Part))
  const swap = (p: Part): Part => {
    if (ownTable && (p.type === "barrier" || p.type === "ledgerTable")) return p
    const { id, at, yaw } = p as { id?: string; at?: number[]; yaw?: number }
    const as = (type: string, more: Record<string, unknown> = {}) => ({ type, ...(id ? { id } : {}), at, ...(yaw === undefined ? {} : { yaw }), ...more }) as unknown as Part
    if (id?.startsWith("stalls-")) {
      const { frontHeight, backRise, ...vary } = p.vary as Record<string, number[]>
      return { ...p, item: { type: "fairStall", coarse: true }, vary: { ...vary, front: frontHeight, rise: backRise }, choose: { cloth: CLOTH, goods: GOODS } } as unknown as Part
    }
    if (id?.startsWith("clutter-")) {
      const own: Record<string, string> = { crate: "fairCrates", sack: "fairSack", ...(ownTable ? {} : { pot: "fairJar" }) }
      return { ...p, items: (p.items as { item: Part }[]).map((i) => ({ ...i, item: { ...i.item, type: own[i.item.type] ?? i.item.type } })) } as unknown as Part
    }
    switch (p.type) {
      case "lantern": return as("fairLamp", { height: p.height })
      case "standard": return as("fairStandard", { height: p.height, colour: p.pennant === "pennantGreen" ? "#4a5f26" : p.pennant === "pennantOrange" ? "#b8571f" : "#27335a" })
      case "bunting": return { type: "fairBunting", from: p.from, to: p.to, sag: p.sag } as unknown as Part
      case "sheaf": return as("fairSheaf", { size: p.size, pair: p.pair })
      case "gourds": return as("fairGourds", { count: p.count })
      case "barrier": return as("fairBarrier", { length: p.length })
      // The captain's desk from the watchhouse, with its written book, brass scales and boxes. It keeps this table's solid.
      case "ledgerTable": return as("cellDesk", { as: { type: "ledgerTable" } })
      default: return p
    }
  }
  const desk = !ownTable && (set.objects as Part[]).find((p) => p.type === "ledgerTable")
  set.objects = (set.objects as Part[]).map(swap)
  // The city's blue along the front of it, as the set's own table has.
  if (desk) {
    const [x, z] = desk.at as number[]
    set.objects.push({ type: "box", id: "sergeants-cloth", at: [x, 0.7, z + 0.43], size: [2.42, 0.17, 0.012], material: "bannerCity" } as unknown as Part)
  }
  // The set and the square bring cloths that nothing here is cut from any more, and a set holds only so many materials.
  if (!ownTable) for (const name of SPARE) delete set.materials?.[name]
  // No dust in the air, as in the square. Against the open sky it showed as stars.
  const life = set.life as { dust?: unknown } | undefined
  if (life) delete life.dust
}
