"use server"
import { auth } from "@clerk/nextjs/server"
import { canActInTurn } from "@d20/gm-core/sheet/encounter-mode"
import { applySlotEvent, slotOf } from "@d20/gm-core/sheet/turn-slot"
import { after } from "next/server"
import type { Id } from "@/convex/_generated/dataModel"
import { assertAdventureAccessByTurn, assertPlayerCharacterControl } from "@/lib/adventure-access"
import { serverStore } from "@/lib/gm-server/store"
import { refuseHostedTurn } from "@/lib/host/guard"
import { maybeTriggerStoryviewAutoGeneration } from "@/lib/services/turn-audio-service"
import type { TurnCharacter } from "@/types/adventure"

/** Ends a hero's turn with nothing written and no AI. Only their own slot is merged, so a beat saved meanwhile is kept. */
export async function skipTurn({ turnId, characterId }: { turnId: Id<"turns">; characterId: string }): Promise<void> {
  const { userId } = await auth()
  if (!userId) throw new Error("Unauthorized")

  const { adventure, turn } = await assertAdventureAccessByTurn(userId, turnId)
  await refuseHostedTurn(turnId)
  const hero = assertPlayerCharacterControl(userId, turn, characterId) as TurnCharacter
  if (!canActInTurn({ ...turn, characters: turn.characters as TurnCharacter[] }, characterId, adventure.spotlight)) throw new Error("It is not this character's turn.")
  if (slotOf(hero).phase !== "pending") throw new Error("This reply is already saved. Resolve the pending roll.")

  await serverStore.mergeTurn({
    turnId,
    actor: characterId,
    patchCharacters: [{ id: characterId, character: applySlotEvent(hero, { type: "complete" }), was: hero }],
    // A pass is still a beat taken: a focus moment has pulled the hero in.
    ...(turn.focus ? { focus: { pullIn: characterId } } : {}),
    updatedAt: Date.now(),
  })
  after(() => maybeTriggerStoryviewAutoGeneration(turnId))
}
