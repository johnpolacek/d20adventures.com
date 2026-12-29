import { v } from "convex/values"
import { budgetUsdOf } from "../lib/sponsors/math"
import { approvedStatus, fifo, nextActive, type QueueRow } from "../lib/sponsors/queue"
import type { Doc, Id } from "./_generated/dataModel"
import type { MutationCtx, QueryCtx } from "./_generated/server"
import { serverMutation, serverQuery } from "./serverSecret"

// Demo sponsors: people who paid to keep the demo open (lib/sponsors). A row is made when checkout starts, completed by
// Stripe's webhook, and checked by a cheap model before it shows. aiBudget.spend charges the active one.

type Sponsor = Doc<"demoSponsors">

/** The sponsors in line to pay: the active one and those queued, oldest first. */
export async function inLine(ctx: QueryCtx): Promise<Sponsor[]> {
  const [active, queued] = await Promise.all(
    (["active", "queued"] as const).map((status) =>
      ctx.db
        .query("demoSponsors")
        .withIndex("by_status", (q) => q.eq("status", status))
        .collect()
    )
  )
  return [...active, ...queued.sort((a, b) => fifo(queueRow(a), queueRow(b)))]
}

export const queueRow = (row: Sponsor): QueueRow<Id<"demoSponsors">> => ({ id: row._id, status: row.status, remainingUsd: row.remainingUsd, paidAt: row.paidAt, createdAt: row.createdAt })

/** What the public may see of a sponsor. An anonymous or hidden one shows no name, link or message. */
function shown(row: Sponsor) {
  const named = !row.anonymous && !row.hidden
  return {
    id: row._id,
    name: named ? row.displayName : "Anonymous",
    url: named ? row.url : undefined,
    message: named ? row.message : undefined,
    paidAt: row.paidAt ?? row.createdAt,
  }
}
export type ShownSponsor = ReturnType<typeof shown>

const bySession = (ctx: QueryCtx, stripeSessionId: string) =>
  ctx.db
    .query("demoSponsors")
    .withIndex("by_stripe_session", (q) => q.eq("stripeSessionId", stripeSessionId))
    .unique()

/** A checkout begun: the sponsor's words wait here, unpaid, until Stripe says the payment went through. */
export const begin = serverMutation({
  args: {
    stripeSessionId: v.string(),
    userId: v.optional(v.string()),
    paidCents: v.number(),
    displayName: v.string(),
    url: v.optional(v.string()),
    message: v.optional(v.string()),
    anonymous: v.boolean(),
  },
  handler: async (ctx, args) => {
    if (await bySession(ctx, args.stripeSessionId)) return
    const now = Date.now()
    const budgetUsd = budgetUsdOf(args.paidCents)
    await ctx.db.insert("demoSponsors", { ...args, budgetUsd, remainingUsd: budgetUsd, status: "pending_payment", createdAt: now, updatedAt: now })
  },
})

export const forSession = serverQuery({
  args: { stripeSessionId: v.string() },
  handler: (ctx, { stripeSessionId }) => bySession(ctx, stripeSessionId),
})

/**
 * Stripe says a sponsorship is paid. Approved, it joins the line, active when no one else is. Flagged, it waits for the
 * owner on /admin/sponsors, holding its budget until approved or refunded. Idempotent: only an unpaid row changes.
 */
export const complete = serverMutation({
  args: {
    stripeSessionId: v.string(),
    stripePaymentIntentId: v.optional(v.string()),
    email: v.optional(v.string()),
    paidCents: v.number(),
    approved: v.boolean(),
    moderationReason: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const row = await bySession(ctx, args.stripeSessionId)
    if (!row || row.status !== "pending_payment") return { changed: false }
    const now = Date.now()
    const budgetUsd = budgetUsdOf(args.paidCents)
    const status = args.approved ? approvedStatus((await inLine(ctx)).map(queueRow)) : "pending_review"
    await ctx.db.patch(row._id, {
      stripePaymentIntentId: args.stripePaymentIntentId,
      email: args.email,
      paidCents: args.paidCents,
      budgetUsd,
      remainingUsd: budgetUsd,
      status,
      moderationReason: args.moderationReason,
      paidAt: now,
      updatedAt: now,
      ...(status === "active" && { activatedAt: now }),
    })
    return { changed: true, status }
  },
})

/** A checkout that expired or whose payment failed: its unpaid row goes. A paid row is never touched. */
export const abandon = serverMutation({
  args: { stripeSessionId: v.string() },
  handler: async (ctx, { stripeSessionId }) => {
    const row = await bySession(ctx, stripeSessionId)
    if (!row || row.status !== "pending_payment") return { removed: false }
    await ctx.db.delete(row._id)
    return { removed: true }
  },
})

