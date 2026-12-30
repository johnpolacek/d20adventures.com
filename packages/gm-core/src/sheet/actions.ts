import type { SkillId } from "@d20/srd"
import { skillById } from "@d20/srd/skills"
import { spellById } from "@d20/srd/spells"
import type { RequiredRoll } from "../validations/roll-requirement-schema"
import { type Attack, masteryOf } from "./attack"
import { blockOf } from "./blocks"
import type { Check, Roller } from "./check"
import { afterClassAttackRoll, classAttackModes, classCheckBonus, classMastery, classStaysHidden, turnEffectRule } from "./class-rules"
import type { ConditionEntry } from "./condition-entry"
import { type Afflicted, cannotMove, type ModeSource, withoutCondition } from "./conditions"
import { deriveSheet } from "./derive"
import { extinguish, hazardEffectWord, isPersistentHazardEffect } from "./environmental-hazards"
import { floorInPlay, shovedTo } from "./floor-areas"
import { detached } from "./hit-riders"
import {
  attackModesFromMonsterEffects,
  checkModesFromMonsterEffects,
  isPersistentMonsterEffect,
  monsterEffectWord,
  movementFromMonsterEffects,
} from "./monster-effects"
import { handOver } from "./loot"
import { decodeReady, prepareReady, type ReadyAction, readyWords } from "./ready"
import { areEnemies, sameSide } from "./sides"
import { isDead, isDown, isIncapacitated } from "../utils/turn-actors"
import { BASE_REACH, between, type Floor, placedOf, type Point, sizeOf, speedOf, walkOver, within } from "./space"
import { spellEnded } from "./spell-effects"
import { heldRule } from "./spell-rules"
import { afterAttackRoll } from "./spell-effects"
import type { SpellEffect, TurnEffect } from "./turn-effect"

/**
 * The actions of a turn the rules give an effect of their own, beside attacking and making a check. A character takes
 * one action on its turn: the game master reads which, off a fixed menu, and the engine applies it.
 *
 * Dodge: until the start of the character's next turn, attack rolls against them have Disadvantage and they make
 * Dexterity saving throws with Advantage. It is lost while they are Incapacitated or their Speed is 0.
 * Help: one ally has Advantage on their next ability check with a skill the helper is proficient in, or the next
 * attack roll by an ally against one enemy has Advantage. Either lapses at the start of the helper's next turn.
 * Hide: a DC 15 Dexterity (Stealth) check, and on a success the character has the Invisible condition. It ends when
 * they make an attack roll or cast a spell, or when an enemy finds them (./hiding).
 * Dash and Disengage are taken and recorded. What they change is movement, which stage 6 of plans/srd-rules.md gives.
 * Escape, as a stat block's text gives it: a creature attached to one (a Stirge) is pulled off by them or by one within
 * 5 feet of them, and nothing is rolled (./hit-riders). Breaking a grapple is a check, which the read makes.
 * Give: a hero hands one of their magic items, by its place in their items, to another hero within 5 feet (./loot).
 */
export type TakenAction =
  | { action: "dodge" }
  | { action: "help"; target: string; skill?: SkillId }
  | { action: "dash" }
  | { action: "disengage" }
  | { action: "ready"; ready: ReadyAction }
  | { action: "escape"; target: string }
  | { action: "wake"; target: string }
  | { action: "extinguish" }
  | { action: "give"; target: string; item: number }

/** The Difficulty Class of the Hide action's Dexterity (Stealth) check. */
export const HIDE_DC = 15
const STEALTH: Check = { kind: "skill", skill: "stealth" }

/** The Hide action's roll by name, on screen and in the story. */
export const HIDE_ROLL = "Hide (Stealth)"

/** The roll the Hide action asks for: Stealth against 15, with Invisible for the one hiding on a success. */
export function hideRoll(character: Roller & { id: string }): Extract<RequiredRoll, { check: Check }> {
  return {
    check: STEALTH,
    rollType: HIDE_ROLL,
    difficulty: HIDE_DC,
    modifier: classCheckBonus(character, STEALTH),
    mode: "normal",
    stakes: [{ on: "success", target: character.id, kind: "condition", condition: "invisible", span: "lasting" }],
  }
}

export type Acting = Afflicted & Roller & { id: string; name: string; turnEffects?: readonly TurnEffect[]; spellEffects?: readonly SpellEffect[] }

