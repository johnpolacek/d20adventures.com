import type { AbilityId, ConditionId } from "@d20/srd"
import type { ModeSource } from "./conditions"
import { deriveSheet } from "./derive"
import { type SpeciesEntry, speciesById } from "./house-species"
import type { Sheet } from "./sheet"

/**
 * Species traits that run in play, for every species that has one, the SRD's and the game's own alike.
 *
 * - Advantage on saving throws: typed in the data as `savingThrowAdvantage`, against conditions (an Elf's Fey
 *   Ancestry and a Half-Elf's Fey Blood on Charmed, a Dwarf's Dwarven Resilience on Poisoned, a Halfling's Brave on
 *   Frightened) or with abilities (a Gnome's Gnomish Cunning on Intelligence, Wisdom and Charisma saves).
 * - Dropping to 1 hit point in place of 0, once a Long Rest: an Orc's Relentless Endurance and a Half-Orc's Hard to
 *   Fell. The data types only their uses, so they are found by name in one table.
 */

type Bearer = { sheet?: Sheet }

const speciesOf = (character: Bearer): SpeciesEntry | undefined => (character.sheet ? speciesById.get(character.sheet.species) : undefined)

/**
 * The Advantage a hero's species gives a saving throw of an ability, made to avoid or end any of `against`: the
 * conditions the save gives on a failure or ends on a success. Each with the trait's name.
 */
export function speciesSaveModes(character: Bearer, ability: AbilityId, against: readonly ConditionId[] = []): ModeSource[] {
  const species = speciesOf(character)
  const level = character.sheet?.level ?? 1
  return (species?.traits ?? []).flatMap((trait) => {
    const advantage = trait.savingThrowAdvantage
    if (!advantage || (trait.level ?? 1) > level) return []
    const applies = advantage.abilities?.includes(ability) || advantage.conditions?.some((condition) => against.includes(condition))
    return applies ? [{ mode: "advantage" as const, from: trait.name }] : []
  })
}

/** The traits that drop a hero to 1 hit point in place of 0, by name, as the SRD and the game's own species print them. */
const ENDURING = new Set(["Relentless Endurance", "Hard to Fell"])

/** The key a species trait's uses are counted under, in a character's `featureUses`: "species-relentless-endurance". */
export const speciesUseKey = (traitName: string) =>
  `species-${traitName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")}`

/** The trait that would drop a hero to 1 hit point in place of 0, with its use key, whether or not a use is left. */
export function enduringTraitOf(character: Bearer): { name: string; key: string; uses: number } | undefined {
  const trait = speciesOf(character)?.traits.find((entry) => ENDURING.has(entry.name) && (entry.level ?? 1) <= (character.sheet?.level ?? 1))
  if (!trait) return undefined
  return { name: trait.name, key: speciesUseKey(trait.name), uses: typeof trait.uses?.count === "number" ? trait.uses.count : 1 }
}

/** The enduring trait a hero can still use now: one with a use left. */
export function enduringTraitLeft(character: Bearer & { featureUses?: Record<string, number> }) {
  const trait = enduringTraitOf(character)
  return trait && (character.featureUses?.[trait.key] ?? 0) < trait.uses ? trait : undefined
}

/** The species trait that gives a hero Heroic Inspiration as a Long Rest ends, by name (a Human's Resourceful), or none. */
export const longRestInspiration = (character: Bearer): string | undefined =>
  speciesOf(character)?.traits.find((trait) => trait.heroicInspiration === "long-rest" && (trait.level ?? 1) <= (character.sheet?.level ?? 1))?.name

/** Whether a hero moves through the space of any creature a size larger, and may not stop there: a Halfling's Nimbleness (SRD 5.2.1). */
export const movesThroughLarger = (character: Bearer): boolean => !!speciesOf(character)?.traits.some((trait) => trait.name === "Halfling Nimbleness" && (trait.level ?? 1) <= (character.sheet?.level ?? 1))

/** Whether a hero rerolls a natural 1 on a d20 test: a Halfling's Luck (SRD 5.2.1). */
export const rerollsNaturalOne = (character: Bearer): boolean => !!speciesOf(character)?.traits.some((trait) => trait.rerollD20On === 1 && (trait.level ?? 1) <= (character.sheet?.level ?? 1))

/** Whether a hero has Advantage on ability checks to end the Grappled condition: a Goliath's Powerful Build (SRD 5.2.1). */
export const grappledEscapeAdvantage = (character: Bearer): boolean =>
  !!speciesOf(character)?.traits.some((trait) => trait.grappledEscapeAdvantage && (trait.level ?? 1) <= (character.sheet?.level ?? 1))

/** Carrying capacity size-step bonus from species traits (1 for a Goliath's Powerful Build, doubling capacity). */
export const carryingCapacitySizeBonus = (character: Bearer): number =>
  (speciesOf(character)?.traits ?? []).reduce((sum, trait) => ((trait.level ?? 1) <= (character.sheet?.level ?? 1) ? sum + (trait.carryingCapacitySizeBonus ?? 0) : sum), 0)

