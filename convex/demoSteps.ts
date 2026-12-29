import { v } from "convex/values"
import { DEMO_STEPS, type DemoStep, mayEmail } from "../lib/demo-next/steps"
import type { MutationCtx } from "./_generated/server"
import { serverMutation, serverQuery } from "./serverSecret"

// The steps players take from the end of the web demo to its next adventure in the desktop app (lib/demo-next). A
// signed-in player has one row for each step, adventure and day. Anyone else only adds to a daily count, with nothing
// kept about them.

const step = v.union(...DEMO_STEPS.map((s) => v.literal(s)))
const today = () => new Date().toISOString().slice(0, 10)

const rowOf = (ctx: MutationCtx, userId: string, planId: string, step: DemoStep) =>
  ctx.db
    .query("demoSteps")
    .withIndex("by_key", (q) => q.eq("userId", userId).eq("planId", planId).eq("step", step).eq("day", today()))
    .unique()

async function keep(ctx: MutationCtx, userId: string, planId: string, step: DemoStep) {
  const now = Date.now()
  const row = await rowOf(ctx, userId, planId, step)
  if (row) await ctx.db.patch("demoSteps", row._id, { count: row.count + 1, lastAt: now })
  else await ctx.db.insert("demoSteps", { userId, planId, step, day: today(), count: 1, firstAt: now, lastAt: now })
}

export const record = serverMutation({
  args: { planId: v.string(), steps: v.array(step), userId: v.optional(v.string()) },
  handler: async (ctx, { planId, steps, userId }) => {
    for (const step of steps as DemoStep[]) {
      if (userId) {
        await keep(ctx, userId, planId, step)
        continue
      }
      const row = await ctx.db
        .query("demoStepCounts")
        .withIndex("by_key", (q) => q.eq("day", today()).eq("planId", planId).eq("step", step))
        .unique()
      if (row) await ctx.db.patch("demoStepCounts", row._id, { count: row.count + 1 })
      else await ctx.db.insert("demoStepCounts", { day: today(), planId, step, count: 1 })
    }
  },
})

/** Takes one of the player's emails for today before it is sent, so two presses at once send one. False when they have none left. */
export const claimEmail = serverMutation({
  args: { userId: v.string(), planId: v.string() },
  handler: async (ctx, { userId, planId }) => {
    if (!mayEmail(await rowOf(ctx, userId, planId, "email"), Date.now())) return false
    await keep(ctx, userId, planId, "email")
    return true
  },
})

/** Gives back an email that could not be sent. */
export const releaseEmail = serverMutation({
  args: { userId: v.string(), planId: v.string() },
  handler: async (ctx, { userId, planId }) => {
    const row = await rowOf(ctx, userId, planId, "email")
    if (!row) return
    if (row.count > 1) await ctx.db.patch("demoSteps", row._id, { count: row.count - 1, lastAt: 0 })
    else await ctx.db.delete("demoSteps", row._id)
  },
})

/** For the admin page: players' steps since a day, newest first, and the counts of visitors who were signed out. */
export const adminSteps = serverQuery({
  args: { sinceDay: v.string() },
  handler: async (ctx, { sinceDay }) => {
    const [players, visitors] = await Promise.all([
      ctx.db
        .query("demoSteps")
        .withIndex("by_day", (q) => q.gte("day", sinceDay))
        .order("desc")
        .take(3000),
      ctx.db
        .query("demoStepCounts")
        .withIndex("by_key", (q) => q.gte("day", sinceDay))
        .take(3000),
    ])
    return { players, visitors }
  },
})

/** Deletes steps from before a day, up to `limit` of each kind. */
export const purge = serverMutation({
  args: { beforeDay: v.string(), limit: v.number() },
  handler: async (ctx, { beforeDay, limit }) => {
    const [players, visitors] = await Promise.all([
      ctx.db
        .query("demoSteps")
        .withIndex("by_day", (q) => q.lt("day", beforeDay))
        .take(limit),
      ctx.db
        .query("demoStepCounts")
        .withIndex("by_key", (q) => q.lt("day", beforeDay))
        .take(limit),
    ])
    for (const row of players) await ctx.db.delete("demoSteps", row._id)
    for (const row of visitors) await ctx.db.delete("demoStepCounts", row._id)
    return players.length + visitors.length
  },
})