// Whether a character is proficient in a skill: a hero by its sheet, an NPC when its stat block prints the skill.
function proficientIn(character: Acting, skill: SkillId): boolean {
  if (character.sheet) return deriveSheet(character.sheet).skills[skill].proficient
  const monster = character.type === "npc" ? blockOf(character) : undefined
  return monster?.skills?.[skill] !== undefined
}

const give = <T extends Acting>(character: T, effect: TurnEffect): T => ({
  ...character,
  turnEffects: [...(character.turnEffects ?? []).filter((held) => !(held.id === effect.id && held.by === effect.by)), effect],
})

/**
 * Apply an action that takes no roll. Everyone comes back as it left them, with what happened in words for the game
 * master. Help that cannot be given (no such ally or enemy, or a skill the helper is not proficient in) changes nothing.
 */
export function takeAction<T extends Acting>(characters: readonly T[], actorId: string, taken: TakenAction): { characters: T[]; fact?: string } {
  const actor = characters.find((character) => character.id === actorId)
  if (!actor) return { characters: [...characters] }
  const put = (after: T) => characters.map((character) => (character.id === after.id ? after : character))
  if (taken.action === "dodge") return { characters: put(give(actor, { id: "dodging", by: actor.id, turns: 2 })), fact: `${actor.name} takes the Dodge action.` }
  if (taken.action === "dash") return { characters: [...characters], fact: `${actor.name} takes the Dash action.` }
  if (taken.action === "disengage") return { characters: [...characters], fact: `${actor.name} takes the Disengage action.` }
  if (taken.action === "ready") {
    const readied = prepareReady({ characters: characters as unknown as Parameters<typeof prepareReady>[0]["characters"], actorId: actor.id, ready: taken.ready })
    return { characters: readied.characters as unknown as T[], ...(readied.fact ? { fact: readied.fact } : {}) }
  }
  if (taken.action === "give") return handOver(characters, actor.id, taken.target, taken.item)
  if (taken.action === "extinguish") {
    const out = extinguish(actor as unknown as Parameters<typeof extinguish>[0], "action")
    if (!out.extinguished) return { characters: [...characters] }
    return { characters: put(out.character as unknown as T), ...(out.fact ? { fact: out.fact } : {}) }
  }
  if (taken.action === "wake") {
    const target = characters.find((character) => character.id === taken.target)
    if (!target || target.id === actor.id || isDead(actor) || isDown(actor) || isIncapacitated(actor) || isDead(target)) return { characters: [...characters] }
    const from = placedOf(actor as Parameters<typeof placedOf>[0])
    const to = placedOf(target as Parameters<typeof placedOf>[0])
    if (from && to && !within(from, to, 5)) return { characters: [...characters], fact: `${actor.name} is too far from ${target.name} to shake them awake.` }
    const wakeable = new Set<string>([
      ...(target.conditions ?? []).flatMap((entry) => (entry.spell && heldRule(entry.spell)?.wakeAction ? [entry.spell] : [])),
      ...(target.spellEffects ?? []).flatMap((effect) => (heldRule(effect.spell)?.wakeAction ? [effect.spell] : [])),
    ])
    if (!wakeable.size) return { characters: [...characters] }
    const names = [...wakeable].map((id) => spellById.get(id)?.name ?? id).join(" and ")
    return { characters: put(spellEnded(target, (id) => wakeable.has(id))), fact: `${actor.name} shakes ${target.name} awake, ending ${names} on them.` }
  }
  if (taken.action === "escape") {
    const freed = characters.find((character) => character.id === taken.target)
    const holder = characters.find((character) => freed?.turnEffects?.some((effect) => effect.id === "attached" && effect.by === character.id))
    if (!freed || !holder) return { characters: [...characters] }
    return { characters: put(detached(freed)), fact: `${actor.name} pulls ${holder.name} off ${freed.id === actor.id ? "themselves" : freed.name}.` }
  }
  const target = characters.find((character) => character.id === taken.target && character.id !== actor.id)
  if (!target) return { characters: [...characters] }
  if (!areEnemies(target, actor)) {
    // An ally, or a bystander helped with a task: Advantage on their next check with a skill the helper is proficient in.
    if (!taken.skill || !proficientIn(actor, taken.skill)) return { characters: [...characters] }
    return {
      characters: put(give(target, { id: "helped", by: actor.id, skill: taken.skill, turns: 2 })),
      fact: `${actor.name} takes the Help action for ${target.name}'s next ${skillById.get(taken.skill)?.name ?? taken.skill} check.`,
    }
  }
  // An enemy: the next attack roll by one of the helper's allies against them has Advantage.
  return { characters: put(give(target, { id: "distracted", by: actor.id, turns: 2 })), fact: `${actor.name} takes the Help action against ${target.name}.` }
}

