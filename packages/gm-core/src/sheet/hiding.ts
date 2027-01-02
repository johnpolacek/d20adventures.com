import type { StoryBeat, StoryBy } from "../story/beats"
import { hasFled, isDown, isIncapacitated } from "../utils/turn-actors"
import type { RequiredRoll } from "../validations/roll-requirement-schema"
import { checkModesFromActions, HIDE_DC, HIDE_ROLL } from "./actions"
import { blockOf } from "./blocks"
import { type Check, combineModes, type Roller, sheetModes } from "./check"
import { classCheckBonus, classCheckModes } from "./class-rules"
import { type Afflicted, checkModesFrom, d20Penalty, hiddenEntry, hideRolled, isHidden } from "./conditions"
import { deriveSheet } from "./derive"
import type { ConditionChange } from "./harm"
import { itemPerceptionDisadvantageAgainst } from "./item-effects"
import { areEnemies, sideOf } from "./sides"
import type { EncounterFloor } from "./placement"
import { canSee, type Lighting, sightCheckModes } from "./sight"
import { coverBetween, feetBetween, placedOf } from "./space"

/**
 * Finding one who hides, as the rules have it (SRD 5.2.1: the Hide action, the Search action, Passive Perception).
 *
 * A Hide's Stealth total is kept on the condition it gives (`dc`): "the DC for a creature to find you with a Wisdom
 * (Perception) check". The hider stops being hidden when an enemy finds them, and an enemy finds them in two ways:
 * - Its Passive Perception, 10 plus its Perception bonus, meets the total. It notices with no roll: as the hider hides,
 *   or as it comes into a scene where they already hide.
 * - It gives its action to Search, and its Wisdom (Perception) check meets the total.
 *
 * A bystander (./sides `none`) finds a hero as an enemy does. Silas and the elves are no one's foes at the pier until
 * blades are out, and Poppen hides from them all the same.
 *
 * A Hide that fails is heard or seen by whoever's Passive Perception meets its total. Where no one's does, a hero who
 * was already out of sight stays so: the scene opened with them hidden (`startsHidden`), before any roll. The low total
 * is then what finds them.
 *
 * Either way a watcher on the floor must see where the hider is, or be near enough to hear them (`HEARS_FEET`).
 *
 * Found by one, a hider is hidden from no one: the condition is one thing, borne or not. An attack roll and a spell
 * cast end it too (./actions `afterRoll`), and a sound louder than a whisper, which the read of a turn hears.
 *
 * Thalbern hides with a total of 15. The Owlbear's Passive Perception is 15, so it notices him at once. With 17 it
 * does not, and to find him it Searches: a d20 + 5 that needs 17.
 */

const PERCEPTION: Check = { kind: "skill", skill: "perception" }

/** The Search action's roll by name, on screen and in the story. */
export const SEARCH_ROLL = "Search (Perception)"

/** What the finding rules read of a character. */
export type Hider = Afflicted & Roller & { id: string; name: string }

/** Noticed with no roll: who noticed whom, by the Passive Perception that met the Stealth total. */
export type Noticed = { by: string; of: string; passive: number; total: number }

// Up, here and able to act: one who can notice or look.
const alert = (character: Hider): boolean => !isDown(character) && !hasFled(character) && !isIncapacitated(character)

/**
 * Passive Perception: 10 plus the Perception bonus, as the sheet or the stat block gives it, with 5 more for Advantage
 * on such checks and 5 less for Disadvantage (a Poisoned creature's), and Exhaustion's penalty taken off.
 */
export function passivePerception(character: Hider, present?: readonly Afflicted[], lighting?: Lighting, target?: Hider): number {
  const printed = character.sheet ? deriveSheet(character.sheet).passivePerception : character.type === "npc" ? blockOf(character)?.senses.passivePerception : undefined
  const sources = [
    ...checkModesFrom(character, PERCEPTION, present, lighting),
    ...sightCheckModes(character, PERCEPTION, "sight", present, lighting),
    ...itemPerceptionDisadvantageAgainst(target?.sheet),
  ]
  const mode = combineModes(sources.map((source) => source.mode))
  return (printed ?? 10) - d20Penalty(character) + (mode === "advantage" ? 5 : mode === "disadvantage" ? -5 : 0)
}

