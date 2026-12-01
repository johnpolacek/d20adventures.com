import { v } from "convex/values"
import { DEFAULT_EST_PLAYTHROUGH_USD } from "../lib/sponsors/math"
import { chargeSponsors } from "../lib/sponsors/queue"
import { type MutationCtx, mutation, type QueryCtx, query } from "./_generated/server"
import { requireServer } from "./serverSecret"
import { inLine, queueRow } from "./sponsors"

// The site pays for its own GM's AI calls. Each call adds its cost to the day's row, and the server stops calling once
// the day reaches the limit (lib/gm-server/budget.ts). The limit is the owner's, set on the admin page.
// A demo sponsor (convex/sponsors.ts) pays ahead of the limit: while one has money left, the demo stays open, and each
// call is charged to them first. What they cannot cover falls to the owner's day.

export const DEFAULT_DAILY_USD = 1

async function settings(ctx: QueryCtx) {
  const row = await ctx.db.query("aiBudget").first()
  return { limit: row?.dailyUsd ?? DEFAULT_DAILY_USD, estPlaythroughUsd: row?.estPlaythroughUsd ?? DEFAULT_EST_PLAYTHROUGH_USD }
}

/** What a day has cost so far, the limit, and what the active sponsor has left. */
export const day = query({
  args: { secret: v.string(), day: v.string() },
  handler: async (ctx, args) => {
    requireServer(args.secret)
    const row = await ctx.db
      .query("aiSpend")
      .withIndex("by_day", (q) => q.eq("day", args.day))
      .unique()
    const sponsor = await ctx.db
      .query("demoSponsors")
      .withIndex("by_status", (q) => q.eq("status", "active"))
      .first()
    return {
      usd: row?.usd ?? 0,
      sponsoredUsd: row?.sponsoredUsd ?? 0,
      calls: row?.calls ?? 0,
      ...(await settings(ctx)),
      sponsorRemainingUsd: sponsor && sponsor.remainingUsd > 0 ? sponsor.remainingUsd : 0,
    }
  },
})

/** Adds one call's cost: to the sponsors in line first (lib/sponsors/queue.ts), and what they cannot cover to its day. */
export const spend = mutation({
  args: { secret: v.string(), day: v.string(), usd: v.number() },
  handler: async (ctx, args) => {
    requireServer(args.secret)
    const now = Date.now()
    const { patches, ownerUsd } = chargeSponsors((await inLine(ctx)).map(queueRow), args.usd, now)
    for (const { id, ...change } of patches) await ctx.db.patch(id, { ...change, updatedAt: now })
    const sponsoredUsd = args.usd - ownerUsd
    const row = await ctx.db
      .query("aiSpend")
      .withIndex("by_day", (q) => q.eq("day", args.day))
      .unique()
    if (row) await ctx.db.patch(row._id, { usd: row.usd + ownerUsd, sponsoredUsd: (row.sponsoredUsd ?? 0) + sponsoredUsd, calls: row.calls + 1 })
    else await ctx.db.insert("aiSpend", { day: args.day, usd: ownerUsd, sponsoredUsd, calls: 1 })
  },
})

async function saveSettings(ctx: MutationCtx, change: { dailyUsd?: number; estPlaythroughUsd?: number }) {
  const row = await ctx.db.query("aiBudget").first()
  if (row) await ctx.db.patch(row._id, { ...change, updatedAt: Date.now() })
  else await ctx.db.insert("aiBudget", { dailyUsd: DEFAULT_DAILY_USD, ...change, updatedAt: Date.now() })
}

/** Sets the daily limit, in US dollars. */
export const setLimit = mutation({
  args: { secret: v.string(), dailyUsd: v.number() },
  handler: async (ctx, args) => {
    requireServer(args.secret)
    if (!(args.dailyUsd >= 0)) throw new Error("The limit must be zero or more.")
    await saveSettings(ctx, { dailyUsd: args.dailyUsd })
  },
})

/** Sets what one demo playthrough is reckoned to cost, in US dollars. */
export const setEstimate = mutation({
  args: { secret: v.string(), estPlaythroughUsd: v.number() },
  handler: async (ctx, args) => {
    requireServer(args.secret)
    if (!(args.estPlaythroughUsd > 0)) throw new Error("The estimate must be more than zero.")
    await saveSettings(ctx, { estPlaythroughUsd: args.estPlaythroughUsd })
  },
})
