import { auth } from "@clerk/nextjs/server"
import {
  isFigureJobMaker,
  isFigureJobMode,
  MAX_PLAYER_SCULPTS_PER_HERO,
  policyAllowsSculpt,
  policyAllowsSheet,
  policyAllowsStock,
  policyAllowsVariant,
} from "@d20/gm-core/host/figures"
import { type NextRequest, NextResponse } from "next/server"
import { api } from "@/convex/_generated/api"
import type { Doc, Id } from "@/convex/_generated/dataModel"
import { AdventureAccessError, assertAdventureAccess } from "@/lib/adventure-access"
import { convex } from "@/lib/convex/server"
import { assignStockFigure, clearGuestFigure, figurePolicyOf, lobbyFiguresState, queueFigureBuild } from "@/lib/host/figures"
import { hostErrorResponse, repaintHero } from "@/lib/host/server"

// Player-facing hero art endpoint for the website lobby: the portrait and the 3D figure.
// Only seated players in this hosted adventure can customize their own hero, strictly within the host's figurePolicy,
// portrait setting and repaint limit.
export async function POST(request: NextRequest, { params }: { params: Promise<{ adventureId: string }> }) {
  try {
    const { userId } = await auth()
    if (!userId) return NextResponse.json({ error: "Sign in to choose a 3D figure." }, { status: 401 })

    const { adventureId } = await params
    const adventure = (await assertAdventureAccess(userId, adventureId as Id<"adventures">)) as Doc<"adventures">
    if (!adventure?.host) return NextResponse.json({ error: "This adventure is not hosted." }, { status: 400 })

    const body = (await request.json().catch(() => ({}))) as {
      op?: unknown
      characterId?: unknown
      first?: unknown
      figureId?: unknown
      mode?: unknown
      baseId?: unknown
      maker?: unknown
      recolor?: unknown
      sheetHash?: unknown
    }
    const characterId = typeof body.characterId === "string" ? body.characterId : undefined
    const isHost = userId === adventure.host.userId
    const policy = figurePolicyOf(adventure)

    if (body.op === "paint") {
      if (!characterId) return NextResponse.json({ error: "Choose a hero to paint." }, { status: 400 })
      await repaintHero(adventure, characterId, userId, body.first === true)
    } else if (body.op === "clear") {
      await clearGuestFigure(adventure, userId, characterId)
    } else if (body.op === "stock") {
      if (!isHost && !policyAllowsStock(policy)) {
        return NextResponse.json({ error: "The host has 3D figures turned off for this game." }, { status: 403 })
      }
      await assignStockFigure(adventure, userId, characterId, body.figureId)
    } else if (body.op === "queue") {
      if (!isFigureJobMode(body.mode)) {
        return NextResponse.json({ error: "Choose variant, sheet, or sculpt mode." }, { status: 400 })
      }
      if (!isHost) {
        if (body.mode === "variant" && !policyAllowsVariant(policy)) {
          return NextResponse.json({ error: "The host has not enabled 3D variants for this game." }, { status: 403 })
        }
        if (body.mode === "sheet" && !policyAllowsSheet(policy)) {
          return NextResponse.json({ error: "The host has not enabled custom 3D sculpts for this game." }, { status: 403 })
        }
        if (body.mode === "sculpt") {
          const maker = isFigureJobMaker(body.maker) ? body.maker : "lowpoly"
          if (!policyAllowsSculpt(policy, maker)) {
            return NextResponse.json({ error: `The host has not enabled ${maker === "hi3d" ? "Hi3D" : "Low Poly"} sculpts for this game.` }, { status: 403 })
          }
        }
      }
      await queueFigureBuild(
        adventure,
        userId,
        characterId,
        {
          mode: body.mode,
          baseId: body.baseId,
          maker: body.mode === "sculpt" ? (isFigureJobMaker(body.maker) ? body.maker : "lowpoly") : undefined,
          recolor: body.recolor,
          sheetHash: body.sheetHash,
        },
        { maxSculpts: isHost ? undefined : MAX_PLAYER_SCULPTS_PER_HERO }
      )
    } else {
      return NextResponse.json({ error: "Unknown figure operation." }, { status: 400 })
    }

    const updated = (await convex.query(api.adventure.getAdventureById, { adventureId: adventure._id })) as Doc<"adventures"> | null
    const lobbyFigures = updated ? await lobbyFiguresState(updated) : await lobbyFiguresState(adventure)
    return NextResponse.json({ ok: true, lobbyFigures })
  } catch (error) {
    if (error instanceof AdventureAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    return hostErrorResponse(error)
  }
}