// Whether what an action left still holds: through the round it was given in, and in the next until the one who gave
// it has taken their turn.
function holds(effect: TurnEffect, present: readonly Acting[] | undefined): boolean {
  return effect.turns > 1 || !present?.find((character) => character.id === effect.by)?.isComplete
}

/**
 * Advantage and Disadvantage that actions taken put on an attack roll: the target is Dodging, or an ally of the
 * attacker has Helped against them. A class's turn effects on either of the two add their own (./classes).
 */
export function attackModesFromActions(attacker: Acting, target: Acting, present?: readonly Acting[], attack?: Attack): ModeSource[] {
  const found: ModeSource[] = []
  const all = present ?? [attacker, target]
  for (const effect of target.turnEffects ?? []) {
    if (!holds(effect, all)) continue
    if (effect.id === "dodging" && !cannotMove(target)) found.push({ mode: "disadvantage", from: `${target.name} Dodging` })
    if (effect.id === "squeezing") found.push({ mode: "advantage", from: `${target.name} Squeezing` })
    const helper = all.find((character) => character.id === effect.by)
    if (effect.id === "distracted" && helper && helper.id !== attacker.id && sameSide(helper, attacker)) found.push({ mode: "advantage", from: `Help from ${helper.name}` })
    if (effect.id === "vexed" && effect.by === attacker.id) found.push({ mode: "advantage", from: "Vex" })
    found.push(...(turnEffectRule(effect.id)?.against?.(effect, attacker, target) ?? []))
  }
  for (const effect of attacker.turnEffects ?? []) {
    if (!holds(effect, all)) continue
    if (effect.id === "sapped") found.push({ mode: "disadvantage", from: "Sap" })
    if (effect.id === "squeezing") found.push({ mode: "disadvantage", from: "Squeezing" })
    found.push(...(turnEffectRule(effect.id)?.attacking?.(effect, attacker, target, attack) ?? []))
  }
  // A standing feature of either (Precise Hunter), plus monster turnEffects (War Cry, Weakening Breath, Cacophony, Darkmantle).
  found.push(...classAttackModes({ attacker, target }))
  found.push(...attackModesFromMonsterEffects(attacker, target, attack?.kind === "melee" ? "str" : undefined))
  return found
}

/** Advantage that actions taken put on a check or a save: an ally has Helped with this skill, or the roller is Dodging and makes a Dexterity save. */
export function checkModesFromActions(character: Acting, check: Check, present?: readonly Acting[]): ModeSource[] {
  const found: ModeSource[] = []
  const all = present ?? [character]
  for (const effect of character.turnEffects ?? []) {
    if (!holds(effect, all)) continue
    if (effect.id === "helped" && check.kind === "skill" && check.skill === effect.skill)
      found.push({ mode: "advantage", from: `Help from ${all.find((other) => other.id === effect.by)?.name ?? "an ally"}` })
    if (effect.id === "dodging" && check.kind === "save" && check.ability === "dex" && !cannotMove(character)) found.push({ mode: "advantage", from: "Dodging" })
    if (effect.id === "squeezing" && check.kind === "save" && check.ability === "dex") found.push({ mode: "disadvantage", from: "Squeezing" })
    found.push(...(turnEffectRule(effect.id)?.checking?.(effect, character, check) ?? []))
  }
  found.push(...checkModesFromMonsterEffects(character, check))
  return found
}

const drop = <T extends Acting>(character: T, gone: (effect: TurnEffect) => boolean): T => {
  if (!character.turnEffects?.some(gone)) return character
  const turnEffects = character.turnEffects.filter((effect) => !gone(effect))
  const { turnEffects: _, ...rest } = character
  return (turnEffects.length ? { ...rest, turnEffects } : rest) as T
}

// One whose attack or cast gives them away: their Invisible ends, unless a class feature gave it for a span of its own
// (Nature's Veil), which no attack or cast ends.
const unhidden = <T extends Acting>(character: T): T =>
  character.conditions?.some((entry) => entry.id === "invisible" && entry.feature) ? character : withoutCondition(character, "invisible").character

