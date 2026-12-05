import type { Spell } from "@d20/srd/schema/spells"
import { costToCopper, formatCopper } from "./coins"
import { packEntryName } from "./inventory"
import { normalizePackEntry, packEntryCount, removePackEntryAt } from "./party-pack"
import type { Sheet } from "./sheet"

/**
 * A spell's Material component with a cost, by SRD 5.2.1 ("Material (M)"): a Component Pouch or a focus stands in only
 * for a material with no cost that the spell does not consume, so one with a cost must be in the caster's pack, and a
 * consumed one is gone once the spell is cast. A Spell Scroll or other magic item casts its spell with no Material
 * components, as does Divine Intervention, and a stat block's Spellcasting needs none, so those casts ask for none here.
 *
 * The game master reads which carried valuables are the material the text names (a diamond, not a ruby), and the
 * engine weighs what they are worth against the cost and spends what the spell consumes.
 *
 * Only a material the spell consumes is asked for yet. One with a cost that is kept (Bless's Holy Symbol, True Strike's
 * weapon, Chromatic Orb's diamond) is a hero's gear, a weapon or a coin, which the pack does not value: plans/srd-rules.md.
 */

/** One cost a spell's material prints, with what it is worth in copper and whether the spell consumes it. */
export type MaterialCost = { copper: number; consumed: boolean }

/** A spell's Material component, where it has a cost the spell consumes: its words and each cost in order. */
export function costlyMaterial(spell: Pick<Spell, "components">): { text: string; costs: MaterialCost[] } | undefined {
  const material = spell.components.material
  if (!material?.costs?.some((each) => each.consumed)) return undefined
  return { text: material.text, costs: material.costs.map((each) => ({ copper: costToCopper(each.cost), consumed: each.consumed })) }
}

/** The carried valuables a material may be paid from: each entry of the pack with a worth, by its place in the pack. */
export function valuablesOf(sheet: Pick<Sheet, "pack"> | undefined): { index: number; name: string; count: number; copper: number }[] {
  return (sheet?.pack ?? []).flatMap((raw, index) => {
    const entry = normalizePackEntry(raw)
    return entry.valueCp ? [{ index, name: packEntryName(entry), count: packEntryCount(entry), copper: entry.valueCp }] : []
  })
}

/** The valuables of a pack, as the game master reads them: "0: Diamond (300 gp)". */
export function valuableWords(sheet: Pick<Sheet, "pack"> | undefined): string[] {
  return valuablesOf(sheet).map((each) => `${each.index}: ${each.count > 1 ? `${each.count} × ` : ""}${each.name} (${formatCopper(each.copper)}${each.count > 1 ? " each" : ""})`)
}

/** What paying a spell's costly material takes from the pack: how many of each entry, and whether the spell consumes them. */
export type MaterialUse = { index: number; count: number; consumed: boolean }

/**
 * The pack entries named for each of a spell's costs, in order, weighed against them. An entry's worth is its value
 * times as many as are carried, and a consumed cost takes as few of them as pay it. A problem when one is missing, is
 * named for two costs, or is worth too little.
 */
export function payMaterial(
  sheet: Pick<Sheet, "pack"> | undefined,
  spell: Pick<Spell, "name" | "components">,
  named: readonly number[]
): { uses: MaterialUse[] } | { problem: string } {
  const material = costlyMaterial(spell)
  if (!material) return { uses: [] }
  const valuables = valuablesOf(sheet)
  const uses: MaterialUse[] = []
  for (const [at, cost] of material.costs.entries()) {
    const index = named[at]
    const valuable = valuables.find((each) => each.index === index)
    if (index === undefined || !valuable) return { problem: `${spell.name} needs ${material.text}, and none is carried.` }
    if (uses.some((use) => use.index === index)) return { problem: `${spell.name} needs ${material.text}, one for each part.` }
    const count = Math.ceil(cost.copper / valuable.copper)
    if (count > valuable.count) return { problem: `${spell.name} needs ${material.text}, and the ${valuable.name} is worth ${formatCopper(valuable.copper * valuable.count)}.` }
    uses.push({ index, count: cost.consumed ? count : 0, consumed: cost.consumed })
  }
  return { uses }
}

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
