import type { AbilityId, DamageTypeId } from "@d20/srd"
import { abilityById } from "@d20/srd/abilities"
import { spellById } from "@d20/srd/spells"
import { resolveAttack, rollDamage } from "../attack"
import { type Check, checkAbility } from "../check"
import { d20Penalty } from "../conditions"
import { itemBlocksCrits } from "../item-effects"
import { areEnemies } from "../sides"
import { between, type Point } from "../space"
import { deflectedHit, rollAdds, spellEnded, withSpellEffect } from "../spell-effects"
import type { SpellRules } from "../spell-rules"
import type { Castee } from "../spells"
import { combatStatsOf } from "../stat-block"

/**
 * Spells that ask a choice of their caster as they are cast, kept on the spell's effect (`choice`) where it lasts, and
 * what the spell does follows it.
 */

// The ability of an ability check, or none for a save: a skill's check is its ability's.
const checkedWith = (check: Check): AbilityId | undefined => (check.kind === "save" ? undefined : checkAbility(check))

// "Choose Acid, Cold, Fire, Lightning, Poison, or Thunder": the types its data offers for its damage.
const ORB_TYPES = spellById.get("chromatic-orb")?.damage?.[0]?.types ?? []

const hasMatchingDice = (dice: readonly number[]): boolean => dice.length >= 2 && new Set(dice).size < dice.length

/**
 * Chromatic Orb: "Choose Acid, Cold, Fire, Lightning, Poison, or Thunder for the type of orb you create...
 * If you roll the same number on two or more of the d8s, the orb leaps to a different target of your choice within
 * 30 feet of the target. Make an attack roll against the new target, and make a new damage roll. The orb can leap
 * a maximum number of times equal to the level of the slot expended, and a creature can be targeted only once by each
 * casting of this spell."
 */
export const chromaticOrb: SpellRules = {
  spells: ["chromatic-orb"],
  choice: { values: ORB_TYPES, field: "damageType", words: "the orb's damage type" },
  hit: (cast, first) => {
    let lastDice = first.damage?.parts[0]?.dice ?? []
    if (!hasMatchingDice(lastDice)) return
    const damageType = (cast.choice as DamageTypeId | undefined) ?? "acid"
    const diceExpr = `${2 + cast.slot}d8`
    const visited = new Set<string>([first.target])
    let fromId = first.target
    let leaps = 0
    while (leaps < cast.slot && hasMatchingDice(lastDice)) {
      const from = cast.find(fromId) as (Castee & { position?: Point }) | undefined
      const within30 = (candidate: Castee) => {
        if (!from?.position) return true
        const pos = (candidate as Castee & { position?: Point }).position
        return !pos || between(from.position, pos) <= 30.5
      }
      const eligible = (candidate: Castee | undefined, explicit: boolean): candidate is Castee =>
        !!candidate && !candidate.dead && candidate.id !== cast.caster.id && !visited.has(candidate.id) && within30(candidate) && (explicit || areEnemies(cast.caster, candidate))
      const fromNamed = cast.namedTargets.map((id) => cast.find(id)).find((c) => eligible(c, true))
      const fallback = from?.position
        ? cast
            .everyone()
            .filter((c) => eligible(c, false))
            .sort((a, b) => {
              const pa = (a as Castee & { position?: Point }).position
              const pb = (b as Castee & { position?: Point }).position
              return (pa ? between(from.position as Point, pa) : 0) - (pb ? between(from.position as Point, pb) : 0)
            })[0]
        : cast.everyone().find((c) => eligible(c, false))
      const next = fromNamed ?? fallback
      if (!next) break
      visited.add(next.id)
      const bare = combatStatsOf(next)?.armorClass
      if (bare === undefined) break
      const rawRoll = resolveAttack({
        dice: [cast.d20()],
        bonus: cast.casting.attackBonus - d20Penalty(cast.caster),
        armorClass: bare,
        mode: "normal",
        adds: rollAdds(cast.caster, "attack-rolls", cast.roll, undefined, { spell: true }),
      })
      const roll = rawRoll.critical && itemBlocksCrits(next.sheet) ? { ...rawRoll, critical: false } : rawRoll
      const imaged = roll.hit ? deflectedHit(next, cast.caster, cast.roll) : undefined
      if (imaged?.deflected) {
        cast.put(imaged.character)
        cast.attacks.push({ target: next.id, roll, taken: 0, deflected: true })
        cast.facts.push(`${cast.caster.name}'s Chromatic Orb leaps to ${next.name} and strikes an illusory duplicate instead (${roll.total} against Armor Class ${bare}).`)
        break
      }
      if (roll.hit) {
        const rolled = rollDamage([{ dice: diceExpr, type: damageType }], cast.roll, roll.critical)
        const dealt = cast.hurt(next.id, rolled, (taken) => taken, roll.critical)
        cast.attacks.push({ target: next.id, roll, damage: rolled, taken: dealt?.amount ?? 0, ...(dealt?.fate ? { fate: dealt.fate } : {}) })
        const after = cast.find(next.id) ?? next
        cast.facts.push(
          `${cast.caster.name}'s Chromatic Orb leaps to ${next.name} and ${roll.critical ? "is a CRITICAL HIT" : "HITS"} (${roll.total} against Armor Class ${bare}) for ${dealt?.amount ?? 0} ${damageType} damage. ${cast.standing(after, dealt?.fate)}`.trim()
        )
        lastDice = rolled.parts[0]?.dice ?? []
        fromId = next.id
        leaps += 1
      } else {
        cast.attacks.push({ target: next.id, roll, taken: 0 })
        cast.facts.push(`${cast.caster.name}'s Chromatic Orb leaps to ${next.name} and MISSES (${roll.total} against Armor Class ${bare}).`)
        break
      }
    }
  },
}

