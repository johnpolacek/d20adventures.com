"use server"
import { auth } from "@clerk/nextjs/server"
import { api } from "@/convex/_generated/api"
import type { Id } from "@/convex/_generated/dataModel"
import { AdventureAccessError, assertAdventureAccess } from "@/lib/adventure-access"
import { convex } from "@/lib/convex/server"

export async function loadAdventureWithNpc(adventureId: Id<"adventures">) {
  const { userId } = await auth()
  if (!userId) return null

  try {
    await assertAdventureAccess(userId, adventureId)
  } catch (error) {
    if (error instanceof AdventureAccessError) return null
    throw error
  }

  return convex.mutation(api.adventure.getCurrentAdventureWithNpcProcessing, { adventureId, refreshKey: Date.now() })
}

// A game open for invitees — waiting for players, or an active hosted game accepting drop-in guests —
// for anyone holding its invite link, signed in or not. Never leaks active turn contents before joining.
export async function loadAdventureLobby(adventureId: Id<"adventures">) {
  const adventure = await convex.query(api.adventure.getAdventureById, { adventureId }).catch(() => null)
  if (!adventure || (adventure.runType ?? "campaign") === "practice") return null
  const waitingLobby = adventure.status === "waitingForPlayers" && !adventure.currentTurnId
  const activeDropIn = Boolean(adventure.host) && adventure.status === "active"
  if (!waitingLobby && !activeDropIn) return null
  return { adventure, currentTurn: null }
}

export async function loadAdventureWithTurnByOrder(adventureId: Id<"adventures">, turnOrder: number) {
  const { userId } = await auth()
  if (!userId) return null

  const adventure = await assertAdventureAccess(userId, adventureId)
  const turn = await convex.query(api.adventure.getTurnByOrder, { adventureId, order: turnOrder })
  return { adventure, currentTurn: turn }
}

export async function getAdventureTurns(adventureId: Id<"adventures">) {
  const { userId } = await auth()
  if (!userId) throw new Error("Unauthorized")
  await assertAdventureAccess(userId, adventureId)
  return convex.query(api.adventure.getTurnsByAdventure, { adventureId })
}

export async function getTurnNavigationInfo(adventureId: Id<"adventures">) {
  const { userId } = await auth()
  if (!userId) return null

  await assertAdventureAccess(userId, adventureId)
  return convex.query(api.adventure.getTurnNavigationInfo, { adventureId })
}
