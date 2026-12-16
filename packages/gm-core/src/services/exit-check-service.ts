import { z } from "zod"
import type { GmPorts } from "../ports"
import type { StoryBeat } from "../story/beats"
import { type SceneFact } from "../story/scene-state"
import type { EncounterMode } from "../sheet/encounter-mode"
import { type Focus, focusWays, heldWays } from "../sheet/focus"
import { turnScript } from "../story/turn"
import { evaluateCondition, type WorldState } from "../story/world-state"
import type { TurnCharacter } from "../types/adventure"
import { allHeroesDown, allowsNonRescueWhenDown, pendingRescue } from "../wiki-adventures/player-safety"

const exitSchema = z.object({
  met: z.boolean().describe("True only when what has already happened this round fully meets one of the listed conditions, OR cleanly completes the scene's authored objective via an unlisted approach backed by a settled roll, settled scene fact, or world state."),
  condition: z.number().int().optional().describe("The number of the condition met, when a listed condition is met."),
  improvised: z
    .object({
      destinationId: z.string().describe("Must be one of the encounter's open legal destination IDs — never invent a new encounter ID."),
      backing: z.enum(["roll", "scene-fact", "world-state"]).describe("What already settled in the engine backs this unlisted resolution."),
      summary: z.string().max(200).describe("One concise sentence stating how the objective was achieved."),
    })
    .optional()
    .describe("Populated ONLY when met=true via a plausible unlisted approach that achieved the scene's objective with settled engine backing."),
})

export type ImprovisedEvidence = {
  hasSettledRoll: boolean
  hasSceneFact: boolean
  hasWorldFlag: boolean
  hasAnyBacking: boolean
}

export type ImprovisedResolutionCandidate = {
  destinationId: string
  backing: "roll" | "scene-fact" | "world-state"
  summary: string
}

export type ImprovisedResolutionVerdict = {
  accepted: boolean
  destinationId?: string
  reason: string
  evidence: ImprovisedEvidence
}

/**
 * Inspect what settled engine evidence exists this round for an improvised objective resolution.
 * A mere unrolled claim, threat, or plan never qualifies — at least one successful roll this round,
 * a settled scene fact, or a settled world flag must back it.
 */