/**
 * Everyone after a roll is made, with what the roll used up and what it set up. Help is for the next roll only: an
 * attack on an enemy an ally Helped against spends it, as a check with the skill Helped spends that. One who makes an
 * attack roll is no longer hidden, so their Invisible ends unless a class feature keeps it (Stealth Attack), and one
 * Sapped has spent its Disadvantage on it. Vex: an attack that hits and deals damage with a weapon whose Vex mastery
 * the attacker has gives their next attack on that creature Advantage, and that attack spends it. `dealt` is the
 * damage an attack did, 0 for a miss.
 */
export function afterRoll<T extends Acting & { conditions?: readonly ConditionEntry[]; position?: Point }>(
  everyone: readonly T[],
  rollerId: string,
  roll: RequiredRoll,
  dealt = 0,
  floor?: Floor
): T[] {
  let characters: readonly T[] = everyone
  const roller = characters.find((character) => character.id === rollerId)
  if (!roller) return [...characters]
  // Whether the one who Helped is on the roller's side.
  const helpedBy = (id: string, of: T) => {
    const helper = characters.find((other) => other.id === id)
    return !!helper && sameSide(helper, of)
  }
  if ("attack" in roll) {
    characters = afterAttackRoll(characters, rollerId, roll.attack.target)
    // What the weapon's mastery does to the one it hurt. Vex gives the attacker's next attack on them Advantage. Slow
    // takes 10 feet from their Speed until the attacker's next turn. Push sends one no bigger than Large 10 feet straight
    // away, as far as the first solid thing. Sap gives them Disadvantage on their next attack roll before the attacker's
    // next turn. A class feature may put another mastery in the weapon's place for the attack (Tactical Master).
    const mastery = dealt > 0 ? (classMastery(roller, roll.attack.weapon, roll.attack.choices) ?? masteryOf(roller, roll.attack.weapon)) : undefined
    // What a class's features take from an attack roll against an enemy (a Rage is extended).
    const aimed = characters.find((character) => character.id === roll.attack.target)
    const activeFloor = floor ? floorInPlay(floor, characters) : undefined
    let forceFollowTo: Point | undefined
    const updated = characters.map((character) => {
      if (character.id === rollerId) {
        // The attack as it was made, for a class feature that keeps the attacker hidden or moves them after it.
        // Its floor is the one in play, the walls spells raised among its solid things (./floor-areas `floorInPlay`).
        const made = { attack: roll.attack, dealt, everyone: characters, ...(activeFloor ? { floor: activeFloor } : {}) }
        const hidden = classStaysHidden(character, made) ? character : unhidden(character)
        const seen = drop(hidden, (effect) => effect.id === "sapped")
        return aimed && areEnemies(aimed, character) ? afterClassAttackRoll(seen, aimed, made) : seen
      }
      if (character.id !== roll.attack.target) return character
      const dropped = drop(
        character,
        (effect) => (effect.id === "vexed" && effect.by === rollerId) || (effect.id === "distracted" && effect.by !== rollerId && helpedBy(effect.by, roller)) || forNextAttack(rollerId)(effect)
      )
      // A class's push the hit left on them (Forceful Blow): straight away from the one who gave it, and then it ends.
      const follows = (dropped.turnEffects ?? []).some((effect) => effect.by === rollerId && !!turnEffectRule(effect.id)?.followsHalfSpeed)
      const spent = pushedByClass(dropped, characters, floor)
      if (follows && spent.position) forceFollowTo = spent.position
      if (mastery === "vex") return give(spent, { id: "vexed", by: rollerId, turns: 2 })
      if (mastery === "slow") return give(spent, { id: "slowed", by: rollerId, turns: 2 })
      if (mastery === "sap") return give(spent, { id: "sapped", by: rollerId, turns: 2 })
      if (mastery === "push" && roller.position && spent.position && PUSHED_SIZES.includes(sizeOf(spent)))
        return { ...spent, position: shovedTo(floor, characters, spent.position, roller.position, PUSH_FEET) }
      return spent
    })
    // Forceful Blow (Barbarian level 9): after pushing the target 15 ft, move up to half Speed straight toward them without OA.
    if (forceFollowTo) {
      const mover = updated.find((c) => c.id === rollerId)
      const halfSpeed = mover ? Math.floor((speedOf(mover) ?? 0) / 2) : 0
      if (mover?.position && halfSpeed > 0 && !cannotMove(mover)) {
        const gap = between(mover.position, forceFollowTo)
        const want = Math.max(0, Math.min(halfSpeed, gap - BASE_REACH))
        if (want > 0 && gap > 0) {
          const dest: Point = {
            x: mover.position.x + ((forceFollowTo.x - mover.position.x) * want) / gap,
            y: mover.position.y + ((forceFollowTo.y - mover.position.y) * want) / gap,
          }
          const landed = walkOver(activeFloor?.solids ?? [], mover.position, dest, want).at
          return updated.map((c) => (c.id === rollerId ? { ...c, position: landed } : c))
        }
      }
    }
    return updated
  }
  // Casting a spell gives a hidden caster away, as an attack does. A spell attack spends what was for the next attack only.
  if ("cast" in roll && spellById.get(roll.cast.spell)?.attack && roll.cast.targets[0]) {
    const aimed = roll.cast.targets[0]
    characters = afterAttackRoll(characters, rollerId, aimed).map((character) => (character.id === aimed ? drop(character, forNextAttack(rollerId)) : character))
  }
  if ("cast" in roll) {
    const aimed = !!spellById.get(roll.cast.spell)?.attack
    return characters.map((character) => (character.id === rollerId ? drop(unhidden(character), (effect) => aimed && effect.id === "sapped") : character))
  }
  if (!("check" in roll) || roll.check.kind !== "skill") return [...characters]
  const { skill } = roll.check
  return characters.map((character) => (character.id === rollerId ? drop(character, (effect) => effect.id === "helped" && effect.skill === skill) : character))
}