/** The Stealth total one hidden made, which a Perception check must meet to find them. One hidden before totals were kept has the Hide's own 15. */
export const hideTotal = (character: Afflicted): number => character.conditions?.find(hiddenEntry)?.dc ?? HIDE_DC

/** Whether one would give a hider away on finding them: an enemy, or a bystander where the hider is with the party. */
export const watchesFor = (seeker: Hider, hider: Hider): boolean => areEnemies(seeker, hider) || (sideOf(seeker) === "none" && sideOf(hider) === "party")

/** Who hides from a character: those here hidden by the Hide action whom it watches for. */
export const hiddenFrom = <T extends Hider>(seeker: Hider, everyone: readonly T[]): T[] =>
  everyone.filter((other) => other.id !== seeker.id && watchesFor(seeker, other) && isHidden(other) && !isDown(other) && !hasFled(other))

const withTotal = <T extends Hider>(character: T, total: number): T => ({
  ...character,
  conditions: (character.conditions ?? []).map((entry) => (hiddenEntry(entry) ? { ...entry, dc: total } : entry)),
})

/** One found: the Hide's Invisible ends, and one a spell or a feature gave stays. */
export function found<T extends Hider>(character: T): T {
  const conditions = (character.conditions ?? []).filter((entry) => !hiddenEntry(entry))
  const { conditions: _, ...rest } = character
  return (conditions.length ? { ...rest, conditions } : rest) as T
}

/** How near one hears another who moves quietly, in feet, whatever stands between them. */
export const HEARS_FEET = 30

// Whether a watcher could notice a hider where they both stand: nothing solid wholly between them and light enough to see
// by, or close enough to hear. The Hide's own Invisible is what is being seen past. With no place known, it could.
function couldNotice<T extends Hider>(watcher: T, hider: T, everyone: readonly T[], floor?: EncounterFloor, lighting?: Lighting): boolean {
  const from = placedOf(watcher)
  const to = placedOf(hider)
  if (!from || !to || (feetBetween(watcher, hider) ?? 0) <= HEARS_FEET) return true
  if (floor && coverBetween(floor.solids, from, to, [], "space", floor.levels) === "total") return false
  return canSee(watcher, found(hider), everyone, lighting)
}

// The watcher whose Passive Perception meets a hider's total, the sharpest of them, or none.
function noticer<T extends Hider>(hider: T, everyone: readonly T[], lighting?: Lighting, floor?: EncounterFloor, total = hideTotal(hider)): Noticed | undefined {
  return everyone
    .filter((other) => other.id !== hider.id && watchesFor(other, hider) && alert(other) && couldNotice(other, hider, everyone, floor, lighting))
    .map((other) => ({ by: other.id, of: hider.id, passive: passivePerception(other, everyone, lighting, hider), total }))
    .filter((seen) => seen.passive >= total)
    .sort((a, b) => b.passive - a.passive)[0]
}

const named = (everyone: readonly Hider[], id: string): string => everyone.find((character) => character.id === id)?.name ?? id

/** A notice in a line for the screen: "The Owlbear notices Thalbern. Passive Perception 15 against Stealth 15." */
export const noticeText = (seen: Noticed, everyone: readonly Hider[]): string =>
  `${named(everyone, seen.by)} notices ${named(everyone, seen.of)}. Passive Perception ${seen.passive} against Stealth ${seen.total}.`

/** A notice as an entry of the story, told after the roll that brought it. None when no one noticed. */
export const noticeBeats = (by: StoryBy, seen: Noticed | undefined, everyone: readonly Hider[]): StoryBeat[] =>
  seen ? [{ kind: "feature", by, character: seen.by, name: "Passive Perception", sensed: "hider", text: noticeText(seen, everyone), target: seen.of }] : []

