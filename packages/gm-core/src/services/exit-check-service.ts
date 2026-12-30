import { z } from "zod"
import type { GmPorts } from "../ports"
import type { StoryBeat } from "../story/beats"
import { type SceneFact, sceneTurnsOf } from "../story/scene-state"
import type { EncounterMode } from "../sheet/encounter-mode"
import { type Focus, focusWays, heldWays } from "../sheet/focus"
import { turnScript } from "../story/turn"
import { evaluateCondition, type WorldState } from "../story/world-state"
import type { TurnCharacter } from "../types/adventure"
import { isAiControlledPc, isHumanPc, takesTurn } from "../utils/turn-actors"
import { allHeroesDown, allowsNonRescueWhenDown, pendingRescue } from "../wiki-adventures/player-safety"
import type { RuntimeEncounter } from "../wiki-adventures/types"

export const improvisedResolutionCandidateSchema = z.object({
  destinationId: z.string().describe("Must be one of the encounter's open legal destination IDs — never invent a new encounter ID."),
  backing: z.enum(["roll", "scene-fact", "world-state"]).describe("What already settled in the engine backs this unlisted resolution."),
  summary: z.string().max(200).describe("One concise sentence stating how the objective was achieved."),
})

const exitSchema = z.object({
  met: z.boolean().describe("True only when what has already happened this round fully meets one of the listed conditions, OR cleanly completes the scene's authored objective via an unlisted approach backed by a settled roll, failed enemy save, resolved spell/prop beat, settled scene fact, or world flag set in this scene."),
  condition: z.number().int().optional().describe("The number of the condition met, when a listed condition is met."),
  improvised: improvisedResolutionCandidateSchema
    .optional()
    .describe("Populated ONLY when met=true via a plausible unlisted approach that achieved the scene's objective with settled engine backing."),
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
 * - Rejects unbacked claims when neither a settled roll/spell/prop, scene fact, nor encounter world flag supports the claimed backing.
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
  const backingValid =
    (candidate.backing === "roll" && evidence.hasSettledRoll) ||
    (candidate.backing === "scene-fact" && evidence.hasSceneFact) ||
    (candidate.backing === "world-state" && evidence.hasWorldFlag)
  if (!backingValid) {
    return {
      accepted: false,
      reason: `Claimed backing '${candidate.backing}' is not present in settled turn or world state.`,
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

/**
 * Who plays the heroes, for a table of two or more people. The round's script names only those who have acted, so
 * without this one player's hero walking off read as the whole party leaving, and ended the round before another
 * player had a turn. Empty for a lone player, whose AI companions follow.
 */
export function playersNote(turn: { story: readonly StoryBeat[]; characters: readonly TurnCharacter[] }): string {
  const players = turn.characters.filter((c) => isHumanPc(c) && takesTurn(c))
  if (players.length < 2) return ""
  const acted = new Set(turn.story.flatMap((b) => (b.kind !== "move" && (b.by.step === "reply" || b.by.step === "roll") && b.by.character ? [b.by.character] : [])))
  const companions = turn.characters.filter((c) => isAiControlledPc(c) && takesTurn(c)).map((c) => c.name)
  return `Heroes played by different people: ${players.map((c) => `${c.name} (${acted.has(c.id) ? "has acted this round" : "has not acted yet this round"})`).join(", ")}. Each speaks only for their own hero. A condition that the heroes or the party leave, agree, refuse or are done is met only when it holds for every one of them, unless the condition names a single hero.${companions.length ? ` AI companions who go along with the players' heroes: ${companions.join(", ")}.` : ""}\n\n`
}

// Calibrated probability threshold for the fast decision-model path (0% false positives across playtest snapshots).
const EXIT_DECISION_MIN_PROBABILITY = 0.8

export type ExitCheckArgs = {
  settingId: string
  planId: string
  turn: { encounterId: string; order?: number; mode?: EncounterMode; story: StoryBeat[]; characters: TurnCharacter[]; focus?: Focus; sceneFacts?: SceneFact[] }
  // The adventure's world state: a way out it gates (`requires`) is open only while its condition holds.
  worldState?: Partial<WorldState>
  // Cumulative adventure summary (e.g. who triggered this encounter in the round before), so exit conditions
  // referencing earlier actors ("whoever caused the disturbance") are judged accurately.
  summary?: string
  // Encounter IDs played so far, so a rescue that has already played is not treated as pending again.
  playedEncounterIds?: string[]
  // Prior turns in this adventure so multi-round creative setups within the same encounter count as settled evidence.
  priorTurns?: readonly { encounterId: string; story: readonly StoryBeat[]; order?: number }[]
}

export type ExitCheckResult = {
  met: boolean
  improvised?: ImprovisedResolutionVerdict
}

/**
 * Rich exit check returning both whether the round should stop and any validated improvised verdict.
 */
export function createDetailedExitCheck(ports: GmPorts) {
  return async function checkExit(args: ExitCheckArgs): Promise<ExitCheckResult> {
    const { settingId, planId, turn } = args
    if (!ports.content.isWikiAdventure(settingId, planId)) return { met: false }
    const acted = turn.story.some((beat) => beat.by.step !== "intro" && beat.by.step !== "round")
    if (!acted) return { met: false }
    const { artifacts } = await ports.content.loadWikiRuntime(settingId, planId)
    // The rescue is the core's to take, on health, and never the model's (../wiki-adventures/runtime-context).
    const rescue = artifacts.manifest.rescue?.encounterId
    const encounter = artifacts.encounters[turn.encounterId]
    const open = artifacts.graph.encounterTransitions.filter(
      (way) => way.fromEncounterId === turn.encounterId && way.publishResolved && way.toEncounterId !== rescue && way.toEncounterId !== turn.encounterId && evaluateCondition(args.worldState, way.requires)
    )
    // When every hero is down and a rescue waits with no other legal way out, the round ends right away so the
    // rescue fires instead of asking about other exits or letting remaining foes pile on.
    const rescueTransition = pendingRescue({
      artifacts,
      encounterId: turn.encounterId,
      characters: turn.characters,
      playedEncounterIds: args.playedEncounterIds ?? [],
    })
    if (rescueTransition && allHeroesDown(turn.characters)) {
      const stillOpen = open.filter((way) =>
        allowsNonRescueWhenDown({
          artifacts,
          rescueEncounterId: rescueTransition.toEncounterId,
          targetEncounterId: way.toEncounterId,
          turn,
        })
      )
      if (!stillOpen.length) return { met: true }
    }
    // A way out still waiting on the whole party cannot end the round (../sheet/focus).
    const held = heldWays(encounter ? focusWays(open, encounter) : open, turn.focus, turn.characters)
    const ways = open.filter((way) => !held.has(way.toEncounterId))
    if (!ways.length) return { met: false }
    const allowedDestinationIds = ways.map((way) => way.toEncounterId)
    const scenePriorTurns = args.priorTurns?.length
      ? sceneTurnsOf(
          args.priorTurns.map((t) => ({ encounterId: t.encounterId, story: [...t.story], order: t.order })),
          { encounterId: turn.encounterId, story: turn.story, order: turn.order }
        ).slice(0, -1)
      : []
    const evidenceOptions: ImprovisedEvidenceOptions = {
      priorTurns: scenePriorTurns,
      encounter,
    }
    const evidence = checkImprovisedExitEvidence(turn, args.worldState, evidenceOptions)
    const script = turnScript(turn)
    const priorBits: string[] = []
    if (args.summary?.trim()) {
      const recentSummary = args.summary
        .trim()
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean)
        .slice(-3)
        .join("\n")
      if (recentSummary) priorBits.push(`What happened before this round:\n${recentSummary}`)
    }
    if (turn.sceneFacts?.length) {
      priorBits.push(`Settled scene facts:\n${turn.sceneFacts.map((f) => `- ${f.text}`).join("\n")}`)
    }
    const priorBlock = priorBits.length ? `${priorBits.join("\n\n")}\n\n` : ""
    const playersBlock = playersNote(turn)
    const objectiveBlock = encounter?.objective ? `Scene objective: ${encounter.objective}\n\n` : ""
    const canImprovise = Boolean(encounter?.objective && evidence.hasAnyBacking)
    if (ports.decider) {
      const mutableFlags = [...encounterMutableFlagIds(encounter)]
        .filter((flag) => args.worldState?.flags?.[flag] !== undefined)
        .map((flag) => `${flag}=${String(args.worldState?.flags?.[flag])}`)
      const flagsBlock = mutableFlags.length ? `Settled scene flags: ${mutableFlags.join(", ")}\n\n` : ""
      const input = `Scene: "${encounter?.title ?? turn.encounterId}"
${objectiveBlock}Ways out of this scene:
${ways.map((way, index) => `${index + 1}. [${way.toEncounterId}] ${way.condition}`).join("\n")}

${encounter?.sections.gmNotes ? `The scene's GM notes:\n${encounter.sections.gmNotes}\n\n` : ""}${flagsBlock}${priorBlock}${playersBlock}This round so far:
${script}`
      const criteria: Record<string, string> = {
        none: "No listed exit condition has been fully met yet in this round.",
      }
      for (const [index, way] of ways.entries()) {
        // Deduplicate key when an encounter declares multiple conditions pointing to the same destination.
        const key = Object.hasOwn(criteria, way.toEncounterId) ? `${way.toEncounterId}_${index + 1}` : way.toEncounterId
        criteria[key] = `Fully met: ${way.condition}`
      }
      try {
        const { answers } = await ports.decider.decide({
          input,
          questions: {
            exit_choice: {
              type: "choice",
              instructions:
                "Has what already happened this round fully met one of the listed exit conditions? Judge only from what is told above, not what may come next. A condition is met only when every part of it is, and by the specific character it names or refers to (check what happened before this round). A plan, threat, or question is not the deed itself, and a condition waiting on a player's choice is not met until that choice is made. Pick 'none' when unsure.",
              criteria,
            },
          },
        })
        const answer = answers.exit_choice
        if (answer?.type === "choice") {
          if (answer.choice !== "none" && (answer.probabilities[answer.choice] ?? answer.confidence) >= EXIT_DECISION_MIN_PROBABILITY) {
            return { met: true }
          }
          // Fast path found no listed exit: only fall through to the LLM when settled improvised evidence exists to check.
          if (!canImprovise) return { met: false }
        }
      } catch (error) {
        console.warn("[exit check] Decision model unavailable, falling back to GM LLM:", error)
      }
    }
    const improvisedGuidance = canImprovise
      ? `\nImprovised objective completion: if a hero cleanly achieved the scene's objective ("${encounter?.objective}") through a plausible unlisted approach already backed by a settled successful roll, failed enemy saving throw, resolved utility spell or prop/lock/puzzle beat, settled scene fact, or scene world flag (never an unrolled claim or plan), set "met": true and fill "improvised" with the matching open destination ID from [${allowedDestinationIds.join(", ")}]. Never invent a destination outside that list.`
      : ""
    const prompt = `You keep the pace of a tabletop scene for its game master. The scene is "${encounter?.title ?? turn.encounterId}".
${objectiveBlock}Its ways out, each with the destination ID and condition that takes it:
${ways.map((way, index) => `${index + 1}. [${way.toEncounterId}] ${way.condition}`).join("\n")}

${encounter?.sections.gmNotes ? `The scene's notes:\n${encounter.sections.gmNotes}\n\n` : ""}${priorBlock}${playersBlock}This round so far:
${script}

Has what already happened this round fully met one of the conditions? Judge only from what is told above, not from what may come next. A condition is met only when every part of it is, and by the specific character it names or refers to (check what happened before this round). A plan, a threat or a question is not the deed itself, and a condition that waits on a player's choice is not met until that choice is made.${improvisedGuidance} When unsure, it is not met.`
    try {
      const { object } = await ports.llm.generateObject({ prompt, schema: exitSchema })
      if (!object.met) return { met: false }
      if (object.improvised) {
        const verdict = evaluateImprovisedResolution({
          objective: encounter?.objective,
          allowedDestinationIds,
          candidate: object.improvised,
          turn,
          worldState: args.worldState,
          evidenceOptions,
        })
        return { met: verdict.accepted, improvised: verdict }
      }
      return { met: true }
    } catch (error) {
      console.warn("[exit check] Could not ask, so the round plays on:", error)
      return { met: false }
    }
  }
}

/**
 * Whether the round has already met a way out of its encounter, asked after each one acts. A scene whose way out is
 * met mid-round, as when Lyra gives her verdict on the crate, ends there: those still to act would otherwise play out
 * what the next scene's intro tells again. The round's end still decides the transition and tells it
 * (../orchestration/advance-turn): this only stops the round from running on past it. Asked only in an encounter
 * with ways out, and only once someone has acted this round.
 */
export function createExitCheck(ports: GmPorts) {
  const checkExit = createDetailedExitCheck(ports)
  return async function exitMet(args: ExitCheckArgs): Promise<boolean> {
    return (await checkExit(args)).met
  }
}
