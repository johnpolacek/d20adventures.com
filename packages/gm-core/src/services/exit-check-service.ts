import { z } from "zod"
import type { GmPorts } from "../ports"
import type { StoryBeat } from "../story/beats"
import { playersNote } from "../story/players-note"
import { type SceneFact, sceneTurnsOf } from "../story/scene-state"
import type { EncounterMode } from "../sheet/encounter-mode"
import type { Drift } from "../sheet/drift"
import { type Focus, focusWays, heldWays } from "../sheet/focus"
import type { JudgedAnswers } from "../story/judged"
import { turnScript } from "../story/turn"
import { evaluateCondition, type WorldState } from "../story/world-state"
import type { TurnCharacter } from "../types/adventure"
import { allHeroesDown, allowsNonRescueWhenDown, pendingRescue } from "../wiki-adventures/player-safety"
import { checkImprovisedExitEvidence, encounterMutableFlagIds, evaluateImprovisedResolution, type ImprovisedEvidenceOptions, type ImprovisedResolutionVerdict, improvisedResolutionCandidateSchema } from "./improvised-exit"
import { createSceneJudge } from "./scene-judge-service"

export * from "./improvised-exit"
export { playersNote }

const exitSchema = z.object({
  met: z.boolean().describe("True only when what has already happened this round fully meets one of the listed conditions, OR cleanly completes the scene's authored objective via an unlisted approach backed by a settled roll, failed enemy save, resolved spell/prop beat, settled scene fact, or world flag set in this scene."),
  condition: z.number().int().optional().describe("The number of the condition met, when a listed condition is met."),
  improvised: improvisedResolutionCandidateSchema
    .optional()
    .describe("Populated ONLY when met=true via a plausible unlisted approach that achieved the scene's objective with settled engine backing."),
})

// Calibrated probability threshold for the fast decision-model path (0% false positives across playtest snapshots).
const EXIT_DECISION_MIN_PROBABILITY = 0.8

export type ExitCheckArgs = {
  settingId: string
  planId: string
  turn: { id?: string; encounterId: string; order?: number; mode?: EncounterMode; story: StoryBeat[]; characters: TurnCharacter[]; focus?: Focus; sceneFacts?: SceneFact[]; judged?: JudgedAnswers; drift?: Drift }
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
  const judgeScene = createSceneJudge(ports)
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
    // A scene with a judge block is judged by its own questions, and the game picks the way (./scene-judge-service).
    if (encounter?.judge) {
      const verdict = await judgeScene({ encounter, turn, open: open.map((way) => way.toEncounterId), held, worldState: args.worldState, summary: args.summary, priorTurns: args.priorTurns })
      if (verdict) return { met: !!verdict.way && !held.has(verdict.way), ...(verdict.improvised ? { improvised: verdict.improvised } : {}) }
    }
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
