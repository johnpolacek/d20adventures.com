import { v } from "convex/values"
import { type ConversationVote, validateVote } from "../packages/gm-core/src/host/conversation-votes"
import { beatOnItsWay, jobLane, type LaneTarget, recordUploadedArt, selectNextJob, staleJobs } from "../packages/gm-core/src/host/jobs"
import { DEFAULT_PORTRAIT_REPAINTS } from "../packages/gm-core/src/host/figures"
import { isFocusGathering } from "../packages/gm-core/src/sheet/focus"
import {
  answerSeatRequest,
  applySeatControlToTurnCharacters,
  claimAiSeatRequest,
  insertMidGameCharacter,
  joinHeldSeat,
  leaveSeatToAi,
  reassignSeatOnAdventure,
  removeGuestFromTable,
  requestOpenSeat,
  seatHostAtStart,
  sheetId,
} from "../packages/gm-core/src/host/seating"
import { canActInTurn, inCombat, isOpenSpotlight, isParallelExploration, type ModeCharacter, spotlightActor } from "../packages/gm-core/src/sheet/encounter-mode"
import type { Doc, Id } from "./_generated/dataModel"
import { internal } from "./_generated/api"
import { internalMutation, mutation, type MutationCtx, type QueryCtx, query } from "./_generated/server"
import { assertAdventureActiveForAdvance, hasEnded } from "./lib/adventureTransitions"
import { requireServer } from "./serverSecret"

// Hosted games: the host's desktop app runs the GM, so guests' actions wait here as jobs until it claims them.
// Every function answers only the Next server, which checks who is asking.

// The host's app is marked seen at most this often, so an ask for work is not a write, and a push to every guest, each
// time. Just under the minute between its beats, so each beat counts.
const SEEN_EVERY_MS = 50 * 1000
// A created hero's arrival in the opening scene. See packages/gm-core/src/character/hero-draft.ts.
const arrivalValidator = v.object({ reason: v.string(), intro: v.string(), tell: v.string() })
// A generated starting concept (name, background, and optional hook) for Step 1 of hero creation in a hosted lobby.
const heroConceptValidator = v.object({ name: v.string(), gender: v.optional(v.string()), background: v.string(), hook: v.optional(v.string()) })
// The story of a hero a player made for a hosted game. See heroStorySchema in packages/gm-core/src/character/hero-draft.ts.
const heroStoryValidator = v.object({ appearance: v.string(), personality: v.string(), background: v.string(), motivation: v.string(), behavior: v.string() })

const figurePolicyValidator = v.union(v.literal("none"), v.literal("stock"), v.literal("variant"), v.literal("lowpoly"), v.literal("hi3d"))
const portraitPolicyValidator = v.union(v.literal("stock"), v.literal("paint"))

// Updates the tiny `hostPresence` row at most once per SEEN_EVERY_MS so heartbeats never dirty the `adventures` doc.
export async function touchHostPresence(ctx: MutationCtx, adventureId: Id<"adventures">, now: number, force = false) {
  const row = await ctx.db
    .query("hostPresence")
    .withIndex("by_adventure", (q) => q.eq("adventureId", adventureId))
    .first()
  if (!row) {
    await ctx.db.insert("hostPresence", { adventureId, seenAt: now })
  } else if (force || now - row.seenAt > SEEN_EVERY_MS) {
    await ctx.db.patch(row._id, { seenAt: now })
  }
}

/** Latest host heartbeat timestamp for a hosted game (falls back to legacy `adventure.host.seenAt`). */
export const getHostPresence = query({
  args: { secret: v.string(), adventureId: v.id("adventures") },
  handler: async (ctx, { secret, adventureId }) => {
    requireServer(secret)
    const row = await ctx.db
      .query("hostPresence")
      .withIndex("by_adventure", (q) => q.eq("adventureId", adventureId))
      .first()
    if (row) return row.seenAt
    const adventure = await ctx.db.get(adventureId)
    return adventure?.host?.seenAt ?? null
  },
})

/** Active linked desktop devices, latest host heartbeats, and recent GM job health for the admin games desk. */
export const adminHostSummary = query({
  args: { secret: v.string() },
  handler: async (ctx, { secret }) => {
    requireServer(secret)
    const [devices, presence, recentJobs] = await Promise.all([
      ctx.db.query("devices").order("desc").collect(),
      ctx.db.query("hostPresence").collect(),
      ctx.db.query("gmJobs").order("desc").take(1000),
    ])

    const jobRollup = new Map<
      Id<"adventures">,
      {
        adventureId: Id<"adventures">
        total: number
        failed: number
        running: number
        queued: number
        lastJobAt: number
        lastFailedAt?: number
        lastFailedKind?: string
        lastError?: string
      }
    >()

    for (const job of recentJobs) {
      const jobAt = job.finishedAt ?? job.heartbeatAt ?? job.startedAt ?? job.createdAt
      let entry = jobRollup.get(job.adventureId)
      if (!entry) {
        entry = {
          adventureId: job.adventureId,
          total: 0,
          failed: 0,
          running: 0,
          queued: 0,
          lastJobAt: jobAt,
        }
        jobRollup.set(job.adventureId, entry)
      }
      entry.total += 1
      if (jobAt > entry.lastJobAt) entry.lastJobAt = jobAt
      if (job.status === "failed") {
        entry.failed += 1
        if (entry.lastFailedAt === undefined || jobAt > entry.lastFailedAt) {
          entry.lastFailedAt = jobAt
          entry.lastFailedKind = job.kind
          entry.lastError = job.error?.slice(0, 240)
        }
      } else if (job.status === "running") {
        entry.running += 1
      } else if (job.status === "queued") {
        entry.queued += 1
      }
    }

    return {
      devices: devices
        .filter((row) => row.revokedAt === undefined)
        .map((row) => ({
          _id: row._id,
          userId: row.userId,
          name: row.name,
          createdAt: row.createdAt,
          lastSeenAt: row.lastSeenAt,
        })),
      presence: presence.map((row) => ({
        adventureId: row.adventureId,
        seenAt: row.seenAt,
      })),
      jobs: Array.from(jobRollup.values()),
    }
  },
})

/** Hosted-game diagnostics (host device, presence, campaign links, and recent GM jobs) for the admin summary page. */
export const adminHostDetail = query({
  args: { secret: v.string(), adventureId: v.id("adventures") },
  handler: async (ctx, { secret, adventureId }) => {
    requireServer(secret)
    const adventure = await ctx.db.get(adventureId)
    if (!adventure?.host) return null

    const [device, presenceRow, jobs, prevAdventure, nextAdventure] = await Promise.all([
      ctx.db.get(adventure.host.deviceId),
      ctx.db
        .query("hostPresence")
        .withIndex("by_adventure", (q) => q.eq("adventureId", adventureId))
        .first(),
      ctx.db
        .query("gmJobs")
        .withIndex("by_adventure", (q) => q.eq("adventureId", adventureId))
        .order("desc")
        .take(25),
      adventure.host.previousAdventureId ? ctx.db.get(adventure.host.previousAdventureId) : Promise.resolve(null),
      adventure.host.nextAdventureId ? ctx.db.get(adventure.host.nextAdventureId) : Promise.resolve(null),
    ])

    return {
      device: device
        ? {
            _id: device._id,
            name: device.name,
            userId: device.userId,
            createdAt: device.createdAt,
            lastSeenAt: device.lastSeenAt,
            revokedAt: device.revokedAt,
          }
        : null,
      seenAt: presenceRow?.seenAt ?? adventure.host.seenAt ?? null,
      previousAdventure: prevAdventure
        ? {
            _id: prevAdventure._id,
            title: prevAdventure.title,
            planId: prevAdventure.planId,
            status: prevAdventure.status,
          }
        : null,
      nextAdventure: nextAdventure
        ? {
            _id: nextAdventure._id,
            title: nextAdventure.title,
            planId: nextAdventure.planId,
            status: nextAdventure.status,
          }
        : null,
      // Omit private `ask` text/answer content; keep operational metadata and errors for diagnostics.
      jobs: jobs.map((job) => ({
        _id: job._id,
        kind: job.kind,
        status: job.status,
        characterId: job.characterId,
        progress: job.progress,
        error: job.error,
        figureMode: job.figureRequest?.mode,
        createdAt: job.createdAt,
        startedAt: job.startedAt,
        heartbeatAt: job.heartbeatAt,
        finishedAt: job.finishedAt,
      })),
    }
  },
})

