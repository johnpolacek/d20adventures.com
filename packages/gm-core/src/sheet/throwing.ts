import type { DamageTypeId, Size } from "@d20/srd"
import { isDead } from "../utils/turn-actors"
import { damageTaken, defensesOf, rollDamage } from "./attack"
import { blockOf } from "./blocks"
import type { Roller } from "./check"
import { type Afflicted, hasCondition, withCondition, withoutCondition } from "./conditions"
import { afterHarm, type DeathRules, withDamage, withHealing } from "./death"
import { deriveSheet } from "./derive"
import { ignite } from "./environmental-hazards"
import { type Faller, shoveConsequences } from "./falling"
import { shovedTo } from "./floor-areas"
import type { HazardRuntimeState } from "./hazards-state"
import { hitPointsOf } from "./hit-points"
import { itemName, itemOf } from "./items"
import { potionEffect, withOneUsed } from "./item-use"
import { shapeOf } from "./shape"
import { attackReach, between, type Floor, feetBetween, moveToward, type Point, sizeOf, solidAt } from "./space"
import { type Castee, rollSave } from "./spells"
import { combatStatsOf } from "./stat-block"
import { addSurface, triggerSurfaceReaction } from "./surface-reactions"
import type { SpellEffect, TurnEffect } from "./turn-effect"

/**
 * SRD 5.2.1 Throwing rules — objects, flasks/potions, and creatures:
 * - Improvised Thrown Object (p. 184): normal range 20 ft, long range 60 ft (Disadvantage), 1d4 + ability mod
 *   damage of appropriate type, no Proficiency Bonus (unless Tavern Brawler).
 * - SRD Thrown Flasks (p. 96–99): target within 20 ft makes a DEX save (DC 8 + DEX mod + PB):
 *   - Acid: 2d6 Acid damage on failure.
 *   - Alchemist's Fire: 1d4 Fire damage + Burning hazard on failure.
 *   - Holy Water: 2d8 Radiant damage on failure (Fiends and Undead only).
 *   - Oil: covered in oil (`oiled` turn effect) on failure — next Fire damage deals +5 extra Fire damage.
 * - Thrown Potion (e.g. Potion of Healing): thrown up to 20 ft onto an ally, splashing and applying its healing
 *   or cure effect while spending one potion from the thrower's sheet.
 * - Throw Creature: hurl a Grappled creature smaller than the thrower (or Tiny/Small with STR >= 16) up to
 *   10 + 5 × max(0, STR mod − 1) feet (capped at 20 ft), ending Grapple, knocking the thrown creature Prone on
 *   impact with 1d4 + STR mod Bludgeoning damage, optionally impacting another creature, and triggering
 *   water/edge-drop consequences (`shoveConsequences`).
 */

export const FLASK_RANGE = 20
export const IMPROVISED_RANGE = { normal: 20, long: 60 } as const
export const OIL_BONUS_FIRE = 5
export const OILED_ID = "oiled"

const SIZES: readonly Size[] = ["Tiny", "Small", "Medium", "Large", "Huge", "Gargantuan"]

export type Thrower = Faller &
  Castee & {
    position?: Point
    turnEffects?: readonly TurnEffect[]
    spellEffects?: readonly SpellEffect[]
  }

const abilityMod = (character: Roller, ability: "str" | "dex"): number => {
  const shape = shapeOf(character)
  if (shape) return shape.abilities[ability].mod
  if (character.sheet) return deriveSheet(character.sheet).abilityModifiers[ability]
  if (character.type === "npc") return blockOf(character)?.abilities[ability].mod ?? 0
  return 0
}

const proficiencyBonus = (character: Roller): number => {
  if (character.sheet) return deriveSheet(character.sheet).proficiencyBonus
  if (character.type === "npc") return blockOf(character)?.pb ?? 2
  return 2
}

const hasTavernBrawler = (character: Roller): boolean =>
  Boolean(character.sheet && deriveSheet(character.sheet).feats.includes("tavern-brawler"))

const creatureTypeOf = (character: Roller): string | undefined => {
  const shape = shapeOf(character)
  if (shape) return shape.type
  if (character.type === "npc") return blockOf(character)?.type
  return "humanoid"
}

