import { isDead } from "../utils/turn-actors"
import { damageTaken, defensesOf } from "./attack"
import { blockOf } from "./blocks"
import type { Roller } from "./check"
import { type Afflicted, exhaustionOf, withCondition, withoutCondition } from "./conditions"
import { afterHarm, type DeathRules, withDamage } from "./death"
import { deriveSheet } from "./derive"
import { itemBreathesUnderwater } from "./item-effects"
import { isActive } from "./items"
import { shapeOf } from "./shape"
import { type Floor, inWater, type Point } from "./space"
import type { SpellEffect, TurnEffect } from "./turn-effect"

/**
 * SRD 5.2.1 Environmental Hazards:
 * - Burning (p. 180): takes 1d4 Fire damage at the start of each turn. As an action, a creature can extinguish fire
 *   on itself by giving itself the Prone condition and rolling on the ground. Fire also goes out if doused,
 *   submerged (entering water), or suffocated.
 * - Suffocation (p. 189): a creature can hold its breath for 1 + Constitution modifier minutes (minimum 30 seconds = 5 rounds)
 *   before suffocation begins. When out of breath or choking, it gains 1 Exhaustion level at the end of each turn
 *   (dying at Exhaustion level 6). When it can breathe again, it removes all levels of Exhaustion gained from suffocating.
 */

export const BURNING_ID = "burning"
export const BREATH_PREFIX = "breath:"
export const SUFFOCATING_PREFIX = "suffocating:"

export type HazardBearer = Afflicted &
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

/** Whether a turn effect id belongs to a persistent environmental hazard (kept across round boundaries). */
export function isPersistentHazardEffect(id: string): boolean {
  return id === BURNING_ID || id === "oiled" || id.startsWith(BREATH_PREFIX) || id.startsWith(SUFFOCATING_PREFIX)
}

/** Human-readable label for a persistent hazard turn effect, or undefined. */
export function hazardEffectWord(id: string): string | undefined {
  if (id === BURNING_ID) return "Burning"
  if (id === "oiled") return "Covered in Oil"
  if (id.startsWith(BREATH_PREFIX)) {
    const rounds = Number(id.slice(BREATH_PREFIX.length))
    return Number.isFinite(rounds) ? `Holding Breath (${rounds} ${rounds === 1 ? "round" : "rounds"})` : "Holding Breath"
  }
  if (id.startsWith(SUFFOCATING_PREFIX)) {
    const levels = Number(id.slice(SUFFOCATING_PREFIX.length))
    return Number.isFinite(levels) && levels > 0 ? `Suffocating (+${levels} Exhaustion)` : "Suffocating"
  }
  return undefined
}

/** Whether the creature currently has the Burning hazard. */
export const isBurning = (character: { turnEffects?: readonly TurnEffect[] }): boolean =>
  Boolean(character.turnEffects?.some((effect) => effect.id === BURNING_ID))

/** Ignite a creature (SRD 5.2.1, Burning). Does nothing if already dead or submerged in water. */
export function ignite<T extends HazardBearer>(
  character: T,
  by = character.id,
  floor?: Floor
): { character: T; ignited: boolean; fact?: string } {
  if (isDead(character)) return { character, ignited: false }
  if (floor?.water && character.position && inWater(floor.water, character.position)) {
    return { character, ignited: false, fact: `${character.name} is submerged in water and does not catch fire.` }
  }
  const rest = (character.turnEffects ?? []).filter((effect) => effect.id !== BURNING_ID)
  const next: T = { ...character, turnEffects: [...rest, { id: BURNING_ID, by, turns: 2 }] }
  return { character: next, ignited: true, fact: `${character.name} is now Burning (1d4 Fire damage at the start of each turn).` }
}

/**
 * Extinguish fire on a creature (SRD 5.2.1, Burning):
 * - `"action"`: creature spends its Action to drop Prone and roll on the ground.
 * - `"water"` / `"doused"` / `"suffocated"`: fire goes out without knocking the creature Prone.
 */
export function extinguish<T extends HazardBearer>(
  character: T,
  reason: "action" | "water" | "doused" | "suffocated" = "action"
): { character: T; extinguished: boolean; proned?: boolean; fact?: string } {
  if (!isBurning(character)) return { character, extinguished: false }
  const turnEffects = (character.turnEffects ?? []).filter((effect) => effect.id !== BURNING_ID)
  let next: T = { ...character, ...(turnEffects.length ? { turnEffects } : { turnEffects: [] }) }
  let proned = false
  if (reason === "action") {
    const given = withCondition(next, { id: "prone", span: "turn" }, { acted: true })
    next = given.character
    proned = given.given
  }
  const how =
    reason === "action"
      ? proned
        ? "drops Prone and rolls on the ground to extinguish the flames"
        : "rolls on the ground to extinguish the flames"
      : reason === "water"
        ? "is submerged in water, extinguishing the flames"
        : reason === "doused"
          ? "is doused, extinguishing the flames"
          : "loses oxygen, suffocating the flames"
  return { character: next, extinguished: true, ...(proned ? { proned: true } : {}), fact: `${character.name} ${how}.` }
}

