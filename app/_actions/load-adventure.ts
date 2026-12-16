"use server"
import { auth } from "@clerk/nextjs/server"
import { filterAdventureForViewer, filterTurnForViewer, viewerScope } from "@d20/gm-core/host/private-view"
import { api } from "@/convex/_generated/api"
import type { Id } from "@/convex/_generated/dataModel"
import { AdventureAccessError, assertAdventureReadAccess } from "@/lib/adventure-access"
import { convex } from "@/lib/convex/server"

export async function loadAdventureWithNpc(adventureId: Id<"adventures">) {
  const { userId } = await auth()
  if (!userId) return null

  let adminViewer = false
  try {
    const access = await assertAdventureReadAccess(userId, adventureId)
    adminViewer = access.adminViewer
  } catch (error) {
    if (error instanceof AdventureAccessError) return null
    throw error
  }

  const loaded = adminViewer
    ? await convex.query(api.adventure.getCurrentAdventure, { adventureId, refreshKey: Date.now() })
    : await convex.mutation(api.adventure.getCurrentAdventureWithNpcProcessing, { adventureId, refreshKey: Date.now() })
  if (!loaded?.adventure) return loaded
  const viewer = viewerScope(loaded.adventure, loaded.currentTurn, userId, { observer: adminViewer })
  return {
    ...loaded,
    adminViewer,
    adventure: filterAdventureForViewer(loaded.adventure, viewer),
    currentTurn: filterTurnForViewer(loaded.currentTurn, viewer),
  }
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

  const { adventure, adminViewer } = await assertAdventureReadAccess(userId, adventureId)
  const rawTurn = await convex.query(api.adventure.getTurnByOrder, { adventureId, order: turnOrder })
  const viewer = viewerScope(adventure, rawTurn, userId, { observer: adminViewer })
  return { adventure: filterAdventureForViewer(adventure, viewer), currentTurn: filterTurnForViewer(rawTurn, viewer) }
}

export async function getAdventureTurns(adventureId: Id<"adventures">) {
  const { userId } = await auth()
  if (!userId) throw new Error("Unauthorized")
  const { adventure, adminViewer } = await assertAdventureReadAccess(userId, adventureId)
  const turns = await convex.query(api.adventure.getTurnsByAdventure, { adventureId })
  return turns.map((turn) => filterTurnForViewer(turn, viewerScope(adventure, turn, userId, { observer: adminViewer })))
}

export async function getTurnNavigationInfo(adventureId: Id<"adventures">) {
  const { userId } = await auth()
  if (!userId) return null

  await assertAdventureReadAccess(userId, adventureId)
  return convex.query(api.adventure.getTurnNavigationInfo, { adventureId })
}