/** Whether a creature is coated in Oil (`oiled` turn effect: takes +5 extra Fire damage from the next Fire hit). */
export const isOiled = (character: { turnEffects?: readonly TurnEffect[] }): boolean =>
  Boolean(character.turnEffects?.some((effect) => effect.id === OILED_ID))

/** Consume `oiled` when the creature takes Fire damage, returning the +5 Fire bonus (or 0 if not oiled). */
export function consumeOilBonus<T extends { turnEffects?: readonly TurnEffect[] }>(
  character: T
): { character: T; bonus: number } {
  if (!isOiled(character)) return { character, bonus: 0 }
  return {
    character: { ...character, turnEffects: (character.turnEffects ?? []).filter((effect) => effect.id !== OILED_ID) },
    bonus: OIL_BONUS_FIRE,
  }
}

/** Throw an improvised object (rock, chair leg, mug, non-thrown weapon) at a target (SRD 5.2.1, p. 184). */
export function throwObject<T extends Thrower>(args: {
  characters: readonly T[]
  throwerId: string
  targetId: string
  objectName?: string
  damageType?: DamageTypeId
  ability?: "str" | "dex"
  d20: () => number
  roll: (sides: number) => number
  rules?: DeathRules
}): {
  characters: T[]
  hit: boolean
  critical: boolean
  attackTotal: number
  armorClass: number
  taken: number
  mode: "normal" | "disadvantage"
  problem?: string
  fact: string
} {
  const characters = [...args.characters]
  const thrower = characters.find((c) => c.id === args.throwerId)
  const target = characters.find((c) => c.id === args.targetId)
  const label = args.objectName ?? "an improvised object"
  const fail = (problem: string) => ({
    characters,
    hit: false,
    critical: false,
    attackTotal: 0,
    armorClass: 10,
    taken: 0,
    mode: "normal" as const,
    problem,
    fact: problem,
  })
  if (!thrower || !target || isDead(target)) return fail("The thrower or target is no longer here.")

  const gap = feetBetween(thrower, target)
  const band = gap !== undefined ? attackReach({ distance: gap, range: IMPROVISED_RANGE }) : "normal"
  if (band === "out") return fail(`${target.name} is beyond the 60-foot long range of ${label}.`)

  const mode = band === "long" ? "disadvantage" : "normal"
  const dice = mode === "disadvantage" ? [args.d20(), args.d20()] : [args.d20()]
  const natural = mode === "disadvantage" ? Math.min(...dice) : dice[0]
  const stat = args.ability ?? "dex"
  const mod = abilityMod(thrower, stat)
  const pb = hasTavernBrawler(thrower) ? proficiencyBonus(thrower) : 0
  const bonus = mod + pb
  const attackTotal = natural + bonus
  const armorClass = combatStatsOf(target)?.armorClass ?? 10
  const critical = natural === 20
  const hit = critical || (natural !== 1 && attackTotal >= armorClass)

  if (!hit) {
    return {
      characters,
      hit: false,
      critical: false,
      attackTotal,
      armorClass,
      taken: 0,
      mode,
      fact: `${thrower.name} throws ${label} at ${target.name} (${attackTotal} against AC ${armorClass}) and misses.`,
    }
  }

  const dmgType: DamageTypeId = args.damageType ?? "bludgeoning"
  const rolledDice = critical ? [args.roll(4), args.roll(4)] : [args.roll(4)]
  const raw = Math.max(0, rolledDice.reduce((s, d) => s + d, 0) + mod)
  const taken = damageTaken({ parts: [{ type: dmgType, dice: rolledDice, sides: 4, bonus: mod, total: raw }], total: raw }, defensesOf(target))
  const hurt = taken > 0 ? afterHarm(withDamage(target, taken, { critical, rules: args.rules, types: [dmgType] }).character) : target

  return {
    characters: characters.map((c) => (c.id === target.id ? hurt : c)),
    hit: true,
    critical,
    attackTotal,
    armorClass,
    taken,
    mode,
    fact: `${thrower.name} throws ${label} at ${target.name} (${attackTotal} against AC ${armorClass}${critical ? ", Critical Hit" : ""}) for ${taken} ${dmgType} damage.`,
  }
}