export const setHost = mutation({
  args: {
    secret: v.string(),
    adventureId: v.id("adventures"),
    userId: v.string(),
    deviceId: v.id("devices"),
    seats: v.optional(v.array(v.object({ id: v.string(), name: v.string(), key: v.optional(v.string()) }))),
    open: v.optional(v.number()),
    flex: v.optional(v.boolean()),
    approve: v.optional(v.boolean()),
    pick: v.optional(v.boolean()),
    each: v.optional(v.number()),
    bring: v.optional(v.number()),
    figurePolicy: v.optional(figurePolicyValidator),
    portraitPolicy: v.optional(portraitPolicyValidator),
    portraitRepaints: v.optional(v.number()),
    arrivals: v.optional(v.record(v.string(), arrivalValidator)),
    voice: v.optional(v.union(v.string(), v.null())),
    art: v.optional(v.record(v.string(), v.object({ front: v.string(), back: v.string(), portrait: v.string() }))),
    figures: v.optional(
      v.record(
        v.string(),
        v.object({
          kind: v.union(v.literal("stock"), v.literal("variant"), v.literal("custom")),
          folder: v.string(),
          label: v.optional(v.string()),
          baseId: v.optional(v.string()),
          generator: v.optional(v.string()),
          height: v.optional(v.number()),
          hash: v.string(),
        })
      )
    ),
    figureSheets: v.optional(
      v.record(
        v.string(),
        v.object({
          sheet: v.string(),
          front: v.string(),
          back: v.string(),
          hash: v.string(),
        })
      )
    ),
    previousAdventureId: v.optional(v.id("adventures")),
  },
  handler: async (
    ctx,
    {
      secret,
      adventureId,
      userId,
      deviceId,
      seats,
      open,
      flex,
      approve,
      pick,
      each,
      bring,
      figurePolicy,
      portraitPolicy,
      portraitRepaints,
      arrivals,
      voice,
      art,
      figures,
      figureSheets,
      previousAdventureId,
    }
  ) => {
    requireServer(secret)
    const adventure = await ctx.db.get(adventureId)
    if (!adventure) throw new Error("Adventure not found")
    if (adventure.ownerId !== userId) throw new Error("Only the adventure's owner can host it")
    const now = Date.now()
    await ctx.db.patch(adventureId, {
      host: {
        userId,
        deviceId,
        ...(seats?.length ? { seats } : {}),
        ...(open ? { open } : {}),
        ...(open && flex ? { flex } : {}),
        ...(open && approve ? { approve } : {}),
        ...(pick && seats?.length ? { pick } : {}),
        ...(pick && seats?.length && each ? { each } : {}),
        ...(open && bring && bring > 1 ? { bring: Math.min(bring, open) } : {}),
        ...(figurePolicy ? { figurePolicy } : {}),
        ...(portraitPolicy ? { portraitPolicy } : {}),
        ...(portraitRepaints !== undefined ? { portraitRepaints } : {}),
        ...(arrivals && Object.keys(arrivals).length ? { arrivals } : {}),
        ...(voice !== undefined ? { voice } : {}),
        ...(art && Object.keys(art).length ? { art } : {}),
        ...(figures && Object.keys(figures).length ? { figures } : {}),
        ...(figureSheets && Object.keys(figureSheets).length ? { figureSheets } : {}),
        ...(previousAdventureId ? { previousAdventureId } : {}),
      },
      updatedAt: now,
    })
    await touchHostPresence(ctx, adventureId, now, true)
  },
})

/** Records the next hosted adventure on a completed hosted table so watching guests get a live link to continue. */
export const linkNextAdventure = mutation({
  args: {
    secret: v.string(),
    adventureId: v.id("adventures"),
    hostUserId: v.string(),
    nextAdventureId: v.id("adventures"),
    nextPlanTitle: v.string(),
  },
  handler: async (ctx, { secret, adventureId, hostUserId, nextAdventureId, nextPlanTitle }) => {
    requireServer(secret)
    const adventure = await ctx.db.get(adventureId)
    if (!adventure?.host) throw new Error("This adventure is not hosted")
    if (adventure.host.userId !== hostUserId) throw new Error("Only the host can continue this party")
    await ctx.db.patch(adventureId, {
      host: {
        ...adventure.host,
        nextAdventureId,
        nextPlanTitle,
      },
      updatedAt: Date.now(),
    })
  },
})

const waiting = (adventure: Doc<"adventures"> | null) => {
  if (!adventure?.host) throw new Error("This adventure is not hosted")
  if (adventure.status !== "waitingForPlayers" || adventure.currentTurnId) throw new Error("This game has already started")
  return { adventure, host: adventure.host }
}

const joinable = (adventure: Doc<"adventures"> | null) => {
  if (!adventure?.host) throw new Error("This adventure is not hosted")
  if ((adventure.runType ?? "campaign") === "practice") throw new Error("Practice runs are private and do not allow joining")
  if (hasEnded(adventure)) throw new Error("This adventure is complete")
  if (adventure.status !== "waitingForPlayers" && adventure.status !== "active") {
    throw new Error("This game is not open for joining")
  }
  return { adventure, host: adventure.host }
}

async function cancelQueuedContinueIfHumanUp(
  ctx: MutationCtx,
  adventure: Doc<"adventures">,
  turn: Doc<"turns">,
  characters: Doc<"turns">["characters"],
  now: number
) {
  const up = spotlightActor(
    {
      mode: turn.mode,
      characters: characters as unknown as ModeCharacter[],
      reaction: turn.reaction,
      story: turn.story,
    },
    adventure.spotlight,
    { scoped: true }
  )
  if (up?.type !== "pc" || up.controlledBy === "ai") return
  const queued = await ctx.db
    .query("gmJobs")
    .withIndex("by_adventure_status", (q) => q.eq("adventureId", adventure._id).eq("status", "queued"))
    .collect()
  for (const job of queued) {
    if (job.turnId === turn._id && job.kind === "continue") {
      await ctx.db.patch(job._id, { status: "done", finishedAt: now })
    }
  }
}

/**
 * A guest takes an open seat with a hero of their own (before start or mid-game on an active hosted game).
 * They are seated at once, unless the host approves heroes: then it waits as a request.
 * When seated mid-game, `turnCharacter` is inserted safely into the active turn.
 */
export const requestSeat = mutation({
  args: {
    secret: v.string(),
    adventureId: v.id("adventures"),
    userId: v.string(),
    player: v.string(),
    characterId: v.string(),
    name: v.string(),
    race: v.optional(v.string()),
    archetype: v.optional(v.string()),
    hook: v.optional(v.string()),
    turnCharacter: v.optional(v.any()),
  },
  handler: async (ctx, { secret, adventureId, turnCharacter, ...request }) => {
    requireServer(secret)
    const { adventure, host } = joinable(await ctx.db.get(adventureId))
    const now = Date.now()
    const result = requestOpenSeat(adventure, request, now)
    if (!result.ok) throw new Error(result.error)
    if (!result.seated) {
      await ctx.db.patch(adventureId, { host: { ...host, requests: result.requests }, updatedAt: now })
      return { seated: false }
    }
    if (adventure.currentTurnId && !turnCharacter) {
      throw new Error("That hero could not be placed into the active scene")
    }
    await ctx.db.patch(adventureId, {
      host: { ...host, requests: result.requests },
      players: [...(adventure.players ?? []), result.addedPlayer],
      playerIds: [...new Set([...adventure.playerIds, request.userId])],
      updatedAt: now,
    })
    if (adventure.currentTurnId && turnCharacter) {
      const turn = await ctx.db.get(adventure.currentTurnId)
      if (turn) {
        const fighting = inCombat({ mode: turn.mode, characters: turn.characters as unknown as ModeCharacter[] })
        const updatedCharacters = insertMidGameCharacter(turn.characters, turnCharacter, fighting)
        await ctx.db.patch(turn._id, { characters: updatedCharacters, updatedAt: now })
        await cancelQueuedContinueIfHumanUp(ctx, adventure, turn, updatedCharacters, now)
      }
    }
    return { seated: true }
  },
})

