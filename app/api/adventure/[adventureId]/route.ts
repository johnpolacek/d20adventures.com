import { auth } from "@clerk/nextjs/server"
import { type NextRequest, NextResponse } from "next/server"
import { loadAdventureLobby } from "@/app/_actions/load-adventure"
import type { Doc, Id } from "@/convex/_generated/dataModel"
import { AdventureAccessError, assertAdventureReadAccess } from "@/lib/adventure-access"
import { guestSeat } from "@/lib/host/seats"
import { lobbyFiguresState } from "@/lib/host/figures"
import { isHostOnline } from "@/lib/host/server"
import { readJsonFromS3Cached } from "@/lib/s3-utils"
import type { Adventure } from "@/types/adventure"
import type { PC, PCTemplate } from "@/types/character"

// Helper to map Convex adventure to frontend Adventure type
function mapConvexAdventureToAdventure(raw: unknown): Adventure | null {
  if (!raw || typeof raw !== "object" || !("_id" in raw)) return null
  const a = raw as {
    _id: string
    title: string
    planId: string
    ownerId: string
    startedAt: number
    endedAt?: number
    settingId?: string
    runType?: "campaign" | "practice"
    parentAdventureId?: string
    parentTurnId?: string
    status?: "waitingForPlayers" | "active" | "completed"
    players?: Array<{ userId: string; characterId: string; controlledBy?: "ai" }>
    playerIds?: string[]
  }

  return {
    id: a._id,
    title: a.title,
    adventurePlanId: a.planId,
    settingId: a.settingId ?? "",
    ownerId: a.ownerId,
    runType: a.runType ?? "campaign",
    parentAdventureId: a.parentAdventureId,
    parentTurnId: a.parentTurnId,
    status: a.status || "active", // Default to active for backwards compatibility
    party: [],
    players: a.players ?? [],
    turns: [],
    startedAt: a.startedAt ? new Date(a.startedAt).toISOString() : "",
    endedAt: a.endedAt ? new Date(a.endedAt).toISOString() : undefined,
    pausedAt: undefined,
  }
}

export async function GET(_request: NextRequest, { params }: { params: Promise<{ adventureId: string }> }) {
  try {
    const { adventureId } = await params
    const { userId } = await auth()
    // An invited guest polls the lobby before joining. A game still waiting for players answers them too.
    const adventureData = await assertAdventureReadAccess(userId, adventureId as Id<"adventures">).then(
      ({ adventure }) => ({ adventure }),
      async (error) => {
        const waiting = userId ? await loadAdventureLobby(adventureId as Id<"adventures">) : null
        if (!waiting) throw error
        return waiting
      }
    )

    if (!adventureData?.adventure) {
      return NextResponse.json({ error: "Adventure not found" }, { status: 404 })
    }

    const adventure = mapConvexAdventureToAdventure(adventureData.adventure)

    if (!adventure) {
      return NextResponse.json({ error: "Adventure not found" }, { status: 404 })
    }

    // Resolve party array with character data
    let party: PC[] = []
    if (adventure.players && Array.isArray(adventure.players)) {
      const partyResults = await Promise.all(
        adventure.players.map(async (player: { userId: string; characterId: string; controlledBy?: "ai" }) => {
          if (typeof player.characterId === "string" && player.characterId.startsWith("characters/")) {
            try {
              const pcTemplate = (await readJsonFromS3Cached(player.characterId)) as PCTemplate
              // Convert PCTemplate to PC by adding userId + AI marker
              return { ...pcTemplate, userId: player.userId, controlledBy: player.controlledBy } as PC
            } catch (err) {
              console.error("[AdventureAPI] Failed to load custom character from S3:", player.characterId, err)
              return undefined
            }
          } else {
            // For premade characters, we need to get the adventure plan to resolve them
            // This is a simplified version - in practice you might want to pass the adventure plan ID
            return undefined
          }
        })
      )
      party = partyResults.filter((pc: PC | undefined): pc is PC => !!pc)
    }

    // In a hosted game, the open seats left, this guest's request for one, whether the host's app is open,
    // and the table's 3D figure policy/assignments/build jobs for seated players.
    const raw = adventureData.adventure as Doc<"adventures">
    const [lobbyFigures, online] = raw.host ? await Promise.all([lobbyFiguresState(raw), isHostOnline(raw)]) : [undefined, undefined]
    return NextResponse.json({
      ...adventure,
      party,
      ...(raw.host ? { seat: guestSeat(raw, userId), hostOnline: online, ...(lobbyFigures ? { lobbyFigures } : {}) } : {}),
    })
  } catch (error) {
    if (error instanceof AdventureAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    console.error("[AdventureAPI] Error fetching adventure:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
