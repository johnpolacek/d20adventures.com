import { isDead, isDown } from "../utils/turn-actors"
import { damageTaken, defensesOf } from "./attack"
import { type Check, checkBonus, type CheckResult, resolveCheck, type Roller } from "./check"
import { type Afflicted, withCondition } from "./conditions"
import { afterHarm, type DeathRules, withDamage } from "./death"
import { extinguish, isBurning } from "./environmental-hazards"
import { hasFeature } from "./feature-rules"
import { classLevelOf } from "./multiclass"
import type { ConditionChange, Harm } from "./harm"
import { itemBlocksFallDamage } from "./item-effects"
import { type Ask, canReact, featherFallReactions, type ReactionTaken, withReaction } from "./reactions"
import type { Lighting } from "./sight"
import { dropAt, type Floor, inWater, type Point, swimsFree } from "./space"
import type { SpellEffect, TurnEffect } from "./turn-effect"

// What one who goes into the water can do next. One who is down can do nothing.
const inRiver = (who: Parameters<typeof isDown>[0] & { name: string }) =>
  isDown(who)
    ? `${who.name} is in the river, down, and cannot swim. Whether they reach the bank or the boat is up to the others.`
    : `${who.name} is in the river and must spend their next turn swimming to the bank or climbing back aboard — they cannot cast spells or attack while in the water.`

/**
 * SRD 5.2.1 Falling [Hazard] (p. 182) and Shove edge/water consequences:
 * - A creature that falls takes 1d6 Bludgeoning damage per 10 feet fallen, to a maximum of 20d6.
 * - On landing, the creature has the Prone condition unless it avoids taking any damage from the fall.
 * - Falling into water: the creature may use its Reaction to make a DC 15 Strength (Athletics) or
 *   Dexterity (Acrobatics) check to hit head or feet first, halving falling damage on a success.
 *   Entering water also extinguishes Burning.
 * - Ring of Feather Falling (`itemBlocksFallDamage`), Feather Fall (`featherFallReactions`), and
 *   Monk Slow Fall (level 4+, Reaction to reduce falling damage by 5 × Monk level) all reduce or negate fall damage.
 */

export const MAX_FALL_DICE = 20
export const WATER_DIVE_DC = 15

export type Faller = Afflicted &
  Roller & {
    id: string
    name: string
    type: string
    position?: Point
    turnEffects?: readonly TurnEffect[]
    spellEffects?: readonly SpellEffect[]
    temporaryHitPoints?: number
    deathSaves?: { successes: number; failures: number }
    stable?: true
  }

export type FallResult<T extends Faller = Faller> = {
  characters: T[]
  feet: number
  dice: number[]
  rawDamage: number
  taken: number
  proned: boolean
  preventedBy?: "ring-of-feather-falling" | "feather-fall" | "slow-fall" | "immunity"
  extinguishedBurning?: boolean
  waterDive?: { check: Check; result: CheckResult; halved: boolean }
  slowFallReduced?: number
  reactions: ReactionTaken[]
  fact: string
}

/** Number of d6 rolled for a fall of `feet` (1d6 per 10 feet, max 20d6). */
export const fallingDiceCount = (feet: number): number => Math.min(MAX_FALL_DICE, Math.floor(Math.max(0, feet) / 10))

/** Maximum falling damage Monk's Slow Fall (level 4+) reduces as a Reaction: 5 × Monk level. */
export function slowFallReduction(character: Pick<Faller, "sheet">): number {
  if (!character.sheet || !hasFeature(character, "monk-slow-fall")) return 0
  return 5 * classLevelOf(character.sheet, "monk")
}

const ATHLETICS: Check = { kind: "skill", skill: "athletics" }
const ACROBATICS: Check = { kind: "skill", skill: "acrobatics" }

/**
 * Resolve an SRD 5.2.1 fall for `fallingId` falling `feet` feet.
 * Handles Ring of Feather Falling, Feather Fall spell reaction, Bludgeoning defenses,
 * water-dive DC 15 Athletics/Acrobatics Reaction (halving damage), Monk Slow Fall Reaction,
 * Burning extinguishment in water, and Prone on landing whenever damage > 0.
 */
