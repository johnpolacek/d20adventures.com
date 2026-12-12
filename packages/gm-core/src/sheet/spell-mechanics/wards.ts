import { type DamageTypeId, damageTypeIds } from "@d20/srd"
import { isDead, isDown } from "../../utils/turn-actors"
import { damageTaken, defensesOf, rollDamage } from "../attack"
import type { Roller } from "../check"
import { conditionName, withoutCondition } from "../conditions"
import { afterHarm, withDamage, withHealing } from "../death"
import type { ConditionChange } from "../harm"
import { placedOf, type Point, between, within } from "../space"
import { endConcentration, spellEnded } from "../spell-effects"
import type { Bearer, SpellRules } from "../spell-rules"
import type { Castee } from "../spells"
import { creatureTypeOf } from "./enchantments"

/**
 * Spells that guard the one they are on: what they take, what they roll and what cannot be done to them, each fed where
 * the engine keeps that kind of defence for anyone.
 */

const PHYSICAL: readonly DamageTypeId[] = ["bludgeoning", "piercing", "slashing"]

/** Stoneskin: "Resistance to Bludgeoning, Piercing, and Slashing damage." */
export const stoneskin: SpellRules = { spells: ["stoneskin"], held: { resistances: () => PHYSICAL } }

/**
 * Protection from Poison: "You touch a creature and end the Poisoned condition on it. For the duration, the target has
 * Advantage on saving throws to avoid or end the Poisoned condition, and it has Resistance to Poison damage."
 */
export const protectionFromPoison: SpellRules = {
  spells: ["protection-from-poison"],
  held: { resistances: () => ["poison"], saveAdvantageAgainst: ["poisoned"] },
  ends: (args) => {
    let characters = [...args.characters]
    const conditions: ConditionChange[] = []
    const facts: string[] = []
    const target = characters.find((character) => character.id === args.targets[0])
    const freed = target && withoutCondition(target, "poisoned")
    if (target && freed?.ended) {
      characters = characters.map((character) => (character.id === target.id ? freed.character : character))
      conditions.push({ target: target.id, condition: "poisoned", ends: true })
      facts.push(`Protection from Poison ends ${target.name}'s Poisoned condition.`)
    }
    return { characters, conditions, facts }
  },
}

/**
 * Mind Blank: "Immunity to Psychic damage and the Charmed condition", plus immunity to emotion/alignment sensing,
 * thought-reading, magical location detection, scrying, and mind-controlling Divination spells (`blocksDivination`).
 */
export const mindBlank: SpellRules = {
  spells: ["mind-blank"],
  held: { immunities: ["charmed"], damageImmunities: ["psychic"], blocksDivination: true },
}

/**
 * Heroes' Feast: each who partakes has "Resistance to Poison damage, and it has Immunity to the Frightened and Poisoned
 * conditions. Its Hit Point maximum also increases by 2d10, and it gains the same number of Hit Points", rolled for
 * each. It is cast out of a fight, so its hour of eating passes in the story. Its 24 hours end with a Long Rest, which
 * stands for the day, as the engine keeps no clock.
 */
export const heroesFeast: SpellRules = {
  spells: ["heroes-feast"],
  held: { resistances: () => ["poison"], immunities: ["frightened", "poisoned"], rested: (effect, long) => (long ? undefined : effect) },
  cast: (cast) => {
    const dice = cast.spell.hitPointMaximum?.dice ?? "2d10"
    for (const id of cast.targets.length ? cast.targets : [cast.caster.id]) {
      const target = cast.find(id)
      if (!target?.spellEffects?.some((effect) => effect.spell === cast.spell.id)) continue
      const amount = rollDamage([{ dice, type: "force" }], cast.roll).total
      const raised = { ...target, spellEffects: target.spellEffects.map((effect) => (effect.spell === cast.spell.id ? { ...effect, amount } : effect)) }
      const healed = withHealing(raised, amount)
      cast.put(healed)
      cast.facts.push(`${target.name}'s hit point maximum and hit points rise by ${amount}. ${cast.standing(healed)}`)
    }
  },
}

/**
 * Foresight: "the target has Advantage on D20 Tests, and other creatures have Disadvantage on attack rolls against it.
 * The spell ends early if you cast it again." A D20 Test is an attack roll, an ability check, Initiative among them, or a
 * saving throw, a Death Saving Throw among them.
 */
