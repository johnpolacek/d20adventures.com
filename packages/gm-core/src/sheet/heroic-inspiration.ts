import { z } from "zod"
import { resolveAttack } from "./attack"
import { type CheckResult, resolveCheck } from "./check"
import { type AttackRescue, type CheckRule, type ClassRules, classD20Floor, classTotalFloor, type SaveRule } from "./class-rules"
import { failureCosts } from "./save-rules"
import { areEnemies } from "./sides"

/**
 * Heroic Inspiration (SRD 5.2.1 pp. 8 and 183): a hero has it or does not, never two, and may expend it to reroll any
 * one die immediately after rolling it, using the new roll. Kept on the character as `heroicInspiration`. It is given
 * by a Human's Resourceful as a Long Rest ends (./rest), and by a Champion's Heroic Warrior as each round of a fight
 * turns (./classes/fighter). The SRD 5.2.1 has no Musician feat, and no Epic Boon gives it.
 *
 * A player chooses when to spend their own hero's. On a d20 they throw themselves and that fails, the roll card offers
 * Keep the Roll or Spend Heroic Inspiration. Spending throws the lowest d20 again, and the engine takes the new dice
 * with the one set aside (../orchestration/adventure `resolvePlayerRollResult`, `rerolled`). The engine never spends a
 * player's hero's on its own, not on a save, check or attack it rolls for them.
 *
 * For a character the engine plays, an AI companion or an NPC, it spends it by a plain rule, as a careful player would:
 * the d20 of their own attack roll that missed an enemy, or of their own check or save that failed where the failure
 * costs them something (harm, a condition, the spell they hold, a step toward death), and where a new d20 could still
 * turn it. Every other rescue is asked first, so it is spent only when none of them turned the roll. One reroll, of the
 * lowest d20 where two were rolled, and the new roll stands.
 */

export const HEROIC_INSPIRATION = "heroic-inspiration"
const NAME = "Heroic Inspiration"

type Inspired = { heroicInspiration?: true }

/**
 * Whether the engine chooses when a character spends Heroic Inspiration: an AI companion or an NPC. A player's own hero
 * spends it only when the player says so.
 */
export const engineSpendsInspiration = (character: object): boolean => {
  const { type, controlledBy } = character as { type?: string; controlledBy?: string }
  return controlledBy === "ai" || type === "npc"
}

// Whether the plain rule may spend a character's Heroic Inspiration: they hold it, and the engine plays them.
const spendable = (character: object): boolean => hasHeroicInspiration(character) && engineSpendsInspiration(character)

/** Whether a character has Heroic Inspiration. */
export const hasHeroicInspiration = (character: object): boolean => !!(character as Inspired).heroicInspiration

/** A character with Heroic Inspiration. One who has it already gains nothing: no one holds two. */
export const withHeroicInspiration = <T extends object>(character: T): T => (hasHeroicInspiration(character) ? character : { ...character, heroicInspiration: true })

/** A character with their Heroic Inspiration expended. */
export function withoutHeroicInspiration<T extends object>(character: T): T {
  if (!hasHeroicInspiration(character)) return character
  const { heroicInspiration: _, ...rest } = character as T & Inspired
  return rest as T
}

/**
 * A player spends their own hero's Heroic Inspiration on a d20 they threw and saw fail: `rerolled` is the die they set
 * aside, and the dice the roll is resolved with already hold the new one. The hero comes back with it expended, with
 * the words that tell it, for a feature beat before the roll's own. A hero who does not hold it is refused, as is a
 * die that is not a d20's.
 *
 * Branka throws a 4 on a save and spends it: "Branka expends Heroic Inspiration and rolls the d20 again, setting aside
 * the 4."
 */
export function spendOnThrow<T extends { name?: string }>(character: T, rerolled: number): { problem: string } | { character: T; name: string; text: string } {
  const who = character.name ?? "The hero"
  if (!hasHeroicInspiration(character)) return { problem: `${who} has no Heroic Inspiration to spend.` }
  if (!Number.isInteger(rerolled) || rerolled < 1 || rerolled > 20) return { problem: "The die set aside is a whole number from 1 to 20." }
  return { character: withoutHeroicInspiration(character), name: NAME, text: `${who} expends Heroic Inspiration and rolls the d20 again, setting aside the ${rerolled}.` }
}