export type FlaskKind = "acid" | "alchemists-fire" | "holy-water" | "oil"

/**
 * Throw an SRD 5.2.1 adventuring flask (Acid, Alchemist's Fire, Holy Water, Oil) at a target within 20 ft.
 * Target makes a DEX save (DC 8 + DEX mod + PB).
 */
export function throwFlask<T extends Thrower>(args: {
  characters: readonly T[]
  throwerId: string
  targetId: string
  flask: FlaskKind
  d20: () => number
  roll: (sides: number) => number
  floor?: Floor
  hazards?: Partial<HazardRuntimeState>
  encounterId?: string
  rules?: DeathRules
}): {
  characters: T[]
  saved?: boolean
  dc: number
  taken: number
  ignited?: boolean
  oiled?: boolean
  hazards?: HazardRuntimeState
  problem?: string
  fact: string
} {
  let characters = [...args.characters]
  const thrower = characters.find((c) => c.id === args.throwerId)
  const target = characters.find((c) => c.id === args.targetId)
  const fail = (problem: string) => ({ characters, dc: 8, taken: 0, problem, fact: problem })
  if (!thrower || !target || isDead(target)) return fail("The thrower or target is no longer here.")

  const gap = feetBetween(thrower, target)
  if (gap !== undefined && gap > FLASK_RANGE + 0.5) {
    return fail(`${target.name} is ${Math.round(gap)} feet away, beyond the ${FLASK_RANGE}-foot range to throw a flask.`)
  }

  const dc = 8 + abilityMod(thrower, "dex") + proficiencyBonus(thrower)
  const save = rollSave({ target, ability: "dex", dc, d20: args.d20, roll: args.roll, characters, magical: false })
  const flaskLabel =
    args.flask === "alchemists-fire"
      ? "Alchemist's Fire"
      : args.flask === "holy-water"
        ? "Holy Water"
        : args.flask === "acid"
          ? "Acid"
          : "Oil"

  if (save.success) {
    return {
      characters,
      saved: true,
      dc,
      taken: 0,
      fact: `${thrower.name} throws ${flaskLabel} at ${target.name}. ${target.name} succeeds on the DC ${dc} Dexterity save (${save.total}) and avoids it.`,
    }
  }

  let updated = target
  let taken = 0
  let ignited = false
  let oiled = false

  if (args.flask === "acid") {
    const rolled = rollDamage([{ dice: "2d6", type: "acid" }], args.roll)
    taken = damageTaken(rolled, defensesOf(updated))
    if (taken > 0) updated = afterHarm(withDamage(updated, taken, { rules: args.rules, types: ["acid"] }).character)
  } else if (args.flask === "alchemists-fire") {
    const rolled = rollDamage([{ dice: "1d4", type: "fire" }], args.roll)
    const oil = consumeOilBonus(updated)
    updated = oil.character
    const totalRaw = rolled.total + oil.bonus
    taken = damageTaken({ parts: [{ type: "fire", dice: rolled.parts[0]?.dice ?? [], sides: 4, bonus: oil.bonus, total: totalRaw }], total: totalRaw }, defensesOf(updated))
    if (taken > 0) updated = afterHarm(withDamage(updated, taken, { rules: args.rules, types: ["fire"] }).character)
    const lit = ignite(updated, thrower.id, args.floor)
    updated = lit.character
    ignited = lit.ignited
  } else if (args.flask === "holy-water") {
    const cType = creatureTypeOf(updated)
    if (cType === "fiend" || cType === "undead") {
      const rolled = rollDamage([{ dice: "2d8", type: "radiant" }], args.roll)
      taken = damageTaken(rolled, defensesOf(updated))
      if (taken > 0) updated = afterHarm(withDamage(updated, taken, { rules: args.rules, types: ["radiant"] }).character)
    } else {
      return {
        characters,
        saved: false,
        dc,
        taken: 0,
        fact: `${thrower.name} splashes ${flaskLabel} onto ${target.name}, but it harms only Fiends and Undead.`,
      }
    }
  } else if (args.flask === "oil") {
    const rest = (updated.turnEffects ?? []).filter((effect) => effect.id !== OILED_ID)
    updated = { ...updated, turnEffects: [...rest, { id: OILED_ID, by: thrower.id, turns: 2 }] }
    oiled = true
  }

  characters = characters.map((c) => (c.id === target.id ? updated : c))
  const effectWords =
    args.flask === "oil"
      ? "is covered in Oil (+5 Fire damage on the next Fire hit)"
      : args.flask === "alchemists-fire"
        ? `takes ${taken} Fire damage${ignited ? " and starts Burning" : ""}`
        : `takes ${taken} ${args.flask === "acid" ? "Acid" : "Radiant"} damage`

  let nextHazards: HazardRuntimeState | undefined
  const reactionFacts: string[] = []
  if (args.hazards && updated.position) {
    const splash = { kind: "circle" as const, x: updated.position.x, y: updated.position.y, radius: 5 }
    if (args.flask === "oil") {
      const spilled = addSurface({
        encounterId: args.encounterId,
        kind: "oil",
        shape: splash,
        label: "spilled flask of oil",
        source: "flask",
        dc,
        by: thrower.id,
        characters,
        floor: args.floor,
        state: args.hazards,
        d20: args.d20,
        roll: args.roll,
        rules: args.rules,
      })
      characters = spilled.characters
      nextHazards = spilled.state
      reactionFacts.push(...spilled.facts)
    } else if (args.flask === "alchemists-fire") {
      const reacted = triggerSurfaceReaction({
        encounterId: args.encounterId,
        element: "fire",
        area: splash,
        dc,
        by: thrower.id,
        characters,
        floor: args.floor,
        state: args.hazards,
        d20: args.d20,
        roll: args.roll,
        rules: args.rules,
      })
      characters = reacted.characters
      nextHazards = reacted.state
      reactionFacts.push(...reacted.facts)
    } else if (args.flask === "acid") {
      const spilled = addSurface({
        encounterId: args.encounterId,
        kind: "acid",
        shape: splash,
        label: "splashed acid pool",
        source: "flask",
        roundsLeft: 2,
        dc,
        by: thrower.id,
        characters,
        floor: args.floor,
        state: args.hazards,
        d20: args.d20,
        roll: args.roll,
        rules: args.rules,
      })
      characters = spilled.characters
      nextHazards = spilled.state
      reactionFacts.push(...spilled.facts)
    }
  }

  const baseFact = `${thrower.name} throws ${flaskLabel} at ${target.name}. ${target.name} fails the DC ${dc} Dexterity save (${save.total}) and ${effectWords}.`
  return {
    characters,
    saved: false,
    dc,
    taken,
    ...(ignited ? { ignited: true } : {}),
    ...(oiled ? { oiled: true } : {}),
    ...(nextHazards ? { hazards: nextHazards } : {}),
    fact: reactionFacts.length ? `${baseFact} ${reactionFacts.join(" ")}` : baseFact,
  }
}

