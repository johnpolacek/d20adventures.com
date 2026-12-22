import { classFeatureById } from "./house-subclasses"
import { classById } from "@d20/srd/classes"
import { monsterById } from "@d20/srd/monsters"
import type { Recharge } from "@d20/srd/schema/common"
import { spellById, spells as allSrdSpells } from "@d20/srd/spells"
import type { FeatureBeat, Recovery } from "../story/beats"
import type { Master } from "../types/character"
import { isDead } from "../utils/turn-actors"
import { turnEffectsAtEncounterEnd } from "./actions"
import type { Roller } from "./check"
import { afterClassLongRest, shortRestRules } from "./class-rules"
import { swapWildShapeForm, wildShapeSwapOptions } from "./classes/wild-shape"
import type { ConditionEntry } from "./condition-entry"
import { conditionsAtEncounterEnd, exhaustionOf, withoutCondition } from "./conditions"
import { inCombat, type ModeCharacter } from "./encounter-mode"
import { SECONDS_PER_HOUR } from "./time"
import { type DeathSaves, isStable, revived, withHealing } from "./death"
import { casterOf, deriveSheet, sheetProblems } from "./derive"
import { type DifficultyMode, shortRestDifficultyBonusHp } from "./difficulty"
import { hasHeroicInspiration, withHeroicInspiration } from "./heroic-inspiration"
import { hitPointsOf, withHitPoints } from "./hit-points"
import { rollDamage } from "./attack"
import { itemDoublesHitDiceHealing, itemRegenPer10Min, itemRegenPerHour } from "./item-effects"
import { itemsRested } from "./item-spend"
import { monsterEffectsOnLongRest } from "./monster-rounds"
import { attuneOnShortRest } from "./items"
import { classLevelOf, hitDicePool, multiclassSpellSlots, totalLevel } from "./multiclass"
import type { Sheet } from "./sheet"
import { coatingsAfterHours } from "./poisons"
import { longRestInspiration } from "./species-traits"
import { keptByRest, spellEffectsRested } from "./spell-effects"
import { PACT_LONG_REST_SPENT, pactSlotsSpent, spellcastingOf } from "./spells"
import type { Concentration, Inspiration, SpellEffect, TurnEffect } from "./turn-effect"

/**
 * Short and Long Rests by the SRD 5.2.1, as pure functions. A rest is a stretch of downtime: a Short Rest is 1 hour and
 * a Long Rest at least 8. To start either the character needs at least 1 Hit Point, so a hero at 0 gains nothing from
 * it, and the dead are not restored. Nothing comes back with a new encounter: only a rest gives back what was spent.
 */

type Rester = Roller & {
  type: string
  hitPoints?: number
  healthPercent?: number
  dead?: true
  deathSaves?: DeathSaves
  hitDiceUsed?: number
  featureUses?: Record<string, number>
  spellSlots?: readonly number[]
  tempHitPoints?: number
  inspiration?: Inspiration
  concentration?: Concentration
  turnEffects?: readonly TurnEffect[]
  conditions?: readonly ConditionEntry[]
  spellEffects?: readonly SpellEffect[]
}

/** A rest as it went: the character after it, and what it gave in words for the game master. */
export type RestResult<T> = { character: T; facts: string[]; gains?: number[] }

/**
 * A hero's Hit Point Dice: as many as their level, each the class's die, less those spent. A level 3 Fighter who has
 * spent one has 2 of 3 d10s. A character with no sheet has none.
 */
export function hitDiceOf(character: Pick<Rester, "sheet" | "hitDiceUsed">): { die: number; total: number; left: number; pool?: { die: number; count: number }[] } | undefined {
  if (!character.sheet) return undefined
  const total = totalLevel(character.sheet)
  const pool = hitDicePool(character.sheet)
  return {
    die: deriveSheet(character.sheet).hitDie,
    total,
    left: Math.max(0, total - (character.hitDiceUsed ?? 0)),
    ...(pool.length > 1 ? { pool } : {}),
  }
}

/** How many Hit Point Dice a hero has left to spend. */
export const hitDiceLeft = (character: Pick<Rester, "sheet" | "hitDiceUsed">): number => hitDiceOf(character)?.left ?? 0

/** The name the story gives the Hit Point Dice a hero spends as a Short Rest ends. */
export const HIT_POINT_DICE = "Hit Point Dice"

const diceWord = (count: number): string => `${count} Hit Point ${count === 1 ? "Die" : "Dice"}`

/** Hit Point Dice as they were spent: the character after, how many, what each showed, and the hit points regained. */
export type HitDiceSpent<T> = { character: T; spent: number; rolls: number[]; gains?: number[]; regained: number; left: number; facts: string[] }

/**
 * A hero spends Hit Point Dice, as the SRD lets them when a Short Rest ends: each is rolled with the Constitution
 * modifier added, at least 1 hit point a die. `count` is how many the player chose, held to those the hero has left:
 * 0 spends none, and more than are left spends them all. With no count the engine chooses, as it does for an AI
 * companion: one at a time while the hero is short of their maximum by the die's average or more. Either way the dice
 * are rolled one at a time and stop once the hero is at their maximum, so none is spent for nothing. One pool of dice,
 * all the class's die: a hero of two classes will name the die as well as the count.
 *
 * Thalbern, a level 5 Ranger at 25 of 39, chooses 1: a 6 and his +2 make 8, "Thalbern spends 1 Hit Point Die and
 * regains 8 hit points, now 33 of 39."
 */
