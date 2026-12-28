"use server"

import type { Question } from "@d20/gm-core/ask"
import { askGM } from "@d20/gm-core/services/ask-gm"
import { auth } from "@clerk/nextjs/server"
import { canActInTurn } from "@d20/gm-core/sheet/encounter-mode"
import { type ActionSuggestion, suggestActions } from "@d20/gm-core/services/ai-pc-turn-service"
import { characterScript } from "@d20/gm-core/story/turn"
import type { KnownFact } from "@d20/gm-core/story/knowledge"
import type { TurnCharacter } from "@d20/gm-core/types/adventure"
import { characterContext } from "@/apps/desktop/runtime/characters"
import type { Id } from "@/convex/_generated/dataModel"
import { assertAdventureAccessByTurn, assertPlayerCharacterControl } from "@/lib/adventure-access"
import { encounterFloor } from "@/lib/gm-server/content"
import { serverStore } from "@/lib/gm-server/store"
import { createServerCore } from "@/lib/gm-server/core"
import { playBilling } from "@/lib/gm-server/billing"
import { createServerLlm } from "@/lib/gm-server/llm"
import { runSiteContinue, trackServerLlmErrors } from "@/lib/gm-server/site-continue"
import { loadPlayableWikiAdventureRuntime } from "@/lib/wiki-adventures/local-runtime"

// Continue on the stage of a game the site's GM runs, as the desktop app's runtime does it (runtime/game.ts): the turns
// that need no player, or the end of the round, never both. The stage keeps a round on screen until its last turns
// have been read, then asks for the next.
export async function continueSiteTurn(turnId: Id<"turns">): Promise<void> {
  const { userId } = await auth()
  if (!userId) throw new Error("Unauthorized")
  let inferenceFailure: unknown
  const core = createServerCore({
    llm: trackServerLlmErrors(createServerLlm(playBilling), (error) => {
      inferenceFailure = error
    }),
  })
  await runSiteContinue({
    turnId,
    load: () => assertAdventureAccessByTurn(userId, turnId),
    processNpcTurns: () => core.processNpcTurnsAfterCurrent(turnId),
    advance: (adventure) => core.advanceTurn({ turnId, settingId: adventure.settingId, adventurePlanId: adventure.planId }),
    getInferenceFailure: () => inferenceFailure,
    clearInferenceFailure: () => {
      inferenceFailure = undefined
    },
  })
}

// Replies the player could send on their hero's turn, as the desktop app offers them (runtime/game.ts). It reads the
// turn and writes nothing. The prompt carries what the hero has seen and their own state, never another's.
export async function suggestSiteReplies(turnId: Id<"turns">, characterId: string): Promise<ActionSuggestion[]> {
  const { userId } = await auth()
  if (!userId) throw new Error("Unauthorized")
  const { adventure, turn } = await assertAdventureAccessByTurn(userId, turnId)
  if (adventure.host) throw new Error("This game's Game Master runs in the host's app.")
  const characters = turn.characters as TurnCharacter[]
  const actor = adventure.currentTurnId === turnId ? canActInTurn({ ...turn, characters }, characterId, adventure.spotlight) : undefined
  if (!actor || actor.hasReplied) throw new Error("It is another character's turn.")
  assertPlayerCharacterControl(userId, turn, characterId)
  const { artifacts } = await loadPlayableWikiAdventureRuntime(adventure.settingId, adventure.planId)
  const story = turn.story ?? []
  return suggestActions(
    createServerLlm(playBilling),
    actor,
    characterScript({ story, characters }, actor.id),
    characters,
    characterContext([actor]),
    artifacts.manifest.premise,
    adventure.knowledge as KnownFact[] | undefined,
    artifacts.manifest.strangers ? { story } : undefined,
    { relationships: artifacts.manifest.relationships }
  )
}

// Private, read-only. The same authenticated, metered GM as the demo's suggested replies.
export async function askSiteGM(turnId: Id<"turns">, characterId: string, request: Question) {
  const { userId } = await auth()
  if (!userId) throw new Error("Unauthorized")
  const { adventure, turn } = await assertAdventureAccessByTurn(userId, turnId)
  if (adventure.host) throw new Error("Ask the host’s GM.")
  assertPlayerCharacterControl(userId, turn, characterId)
  const runtime = await loadPlayableWikiAdventureRuntime(adventure.settingId, adventure.planId).catch(() => undefined)
  const enc = runtime?.artifacts.encounters[turn.encounterId]
  const floor = await encounterFloor(turn.encounterId).catch(() => undefined)
  return askGM(
    createServerLlm(playBilling, { privateRequest: true }),
    adventure,
    { ...turn, story: turn.story ?? [], characters: turn.characters as TurnCharacter[], order: turn.order ?? 0 },
    characterId,
    request,
    userId,
    () => serverStore.getTurnByOrder({ adventureId: adventure._id, order: (turn.order ?? 0) - 1 }),
    {
      floor,
      encounter: enc,
      hazards: adventure.hazards,
      worldObjects: adventure.worldObjects,
      worldState: adventure.worldState,
      lighting: enc?.lighting,
      relationships: runtime?.artifacts.manifest.relationships,
      knowledge: adventure.knowledge as KnownFact[] | undefined,
      worldFlags: runtime?.artifacts.manifest.worldFlags,
    }
  )
}
