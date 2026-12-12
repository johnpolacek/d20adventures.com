"use server"

import { auth } from "@clerk/nextjs/server"
import type { Id } from "@/convex/_generated/dataModel"
import { assertAdventureAccess, assertAdventureAccessByTurn } from "@/lib/adventure-access"
import { postTableChat } from "@/lib/host/chat"
import { type HostedAction, leaveHostedSeat, queueAction } from "@/lib/host/server"

// A player's action in a hosted game waits for the host's app, which runs the GM. Players see the result on the turn.
// Returns the job's id, by which a request for suggested replies finds its answer. Gear and trade actions are applied
// at once and queue no job, so they return none.
export async function queueHostedAction(action: HostedAction): Promise<string | undefined> {
  const { userId } = await auth()
  const { adventure } = await assertAdventureAccessByTurn(userId, action.turnId as Id<"turns">)
  const queued = await queueAction(adventure, userId!, action)
  return typeof queued === "string" ? queued : undefined
}

// A player says something in a hosted game's table chat. Returns the chat with their line in it.
export async function sendHostedChat({ adventureId, text }: { adventureId: string; text: string }) {
  const { userId } = await auth()
  const adventure = await assertAdventureAccess(userId, adventureId as Id<"adventures">)
  const line = text.trim()
  if (!adventure.host || !line || line.length > 1000) throw new Error("Write a message of up to 1000 characters.")
  return postTableChat(adventure, userId!, line)
}

// A guest voluntarily leaves their seat on an active hosted game and hands control of their hero to the AI.
export async function leaveHostedSeatAction({ adventureId, characterId }: { adventureId: string; characterId?: string }) {
  const { userId } = await auth()
  const adventure = await assertAdventureAccess(userId, adventureId as Id<"adventures">)
  return leaveHostedSeat(adventure, userId!, characterId)
}