export const foresight: SpellRules = {
  spells: ["foresight"],
  held: { attacked: "disadvantage", attacks: "advantage", saveAdvantage: ["death"], checkModes: () => [{ mode: "advantage", from: "Foresight" }] },
  cast: (cast) => {
    for (const other of cast.everyone()) {
      if (cast.targets.includes(other.id) || !other.spellEffects?.some((effect) => effect.spell === cast.spell.id && effect.by === cast.caster.id)) continue
      cast.put(spellEnded(other, (id) => id === cast.spell.id))
      cast.facts.push(`${cast.caster.name} casts Foresight again, and it ends on ${other.name}.`)
    }
  },
}

/**
 * Fire Shield: "The warm shield grants you Resistance to Cold damage, and the chill shield grants you Resistance to
 * Fire damage", sheds 10 ft Bright Light and 10 ft Dim Light, and whenever a creature within 5 feet hits you with a
 * melee attack roll it takes 2d8 Fire (warm) or 2d8 Cold (chill) damage.
 */
export const fireShield: SpellRules = {
  spells: ["fire-shield"],
  choice: { values: ["warm", "chill"], field: "spellChoice", words: "the warm shield, which resists Cold, or the chill shield, which resists Fire" },
  held: {
    resistances: (effect) => (effect.choice === "chill" ? ["fire"] : ["cold"]),
    light: { bright: 10, dim: 20 },
    retaliate: (effect) => ({ dice: "2d8", type: effect.choice === "chill" ? "cold" : "fire", reach: 5, meleeOnly: true }),
  },
  damaged: ({ bearer, characters, by, roll, melee }) => {
    if (!melee || !by || !roll || by === bearer.id) return undefined
    const effect = bearer.spellEffects?.find((e) => e.spell === "fire-shield")
    const attacker = characters.find((c) => c.id === by)
    if (!effect || !attacker || isDead(attacker)) return undefined
    const from = placedOf(bearer as Bearer & { position?: Point })
    const to = placedOf(attacker as Bearer & { position?: Point })
    if (from && to && !within(from, to, 5)) return undefined
    const type: DamageTypeId = effect.choice === "chill" ? "cold" : "fire"
    const rolled = rollDamage([{ dice: "2d8", type }], roll)
    const taken = damageTaken(rolled, defensesOf(attacker as Roller))
    const struck = withDamage(attacker as Parameters<typeof withDamage>[0], taken, { types: [type] })
    const afterAttacker = afterHarm(struck.character) as typeof attacker
    return {
      bearer,
      others: [afterAttacker],
      facts: [`${bearer.name ?? "The caster"}'s Fire Shield erupts on ${attacker.name ?? "the attacker"} for ${taken} ${type} damage.`],
    }
  },
}

// "Aberrations, Celestials, Elementals, Fey, Fiends, or Undead", and Dispel Evil and Good's five without Aberrations.
const OTHERWORLDLY = ["aberration", "celestial", "elemental", "fey", "fiend", "undead"]
const DISPEL_TYPES = OTHERWORLDLY.slice(1)
const kindOf = (attacker: Parameters<typeof creatureTypeOf>[0]) => creatureTypeOf(attacker as Roller)

/**
 * Protection from Evil and Good: Aberrations, Celestials, Elementals, Fey, Fiends, and Undead have Disadvantage on
 * attack rolls against the target; the target cannot be possessed, Charmed, or Frightened by them; and if already
 * affected by such a creature, the target has Advantage on new saving throws against that effect.
 */
export const protectionFromEvilAndGood: SpellRules = {
  spells: ["protection-from-evil-and-good"],
  held: {
    attackedFrom: (attacker) => (OTHERWORLDLY.includes(kindOf(attacker)) ? "disadvantage" : undefined),
    shutsOut: (condition, _spell, _effect, source) =>
      !!source && (condition === "charmed" || condition === "frightened") && OTHERWORLDLY.includes(kindOf(source)),
    saveAdvantageAgainstFrom: (against, character, present) => {
      if (!present || !against.some((id) => id === "charmed" || id === "frightened")) return false
      return (character.conditions ?? []).some((entry) => {
        if ((entry.id !== "charmed" && entry.id !== "frightened") || !against.includes(entry.id) || !entry.source) return false
        const giver = present.find((other) => other.id === entry.source)
        return !!giver && OTHERWORLDLY.includes(kindOf(giver))
      })
    },
  },
}