// A notice as a fact for the one who tells the story.
const noticeFact = (seen: Noticed, everyone: readonly Hider[]): string =>
  `${named(everyone, seen.by)} notices ${named(everyone, seen.of)} without searching: a Passive Perception of ${seen.passive} meets the Stealth total of ${seen.total}. ${named(everyone, seen.of)} is not hidden.`

/**
 * The roll the Search action asks for: a Wisdom (Perception) check against the lowest Stealth total among those who
 * hide from the searcher. None when no one hides from them. What it finds is settled by `hidingAfterRoll`: everyone
 * whose total the check meets. `strangers` are heroes who hide and whom the searcher has not met (./strangers).
 */
export function searchRoll<T extends Hider>(character: T, everyone: readonly T[], lighting?: Lighting, strangers: readonly string[] = []): Extract<RequiredRoll, { check: Check }> | undefined {
  const hidden = [...hiddenFrom(character, everyone), ...everyone.filter((other) => strangers.includes(other.id))]
  if (!hidden.length) return undefined
  // Every source the read of a turn counts for a check: the sheet, the class, the conditions borne, an ally's Help, and lighting.
  const sources = [
    ...sheetModes(character, PERCEPTION),
    ...classCheckModes(character, PERCEPTION),
    ...checkModesFrom(character, PERCEPTION, everyone, lighting),
    ...checkModesFromActions(character, PERCEPTION, everyone),
    ...sightCheckModes(character, PERCEPTION, "sight", everyone, lighting),
    ...(hidden.every((h) => itemPerceptionDisadvantageAgainst(h.sheet).length > 0) ? itemPerceptionDisadvantageAgainst(hidden[0].sheet) : []),
  ]
  return {
    check: PERCEPTION,
    rollType: SEARCH_ROLL,
    difficulty: Math.min(...hidden.map(hideTotal)),
    modifier: classCheckBonus(character, PERCEPTION),
    mode: combineModes(sources.map((source) => source.mode)),
    ...(sources.length ? { reasons: sources.map((source) => source.from) } : {}),
  }
}

/**
 * Everyone after a check that hides or finds, with what the roll's stakes had already settled (`conditions`, `facts`)
 * put right.
 *
 * A Hide that succeeds keeps its total on the hider. An enemy whose Passive Perception meets it notices at once: the
 * hider is not hidden, and the condition the stakes gave is taken back with its fact.
 *
 * A Hide that fails is noticed the same way, and one already hidden whom no one notices stays hidden.
 *
 * A Search finds every enemy hidden from the searcher whose total the check meets. Each stops being hidden.
 *
 * A hidden hero the searcher has not met (`strangers`) is found by the searcher alone, and stays hidden from the rest:
 * their id is in `spotted`.
 *
 * Any other roll changes nothing here.
 */
