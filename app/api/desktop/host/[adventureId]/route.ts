import { filterVotesForViewer, publicSuggestionsForViewer } from "@d20/gm-core/host/conversation-votes"
import { filterTableForViewer } from "@d20/gm-core/host/private-view"
import { NextResponse } from "next/server"
import { api } from "@/convex/_generated/api"
import { convex } from "@/lib/convex/server"
import { serverSecret } from "@/lib/convex/server-secret"
import { deviceFromRequest } from "@/lib/desktop/server"
import { postTableChat, tableChat } from "@/lib/host/chat"
import { ensureGuestFigure } from "@/lib/host/figures"
import { thrownMessage } from "@/lib/host/seats"
import { answerHostedSeatRequest, continueHostedAdventure, guestHero, HostError, hostErrorResponse, hostedAdventure, hostedSummary, passHostedSeatToAi, reassignHostedSeat, seatHost, siteOrigin, withoutSeenAt } from "@/lib/host/server"
import { startWikiAdventure } from "@/lib/wiki-adventures/start"

// A hosted game's state for the host's app: the adventure, its current turn, recent GM work, and the table chat.
export async function GET(request: Request, { params }: { params: Promise<{ adventureId: string }> }) {
  const { device, error } = await deviceFromRequest(request)
  if (error) return error
  try {
    const adventure = await hostedAdventure((await params).adventureId, device.userId)
    const [rawTurn, rawJobs, chat] = await Promise.all([
      adventure.currentTurnId ? convex.query(api.adventure.getTurnById, { turnId: adventure.currentTurnId }) : null,
      convex.query(api.hosting.recentJobs, { secret: serverSecret(), adventureId: adventure._id }),
      tableChat(adventure._id),
    ])
    const rawVotes = rawTurn
      ? await convex.query(api.hosting.recentVotes, { secret: serverSecret(), adventureId: adventure._id, turnId: rawTurn._id })
      : []
    const summary = await hostedSummary(adventure, siteOrigin(request), rawTurn)
    const filtered = filterTableForViewer({ adventure: withoutSeenAt(adventure), turn: rawTurn, jobs: rawJobs }, device.userId)
    // seenAt moves every minute, so a poll reads the same while nothing happens.
    return NextResponse.json({
      adventure: filtered.adventure,
      turn: filtered.turn,
      answers: await convex.query(api.hosting.ownAnswers, { secret: serverSecret(), adventureId: adventure._id, userId: device.userId }),
      jobs: filtered.jobs ?? [],
      votes: filterVotesForViewer(rawVotes, filtered.viewer, rawTurn),
      publicSuggestions: publicSuggestionsForViewer(adventure, rawTurn, rawJobs, filtered.viewer),
      chat,
      summary,
      userId: device.userId,
    })
  } catch (e) {
    return hostErrorResponse(e)
  }
}

// The host reads a guest's hero sheet, answers a guest's request for an open seat, removes a seated guest, says
// something in the table chat, starts the game once friends have joined in the lobby, or deletes the game.
export async function POST(request: Request, { params }: { params: Promise<{ adventureId: string }> }) {
  const { device, error } = await deviceFromRequest(request)
  if (error) return error
  try {
    const adventure = await hostedAdventure((await params).adventureId, device.userId)
    const { action, ...body } = (await request.json()) as { action?: string; userId?: unknown; characterId?: unknown; approve?: unknown; note?: unknown; text?: unknown; ais?: unknown; target?: unknown }
    // A guest who brings several heroes is asked about by hero.
    const characterId = typeof body.characterId === "string" ? body.characterId : undefined
    if (action === "sheet") {
      if (typeof body.userId !== "string") return NextResponse.json({ error: "Choose a guest." }, { status: 400 })
      return NextResponse.json({ sheet: await guestHero(adventure, body.userId, characterId) })
    }
    if (action === "remove") {
      if (typeof body.userId !== "string") return NextResponse.json({ error: "Choose a guest." }, { status: 400 })
      const removal = { userId: body.userId, name: (await guestHero(adventure, body.userId)).name, note: typeof body.note === "string" ? body.note : undefined }
      await convex.mutation(api.hosting.removeGuest, { secret: serverSecret(), adventureId: adventure._id, hostUserId: device.userId, ...removal }).catch((e) => {
        throw new HostError(409, thrownMessage(e, "The guest could not be removed."))
      })
      return NextResponse.json({ removed: true })
    }
    if (action === "answer") {
      if (typeof body.userId !== "string" || typeof body.approve !== "boolean") return NextResponse.json({ error: "Choose a request to answer." }, { status: 400 })
      const note = typeof body.note === "string" ? body.note : undefined
      await answerHostedSeatRequest(adventure, device.userId, { userId: body.userId, characterId, approve: body.approve, note })
      return NextResponse.json({ answered: true })
    }
    if (action === "delete") {
      await convex.mutation(api.adventure.deleteAdventureCascade, { adventureId: adventure._id })
      return NextResponse.json({ deleted: true })
    }
    if (action === "reassignSeat") {
      if (!characterId) return NextResponse.json({ error: "Choose a hero to reassign." }, { status: 400 })
      const rawTarget = body.target as { kind?: unknown; userId?: unknown } | undefined
      const target =
        rawTarget?.kind === "host"
          ? ({ kind: "host" } as const)
          : rawTarget?.kind === "ai"
            ? ({ kind: "ai" } as const)
            : rawTarget?.kind === "guest" && typeof rawTarget.userId === "string" && rawTarget.userId.trim()
              ? ({ kind: "guest", userId: rawTarget.userId.trim() } as const)
              : null
      if (!target) return NextResponse.json({ error: "Choose who plays this seat." }, { status: 400 })
      const outcome = await reassignHostedSeat(adventure, device.userId, { characterId, target })
      return NextResponse.json({ reassigned: true, ...outcome })
    }
    if (action === "passSeatToAi") {
      if (!characterId) return NextResponse.json({ error: "Choose a hero to hand to AI." }, { status: 400 })
      const outcome = await passHostedSeatToAi(adventure, device.userId, characterId)
      return NextResponse.json({ reassigned: true, ...outcome })
    }
    if (action === "chat") {
      const text = typeof body.text === "string" ? body.text.trim() : ""
      if (!text || text.length > 1000) return NextResponse.json({ error: "Write a message of up to 1000 characters." }, { status: 400 })
      return NextResponse.json({ chat: await postTableChat(adventure, device.userId, text) })
    }
    if (action === "continue") {
      const next = await continueHostedAdventure({ userId: device.userId, deviceId: device.deviceId, fromAdventure: adventure })
      return NextResponse.json({ hosted: await hostedSummary(next, siteOrigin(request)) })
    }
    if (action !== "start") return NextResponse.json({ error: "Unknown action." }, { status: 400 })
    if (adventure.status !== "waitingForPlayers" || adventure.currentTurnId) return NextResponse.json({ error: "This game has already started." }, { status: 409 })
    // Where guests chose first, the heroes nobody chose that the host gives to AI. The rest are the host's.
    const ais = Array.isArray(body.ais) ? body.ais.filter((id): id is string => typeof id === "string") : undefined
    const turnId = await startWikiAdventure(await seatHost(adventure, ais))
    return NextResponse.json({ turnId })
  } catch (e) {
    return hostErrorResponse(e)
  }
}
