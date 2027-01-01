import type { ConditionEntry } from "../sheet/condition-entry"
import { revived } from "../sheet/death"
import { hasActiveFoe, type ModeCharacter, modeOf, type ModeTurn } from "../sheet/encounter-mode"
import type { Sheet } from "../sheet/sheet"
import { isDead, isDown } from "../utils/turn-actors"
import type { RuntimeArtifacts, RuntimeManifest, RuntimeTransition } from "./types"

// Authored adventure rules the core enforces itself, because the model cannot be trusted to judge them:
// `playerDeath: false` leaves a hero who would die Stable at 0 hit points instead (../sheet/death), and `rescue`
// moves a party with a hero down to a rescue encounter.
export type SafetyRules = Pick<RuntimeManifest, "playerDeath" | "premise" | "relationships">
type Health = {
  type: string
  name?: string
  sheet?: Sheet
  hitPoints?: number
  healthPercent?: number
  dead?: true
  conditions?: readonly ConditionEntry[]
  isComplete?: boolean
  deathSaves?: { successes: number; failures: number; stable?: true }
}

// A trinket seller gave the Black Market's location in a scene whose notes make it atmosphere only, and Thaddeus
// confessed to a murder no note let him confess.
const NOTES_BIND =
  "These GM notes establish the scene's truth and boundaries. What they say no one knows, says, reveals, or confesses holds: never invent clues, locations, secrets, confessions, or magic items the notes and the story so far do not provide. Within those truths, honor plausible player solutions backed by spells, equipment, or rolls rather than forcing a single outcome."

/**
 * The adventure's premise as a prompt block, or nothing. The story's own text cannot be trusted to carry it: the
 * narrator names every hero, so a hero nobody had met was greeted by name.
 */
export function premiseNote(premise?: string): string {
  return premise?.trim() ? `ADVENTURE PREMISE (true when the adventure starts, and it holds until the story shows it change):\n${premise.trim()}` : ""
}

// A hero can still die of what an encounter warned them of (../story/judged), and is not to be told as merely unconscious.
const noDeathNote = (cast: readonly Health[]) => {
  const fallen = cast.filter((c) => c.type === "pc" && isDead(c)).map((c) => c.name ?? "A hero")
  const downed = "One who falls to 0 hit points is unconscious and out of the fight, and lives."
  return fallen.length
    ? `${fallen.join(" and ")} died in this adventure and will not come back. No other player character can die in it. ${downed} Never describe another player character as dead.`
    : `Player characters cannot die in this adventure. ${downed} Never describe a player character as dead.`
}

/**
 * Adds the adventure's standing rules to an encounter's GM notes: that the notes bind, the premise, and that player
 * death is off, so the GM's prose does not kill a character the rules keep alive.
 */
export function gmNotesWithRules(rules: SafetyRules | undefined, gmNotes?: string, cast: readonly Health[] = []): string | undefined {
  const added = [gmNotes?.trim() ? NOTES_BIND : "", rules?.playerDeath === false ? noDeathNote(cast) : "", premiseNote(rules?.premise)].filter(Boolean)
  return added.length ? [gmNotes, ...added].filter(Boolean).join("\n\n") : gmNotes
}

/**
 * The rescue transition to take now: the adventure has a rescue it has not played yet, the current encounter authors
 * a transition to it, and a hero is at 0 hit points and not dead. The model is never offered this transition. It is
 * shown the intro, so it stops where the rescue begins (./runtime-context `rescueNote`).
 */
export function pendingRescue(args: {
  artifacts: Pick<RuntimeArtifacts, "manifest" | "graph">
  encounterId: string
  characters: Health[]
  playedEncounterIds: string[]
}): RuntimeTransition | undefined {
  const rescue = args.artifacts.manifest.rescue
  if (!rescue || args.encounterId === rescue.encounterId || args.playedEncounterIds.includes(rescue.encounterId)) return undefined
  if (!args.characters.some((c) => c.type === "pc" && isDown(c) && !isDead(c))) return undefined
  return args.artifacts.graph.encounterTransitions.find((t) => t.fromEncounterId === args.encounterId && t.toEncounterId === rescue.encounterId && t.publishResolved)
}

/** The party as the rescue reaches it: every hero at 0 hit points and not dead is back at 1 hit point, conscious. */
export function rescuedCharacters<T extends Health>(characters: T[]): T[] {
  return characters.map((c) => (c.type === "pc" && isDown(c) && !isDead(c) ? revived(c, 1) : c))
}

/** Whether every player character in `characters` is down (at 0 hit points or dead), leaving no conscious hero. */
export function allHeroesDown(characters: readonly Health[]): boolean {
  const heroes = characters.filter((c) => c.type === "pc")
  return heroes.length > 0 && heroes.every(isDown)
}

/**
 * Whether a non-rescue transition may stay open while every hero is down and a rescue waits.
 * While an active foe stands or the scene is in combat, no other way out is legal: the rescue always fires.
 * Outside combat with no active foe (for example, a trail opening before the beast arrives), only a destination that
 * still carries the rescue, revives the party, or gives a rest stays open.
 */
export function allowsNonRescueWhenDown(args: {
  artifacts: Pick<RuntimeArtifacts, "encounters" | "graph">
  rescueEncounterId: string
  targetEncounterId: string
  turn: Pick<ModeTurn<ModeCharacter>, "mode" | "characters">
}): boolean {
  if (hasActiveFoe(args.turn.characters) || modeOf(args.turn) === "combat") return false
  const target = args.artifacts.encounters[args.targetEncounterId]
  if (target?.revive || target?.rest) return true
  return args.artifacts.graph.encounterTransitions.some(
    (t) => t.fromEncounterId === args.targetEncounterId && t.toEncounterId === args.rescueEncounterId && t.publishResolved
  )
}