/**
 * The host approves a guest's request (open seat or mid-game AI seat claim), or rejects it with a note the guest sees.
 * Works both in the lobby and mid-game on an active hosted adventure.
 */
export const answerSeat = mutation({
  args: {
    secret: v.string(),
    adventureId: v.id("adventures"),
    hostUserId: v.string(),
    userId: v.string(),
    characterId: v.optional(v.string()),
    approve: v.boolean(),
    note: v.optional(v.string()),
    turnCharacter: v.optional(v.any()),
    turnCharacterId: v.optional(v.string()),
  },
  handler: async (ctx, { secret, adventureId, hostUserId, userId, characterId, approve, note, turnCharacter, turnCharacterId }) => {
    requireServer(secret)
    const { adventure, host } = joinable(await ctx.db.get(adventureId))
    const now = Date.now()
    const result = answerSeatRequest(adventure, { hostUserId, userId, characterId, approve, note })
    if (!result.ok) throw new Error(result.error)
    if (result.outcome === "rejected") {
      await ctx.db.patch(adventureId, { host: { ...host, requests: result.requests }, updatedAt: now })
      return null
    }
    if (result.outcome === "already_seated") {
      await ctx.db.patch(adventureId, { host: { ...host, requests: result.requests, removed: result.removed } })
      return null
    }
    if (result.outcome === "claimed") {
      await ctx.db.patch(adventureId, {
        host: { ...host, requests: result.requests, removed: result.removed },
        players: result.players,
        playerIds: result.playerIds,
        updatedAt: now,
      })
      if (adventure.currentTurnId) {
        const turn = await ctx.db.get(adventure.currentTurnId)
        if (turn) {
          const applied = applySeatControlToTurnCharacters(turn.characters, [
            {
              characterId: result.characterId,
              heroId: result.heroId,
              turnCharacterId,
              userId,
              controlledBy: undefined,
            },
          ])
          if (applied.matchedIds.length > 0) {
            await ctx.db.patch(turn._id, { characters: applied.characters, updatedAt: now })
            await cancelQueuedContinueIfHumanUp(ctx, adventure, turn, applied.characters, now)
          }
        }
      }
      return { characterId: result.characterId, claimed: true as const }
    }
    if (adventure.currentTurnId && !turnCharacter) {
      throw new Error("That hero could not be placed into the active scene")
    }
    await ctx.db.patch(adventureId, {
      host: { ...host, requests: result.requests, removed: result.removed },
      players: [...(adventure.players ?? []), result.addedPlayer],
      playerIds: [...new Set([...adventure.playerIds, userId])],
      updatedAt: now,
    })
    if (adventure.currentTurnId && turnCharacter) {
      const turn = await ctx.db.get(adventure.currentTurnId)
      if (turn) {
        const fighting = inCombat({ mode: turn.mode, characters: turn.characters as unknown as ModeCharacter[] })
        const updatedCharacters = insertMidGameCharacter(turn.characters, turnCharacter, fighting)
        await ctx.db.patch(turn._id, { characters: updatedCharacters, updatedAt: now })
        await cancelQueuedContinueIfHumanUp(ctx, adventure, turn, updatedCharacters, now)
      }
    }
    return { ...result.seated, claimed: false as const }
  },
})

/**
 * An arriving guest claims an AI-held party seat mid-game (or reclaims their own previously vacated seat).
 * Respects host approval mode (`approve: true`) for new guests while letting a returning player reclaim directly.
 */
export const claimAiSeat = mutation({
  args: {
    secret: v.string(),
    adventureId: v.id("adventures"),
    userId: v.string(),
    player: v.string(),
    characterId: v.string(),
    name: v.string(),
    race: v.optional(v.string()),
    archetype: v.optional(v.string()),
    turnCharacterId: v.optional(v.string()),
  },
  handler: async (ctx, { secret, adventureId, turnCharacterId, ...request }) => {
    requireServer(secret)
    const { adventure, host } = joinable(await ctx.db.get(adventureId))
    const now = Date.now()
    const result = claimAiSeatRequest(adventure, request, now)
    if (!result.ok) throw new Error(result.error)
    if (!result.seated) {
      await ctx.db.patch(adventureId, { host: { ...host, requests: result.requests }, updatedAt: now })
      return { seated: false as const }
    }
    await ctx.db.patch(adventureId, {
      host: { ...host, requests: result.requests },
      players: result.players,
      playerIds: result.playerIds,
      updatedAt: now,
    })
    if (adventure.currentTurnId) {
      const turn = await ctx.db.get(adventure.currentTurnId)
      if (turn) {
        const applied = applySeatControlToTurnCharacters(turn.characters, [
          {
            characterId: result.characterId,
            heroId: result.heroId,
            turnCharacterId,
            userId: request.userId,
            controlledBy: undefined,
          },
        ])
        if (applied.matchedIds.length > 0) {
          await ctx.db.patch(turn._id, { characters: applied.characters, updatedAt: now })
          await cancelQueuedContinueIfHumanUp(ctx, adventure, turn, applied.characters, now)
        }
      }
    }
    return { seated: true as const, characterId: result.characterId, heroId: result.heroId }
  },
})

/**
 * An arriving guest takes an unseated held hero seat on an already-active hosted game,
 * placing the hero safely into the current encounter turn.
 */
export const joinActiveHeldSeat = mutation({
  args: {
    secret: v.string(),
    adventureId: v.id("adventures"),
    userId: v.string(),
    characterId: v.string(),
    turnCharacter: v.any(),
  },
  handler: async (ctx, { secret, adventureId, userId, characterId, turnCharacter }) => {
    requireServer(secret)
    const { adventure } = joinable(await ctx.db.get(adventureId))
    if (!adventure.currentTurnId) throw new Error("This game has not started yet")
    const heldCheck = joinHeldSeat(adventure, { userId, characterId })
    if (!heldCheck.ok) throw new Error(heldCheck.error)
    const now = Date.now()
    const updatedPlayers = [...(adventure.players ?? []), { userId, characterId }]
    await ctx.db.patch(adventureId, {
      players: updatedPlayers,
      playerIds: adventure.playerIds.includes(userId) ? adventure.playerIds : [...adventure.playerIds, userId],
      updatedAt: now,
    })
    const turn = await ctx.db.get(adventure.currentTurnId)
    if (turn) {
      const fighting = inCombat({ mode: turn.mode, characters: turn.characters as unknown as ModeCharacter[] })
      const updatedCharacters = insertMidGameCharacter(turn.characters, turnCharacter, fighting)
      await ctx.db.patch(turn._id, { characters: updatedCharacters, updatedAt: now })
      await cancelQueuedContinueIfHumanUp(ctx, adventure, turn, updatedCharacters, now)
    }
    return true
  },
})

