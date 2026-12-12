import type { AbilityId } from "@d20/srd"
import { abilityById } from "@d20/srd/abilities"
import { spellById } from "@d20/srd/spells"
import { isDead, isDown } from "../../utils/turn-actors"
import { type Check, checkAbility, type Roller } from "../check"
import { cannotMove } from "../conditions"
import { shovedTo } from "../floor-areas"
import { canReact, withReaction } from "../reactions"
import { areEnemies } from "../sides"
import { type Point, speedOf } from "../space"
import { divinationBlockedBySpell, withSpellEffect } from "../spell-effects"
import type { SpellRules } from "../spell-rules"
import type { Castee } from "../spells"
import { dispelMatching } from "./light"

/**
 * Combat control, enchantment, and debuff mechanics by SRD 5.2.1:
 * Enthrall, Dissonant Whispers, Sunburst, Befuddlement, Mind Spike, Ray of Enfeeblement, and Bestow Curse.
 */

const ABILITIES = new Set<string>(["str", "dex", "con", "int", "wis", "cha"])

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

/** Enthrall: any creature you or your companions are fighting automatically succeeds on the save. */
export const enthrall: SpellRules = {
  spells: ["enthrall"],
  passes: (target, context) =>
    isFightingTarget(target, context) ? `${target.name} is fighting ${context?.caster.name ?? "the caster"}'s side and automatically succeeds against Enthrall.` : undefined,
}

/**
 * Dissonant Whispers: on a failed Wisdom save, takes 3d6 (+1d6/slot) Psychic damage and must immediately use its
 * Reaction, if available, to move as far away from the caster as it can using its Speed.
 */
export const dissonantWhispers: SpellRules = {
  spells: ["dissonant-whispers"],
  failedSave: (cast, target) => {
    const now = cast.find(target.id) as (Castee & { position?: Point }) | undefined
    if (!now || isDead(now) || isDown(now) || cannotMove(now) || !canReact(now)) return
    const speed = speedOf(now) ?? 30
    if (speed <= 0) return
    const casterPos = (cast.find(cast.caster.id) as (Castee & { position?: Point }) | undefined)?.position
    let updated = withReaction(now)
    if (updated.position && casterPos) {
      const dest = shovedTo(cast.floor, cast.everyone(), updated.position, casterPos, speed)
      updated = { ...updated, position: dest }
    }
    cast.put(updated)
    cast.facts.push(`${now.name} uses their Reaction to flee ${speed} feet away from ${cast.caster.name}'s Dissonant Whispers.`)
  },
}

/** Sunburst: dispels any magical Darkness created by a spell overlapping its 60-foot-radius Sphere. */
export const sunburst: SpellRules = {
  spells: ["sunburst"],
  cast: (cast) => {
    dispelMatching(cast, 60, 9, (_id, stays) => (stays?.obscures === "magical-darkness" ? { radius: stays.area?.(2)?.size ?? 15 } : undefined))
  },
}

/**
 * Befuddlement: on a failed Intelligence save, target cannot cast spells or take the Magic action.
 * Persists across rests until ended by Greater Restoration, Heal, Wish, or a successful 30-day repeat save.
 */
export const befuddlement: SpellRules = {
  spells: ["befuddlement"],
  held: {
    barsCasting: true,
    rested: (effect) => effect,
  },
}

/**
 * Mind Spike: on a failed Wisdom save, caster knows the target's location until the spell ends (blocked by Mind Blank):
 * the target cannot hide from the caster and gains no benefit from the Invisible condition against the caster.
 */
export const mindSpike: SpellRules = {
  spells: ["mind-spike"],
  held: { placed: true, revealsInvisibleToCaster: true },
  failedSave: (cast, target) => {
    const now = cast.find(target.id)
    if (!now || isDead(now) || divinationBlockedBySpell(now)) return
    cast.put(withSpellEffect(now, { spell: "mind-spike", by: cast.caster.id }))
    cast.facts.push(`${cast.caster.name} locks onto ${now.name}'s mind with Mind Spike (cannot hide or benefit from Invisible against ${cast.caster.name}).`)
  },
}

const isStrengthTest = (check: Check): boolean => checkAbility(check) === "str"