export function spendHitDice<T extends Rester>(character: T, count: number | undefined, roll: (sides: number) => number): HitDiceSpent<T> {
  const dice = hitDiceOf(character)
  const before = hitPointsOf(character)
  if (!dice || !before || !character.sheet) return { character, spent: 0, rolls: [], regained: 0, left: dice?.left ?? 0, facts: [] }
  const name = character.name ?? "The character"
  const con = deriveSheet(character.sheet).abilityModifiers.con
  const wanted = count === undefined ? dice.left : Math.max(0, Math.min(dice.left, Number.isFinite(count) ? Math.floor(count) : 0))
  const maxHitDice = character.spellEffects?.some((effect) => effect.spell === "potion-of-vitality")
  const doubleHealing = itemDoublesHitDiceHealing(character.sheet)
  const rolls: number[] = []
  const gains: number[] = []
  let rested = character
  for (let now = before; rolls.length < wanted && now.current < now.maximum; ) {
    if (count === undefined && now.maximum - now.current < (dice.die + 1) / 2) break
    const die = maxHitDice ? dice.die : roll(dice.die)
    if (!Number.isInteger(die) || die < 1 || die > dice.die) throw new Error(`${die} is not a d${dice.die} roll.`)
    rolls.push(die)
    const gained = Math.max(1, die + con) * (doubleHealing ? 2 : 1)
    rested = withHealing(rested, gained)
    const prior = now.current
    now = hitPointsOf(rested) ?? now
    gains.push(now.current - prior)
  }
  const spent = rolls.length
  if (!spent) return { character, spent: 0, rolls, regained: 0, left: dice.left, facts: [] }
  rested = { ...rested, hitDiceUsed: (rested.hitDiceUsed ?? 0) + spent }
  const after = hitPointsOf(rested) ?? before
  const regained = after.current - before.current
  return {
    character: rested,
    spent,
    rolls,
    gains,
    regained,
    left: dice.left - spent,
    facts: [`${name} spends ${diceWord(spent)} and regains ${regained} hit points, now ${after.current} of ${after.maximum}.`],
  }
}

type RestTurn<T> = {
  mode?: "exploration" | "combat"
  story?: readonly { kind: string; name?: string; character?: string }[]
  characters: readonly T[]
}
type RestHero = Rester & ModeCharacter

/**
 * The Hit Point Dice a player may still spend for their hero: a Short Rest ended for the hero this round, they are
 * hurt, on their feet, hold dice, and no fight is on. The offer stands for the round, through as many spends as the
 * player makes, and ends with it. An AI companion is never offered: the engine spent theirs as the rest ended.
 *
 * Thalbern at 25 of 39 with 5 d10s after a Short Rest: `{ die: 10, left: 5, missing: 14 }`.
 */
export function hitDiceOffered<T extends RestHero>(turn: RestTurn<T>, heroId: string): { die: number; left: number; missing: number } | undefined {
  const hero = turn.characters.find((character) => character.id === heroId)
  if (!hero || hero.type !== "pc" || hero.controlledBy === "ai" || unrested(hero)) return undefined
  if (!(turn.story ?? []).some((beat) => beat.kind === "feature" && beat.character === heroId && beat.name === restName("short"))) return undefined
  if (inCombat({ mode: turn.mode, characters: turn.characters })) return undefined
  const dice = hitDiceOf(hero)
  const points = hitPointsOf(hero)
  if (!dice || !points || dice.left < 1 || points.current >= points.maximum) return undefined
  return { die: dice.die, left: dice.left, missing: points.maximum - points.current }
}

/**
 * A player spends Hit Point Dice the Short Rest offered their hero (`hitDiceOffered`): the turn's characters after,
 * and the beat that tells it. With no count the engine chooses how many, as a scripted player's host asks. A problem
 * comes back in words when nothing is offered.
 */
export function spendOfferedHitDice<T extends RestHero>(
  turn: RestTurn<T>,
  heroId: string,
  count: number | undefined,
  roll: (sides: number) => number
): { problem: string } | (HitDiceSpent<T> & { beat?: FeatureBeat }) {
  const hero = turn.characters.find((character) => character.id === heroId)
  if (!hero) return { problem: "That hero is not here." }
  if (!hitDiceOffered(turn, heroId)) return { problem: `${hero.name ?? "This hero"} has no Hit Point Dice to spend right now. They are spent as a Short Rest ends.` }
  const spent = spendHitDice(hero, count, roll)
  if (!spent.spent) return spent
  const text = `${spent.facts.join(" ")} ${spent.left ? `${diceWord(spent.left)} left.` : "None are left."}`
  const from = hitPointsOf(hero)!.current
  return {
    ...spent,
    beat: {
      kind: "feature", by: { step: "reply", character: heroId }, character: heroId, name: HIT_POINT_DICE, text,
      recovery: { kind: "short", target: heroId, from, to: from + spent.regained, gains: spent.gains },
    },
  }
}

/**
 * How a class feature's uses come back at a class level, by its data: `recharge`, or the step of `rechargeByLevel`
 * the level has reached. A level 1 Bard's Bardic Inspiration comes back on a Long Rest, and from level 5 on a Short or
 * Long Rest (Font of Inspiration). A feature with no uses has none.
 */
export function featureRecharge(featureId: string, level: number): Recharge | undefined {
  const uses = classFeatureById.get(featureId)?.uses
  if (!uses) return undefined
  return uses.rechargeByLevel?.filter((step) => step.level <= level).at(-1)?.recharge ?? uses.recharge
}

const SHORT: readonly Recharge[] = ["short-rest", "short-or-long-rest", "initiative-or-short-or-long-rest"]

const MAGICAL_CUNNING = "warlock-magical-cunning"

/**
 * The Pact Magic slots a Warlock's Magical Cunning gives back, by level, the first for level 1: expended slots, no more
 * than half the maximum rounded up, or all of them with Eldritch Master (level 20). None without the feature or with
 * its use spent. A level 5 Warlock with both level 3 slots spent regains one: [0, 0, 1].
 */
export function magicalCunningOf(character: Rester): number[] {
  const sheet = character.sheet
  const features = sheet ? deriveSheet(sheet).classFeatures : []
  if (!sheet || !features.includes(MAGICAL_CUNNING) || (character.featureUses?.[MAGICAL_CUNNING] ?? 0) > 0) return []
  const pact = multiclassSpellSlots(sheet).pact
  if (!pact) return []
  const spent = pactSlotsSpent(character)
  if (spent < 1) return []
  const budget = features.includes("warlock-eldritch-master") ? pact.count : Math.ceil(pact.count / 2)
  const taken = Math.min(budget, spent)
  if (taken < 1) return []
  const back = Array.from({ length: pact.level }, () => 0)
  back[pact.level - 1] = taken
  return back
}

/**
 * Magical Cunning (Warlock, level 2): a rite of 1 minute, so not made in a fight, after which the Warlock regains
 * expended Pact Magic slots (./magicalCunningOf). It is used once a Long Rest. The Warlock after it with what it gave
 * in words, or the reason it cannot be made.
 */