/** The host removes a seated guest before the game starts, with a note the guest sees. Their seat opens again. */
export const removeGuest = mutation({
  args: { secret: v.string(), adventureId: v.id("adventures"), hostUserId: v.string(), userId: v.string(), name: v.string(), note: v.optional(v.string()) },
  handler: async (ctx, { secret, adventureId, hostUserId, userId, name, note }) => {
    requireServer(secret)
    const { adventure, host } = waiting(await ctx.db.get(adventureId))
    const now = Date.now()
    const result = removeGuestFromTable(adventure, { hostUserId, userId, name, note }, now)
    if (!result.ok) throw new Error(result.error)
    await ctx.db.patch(adventureId, {
      host: { ...host, removed: result.removed, requests: result.requests },
      players: (adventure.players ?? []).filter((p) => p.userId !== result.removedUserId),
      playerIds: adventure.playerIds.filter((id) => id !== result.removedUserId),
      updatedAt: now,
    })
    // What the host's app had yet to make for them, such as a portrait, is no longer wanted.
    const queued = await ctx.db
      .query("gmJobs")
      .withIndex("by_adventure_status", (q) => q.eq("adventureId", adventureId).eq("status", "queued"))
      .collect()
    for (const job of queued) {
      if (job.userId === result.removedUserId) await ctx.db.patch(job._id, { status: "failed", error: "This guest is no longer at the table.", finishedAt: now })
    }
  },
})

/** Where guests choose first, the host takes a held hero nobody chose as the game starts, as their own or an AI hero. */
export const seatHost = mutation({
  args: { secret: v.string(), adventureId: v.id("adventures"), userId: v.string(), characterId: v.string(), ai: v.optional(v.boolean()) },
  handler: async (ctx, { secret, adventureId, userId, characterId, ai }) => {
    requireServer(secret)
    const { adventure } = waiting(await ctx.db.get(adventureId))
    const result = seatHostAtStart(adventure, { userId, characterId, ai })
    if (!result.ok) throw new Error(result.error)
    if (!result.changed) return
    await ctx.db.patch(adventureId, { players: result.players, updatedAt: Date.now() })
  },
})

const seatTargetValidator = v.union(
  v.object({ kind: v.literal("host") }),
  v.object({ kind: v.literal("ai") }),
  v.object({ kind: v.literal("guest"), userId: v.string() })
)

const HUMAN_JOB_KINDS = new Set(["reply", "roll", "skip", "step", "suggest", "ask", "react"])

/**
 * Host-authorized mid-game (or lobby) seat transfer between Host, Guest user, and AI companion.
 * Atomically updates `adventure.players`, `adventure.playerIds`, and the active turn's character control
 * without altering the hero's sheet, HP, position, initiative, or turn-slot state.
 */
export const reassignSeat = mutation({
  args: {
    secret: v.string(),
    adventureId: v.id("adventures"),
    hostUserId: v.string(),
    characterId: v.string(),
    turnCharacterId: v.optional(v.string()),
    target: seatTargetValidator,
  },
  handler: async (ctx, { secret, adventureId, hostUserId, characterId, turnCharacterId, target }) => {
    requireServer(secret)
    const adventure = await ctx.db.get(adventureId)
    if (!adventure?.host) throw new Error("This adventure is not hosted")
    if (hasEnded(adventure)) throw new Error("This adventure is complete")
    const result = reassignSeatOnAdventure(adventure, { hostUserId, characterId, target })
    if (!result.ok) throw new Error(result.error)
    const now = Date.now()
    const hostPatch =
      result.removed.length !== (adventure.host.removed?.length ?? 0)
        ? { host: { ...adventure.host, removed: result.removed } }
        : {}
    await ctx.db.patch(adventureId, {
      ...hostPatch,
      players: result.players,
      playerIds: result.playerIds,
      updatedAt: now,
    })

    let matchedTurnIds: string[] = []
    if (adventure.currentTurnId) {
      const turn = await ctx.db.get(adventure.currentTurnId)
      if (turn) {
        const applied = applySeatControlToTurnCharacters(turn.characters, [
          {
            characterId: result.characterId,
            heroId: result.heroId,
            turnCharacterId,
            userId: result.next.userId,
            controlledBy: result.next.controlledBy,
          },
        ])
        matchedTurnIds = applied.matchedIds
        if (matchedTurnIds.length > 0) {
          await ctx.db.patch(turn._id, { characters: applied.characters, updatedAt: now })
        }
        const queued = await ctx.db
          .query("gmJobs")
          .withIndex("by_adventure_status", (q) => q.eq("adventureId", adventureId).eq("status", "queued"))
          .collect()
        const affectedIds = new Set([result.heroId, result.characterId, ...matchedTurnIds, ...(turnCharacterId ? [turnCharacterId] : [])])
        for (const job of queued) {
          if (job.turnId !== turn._id) continue
          if (
            HUMAN_JOB_KINDS.has(job.kind) &&
            job.characterId &&
            affectedIds.has(job.characterId) &&
            (result.next.controlledBy === "ai" || job.userId !== result.next.userId)
          ) {
            await ctx.db.patch(job._id, { status: "failed", error: "Control of this hero changed.", finishedAt: now })
          }
        }
        // If a human took control of a seat that is now up, clear any queued auto-continue so it doesn't error.
        if (result.next.controlledBy !== "ai") {
          const up = spotlightActor(
            {
              mode: turn.mode,
              characters: applied.characters as ModeCharacter[],
              reaction: turn.reaction,
              story: turn.story,
            },
            adventure.spotlight,
            { scoped: true }
          )
          if (up?.type === "pc" && up.controlledBy !== "ai") {
            for (const job of queued) {
              if (job.turnId === turn._id && job.kind === "continue") {
                await ctx.db.patch(job._id, { status: "done", finishedAt: now })
              }
            }
          }
        }
      }
    }

    return {
      changed: result.changed,
      heroId: result.heroId,
      characterId: result.characterId,
      turnCharacterId: matchedTurnIds[0],
      userId: result.next.userId,
      controlledBy: result.next.controlledBy,
    }
  },
})

/**
 * Voluntarily vacates a guest's seat(s) and hands hero control to the AI so combat and exploration never stall.
 * Records `previousUserId` on each vacated seat so the departing guest can reclaim it on return.
 */
export const leaveSeat = mutation({
  args: {
    secret: v.string(),
    adventureId: v.id("adventures"),
    userId: v.string(),
    characterId: v.optional(v.string()),
    turnCharacterIds: v.optional(v.record(v.string(), v.string())),
  },
  handler: async (ctx, { secret, adventureId, userId, characterId, turnCharacterIds }) => {
    requireServer(secret)
    const adventure = await ctx.db.get(adventureId)
    if (!adventure?.host) throw new Error("This adventure is not hosted")
    if (hasEnded(adventure)) throw new Error("This adventure is complete")
    const result = leaveSeatToAi(adventure, { userId, characterId })
    if (!result.ok) throw new Error(result.error)
    const now = Date.now()
    await ctx.db.patch(adventureId, {
      players: result.players,
      playerIds: result.playerIds,
      updatedAt: now,
    })

    if (adventure.currentTurnId) {
      const turn = await ctx.db.get(adventure.currentTurnId)
      if (turn) {
        const applied = applySeatControlToTurnCharacters(
          turn.characters,
          result.vacated.map((v) => ({
            characterId: v.characterId,
            heroId: v.heroId,
            turnCharacterId: turnCharacterIds?.[v.characterId],
            userId: adventure.host!.userId,
            controlledBy: "ai" as const,
          }))
        )
        if (applied.matchedIds.length > 0) {
          await ctx.db.patch(turn._id, { characters: applied.characters, updatedAt: now })
        }
        const queued = await ctx.db
          .query("gmJobs")
          .withIndex("by_adventure_status", (q) => q.eq("adventureId", adventureId).eq("status", "queued"))
          .collect()
        const affectedIds = new Set([
          ...result.vacated.flatMap((v) => [v.heroId, v.characterId, ...(turnCharacterIds?.[v.characterId] ? [turnCharacterIds[v.characterId]] : [])]),
          ...applied.matchedIds,
        ])
        for (const job of queued) {
          if (job.turnId === turn._id && HUMAN_JOB_KINDS.has(job.kind) && job.characterId && affectedIds.has(job.characterId)) {
            await ctx.db.patch(job._id, { status: "failed", error: "This hero was handed to the AI.", finishedAt: now })
          }
        }
      }
    }

    return {
      vacatedHeroIds: result.vacated.map((v) => v.heroId),
      vacatedCharacterIds: result.vacated.map((v) => v.characterId),
    }
  },
})