async function estimate(ctx: QueryCtx) {
  return (await ctx.db.query("aiBudget").first())?.estPlaythroughUsd
}

/** What /sponsors shows: who pays for the demo now, who is next, and everyone who has, newest first. */
export const publicView = serverQuery({
  handler: async (ctx) => {
    const line = await inLine(ctx)
    const done = await ctx.db
      .query("demoSponsors")
      .withIndex("by_status", (q) => q.eq("status", "depleted"))
      .collect()
    const active = line.find((row) => row.status === "active")
    return {
      active: active ? shown(active) : null,
      upNext: line.filter((row) => row.status === "queued" && !row.hidden).map(shown),
      roster: [...line, ...done]
        .filter((row) => !row.hidden)
        .sort((a, b) => fifo(queueRow(b), queueRow(a)))
        .map(shown),
      estPlaythroughUsd: await estimate(ctx),
    }
  },
})

/** The sponsor paying for the demo now, as the public sees it, or null. */
export const activeSponsor = serverQuery({
  handler: async (ctx) => {
    const row = await ctx.db
      .query("demoSponsors")
      .withIndex("by_status", (q) => q.eq("status", "active"))
      .first()
    return row && row.remainingUsd > 0 ? shown(row) : null
  },
})

/** Every paid sponsorship, newest first, for /admin/sponsors. */
export const adminList = serverQuery({
  handler: async (ctx) => {
    const rows = await ctx.db.query("demoSponsors").order("desc").collect()
    return rows.filter((row) => row.status !== "pending_payment")
  },
})

async function load(ctx: MutationCtx, id: Id<"demoSponsors">) {
  const row = await ctx.db.get(id)
  if (!row) throw new Error("No such sponsor.")
  return row
}

/** Lets a held sponsorship into the line. */
export const approve = serverMutation({
  args: { id: v.id("demoSponsors") },
  handler: async (ctx, { id }) => {
    const row = await load(ctx, id)
    if (row.status !== "pending_review") throw new Error("Only a sponsorship held for review can be approved.")
    const now = Date.now()
    const status = approvedStatus((await inLine(ctx)).map(queueRow))
    await ctx.db.patch(id, { status, moderationReason: undefined, updatedAt: now, ...(status === "active" && { activatedAt: now }) })
  },
})

/** Fixes what a sponsor wrote. The server checks it first (lib/sponsors/math.ts). */
export const edit = serverMutation({
  args: { id: v.id("demoSponsors"), displayName: v.string(), url: v.optional(v.string()), message: v.optional(v.string()), anonymous: v.boolean() },
  handler: async (ctx, { id, ...profile }) => {
    await load(ctx, id)
    // Named, so an emptied link or message is cleared rather than left out of the patch.
    await ctx.db.patch(id, { ...profile, url: profile.url, message: profile.message, updatedAt: Date.now() })
  },
})

/** Keeps a sponsor off the public pages, or shows them again. Its place in line and its budget stay. */
export const setHidden = serverMutation({
  args: { id: v.id("demoSponsors"), hidden: v.boolean() },
  handler: async (ctx, { id, hidden }) => {
    await load(ctx, id)
    await ctx.db.patch(id, { hidden, updatedAt: Date.now() })
  },
})

/** Ends a sponsorship whose money went back: its budget is gone, and if it was paying, the next in line takes over. */
async function refund(ctx: MutationCtx, row: Sponsor) {
  if (row.status === "refunded") return
  const now = Date.now()
  await ctx.db.patch(row._id, { status: "refunded", remainingUsd: 0, refundedAt: now, updatedAt: now })
  if (row.status !== "active") return
  const next = nextActive((await inLine(ctx)).map(queueRow))
  if (next) await ctx.db.patch(next, { status: "active", activatedAt: now, updatedAt: now })
}

/** A sponsorship the owner refunded on /admin/sponsors. */
export const markRefunded = serverMutation({
  args: { id: v.id("demoSponsors") },
  handler: async (ctx, { id }) => refund(ctx, await load(ctx, id)),
})

/** Stripe says a payment was refunded or disputed. Most payments are not sponsorships, so finding none is no fault. */
export const markPaymentRefunded = serverMutation({
  args: { stripePaymentIntentId: v.string() },
  handler: async (ctx, { stripePaymentIntentId }) => {
    const row = await ctx.db
      .query("demoSponsors")
      .withIndex("by_payment_intent", (q) => q.eq("stripePaymentIntentId", stripePaymentIntentId))
      .unique()
    if (row) await refund(ctx, row)
    return { found: row !== null }
  },
})