export function resolveFall<T extends Faller>(args: {
  characters: readonly T[]
  fallingId: string
  feet: number
  intoWater?: boolean
  floor?: Floor
  roll: (sides: number) => number
  d20?: () => number
  rules?: DeathRules
  ask?: Ask
  lighting?: Lighting
  label?: string
  /** The fall is the faller's own move: they lie Prone until their next turn. */
  ownTurn?: true
}): FallResult<T> {
  let characters = [...args.characters]
  const find = (id: string) => characters.find((character) => character.id === id)
  const put = (after: T) => {
    characters = characters.map((character) => (character.id === after.id ? after : character))
  }
  const target = find(args.fallingId)
  const feet = Math.max(0, Math.floor(args.feet))
  if (!target || isDead(target)) {
    return { characters, feet, dice: [], rawDamage: 0, taken: 0, proned: false, reactions: [], fact: "" }
  }

  const intoWater = Boolean(args.intoWater) || Boolean(args.floor?.water && target.position && inWater(args.floor.water, target.position))
  const reactions: ReactionTaken[] = []
  let current: T = target
  let extinguishedBurning = false

  // Water always extinguishes Burning when the creature splashes down.
  const maybeExtinguishInWater = () => {
    if (intoWater && isBurning(current)) {
      const out = extinguish(current, "water")
      if (out.extinguished) {
        current = out.character
        put(current)
        extinguishedBurning = true
      }
    }
  }

  // 1. Ring of Feather Falling: passive zero falling damage, lands on feet.
  if (itemBlocksFallDamage(current.sheet)) {
    maybeExtinguishInWater()
    return {
      characters,
      feet,
      dice: [],
      rawDamage: 0,
      taken: 0,
      proned: false,
      preventedBy: "ring-of-feather-falling",
      ...(extinguishedBurning ? { extinguishedBurning: true } : {}),
      reactions,
      fact: `${current.name} falls ${feet} feet${intoWater ? " into water" : ""}, but their Ring of Feather Falling slows their descent so they land safely with no damage.${extinguishedBurning ? " The water extinguishes the flames." : ""}`,
    }
  }

  // 2. Feather Fall spell reaction (any caster within 60 ft who can see them).
  if (args.ask && feet >= 10) {
    const feathered = featherFallReactions({
      characters: characters as unknown as Parameters<typeof featherFallReactions>[0]["characters"],
      fallingIds: [current.id],
      ask: args.ask,
      lighting: args.lighting,
    })
    if (feathered.saved.has(current.id)) {
      characters = feathered.characters as unknown as T[]
      current = find(current.id) as T
      reactions.push(...feathered.reactions)
      maybeExtinguishInWater()
      return {
        characters,
        feet,
        dice: [],
        rawDamage: 0,
        taken: 0,
        proned: false,
        preventedBy: "feather-fall",
        ...(extinguishedBurning ? { extinguishedBurning: true } : {}),
        reactions,
        fact: `${current.name} falls ${feet} feet${intoWater ? " into water" : ""}, slowed gently by Feather Fall, and lands safely with no damage.${extinguishedBurning ? " The water extinguishes the flames." : ""}`,
      }
    }
  }

  const count = fallingDiceCount(feet)
  if (count === 0) {
    maybeExtinguishInWater()
    return {
      characters,
      feet,
      dice: [],
      rawDamage: 0,
      taken: 0,
      proned: false,
      ...(extinguishedBurning ? { extinguishedBurning: true } : {}),
      reactions,
      fact: `${current.name} drops ${feet} feet${intoWater ? " into water" : ""} and lands safely with no falling damage.${extinguishedBurning ? " The water extinguishes the flames." : ""}`,
    }
  }

  // 3. Roll Nd6 Bludgeoning damage and apply damage defenses.
  const dice = Array.from({ length: count }, () => args.roll(6))
  const rawDamage = dice.reduce((sum, die) => sum + die, 0)
  const defenses = defensesOf(current)
  let taken = damageTaken({ parts: [{ type: "bludgeoning", dice, sides: 6, bonus: 0, total: rawDamage }], total: rawDamage }, defenses)

  let preventedBy: FallResult["preventedBy"] = taken === 0 ? "immunity" : undefined
  let slowFallReduced: number | undefined
  let waterDive: FallResult["waterDive"]

  // 4. Monk Slow Fall (level 4+): Reaction reduces falling damage by 5 × Monk level.
  // Evaluated before water-dive when Monk Slow Fall would save more damage (or when not falling into water).
  const slowMax = taken > 0 && canReact(current) ? slowFallReduction(current) : 0
  const preferSlowFall = slowMax > 0 && (!intoWater || slowMax >= Math.ceil(taken / 2))
  if (preferSlowFall) {
    const prompt = `${current.name} is about to take ${taken} falling damage from a ${feet}-foot fall. Use Slow Fall (Reaction) to reduce it by up to ${slowMax}?`
    const agreed = args.ask ? args.ask({ id: "slow-fall", to: current.id, from: current.id, matters: true }, prompt) : true
    if (agreed) {
      const cut = Math.min(taken, slowMax)
      taken -= cut
      slowFallReduced = cut
      current = withReaction(current)
      put(current)
      if (taken === 0) preventedBy = "slow-fall"
      reactions.push({
        by: current.id,
        id: "slow-fall",
        name: "Slow Fall",
        text: `${current.name} uses Slow Fall (Reaction), reducing the falling damage by ${cut}${taken === 0 ? " to 0" : ` to ${taken}`}.`,
      })
    }
  }

  // 5. Falling into water: optional Reaction for DC 15 Athletics or Acrobatics check to halve falling damage.
  if (intoWater && taken > 0 && canReact(current)) {
    const athBonus = checkBonus(current, ATHLETICS)
    const acrBonus = checkBonus(current, ACROBATICS)
    const chosen = athBonus >= acrBonus ? ATHLETICS : ACROBATICS
    const bonus = Math.max(athBonus, acrBonus)
    const skillName = chosen.kind === "skill" && chosen.skill === "athletics" ? "Athletics" : "Acrobatics"
    const prompt = `${current.name} is falling ${feet} feet into water (${taken} damage). Use Reaction for a DC ${WATER_DIVE_DC} ${skillName} check to halve the damage?`
    const agreed = args.ask ? args.ask({ id: "water-dive", to: current.id, from: current.id, matters: true }, prompt) : true
    if (agreed) {
      current = withReaction(current)
      put(current)
      const die = args.d20 ? args.d20() : args.roll(20)
      const result = resolveCheck({ dice: [die], bonus, dc: WATER_DIVE_DC })
      const halved = result.success
      if (halved) taken = Math.floor(taken / 2)
      waterDive = { check: chosen, result, halved }
      reactions.push({
        by: current.id,
        id: "water-dive",
        name: "Dive into Water",
        text: `${current.name} uses their Reaction to dive into the water (${skillName} ${result.total} against DC ${WATER_DIVE_DC})${halved ? `, halving the falling damage to ${taken}` : ", failing to break the impact"}.`,
      })
    }
  }

  maybeExtinguishInWater()

  // 6. Apply damage & Prone condition (SRD: lands Prone unless avoiding all falling damage).
  let proned = false
  if (taken > 0) {
    current = afterHarm(withDamage(current, taken, { rules: args.rules, types: ["bludgeoning"] }).character)
    const given = withCondition(current, { id: "prone", span: "turn" }, { ...(args.ownTurn ? { acted: true } : {}), present: characters })
    current = given.character
    proned = given.given
    put(current)
  }

  const where = args.label ? ` off ${args.label}` : ""
  const notes: string[] = [
    `${current.name} falls ${feet} feet${where}${intoWater ? " into water" : ""} (${count}d6 = ${rawDamage}) and takes ${taken} Bludgeoning damage${proned ? ", landing Prone" : ""}`,
  ]
  if (slowFallReduced) notes.push(`reduced by ${slowFallReduced} via Slow Fall`)
  if (waterDive?.halved) notes.push("halved by diving into the water")
  if (extinguishedBurning) notes.push("extinguishing the flames")

  return {
    characters,
    feet,
    dice,
    rawDamage,
    taken,
    proned,
    ...(preventedBy ? { preventedBy } : {}),
    ...(extinguishedBurning ? { extinguishedBurning: true } : {}),
    ...(waterDive ? { waterDive } : {}),
    ...(slowFallReduced ? { slowFallReduced } : {}),
    reactions,
    fact: `${notes.join(", ")}.`,
  }
}