/**
 * Burning tick at the start of a creature's turn (SRD 5.2.1, p. 180):
 * - If standing in water (`floor.water`), automatically extinguishes with no damage.
 * - Otherwise deals 1d4 Fire damage (subject to Fire Resistance, Immunity, Vulnerability, and Death rules).
 */
export function burningAtTurnStart<T extends HazardBearer>(args: {
  character: T
  roll: (sides: number) => number
  floor?: Floor
  rules?: DeathRules
}): { character: T; damaged: boolean; extinguished?: boolean; rolled?: number; taken?: number; fact?: string } {
  const { character, roll, floor, rules } = args
  if (!isBurning(character) || isDead(character)) return { character, damaged: false }
  if (floor?.water && character.position && inWater(floor.water, character.position)) {
    const out = extinguish(character, "water")
    return { character: out.character, damaged: false, extinguished: true, ...(out.fact ? { fact: out.fact } : {}) }
  }
  const rolled = roll(4)
  const defenses = defensesOf(character)
  const taken = damageTaken({ parts: [{ type: "fire", dice: [rolled], sides: 4, bonus: 0, total: rolled }], total: rolled }, defenses)
  const hurt = taken > 0 ? afterHarm(withDamage(character, taken, { rules, types: ["fire"] }).character) : character
  const note =
    taken === 0
      ? `${character.name} is Burning, but is immune to the ${rolled} Fire damage.`
      : `${character.name} is Burning and takes ${taken} Fire damage${taken !== rolled ? ` (rolled ${rolled})` : ""}.`
  return { character: hurt, damaged: taken > 0, rolled, taken, fact: note }
}

/** Constitution modifier of a hero, shapeshifted Druid, or NPC stat block. */
export function constitutionModifierOf(character: Roller): number {
  const shape = shapeOf(character)
  if (shape) return shape.abilities.con.mod
  if (character.sheet) return deriveSheet(character.sheet).abilityModifiers.con
  if (character.type === "npc") return blockOf(character)?.abilities.con.mod ?? 0
  return 0
}

/**
 * How many 6-second combat rounds a creature can hold its breath before suffocation begins (SRD 5.2.1, p. 189):
 * `1 + Constitution modifier` minutes, minimum 30 seconds (5 rounds).
 */
export function breathHoldRounds(character: Roller): number {
  const minutes = 1 + constitutionModifierOf(character)
  return Math.max(5, minutes * 10)
}

/** Whether a creature can breathe underwater (Water Breathing spell, Amphibious/Water Breathing trait, or magic item). */
export function canBreatheUnderwater(character: Pick<HazardBearer, "sheet" | "type" | "statBlock" | "spellEffects">): boolean {
  if (character.spellEffects?.some((effect) => effect.spell === "water-breathing")) return true
  if (itemBreathesUnderwater(character.sheet)) return true
  if (character.sheet?.items?.some((entry) => (entry.id === "cap-of-water-breathing" || entry.id === "cloak-of-the-manta-ray") && isActive(character.sheet!, entry))) {
    return true
  }
  const shape = shapeOf(character)
  const block = shape ?? (character.type === "npc" ? blockOf(character) : undefined)
  if (block?.traits?.some((trait) => /^(amphibious|water breathing)$/i.test(trait.name.trim()))) return true
  return false
}

export type BreathState =
  | { status: "holding"; roundsLeft: number }
  | { status: "suffocating"; exhaustionGained: number }

/** Read a creature's current breath/suffocation state from its turn effects. */
export function breathState(character: { turnEffects?: readonly TurnEffect[] }): BreathState | undefined {
  for (const effect of character.turnEffects ?? []) {
    if (effect.id.startsWith(SUFFOCATING_PREFIX)) {
      const levels = Number(effect.id.slice(SUFFOCATING_PREFIX.length))
      return { status: "suffocating", exhaustionGained: Number.isFinite(levels) ? levels : 0 }
    }
    if (effect.id.startsWith(BREATH_PREFIX)) {
      const rounds = Number(effect.id.slice(BREATH_PREFIX.length))
      return { status: "holding", roundsLeft: Number.isFinite(rounds) ? rounds : 0 }
    }
  }
  return undefined
}

const withoutBreathEffects = (effects: readonly TurnEffect[] | undefined): TurnEffect[] =>
  (effects ?? []).filter((effect) => !effect.id.startsWith(BREATH_PREFIX) && !effect.id.startsWith(SUFFOCATING_PREFIX))

/** Begin holding breath (defaults to SRD `breathHoldRounds(character)`). */
export function startHoldingBreath<T extends HazardBearer>(
  character: T,
  rounds = breathHoldRounds(character)
): { character: T; rounds: number; fact: string } {
  const count = Math.max(1, Math.floor(rounds))
  const next: T = {
    ...character,
    turnEffects: [...withoutBreathEffects(character.turnEffects), { id: `${BREATH_PREFIX}${count}`, by: character.id, turns: 2 }],
  }
  return {
    character: next,
    rounds: count,
    fact: `${character.name} holds their breath (up to ${count} rounds).`,
  }
}

