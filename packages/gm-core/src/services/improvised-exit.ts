import { z } from "zod"
import type { StoryBeat } from "../story/beats"
import type { SceneFact } from "../story/scene-state"
import type { WorldState } from "../story/world-state"
import type { TurnCharacter } from "../types/adventure"
import type { RuntimeEncounter } from "../wiki-adventures/types"

// A scene's objective met in a way nobody wrote, backed by what the game has settled (./exit-check-service,
// ./scene-judge-service, ../orchestration/advance-turn).

export const improvisedResolutionCandidateSchema = z.object({
  destinationId: z.string().describe("Must be one of the encounter's open legal destination IDs — never invent a new encounter ID."),
  backing: z.enum(["roll", "scene-fact", "world-state"]).describe("What already settled in the engine backs this unlisted resolution."),
  summary: z.string().max(200).describe("One concise sentence stating how the objective was achieved."),
})

export type ImprovisedEvidence = {
  hasSettledRoll: boolean
  hasSceneFact: boolean
  hasWorldFlag: boolean
  hasAnyBacking: boolean
}

export type ImprovisedResolutionCandidate = z.infer<typeof improvisedResolutionCandidateSchema>

export type ImprovisedResolutionVerdict = {
  accepted: boolean
  destinationId?: string
  reason: string
  evidence: ImprovisedEvidence
}

export type ImprovisedEvidenceOptions = {
  /** Earlier turns from the same encounter so multi-round creative setups carry settled evidence forward. */
  priorTurns?: readonly { story: readonly StoryBeat[] }[]
  /** Encounter metadata used to scope world-flag checks and identify authored lock/prop/puzzle feature beats. */
  encounter?: Pick<RuntimeEncounter, "settableFlags" | "locks" | "secrets" | "props" | "puzzles" | "pockets">
  /** Snapshot of world flags at encounter entry, if available, so only flags mutated in this scene count. */
  baselineFlags?: Readonly<Record<string, unknown>>
}

/** Collect all world flags heroes can earn or mutate during `encounter` (excluding automatic `onEnter` flags). */
export function encounterMutableFlagIds(
  encounter?: Pick<RuntimeEncounter, "settableFlags" | "locks" | "secrets" | "props" | "puzzles" | "pockets">
): Set<string> {
  const ids = new Set<string>()
  if (!encounter) return ids
  for (const flag of encounter.settableFlags ?? []) ids.add(flag)
  for (const lock of encounter.locks ?? []) if (lock.unlocksFlag) ids.add(lock.unlocksFlag)
  for (const secret of encounter.secrets ?? []) if (secret.revealsFlag) ids.add(secret.revealsFlag)
  for (const prop of encounter.props ?? []) if (prop.setsFlag) ids.add(prop.setsFlag)
  for (const puzzle of encounter.puzzles ?? []) if (puzzle.solvesFlag) ids.add(puzzle.solvesFlag)
  for (const pocket of encounter.pockets ?? []) if (pocket.stolenFlag) ids.add(pocket.stolenFlag)
  return ids
}

function encounterHazardLabels(
  encounter?: Pick<RuntimeEncounter, "locks" | "props" | "puzzles">
): Set<string> {
  const labels = new Set<string>()
  if (!encounter) return labels
  for (const lock of encounter.locks ?? []) labels.add(lock.label)
  for (const prop of encounter.props ?? []) labels.add(prop.label)
  for (const puzzle of encounter.puzzles ?? []) labels.add(puzzle.label)
  return labels
}

function hasSettledActionInStory(
  story: readonly StoryBeat[],
  npcIds: ReadonlySet<string>,
  hazardLabels: ReadonlySet<string>
): boolean {
  for (const beat of story) {
    if (beat.kind === "roll") {
      const isEnemyActor = npcIds.has(beat.character)
      const isSaveByOther = Boolean(beat.spell && beat.by.character && beat.character !== beat.by.character)
      if (isEnemyActor || isSaveByOther) {
        // An enemy failing a saving throw or opposed check against a hero's spell/ability counts as settled hero backing.
        if (beat.success === false && beat.by.step !== "npc") return true
        continue
      }
      if (beat.success === true && beat.by.step !== "npc") return true
      continue
    }
    if (beat.kind === "feature" && (!beat.private || beat.theft) && beat.by.step !== "npc" && !npcIds.has(beat.character)) {
      if (beat.stolenObject || beat.theft || beat.harm?.length) return true
      if (beat.spell) {
        // A save-based spell backs improvisation only if it had no saves (pure utility spell) or at least one target failed its save.
        const saves = story.filter(
          (other): other is Extract<StoryBeat, { kind: "roll" }> =>
            other.kind === "roll" &&
            other.spell === beat.name &&
            other.by.step === beat.by.step &&
            other.by.character === beat.character &&
            other.character !== beat.character
        )
        if (!saves.length || saves.some((save) => save.success === false)) return true
      }
      if (hazardLabels.has(beat.name)) return true
    }
  }
  return false
}