export function hidingAfterRoll<T extends Hider>(args: {
  characters: readonly T[]
  rollerId: string
  roll: RequiredRoll
  result: { total: number; success: boolean }
  conditions?: readonly ConditionChange[]
  facts?: readonly string[]
  lighting?: Lighting
  /** Where they all stand. Without it, every watcher here could notice. */
  floor?: EncounterFloor
  strangers?: readonly string[]
  /** Whom a Search can come upon, where it covers only a part of the scene: a boat, and not the bank. Everyone when left out. */
  among?: readonly string[]
}): { characters: T[]; conditions: ConditionChange[]; facts: string[]; noticed?: Noticed; spotted?: string[] } {
  const same = { characters: [...args.characters], conditions: [...(args.conditions ?? [])], facts: [...(args.facts ?? [])] }
  const roller = args.characters.find((character) => character.id === args.rollerId)
  if (!roller || !("check" in args.roll)) return same
  const put = (changed: readonly T[]) => args.characters.map((character) => changed.find((after) => after.id === character.id) ?? character)
  if (args.roll.rollType === HIDE_ROLL) {
    if (!args.result.success) {
      const was = isHidden(roller)
      const seen = noticer(roller, args.characters, args.lighting, args.floor, args.result.total)
      if (seen) {
        return {
          characters: put([found(roller)]),
          conditions: [...same.conditions, ...(was ? [{ target: roller.id, condition: "invisible" as const, ends: true as const }] : [])],
          facts: [...same.facts, noticeFact(seen, args.characters)],
          noticed: seen,
        }
      }
      if (!was) return same
      return { ...same, characters: hideRolled(roller) ? same.characters : put([withTotal(roller, args.result.total)]), facts: [...same.facts, `${roller.name} is clumsy about it, but no one notices. ${roller.name} is still hidden.`] }
    }
    if (!isHidden(roller)) return same
    const hider = withTotal(roller, args.result.total)
    const seen = noticer(hider, args.characters, args.lighting, args.floor)
    if (!seen) return { ...same, characters: put([hider]) }
    return {
      characters: put([found(hider)]),
      conditions: same.conditions.filter((change) => !(change.target === roller.id && change.condition === "invisible" && !change.ends)),
      facts: [...same.facts.filter((fact) => fact !== `${roller.name} is now Invisible.`), noticeFact(seen, args.characters)],
      noticed: seen,
    }
  }
  if (args.roll.rollType !== SEARCH_ROLL) return same
  const strangers = args.characters.filter((other) => args.strangers?.includes(other.id))
  const hidden = [...hiddenFrom(roller, args.characters), ...strangers].filter((other) => !args.among || args.among.includes(other.id))
  const met = hidden.filter((other) => hideTotal(other) <= args.result.total)
  const spotted = met.filter((other) => strangers.includes(other))
  const reached = met.filter((other) => !strangers.includes(other))
  if (!met.length) {
    return hidden.length
      ? {
          ...same,
          facts: [
            ...same.facts,
            `${roller.name} finds no one. ${hidden.map((other) => other.name).join(" and ")} stay${hidden.length > 1 ? "" : "s"} hidden, and ${roller.name} does not learn where.`,
          ],
        }
      : same
  }
  return {
    characters: put(reached.map(found)),
    conditions: [...same.conditions, ...reached.map((other): ConditionChange => ({ target: other.id, condition: "invisible", ends: true }))],
    facts: [
      ...same.facts,
      ...reached.map((other) => `${roller.name} finds ${other.name}, who is no longer hidden.`),
      ...spotted.map((other) => `${roller.name} alone spots ${other.name}, a stranger whose name ${roller.name} does not know. ${other.name} does not notice, and stays hidden from everyone else. Tell it privately.`),
    ],
    ...(spotted.length ? { spotted: spotted.map((other) => other.id) } : {}),
  }
}

/**
 * One who is hidden and makes a sound louder than a whisper, or steps into plain view (`shown`), stops being hidden. Everyone after it, with the line that
 * tells it, or no line when they were not hidden.
 */
export function heard<T extends Hider>(everyone: readonly T[], id: string, shown = false): { characters: T[]; text?: string } {
  const loud = everyone.find((character) => character.id === id)
  if (!loud || !isHidden(loud)) return { characters: [...everyone] }
  return { characters: everyone.map((character) => (character.id === id ? found(character) : character)), text: `${loud.name} ${shown ? "comes out into plain view" : "makes a sound louder than a whisper"} and is hidden no more.` }
}

/**
 * Everyone as a scene opens round those already hidden: an enemy whose Passive Perception meets a hider's Stealth
 * total notices them as it comes in, and they are hidden no more. With each notice made. One the scene itself opens on
 * as hidden has made no roll, and is unseen until they move.
 */
export function noticedOnArrival<T extends Hider>(everyone: readonly T[], lighting?: Lighting, floor?: EncounterFloor): { characters: T[]; noticed: Noticed[] } {
  const noticed = everyone.flatMap((character) => (isHidden(character) && hideRolled(character) && !isDown(character) && !hasFled(character) ? (noticer(character, everyone, lighting, floor) ?? []) : []))
  const seen = new Set(noticed.map((notice) => notice.of))
  return { characters: everyone.map((character) => (seen.has(character.id) ? found(character) : character)), noticed }
}