// The d20s with the lowest rerolled: with Advantage it is the one not kept, with Disadvantage the one kept, and either
// way the reroll that may lift the roll most.
function rerolled(dice: readonly number[], d20: () => number): number[] {
  const lowest = dice.indexOf(Math.min(...dice))
  return dice.map((die, index) => (index === lowest ? d20() : die))
}

// A failed check or save with its lowest d20 rolled again: what was added to it is kept, a Bardic Inspiration die among it.
function checkRerolled(result: CheckResult, d20: () => number, floors: { least?: number; leastTotal?: number } = {}): CheckResult {
  const adds = [...(result.adds ?? []), ...(result.inspired !== undefined ? [{ from: "Bardic Inspiration", amount: result.inspired }] : [])]
  return resolveCheck({ dice: rerolled(result.dice, d20), bonus: result.bonus, dc: result.dc, mode: result.mode, adds, ...floors })
}

// Whether a new d20 could turn a failed check or save: a 20 with what was added meets the DC.
const turnable = (result: CheckResult): boolean => 20 + result.bonus + (result.adds ?? []).reduce((sum, add) => sum + add.amount, 0) + (result.inspired ?? 0) >= result.dc

const inspiredSave: SaveRule = ({ character, result, stakes, d20 }) => {
  if (!spendable(character) || !failureCosts(character, stakes) || !turnable(result)) return undefined
  return { result: checkRerolled(result, d20), feature: HEROIC_INSPIRATION, name: NAME }
}

const inspiredCheck: CheckRule = ({ character, check, result, roll, staked }) => {
  // A save is answered by `inspiredSave`, after every other rescue of a save.
  if (!staked || check.kind === "save" || !spendable(character) || !turnable(result)) return undefined
  const floor = classD20Floor(character, check)
  const total = classTotalFloor(character, check)
  const again = checkRerolled(result, () => roll(20), { ...(floor !== undefined ? { least: floor } : {}), ...(total !== undefined ? { leastTotal: total } : {}) })
  return { result: again, after: (spender) => withoutHeroicInspiration(spender) }
}

const inspiredAttack: AttackRescue = {
  feature: HEROIC_INSPIRATION,
  name: NAME,
  rescue: ({ attacker, target, roll, extra, d20 }) => {
    if (!spendable(attacker) || !areEnemies(attacker, target)) return undefined
    const again = resolveAttack({ dice: rerolled(roll.dice, d20), bonus: roll.bonus, armorClass: roll.armorClass, mode: roll.mode, adds: roll.adds, criticalFrom: roll.criticalFrom })
    const total = again.total + extra
    return { ...again, total, hit: again.critical || (again.natural !== 1 && total >= again.armorClass) }
  },
  spend: (attacker) => withoutHeroicInspiration(attacker),
  words: (name, first, now) =>
    `${name}'s attack misses (${first.total} against Armor Class ${first.armorClass}), and ${name} expends Heroic Inspiration to roll the d20 again: ${now.total}, ${now.hit ? "a hit" : "still a miss"}.`,
}

/** Heroic Inspiration's plain rule, read after every class's and feat's rescue (./classes). */
export const heroicInspirationRules: ClassRules = {
  class: HEROIC_INSPIRATION,
  saves: [inspiredSave],
  checks: [inspiredCheck],
  attackRescues: [inspiredAttack],
}

/**
 * Engine-bounded Roleplay Heroic Inspiration award (SRD 5.2.1 pp. 8 & 183):
 * - Earned when a hero genuinely plays to their background, origin, bond, or class ethos in play.
 * - Never stacks above 1; if the hero already holds Heroic Inspiration, they may pass the new one to a
 *   living present ally who does not have it (SRD 5.2.1 p. 183).
 * - Per-scene rate limit: at most one roleplay award per hero per encounter.
 * - Unearned player begs (`begged: true`) or empty trait/reason claims are always refused.
 */