/**
 * Dispel Evil and Good: Celestials, Elementals, Fey, Fiends, and Undead have Disadvantage on attack rolls against you.
 * As a Magic action (`castAgain`), end the spell early for:
 * - Break Enchantment: end Charmed/Frightened imposed by those creature types on a touched target.
 * - Dismissal: target one creature of those types within 5 feet; on a failed Charisma save, banish it to its home plane.
 */
export const dispelEvilAndGood: SpellRules = {
  spells: ["dispel-evil-and-good"],
  choice: {
    values: ["break-enchantment", "dismissal"],
    field: "spellChoice",
    words: "whether to use Break Enchantment or Dismissal when ending Dispel Evil and Good",
  },
  held: { byCaster: true, attackedFrom: (attacker) => (DISPEL_TYPES.includes(kindOf(attacker)) ? "disadvantage" : undefined) },
  again: { takes: "action" },
  savedAtCast: () => false,
  usedAgain: (cast) => {
    const mode = cast.choice === "dismissal" ? "dismissal" : "break-enchantment"
    const targetId = cast.targets[0]
    const target = targetId ? cast.find(targetId) : undefined
    if (!target || target.dead) return
    if (mode === "break-enchantment") {
      let now = target
      let endedAny = false
      for (const cond of ["charmed", "frightened"] as const) {
        const entry = now.conditions?.find((c) => c.id === cond)
        const source = entry?.source ? cast.find(entry.source) : undefined
        if (entry && (!source || DISPEL_TYPES.includes(kindOf(source)))) {
          const freed = withoutCondition(now, cond)
          if (freed.ended) {
            now = freed.character
            cast.conditions.push({ target: target.id, condition: cond, ends: true })
            endedAny = true
            cast.facts.push(`${cast.caster.name}'s Dispel Evil and Good (Break Enchantment) ends ${conditionName(cond)} on ${target.name}.`)
          }
        }
      }
      cast.put(now)
      if (!endedAny) cast.facts.push(`${target.name} has no Charmed or Frightened condition from an otherworldly creature to break.`)
    } else {
      if (!DISPEL_TYPES.includes(kindOf(target))) {
        cast.facts.push(`${target.name} is not a Celestial, Elemental, Fey, Fiend, or Undead, so Dismissal does not take them.`)
      } else {
        const thrown = cast.save(target, "cha", { conditions: ["incapacitated"] })
        if (thrown.success) {
          cast.facts.push(`${target.name} SUCCEEDS on the Charisma saving throw against ${cast.caster.name}'s Dismissal (${thrown.total} against DC ${thrown.dc}) and stays.`)
        } else {
          cast.put({ ...(cast.find(target.id) ?? target), fled: true })
          cast.facts.push(`${target.name} FAILS the Charisma saving throw against ${cast.caster.name}'s Dismissal (${thrown.total} against DC ${thrown.dc}) and is sent back to its home plane.`)
        }
      }
    }
    const ended = endConcentration(cast.everyone(), cast.caster.id)
    for (const updated of ended.characters) cast.put(updated)
  },
}

/**
 * Freedom of Movement: Difficult Terrain costs no extra movement, spells/magical effects cannot reduce Speed or impose
 * Paralyzed or Restrained, grants a Swim Speed equal to Speed, and 5 ft of movement automatically escapes nonmagical
 * restraints or grapples.
 */
export const freedomOfMovement: SpellRules = {
  spells: ["freedom-of-movement"],
  held: {
    shutsOut: (condition, spell) => !!spell && (condition === "paralyzed" || condition === "restrained"),
    swimSpeed: true,
    ignoresDifficultTerrain: true,
    noMagicalSpeedReduction: true,
    freeNonmagicalEscape: true,
  },
}

/**
 * Death Ward: "The first time the target would drop to 0 Hit Points before the spell ends, the target instead drops to
 * 1 Hit Point, and the spell ends" (./death `withDamage`). An effect that would kill it outright without damage, Power
 * Word Kill or Divine Word, is negated by `deathWarded`, and the spell ends.
 */
