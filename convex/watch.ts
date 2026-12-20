import { v } from "convex/values"
import { userCanAccessAdventure } from "../packages/gm-core/src/can-access"
import { filterVotesForViewer, publicSuggestionsForViewer } from "../packages/gm-core/src/host/conversation-votes"
import { filterTableForViewer, filterTurnForViewer, viewerScope } from "../packages/gm-core/src/host/private-view"
import { TABLE_CHAT_LINES, tableChatLine } from "../packages/gm-core/src/host/table"
import { mutation, type QueryCtx, query } from "./_generated/server"
import { answersOf, recentJobsOf, recentVotesOf, touchHostPresence } from "./hosting"
import { serverMutation } from "./serverSecret"

// A player's browser watches its game live: the current turn of a game the site's GM runs (`turn`, or `siteTable` for its stage), or the whole table
// of a hosted one (`hostedTable`). The Next server proves who is asking and issues a watch
// ticket (`issue`), and the browser subscribes with it. Convex pushes a new result only when the adventure
// or its turn changes, so a table left open between moves costs nothing, where the stream and the poll these replaced
// asked every few seconds for as long as the page was open.
//
// The ticket is stored as issued, not hashed. It reads only what this same database already holds, and only while
// its user is still at the table, so a copy of the table would gain nothing from it.

// A ticket outlives any sitting. Once it runs out the page asks for another.
const WATCH_MS = 12 * 60 * 60 * 1000

export const issue = serverMutation({
  args: { token: v.string(), adventureId: v.id("adventures"), userId: v.string(), admin: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    const now = Date.now()
    // Run-out tickets are cleared a few at a time, as each new one is issued.
    const stale = await ctx.db
      .query("turnWatches")
      .withIndex("by_expires", (q) => q.lt("expiresAt", now))
      .take(20)
    for (const row of stale) await ctx.db.delete(row._id)
    await ctx.db.insert("turnWatches", { ...args, createdAt: now, expiresAt: now + WATCH_MS })
  },
})

// The ticket's adventure, or why there is none. Access is asked again each time a result is worked out, so a guest
// taken off the table stops seeing it at its next change.
async function ticketed(ctx: QueryCtx, watch: string) {
  const ticket = await ctx.db
    .query("turnWatches")
    .withIndex("by_token", (q) => q.eq("token", watch))
    .unique()
  if (!ticket) return { status: "denied" as const }
  if (ticket.expiresAt < Date.now()) return { status: "expired" as const }
  const adventure = await ctx.db.get(ticket.adventureId)
  if (!adventure) return { status: "denied" as const }
  const admin = Boolean(ticket.admin)
  if (!admin && !userCanAccessAdventure(ticket.userId, adventure)) return { status: "denied" as const }
  return { status: "ok" as const, adventure, userId: ticket.userId, admin }
}

// These are the only functions a browser calls directly: the ticket is its proof.
export const turn = query({
  args: { watch: v.string() },
  handler: async (ctx, { watch }) => {
    const found = await ticketed(ctx, watch)
    if (found.status !== "ok") return found
    const rawTurn = found.adventure.currentTurnId ? await ctx.db.get(found.adventure.currentTurnId) : null
    const viewer = viewerScope(found.adventure, rawTurn, found.userId, { observer: found.admin })
    const turn = filterTurnForViewer(rawTurn, viewer)
    return { status: "ok" as const, turn }
  },
})

// A game the site's GM runs, as its stage reads it: the adventure, which holds the spotlight and what the party
// learned, its current turn, and all turns of the adventure in order (for kept-turn playback, round stepping, map
// trail, and the Story tab of the Journal).
export const siteTable = query({
  args: { watch: v.string() },
  handler: async (ctx, { watch }) => {
    const found = await ticketed(ctx, watch)
    if (found.status !== "ok") return found
    const { adventure, userId } = found
    if (adventure.host) return { status: "denied" as const }
    const rawTurns = await ctx.db
      .query("turns")
      .withIndex("by_adventure_order", (q) => q.eq("adventureId", adventure._id))
      .order("asc")
      .collect()
    const rawTurn = adventure.currentTurnId
      ? (rawTurns.find((t) => t._id === adventure.currentTurnId) ?? (await ctx.db.get(adventure.currentTurnId)))
      : null
    const filtered = filterTableForViewer({ adventure, turn: rawTurn }, userId, { observer: found.admin })
    const turns = rawTurns
      .map((t) => (t._id === rawTurn?._id ? filtered.turn : filterTurnForViewer(t, filtered.viewer)))
      .filter((t): t is NonNullable<typeof t> => t !== null)
    return { status: "ok" as const, adventure: filtered.adventure, turn: filtered.turn, turns, userId }
  },
})

