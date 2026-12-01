"use server"

import { auth } from "@clerk/nextjs/server"
import { spotlightActor } from "@d20/gm-core/sheet/encounter-mode"
import type { Id } from "@/convex/_generated/dataModel"
import { assertAdventureAccessByTurn } from "@/lib/adventure-access"
import { createServerCore } from "@/lib/gm-server/core"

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
  // A turn that told nothing leaves nothing to read, so the round ends at once when no one is left to act.
  const after = await assertAdventureAccessByTurn(userId, turnId)
  if (after.adventure.currentTurnId !== turnId || (after.turn.story?.length ?? 0) !== told || after.turn.reaction) return
  if (!spotlightActor(after.turn, after.adventure.spotlight)) await advance()
}