/**
 * Protection from Energy: "the willing creature you touch has Resistance to one damage type of your choice: Acid, Cold,
 * Fire, Lightning, or Thunder."
 */
export const protectionFromEnergy: SpellRules = {
  spells: ["protection-from-energy"],
  choice: { values: ["acid", "cold", "fire", "lightning", "thunder"], field: "damageType", words: "the damage type it resists" },
  held: { resistances: (effect) => (effect.choice ? [effect.choice as DamageTypeId] : []) },
}

/**
 * Enhance Ability: "choose Strength, Dexterity, Intelligence, Wisdom, or Charisma. For the duration, the target has
 * Advantage on ability checks using the chosen ability." Initiative is a Dexterity check.
 */
export const enhanceAbility: SpellRules = {
  spells: ["enhance-ability"],
  choice: { values: ["str", "dex", "int", "wis", "cha"], field: "spellChoice", words: "the ability whose checks have Advantage" },
  held: {
    checkModes: (effect, check) =>
      effect.choice && checkedWith(check) === effect.choice ? [{ mode: "advantage", from: `Enhance Ability (${abilityById.get(effect.choice as AbilityId)?.name})` }] : [],
  },
}

/**
 * Hex: "choose one ability when you cast the spell. The target has Disadvantage on ability checks made with the chosen
 * ability. If the target drops to 0 Hit Points before this spell ends, you can take a Bonus Action on a later turn to
 * curse a new creature."
 */
export const hex: SpellRules = {
  spells: ["hex"],
  choice: { values: ["str", "dex", "con", "int", "wis", "cha"], field: "spellChoice", words: "the ability whose checks have Disadvantage" },
  again: { takes: "bonus-action", whenTargetDown: true },
  held: {
    checkModes: (effect, check) => (effect.choice && checkedWith(check) === effect.choice ? [{ mode: "disadvantage", from: `Hex (${abilityById.get(effect.choice as AbilityId)?.name})` }] : []),
  },
  usedAgain: (cast) => {
    const targetId = cast.targets[0]
    const target = targetId ? cast.find(targetId) : undefined
    if (!target || target.dead) return
    const prevChoice = cast.everyone().flatMap((c) => c.spellEffects ?? []).find((e) => e.spell === "hex" && e.by === cast.caster.id)?.choice
    for (const other of cast.everyone()) {
      if (other.spellEffects?.some((e) => e.spell === "hex" && e.by === cast.caster.id)) {
        cast.put(spellEnded(other, (id) => id === "hex"))
      }
    }
    const chosen = cast.choice ?? prevChoice ?? "str"
    cast.put(withSpellEffect(cast.find(target.id) ?? target, { spell: "hex", by: cast.caster.id, choice: chosen }))
    cast.facts.push(`${cast.caster.name} moves Hex to ${target.name} (${abilityById.get(chosen as AbilityId)?.name ?? chosen} checks at Disadvantage).`)
  },
}

/**
 * Hunter's Mark: "+1d6 Force damage on hits against the quarry, Advantage on Wisdom (Perception or Survival) checks
 * to find it, and a Bonus Action to move the mark to a new creature once the quarry drops to 0 Hit Points."
 */
export const huntersMark: SpellRules = {
  spells: ["hunters-mark"],
  again: { takes: "bonus-action", whenTargetDown: true },
  held: {
    casterCheckModes: (check) =>
      check.kind === "skill" && (check.skill === "perception" || check.skill === "survival") ? [{ mode: "advantage", from: "Hunter's Mark" }] : [],
  },
  usedAgain: (cast) => {
    const targetId = cast.targets[0]
    const target = targetId ? cast.find(targetId) : undefined
    if (!target || target.dead) return
    for (const other of cast.everyone()) {
      if (other.spellEffects?.some((e) => e.spell === "hunters-mark" && e.by === cast.caster.id)) {
        cast.put(spellEnded(other, (id) => id === "hunters-mark"))
      }
    }
    cast.put(withSpellEffect(cast.find(target.id) ?? target, { spell: "hunters-mark", by: cast.caster.id }))
    cast.facts.push(`${cast.caster.name} moves Hunter's Mark to ${target.name}.`)
  },
}