// A character pushed by the class turn effects on them that push (`pushes`), each straight away from its giver as far
// as the first solid thing, a wall in play among them (./floor-areas `shovedTo`), with those effects ended.
function pushedByClass<T extends Acting & { position?: Point }>(character: T, everyone: readonly T[], floor: Floor | undefined): T {
  const pushes = (character.turnEffects ?? []).filter((effect) => turnEffectRule(effect.id)?.pushes)
  if (!pushes.length) return character
  let at = character.position
  for (const effect of pushes) {
    const from = everyone.find((other) => other.id === effect.by)?.position
    const feet = turnEffectRule(effect.id)?.pushes ?? 0
    if (!at || !from) continue
    at = shovedTo(floor, everyone, at, from, feet)
  }
  const left = drop(character, (effect) => !!turnEffectRule(effect.id)?.pushes)
  return at ? { ...left, position: at } : left
}

// The Push mastery: 10 feet, on a creature that is Large or smaller.
const PUSH_FEET = 10
const PUSHED_SIZES: readonly string[] = ["Tiny", "Small", "Medium", "Large"]

/**
 * Whether a creature is restricted to doing only ONE of moving, taking an action, or taking a Bonus Action on its
 * turn (Rogue Devious Strikes: Daze, or Paladin Abjure Foes while Frightened).
 */
export const isDazed = (character: { turnEffects?: readonly TurnEffect[]; conditions?: readonly ConditionEntry[] }): boolean =>
  (character.turnEffects ?? []).some((effect) => !!turnEffectRule(effect.id)?.dazed) ||
  (character.conditions ?? []).some((entry) => entry.id === "frightened" && entry.feature === "paladin-abjure-foes")

/**
 * If a dazed creature has already used a different one of move / action / Bonus Action this turn, returns the
 * refusal reason; otherwise undefined.
 */
export function dazedBlocks(
  character: { turnEffects?: readonly TurnEffect[]; conditions?: readonly ConditionEntry[]; actionUsed?: boolean; bonusActionUsed?: boolean; movementUsed?: number },
  next: "move" | "action" | "bonus-action"
): string | undefined {
  if (!isDazed(character)) return undefined
  const moved = (character.movementUsed ?? 0) > 0
  const acted = !!character.actionUsed
  const bonused = !!character.bonusActionUsed
  if (next === "move" && (acted || bonused)) return "Dazed: can only do one of move, take an action, or take a Bonus Action this turn."
  if (next === "action" && (moved || bonused)) return "Dazed: can only do one of move, take an action, or take a Bonus Action this turn."
  if (next === "bonus-action" && (moved || acted)) return "Dazed: can only do one of move, take an action, or take a Bonus Action this turn."
  return undefined
}

