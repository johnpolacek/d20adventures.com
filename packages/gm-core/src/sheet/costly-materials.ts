import { equipmentById } from "@d20/srd/equipment"
import type { Spell } from "@d20/srd/schema/spells"
import { costToCopper, formatCopper } from "./coins"
import { packEntryName } from "./inventory"
import { normalizePackEntry, packEntryCount, removePackEntryAt } from "./party-pack"
import type { Sheet } from "./sheet"

/**
 * A spell's Material component with a cost, by SRD 5.2.1 ("Material (M)"): a Component Pouch or a focus stands in only
 * for a material with no cost that the spell does not consume, so one with a cost must be carried, and a consumed one
 * is gone once the spell is cast. A Spell Scroll or other magic item casts its spell with no Material components, as
 * does Divine Intervention, and a stat block's Spellcasting needs none, so those casts ask for none here.
 *
 * The game master reads which of what the hero carries is the material the text names (a diamond, not a ruby), and the
 * engine weighs it against the cost and spends what the spell consumes. The engine knows the worth of the pack's
 * entries, the hero's weapons and their coins. Gear the story gives a hero (a cleric's Holy Symbol, written into their
 * Equipment) has no worth the engine keeps, so it may pay a cost the spell keeps on the game master's reading, and
 * never one the spell consumes, which only a valued entry of the pack pays.
 */

/** One cost a spell's material prints, with what it is worth in copper and whether the spell consumes it. */
export type MaterialCost = { copper: number; consumed: boolean }

/** A spell's Material component, where it has a cost: its words and each cost in order. */
export function costlyMaterial(spell: Pick<Spell, "components">): { text: string; costs: MaterialCost[] } | undefined {
  const material = spell.components.material
  if (!material?.costs?.length) return undefined
  return { text: material.text, costs: material.costs.map((each) => ({ copper: costToCopper(each.cost), consumed: each.consumed })) }
}

/** Where a valuable is carried: a place in the pack, a weapon, the purse, or the story's Equipment, by its place there. */
export type ValuableFrom = { pack: number } | { weapon: string } | { purse: true } | { gear: number }

/** One thing a hero carries that a material may be paid from, by its number in the list the game master reads. */
export type Valuable = { number: number; name: string; count: number; copper?: number; from: ValuableFrom }

type Carrier = { sheet?: Pick<Sheet, "pack" | "weapons" | "copper">; equipment?: readonly { name: string; description?: string }[] }

const srdCopper = (id: string): number | undefined => {
  const cost = (equipmentById.get(id) as { cost?: Parameters<typeof costToCopper>[0] } | undefined)?.cost
  return cost ? costToCopper(cost) : undefined
}

/**
 * What a hero carries that a material may be paid from, numbered: the pack's entries by their place in it, then their
 * weapons, their coins, and the story's Equipment. An entry of the pack is worth its own value or the SRD's price.
 */
export function valuablesOf(hero: Carrier): Valuable[] {
  const pack = hero.sheet?.pack ?? []
  const found: Valuable[] = pack.flatMap((raw, index) => {
    const entry = normalizePackEntry(raw)
    const copper = entry.valueCp || (entry.kind === "equipment" ? srdCopper(entry.id) : undefined)
    return copper ? [{ number: index, name: packEntryName(entry), count: packEntryCount(entry), copper, from: { pack: index } }] : []
  })
  let next = pack.length
  for (const id of hero.sheet?.weapons ?? []) {
    const copper = srdCopper(id)
    if (copper) found.push({ number: next, name: equipmentById.get(id)?.name ?? id, count: 1, copper, from: { weapon: id } })
    next++
  }
  if (hero.sheet?.copper) found.push({ number: next++, name: "Coins", count: hero.sheet.copper, copper: 1, from: { purse: true } })
  for (const [index, item] of (hero.equipment ?? []).entries()) found.push({ number: next++, name: item.name, count: 1, from: { gear: index } })
  return found
}