/**
 * Inspect what settled engine evidence exists in this encounter for an improvised objective resolution.
 * A mere unrolled claim, threat, or plan never qualifies — at least one settled hero roll, failed enemy save,
 * resolved utility spell or prop/lock/puzzle beat, settled scene fact, or encounter-scoped world flag must back it.
 */
export function checkImprovisedExitEvidence(
  turn: { story: readonly StoryBeat[]; sceneFacts?: readonly SceneFact[]; characters?: readonly Pick<TurnCharacter, "id" | "type">[] },
  worldState?: Partial<WorldState>,
  options?: ImprovisedEvidenceOptions
): ImprovisedEvidence {
  const npcIds = new Set((turn.characters ?? []).filter((c) => c.type === "npc").map((c) => c.id))
  const hazardLabels = encounterHazardLabels(options?.encounter)
  const stories: readonly (readonly StoryBeat[])[] = [...(options?.priorTurns ?? []).map((t) => t.story), turn.story]
  const hasSettledRoll = stories.some((story) => hasSettledActionInStory(story, npcIds, hazardLabels))
  const hasSceneFact = Boolean(turn.sceneFacts?.length)
  let hasWorldFlag = false
  if (worldState?.flags) {
    if (options?.baselineFlags) {
      hasWorldFlag = Object.entries(worldState.flags).some(([key, value]) => value !== options.baselineFlags![key] && Boolean(value))
    } else if (options?.encounter) {
      const mutable = encounterMutableFlagIds(options.encounter)
      hasWorldFlag = [...mutable].some((key) => Boolean(worldState.flags?.[key]))
    } else {
      hasWorldFlag = Object.values(worldState.flags).some(Boolean)
    }
  }
  return {
    hasSettledRoll,
    hasSceneFact,
    hasWorldFlag,
    hasAnyBacking: hasSettledRoll || hasSceneFact || hasWorldFlag,
  }
}

/**
 * Deterministically validate a proposed improvised scene resolution against the encounter's
 * legal open destinations and settled engine evidence.
 *
 * Guarantees:
 * - Never invents a destination outside `allowedDestinationIds`.
 * - Rejects unbacked claims when neither a settled roll/spell/prop, scene fact, nor encounter world flag stands behind them.
 *   Which of these the game master names does not matter: the engine reads what is settled for itself.
 * - Requires a non-empty authored `objective` so endings/rail beats aren't skipped improperly.
 */
export function evaluateImprovisedResolution(args: {
  objective?: string
  allowedDestinationIds: readonly string[]
  candidate?: ImprovisedResolutionCandidate
  turn: { story: readonly StoryBeat[]; sceneFacts?: readonly SceneFact[]; characters?: readonly Pick<TurnCharacter, "id" | "type">[] }
  worldState?: Partial<WorldState>
  evidenceOptions?: ImprovisedEvidenceOptions
}): ImprovisedResolutionVerdict {
  const evidence = checkImprovisedExitEvidence(args.turn, args.worldState, args.evidenceOptions)
  const candidate = args.candidate
  if (!candidate) {
    return { accepted: false, reason: "No improvised resolution candidate supplied.", evidence }
  }
  if (!args.objective?.trim()) {
    return { accepted: false, reason: "Encounter has no authored objective for improvised completion.", evidence }
  }
  if (!args.allowedDestinationIds.includes(candidate.destinationId)) {
    return {
      accepted: false,
      reason: `Destination '${candidate.destinationId}' is not among the encounter's legal open exits.`,
      evidence,
    }
  }
  if (!evidence.hasAnyBacking) {
    return {
      accepted: false,
      reason: `Nothing settled in the turn or the world state backs it (claimed '${candidate.backing}').`,
      evidence,
    }
  }
  if (!candidate.summary.trim()) {
    return { accepted: false, reason: "Improvised resolution summary is empty.", evidence }
  }
  return {
    accepted: true,
    destinationId: candidate.destinationId,
    reason: candidate.summary.trim(),
    evidence,
  }
}