export function withMagicalCunning<T extends Rester>(character: T, options: { inFight: boolean }): RestResult<T> | { problem: string } {
  const name = character.name ?? "The character"
  if (!character.sheet || !deriveSheet(character.sheet).classFeatures.includes(MAGICAL_CUNNING)) return { problem: `${name} does not have Magical Cunning.` }
  if (options.inFight) return { problem: "Magical Cunning is a rite of 1 minute, and is not made in a fight." }
  if ((character.featureUses?.[MAGICAL_CUNNING] ?? 0) > 0) return { problem: `${name} has used Magical Cunning, and can use it again after a Long Rest.` }
  const back = magicalCunningOf(character)
  if (!back.length) return { problem: `${name} has no expended Pact Magic spell slots.` }
  const spellSlots = (character.spellSlots ?? []).map((used, index) => used - (back[index] ?? 0))
  const featureUses: Record<string, number> = { ...character.featureUses, [MAGICAL_CUNNING]: 1 }
  const { spellSlots: _, featureUses: __, ...rest } = character
  const count = back.reduce((sum, each) => sum + each, 0)
  return {
    character: { ...rest, featureUses, ...(spellSlots.some((used) => used > 0) ? { spellSlots } : {}) } as T,
    facts: [`${name} performs Magical Cunning and regains ${count} Pact Magic spell ${count === 1 ? "slot" : "slots"}.`],
  }
}

const HOURS = { round: 1 / 600, minute: 1 / 60, hour: 1, day: 24 } as const
const ITEM_EFFECT_HOURS: Readonly<Record<string, number>> = {
  "potion-of-vitality": 24,
}

// Whether a spell is over after `hours` of rest: one counted in turns, or one whose stated duration runs out within the rest.
const overWithin = (spellId: string, hours: number, turns?: number): boolean => {
  if (turns !== undefined) return true
  if (ITEM_EFFECT_HOURS[spellId] !== undefined) return ITEM_EFFECT_HOURS[spellId] <= hours
  const duration = spellById.get(spellId)?.duration
  if (!duration || duration.kind === "instantaneous") return true
  return duration.kind === "timed" && (duration.amount ?? 1) * HOURS[duration.unit as keyof typeof HOURS] <= hours
}

// What the hours of a rest end: a fight's moment, the actions of turns, a held Bardic Inspiration die (it lasts an
// hour), the spells that run out, with the conditions they gave, and a Beast's shape whose hours run out, which the
// rest's hours are the only clock for. `asleep` ends Concentration, as a Long Rest's sleep leaves the hero Unconscious.
function timePasses<T extends Rester>(character: T, hours: number, asleep: boolean): T {
  // A spell's own rules may say what a rest leaves of it (./spell-rules `rested`): Raise Dead's penalty eases on a Long Rest.
  const { inspiration: _, ...rest } = spellEffectsRested(turnEffectsAtEncounterEnd(conditionsAtEncounterEnd(character)), asleep)
  const spellEffects = (rest.spellEffects ?? []).filter((effect) => keptByRest(effect) || !overWithin(effect.spell, hours, effect.turns))
  const conditions = (rest.conditions ?? []).filter((entry) => entry.spell === undefined || !overWithin(entry.spell, hours, entry.turns))
  const held = rest.concentration && !asleep && !overWithin(rest.concentration.spell, hours) ? rest.concentration : undefined
  const shape = rest.shape && rest.shape.hours > hours ? { ...rest.shape, hours: rest.shape.hours - hours } : undefined
  const { spellEffects: __, conditions: ___, concentration: ____, shape: _____, ...bare } = rest
  return {
    ...bare,
    ...(bare.sheet ? { sheet: coatingsAfterHours(bare.sheet) } : {}),
    ...(spellEffects.length ? { spellEffects } : {}),
    ...(conditions.length ? { conditions } : {}),
    ...(held ? { concentration: held } : {}),
    ...(shape ? { shape } : {}),
  } as T
}

// The hours of a rest pass for one who gains nothing from it too: Basic Poison on their blade dries (./poisons).
function coatingsDried<T extends Rester>(character: T): T {
  const sheet = character.sheet && coatingsAfterHours(character.sheet)
  return sheet && sheet !== character.sheet ? { ...character, sheet } : character
}

/**
 * SRD 5.2.1 (p. 29): "A Stable creature that isn't healed regains 1 Hit Point after 1d4 hours."
 * Roll once per stabilization. A saved deadline survives intervening rounds, travel and short rests.
 */
export function wakeStable<T extends Rester>(
  character: T,
  hours: number,
  roll: (sides: number) => number = () => 1,
  startSeconds = 0
): { character: T; woke: boolean; hoursNeeded?: number; facts: string[] } {
  if (!isStable(character)) return { character, woke: false, facts: [] }
  const name = character.name ?? "The character"
  const saves = character.deathSaves!
  let wakeAtSeconds = saves.wakeAtSeconds
  if (wakeAtSeconds === undefined) {
    const delay = roll(4)
    if (!Number.isInteger(delay) || delay < 1 || delay > 4) throw new Error(`${delay} is not a d4 roll.`)
    wakeAtSeconds = startSeconds + delay * SECONDS_PER_HOUR
  }
  const remaining = Math.max(0, wakeAtSeconds - startSeconds)
  const hoursNeeded = Math.ceil(remaining / SECONDS_PER_HOUR)
  if (hours * SECONDS_PER_HOUR < remaining) {
    return {
      character: { ...character, deathSaves: { ...saves, wakeAtSeconds } },
      woke: false,
      hoursNeeded,
      facts: [`${name} remains Stable at 0 hit points (needs ${hoursNeeded} hours to regain 1 hit point).`],
    }
  }
  const awake = revived(character, 1) as T
  return {
    character: awake,
    woke: true,
    hoursNeeded,
    facts: [`${name} was Stable and regains 1 hit point after ${hoursNeeded} ${hoursNeeded === 1 ? "hour" : "hours"}.`],
  }
}