/** Immediately enter suffocation (e.g., choking or caught without holding breath). */
export function startSuffocating<T extends HazardBearer>(character: T): { character: T; fact: string } {
  const existing = breathState(character)
  const prior = existing?.status === "suffocating" ? existing.exhaustionGained : 0
  const next: T = {
    ...character,
    turnEffects: [...withoutBreathEffects(character.turnEffects), { id: `${SUFFOCATING_PREFIX}${prior}`, by: character.id, turns: 2 }],
  }
  return { character: next, fact: `${character.name} is out of breath and begins suffocating.` }
}

/**
 * Suffocation tick at the end of a creature's turn (SRD 5.2.1, p. 189):
 * - If underwater and able to breathe underwater, clears any breath/suffocation state.
 * - While holding breath: counts down remaining rounds; once it hits 0, enters suffocation.
 * - While suffocating (or `choking: true`): gains 1 Exhaustion level at the end of each turn. Reaching Exhaustion 6 kills the creature.
 */
export function suffocationAtTurnEnd<T extends HazardBearer>(args: {
  character: T
  underwater?: boolean
  choking?: boolean
}): { character: T; exhaustionGained?: boolean; exhaustionLevel?: number; died?: boolean; fact?: string } {
  let current = args.character
  if (isDead(current)) return { character: current }

  if (args.underwater && !args.choking && canBreatheUnderwater(current)) {
    const recovered = resumeBreathing(current)
    return { character: recovered.character, ...(recovered.fact ? { fact: recovered.fact } : {}) }
  }

  let state = breathState(current)
  if (args.choking && state?.status !== "suffocating") {
    state = { status: "suffocating", exhaustionGained: 0 }
  } else if (args.underwater && !state) {
    // Automatically starts holding breath on first turn submerged.
    const started = startHoldingBreath(current)
    current = started.character
    state = { status: "holding", roundsLeft: started.rounds }
  }
  if (!state) return { character: current }

  if (state.status === "holding") {
    const left = state.roundsLeft - 1
    if (left > 0) {
      const updated: T = {
        ...current,
        turnEffects: [...withoutBreathEffects(current.turnEffects), { id: `${BREATH_PREFIX}${left}`, by: current.id, turns: 2 }],
      }
      return { character: updated, fact: `${current.name} holds their breath (${left} ${left === 1 ? "round" : "rounds"} left).` }
    }
    // Breath just ran out: enters suffocation starting on the next turn (or immediately begins suffocating).
    const updated: T = {
      ...current,
      turnEffects: [...withoutBreathEffects(current.turnEffects), { id: `${SUFFOCATING_PREFIX}0`, by: current.id, turns: 2 }],
    }
    return { character: updated, fact: `${current.name} runs out of breath and begins suffocating!` }
  }

  // Suffocating: gain 1 Exhaustion level at the end of this turn.
  const given = withCondition(current, { id: "exhaustion" })
  let next = given.character
  const gained = state.exhaustionGained + (given.given ? 1 : 0)
  const level = exhaustionOf(next)
  const died = level >= 6
  next = {
    ...next,
    turnEffects: [...withoutBreathEffects(next.turnEffects), { id: `${SUFFOCATING_PREFIX}${gained}`, by: next.id, turns: 2 }],
    ...(died ? { dead: true as const, hitPoints: 0, healthPercent: 0 } : {}),
  }
  const fact = died
    ? `${current.name} reaches Exhaustion level 6 from suffocation and dies.`
    : given.given
      ? `${current.name} is suffocating and gains 1 level of Exhaustion (now Exhaustion ${level}).`
      : `${current.name} is suffocating, but is immune to Exhaustion.`
  return { character: next, exhaustionGained: given.given, exhaustionLevel: level, ...(died ? { died: true } : {}), fact }
}

/**
 * Resume breathing (SRD 5.2.1, Suffocation):
 * Removes all levels of Exhaustion gained from suffocating, leaving any unrelated Exhaustion intact.
 */
export function resumeBreathing<T extends HazardBearer>(
  character: T
): { character: T; clearedLevels: number; fact?: string } {
  const state = breathState(character)
  if (!state) return { character, clearedLevels: 0 }
  let next: T = { ...character, turnEffects: withoutBreathEffects(character.turnEffects) }
  let clearedLevels = 0
  if (state.status === "suffocating" && state.exhaustionGained > 0) {
    for (let i = 0; i < state.exhaustionGained; i++) {
      const removed = withoutCondition(next, "exhaustion")
      next = removed.character
      if (removed.ended) clearedLevels++
    }
  }
  const fact =
    clearedLevels > 0
      ? `${character.name} can breathe again and loses ${clearedLevels} ${clearedLevels === 1 ? "level" : "levels"} of Exhaustion gained from suffocating.`
      : `${character.name} catches their breath.`
  return { character: next, clearedLevels, fact }
}