// A hosted game as its players see it: the adventure, its current turn, the GM's recent work and the table chat.
// Whether the host is online turns on time passing, which a live result cannot
// follow (and a cached one would report wrongly), so it gives when the host's app was last seen and the page judges
// that by its own clock.
export const hostedTable = query({
  args: { watch: v.string() },
  handler: async (ctx, { watch }) => {
    const found = await ticketed(ctx, watch)
    if (found.status !== "ok") return found
    const { adventure, userId } = found
    if (!adventure.host) return { status: "denied" as const }
    const [rawTurns, rawJobs, messages] = await Promise.all([
      ctx.db
        .query("turns")
        .withIndex("by_adventure_order", (q) => q.eq("adventureId", adventure._id))
        .order("asc")
        .collect(),
      recentJobsOf(ctx, adventure._id),
      ctx.db
        .query("chat_messages")
        .withIndex("by_adventure_created", (q) => q.eq("adventureId", adventure._id))
        .order("desc")
        .take(TABLE_CHAT_LINES),
    ])
    const rawTurn = adventure.currentTurnId
      ? (rawTurns.find((t) => t._id === adventure.currentTurnId) ?? (await ctx.db.get(adventure.currentTurnId)))
      : null
    const rawVotes = rawTurn ? await recentVotesOf(ctx, adventure._id, rawTurn._id) : []
    const filtered = filterTableForViewer({ adventure, turn: rawTurn, jobs: rawJobs }, userId, { observer: found.admin })
    const turns = rawTurns
      .map((t) => (t._id === rawTurn?._id ? filtered.turn : filterTurnForViewer(t, filtered.viewer)))
      .filter((t): t is NonNullable<typeof t> => t !== null)
    return {
      status: "ok" as const,
      adventure: filtered.adventure,
      turn: filtered.turn,
      turns,
      answers: found.admin ? [] : await answersOf(ctx, adventure._id, userId),
      jobs: filtered.jobs ?? [],
      votes: filterVotesForViewer(rawVotes, filtered.viewer, rawTurn),
      publicSuggestions: publicSuggestionsForViewer(adventure, rawTurn, rawJobs, filtered.viewer),
      chat: messages.reverse().map(tableChatLine),
      userId,
    }
  },
})

// Tiny live heartbeat subscription for a hosted game, kept apart from `hostedTable` so 30s host pings never push
// the full adventure, turn, sheets, jobs and chat to connected guests.
export const hostPresence = query({
  args: { watch: v.string() },
  handler: async (ctx, { watch }) => {
    const found = await ticketed(ctx, watch)
    if (found.status !== "ok") return found
    if (!found.adventure.host) return { status: "denied" as const }
    const row = await ctx.db
      .query("hostPresence")
      .withIndex("by_adventure", (q) => q.eq("adventureId", found.adventure._id))
      .first()
    return { status: "ok" as const, seenAt: row?.seenAt ?? found.adventure.host.seenAt ?? null }
  },
})

// Live table chat for a lobby or floating chat panel. Convex pushes only when a new message lands,
// replacing the old /api/adventure/chat SSE loop that polled every 1.5s until Vercel timed it out.
export const chat = query({
  args: { watch: v.string(), limit: v.optional(v.number()) },
  handler: async (ctx, { watch, limit }) => {
    const found = await ticketed(ctx, watch)
    if (found.status !== "ok") return found
    const capped = Math.min(limit ?? 50, 200)
    const rows = await ctx.db
      .query("chat_messages")
      .withIndex("by_adventure_created", (q) => q.eq("adventureId", found.adventure._id))
      .order("desc")
      .take(capped)
    return { status: "ok" as const, messages: rows.reverse() }
  },
})

// The host's app follows its game's queue: the ids of the jobs running and waiting, oldest first. Its worker asks for
// the next job each time this changes, and otherwise only beats (`hostBeat`). Running jobs count too, since a queued
// job can wait on one, and the worker's own claim and finish move them. The ticket must be the host's own.
export const hostQueue = query({
  args: { watch: v.string() },
  handler: async (ctx, { watch }) => {
    const found = await ticketed(ctx, watch)
    if (found.status !== "ok") return found
    if (found.admin || found.adventure.host?.userId !== found.userId) return { status: "denied" as const }
    const [running, queued] = await Promise.all(
      (["running", "queued"] as const).map((status) =>
        ctx.db
          .query("gmJobs")
          .withIndex("by_adventure_status", (q) => q.eq("adventureId", found.adventure._id).eq("status", status))
          .order("asc")
          .take(20)
      )
    )
    const seats = (found.adventure.players ?? []).map((p) => `${p.characterId}:${p.userId}:${p.controlledBy ?? "human"}`).join("|")
    return { status: "ok" as const, jobs: [...running, ...queued].map((job) => job._id), seats }
  },
})

// The host's app says it is still open, once a minute while it follows its queue, so guests see the host online. It
// comes straight here, since a game left open all day would otherwise ask the website all day.
export const hostBeat = mutation({
  args: { watch: v.string() },
  handler: async (ctx, { watch }) => {
    const found = await ticketed(ctx, watch)
    if (found.status !== "ok") return { status: found.status }
    if (found.admin || found.adventure.host?.userId !== found.userId) return { status: "denied" as const }
    await touchHostPresence(ctx, found.adventure._id, Date.now())
    return { status: "ok" as const }
  },
})