// Regeneration from worn magic items over `hours` of downtime while at 1+ HP (Ring of Regeneration: 1d6/10 min; Ioun Stone of Regeneration: 15/hour).
function applyItemRegeneration<T extends Rester>(character: T, hours: number, roll: (sides: number) => number): { character: T; facts: string[] } {
  const before = hitPointsOf(character)
  if (!character.sheet || !before || before.current < 1 || before.current >= before.maximum || hours <= 0) return { character, facts: [] }
  const per10 = itemRegenPer10Min(character.sheet)
  const perHour = itemRegenPerHour(character.sheet)
  if (!per10.length && !perHour) return { character, facts: [] }
  let total = Math.floor(hours) * perHour
  const intervals = Math.floor(hours * 6)
  for (const dice of per10) {
    for (let i = 0; i < intervals && before.current + total < before.maximum; i++) {
      total += rollDamage([{ dice, type: "force" }], roll).total
    }
  }
  if (total <= 0) return { character, facts: [] }
  const healed = withHealing(character, total)
  const after = hitPointsOf(healed) ?? before
  const gained = after.current - before.current
  if (gained <= 0) return { character, facts: [] }
  return { character: healed, facts: [`${character.name ?? "The character"} regenerates ${gained} hit points, now ${after.current} of ${after.maximum}.`] }
}

/**
 * Pass downtime hours outside a rest (travel, waiting): wakes any Stable hero after 1d4 hours and dries blade coatings.
 */
export function passHours<T extends Rester>(character: T, hours: number, roll: (sides: number) => number): RestResult<T> {
  const after = coatingsDried(character)
  const woken = wakeStable(after, hours, roll)
  const regen = applyItemRegeneration(woken.character, hours, roll)
  return { character: regen.character, facts: [...woken.facts, ...regen.facts] }
}

/** SRD 5.2.1 (p. 370): You can't benefit from more than one Long Rest in a 24-hour period. */
export const LONG_REST_COOLDOWN_HOURS = 24

/** Whether any turn story beat in an encounter already recorded a finished Long Rest. */
export function hasLongRestBeat(turns: readonly { story?: readonly { kind: string; name?: string }[] }[]): boolean {
  return turns.some((turn) => (turn.story ?? []).some((beat) => beat.kind === "feature" && beat.name === "Long Rest"))
}

/**
 * Why a player-requested rest is refused by the engine, or undefined when allowed:
 * - Never during an active fight (`inFight`).
 * - No second Long Rest while a Long Rest is still on cooldown (`recentLongRest`, SRD 5.2.1 once per 24 hours).
 */
export function restRefused(args: {
  kind: RestKind
  inFight: boolean
  recentLongRest?: boolean
  characterName?: string
}): { name: string; text: string } | undefined {
  const who = args.characterName ?? "The party"
  if (args.inFight) {
    return {
      name: "Not in a Fight",
      text: `${who} cannot take a ${restName(args.kind)} while a fight is on.`,
    }
  }
  if (args.kind === "long" && args.recentLongRest) {
    return {
      name: "Long Rest Already Taken",
      text: `${who} has already taken a Long Rest recently and cannot benefit from another until a full day has passed.`,
    }
  }
  return undefined
}

// Why a character gains nothing from a rest, if they do not: the dead, and anyone at 0 hit points, who cannot start one.
function unrested(character: Rester): string | undefined {
  const name = character.name ?? "The character"
  if (isDead(character)) return `${name} is dead, and a rest restores nothing.`
  if (hitPointsOf(character)?.current === 0) return `${name} is at 0 hit points and cannot start a rest, so gains nothing from it.`
  return undefined
}

/**
 * A Short Rest by the SRD: an hour of downtime. The hero spends Hit Point Dice, each rolled with the Constitution
 * modifier added, at least 1 hit point a die (`spendHitDice`). With `hitDice` it is as many as the player chose, 0 for
 * none yet: a hero still hurt with dice in hand is told how many they may spend as the rest ends. With none given the
 * engine spends them one at a time while the hero is short of their maximum by the die's average or more and dice
 * remain, as it does for an AI companion. Each class feature regains its uses as its data says: all of
 * them when it recharges on a Short Rest (Action Surge, Bardic Inspiration from level 5), one when a Long Rest feature
 * regains one on a Short Rest (Second Wind, Channel Divinity). A Warlock regains every Pact Magic slot. A Wizard's
 * Arcane Recovery takes back slots once a Long Rest. An NPC's uses that are not a class feature's, a day's casts, stay spent. A hero
 * attunes to one magic item they own, the first in the order owned that needs it, while fewer than three are attuned. `roll` throws one die of the size given.
 * A Stable hero at 0 hit points cannot start a Short Rest, but rolls 1d4 hours to wake at 1 hit point.
 *
 * Thalbern, a level 1 Ranger with Constitution 13 (+1) at 3 of 11, is 8 short, more than a d10's 5.5: a 9 and his +1
 * make 10, back to 11, "Thalbern spends 1 Hit Point Die and regains 8 hit points, now 11 of 11."
 */