/** Games this account hosts, newest first. */
export const hostedBy = query({
  args: { secret: v.string(), userId: v.string() },
  handler: async (ctx, { secret, userId }) => {
    requireServer(secret)
    const owned = await ctx.db
      .query("adventures")
      .withIndex("by_owner", (q) => q.eq("ownerId", userId))
      .order("desc")
      .take(100)
    return owned.filter((a) => a.host?.userId === userId)
  },
})

export const queueJob = mutation({
  args: {
    secret: v.string(),
    adventureId: v.id("adventures"),
    turnId: v.id("turns"),
    kind: v.union(v.literal("reply"), v.literal("roll"), v.literal("continue"), v.literal("suggest"), v.literal("ask"), v.literal("skip"), v.literal("react"), v.literal("step")),
    userId: v.string(),
    characterId: v.optional(v.string()),
    text: v.optional(v.string()),
    target: v.optional(
      v.object({
        id: v.string(),
        kind: v.union(v.literal("npc"), v.literal("prop"), v.literal("exit"), v.literal("place")),
        label: v.string(),
      })
    ),
    result: v.optional(v.number()),
    second: v.optional(v.number()),
    // The d20 set aside when the player spent their hero's Heroic Inspiration on the throw.
    rerolled: v.optional(v.number()),
    take: v.optional(v.boolean()),
  },
  handler: async (ctx, { secret, ...job }) => {
    requireServer(secret)
    const adventure = await ctx.db.get(job.adventureId)
    if (!adventure?.host) throw new Error("This adventure is not hosted")
    if (adventure.currentTurnId !== job.turnId) throw new Error("This turn has already advanced")
    assertAdventureActiveForAdvance(adventure)
    // One waiting job per character and turn, so a double click is not two actions. Suggested replies are written
    // once per character and turn, so asking again answers with the finished job.
    const [queued, running] = await Promise.all([
      ctx.db
        .query("gmJobs")
        .withIndex("by_adventure_status", (q) => q.eq("adventureId", job.adventureId).eq("status", "queued"))
        .collect(),
      ctx.db
        .query("gmJobs")
        .withIndex("by_adventure_status", (q) => q.eq("adventureId", job.adventureId).eq("status", "running"))
        .collect(),
    ])
    const active = [...queued, ...running].find((j) => j.turnId === job.turnId && j.kind === job.kind && j.characterId === job.characterId)
    if (job.kind === "ask" && active) throw new Error("Wait for the GM’s answer.")
    if (active) return active._id
    // A reply and a pass each take the hero's one beat: a second, before the first is played, is refused.
    if (beatOnItsWay([...queued, ...running], job)) throw new Error("This hero's beat is already on its way.")
    // In exploration Open Spotlight, each hero acts on their own: a second hero's beat is queued beside the first, and
    // waits only on the same target (packages/gm-core/src/host/jobs.ts). A hero who is done or down cannot claim one.
    if ((job.kind === "reply" || job.kind === "skip") && job.characterId) {
      const turn = await ctx.db.get(job.turnId)
      const modeTurn = turn && { mode: turn.mode, characters: turn.characters as ModeCharacter[] }
      if (modeTurn && isOpenSpotlight(modeTurn, adventure.spotlight) && !canActInTurn(modeTurn, job.characterId, adventure.spotlight)) {
        throw new Error("This beat has already been claimed — edit or send when ready.")
      }
      // Clear any listener votes waiting on this speaker once they commit their beat.
      const staleVotes = await ctx.db
        .query("conversationVotes")
        .withIndex("by_turn_speaker", (q) => q.eq("turnId", job.turnId).eq("speakerId", job.characterId!))
        .collect()
      for (const vote of staleVotes) await ctx.db.delete(vote._id)
    }
    if (job.kind === "suggest") {
      const done = await ctx.db
        .query("gmJobs")
        .withIndex("by_adventure_status", (q) => q.eq("adventureId", job.adventureId).eq("status", "done"))
        .order("desc")
        .take(50)
      const cached = done.find((j) => j.turnId === job.turnId && j.kind === "suggest" && j.characterId === job.characterId)
      if (cached) return cached._id
    }
    const jobId = await ctx.db.insert("gmJobs", { ...job, status: "queued", createdAt: Date.now() })
    // Conversations live in the dock. Remove even unanswered requests if the host goes away.
    if (job.kind === "ask") await ctx.scheduler.runAfter(10 * 60_000, internal.hosting.expireQuestion, { jobId })
    return jobId
  },
})

export const expireQuestion = internalMutation({
  args: { jobId: v.id("gmJobs") },
  handler: async (ctx, { jobId }) => {
    const job = await ctx.db.get(jobId)
    if (job?.kind === "ask") await ctx.db.delete(jobId)
  },
})

/** Asks the host's GM for a created hero's arrival before the game starts, unless it is written or on its way. */
export const queueArrival = mutation({
  args: { secret: v.string(), adventureId: v.id("adventures"), userId: v.string(), characterId: v.string(), hook: v.optional(v.string()) },
  handler: async (ctx, { secret, adventureId, userId, characterId, hook }) => {
    requireServer(secret)
    const { host } = waiting(await ctx.db.get(adventureId))
    if (host.arrivals?.[sheetId(characterId)]) return
    const [queued, running] = await Promise.all([
      ctx.db
        .query("gmJobs")
        .withIndex("by_adventure_status", (q) => q.eq("adventureId", adventureId).eq("status", "queued"))
        .collect(),
      ctx.db
        .query("gmJobs")
        .withIndex("by_adventure_status", (q) => q.eq("adventureId", adventureId).eq("status", "running"))
        .collect(),
    ])
    if ([...queued, ...running].some((j) => j.kind === "arrival" && j.characterId === characterId)) return
    await ctx.db.insert("gmJobs", { adventureId, kind: "arrival", userId, characterId, ...(hook ? { text: hook } : {}), status: "queued", createdAt: Date.now() })
  },
})

const artValidator = v.object({ front: v.string(), back: v.string(), portrait: v.string() })
const artKindValidator = v.union(v.literal("front"), v.literal("back"), v.literal("portrait"))

/**
 * Asks the host's image CLI to paint a guest's hero, unless it is painted or on its way. Art the hero already has from
 * an earlier game is kept as it is, with no job.
 */
export const queuePaint = mutation({
  args: { secret: v.string(), adventureId: v.id("adventures"), userId: v.string(), characterId: v.string(), heroId: v.string(), art: v.optional(artValidator) },
  handler: async (ctx, { secret, adventureId, userId, characterId, heroId, art }) => {
    requireServer(secret)
    const adventure = await ctx.db.get(adventureId)
    const host = adventure?.host
    if (!host) throw new Error("This adventure is not hosted")
    if (host.art?.[heroId]) return
    if (art) {
      await ctx.db.patch(adventureId, { host: { ...host, art: { ...host.art, [heroId]: art } } })
      return
    }
    const [queued, running] = await Promise.all([
      ctx.db
        .query("gmJobs")
        .withIndex("by_adventure_status", (q) => q.eq("adventureId", adventureId).eq("status", "queued"))
        .collect(),
      ctx.db
        .query("gmJobs")
        .withIndex("by_adventure_status", (q) => q.eq("adventureId", adventureId).eq("status", "running"))
        .collect(),
    ])
    if ([...queued, ...running].some((j) => j.kind === "paint" && j.characterId === characterId)) return
    await ctx.db.insert("gmJobs", { adventureId, kind: "paint", userId, characterId, status: "queued", createdAt: Date.now() })
  },
})

