import { ownBlockOf } from "../blocks"
import type { Roller } from "../check"
import { areEnemies } from "../sides"
import type { SpellRules } from "../spell-rules"
import type { Castee } from "../spells"

/** Whether the caster or their allies are actively fighting `target` (explicit `inCombat`, or hostile with initiative rolled). */
export function isFightingTarget(
  target: Roller,
  context?: { caster: Castee; everyone: readonly Castee[]; inCombat?: boolean }
): boolean {
  if (!context) return false
  if (context.inCombat === false) return false
  if (!areEnemies(context.caster, target)) return false
  if (context.inCombat === true) return true
  const hasInit = (c: object) => typeof (c as { initiative?: number }).initiative === "number"
  return hasInit(context.caster) || hasInit(target)
}

// A hero is of a playable species, every one of them a Humanoid. An NPC is of its stat block's type.
export function creatureTypeOf(character: Roller): string {
  if (character.sheet || character.type !== "npc") return "humanoid"
  return ownBlockOf(character)?.type ?? "humanoid"
}

// "Choose a Humanoid", "One Humanoid", "Target a Beast": the one creature type a spell takes.
export function only(type: "humanoid" | "beast"): SpellRules["takes"] {
  return (target, spell) =>
    creatureTypeOf(target) === type ? undefined : `${target.name} is not a ${type === "humanoid" ? "Humanoid" : "Beast"}, so ${spell.name} does not take them.`
}

/** Hold Person takes a Humanoid. */
export const holdPerson: SpellRules = { spells: ["hold-person"], takes: only("humanoid") }

/**
 * Charm Person takes a Humanoid and Animal Friendship a Beast. Their Charmed holds "until you or your allies damage it":
 * a blow from the bearer's own side leaves it.
 */
export const charmPerson: SpellRules = {
  spells: ["charm-person"],
  takes: only("humanoid"),
  saveModes: (target, ctx) => (isFightingTarget(target, ctx) ? [{ mode: "advantage", from: "Fighting Caster" }] : []),
  endsOnDamage: "from-caster-side",
}
export const animalFriendship: SpellRules = { spells: ["animal-friendship"], takes: only("beast"), endsOnDamage: "from-caster-side" }

/**
 * Spells that end on a creature when it takes damage: "The spell ends for an affected creature if it takes any damage"
 * (Hypnotic Pattern). The Charmed of Suggestion and Mass Suggestion lasts "until you or your allies deal damage to the
 * target": only damage from the caster's side ends it.
 */
export const endOnDamage: SpellRules = {
  spells: ["hypnotic-pattern"],
  passes: (target) => (target.conditions?.some((entry) => entry.id === "blinded") ? `${target.name} cannot see the pattern, so Hypnotic Pattern does not take them.` : undefined),
  endsOnDamage: true,
  held: { speedZero: true, wakeAction: true },
}
const MASS_SUGGESTION_DURATION: Record<number, string> = {
  6: "24 hours",
  7: "10 days",
  8: "30 days",
  9: "366 days",
}

export const suggestion: SpellRules = {
  spells: ["suggestion", "mass-suggestion"],
  endsOnDamage: "from-caster-side",
  held: { amount: (slot) => slot },
  failedSave: (cast, target) => {
    const dur = cast.spell.id === "mass-suggestion" ? (MASS_SUGGESTION_DURATION[Math.min(9, Math.max(6, cast.slot))] ?? "24 hours") : "up to 8 hours (Concentration)"
    cast.facts.push(`${target.name} is Charmed by ${cast.spell.name} and pursues the suggested achievable, non-harmful course of action for ${dur} (ends if damaged by ${cast.caster.name} or allies).`)
  },
}