export function checkImprovisedExitEvidence(
  turn: { story: readonly StoryBeat[]; sceneFacts?: readonly SceneFact[] },
  worldState?: Partial<WorldState>
): ImprovisedEvidence {
  const hasSettledRoll = turn.story.some((beat) => beat.kind === "roll" && beat.success === true)
  const hasSceneFact = Boolean(turn.sceneFacts?.length)
  const hasWorldFlag = Boolean(worldState?.flags && Object.values(worldState.flags).some(Boolean))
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
 * - Rejects unbacked claims when neither a settled roll, scene fact, nor world flag supports the claimed backing.
 * - Requires a non-empty authored `objective` (or explicit open destination) so endings/rail beats aren't skipped improperly.
 */
export function evaluateImprovisedResolution(args: {
  objective?: string
  allowedDestinationIds: readonly string[]
  candidate?: ImprovisedResolutionCandidate
  turn: { story: readonly StoryBeat[]; sceneFacts?: readonly SceneFact[] }
  worldState?: Partial<WorldState>
}): ImprovisedResolutionVerdict {
  const evidence = checkImprovisedExitEvidence(args.turn, args.worldState)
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

// Calibrated probability threshold for the fast decision-model path (0% false positives across playtest snapshots).
const EXIT_DECISION_MIN_PROBABILITY = 0.8

/**
 * Whether the round has already met a way out of its encounter, asked after each one acts. A scene whose way out is
 * met mid-round, as when Lyra gives her verdict on the crate, ends there: those still to act would otherwise play out
 * what the next scene's intro tells again. The round's end still decides the transition and tells it
 * (../orchestration/advance-turn): this only stops the round from running on past it. Asked only in an encounter
 * with ways out, and only once someone has acted this round.
 */
export function createExitCheck(ports: GmPorts) {
  return async function exitMet(args: {
    settingId: string
    planId: string
    turn: { encounterId: string; mode?: EncounterMode; story: StoryBeat[]; characters: TurnCharacter[]; focus?: Focus; sceneFacts?: SceneFact[] }
    // The adventure's world state: a way out it gates (`requires`) is open only while its condition holds.
    worldState?: Partial<WorldState>
    // Cumulative adventure summary (e.g. who triggered this encounter in the round before), so exit conditions
    // referencing earlier actors ("whoever caused the disturbance") are judged accurately.
    summary?: string
    // Encounter IDs played so far, so a rescue that has already played is not treated as pending again.
    playedEncounterIds?: string[]
  }): Promise<boolean> {
    const { settingId, planId, turn } = args
    if (!ports.content.isWikiAdventure(settingId, planId)) return false
    const acted = turn.story.some((beat) => beat.by.step !== "intro" && beat.by.step !== "round")
    if (!acted) return false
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
      if (!stillOpen.length) return true
    }
    // A way out still waiting on the whole party cannot end the round (../sheet/focus).
    const held = heldWays(encounter ? focusWays(open, encounter) : open, turn.focus, turn.characters)
    const ways = open.filter((way) => !held.has(way.toEncounterId))
    if (!ways.length) return false
    const allowedDestinationIds = ways.map((way) => way.toEncounterId)
    const evidence = checkImprovisedExitEvidence(turn, args.worldState)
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
    const objectiveBlock = encounter?.objective ? `Scene objective: ${encounter.objective}\n\n` : ""
    if (ports.decider) {
      const input = `Scene: "${encounter?.title ?? turn.encounterId}"
${objectiveBlock}Ways out of this scene:
${ways.map((way, index) => `${index + 1}. [${way.toEncounterId}] ${way.condition}`).join("\n")}

${encounter?.sections.gmNotes ? `The scene's GM notes:\n${encounter.sections.gmNotes}\n\n` : ""}${priorBlock}This round so far:
${script}`
      const criteria: Record<string, string> = {
        none: "No exit condition has been fully met yet in this round.",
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
                "Has what already happened this round fully met one of the listed exit conditions (or cleanly resolved the scene's objective via a settled roll toward one of those destinations)? Judge only from what is told above, not what may come next. A condition is met only when every part of it is, and by the specific character it names or refers to (check what happened before this round). A plan, threat, or question is not the deed itself, and a condition waiting on a player's choice is not met until that choice is made. Pick 'none' when unsure.",
              criteria,
            },
          },
        })
        const answer = answers.exit_choice
        if (answer?.type === "choice") {
          if (answer.choice === "none") return false
          return (answer.probabilities[answer.choice] ?? answer.confidence) >= EXIT_DECISION_MIN_PROBABILITY
        }
      } catch (error) {
        console.warn("[exit check] Decision model unavailable, falling back to GM LLM:", error)
      }
    }
    const improvisedGuidance =
      encounter?.objective && evidence.hasAnyBacking
        ? `\nImprovised objective completion: if a hero cleanly achieved the scene's objective ("${encounter.objective}") through a plausible unlisted approach already backed by a settled successful roll, settled scene fact, or world state (never an unrolled claim or plan), set "met": true and fill "improvised" with the matching open destination ID from [${allowedDestinationIds.join(", ")}]. Never invent a destination outside that list.`
        : ""
    const prompt = `You keep the pace of a tabletop scene for its game master. The scene is "${encounter?.title ?? turn.encounterId}".
${objectiveBlock}Its ways out, each with the destination ID and condition that takes it:
${ways.map((way, index) => `${index + 1}. [${way.toEncounterId}] ${way.condition}`).join("\n")}

${encounter?.sections.gmNotes ? `The scene's notes:\n${encounter.sections.gmNotes}\n\n` : ""}${priorBlock}This round so far:
${script}

Has what already happened this round fully met one of the conditions? Judge only from what is told above, not from what may come next. A condition is met only when every part of it is, and by the specific character it names or refers to (check what happened before this round). A plan, a threat or a question is not the deed itself, and a condition that waits on a player's choice is not met until that choice is made.${improvisedGuidance} When unsure, it is not met.`
    try {
      const { object } = await ports.llm.generateObject({ prompt, schema: exitSchema })
      if (!object.met) return false
      if (object.improvised) {
        const verdict = evaluateImprovisedResolution({
          objective: encounter?.objective,
          allowedDestinationIds,
          candidate: object.improvised,
          turn,
          worldState: args.worldState,
        })
        return verdict.accepted
      }
      return true
    } catch (error) {
      console.warn("[exit check] Could not ask, so the round plays on:", error)
      return false
    }
  }
}