/**
 * Paints a guest's hero at their asking, unless a painting is on its way. A hero not yet painted is painted free. One
 * already painted is painted again only while the host's limit allows, and keeps their art until the new art lands.
 */
export const repaint = mutation({
  args: { secret: v.string(), adventureId: v.id("adventures"), userId: v.string(), characterId: v.string(), heroId: v.string(), revision: v.optional(v.boolean()) },
  handler: async (ctx, { secret, adventureId, userId, characterId, heroId, revision }) => {
    requireServer(secret)
    const adventure = await ctx.db.get(adventureId)
    const host = adventure?.host
    if (!host) throw new Error("This adventure is not hosted")
    for (const status of ["queued", "running"] as const) {
      const jobs = await ctx.db
        .query("gmJobs")
        .withIndex("by_adventure_status", (q) => q.eq("adventureId", adventureId).eq("status", status))
        .collect()
      if (jobs.some((j) => j.kind === "paint" && j.characterId === characterId)) return "active" as const
    }
    const again = Boolean(revision || host.art?.[heroId])
    if (again && (host.repainted?.[heroId] ?? 0) >= (host.portraitRepaints ?? DEFAULT_PORTRAIT_REPAINTS)) return "spent" as const
    await ctx.db.insert("gmJobs", { adventureId, kind: "paint", userId, characterId, ...(again ? { revision: true } : {}), status: "queued", createdAt: Date.now() })
    return "queued" as const
  },
})

/** Records that one picture of a running paint job has been uploaded to S3. */
export const recordPaintArt = mutation({
  args: { secret: v.string(), adventureId: v.id("adventures"), jobId: v.id("gmJobs"), kind: artKindValidator },
  handler: async (ctx, { secret, adventureId, jobId, kind }) => {
    requireServer(secret)
    const job = await ctx.db.get(jobId)
    if (!job || job.adventureId !== adventureId || job.kind !== "paint" || job.status !== "running") {
      throw new Error("That paint job is not running.")
    }
    const uploadedKinds = recordUploadedArt(job.uploadedKinds, kind)
    await ctx.db.patch(jobId, { uploadedKinds })
    return { uploadedKinds }
  },
})

/** The narrator's voice the host chose, or null for none. The website checks first that the caller hosts the game. */
export const setHostVoice = mutation({
  args: { secret: v.string(), adventureId: v.id("adventures"), voice: v.union(v.string(), v.null()) },
  handler: async (ctx, { secret, adventureId, voice }) => {
    requireServer(secret)
    const adventure = await ctx.db.get(adventureId)
    if (!adventure?.host || adventure.host.voice === voice) return
    await ctx.db.patch(adventureId, { host: { ...adventure.host, voice } })
  },
})

const figureRefValidator = v.object({
  kind: v.union(v.literal("stock"), v.literal("variant"), v.literal("custom")),
  folder: v.string(),
  label: v.optional(v.string()),
  baseId: v.optional(v.string()),
  generator: v.optional(v.string()),
  height: v.optional(v.number()),
  hash: v.string(),
})

/** Assigns or clears a hero's 3D figure on a hosted table. When `onlyIfUnset` is true, an existing figure is kept. */
export const setHeroFigure = mutation({
  args: {
    secret: v.string(),
    adventureId: v.id("adventures"),
    heroId: v.string(),
    figure: v.union(figureRefValidator, v.null()),
    onlyIfUnset: v.optional(v.boolean()),
  },
  handler: async (ctx, { secret, adventureId, heroId, figure, onlyIfUnset }) => {
    requireServer(secret)
    const adventure = await ctx.db.get(adventureId)
    if (!adventure?.host) throw new Error("This adventure is not hosted")
    const current = adventure.host.figures ?? {}
    if (onlyIfUnset && current[heroId]) return
    const next = { ...current }
    if (figure === null) delete next[heroId]
    else next[heroId] = figure
    await ctx.db.patch(adventureId, { host: { ...adventure.host, figures: next }, updatedAt: Date.now() })
  },
})

const figureRequestValidator = v.object({
  mode: v.union(v.literal("variant"), v.literal("sheet"), v.literal("sculpt")),
  baseId: v.optional(v.string()),
  maker: v.optional(v.union(v.literal("lowpoly"), v.literal("hi3d"))),
  recolor: v.optional(v.string()),
  sheetHash: v.optional(v.string()),
})

const figureSheetValidator = v.object({
  sheet: v.string(),
  front: v.string(),
  back: v.string(),
  hash: v.string(),
})

/** Stores an A-pose reference sheet preview for a hero so the host can inspect it before spending fal 3D credits. */
export const setHeroFigureSheet = mutation({
  args: {
    secret: v.string(),
    adventureId: v.id("adventures"),
    heroId: v.string(),
    preview: figureSheetValidator,
  },
  handler: async (ctx, { secret, adventureId, heroId, preview }) => {
    requireServer(secret)
    const adventure = await ctx.db.get(adventureId)
    if (!adventure?.host) throw new Error("This adventure is not hosted")
    await ctx.db.patch(adventureId, {
      host: { ...adventure.host, figureSheets: { ...(adventure.host.figureSheets ?? {}), [heroId]: preview } },
      updatedAt: Date.now(),
    })
  },
})

/** Updates what 3D figure options seated players may use or request on this hosted table. */
export const setFigurePolicy = mutation({
  args: {
    secret: v.string(),
    adventureId: v.id("adventures"),
    figurePolicy: figurePolicyValidator,
  },
  handler: async (ctx, { secret, adventureId, figurePolicy }) => {
    requireServer(secret)
    const adventure = await ctx.db.get(adventureId)
    if (!adventure?.host) throw new Error("This adventure is not hosted")
    await ctx.db.patch(adventureId, {
      host: { ...adventure.host, figurePolicy },
      updatedAt: Date.now(),
    })
  },
})

/** Updates whether guests' heroes on this hosted table are painted or keep their stock figure's portrait. */
export const setPortraitPolicy = mutation({
  args: {
    secret: v.string(),
    adventureId: v.id("adventures"),
    portraitPolicy: portraitPolicyValidator,
  },
  handler: async (ctx, { secret, adventureId, portraitPolicy }) => {
    requireServer(secret)
    const adventure = await ctx.db.get(adventureId)
    if (!adventure?.host) throw new Error("This adventure is not hosted")
    await ctx.db.patch(adventureId, {
      host: { ...adventure.host, portraitPolicy },
      updatedAt: Date.now(),
    })
  },
})

/** Updates how many times a guest may have their hero painted again on this hosted table. */
export const setPortraitRepaints = mutation({
  args: { secret: v.string(), adventureId: v.id("adventures"), portraitRepaints: v.number() },
  handler: async (ctx, { secret, adventureId, portraitRepaints }) => {
    requireServer(secret)
    const adventure = await ctx.db.get(adventureId)
    if (!adventure?.host) throw new Error("This adventure is not hosted")
    await ctx.db.patch(adventureId, { host: { ...adventure.host, portraitRepaints }, updatedAt: Date.now() })
  },
})