export const roleplayInspirationAwardSchema = z.object({
  heroId: z.string().min(1).describe("The id of the hero who earned Heroic Inspiration through genuine roleplay."),
  trait: z.string().min(1).max(100).describe("The hero's background, species, class ethos, bond, or origin trait they acted on."),
  reason: z.string().min(1).max(200).describe("One concise sentence naming the concrete roleplay act this round."),
  passToHeroId: z.string().min(1).optional().describe("Optional living ally PC id to pass Heroic Inspiration to when heroId already holds it (SRD 5.2.1 p. 183)."),
  begged: z.boolean().optional().describe("Set true if the player merely asked or begged for Inspiration without earning it in character; the engine refuses begged awards."),
})

export type RoleplayInspirationAward = z.infer<typeof roleplayInspirationAwardSchema>

export type RoleplayInspirationResult<T extends { id: string; name?: string; type?: string; dead?: boolean; fled?: boolean; heroicInspiration?: true }> =
  | {
      granted: true
      recipientId: string
      passedFromId?: string
      characters: T[]
      awardedInEncounter: Record<string, string[]>
      text: string
    }
  | {
      granted: false
      problem: string
      characters: T[]
      awardedInEncounter: Record<string, string[]>
    }

export function awardRoleplayInspiration<T extends { id: string; name?: string; type?: string; dead?: boolean; fled?: boolean; heroicInspiration?: true }>(args: {
  characters: readonly T[]
  encounterId: string
  award: RoleplayInspirationAward
  awardedInEncounter?: Readonly<Record<string, readonly string[]>>
}): RoleplayInspirationResult<T> {
  const { characters, encounterId, award } = args
  const baseTracker: Record<string, string[]> = {}
  for (const [enc, ids] of Object.entries(args.awardedInEncounter ?? {})) {
    baseTracker[enc] = [...ids]
  }
  const fail = (problem: string): RoleplayInspirationResult<T> => ({
    granted: false,
    problem,
    characters: [...characters],
    awardedInEncounter: baseTracker,
  })

  if (award.begged) {
    return fail("Heroic Inspiration must be earned through genuine roleplay, never granted on request.")
  }
  const trait = award.trait.trim()
  const reason = award.reason.trim()
  if (trait.length < 3 || reason.length < 5) {
    return fail("Roleplay Heroic Inspiration requires a concrete hero trait and roleplay reason.")
  }

  const hero = characters.find((c) => c.id === award.heroId && c.type === "pc" && !c.dead && !c.fled)
  if (!hero) {
    return fail(`No active hero found for id "${award.heroId}".`)
  }

  const sceneAwards = baseTracker[encounterId] ?? []
  if (sceneAwards.includes(hero.id)) {
    return fail(`${hero.name ?? hero.id} has already earned roleplay Heroic Inspiration in this encounter.`)
  }

  const nextTracker: Record<string, string[]> = {
    ...baseTracker,
    [encounterId]: [...sceneAwards, hero.id],
  }

  // SRD 5.2.1 p. 183: cannot hold more than one; may pass to an ally who lacks it.
  if (hasHeroicInspiration(hero)) {
    if (!award.passToHeroId || award.passToHeroId === hero.id) {
      return fail(`${hero.name ?? hero.id} already holds Heroic Inspiration and cannot stack a second one (specify an ally without it to pass it).`)
    }
    const ally = characters.find((c) => c.id === award.passToHeroId && c.type === "pc" && !c.dead && !c.fled)
    if (!ally) {
      return fail(`Cannot pass Heroic Inspiration: no active ally hero found for id "${award.passToHeroId}".`)
    }
    if (hasHeroicInspiration(ally)) {
      return fail(`Cannot pass Heroic Inspiration: ${ally.name ?? ally.id} already holds Heroic Inspiration.`)
    }
    const nextChars = characters.map((c) => (c.id === ally.id ? withHeroicInspiration(c) : c))
    return {
      granted: true,
      recipientId: ally.id,
      passedFromId: hero.id,
      characters: nextChars,
      awardedInEncounter: nextTracker,
      text: `${hero.name ?? hero.id} earns Heroic Inspiration (${trait}: ${reason}) and passes it to ${ally.name ?? ally.id}.`,
    }
  }

  const nextChars = characters.map((c) => (c.id === hero.id ? withHeroicInspiration(c) : c))
  return {
    granted: true,
    recipientId: hero.id,
    characters: nextChars,
    awardedInEncounter: nextTracker,
    text: `${hero.name ?? hero.id} earns Heroic Inspiration for acting on their ${trait}: ${reason}`,
  }
}
