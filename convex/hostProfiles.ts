import { v } from "convex/values"
import { mutation, query } from "./_generated/server"
import { requireServer } from "./serverSecret"

const HANDLE_RE = /^[a-z0-9][a-z0-9_-]{1,31}$/

const RESERVED_HANDLES = new Set([
  "about",
  "account",
  "admin",
  "api",
  "assets",
  "contact",
  "d20",
  "d20adventures",
  "designs",
  "desktop",
  "dev",
  "evaluations",
  "gm",
  "help",
  "host",
  "hosting",
  "join",
  "lands",
  "licenses",
  "mailing-list",
  "me",
  "og",
  "play",
  "player",
  "playtest",
  "privacy",
  "settings",
  "sign-in",
  "sign-up",
  "sponsors",
  "sso-callback",
  "support",
  "table",
  "tables",
  "terms",
  "ui",
  "unsubscribe",
  "updates",
  "vision",
  "vr",
])

// A host's desktop app heartbeats every ~60s while running. Consider an in-progress hosted table live if its host was
// seen within the last 10 minutes; a waitingForPlayers lobby is live as soon as the host opens it.
const LIVE_PRESENCE_MS = 10 * 60 * 1000

export function normalizeHandle(raw: string): string {
  return raw.trim().replace(/^@+/, "").toLowerCase()
}

export function validateHandle(raw: string): { ok: true; handle: string } | { ok: false; error: string } {
  const handle = normalizeHandle(raw)
  if (!HANDLE_RE.test(handle)) {
    return {
      ok: false,
      error: "Handle must be 2–32 characters using lowercase letters, numbers, hyphens, or underscores.",
    }
  }
  if (RESERVED_HANDLES.has(handle)) {
    return { ok: false, error: `“@${handle}” is reserved. Pick another handle.` }
  }
  return { ok: true, handle }
}

function cleanOptional(value: string | undefined, max: number): string | undefined {
  if (typeof value !== "string") return undefined
  const trimmed = value.trim()
  if (!trimmed) return undefined
  return trimmed.slice(0, max)
}

/** Look up a host's own profile by Clerk userId (for /account and desktop host summary). */
export const getByUserId = query({
  args: { secret: v.string(), userId: v.string() },
  handler: async (ctx, { secret, userId }) => {
    requireServer(secret)
    const row = await ctx.db
      .query("hostProfiles")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first()
    if (!row) return null
    return {
      handle: row.handle,
      displayName: row.displayName,
      bio: row.bio,
      schedule: row.schedule,
      heroPolicy: row.heroPolicy,
      voicePolicy: row.voicePolicy,
      updatedAt: row.updatedAt,
    }
  },
})

/** Create or update a host's public @handle profile. */
export const upsert = mutation({
  args: {
    secret: v.string(),
    userId: v.string(),
    handle: v.string(),
    displayName: v.string(),
    bio: v.optional(v.string()),
    schedule: v.optional(v.string()),
    heroPolicy: v.optional(v.string()),
    voicePolicy: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    requireServer(args.secret)
    const checked = validateHandle(args.handle)
    if (!checked.ok) return { ok: false as const, error: checked.error }

    const displayName = args.displayName.trim().slice(0, 80)
    if (!displayName) return { ok: false as const, error: "Display name is required." }

    const existingByHandle = await ctx.db
      .query("hostProfiles")
      .withIndex("by_handle", (q) => q.eq("handle", checked.handle))
      .first()
    if (existingByHandle && existingByHandle.userId !== args.userId) {
      return { ok: false as const, error: `“@${checked.handle}” is already taken.` }
    }

    const existingByUser = await ctx.db
      .query("hostProfiles")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .first()

    const doc = {
      handle: checked.handle,
      displayName,
      bio: cleanOptional(args.bio, 320),
      schedule: cleanOptional(args.schedule, 80),
      heroPolicy: cleanOptional(args.heroPolicy, 60),
      voicePolicy: cleanOptional(args.voicePolicy, 60),
      updatedAt: Date.now(),
    }

    if (existingByUser) {
      await ctx.db.patch(existingByUser._id, doc)
    } else {
      await ctx.db.insert("hostProfiles", { userId: args.userId, ...doc })
    }

    return { ok: true as const, profile: doc }
  },
})