/**
 * Ray of Enfeeblement (SRD 5.2.1):
 * - On a successful Constitution save: target has Disadvantage on its next attack roll until the start of the caster's next turn.
 * - On a failed save: target has Disadvantage on Strength-based D20 Tests and subtracts 1d8 from all damage rolls
 *   until it succeeds on an end-of-turn Constitution save.
 */
export const rayOfEnfeeblement: SpellRules = {
  spells: ["ray-of-enfeeblement"],
  passedSave: (cast, target) => {
    const now = cast.find(target.id)
    if (!now || isDead(now)) return
    cast.put(withSpellEffect(now, { spell: "ray-of-enfeeblement", by: cast.caster.id, turns: 1 + (now.isComplete ? 1 : 0), choice: "glancing" }))
    cast.facts.push(`${now.name} has Disadvantage on their next attack roll until the start of ${cast.caster.name}'s next turn.`)
  },
  held: {
    checkModes: (effect, check) =>
      effect.choice !== "glancing" && isStrengthTest(check) ? [{ mode: "disadvantage", from: "Ray of Enfeeblement" }] : [],
    attacksAgainst: (effect) => (effect.choice === "glancing" ? "disadvantage" : "disadvantage"),
    endsOnAttack: (effect) => effect.choice === "glancing",
    weaponDamage: (effect) => (effect.choice !== "glancing" ? { dice: "1d8", subtract: true } : undefined),
  },
}

/**
 * Bestow Curse (SRD 5.2.1): on a failed Wisdom save, inflict one of four curses:
 * - Ability (`str`/`dex`/`con`/`int`/`wis`/`cha`): Disadvantage on ability checks and saving throws with that ability.
 * - `attacks`: Disadvantage on attack rolls against the caster.
 * - `dodge`: Wisdom save at start of each turn or forced to take the Dodge action on that turn.
 * - `damage`: Caster's attacks and spells deal an extra 1d8 Necrotic damage to the target.
 */
export const bestowCurse: SpellRules = {
  spells: ["bestow-curse"],
  choice: {
    values: ["str", "dex", "con", "int", "wis", "cha", "attacks", "dodge", "damage"],
    field: "spellChoice",
    words: "the curse effect of Bestow Curse (an ability, attacks, dodge, or damage)",
  },
  held: {
    checkModes: (effect, check) =>
      effect.choice && ABILITIES.has(effect.choice) && checkAbility(check) === effect.choice
        ? [{ mode: "disadvantage", from: `Bestow Curse (${abilityById.get(effect.choice as AbilityId)?.name})` }]
        : [],
    attacksAgainst: (effect, target) => (effect.choice === "attacks" && target.id === effect.by ? "disadvantage" : undefined),
    extraDamageFromCaster: (effect) => (effect.choice === "damage" ? { dice: "1d8", type: "necrotic" } : undefined),
  },
  round: (round, was) => {
    const effect = was.spellEffects?.find((e) => e.spell === "bestow-curse" && e.choice === "dodge")
    const spell = spellById.get("bestow-curse")
    const caster = spell && effect ? round.holds(spell, effect.by) : undefined
    const now = round.find(was.id)
    if (!effect || !spell || !caster || !now || now.dead || isDown(now)) return
    const thrown = round.save(now, "wis", caster, spell)
    if (thrown.success) {
      round.tell(was.id, spell.name, `${round.verdict(now, thrown, spell, caster)} and may act normally this turn.`)
    } else {
      const prev = (now as Castee).turnEffects ?? []
      round.put({ ...now, turnEffects: [...prev.filter((e) => e.id !== "bestow-curse-dodge"), { id: "bestow-curse-dodge", by: caster.id, turns: 1 }] })
      round.tell(was.id, spell.name, `${round.verdict(now, thrown, spell, caster)} and must take the Dodge action on their turn.`)
    }
  },
  rulesTurn: (bearer, characters) => {
    const cursed = (bearer as Castee).turnEffects?.find((e) => e.id === "bestow-curse-dodge")
    if (!cursed) return undefined
    const by = characters.find((other) => other.id === cursed.by)?.name ?? "the caster"
    return {
      name: "Bestow Curse",
      text: `${bearer.name} is overwhelmed by ${by}'s Bestow Curse and must take the Dodge action on their turn.`,
    }
  },
}

export const combatControls: readonly SpellRules[] = [enthrall, dissonantWhispers, sunburst, befuddlement, mindSpike, rayOfEnfeeblement, bestowCurse]