export function shortRest<T extends Rester>(character: T, options: { roll: (sides: number) => number; hitDice?: number; difficulty?: DifficultyMode; startSeconds?: number }): RestResult<T> {
  if (isStable(character)) {
    const woken = wakeStable(coatingsDried(character), 1, options.roll, options.startSeconds)
    return { character: woken.character, facts: woken.facts }
  }
  const refused = unrested(character)
  if (refused) return { character: coatingsDried(character), facts: [refused] }
  const name = character.name ?? "The character"
  const facts: string[] = []
  let rested = timePasses(character, 1, false)
  const regen = applyItemRegeneration(rested, 1, options.roll)
  rested = regen.character
  facts.push(...regen.facts)

  const beforeBonus = hitPointsOf(rested)
  const bonusHp = beforeBonus && beforeBonus.current < beforeBonus.maximum ? shortRestDifficultyBonusHp(beforeBonus.maximum, options.difficulty) : 0
  if (bonusHp > 0 && beforeBonus) {
    rested = withHealing(rested, bonusHp)
    const afterBonus = hitPointsOf(rested) ?? beforeBonus
    const gained = afterBonus.current - beforeBonus.current
    if (gained > 0) {
      facts.push(`${name} recovers ${gained} extra hit ${gained === 1 ? "point" : "points"} from Story difficulty, now ${afterBonus.current} of ${afterBonus.maximum}.`)
    }
  }

  const healed = spendHitDice(rested, options.hitDice, options.roll)
  rested = healed.character
  facts.push(...healed.facts)
  // The player chose how many: what they may still spend as the rest ends is told, so no one forgets the dice in hand.
  const still = hitPointsOf(rested)
  if (options.hitDice !== undefined && healed.left > 0 && still && still.current < still.maximum) {
    facts.push(`${name} is at ${still.current} of ${still.maximum} hit points with ${diceWord(healed.left)} to spend as the rest ends.`)
  }

  const uses: Record<string, number> = {}
  for (const [key, used] of Object.entries(rested.featureUses ?? {})) {
    const feature = classFeatureById.get(key)
    const featureLevel = feature && rested.sheet ? classLevelOf(rested.sheet, feature.class) : (rested.sheet?.level ?? 1)
    const recharge = featureRecharge(key, featureLevel)
    const regain = recharge && SHORT.includes(recharge) ? used : (feature?.uses?.shortRestRegain ?? 0)
    if (used - regain > 0) uses[key] = used - regain
    if (feature && regain > 0 && used > 0) facts.push(`${name} regains ${regain === used && regain > 1 ? "all expended uses" : regain === 1 ? "one use" : `${regain} uses`} of ${feature.name}.`)
  }

  let spellSlots = rested.spellSlots
  // A class whose slots come back on a Short Rest (a Warlock's Pact Magic) regains them all; on a multiclass hero with
  // Long-Rest Spellcasting slots too, only the Pact Magic slots at their slot level come back on a Short Rest.
  if (rested.sheet && spellSlots?.some((used) => used > 0)) {
    const slotInfo = multiclassSpellSlots(rested.sheet)
    if (slotInfo.pact) {
      const hasLongRestSlots = slotInfo.spellcasting.some((count) => count > 0)
      if (!hasLongRestSlots) {
        spellSlots = undefined
        facts.push(`${name} regains all expended ${classFeatureById.get("warlock-pact-magic")?.name ?? "Pact Magic"} spell slots.`)
      } else {
        const index = slotInfo.pact.level - 1
        const spentAtLevel = spellSlots[index] ?? 0
        const restored = pactSlotsSpent(rested)
        const remaining = spentAtLevel - restored
        if (remaining > 0) uses[PACT_LONG_REST_SPENT] = remaining
        else delete uses[PACT_LONG_REST_SPENT]
        if (restored > 0) {
          const updated = [...spellSlots]
          updated[index] = remaining
          spellSlots = updated.some((used) => used > 0) ? updated : undefined
          facts.push(`${name} regains ${restored === slotInfo.pact.count ? "all expended" : restored} Pact Magic spell ${restored === 1 ? "slot" : "slots"}.`)
        }
      }
    } else {
      const casting = classById.get(rested.sheet.class)?.spellcasting
      if (casting && SHORT.includes(casting.slotsRestore)) {
        spellSlots = undefined
        facts.push(`${name} regains all expended ${classFeatureById.get(casting.feature)?.name ?? "spell"} spell slots.`)
      }
    }
  }

  const { featureUses: _, spellSlots: __, ...rest } = rested
  rested = { ...rest, ...(Object.keys(uses).length ? { featureUses: uses } : {}), ...(spellSlots?.some((used) => used > 0) ? { spellSlots } : {}) } as T
  // What a class gives as a Short Rest ends, beyond its features' uses: a Wizard's Arcane Recovery (./classes).
  for (const rule of shortRestRules()) {
    const given = rule(rested)
    rested = given.character
    facts.push(...given.facts)
  }
  // The rest spent with an item the hero owns and is not attuned to: the first that can be, in the order owned (./items).
  if (rested.sheet) {
    const attuning = attuneOnShortRest(rested.sheet, casterOf(rested.sheet))
    if (attuning.attuned) {
      rested = { ...rested, sheet: attuning.sheet }
      facts.push(`${name} spends the rest with the ${attuning.attuned} and is now attuned to it.`)
    }
  }
  // An item's uses that come back on a Short Rest (./item-spend).
  if (rested.sheet) {
    const items = itemsRested(rested.sheet, "short")
    rested = { ...rested, sheet: items.sheet }
    facts.push(...items.facts.map((fact) => fact.replace(/^The /, `${name}'s `)))
  }
  if (!facts.length) facts.push(`${name} rests for an hour, and nothing spent comes back.`)
  return { character: rested, facts, ...(healed.gains ? { gains: healed.gains } : {}) }
}

/**
 * A Long Rest by the SRD: at least 8 hours, most of them asleep. The character regains all hit points and every spent
 * Hit Point Die, every spell slot and every feature's uses whatever its recharge, Arcane Recovery among them, and an
 * NPC its day's casts. One level of Exhaustion goes. Temporary Hit Points end, and so do Concentration, which the
 * sleep breaks, and every spell that runs out within 8 hours. The engine keeps no clock, so the rest stands for the dawn:
 * each magic item regains its charges as its data says, rolled with `roll`, and its uses that come back at dawn
 * (./item-spend `itemsRested`). A Human gains Heroic Inspiration by Resourceful.
 *
 * Thalbern at 3 of 11 with 1 Hit Die spent and a Hunter's Mark cast: "Thalbern finishes a Long Rest: 11 of 11 hit
 * points, every Hit Point Die, spell slot and feature use back."
 */