/** Queues a host-run 3D figure build job (`variant`, `sheet`, or `sculpt`) for a hero, unless one is already queued or running. */
export const queueFigure = mutation({
  args: {
    secret: v.string(),
    adventureId: v.id("adventures"),
    userId: v.string(),
    characterId: v.string(),
    figureRequest: figureRequestValidator,
    maxSculpts: v.optional(v.number()),
  },
  handler: async (ctx, { secret, adventureId, userId, characterId, figureRequest, maxSculpts }) => {
    requireServer(secret)
    const adventure = await ctx.db.get(adventureId)
    if (!adventure?.host) throw new Error("This adventure is not hosted")
    const [queued, running] = await Promise.all([
      ctx.db
        .query("gmJobs")
        .withIndex("by_adventure_status", (q) => q.eq("adventureId", adventureId).eq("status", "queued"))
        .collect(),
      ctx.db
        .query("gmJobs")
        .withIndex("by_adventure_status", (q) => q.eq("adventureId", adventureId).eq("status", "running"))
        .collect(),
    ])
    const active = [...queued, ...running].find((j) => j.kind === "figure" && j.characterId === characterId)
    if (active) return active._id
    if (figureRequest.mode === "sculpt" && typeof maxSculpts === "number" && maxSculpts > 0) {
      const done = await ctx.db
        .query("gmJobs")
        .withIndex("by_adventure_status", (q) => q.eq("adventureId", adventureId).eq("status", "done"))
        .collect()
      const priorSculpts = done.filter(
        (j) => j.kind === "figure" && j.characterId === characterId && j.figureRequest?.mode === "sculpt"
      ).length
      if (priorSculpts >= maxSculpts) {
        throw new Error(`This hero has reached the limit of ${maxSculpts} custom 3D sculpts for this game. Ask the host to run another.`)
      }
    }
    return await ctx.db.insert("gmJobs", {
      adventureId,
      kind: "figure",
      userId,
      characterId,
      figureRequest,
      status: "queued",
      createdAt: Date.now(),
    })
  },
})

/** Refreshes a running job's heartbeat (and optional progress stage label) so long-running figure builds stay alive. */
export const heartbeatJob = mutation({
  args: {
    secret: v.string(),
    adventureId: v.id("adventures"),
    jobId: v.id("gmJobs"),
    userId: v.string(),
    progress: v.optional(v.string()),
  },
  handler: async (ctx, { secret, adventureId, jobId, userId, progress }) => {
    requireServer(secret)
    const adventure = await ctx.db.get(adventureId)
    if (adventure?.host?.userId !== userId) throw new Error("You are not hosting this adventure")
    const job = await ctx.db.get(jobId)
    if (!job || job.adventureId !== adventureId || job.status !== "running") return { alive: false as const }
    const now = Date.now()
    await ctx.db.patch(jobId, {
      heartbeatAt: now,
      ...(progress !== undefined ? { progress } : {}),
    })
    return { alive: true as const }
  },
})

/** A paint job, for the website to check the art the host's app sends for it. */
export const getJob = query({
  args: { secret: v.string(), jobId: v.id("gmJobs") },
  handler: async (ctx, { secret, jobId }) => {
    requireServer(secret)
    return await ctx.db.get(jobId)
  },
})

// The target a hero's pending roll is against: the one its reply was clicked on, the one attacked, or the first a
// spell is cast on.
function rollTargetOf(required: unknown): LaneTarget | undefined {
  if (!required || typeof required !== "object") return undefined
  const roll = required as { target?: LaneTarget; attack?: { target?: string }; cast?: { targets?: string[] } }
  if (roll.target) return roll.target
  const id = roll.attack?.target ?? roll.cast?.targets?.[0]
  return id ? { id, kind: "npc" } : undefined
}

/**
 * The next job for the host's app, or null while one is still running. Also marks the host as online. A paint takes
 * minutes, so it runs beside other jobs, one paint at a time, and starts only when nothing else is waiting.
 */
export const claimJob = mutation({
  args: { secret: v.string(), adventureId: v.id("adventures"), userId: v.string() },
  handler: async (ctx, { secret, adventureId, userId }) => {
    requireServer(secret)
    const adventure = await ctx.db.get(adventureId)
    if (!adventure?.host || adventure.host.userId !== userId) throw new Error("You are not hosting this adventure")
    const now = Date.now()
    await touchHostPresence(ctx, adventureId, now)
    const [running, queued] = await Promise.all([
      ctx.db
        .query("gmJobs")
        .withIndex("by_adventure_status", (q) => q.eq("adventureId", adventureId).eq("status", "running"))
        .take(20),
      ctx.db
        .query("gmJobs")
        .withIndex("by_adventure_status", (q) => q.eq("adventureId", adventureId).eq("status", "queued"))
        .order("asc")
        .take(20),
    ])
    // A job asked in a turn the game has left, or in a game that has ended, can no longer be played: it fails here
    // rather than take a lane from the turn being played.
    const ended = hasEnded(adventure)
    const stale = staleJobs(queued, { currentTurnId: adventure.currentTurnId, ended })
    for (const job of stale) {
      await ctx.db.patch(job._id, { status: "failed", error: ended ? "This adventure is complete." : "This turn has already advanced.", finishedAt: now })
    }
    const playable = queued.filter((job) => !stale.includes(job))
    // Most asks find no work, and are spared reading the turn.
    if (!running.length && !playable.length) return null
    // In parallel exploration, actions on different targets run side by side, and on the same target queue.
    const turn = adventure.currentTurnId ? await ctx.db.get(adventure.currentTurnId) : null
    const characters = (turn?.characters ?? []) as (ModeCharacter & { rollRequired?: unknown })[]
    const parallel =
      turn && isParallelExploration({ mode: turn.mode, characters }, adventure.spotlight)
        ? {
            lane: (job: Doc<"gmJobs">) =>
              jobLane(job, { gathering: isFocusGathering(turn.focus, characters), rollTarget: (heroId) => rollTargetOf(characters.find((c) => c.id === heroId)?.rollRequired) }),
          }
        : undefined
    const { abandoned, next } = selectNextJob(running, playable, now, parallel)
    for (const job of abandoned) {
      await ctx.db.patch(job._id, { status: "failed", error: "The host's game stopped before finishing this action.", finishedAt: now })
    }
    if (!next) return null
    await ctx.db.patch(next._id, { status: "running", startedAt: now })
    return { ...next, status: "running" as const, startedAt: now }
  },
})

/** Asks the host's GM for a starting name and background, or a made hero's story, for a player creating a hero for a hosted table. */
export const queueHeroIdea = mutation({
  args: { secret: v.string(), adventureId: v.id("adventures"), userId: v.string(), text: v.string() },
  handler: async (ctx, { secret, adventureId, userId, text }) => {
    requireServer(secret)
    joinable(await ctx.db.get(adventureId))
    return await ctx.db.insert("gmJobs", { adventureId, kind: "heroIdea", userId, text, status: "queued", createdAt: Date.now() })
  },
})