/** Public host page view by @handle: profile, live hosted table (if any), and recent campaigns. */
export const getPublicByHandle = query({
  args: { secret: v.string(), handle: v.string() },
  handler: async (ctx, { secret, handle: rawHandle }) => {
    requireServer(secret)
    const handle = normalizeHandle(rawHandle)
    if (!handle) return null

    const profile = await ctx.db
      .query("hostProfiles")
      .withIndex("by_handle", (q) => q.eq("handle", handle))
      .first()
    if (!profile) return null

    const owned = await ctx.db
      .query("adventures")
      .withIndex("by_owner", (q) => q.eq("ownerId", profile.userId))
      .collect()

    const hosted = owned
      .filter((a) => a.host?.userId === profile.userId)
      .sort((a, b) => (b.updatedAt ?? b.createdAt) - (a.updatedAt ?? a.createdAt))

    const now = Date.now()

    // Find the most recently active live table: waitingForPlayers, or inProgress with a fresh host heartbeat.
    let live:
      | {
          adventureId: string
          settingId: string
          planId: string
          title: string
          status: "waitingForPlayers" | "active"
          round: number
          openSeats: number
          seatedHeroes: { id: string; name: string; isHost: boolean }[]
          invitePath: string
        }
      | null = null

    for (const adv of hosted) {
      const status = adv.status ?? "waitingForPlayers"
      if (status !== "waitingForPlayers" && status !== "active") continue

      if (status === "active") {
        const presence = await ctx.db
          .query("hostPresence")
          .withIndex("by_adventure", (q) => q.eq("adventureId", adv._id))
          .first()
        const seenAt = presence?.seenAt ?? adv.host?.seenAt ?? 0
        if (now - seenAt > LIVE_PRESENCE_MS) continue
      }

      const host = adv.host!
      const players = adv.players ?? []
      let round = 0
      const heroNames = new Map<string, string>()
      for (const s of host.seats ?? []) heroNames.set(s.id, s.name)
      if (adv.currentTurnId) {
        const turn = await ctx.db.get(adv.currentTurnId)
        round = turn?.order ?? 0
        for (const c of turn?.characters ?? []) {
          if (c.name) heroNames.set(c.id, c.name)
        }
      }

      const seatedHeroes = players
        .filter((p) => p.controlledBy !== "ai")
        .map((p) => ({
          id: p.characterId,
          name:
            heroNames.get(p.characterId) ??
            p.characterId
              .replace(/^hero-/, "")
              .split(/[-_]/)
              .filter(Boolean)
              .map((w) => w[0].toUpperCase() + w.slice(1))
              .join(" "),
          isHost: p.userId === profile.userId,
        }))

      const takenIds = new Set(players.map((p) => p.characterId))
      const heldOpen = (host.seats ?? []).filter((s) => !takenIds.has(s.id)).length
      const openSlots = Math.max(0, host.open ?? 0)
      const openSeats = host.flex ? openSlots : heldOpen + openSlots

      live = {
        adventureId: adv._id,
        settingId: adv.settingId,
        planId: adv.planId,
        title: adv.title,
        status,
        round,
        openSeats,
        seatedHeroes,
        invitePath: `/settings/${adv.settingId}/${adv.planId}/${adv._id}`,
      }
      break
    }

    // Group hosted adventures by (settingId, planId) for the Campaigns & Recent Tables feed.
    const byPlan = new Map<
      string,
      {
        settingId: string
        planId: string
        title: string
        status: string
        runs: number
        playerCount: number
        updatedAt: number
      }
    >()

    for (const adv of hosted) {
      const key = `${adv.settingId}:${adv.planId}`
      const existing = byPlan.get(key)
      const updatedAt = adv.updatedAt ?? adv.createdAt
      if (!existing) {
        byPlan.set(key, {
          settingId: adv.settingId,
          planId: adv.planId,
          title: adv.title,
          status: adv.status ?? "waitingForPlayers",
          runs: 1,
          playerCount: adv.playerIds.length,
          updatedAt,
        })
      } else {
        existing.runs += 1
        if (updatedAt > existing.updatedAt) {
          existing.updatedAt = updatedAt
          existing.status = adv.status ?? existing.status
          existing.playerCount = adv.playerIds.length
        }
      }
    }

    const campaigns = Array.from(byPlan.values())
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, 6)

    return {
      profile: {
        handle: profile.handle,
        displayName: profile.displayName,
        bio: profile.bio,
        schedule: profile.schedule,
        heroPolicy: profile.heroPolicy,
        voicePolicy: profile.voicePolicy,
      },
      sessionsHosted: hosted.length,
      live,
      campaigns,
    }
  },
})

/**
 * Increments a daily aggregate visit counter for a share link (/@<handle> host page or hosted invite link).
 * Stores zero PII: only day, kind, target handle/adventureId, optional seat/plan, counts, and referrer host.
 */
export const recordShareLinkVisit = mutation({
  args: {
    secret: v.string(),
    day: v.string(),
    kind: v.union(v.literal("host_profile"), v.literal("invite_lobby"), v.literal("invite_play")),
    target: v.string(),
    planId: v.optional(v.string()),
    hostUserId: v.optional(v.string()),
    seat: v.optional(v.string()),
    signedIn: v.boolean(),
    isGuest: v.boolean(),
    referrer: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    requireServer(args.secret)
    const now = Date.now()
    const target = args.kind === "host_profile" ? normalizeHandle(args.target) : args.target.trim().slice(0, 128)
    if (!target) return { visits: 0 }

    let hostUserId = args.hostUserId
    if (!hostUserId && args.kind === "host_profile") {
      const profile = await ctx.db
        .query("hostProfiles")
        .withIndex("by_handle", (q) => q.eq("handle", target))
        .first()
      hostUserId = profile?.userId
    }

    const seat = args.seat?.trim().slice(0, 64) || undefined
    const lastReferrer = args.referrer?.trim().slice(0, 80) || undefined

    const existing = await ctx.db
      .query("shareLinkVisits")
      .withIndex("by_key", (q) => q.eq("day", args.day).eq("kind", args.kind).eq("target", target))
      .first()

    if (existing) {
      const visits = existing.visits + 1
      await ctx.db.patch("shareLinkVisits", existing._id, {
        visits,
        signedInVisits: existing.signedInVisits + (args.signedIn ? 1 : 0),
        guestVisits: existing.guestVisits + (args.isGuest ? 1 : 0),
        ...(args.planId ? { planId: args.planId } : {}),
        ...(hostUserId ? { hostUserId } : {}),
        ...(seat ? { seat } : {}),
        ...(lastReferrer ? { lastReferrer } : {}),
        lastVisitedAt: now,
      })
      return { visits }
    }

    await ctx.db.insert("shareLinkVisits", {
      day: args.day,
      kind: args.kind,
      target,
      ...(args.planId ? { planId: args.planId } : {}),
      ...(hostUserId ? { hostUserId } : {}),
      ...(seat ? { seat } : {}),
      visits: 1,
      signedInVisits: args.signedIn ? 1 : 0,
      guestVisits: args.isGuest ? 1 : 0,
      ...(lastReferrer ? { lastReferrer } : {}),
      lastVisitedAt: now,
    })
    return { visits: 1 }
  },
})