export function longRest<T extends Rester>(
  character: T,
  options: { roll?: (sides: number) => number; startSeconds?: number; wildShapeSwap?: { out: string; into: string } } = {}
): RestResult<T> {
  if (isStable(character)) {
    const woken = wakeStable(coatingsDried(character), 8, options.roll, options.startSeconds)
    return { character: woken.character, facts: woken.facts }
  }
  const refused = unrested(character)
  if (refused) return { character: coatingsDried(character), facts: [refused] }
  const name = character.name ?? "The character"
  const { tempHitPoints: _, hitDiceUsed: __, featureUses: ___, spellSlots: ____, ...rest } = timePasses(character, 8, true)
  let rested = rest as T
  const monsterRest = monsterEffectsOnLongRest(rested as unknown as Parameters<typeof monsterEffectsOnLongRest>[0], { roll: options.roll })
  rested = monsterRest.character as unknown as T
  const maximum = hitPointsOf(rested)?.maximum
  if (maximum !== undefined) rested = withHitPoints(rested, maximum) as T
  const back = rested.sheet ? `every Hit Point Die, ${spellcastingOf(rested)?.slots.some((slots) => slots > 0) ? "spell slot and " : ""}feature use back` : "every daily use back"
  const facts = [`${name} finishes a Long Rest${maximum !== undefined ? `: ${maximum} of ${maximum} hit points` : ""}, ${back}.`, ...monsterRest.facts]
  if (exhaustionOf(rested) > 0) {
    rested = withoutCondition(rested, "exhaustion").character
    const left = exhaustionOf(rested)
    facts.push(left ? `${name}'s Exhaustion falls to level ${left}.` : `${name} is no longer Exhausted.`)
  }
  // What the classes leave beyond the uses given back (Greater Divine Intervention's Long Rests still owed).
  const classed = afterClassLongRest(character, rested)
  rested = classed.character
  facts.push(...classed.facts)
  // Druid Wild Shape: replacing one known form when a Long Rest finishes (SRD 5.2.1, p. 42).
  if (options.wildShapeSwap && rested.sheet) {
    const swapped = swapWildShapeForm(rested.sheet, options.wildShapeSwap.out, options.wildShapeSwap.into)
    if ("sheet" in swapped) {
      rested = { ...rested, sheet: swapped.sheet }
      const outName = monsterById.get(options.wildShapeSwap.out)?.name ?? options.wildShapeSwap.out
      const intoName = monsterById.get(options.wildShapeSwap.into)?.name ?? options.wildShapeSwap.into
      facts.push(`${name} replaces ${outName} with ${intoName} among their known Wild Shape forms.`)
    }
  }
  // A Human's Resourceful: Heroic Inspiration as the rest ends, kept where they already have it, since no one holds two.
  const resourceful = longRestInspiration(rested)
  if (resourceful && !hasHeroicInspiration(rested)) {
    rested = withHeroicInspiration(rested)
    facts.push(`${name} gains Heroic Inspiration by ${resourceful}.`)
  }
  if (rested.sheet) {
    const items = itemsRested(rested.sheet, "long", options.roll)
    rested = { ...rested, sheet: items.sheet }
    facts.push(...items.facts.map((fact) => fact.replace(/^The /, `${name}'s `)))
  }
  return { character: rested, facts }
}

/** The kinds of rest. */
export const restKinds = ["short", "long"] as const
export type RestKind = (typeof restKinds)[number]

/**
 * A party's rest: every hero takes it, and no one else. Everyone comes back as the rest left them, with what each
 * regained in words, by the hero's id. The dead and those at 0 hit points gain nothing, and are told so.
 * On a Long Rest, any Druid's Wild Companion familiar disappears, and optional `wildShapeSwaps` swap one known form.
 * On a Short Rest `hitDiceToSpend` holds, by hero id, how many Hit Point Dice each player chose: 0 leaves them for the
 * player to spend as the rest ends (`hitDiceOffered`). A hero left out of it has the engine choose, as an AI companion does.
 */
export function partyRest<T extends Rester & { id: string; master?: Master; fled?: true }>(
  characters: readonly T[],
  kind: RestKind,
  roll: (sides: number) => number,
  options: { startSeconds?: number; wildShapeSwaps?: Record<string, { out: string; into: string }>; hitDiceToSpend?: Readonly<Record<string, number>>; difficulty?: DifficultyMode } = {}
): { characters: T[]; rested: { id: string; facts: string[]; recovery?: Recovery }[] } {
  const rested: { id: string; facts: string[]; recovery?: Recovery }[] = []
  const finishedLong = new Set<string>()
  let after = characters.map((character) => {
    if (character.type !== "pc") return character
    const result =
      kind === "long"
        ? longRest(character, { roll, startSeconds: options.startSeconds, wildShapeSwap: options.wildShapeSwaps?.[character.id] })
        : shortRest(character, { roll, startSeconds: options.startSeconds, hitDice: options.hitDiceToSpend?.[character.id], difficulty: options.difficulty })
    if (kind === "long" && !unrested(character)) finishedLong.add(character.id)
    const from = hitPointsOf(character)?.current
    const to = hitPointsOf(result.character)?.current
    const recovery = from !== undefined && to !== undefined && (to > from || finishedLong.has(character.id))
      ? { kind, target: character.id, from, to, ...(result.gains ? { gains: result.gains } : {}) }
      : undefined
    rested.push({ id: character.id, facts: result.facts, ...(recovery ? { recovery } : {}) })
    return result.character
  })
  if (kind === "long" && finishedLong.size) {
    after = after.map((character) => {
      if (character.master?.summoned && character.master.spell === "wild-companion" && finishedLong.has(character.master.id) && !character.fled) {
        const masterRest = rested.find((entry) => entry.id === character.master?.id)
        masterRest?.facts.push(`${character.name ?? "The Wild Companion"} vanishes as the Long Rest finishes.`)
        return { ...character, fled: true as const }
      }
      return character
    })
  }
  return { characters: after, rested }
}

export { swapWildShapeForm, wildShapeSwapOptions }

/**
 * The heroes whose players choose their own Hit Point Dice on a Short Rest, each at 0 for `partyRest`: every hero a
 * player controls. An AI companion is left out, so the engine chooses theirs.
 */
export const playersChooseHitDice = (characters: readonly { id: string; type: string; controlledBy?: string }[]): Record<string, number> =>
  Object.fromEntries(characters.filter((character) => character.type === "pc" && character.controlledBy !== "ai").map((character) => [character.id, 0]))

/** A rest's name for the story: "Short Rest". */
export const restName = (kind: RestKind): string => (kind === "long" ? "Long Rest" : "Short Rest")

/**
 * Memorize Spell (Wizard, level 5): when a Short Rest ends, the Wizard may swap one prepared spell of level 1 or higher
 * for another of level 1 or higher from the spellbook. The sheet with the swap, or the reason it cannot be made. The
 * player chooses it as the rest ends: Lyra at level 5 may put Magic Missile away for Shield, when Shield is in her book.
 */