export const finishJob = mutation({
  args: {
    secret: v.string(),
    jobId: v.id("gmJobs"),
    userId: v.string(),
    error: v.optional(v.string()),
    answer: v.optional(v.string()),
    suggestions: v.optional(v.array(v.object({ label: v.string(), text: v.string() }))),
    // A finished arrival job's arrival, kept for its hero until the game starts.
    arrival: v.optional(arrivalValidator),
    // A finished paint job's art, for the hero it painted.
    art: v.optional(v.object({ heroId: v.string(), paths: artValidator })),
    // A finished heroIdea job's generated name and background.
    heroConcept: v.optional(heroConceptValidator),
    // A finished heroIdea job's story, where it asked for one.
    heroStory: v.optional(heroStoryValidator),
  },
  handler: async (ctx, { secret, jobId, userId, error, answer, suggestions, arrival, art, heroConcept, heroStory }) => {
    requireServer(secret)
    const job = await ctx.db.get(jobId)
    if (!job) throw new Error("Job not found")
    const adventure = await ctx.db.get(job.adventureId)
    if (adventure?.host?.userId !== userId) throw new Error("You are not hosting this adventure")
    if (job.status !== "running") return { finished: false as const, status: job.status }
    if (job.kind === "arrival" && !error && arrival && adventure.host && !adventure.currentTurnId) {
      const hero = sheetId(job.characterId ?? "")
      await ctx.db.patch(adventure._id, { host: { ...adventure.host, arrivals: { ...adventure.host.arrivals, [hero]: arrival } } })
    }
    if (job.kind === "paint" && !error && art && adventure.host) {
      const host = adventure.host
      const repainted = job.revision ? { repainted: { ...host.repainted, [art.heroId]: (host.repainted?.[art.heroId] ?? 0) + 1 } } : {}
      await ctx.db.patch(adventure._id, { host: { ...host, art: { ...host.art, [art.heroId]: art.paths }, ...repainted } })
    }
    const status = error ? ("failed" as const) : ("done" as const)
    await ctx.db.patch(jobId, {
      status,
      error,
      finishedAt: Date.now(),
      ...(job.kind === "ask" ? { text: undefined, answer: !error ? answer?.slice(0, 1800) : undefined } : {}),
      ...(job.kind === "suggest" && !error && suggestions ? { suggestions } : {}),
      ...(job.kind === "heroIdea" && !error && heroConcept ? { heroConcept } : {}),
      ...(job.kind === "heroIdea" && !error && heroStory ? { heroStory } : {}),
    })
    return { finished: true as const, status }
  },
})

// Private results use the authenticated viewer, never a character id or observer privileges.
// Never expose question text, follow-ups or provider errors in the table payload.
export async function answersOf(ctx: QueryCtx, adventureId: Id<"adventures">, userId: string) {
  const game = await ctx.db.get(adventureId)
  if (!game?.currentTurnId) return []
  const jobs = await ctx.db.query("gmJobs")
    .withIndex("by_private_answer", q => q.eq("adventureId", adventureId).eq("kind", "ask").eq("userId", userId).eq("turnId", game.currentTurnId))
    .order("desc").take(10)
  return jobs.map(({ _id, status, answer }) => ({ _id, status, answer }))
}

export const ownAnswers = query({
  args: { secret: v.string(), adventureId: v.id("adventures"), userId: v.string() },
  handler: async (ctx, { secret, adventureId, userId }) => {
    requireServer(secret)
    return answersOf(ctx, adventureId, userId)
  },
})

/** The latest jobs for an adventure, so players can see what the host's GM is working on or why it failed. */
export async function recentJobsOf(ctx: QueryCtx, adventureId: Id<"adventures">) {
  const jobs = await ctx.db
    .query("gmJobs")
    .withIndex("by_adventure", (q) => q.eq("adventureId", adventureId))
    .filter(q => q.neq(q.field("kind"), "ask"))
    .order("desc")
    .take(10)
  return jobs.map(
    (
      j
    ): Pick<
      Doc<"gmJobs">,
      "_id" | "turnId" | "kind" | "characterId" | "target" | "status" | "error" | "suggestions" | "progress" | "figureRequest" | "createdAt"
    > => ({
      _id: j._id,
      turnId: j.turnId,
      kind: j.kind,
      characterId: j.characterId,
      // What a queued action waits on, so its player can see "Waiting for Dmitri…".
      target: j.target,
      status: j.status,
      error: j.error,
      suggestions: j.suggestions,
      progress: j.progress,
      figureRequest: j.figureRequest,
      createdAt: j.createdAt,
    })
  )
}

export const recentJobs = query({
  args: { secret: v.string(), adventureId: v.id("adventures") },
  handler: async (ctx, { secret, adventureId }) => {
    requireServer(secret)
    return recentJobsOf(ctx, adventureId)
  },
})

const voteStanceValidator = v.union(v.literal("back-up"), v.literal("caution"), v.literal("press"), v.literal("step-in"))

/** Active listener votes on conversations in the current turn. */
export async function recentVotesOf(
  ctx: QueryCtx,
  adventureId: Id<"adventures">,
  turnId: Id<"turns">
): Promise<ConversationVote[]> {
  const rows = await ctx.db
    .query("conversationVotes")
    .withIndex("by_adventure_turn", (q) => q.eq("adventureId", adventureId).eq("turnId", turnId))
    .take(60)
  return rows.map((row) => ({
    speakerId: row.speakerId,
    voterUserId: row.voterUserId,
    voterHeroId: row.voterHeroId,
    ...(row.stance ? { stance: row.stance } : {}),
    ...(row.nudge ? { nudge: row.nudge } : {}),
    ...(row.suggestionIndex !== undefined ? { suggestionIndex: row.suggestionIndex } : {}),
    ...(row.suggestionLabel ? { suggestionLabel: row.suggestionLabel } : {}),
    updatedAt: row.updatedAt,
  }))
}

export const recentVotes = query({
  args: { secret: v.string(), adventureId: v.id("adventures"), turnId: v.id("turns") },
  handler: async (ctx, { secret, adventureId, turnId }) => {
    requireServer(secret)
    return recentVotesOf(ctx, adventureId, turnId)
  },
})

/** Casts or updates a seated player's vote/nudge on another player's non-private conversation. */
export const castConversationVote = mutation({
  args: {
    secret: v.string(),
    adventureId: v.id("adventures"),
    turnId: v.id("turns"),
    userId: v.string(),
    speakerId: v.string(),
    stance: v.optional(voteStanceValidator),
    nudge: v.optional(v.string()),
    suggestionIndex: v.optional(v.number()),
    suggestionLabel: v.optional(v.string()),
  },
  handler: async (ctx, { secret, adventureId, turnId, userId, speakerId, stance, nudge, suggestionIndex, suggestionLabel }) => {
    requireServer(secret)
    const adventure = await ctx.db.get(adventureId)
    if (!adventure?.host) throw new Error("This adventure is not hosted")
    if (adventure.currentTurnId !== turnId) throw new Error("This turn has already advanced")
    assertAdventureActiveForAdvance(adventure)
    const turn = await ctx.db.get(turnId)
    if (!turn || turn.adventureId !== adventureId) throw new Error("Turn not found")
    const checked = validateVote(adventure, turn, userId, { speakerId, stance, nudge, suggestionIndex, suggestionLabel })
    if (!checked.ok) throw new Error(checked.error)
    const now = Date.now()
    const existing = await ctx.db
      .query("conversationVotes")
      .withIndex("by_turn_speaker_voter", (q) => q.eq("turnId", turnId).eq("speakerId", checked.vote.speakerId).eq("voterUserId", userId))
      .first()
    const record = {
      adventureId,
      turnId,
      speakerId: checked.vote.speakerId,
      voterUserId: userId,
      voterHeroId: checked.vote.voterHeroId,
      stance: checked.vote.stance,
      nudge: checked.vote.nudge,
      suggestionIndex: checked.vote.suggestionIndex,
      suggestionLabel: checked.vote.suggestionLabel,
      updatedAt: now,
    }
    if (existing) {
      await ctx.db.replace(existing._id, record)
    } else {
      await ctx.db.insert("conversationVotes", record)
    }
    return { ...checked.vote, updatedAt: now }
  },
})

/** Withdraws a listener's vote on a speaker's conversation. */
export const clearConversationVote = mutation({
  args: {
    secret: v.string(),
    adventureId: v.id("adventures"),
    turnId: v.id("turns"),
    userId: v.string(),
    speakerId: v.string(),
  },
  handler: async (ctx, { secret, adventureId, turnId, userId, speakerId }) => {
    requireServer(secret)
    const adventure = await ctx.db.get(adventureId)
    if (!adventure?.host) throw new Error("This adventure is not hosted")
    const existing = await ctx.db
      .query("conversationVotes")
      .withIndex("by_turn_speaker_voter", (q) => q.eq("turnId", turnId).eq("speakerId", speakerId).eq("voterUserId", userId))
      .first()
    if (existing) await ctx.db.delete(existing._id)
    return { cleared: Boolean(existing) }
  },
})