/** A Dragonborn's Breath Weapon profile at their current level, with chosen damage type, dice, save DC, and uses. */
export function breathWeaponOf(character: Bearer):
  | {
      name: string
      key: string
      damageType: string
      dice: string
      saveAbility: AbilityId
      saveDc: number
      uses: number
      shapes: readonly { shape: string; feet: number; width?: number }[]
    }
  | undefined {
  const sheet = character.sheet
  if (!sheet) return undefined
  const species = speciesOf(character)
  const trait = species?.traits.find((entry) => entry.breathWeapon && (entry.level ?? 1) <= sheet.level)
  if (!trait?.breathWeapon) return undefined
  const choiceId = trait.damageTypeFromChoice
  const chosenId = choiceId ? sheet.speciesChoices?.[choiceId] : undefined
  const source = choiceId ? species?.traits.find((entry) => entry.choice?.id === choiceId) : undefined
  const damageType = source?.choice?.options.find((opt) => opt.id === chosenId)?.damageType
  if (!damageType) return undefined
  const derived = deriveSheet(sheet)
  const pb = derived.proficiencyBonus
  const conMod = derived.abilityModifiers.con
  const tier = [...trait.breathWeapon.damage].filter((step) => step.level <= sheet.level).at(-1)
  return {
    name: trait.name,
    key: speciesUseKey(trait.name),
    damageType,
    dice: tier?.dice ?? "1d10",
    saveAbility: trait.breathWeapon.save.ability,
    saveDc: 8 + pb + conMod,
    uses: trait.uses?.count === "proficiency-bonus" ? pb : typeof trait.uses?.count === "number" ? trait.uses.count : 1,
    shapes: trait.breathWeapon.shapeOptions,
  }
}

/** An Orc's Adrenaline Rush (Bonus Action Dash + Temp HP equal to Proficiency Bonus), or undefined. */
export function adrenalineRushOf(character: Bearer): { name: string; key: string; tempHp: number; uses: number; recharge: string } | undefined {
  const sheet = character.sheet
  if (!sheet) return undefined
  const trait = speciesOf(character)?.traits.find((entry) => entry.name === "Adrenaline Rush" && (entry.level ?? 1) <= sheet.level)
  if (!trait) return undefined
  const pb = deriveSheet(sheet).proficiencyBonus
  return {
    name: trait.name,
    key: speciesUseKey(trait.name),
    tempHp: trait.temporaryHitPoints === "proficiency-bonus" ? pb : 0,
    uses: trait.uses?.count === "proficiency-bonus" ? pb : typeof trait.uses?.count === "number" ? trait.uses.count : 1,
    recharge: trait.uses?.recharge ?? "short-or-long-rest",
  }
}

/** A Goliath's chosen Giant Ancestry boon, with uses per Long Rest, or undefined. */
export function giantAncestryOf(character: Bearer):
  | {
      id: string
      name: string
      key: string
      text: string
      uses: number
    }
  | undefined {
  const sheet = character.sheet
  if (!sheet) return undefined
  const trait = speciesOf(character)?.traits.find((entry) => entry.choice?.id === "giant-ancestry" && (entry.level ?? 1) <= sheet.level)
  const chosenId = sheet.speciesChoices?.["giant-ancestry"]
  const option = trait?.choice?.options.find((opt) => opt.id === chosenId)
  if (!trait || !option) return undefined
  const pb = deriveSheet(sheet).proficiencyBonus
  return {
    id: option.id,
    name: option.name,
    key: speciesUseKey(trait.name),
    text: option.text ?? "",
    uses: trait.uses?.count === "proficiency-bonus" ? pb : typeof trait.uses?.count === "number" ? trait.uses.count : 1,
  }
}

/** Temporary flight granted by a species trait at the hero's level (Dragonborn's Draconic Flight at level 5). */
export function speciesFlightOf(character: Bearer): { name: string; key: string; durationMinutes: number; uses: number } | undefined {
  const sheet = character.sheet
  if (!sheet) return undefined
  const trait = speciesOf(character)?.traits.find((entry) => entry.flySpeed && (entry.level ?? 1) <= sheet.level)
  if (!trait) return undefined
  return {
    name: trait.name,
    key: speciesUseKey(trait.name),
    durationMinutes: trait.durationMinutes ?? 10,
    uses: typeof trait.uses?.count === "number" ? trait.uses.count : 1,
  }
}

/** Size-change transformation granted by a species trait at the hero's level (Goliath's Large Form at level 5). */
export function largeFormOf(character: Bearer): { name: string; key: string; size: string; speedBonus: number; durationMinutes: number; uses: number } | undefined {
  const sheet = character.sheet
  if (!sheet) return undefined
  const trait = speciesOf(character)?.traits.find((entry) => entry.sizeChange && (entry.level ?? 1) <= sheet.level)
  if (!trait?.sizeChange) return undefined
  return {
    name: trait.name,
    key: speciesUseKey(trait.name),
    size: trait.sizeChange,
    speedBonus: trait.speedBonus?.feet ?? 0,
    durationMinutes: trait.durationMinutes ?? 10,
    uses: typeof trait.uses?.count === "number" ? trait.uses.count : 1,
  }
}
