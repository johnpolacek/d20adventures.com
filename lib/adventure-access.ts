import type { TurnRecord } from "@d20/gm-core"
import { AdventureAccessError, assertPlayerCharacterControl as assertCoreCharacterControl } from "@d20/gm-core/access"
import { api } from "@/convex/_generated/api"
import type { Doc, Id } from "@/convex/_generated/dataModel"
import { isUserAdmin } from "@/lib/auth-utils"
import { convex } from "@/lib/convex/server"
import { createServerCore } from "@/lib/gm-server/core"

export { AdventureAccessError }

// The Convex store returns the original documents. Preserve the host-facing types.
export async function assertAdventureAccess(userId: string | null | undefined, adventureId: Id<"adventures">): Promise<Doc<"adventures">> {
  return (await createServerCore().assertAdventureAccess(userId, adventureId)) as Doc<"adventures">
}

// Read-only access for viewing a game: its players/owner, or an admin inspecting a player's game.
// Mutations stay on `assertAdventureAccess` so an admin viewing a game never alters it.
export async function assertAdventureReadAccess(
  userId: string | null | undefined,
  adventureId: Id<"adventures">
): Promise<{ adventure: Doc<"adventures">; adminViewer: boolean }> {
  try {
    const adventure = await assertAdventureAccess(userId, adventureId)
    return { adventure, adminViewer: false }
  } catch (error) {
    if (error instanceof AdventureAccessError && error.status === 403 && isUserAdmin(userId ?? null)) {
      const adventure = await convex.query(api.adventure.getAdventureById, { adventureId })
      if (!adventure) throw new AdventureAccessError(404, "Adventure not found")
      return { adventure: adventure as Doc<"adventures">, adminViewer: true }
    }
    throw error
  }
}

export async function assertAdventureAccessByTurn(userId: string | null | undefined, turnId: Id<"turns">): Promise<{ adventure: Doc<"adventures">; turn: Doc<"turns"> }> {
  return (await createServerCore().assertAdventureAccessByTurn(userId, turnId)) as { adventure: Doc<"adventures">; turn: Doc<"turns"> }
}

export function assertPlayerCharacterControl(userId: string | null | undefined, turn: Doc<"turns">, characterId: string): Doc<"turns">["characters"][number] {
  return assertCoreCharacterControl(userId, turn as TurnRecord, characterId) as Doc<"turns">["characters"][number]
}