export function memorizeSpell(sheet: Sheet, out: string, into: string): { sheet: Sheet } | { problem: string } {
  if (!deriveSheet(sheet).classFeatures.includes("wizard-memorize-spell")) return { problem: "Only a Wizard of level 5 or higher has Memorize Spell." }
  const prepared = sheet.spells ?? []
  const name = (id: string) => spellById.get(id)?.name ?? id
  if (!prepared.includes(out) || (spellById.get(out)?.level ?? 0) < 1) return { problem: `${name(out)} is not a prepared spell of level 1 or higher.` }
  if (!(sheet.spellbook ?? []).includes(into) || (spellById.get(into)?.level ?? 0) < 1) return { problem: `${name(into)} is not a spell of level 1 or higher in the spellbook.` }
  if (prepared.includes(into)) return { problem: `${name(into)} is already prepared.` }
  const swapped: Sheet = { ...sheet, spells: prepared.map((id) => (id === out ? into : id)) }
  const faults = sheetProblems(swapped)
  return faults.length ? { problem: faults.join("; ") } : { sheet: swapped }
}

const PREPARED_SPELLS_BEAT = "Prepared Spells"
const MEMORIZE_SPELL_BEAT = "Memorize Spell"

// SRD 5.2.1 Changing Your Prepared Spells:
// - Cleric (p. 35), Druid (p. 40), Wizard (p. 78): replace any prepared spells on a Long Rest (Wizard from spellbook).
// - Paladin (p. 55), Ranger (p. 59): replace 1 prepared spell on a Long Rest.
// - Wizard Memorize Spell (level 5, p. 79): replace 1 prepared spell from spellbook on a Short Rest.
// - Bard, Sorcerer, Warlock: replace spells only on level-up, not on a rest.
const LONG_REST_SWAP_ALL = new Set(["cleric", "druid", "wizard"])
const LONG_REST_SWAP_ONE = new Set(["paladin", "ranger"])

/** What a rest offers a prepared caster: the class, swap cap, current prepared list, always-prepared spells, and eligible choices. */
export type RestSpellOffer = {
  rest: RestKind
  classId: string
  className: string
  /** Maximum number of prepared spells that may be swapped out on this rest. */
  maxSwaps: number
  /** Currently prepared swappable spells. */
  prepared: string[]
  /** Spells always prepared by class/subclass/species features (shown for context, never swapped out). */
  alwaysPrepared: string[]
  /** Eligible spells (level 1..highest slot level for this class, excluding always-prepared spells) that may be prepared. */
  available: string[]
}

function highestClassSlotLevel(classId: string, level: number): number {
  const row = classById.get(classId)?.levels[level - 1]
  const slots = row?.spellSlots
  if (!slots) return 0
  let highest = 0
  for (let i = 0; i < slots.length; i++) {
    if ((slots[i] ?? 0) > 0) highest = i + 1
  }
  return highest
}

/**
 * Every class on `sheet` that may change prepared spells when `kind` rest finishes (SRD 5.2.1).
 * Returns offers only when the class has prepared spells and at least one alternative spell is available to swap in.
 */
export function restSpellOptions(sheet: Sheet, kind: RestKind, classId?: string): RestSpellOffer[] {
  const derived = deriveSheet(sheet)
  const entries =
    sheet.classes && sheet.classes.length > 0
      ? sheet.classes.map((entry) => ({ id: entry.id, level: entry.level, spells: entry.spells }))
      : [{ id: sheet.class, level: sheet.level, spells: sheet.spells }]
  const perClass = Boolean(sheet.classes && sheet.classes.length > 1 && sheet.classes.some((entry) => entry.spells !== undefined))
  const flatSwappable = new Set(sheet.spells ?? [])
  const perClassSwappable = new Set(entries.flatMap((entry) => entry.spells ?? []))
  const allSwappable = perClass ? perClassSwappable : flatSwappable
  const alwaysPrepared = derived.preparedSpells.filter((id) => !allSwappable.has(id))
  const alwaysSet = new Set(alwaysPrepared)

  const offers: RestSpellOffer[] = []
  for (const entry of entries) {
    if (classId && entry.id !== classId) continue
    const cls = classById.get(entry.id)
    if (!cls?.spellcasting) continue
    const isShortMemorize = kind === "short" && entry.id === "wizard" && derived.classFeatures.includes("wizard-memorize-spell")
    const isLongAll = kind === "long" && LONG_REST_SWAP_ALL.has(entry.id)
    const isLongOne = kind === "long" && LONG_REST_SWAP_ONE.has(entry.id)
    if (!isShortMemorize && !isLongAll && !isLongOne) continue

    const highest = highestClassSlotLevel(entry.id, entry.level)
    if (highest < 1) continue

    const rawPrepared = perClass
      ? (entry.spells ?? [])
      : entries.length === 1
        ? (sheet.spells ?? [])
        : (sheet.spells ?? []).filter((id) => {
            const spell = spellById.get(id)
            if (!spell || spell.level < 1 || spell.level > highest) return false
            if (cls.spellcasting?.ritualFromSpellbook) return (sheet.spellbook ?? []).includes(id)
            return spell.classes.includes(entry.id)
          })
    if (rawPrepared.length === 0) continue

    const available = cls.spellcasting.ritualFromSpellbook
      ? (sheet.spellbook ?? []).filter((id) => {
          const spell = spellById.get(id)
          return Boolean(spell && spell.level >= 1 && spell.level <= highest && !alwaysSet.has(id))
        })
      : allSrdSpells
          .filter((spell) => spell.level >= 1 && spell.level <= highest && spell.classes.includes(entry.id) && !alwaysSet.has(spell.id))
          .map((spell) => spell.id)

    const preparedSet = new Set(rawPrepared)
    const hasAlternative = available.some((id) => !preparedSet.has(id))
    if (!hasAlternative) continue

    offers.push({
      rest: kind,
      classId: entry.id,
      className: cls.name,
      maxSwaps: isLongAll ? rawPrepared.length : 1,
      prepared: [...rawPrepared],
      alwaysPrepared,
      available: [...new Set(available)].sort((a, b) => {
        const sa = spellById.get(a)
        const sb = spellById.get(b)
        const levelDiff = (sa?.level ?? 0) - (sb?.level ?? 0)
        return levelDiff !== 0 ? levelDiff : (sa?.name ?? a).localeCompare(sb?.name ?? b)
      }),
    })
  }
  return offers
}

/**
 * Apply a new prepared spell list for a hero finishing a Short or Long Rest (SRD 5.2.1).
 * Validates exact count, eligible list/spellbook, swap cap (1 for Paladin/Ranger/Memorize Spell), and `sheetProblems`.
 */