export const deathWard: SpellRules = { spells: ["death-ward"], held: { wardsDeath: true } }

const bondSeparated = (a: Bearer & { position?: Point }, b: Bearer & { position?: Point }): boolean =>
  !!a.position && !!b.position && between(a.position, b.position) > 60.5

/**
 * Warding Bond: +1 AC, +1 saving throws, Resistance to all damage while within 60 feet of its caster, and each time
 * the warded target takes damage the caster takes the same amount. Ends if the caster drops to 0 HP, if they separate
 * by more than 60 feet, or if cast again on either connected creature.
 */
export const wardingBond: SpellRules = {
  spells: ["warding-bond"],
  held: {
    unmeasured: true,
    resistances: () => damageTypeIds,
  },
  cast: (cast) => {
    const targetId = cast.targets[0]
    if (!targetId) return
    for (const other of cast.everyone()) {
      if (other.id === targetId) continue
      const existing = other.spellEffects?.find((e) => e.spell === "warding-bond" && (e.by === cast.caster.id || e.by === targetId || other.id === cast.caster.id))
      if (existing) {
        cast.put(spellEnded(other, (id) => id === "warding-bond"))
        cast.facts.push(`The previous Warding Bond on ${other.name} ends.`)
      }
    }
  },
  damaged: ({ bearer, lost, characters }) => {
    const effect = bearer.spellEffects?.find((e) => e.spell === "warding-bond")
    if (!effect || lost <= 0) return undefined
    const caster = characters.find((c) => c.id === effect.by)
    if (!caster || isDead(caster) || isDown(caster) || bondSeparated(bearer as Bearer & { position?: Point }, caster as Bearer & { position?: Point })) {
      return {
        bearer: spellEnded(bearer, (id) => id === "warding-bond"),
        facts: [`Warding Bond on ${bearer.name ?? "the target"} ends.`],
      }
    }
    const struck = withDamage(caster as Parameters<typeof withDamage>[0], lost)
    const afterCaster = afterHarm(struck.character) as typeof caster
    const casterDown = isDead(afterCaster) || isDown(afterCaster)
    const nextBearer = casterDown ? spellEnded(bearer, (id) => id === "warding-bond") : bearer
    return {
      bearer: nextBearer,
      others: [afterCaster],
      facts: [
        `${caster.name ?? "The caster"} shares ${lost} damage through Warding Bond.${casterDown ? ` ${caster.name ?? "The caster"} drops to 0 hit points, and Warding Bond ends.` : ""}`,
      ],
    }
  },
  round: (round, was) => {
    const effect = was.spellEffects?.find((e) => e.spell === "warding-bond")
    if (!effect) return
    const now = round.find(was.id)
    const caster = round.find(effect.by)
    if (!now || !caster || isDead(caster) || isDown(caster) || bondSeparated(now, caster)) {
      if (now) {
        round.put(spellEnded(now, (id) => id === "warding-bond"))
        round.tell(was.id, "Warding Bond", `Warding Bond on ${now.name} ends.`)
      }
    }
  },
}

/**
 * Sanctuary (SRD 5.2.1, p. 159): Level 1 Cleric, Bonus Action, 30 ft, 1 minute, no Concentration.
 * Any creature who targets the warded creature with an attack roll or a damaging spell (not an area of effect)
 * must succeed on a Wisdom saving throw against the caster's spell save DC or lose the attack/spell.
 * Ends early if the warded creature makes an attack roll, casts a spell, or deals damage.
 */
export const sanctuary: SpellRules = {
  spells: ["sanctuary"],
  savedAtCast: () => false,
  cast: (cast) => {
    for (const id of cast.targets) {
      const target = cast.find(id)
      if (!target?.spellEffects?.some((effect) => effect.spell === cast.spell.id)) continue
      const withDc = {
        ...target,
        spellEffects: target.spellEffects.map((effect) => (effect.spell === cast.spell.id ? { ...effect, amount: cast.casting.saveDc } : effect)),
      }
      cast.put(withDc)
      cast.facts.push(`${target.name} is warded by Sanctuary (DC ${cast.casting.saveDc} Wisdom save to attack or target with a damaging spell).`)
    }
  },
  held: {
    wardSave: { ability: "wis", against: "attack-or-damaging-spell" },
    endsOnAttackOrDamage: true,
  },
}