/** What a turn's effects do to a character's movement this turn: Slowed takes 10 feet from their Speed, and one who stood from Prone spent half of it. */
export function movementEffects(
  character: { turnEffects?: readonly TurnEffect[] },
  present?: readonly Acting[]
): { slowed: boolean; stands: boolean; halved: boolean; reduced: number; dashed: boolean; extraHalfSpeed: boolean; disengaged: boolean } {
  const held = (character.turnEffects ?? []).filter((effect) => holds(effect, present))
  const monsterMove = movementFromMonsterEffects(character as { id?: string; turnEffects?: readonly TurnEffect[] }, present)
  return {
    slowed: held.some((effect) => effect.id === "slowed"),
    stands: held.some((effect) => effect.id === "stood"),
    // A class's turn effect, Legendary Action, or monster breath that halves the Speed (Stunning Strike, Scorching Sands, Slowing Breath).
    halved: held.some((effect) => !!turnEffectRule(effect.id)?.halvesSpeed || effect.id === "speed-halved") || monsterMove.halved,
    // Or takes feet off it (Hamstring Blow's 15, Freezing Burst's Speed 0, Steam Mephit -10): the most of them counts.
    reduced: held.some((effect) => effect.id === "speed-zero")
      ? 9999
      : Math.max(monsterMove.reduced, ...held.map((effect) => turnEffectRule(effect.id)?.slowsBy ?? 0)),
    // Expeditious Retreat and Monk Fleet Step grant Dash on the turn.
    dashed: held.some((effect) => effect.id === "dashed" || !!turnEffectRule(effect.id)?.dashes),
    // Champion Remarkable Athlete grants an extra half-Speed no-OA move after a Critical Hit.
    extraHalfSpeed: held.some((effect) => !!turnEffectRule(effect.id)?.extraHalfSpeed),
    disengaged: held.some((effect) => !!turnEffectRule(effect.id)?.disengages),
  }
}

// A class's turn effect that is for the next attack roll against its bearer only, which that roll spends: or the next
// by another than the one who gave it.
const forNextAttack =
  (rollerId: string) =>
  (effect: TurnEffect): boolean => {
    const ends = turnEffectRule(effect.id)?.endsWhenAttacked
    return ends === true || (ends === "by-others" && effect.by !== rollerId)
  }

/** What actions left on a character as a round begins: each lasts one round more, and then ends. */
export function turnEffectsAtRoundStart<T extends { turnEffects?: readonly TurnEffect[] }>(character: T): T {
  if (!character.turnEffects?.length) return character
  const turnEffects = character.turnEffects.flatMap((effect) =>
    isPersistentHazardEffect(effect.id) || isPersistentMonsterEffect(effect.id) ? [effect] : effect.turns > 1 ? [{ ...effect, turns: effect.turns - 1 }] : []
  )
  const { turnEffects: _, ...rest } = character
  return (turnEffects.length ? { ...rest, turnEffects } : rest) as T
}

/** A character as the story moves on to another encounter: nothing an action left comes along. */
export const turnEffectsAtEncounterEnd = <T extends { turnEffects?: readonly TurnEffect[] }>(character: T): T => {
  if (!character.turnEffects) return character
  const { turnEffects: _, ...rest } = character
  return rest as T
}

/** What actions have left on a character, in words for the screen and the game master: "Dodging". A class's turn effects give their own. */
export function turnEffectWords(character: { turnEffects?: readonly TurnEffect[] }, present?: readonly Acting[]): string {
  return (character.turnEffects ?? [])
    .flatMap((effect) => {
      if (!holds(effect, present)) return []
      if (effect.id === "dodging") return ["Dodging"]
      if (effect.id === "helped") return [`Helped with ${skillById.get(effect.skill ?? "stealth")?.name}`]
      if (effect.id === "vexed") return ["Vexed"]
      if (effect.id === "sapped") return ["Sapped"]
      if (effect.id === "slowed") return ["Slowed"]
      if (effect.id === "attached") return ["Attached"]
      if (effect.id === "distracted") return ["Distracted"]
      if (effect.id === "speed-halved") return ["Speed Halved"]
      if (effect.id === "speed-zero") return ["Speed 0"]
      if (effect.id === "conc-disadvantage") return ["Concentration Disadvantage"]
      if (effect.id.startsWith("ac-mod:")) {
        const n = Number(effect.id.slice("ac-mod:".length))
        if (Number.isFinite(n) && n !== 0) return [`AC ${n > 0 ? `+${n}` : n}`]
      }
      if (effect.id.startsWith("d20-minus:")) return [`-1d${effect.id.slice("d20-minus:".length)} on Attacks & Checks`]
      const readied = decodeReady(effect.id)
      if (readied) return [readyWords(readied)]
      const hazard = hazardEffectWord(effect.id)
      if (hazard) return [hazard]
      const monsterWord = monsterEffectWord(effect)
      if (monsterWord) return [monsterWord]
      const words = turnEffectRule(effect.id)?.words?.(effect)
      return words ? [words] : []
    })
    .join(", ")
}