export function prepareSpellsOnRest(
  sheet: Sheet,
  kind: RestKind,
  spells: readonly string[],
  classId?: string
): { sheet: Sheet; added: string[]; removed: string[]; classId: string; className: string } | { problem: string } {
  const offer = restSpellOptions(sheet, kind, classId)[0]
  if (!offer) {
    return {
      problem:
        kind === "short"
          ? "Only a Wizard of level 5 or higher can swap a prepared spell on a Short Rest (Memorize Spell)."
          : "This hero cannot change prepared spells on a Long Rest.",
    }
  }
  const unique = [...new Set(spells)]
  if (unique.length !== spells.length) return { problem: "A prepared spell cannot be listed twice." }
  if (unique.length !== offer.prepared.length) {
    return { problem: `${offer.className} prepares ${offer.prepared.length} spell${offer.prepared.length === 1 ? "" : "s"}, not ${unique.length}.` }
  }
  const availableSet = new Set(offer.available)
  for (const id of unique) {
    if (!availableSet.has(id)) {
      const name = spellById.get(id)?.name ?? id
      return { problem: `${name} is not available to prepare for ${offer.className}.` }
    }
  }
  const oldSet = new Set(offer.prepared)
  const nextSet = new Set(unique)
  const removed = offer.prepared.filter((id) => !nextSet.has(id))
  const added = unique.filter((id) => !oldSet.has(id))
  if (removed.length > offer.maxSwaps) {
    return {
      problem:
        kind === "short"
          ? "Memorize Spell replaces at most 1 prepared spell on a Short Rest."
          : `${offer.className} can replace at most ${offer.maxSwaps} prepared spell${offer.maxSwaps === 1 ? "" : "s"} on a Long Rest.`,
    }
  }
  if (added.length === 0 && removed.length === 0) {
    return { sheet, added: [], removed: [], classId: offer.classId, className: offer.className }
  }

  let updated: Sheet
  const perClass = Boolean(sheet.classes && sheet.classes.length > 1 && sheet.classes.some((entry) => entry.spells !== undefined))
  if (perClass && sheet.classes) {
    updated = {
      ...sheet,
      classes: sheet.classes.map((entry) => (entry.id === offer.classId ? { ...entry, spells: unique } : entry)),
    }
  } else if (sheet.classes && sheet.classes.length > 1) {
    // Multiclass flat `sheet.spells`: replace only this class's removed spells with its added spells.
    const removedSet = new Set(removed)
    const kept = (sheet.spells ?? []).filter((id) => !removedSet.has(id))
    updated = { ...sheet, spells: [...kept, ...added] }
  } else {
    updated = { ...sheet, spells: unique }
  }

  const faults = sheetProblems(updated)
  if (faults.length) return { problem: faults.join("; ") }
  return { sheet: updated, added, removed, classId: offer.classId, className: offer.className }
}

/**
 * Whether a Short or Long Rest on this turn offers `heroId` a prepared-spell change (Long Rest for Cleric/Druid/Wizard/Paladin/Ranger,
 * or Short Rest for a Wizard with Memorize Spell). Cleared once the hero submits a change or combat begins.
 */
export function restSpellsOffered<T extends RestHero>(turn: RestTurn<T>, heroId: string): RestSpellOffer | undefined {
  const hero = turn.characters.find((character) => character.id === heroId)
  if (!hero || hero.type !== "pc" || hero.controlledBy === "ai" || unrested(hero) || !hero.sheet) return undefined
  if (inCombat({ mode: turn.mode, characters: turn.characters })) return undefined
  const story = turn.story ?? []
  const hasLong = story.some((beat) => beat.kind === "feature" && beat.character === heroId && beat.name === restName("long"))
  const hasShort = story.some((beat) => beat.kind === "feature" && beat.character === heroId && beat.name === restName("short"))
  if (hasLong && !story.some((beat) => beat.kind === "feature" && beat.character === heroId && beat.name === PREPARED_SPELLS_BEAT)) {
    const offer = restSpellOptions(hero.sheet, "long")[0]
    if (offer) return offer
  }
  if (hasShort && !story.some((beat) => beat.kind === "feature" && beat.character === heroId && beat.name === MEMORIZE_SPELL_BEAT)) {
    const offer = restSpellOptions(hero.sheet, "short")[0]
    if (offer) return offer
  }
  return undefined
}

/**
 * Apply a player's chosen prepared spells offered after a Short or Long Rest (`restSpellsOffered`).
 * Returns the updated hero and a StoryBeat when spells changed, or a `{ problem }` when refused.
 */
export function applyOfferedRestSpells<T extends RestHero>(
  turn: RestTurn<T>,
  heroId: string,
  spells: readonly string[],
  classId?: string
):
  | { problem: string }
  | {
      character: T
      added: string[]
      removed: string[]
      beat?: { kind: "feature"; by: { step: "reply"; character: string }; character: string; name: string; text: string }
    } {
  const hero = turn.characters.find((character) => character.id === heroId)
  if (!hero || !hero.sheet) return { problem: "That hero is not here." }
  const offered = restSpellsOffered(turn, heroId)
  if (!offered) {
    return { problem: `${hero.name ?? "This hero"} cannot swap prepared spells right now. Prepared spells change when a rest finishes.` }
  }
  const applied = prepareSpellsOnRest(hero.sheet, offered.rest, spells, classId ?? offered.classId)
  if ("problem" in applied) return applied
  if (!applied.added.length && !applied.removed.length) {
    return { character: hero, added: [], removed: [] }
  }
  const spellName = (id: string) => spellById.get(id)?.name ?? id
  const who = hero.name ?? "The hero"
  const beatName = offered.rest === "short" ? MEMORIZE_SPELL_BEAT : PREPARED_SPELLS_BEAT
  const text =
    applied.added.length === 1 && applied.removed.length === 1
      ? `${who} prepares ${spellName(applied.added[0])} in place of ${spellName(applied.removed[0])}.`
      : `${who} updates their prepared spells: prepares ${applied.added.map(spellName).join(", ")} in place of ${applied.removed.map(spellName).join(", ")}.`
  return {
    character: { ...hero, sheet: applied.sheet },
    added: applied.added,
    removed: applied.removed,
    beat: { kind: "feature", by: { step: "reply", character: heroId }, character: heroId, name: beatName, text },
  }
}