/**
 * Throw a potion from the thrower's sheet (e.g. Potion of Healing) up to 20 feet onto a target.
 * Spends 1 potion and splashes its healing/cure effect onto the target (bringing a 0-HP ally back up!).
 */
export function throwPotion<T extends Thrower>(args: {
  characters: readonly T[]
  throwerId: string
  targetId: string
  itemId: string
  variant?: string
  roll: (sides: number) => number
}): { characters: T[]; healed: number; spent: boolean; problem?: string; fact: string } {
  const characters = [...args.characters]
  const thrower = characters.find((c) => c.id === args.throwerId)
  const target = characters.find((c) => c.id === args.targetId)
  const fail = (problem: string) => ({ characters, healed: 0, spent: false, problem, fact: problem })
  if (!thrower?.sheet || !target || isDead(target)) return fail("The thrower or target is no longer here.")

  const gap = feetBetween(thrower, target)
  if (gap !== undefined && gap > FLASK_RANGE + 0.5) {
    return fail(`${target.name} is ${Math.round(gap)} feet away, beyond the ${FLASK_RANGE}-foot range to throw a potion.`)
  }

  const index = (thrower.sheet.items ?? []).findIndex(
    (entry) => entry.id === args.itemId && (args.variant === undefined || entry.variant === args.variant)
  )
  if (index < 0) return fail(`${thrower.name} does not have that potion to throw.`)
  const owned = (thrower.sheet.items ?? [])[index]
  if (!itemOf(owned)) return fail("That potion is not recognized.")

  const name = itemName(owned)
  const effect = potionEffect(owned)
  const spentThrower: T = { ...thrower, sheet: withOneUsed(thrower.sheet, index) }
  let after: T = target.id === thrower.id ? spentThrower : target
  let healed = 0
  let fact: string

  if (effect.kind === "healing") {
    const rolled = rollDamage([{ dice: effect.dice, type: "force" }], args.roll)
    const before = hitPointsOf(after)?.current ?? 0
    after = withHealing(after, rolled.total)
    healed = (hitPointsOf(after)?.current ?? before) - before
    fact = `${thrower.name} throws ${name} at ${target.name}; it shatters in a healing splash and ${target.name} regains ${healed} Hit Points.`
  } else if (effect.kind === "cure") {
    const cleared: string[] = []
    for (const cond of effect.conditions) {
      const res = withoutCondition(after, cond)
      if (res.ended) {
        after = res.character
        cleared.push(cond)
      }
    }
    fact = `${thrower.name} throws ${name} at ${target.name}, splashing them${cleared.length ? ` and ending ${cleared.join(", ")}` : ""}.`
  } else {
    fact = `${thrower.name} throws ${name} at ${target.name}, shattering it on impact.`
  }

  const updated = characters.map((c) => {
    if (c.id === target.id) return after
    if (c.id === thrower.id) return spentThrower
    return c
  })
  return { characters: updated, healed, spent: true, fact }
}

