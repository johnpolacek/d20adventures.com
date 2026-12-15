import { z } from "zod"
import type { GmPorts } from "../ports"
import type { StoryBeat } from "../story/beats"
import { type SceneFact } from "../story/scene-state"
import { type Focus, focusWays, heldWays } from "../sheet/focus"
import { turnScript } from "../story/turn"
import { evaluateCondition, type WorldState } from "../story/world-state"
import type { TurnCharacter } from "../types/adventure"

const exitSchema = z.object({
  met: z.boolean().describe("True only when what has already happened this round fully meets one of the listed conditions."),
  condition: z.number().int().optional().describe("The number of the condition met, when one is."),
})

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
    turn: { encounterId: string; story: StoryBeat[]; characters: TurnCharacter[]; focus?: Focus; sceneFacts?: SceneFact[] }
    // The adventure's world state: a way out it gates (`requires`) is open only while its condition holds.
    worldState?: Partial<WorldState>
    // Cumulative adventure summary (e.g. who triggered this encounter in the round before), so exit conditions
    // referencing earlier actors ("whoever caused the disturbance") are judged accurately.
    summary?: string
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
    // A way out still waiting on the whole party cannot end the round (../sheet/focus).
    const held = heldWays(encounter ? focusWays(open, encounter) : open, turn.focus, turn.characters)
    const ways = open.filter((way) => !held.has(way.toEncounterId))
    if (!ways.length) return false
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
    if (ports.decider) {
      const input = `Scene: "${encounter?.title ?? turn.encounterId}"

Ways out of this scene:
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
                "Has what already happened this round fully met one of the listed exit conditions? Judge only from what is told above, not what may come next. A condition is met only when every part of it is, and by the specific character it names or refers to (check what happened before this round). A plan, threat, or question is not the deed itself, and a condition waiting on a player's choice is not met until that choice is made. Pick 'none' when unsure.",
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
    const prompt = `You keep the pace of a tabletop scene for its game master. The scene is "${encounter?.title ?? turn.encounterId}".

Its ways out, each with the condition that takes it:
${ways.map((way, index) => `${index + 1}. ${way.condition}`).join("\n")}

${encounter?.sections.gmNotes ? `The scene's notes:\n${encounter.sections.gmNotes}\n\n` : ""}${priorBlock}This round so far:
${script}

Has what already happened this round fully met one of the conditions? Judge only from what is told above, not from what may come next. A condition is met only when every part of it is, and by the specific character it names or refers to (check what happened before this round). A plan, a threat or a question is not the deed itself, and a condition that waits on a player's choice is not met until that choice is made. When unsure, it is not met.`
    try {
      const { object } = await ports.llm.generateObject({ prompt, schema: exitSchema })
      return object.met
    } catch (error) {
      console.warn("[exit check] Could not ask, so the round plays on:", error)
      return false
    }
  }
}
