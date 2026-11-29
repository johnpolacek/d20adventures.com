import type { AbilityId } from "@d20/srd"
import { classFeatureById } from "@d20/srd/class-features"
import { classById } from "@d20/srd/classes"
import { equipmentById } from "@d20/srd/equipment"
import { featById } from "@d20/srd/feats"
import { skillById } from "@d20/srd/skills"
import { spellById } from "@d20/srd/spells"
import { weaponMasteryById } from "@d20/srd/weapon-masteries"
import { speciesById } from "./house-species"

/**
 * What a choice is, in a line of the rules' own words, for a screen that offers it: a skill, a feat, a spell, a weapon
 * to master, a class feature and its options, and a species trait. Each answers undefined for an id it does not know.
 */

// The sentence a feat with named benefits opens on, which says nothing of what it does.
const OPENER = "You gain the following benefits."

/** The first sentence of rules text. */
export function brief(text: string | undefined): string | undefined {
  const first = text?.split("\n")[0].match(/^.*?[.!?](?=\s|$)/)?.[0] ?? text?.split("\n")[0]
  return first?.trim() || undefined
}

const titled = (word: string) => word.charAt(0).toUpperCase() + word.slice(1)

/** The ability a skill is rolled with, and what it is used for. */
export function aboutSkill(id: string): { ability: AbilityId; text: string } | undefined {
  const skill = skillById.get(id as never)
  return skill && { ability: skill.ability, text: skill.exampleUses }
}

/** What a feat gives: its own description, or the first sentence of its first two named benefits. */
export function aboutFeat(id: string): string | undefined {
  const feat = featById.get(id)
  if (!feat) return undefined
  const lead = feat.text && feat.text !== OPENER ? brief(feat.text) : undefined
  const benefits = (feat.benefits ?? [])
    .slice(0, 2)
    .map((benefit) => brief(benefit.text))
    .filter((line): line is string => !!line)
  return [lead, ...(lead ? [] : benefits)].filter(Boolean).join(" ") || undefined
}

/** A spell's school and kind, then what it does: "Divination cantrip, Concentration. You touch a willing creature…" */
export function aboutSpell(id: string): string | undefined {
  const spell = spellById.get(id)
  if (!spell) return undefined
  const kind = `${titled(spell.school)} ${spell.level === 0 ? "cantrip" : `level ${spell.level}`}`
  const marks = [spell.ritual && "Ritual", spell.duration.concentration && "Concentration"].filter(Boolean)
  return `${[kind, ...marks].join(", ")}. ${brief(spell.description) ?? ""}`.trim()
}

/** The mastery property of a weapon, by the weapon's id: "Sap. If you hit a creature with this weapon…" */
export function aboutWeapon(id: string): string | undefined {
  const weapon = equipmentById.get(id)
  const mastery = weapon && "mastery" in weapon && weapon.mastery ? weaponMasteryById.get(weapon.mastery) : undefined
  return mastery && `${mastery.name}. ${brief(mastery.description) ?? ""}`.trim()
}

/** What a class feature is. */
export function aboutFeature(id: string): string | undefined {
  return brief(classFeatureById.get(id)?.description)
}

/** An option of a class feature: its own description, or the feat's where the feature offers feats (a Fighting Style). */
export function aboutOption(featureId: string, optionId: string): string | undefined {
  const option = classFeatureById.get(featureId)?.options?.find((each) => each.id === optionId)
  return option ? brief(option.description) : aboutFeat(optionId)
}

/** A species trait, by its name: a Human's "Skillful". */
export function aboutTrait(speciesId: string, traitName: string): string | undefined {
  return brief(speciesById.get(speciesId)?.traits.find((trait) => trait.name === traitName)?.text)
}

/** The abilities a class leans on most. */
export function primaryAbilities(classId: string): AbilityId[] {
  const primary = classById.get(classId as never)?.primaryAbility
  return primary ? [...("all" in primary ? primary.all : primary.any)] : []
}