/**
 * Maximum distance in feet a thrower can hurl a Grappled creature of size `victimSize`:
 * - Must be smaller than the thrower, OR Small/Tiny if thrower has Strength >= 16.
 * - Distance: 10 + 5 × max(0, STR mod − 1) feet (capped at 20 feet).
 */
export function creatureThrowRange(thrower: Roller, victim: Roller): number {
  const throwerRank = SIZES.indexOf(sizeOf(thrower))
  const victimRank = SIZES.indexOf(sizeOf(victim))
  const strMod = abilityMod(thrower, "str")
  const canLift = victimRank < throwerRank || (victimRank <= 1 && strMod >= 3)
  if (!canLift) return 0
  return Math.min(20, 10 + 5 * Math.max(0, strMod - 1))
}

/**
 * Throw a Grappled creature to a target point (or at another creature), ending the Grapple,
 * dealing 1d4 + STR mod Bludgeoning impact damage and knocking the thrown creature Prone,
 * optionally hitting a second creature (DC 8 + STR mod + PB DEX save or same impact damage),
 * and triggering water / cliff-drop consequences via `shoveConsequences`.
 */
export function throwCreature<T extends Thrower>(args: {
  characters: readonly T[]
  throwerId: string
  victimId: string
  to?: Point
  impactTargetId?: string
  floor?: Floor
  d20: () => number
  roll: (sides: number) => number
  rules?: DeathRules
}): {
  characters: T[]
  thrown: boolean
  feet: number
  victimDamage: number
  impactDamage: number
  problem?: string
  facts: string[]
} {
  let characters = [...args.characters]
  const find = (id: string) => characters.find((c) => c.id === id) as T | undefined
  const put = (after: T) => {
    characters = characters.map((c) => (c.id === after.id ? after : c))
  }
  const thrower = find(args.throwerId)
  const victim = find(args.victimId)
  const fail = (problem: string) => ({ characters, thrown: false, feet: 0, victimDamage: 0, impactDamage: 0, problem, facts: [problem] })
  if (!thrower || !victim || isDead(victim)) return fail("The thrower or creature is no longer here.")

  const isGrappledByThrower = (victim.conditions ?? []).some((entry) => entry.id === "grappled" && (!entry.source || entry.source === thrower.id))
  if (!isGrappledByThrower) return fail(`${thrower.name} must have ${victim.name} Grappled to throw them.`)

  const maxRange = creatureThrowRange(thrower, victim)
  if (maxRange <= 0) return fail(`${victim.name} is too large for ${thrower.name} to throw.`)

  const impactTarget = args.impactTargetId ? find(args.impactTargetId) : undefined
  const origin = victim.position ?? thrower.position ?? { x: 0, y: 0 }
  const desired = args.to ?? impactTarget?.position ?? { x: origin.x + maxRange, y: origin.y }
  const gap = between(origin, desired)
  if (gap > maxRange + 0.5 && !args.to) {
    return fail(`${impactTarget?.name ?? "That target"} is beyond ${thrower.name}'s ${maxRange}-foot throwing range.`)
  }

  const clamped = moveToward(origin, desired, Math.min(gap || maxRange, maxRange), 0)
  const landing = args.floor && solidAt(args.floor.solids, clamped.at)
    ? shovedTo(args.floor, characters, origin, { x: origin.x - (desired.x - origin.x), y: origin.y - (desired.y - origin.y) }, clamped.used)
    : clamped.at
  const feet = Math.round(between(origin, landing))

  // Release Grapple and move victim to landing point.
  let thrownVictim = withoutCondition(victim, "grappled").character
  thrownVictim = { ...thrownVictim, position: landing }

  // Impact damage to thrown creature: 1d4 + STR mod Bludgeoning + Prone.
  const strMod = abilityMod(thrower, "str")
  const die = args.roll(4)
  const raw = Math.max(1, die + strMod)
  const victimDamage = damageTaken({ parts: [{ type: "bludgeoning", dice: [die], sides: 4, bonus: strMod, total: raw }], total: raw }, defensesOf(thrownVictim))
  if (victimDamage > 0) {
    thrownVictim = afterHarm(withDamage(thrownVictim, victimDamage, { rules: args.rules, types: ["bludgeoning"] }).character)
  }
  const proned = withCondition(thrownVictim, { id: "prone", span: "turn" }, { present: characters })
  thrownVictim = proned.character
  put(thrownVictim)

  const facts: string[] = [
    `${thrower.name} hurls ${victim.name} ${feet} feet${impactTarget ? ` at ${impactTarget.name}` : ""}! ${victim.name} takes ${victimDamage} Bludgeoning damage on impact and lands Prone.`,
  ]

  // Optional impact against a second creature (DC 8 + STR mod + PB DEX save or take same impact damage).
  let impactDamage = 0
  if (impactTarget && !isDead(impactTarget) && impactTarget.id !== victim.id) {
    const dc = 8 + strMod + proficiencyBonus(thrower)
    const save = rollSave({ target: impactTarget, ability: "dex", dc, d20: args.d20, roll: args.roll, characters, magical: false })
    if (!save.success) {
      impactDamage = damageTaken({ parts: [{ type: "bludgeoning", dice: [die], sides: 4, bonus: strMod, total: raw }], total: raw }, defensesOf(impactTarget))
      if (impactDamage > 0) {
        put(afterHarm(withDamage(impactTarget, impactDamage, { rules: args.rules, types: ["bludgeoning"] }).character))
      }
      facts.push(`${impactTarget.name} fails the DC ${dc} Dexterity save (${save.total}) and takes ${impactDamage} Bludgeoning damage from the collision.`)
    } else {
      facts.push(`${impactTarget.name} succeeds on the DC ${dc} Dexterity save (${save.total}) and dodges ${victim.name}.`)
    }
  }

  // Trigger water / edge-drop consequences at the landing point!
  if (args.floor && (args.floor.drops?.length || args.floor.water?.length)) {
    const consequence = shoveConsequences({
      characters,
      targetId: victim.id,
      from: origin,
      to: landing,
      floor: args.floor,
      roll: args.roll,
      d20: args.d20,
      rules: args.rules,
    })
    characters = consequence.characters
    facts.push(...consequence.facts)
  }

  return { characters, thrown: true, feet, victimDamage, impactDamage, facts }
}
