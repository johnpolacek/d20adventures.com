import { classFeatureById } from "@d20/srd/class-features"
import { classById } from "@d20/srd/classes"
import { rollDamage } from "../attack"
import { shortRestRules } from "../class-rules"
import { withHealing } from "../death"
import { deriveSheet } from "../derive"
import { hitPointsOf } from "../hit-points"
import { cannotHealBySpell, healsMost, withSpellEffect } from "../spell-effects"
import { isHealingBlocked } from "../monster-effects"
import type { CastContext, SpellRules } from "../spell-rules"
import type { Castee } from "../spells"

const SHORT_RECHARGES = new Set(["short-rest", "short-or-long-rest"])

/**
 * Prayer of Healing (SRD 5.2.1, p. 155): Level 2, 10 minutes, 30 ft, Instantaneous, up to 5 creatures.
 * Each target gains the benefits of a Short Rest (restoring short-rest feature uses, Pact Magic slots, short-rest
 * class recovery, and Hit Point Dice spending if still hurt) and also regains 2d8 (+1d8 per slot level above 2)
 * Hit Points. A creature can't be affected by this spell again until that creature finishes a Long Rest.
 */
function applyPrayerShortRest(target: Castee, roll: (sides: number) => number, facts: string[]): Castee {
  let rested: Castee & { featureUses?: Record<string, number>; spellSlots?: readonly number[]; hitDiceUsed?: number } = target
  const level = rested.sheet?.level ?? 1
  const uses: Record<string, number> = {}
  for (const [key, used] of Object.entries(rested.featureUses ?? {})) {
    const feature = classFeatureById.get(key)
    const recharge = feature?.uses?.recharge
    const regain = recharge && SHORT_RECHARGES.has(recharge) ? used : (feature?.uses?.shortRestRegain ?? 0)
    if (used - regain > 0) uses[key] = used - regain
    if (feature && regain > 0 && used > 0) {
      facts.push(`${target.name} regains ${regain === used && regain > 1 ? "all expended uses" : regain === 1 ? "one use" : `${regain} uses`} of ${feature.name}.`)
    }
  }
  let spellSlots = rested.spellSlots
  const casting = rested.sheet && classById.get(rested.sheet.class)?.spellcasting
  if (casting && SHORT_RECHARGES.has(casting.slotsRestore) && spellSlots?.some((used) => used > 0)) {
    spellSlots = undefined
    facts.push(`${target.name} regains all expended ${classFeatureById.get(casting.feature)?.name ?? "spell"} spell slots.`)
  }
  const { featureUses: _, spellSlots: __, ...base } = rested
  rested = { ...base, ...(Object.keys(uses).length ? { featureUses: uses } : {}), ...(spellSlots?.some((used) => used > 0) ? { spellSlots } : {}) }
  for (const rule of shortRestRules()) {
    const given = rule(rested as Parameters<typeof rule>[0])
    rested = given.character as typeof rested
    facts.push(...given.facts)
  }
  // If a hero still has missing HP and unspent Hit Point Dice, spend them as a Short Rest allows.
  if (rested.sheet) {
    const derived = deriveSheet(rested.sheet)
    const left = Math.max(0, rested.sheet.level - (rested.hitDiceUsed ?? 0))
    const con = derived.abilityModifiers.con
    let spent = 0
    for (let now = hitPointsOf(rested); now && spent < left && now.current < now.maximum; ) {
      if (now.maximum - now.current < (derived.hitDie + 1) / 2) break
      const die = roll(derived.hitDie)
      rested = withHealing(rested, Math.max(1, die + con))
      spent += 1
      now = hitPointsOf(rested)
    }
    if (spent > 0) {
      rested = { ...rested, hitDiceUsed: (rested.hitDiceUsed ?? 0) + spent }
      facts.push(`${target.name} spends ${spent} Hit Point ${spent === 1 ? "Die" : "Dice"} during the Prayer of Healing Short Rest.`)
    }
  }
  return rested
}

export const prayerOfHealing: SpellRules = {
  spells: ["prayer-of-healing"],
  held: {
    placed: true,
    // Lock out a second Prayer of Healing until the target finishes a Long Rest.
    rested: (effect, long) => (long ? undefined : effect),
  },
  heals: (cast: CastContext, target: Castee) => {
    if (target.dead) return true
    if (target.spellEffects?.some((effect) => effect.spell === "prayer-of-healing")) {
      cast.facts.push(`${target.name} has already benefited from Prayer of Healing since their last Long Rest and is unaffected.`)
      return true
    }
    const above = Math.max(0, cast.slot - cast.spell.level)
    const dice = `${2 + above}d8`
    const most = healsMost(target)
    const rolled = rollDamage([{ dice, type: "force" }], most ? (sides) => sides : cast.roll)
    const amount = rolled.total
    let updated: Castee = target
    if (isHealingBlocked(updated) || cannotHealBySpell(updated)) {
      cast.facts.push(`${updated.name} cannot regain hit points.`)
    } else {
      updated = withHealing(updated, amount)
      cast.harm.push({ target: target.id, kind: "healing", dice: rolled.parts[0]?.dice ?? [], sides: 8, bonus: 0, amount })
      cast.facts.push(`${updated.name} gains the benefits of a Short Rest and regains ${amount} hit points from Prayer of Healing. ${cast.standing(updated)}`.trim())
    }
    updated = applyPrayerShortRest(updated, cast.roll, cast.facts)
    updated = withSpellEffect(updated, { spell: "prayer-of-healing", by: cast.caster.id })
    cast.put(updated)
    return true
  },
}