/** What a hero carries, as the game master reads it: "0: Diamond (300 gp)", "5: Coins (15 gp in all)", "6: Compass-Star". */
export function valuableWords(hero: Carrier): string[] {
  return valuablesOf(hero).map((each) => {
    if ("purse" in each.from) return `${each.number}: Coins (${formatCopper(each.count)} in all)`
    if (each.copper === undefined) return `${each.number}: ${each.name} (Equipment, worth not kept)`
    return `${each.number}: ${each.count > 1 ? `${each.count} × ` : ""}${each.name} (${formatCopper(each.copper)}${each.count > 1 ? " each" : ""})`
  })
}

/** What paying a spell's costly material takes: how many of each thing named, and whether the spell consumes them. */
export type MaterialUse = { from: ValuableFrom; count: number; consumed: boolean }

/**
 * The things named for each of a spell's costs, in order, weighed against them. A thing's worth is its value times as
 * many as are carried, and a consumed cost takes as few of them as pay it. A problem when one is missing, is named for
 * two costs, is worth too little, or is consumed and not a valued entry of the pack.
 */
export function payMaterial(hero: Carrier, spell: Pick<Spell, "name" | "components">, named: readonly number[]): { uses: MaterialUse[] } | { problem: string } {
  const material = costlyMaterial(spell)
  if (!material) return { uses: [] }
  const valuables = valuablesOf(hero)
  const uses: MaterialUse[] = []
  const taken = new Set<number>()
  for (const [at, cost] of material.costs.entries()) {
    const number = named[at]
    const valuable = valuables.find((each) => each.number === number)
    if (number === undefined || !valuable) return { problem: `${spell.name} needs ${material.text}, and none is carried.` }
    if (taken.has(number)) return { problem: `${spell.name} needs ${material.text}, one for each part.` }
    taken.add(number)
    if (cost.consumed && !("pack" in valuable.from)) return { problem: `${spell.name} consumes ${material.text}, and the ${valuable.name} is not one the pack carries.` }
    // Story gear has no kept worth: it pays a cost the spell keeps on the game master's reading of it.
    if (valuable.copper === undefined) {
      uses.push({ from: valuable.from, count: 0, consumed: false })
      continue
    }
    const count = Math.ceil(cost.copper / valuable.copper)
    if (count > valuable.count) {
      const worth = formatCopper(valuable.copper * valuable.count)
      return { problem: `${spell.name} needs ${material.text}, and ${"purse" in valuable.from ? `the hero has ${worth} in coin` : `the ${valuable.name} is worth ${worth}`}.` }
    }
    uses.push({ from: valuable.from, count: cost.consumed ? count : 0, consumed: cost.consumed })
  }
  return { uses }
}

/** The pack entries a cast consumes, by place in the pack and how many, for the cast to carry to its resolution. */
export const packSpends = (uses: readonly MaterialUse[]): { index: number; count: number }[] =>
  uses.flatMap((use) => ("pack" in use.from && use.consumed && use.count > 0 ? [{ index: use.from.pack, count: use.count }] : []))

/** The pack once a cast has consumed its material (each place in the pack and how many), with the words for each thing spent. */
export function withMaterialSpent<S extends Pick<Sheet, "pack">>(sheet: S, spends: readonly { index: number; count: number }[]): { sheet: S; facts: string[] } {
  let pack = sheet.pack ?? []
  const facts: string[] = []
  // From the last place in the pack to the first, so one removed does not move the others.
  for (const use of [...spends].filter((each) => each.count > 0).sort((a, b) => b.index - a.index)) {
    const { entries, removed } = removePackEntryAt(pack, use.index, use.count)
    if (!removed) continue
    pack = entries
    facts.push(`The spell consumes ${use.count > 1 ? `${use.count} × ` : "the "}${packEntryName(removed)}.`)
  }
  return { sheet: { ...sheet, pack }, facts: facts.reverse() }
}