export type ShoveConsequenceResult<T extends Faller = Faller> = {
  characters: T[]
  fell?: FallResult<T>
  enteredWater: boolean
  extinguishedBurning: boolean
  harm: Harm[]
  conditions: ConditionChange[]
  reactions: ReactionTaken[]
  facts: string[]
}

/**
 * Evaluate environmental consequences when a creature is shoved (or pushed by forced movement) from `from` to `to`:
 * - Shoved onto a `floor.drops` edge (or explicit `dropFeet`): triggers `resolveFall` (falling damage + Prone + water dive / Slow Fall / Feather Fall).
 * - Shoved into `floor.water` (from dry land): extinguishes Burning and reports water/swimming consequence.
 */
export function shoveConsequences<T extends Faller>(args: {
  characters: readonly T[]
  targetId: string
  from: Point
  to: Point
  floor?: Floor
  dropFeet?: number
  roll: (sides: number) => number
  d20?: () => number
  rules?: DeathRules
  ask?: Ask
  lighting?: Lighting
}): ShoveConsequenceResult<T> {
  let characters = [...args.characters]
  const find = (id: string) => characters.find((character) => character.id === id)
  const target = find(args.targetId)
  if (!target || isDead(target)) {
    return { characters, enteredWater: false, extinguishedBurning: false, harm: [], conditions: [], reactions: [], facts: [] }
  }

  const drop = dropAt(args.floor?.drops, args.to)
  const dropFeet = drop?.feet ?? args.dropFeet ?? 0
  const wasInWater = Boolean(args.floor?.water && inWater(args.floor.water, args.from))
  const nowInWater = Boolean(drop?.water) || Boolean(args.floor?.water && inWater(args.floor.water, args.to))
  const enteredWater = nowInWater && !wasInWater

  const harm: Harm[] = []
  const conditions: ConditionChange[] = []
  const reactions: ReactionTaken[] = []
  const facts: string[] = []
  let extinguishedBurning = false

  if (dropFeet > 0) {
    const fell = resolveFall({
      characters,
      fallingId: args.targetId,
      feet: dropFeet,
      intoWater: nowInWater,
      floor: args.floor,
      roll: args.roll,
      d20: args.d20,
      rules: args.rules,
      ask: args.ask,
      lighting: args.lighting,
      ...(drop?.label ? { label: drop.label } : {}),
    })
    characters = fell.characters
    reactions.push(...fell.reactions)
    if (fell.taken > 0) {
      harm.push({
        target: args.targetId,
        kind: "damage",
        dice: fell.dice,
        sides: 6,
        bonus: 0,
        type: "bludgeoning",
        amount: fell.taken,
      })
    }
    if (fell.proned) conditions.push({ target: args.targetId, condition: "prone" })
    if (fell.extinguishedBurning) extinguishedBurning = true
    if (fell.fact) facts.push(fell.fact)
    if (enteredWater && args.floor?.waterRecovery) {
      facts.push(inRiver(target))
    }
    return { characters, fell, enteredWater, extinguishedBurning, harm, conditions, reactions, facts }
  }

  if (enteredWater) {
    let current = target
    if (isBurning(current)) {
      const out = extinguish(current, "water")
      if (out.extinguished) {
        current = out.character
        characters = characters.map((character) => (character.id === current.id ? current : character))
        extinguishedBurning = true
      }
    }
    const swims = swimsFree(current)
    facts.push(
      `${current.name} plunges into the water${swims ? "" : " (must swim at extra movement cost)"}${extinguishedBurning ? ", extinguishing the flames" : ""}.`
    )
    if (args.floor?.waterRecovery) {
      facts.push(inRiver(current))
    }
  }

  return { characters, enteredWater, extinguishedBurning, harm, conditions, reactions, facts }
}
