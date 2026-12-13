"use server"

import { auth } from "@clerk/nextjs/server"
import { canActInTurn, spotlightActor } from "@d20/gm-core/sheet/encounter-mode"
import { type ActionSuggestion, suggestActions } from "@d20/gm-core/services/ai-pc-turn-service"
import { characterScript } from "@d20/gm-core/story/turn"
import type { KnownFact } from "@d20/gm-core/story/knowledge"
import type { TurnCharacter } from "@d20/gm-core/types/adventure"
import { characterContext } from "@/apps/desktop/runtime/characters"
import type { Id } from "@/convex/_generated/dataModel"
import { assertAdventureAccessByTurn, assertPlayerCharacterControl } from "@/lib/adventure-access"
import { createServerCore } from "@/lib/gm-server/core"
import { createServerLlm } from "@/lib/gm-server/llm"
import { loadWikiAdventureRuntime } from "@/lib/wiki-adventures/local-runtime"

// Continue on the stage of a game the site's GM runs, as the desktop app's runtime does it (runtime/game.ts): the turns
// that need no player, or the end of the round, never both. The stage keeps a round on screen until its last turns
// have been read, then asks for the next.
export async function continueSiteTurn(turnId: Id<"turns">): Promise<void> {
  const { userId } = await auth()
  if (!userId) throw new Error("Unauthorized")
  const { adventure, turn } = await assertAdventureAccessByTurn(userId, turnId)
  if (adventure.host) throw new Error("This game's Game Master runs in the host's app.")
  const core = createServerCore()
  const advance = () => core.advanceTurn({ turnId, settingId: adventure.settingId, adventurePlanId: adventure.planId })
  const current = spotlightActor(turn, adventure.spotlight)
  if (!current) {
    await advance()
    return
  }
  if (current.type === "pc" && current.controlledBy !== "ai") throw new Error("A player character still needs to act.")
  const told = turn.story?.length ?? 0
  await core.processNpcTurnsAfterCurrent(turnId)
  // A turn that told nothing leaves nothing to read, so play on to the next autonomous turn or the round's end.
  for (let more = 0; more < 8; more++) {
    const after = await assertAdventureAccessByTurn(userId, turnId)
    if (after.adventure.currentTurnId !== turnId || (after.turn.story?.length ?? 0) !== told || after.turn.reaction) return
    const next = spotlightActor(after.turn, after.adventure.spotlight)
    if (!next) {
      await advance()
      return
    }
    if (next.type === "pc" && next.controlledBy !== "ai") return
    await core.processNpcTurnsAfterCurrent(turnId)
  }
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
  const { artifacts } = await loadWikiAdventureRuntime(adventure.settingId, adventure.planId)
  const story = turn.story ?? []
  return suggestActions(
    createServerLlm(),
    actor,
    characterScript({ story, characters }, actor.id),
    characters,
    characterContext([actor]),
    artifacts.manifest.premise,
    adventure.knowledge as KnownFact[] | undefined,
    artifacts.manifest.strangers ? { story } : undefined
  )
}
