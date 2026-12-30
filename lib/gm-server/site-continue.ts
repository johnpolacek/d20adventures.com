import type { Llm } from "@d20/gm-core"
import { isOpenSpotlight, type ModeCharacter, type PhaseTurn, type SpotlightMode, spotlightActor } from "@d20/gm-core/sheet/encounter-mode"
import { isReactionWaiting } from "@d20/gm-core/sheet/reaction-state"
import { slotOf } from "@d20/gm-core/sheet/turn-slot"
import { isHumanOwnedSummon } from "@d20/gm-core/utils/turn-actors"

export type SiteContinueAdventure = {
  host?: unknown
  spotlight?: SpotlightMode
  status?: string
  endedAt?: number
  currentTurnId?: string
  settingId: string
  planId: string
}

export type SiteContinueTurn<C extends ModeCharacter = ModeCharacter> = PhaseTurn<C> & {
  _id: string
}

export type SiteContinueState<C extends ModeCharacter = ModeCharacter> = {
  adventure: SiteContinueAdventure
  turn: SiteContinueTurn<C>
}

const MAX_SILENT_CONTINUES = 8

function progressOf<C extends ModeCharacter>(turn: SiteContinueTurn<C>): string {
  return `${turn._id}:${turn.story?.length ?? 0}:${turn.characters.map((c) => `${c.id}:${slotOf(c).phase}`).join(",")}`
}

/** Wraps a server LLM adapter so callers can inspect the underlying inference failure even when a core loop catches it. */
export function trackServerLlmErrors(llm: Llm, onError: (error: unknown) => void): Llm {
  return {
    async generateText(args) {
      try {
        return await llm.generateText(args)
      } catch (error) {
        onError(error)
        throw error
      }
    },
    async generateObject(args) {
      try {
        return await llm.generateObject(args)
      } catch (error) {
        onError(error)
        throw error
      }
    },
  }
}

/**
 * Continue on the stage of a game the site's GM runs, matching the desktop runtime (apps/desktop/runtime/game.ts):
 * - Plays autonomous turns until new narration is added, a reaction/summon/human waits, or the round ends.
 * - Guards against silent stalls when `processNpcTurnsAfterCurrent` catches an LLM/budget failure: if no turn progress
 *   was made and an NPC or AI companion is still up, stops immediately and surfaces the failure instead of retrying in
 *   a loop or resolving silently.
 * - Does nothing for a finished game or a round the game has left, as when Continue is pressed in a second tab, so no
 *   model is asked for a turn that could not be saved.
 */
export async function runSiteContinue<C extends ModeCharacter>(args: {
  turnId: string
  load: () => Promise<SiteContinueState<C>>
  processNpcTurns: () => Promise<void>
  advance: (adventure: SiteContinueAdventure) => Promise<unknown>
  getInferenceFailure?: () => unknown
  clearInferenceFailure?: () => void
}): Promise<void> {
  let state = await args.load()
  if (state.adventure.host) throw new Error("This game's Game Master runs in the host's app.")
  if (state.adventure.status === "completed" || state.adventure.endedAt !== undefined || state.adventure.currentTurnId !== args.turnId) return
  const current = spotlightActor(state.turn, state.adventure.spotlight)
  if (!current) {
    await args.advance(state.adventure)
    return
  }
  if (current.type === "pc" && current.controlledBy !== "ai") throw new Error("A player character still needs to act.")
  if (!isOpenSpotlight(state.turn, state.adventure.spotlight) && isHumanOwnedSummon(current, state.turn.characters)) {
    throw new Error("Your familiar or summon is waiting for your command.")
  }

  const told = state.turn.story?.length ?? 0
  for (let step = 0; step <= MAX_SILENT_CONTINUES; step++) {
    const before = progressOf(state.turn)
    args.clearInferenceFailure?.()
    await args.processNpcTurns()
    const after = await args.load()
    if (after.adventure.currentTurnId !== args.turnId || isReactionWaiting(after.turn.reaction)) return
    const next = spotlightActor(after.turn, after.adventure.spotlight)
    if (next && !isOpenSpotlight(after.turn, after.adventure.spotlight) && isHumanOwnedSummon(next, after.turn.characters)) return
    if (next && progressOf(after.turn) === before && (next.type === "npc" || next.controlledBy === "ai")) {
      throw args.getInferenceFailure?.() ?? new Error("The GM could not finish this character's turn. Press Continue to try again.")
    }
    if ((after.turn.story?.length ?? 0) !== told) return
    if (!next) {
      await args.advance(after.adventure)
      return
    }
    if (next.type === "pc" && next.controlledBy !== "ai") return
    state = after
  }
}
