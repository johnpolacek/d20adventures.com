import { v } from "convex/values"
import type { Doc } from "./_generated/dataModel"
import type { MutationCtx } from "./_generated/server"
import { serverMutation, serverQuery } from "./serverSecret"

const DAY_MS = 24 * 60 * 60 * 1000
const EVENTS_RETENTION_MS = 30 * DAY_MS
const TRANSCRIPTS_RETENTION_MS = 90 * DAY_MS
const SESSIONS_RETENTION_MS = 180 * DAY_MS
const ERRORS_RETENTION_MS = 180 * DAY_MS
const MAX_LATENCY_SAMPLE = 40

const envValidator = v.object({
  appVersion: v.string(),
  os: v.string(),
  osVersion: v.optional(v.string()),
  arch: v.string(),
  gpuRenderer: v.optional(v.string()),
})

const eventInputValidator = v.object({
  eventId: v.string(),
  sessionId: v.string(),
  seq: v.number(),
  ts: v.number(),
  type: v.string(),
  summary: v.string(),
  encounterId: v.optional(v.string()),
  turnOrder: v.optional(v.number()),
  payloadJson: v.string(),
})

type ParsedEventData = Record<string, unknown>

function safeParseJson(text: string): ParsedEventData {
  try {
    const parsed = JSON.parse(text)
    return parsed && typeof parsed === "object" ? (parsed as ParsedEventData) : {}
  } catch {
    return {}
  }
}

async function ensureInstallation(
  ctx: MutationCtx,
  args: {
    installationId: string
    secretHash: string
    isSynthetic: boolean
    env: { appVersion: string; os: string; osVersion?: string; arch: string; gpuRenderer?: string }
    now: number
  }
): Promise<{ ok: true; doc: Doc<"playtestInstallations"> } | { ok: false; error: "secret_mismatch" }> {
  const existing = await ctx.db
    .query("playtestInstallations")
    .withIndex("by_installation_id", (q) => q.eq("installationId", args.installationId))
    .unique()

  if (existing) {
    if (existing.secretHash !== args.secretHash) {
      return { ok: false, error: "secret_mismatch" }
    }
    await ctx.db.patch("playtestInstallations", existing._id, {
      appVersion: args.env.appVersion,
      os: args.env.os,
      ...(args.env.osVersion ? { osVersion: args.env.osVersion } : {}),
      arch: args.env.arch,
      ...(args.env.gpuRenderer ? { gpuRenderer: args.env.gpuRenderer } : {}),
      lastSeenAt: Math.max(existing.lastSeenAt, args.now),
    })
    return { ok: true, doc: existing }
  }

  const id = await ctx.db.insert("playtestInstallations", {
    installationId: args.installationId,
    secretHash: args.secretHash,
    isSynthetic: args.isSynthetic,
    appVersion: args.env.appVersion,
    os: args.env.os,
    ...(args.env.osVersion ? { osVersion: args.env.osVersion } : {}),
    arch: args.env.arch,
    ...(args.env.gpuRenderer ? { gpuRenderer: args.env.gpuRenderer } : {}),
    firstSeenAt: args.now,
    lastSeenAt: args.now,
    sessionCount: 0,
  })
  const created = await ctx.db.get("playtestInstallations", id)
  return { ok: true, doc: created! }
}

/**
 * Checks and increments one or more sliding rate-limit buckets atomically.
 * Also evicts up to 20 expired buckets lazily on every call.
 */
export const consumeRateLimit = serverMutation({
  args: {
    checks: v.array(
      v.object({
        bucketKey: v.string(),
        limit: v.number(),
        windowMs: v.number(),
      })
    ),
  },
  handler: async (ctx, args) => {
    const now = Date.now()
    const expired = await ctx.db
      .query("playtestRateLimits")
      .withIndex("by_expires", (q) => q.lt("expiresAt", now))
      .take(20)
    for (const row of expired) {
      await ctx.db.delete("playtestRateLimits", row._id)
    }

    const existingRows: Array<{
      check: (typeof args.checks)[number]
      doc: Doc<"playtestRateLimits"> | null
    }> = []

    for (const check of args.checks) {
      const doc = await ctx.db
        .query("playtestRateLimits")
        .withIndex("by_bucket_key", (q) => q.eq("bucketKey", check.bucketKey))
        .unique()
      const current = doc && doc.expiresAt > now ? doc.count : 0
      if (current >= check.limit) {
        return {
          allowed: false,
          retryAfterMs: doc ? Math.max(1000, doc.expiresAt - now) : check.windowMs,
        }
      }
      existingRows.push({ check, doc })
    }

    for (const { check, doc } of existingRows) {
      if (doc && doc.expiresAt > now) {
        await ctx.db.patch("playtestRateLimits", doc._id, { count: doc.count + 1 })
      } else if (doc) {
        await ctx.db.patch("playtestRateLimits", doc._id, {
          count: 1,
          expiresAt: now + check.windowMs,
        })
      } else {
        await ctx.db.insert("playtestRateLimits", {
          bucketKey: check.bucketKey,
          count: 1,
          expiresAt: now + check.windowMs,
        })
      }
    }
    return { allowed: true, retryAfterMs: 0 }
  },
})

/**
 * Idempotently ingests a batch of sanitized gameplay stats and technical diagnostic events.
 * Duplicate `eventId` entries are ignored without double-counting session metrics.
 */
export const ingestEventBatch = serverMutation({
  args: {
    schemaVersion: v.number(),
    installationId: v.string(),
    secretHash: v.string(),
    isSynthetic: v.boolean(),
    env: envValidator,
    events: v.array(eventInputValidator),
  },
  handler: async (ctx, args) => {
    const now = Date.now()
    const installRes = await ensureInstallation(ctx, {
      installationId: args.installationId,
      secretHash: args.secretHash,
      isSynthetic: args.isSynthetic,
      env: args.env,
      now,
    })
    if (!installRes.ok) {
      return { ok: false as const, error: installRes.error, accepted: 0, deduped: 0 }
    }

    // One event named twice in a batch is one event. A read below cannot tell, since neither is saved yet.
    const events = [...new Map(args.events.map((ev) => [ev.eventId, ev])).values()]
    let accepted = 0
    let deduped = args.events.length - events.length
    let newSessions = 0
    let launchIncrements = 0
    let latestDetectedProviders: string[] | undefined

    // Sort chronologically so session rollups fold in order even if a batch arrives out of order.
    const sorted = events.sort((a, b) => a.ts - b.ts || a.seq - b.seq)
    const launchEvents = sorted.filter((ev) => ev.type === "app_launched")
    const sessionSorted = sorted.filter((ev) => ev.type !== "app_launched")

    const bySession = new Map<string, typeof sessionSorted>()
    for (const ev of sessionSorted) {
      const list = bySession.get(ev.sessionId) ?? []
      list.push(ev)
      bySession.set(ev.sessionId, list)
    }

    // Verify ownership of every target session before mutating any session or event rows.
    const existingSessions = new Map<string, Doc<"playtestSessions"> | null>()
    for (const sessionId of bySession.keys()) {
      const existing = await ctx.db
        .query("playtestSessions")
        .withIndex("by_session_id", (q) => q.eq("sessionId", sessionId))
        .unique()
      if (existing && existing.installationId !== args.installationId) {
        return { ok: false as const, error: "session_owner_mismatch" as const, accepted: 0, deduped: 0 }
      }
      existingSessions.set(sessionId, existing)
    }

    for (const ev of launchEvents) {
      const exists = await ctx.db
        .query("playtestEvents")
        .withIndex("by_event_id", (q) => q.eq("eventId", ev.eventId))
        .first()
      if (exists) {
        deduped++
        continue
      }
      const data = safeParseJson(ev.payloadJson)
      if (Array.isArray(data.detectedProviders)) {
        latestDetectedProviders = data.detectedProviders
          .filter((p): p is string => typeof p === "string" && p.trim().length > 0)
          .slice(0, 12)
      }
      await ctx.db.insert("playtestEvents", {
        eventId: ev.eventId,
        sessionId: ev.sessionId,
        installationId: args.installationId,
        isSynthetic: args.isSynthetic,
        seq: ev.seq,
        ts: ev.ts,
        type: ev.type,
        summary: ev.summary,
        payloadJson: ev.payloadJson,
        expiresAt: now + EVENTS_RETENTION_MS,
      })
      launchIncrements++
      accepted++
    }

    for (const [sessionId, sessionEvents] of bySession.entries()) {
      let session = existingSessions.get(sessionId) ?? null

      const freshEvents: Array<{ ev: (typeof sessionEvents)[number]; data: ParsedEventData }> = []
      for (const ev of sessionEvents) {
        const exists = await ctx.db
          .query("playtestEvents")
          .withIndex("by_event_id", (q) => q.eq("eventId", ev.eventId))
          .first()
        if (exists) {
          deduped++
          continue
        }
        freshEvents.push({ ev, data: safeParseJson(ev.payloadJson) })
      }
      if (freshEvents.length === 0) continue

      const firstTs = freshEvents[0]!.ev.ts
      const startEntry = freshEvents.find((f) => f.ev.type === "session_started")?.data

      if (!session) {
        const startParty = Array.isArray(startEntry?.party)
          ? (startEntry.party as Doc<"playtestSessions">["party"])
          : []
        const startSettings = (startEntry?.settings as Record<string, unknown> | undefined) ?? {}
        const createdId = await ctx.db.insert("playtestSessions", {
          sessionId,
          installationId: args.installationId,
          saveId: typeof startEntry?.saveId === "string" ? startEntry.saveId : sessionId,
          isSynthetic: args.isSynthetic,
          schemaVersion: args.schemaVersion,
          launchKind: startEntry?.launchKind === "resume" ? "resume" : "start",
          mode: startEntry?.mode === "hosted" ? "hosted" : "solo",
          adventureId: typeof startEntry?.adventureId === "string" ? startEntry.adventureId : "unknown",
          settingId: typeof startEntry?.settingId === "string" ? startEntry.settingId : "realm-of-myr",
          ...(typeof startEntry?.difficulty === "string" ? { difficulty: startEntry.difficulty } : {}),
          status: "active",
          appVersion: args.env.appVersion,
          os: args.env.os,
          ...(args.env.osVersion ? { osVersion: args.env.osVersion } : {}),
          arch: args.env.arch,
          ...(args.env.gpuRenderer ? { gpuRenderer: args.env.gpuRenderer } : {}),
          provider: typeof startEntry?.provider === "string" ? startEntry.provider : "unknown",
          ...(typeof startEntry?.model === "string" ? { model: startEntry.model } : {}),
          ...(typeof startEntry?.effort === "string" ? { effort: startEntry.effort } : {}),
          ...(typeof startSettings.playbackSpeed === "string" ? { playbackSpeed: startSettings.playbackSpeed } : {}),
          ...(typeof startSettings.graphicsTier === "string" ? { graphicsTier: startSettings.graphicsTier } : {}),
          ...(typeof startSettings.stageMotion === "boolean" ? { stageMotion: startSettings.stageMotion } : {}),
          party: startParty,
          startedAt: firstTs,
          lastEventAt: firstTs,
          durationMs: 0,
          rounds: 0,
          actionsCount: 0,
          suggestedActions: 0,
          editedSuggestions: 0,
          customActions: 0,
          hotspotActions: 0,
          checksCount: 0,
          checksPassed: 0,
          combatEncounters: 0,
          encounters: [],
          gmCalls: 0,
          gmFailures: 0,
          gmRetries: 0,
          gmSchemaRetries: 0,
          gmTimeouts: 0,
          gmTotalLatencyMs: 0,
          gmLatencySample: [],
          errorCount: 0,
          fatalErrorCount: 0,
          errorCategories: [],
          hasStats: true,
          hasTranscript: false,
          linkedFeedbackIds: [],
          expiresAt: Math.max(now, firstTs) + SESSIONS_RETENTION_MS,
        })
        session = (await ctx.db.get("playtestSessions", createdId))!
        newSessions++
      }

      // Mutable working copy of session rollup fields
      const encounters = session.encounters.map((e) => ({ ...e }))
      const gmLatencySample = [...session.gmLatencySample]
      const scenes = session.scenes
        ? { ...session.scenes, waitSample: [...session.scenes.waitSample] }
        : { loads: 0, waitSample: [] as number[], longestLoadFreezeMs: 0, seconds: 0, frames: 0, freezes: 0, longestFreezeMs: 0 }
      const errorCategories = new Set(session.errorCategories)
      const linkedFeedbackIds = new Set(session.linkedFeedbackIds)
      let launchKind = session.launchKind
      let saveId = session.saveId
      let adventureId = session.adventureId
      let settingId = session.settingId
      let difficulty = session.difficulty
      let mode = session.mode
      let status = session.status
      let endReason = session.endReason
      let provider = session.provider
      let model = session.model
      let effort = session.effort
      let playbackSpeed = session.playbackSpeed
      let graphicsTier = session.graphicsTier
      let stageMotion = session.stageMotion
      let party = session.party
      let startedAt = session.startedAt
      let lastEventAt = session.lastEventAt
      let endedAt = session.endedAt
      let durationMs = session.durationMs
      let activeDurationMs = session.activeDurationMs
      let rounds = session.rounds
      let actionsCount = session.actionsCount
      let suggestedActions = session.suggestedActions
      let editedSuggestions = session.editedSuggestions
      let customActions = session.customActions
      let hotspotActions = session.hotspotActions
      let checksCount = session.checksCount
      let checksPassed = session.checksPassed
      let combatEncounters = session.combatEncounters
      let gmCalls = session.gmCalls
      let gmFailures = session.gmFailures
      let gmRetries = session.gmRetries
      let gmSchemaRetries = session.gmSchemaRetries
      let gmTimeouts = session.gmTimeouts
      let gmTotalLatencyMs = session.gmTotalLatencyMs
      let errorCount = session.errorCount
      let fatalErrorCount = session.fatalErrorCount

      type SessionEncounter = Doc<"playtestSessions">["encounters"][number]
      const findOrAddEncounter = (encId: string, title: string | undefined, enteredAt: number): SessionEncounter => {
        const last = encounters[encounters.length - 1]
        if (last && last.encounterId === encId && last.exitedAt === undefined) {
          if (title && !last.encounterTitle) last.encounterTitle = title
          return last
        }
        const entry: SessionEncounter = {
          encounterId: encId,
          ...(title ? { encounterTitle: title } : {}),
          enteredAt,
          durationMs: 0,
          rounds: 0,
          hadCombat: false,
          errorCount: 0,
        }
        encounters.push(entry)
        return entry
      }

      for (const { ev, data } of freshEvents) {
        if (ev.ts < startedAt) startedAt = ev.ts
        if (ev.ts > lastEventAt) lastEventAt = ev.ts
        if (typeof ev.turnOrder === "number" && ev.turnOrder > rounds) rounds = ev.turnOrder

        await ctx.db.insert("playtestEvents", {
          eventId: ev.eventId,
          sessionId,
          installationId: args.installationId,
          isSynthetic: args.isSynthetic,
          seq: ev.seq,
          ts: ev.ts,
          type: ev.type,
          summary: ev.summary,
          ...(ev.encounterId ? { encounterId: ev.encounterId } : {}),
          ...(typeof ev.turnOrder === "number" ? { turnOrder: ev.turnOrder } : {}),
          payloadJson: ev.payloadJson,
          expiresAt: Math.max(now, ev.ts) + EVENTS_RETENTION_MS,
        })
        accepted++

        if (ev.type === "session_started") {
          if (data.launchKind === "resume" || data.launchKind === "start") launchKind = data.launchKind
          if (typeof data.saveId === "string") saveId = data.saveId
          if (typeof data.adventureId === "string") adventureId = data.adventureId
          if (typeof data.settingId === "string") settingId = data.settingId
          if (typeof data.difficulty === "string") difficulty = data.difficulty
          if (data.mode === "hosted" || data.mode === "solo") mode = data.mode
          if (typeof data.provider === "string") provider = data.provider
          if (typeof data.model === "string") model = data.model
          if (typeof data.effort === "string") effort = data.effort
          if (Array.isArray(data.party) && data.party.length > 0) {
            party = data.party as Doc<"playtestSessions">["party"]
          }
          const settings = (data.settings as Record<string, unknown> | undefined) ?? {}
          if (typeof settings.playbackSpeed === "string") playbackSpeed = settings.playbackSpeed
          if (typeof settings.graphicsTier === "string") graphicsTier = settings.graphicsTier
          if (typeof settings.stageMotion === "boolean") stageMotion = settings.stageMotion
        } else if (ev.type === "session_settings_changed") {
          if (typeof data.provider === "string") provider = data.provider
          if (typeof data.model === "string") model = data.model
          if (typeof data.effort === "string") effort = data.effort
          if (typeof data.playbackSpeed === "string") playbackSpeed = data.playbackSpeed
          if (typeof data.graphicsTier === "string") graphicsTier = data.graphicsTier
          if (typeof data.stageMotion === "boolean") stageMotion = data.stageMotion
          if (typeof data.activeDurationMs === "number") {
            activeDurationMs = Math.max(activeDurationMs ?? 0, data.activeDurationMs)
          }
        } else if (ev.type === "session_ended") {
          if (data.outcome === "completed") {
            status = "completed"
          } else if (status !== "completed" && data.outcome === "interrupted") {
            status = "interrupted"
          }
          if (typeof data.reason === "string") endReason = data.reason
          endedAt = Math.max(endedAt ?? 0, ev.ts)
          if (typeof data.durationMs === "number" && data.durationMs > durationMs) {
            durationMs = data.durationMs
          }
          if (typeof data.activeDurationMs === "number") {
            activeDurationMs = Math.max(activeDurationMs ?? 0, data.activeDurationMs)
          }
          if (typeof data.rounds === "number" && data.rounds > rounds) rounds = data.rounds
          const lastEnc = encounters[encounters.length - 1]
          if (lastEnc && lastEnc.exitedAt === undefined && ev.ts >= lastEnc.enteredAt) {
            lastEnc.exitedAt = ev.ts
            lastEnc.durationMs = Math.max(lastEnc.durationMs, ev.ts - lastEnc.enteredAt)
          }
        } else if (ev.type === "encounter_entered") {
          const encId = typeof data.encounterId === "string" ? data.encounterId : ev.encounterId
          const prevEncId = typeof data.previousEncounterId === "string" ? data.previousEncounterId : undefined
          const prevDur = typeof data.previousDurationMs === "number" ? data.previousDurationMs : undefined
          if (prevEncId) {
            const prev = [...encounters].reverse().find((e) => e.encounterId === prevEncId && e.exitedAt === undefined)
            if (prev) {
              prev.exitedAt = ev.ts
              prev.durationMs = prevDur !== undefined ? Math.max(prev.durationMs, prevDur) : Math.max(prev.durationMs, ev.ts - prev.enteredAt)
            }
          }
          if (encId) {
            const title = typeof data.encounterTitle === "string" ? data.encounterTitle : undefined
            const enc = findOrAddEncounter(encId, title, ev.ts)
            if (data.isCombat === true) {
              if (!enc.hadCombat) combatEncounters++
              enc.hadCombat = true
            }
          }
        } else if (ev.type === "encounter_exited") {
          const encId = typeof data.encounterId === "string" ? data.encounterId : ev.encounterId
          if (encId) {
            const enc = [...encounters].reverse().find((e) => e.encounterId === encId) ?? findOrAddEncounter(encId, undefined, ev.ts)
            enc.exitedAt = ev.ts
            if (typeof data.durationMs === "number") enc.durationMs = Math.max(enc.durationMs, data.durationMs)
            if (typeof data.roundsInEncounter === "number") enc.rounds = Math.max(enc.rounds, data.roundsInEncounter)
            if (typeof data.combatRoundsInEncounter === "number" && data.combatRoundsInEncounter > 0) {
              if (!enc.hadCombat) combatEncounters++
              enc.hadCombat = true
            }
          }
        } else if (ev.type === "action_submitted") {
          actionsCount++
          const source = data.inputSource
          if (source === "suggested") suggestedActions++
          else if (source === "edited_suggestion") editedSuggestions++
          else if (source === "custom") customActions++
          else if (source === "hotspot") hotspotActions++
          const encId = typeof data.encounterId === "string" ? data.encounterId : ev.encounterId
          if (encId) {
            const enc = findOrAddEncounter(encId, undefined, ev.ts)
            enc.rounds = Math.max(enc.rounds, 1)
            if (data.isCombat === true) {
              if (!enc.hadCombat) combatEncounters++
              enc.hadCombat = true
            }
          }
        } else if (ev.type === "check_resolved") {
          checksCount++
          if (data.success === true) checksPassed++
        } else if (ev.type === "combat_started") {
          const encId = typeof data.encounterId === "string" ? data.encounterId : ev.encounterId
          if (encId) {
            const enc = findOrAddEncounter(encId, undefined, ev.ts)
            if (!enc.hadCombat) combatEncounters++
            enc.hadCombat = true
          }
        } else if (ev.type === "combat_ended") {
          const encId = typeof data.encounterId === "string" ? data.encounterId : ev.encounterId
          if (encId) {
            const enc = findOrAddEncounter(encId, undefined, ev.ts)
            if (typeof data.rounds === "number") enc.rounds = Math.max(enc.rounds, data.rounds)
          }
        } else if (ev.type === "gm_call") {
          gmCalls++
          if (typeof data.provider === "string") provider = data.provider
          if (typeof data.model === "string") model = data.model
          if (typeof data.effort === "string") effort = data.effort
          if (data.ok === false) gmFailures++
          if (typeof data.retries === "number") gmRetries += Math.max(0, data.retries)
          if (typeof data.schemaRetries === "number") gmSchemaRetries += Math.max(0, data.schemaRetries)
          if (data.timedOut === true) gmTimeouts++
          if (typeof data.latencyMs === "number" && data.latencyMs >= 0) {
            gmTotalLatencyMs += data.latencyMs
            if (gmLatencySample.length < MAX_LATENCY_SAMPLE) {
              gmLatencySample.push(data.latencyMs)
            }
          }
        } else if (ev.type === "scene_loaded") {
          scenes.loads++
          if (typeof data.waitMs === "number" && scenes.waitSample.length < MAX_LATENCY_SAMPLE) scenes.waitSample.push(data.waitMs)
          if (typeof data.longestFreezeMs === "number") scenes.longestLoadFreezeMs = Math.max(scenes.longestLoadFreezeMs, data.longestFreezeMs)
        } else if (ev.type === "scene_played") {
          if (typeof data.seconds === "number" && typeof data.fps === "number") {
            scenes.seconds += data.seconds
            scenes.frames += Math.round(data.seconds * data.fps)
          }
          if (typeof data.freezes === "number") scenes.freezes += data.freezes
          if (typeof data.longestFreezeMs === "number") scenes.longestFreezeMs = Math.max(scenes.longestFreezeMs, data.longestFreezeMs)
        } else if (ev.type === "technical_error") {
          errorCount++
          const severity = typeof data.severity === "string" ? data.severity : "error"
          if (severity === "fatal") fatalErrorCount++
          const category = typeof data.category === "string" ? data.category : "runtime_exception"
          errorCategories.add(category)
          const encId = typeof data.encounterId === "string" ? data.encounterId : ev.encounterId
          if (encId) {
            const enc = [...encounters].reverse().find((e) => e.encounterId === encId)
            if (enc) enc.errorCount++
          }

          const existingErr = await ctx.db
            .query("playtestErrors")
            .withIndex("by_event_id", (q) => q.eq("eventId", ev.eventId))
            .first()
          if (!existingErr) {
            await ctx.db.insert("playtestErrors", {
              eventId: ev.eventId,
              sessionId,
              installationId: args.installationId,
              isSynthetic: args.isSynthetic,
              ts: ev.ts,
              category,
              code: typeof data.code === "string" ? data.code : "UNKNOWN_ERROR",
              severity,
              fingerprint: typeof data.fingerprint === "string" ? data.fingerprint : `${category}:unknown`,
              message: typeof data.message === "string" ? data.message : "Unknown error",
              source: typeof data.source === "string" ? data.source : "app",
              ...(adventureId && adventureId !== "unknown" ? { adventureId } : {}),
              ...(encId ? { encounterId: encId } : {}),
              ...(typeof ev.turnOrder === "number" ? { turnOrder: ev.turnOrder } : {}),
              ...(typeof data.assetPath === "string" ? { assetPath: data.assetPath } : {}),
              appVersion: args.env.appVersion,
              os: args.env.os,
              arch: args.env.arch,
              ...(provider && provider !== "unknown" ? { provider } : {}),
              ...(model ? { model } : {}),
              ...(typeof data.graphicsTier === "string" ? { graphicsTier: data.graphicsTier } : graphicsTier ? { graphicsTier } : {}),
              recoverable: data.recoverable !== false,
              ...(typeof data.stack === "string" ? { stack: data.stack } : {}),
              ...(data.context && typeof data.context === "object" ? { contextJson: JSON.stringify(data.context) } : {}),
              expiresAt: Math.max(now, ev.ts) + ERRORS_RETENTION_MS,
            })
          }
        } else if (ev.type === "feedback_linked") {
          if (typeof data.feedbackId === "string" && data.feedbackId) {
            linkedFeedbackIds.add(data.feedbackId)
          }
        }
      }

      const computedDuration = Math.max(durationMs, Math.max(0, lastEventAt - startedAt))

      await ctx.db.patch("playtestSessions", session._id, {
        saveId,
        launchKind,
        mode,
        adventureId,
        settingId,
        ...(difficulty ? { difficulty } : {}),
        status,
        ...(endReason ? { endReason } : {}),
        appVersion: args.env.appVersion,
        os: args.env.os,
        ...(args.env.osVersion ? { osVersion: args.env.osVersion } : {}),
        arch: args.env.arch,
        ...(args.env.gpuRenderer ? { gpuRenderer: args.env.gpuRenderer } : {}),
        provider,
        ...(model ? { model } : {}),
        ...(effort ? { effort } : {}),
        ...(playbackSpeed ? { playbackSpeed } : {}),
        ...(graphicsTier ? { graphicsTier } : {}),
        ...(stageMotion !== undefined ? { stageMotion } : {}),
        party,
        startedAt,
        lastEventAt,
        ...(endedAt !== undefined ? { endedAt } : {}),
        durationMs: computedDuration,
        ...(activeDurationMs !== undefined ? { activeDurationMs } : {}),
        rounds,
        actionsCount,
        suggestedActions,
        editedSuggestions,
        customActions,
        hotspotActions,
        checksCount,
        checksPassed,
        combatEncounters,
        encounters,
        gmCalls,
        gmFailures,
        gmRetries,
        gmSchemaRetries,
        gmTimeouts,
        gmTotalLatencyMs,
        gmLatencySample,
        ...(scenes.loads || scenes.seconds ? { scenes } : {}),
        errorCount,
        fatalErrorCount,
        errorCategories: [...errorCategories],
        hasStats: true,
        linkedFeedbackIds: [...linkedFeedbackIds],
        expiresAt: Math.max(session.expiresAt, now + SESSIONS_RETENTION_MS),
      })
    }

    if (newSessions > 0 || launchIncrements > 0 || latestDetectedProviders !== undefined) {
      await ctx.db.patch("playtestInstallations", installRes.doc._id, {
        ...(newSessions > 0 ? { sessionCount: installRes.doc.sessionCount + newSessions } : {}),
        ...(launchIncrements > 0 ? { launchCount: (installRes.doc.launchCount ?? 0) + launchIncrements } : {}),
        ...(latestDetectedProviders !== undefined ? { detectedProviders: latestDetectedProviders } : {}),
        lastSeenAt: Math.max(installRes.doc.lastSeenAt, now),
      })
    }

    return { ok: true as const, accepted, deduped }
  },
})

/**
 * Read-only authorization check run before writing a shared transcript to private S3,
 * preventing unauthenticated or mismatched callers from planting or overwriting S3 objects.
 */
export const authorizeTranscriptUpload = serverQuery({
  args: {
    installationId: v.string(),
    secretHash: v.string(),
    sessionId: v.string(),
  },
  handler: async (ctx, args) => {
    const existingInstall = await ctx.db
      .query("playtestInstallations")
      .withIndex("by_installation_id", (q) => q.eq("installationId", args.installationId))
      .unique()
    if (existingInstall && existingInstall.secretHash !== args.secretHash) {
      return { ok: false as const, error: "secret_mismatch" as const }
    }

    const existingSession = await ctx.db
      .query("playtestSessions")
      .withIndex("by_session_id", (q) => q.eq("sessionId", args.sessionId))
      .unique()
    if (existingSession && existingSession.installationId !== args.installationId) {
      return { ok: false as const, error: "session_owner_mismatch" as const }
    }

    return { ok: true as const }
  },
})

/**
 * Records metadata for a privately stored solo session transcript in S3.
 * Works both alongside stats telemetry AND independently when a player opted ONLY into transcripts.
 */
export const recordTranscriptUpload = serverMutation({
  args: {
    schemaVersion: v.number(),
    installationId: v.string(),
    secretHash: v.string(),
    isSynthetic: v.boolean(),
    sessionId: v.string(),
    saveId: v.string(),
    adventureId: v.string(),
    settingId: v.string(),
    difficulty: v.optional(v.string()),
    appVersion: v.string(),
    os: v.optional(v.string()),
    arch: v.optional(v.string()),
    provider: v.string(),
    model: v.optional(v.string()),
    effort: v.optional(v.string()),
    outcome: v.union(v.literal("active"), v.literal("completed"), v.literal("interrupted")),
    rounds: v.number(),
    transcriptKey: v.string(),
    transcriptBytes: v.number(),
    capturedAt: v.number(),
  },
  handler: async (ctx, args) => {
    const now = Date.now()
    const installRes = await ensureInstallation(ctx, {
      installationId: args.installationId,
      secretHash: args.secretHash,
      isSynthetic: args.isSynthetic,
      env: {
        appVersion: args.appVersion,
        os: args.os ?? "unknown",
        arch: args.arch ?? "unknown",
      },
      now,
    })
    if (!installRes.ok) {
      return { ok: false as const, error: installRes.error }
    }

    const existing = await ctx.db
      .query("playtestSessions")
      .withIndex("by_session_id", (q) => q.eq("sessionId", args.sessionId))
      .unique()

    const transcriptExpiresAt = now + TRANSCRIPTS_RETENTION_MS
    if (existing) {
      if (existing.installationId !== args.installationId) {
        return { ok: false as const, error: "session_owner_mismatch" as const }
      }
      await ctx.db.patch("playtestSessions", existing._id, {
        hasTranscript: true,
        transcriptKey: args.transcriptKey,
        transcriptBytes: args.transcriptBytes,
        transcriptRounds: args.rounds,
        transcriptUploadedAt: now,
        transcriptExpiresAt,
        rounds: Math.max(existing.rounds, args.rounds),
        status: args.outcome === "completed" ? "completed" : existing.status,
      })
      return { ok: true as const, sessionId: args.sessionId }
    }

    await ctx.db.insert("playtestSessions", {
      sessionId: args.sessionId,
      installationId: args.installationId,
      saveId: args.saveId,
      isSynthetic: args.isSynthetic,
      schemaVersion: args.schemaVersion,
      launchKind: "start",
      mode: "solo",
      adventureId: args.adventureId,
      settingId: args.settingId,
      ...(args.difficulty ? { difficulty: args.difficulty } : {}),
      status: args.outcome,
      appVersion: args.appVersion,
      os: args.os ?? "unknown",
      arch: args.arch ?? "unknown",
      provider: args.provider,
      ...(args.model ? { model: args.model } : {}),
      ...(args.effort ? { effort: args.effort } : {}),
      party: [],
      startedAt: args.capturedAt,
      lastEventAt: args.capturedAt,
      durationMs: 0,
      rounds: args.rounds,
      actionsCount: 0,
      suggestedActions: 0,
      editedSuggestions: 0,
      customActions: 0,
      hotspotActions: 0,
      checksCount: 0,
      checksPassed: 0,
      combatEncounters: 0,
      encounters: [],
      gmCalls: 0,
      gmFailures: 0,
      gmRetries: 0,
      gmSchemaRetries: 0,
      gmTimeouts: 0,
      gmTotalLatencyMs: 0,
      gmLatencySample: [],
      errorCount: 0,
      fatalErrorCount: 0,
      errorCategories: [],
      hasStats: false,
      hasTranscript: true,
      transcriptKey: args.transcriptKey,
      transcriptBytes: args.transcriptBytes,
      transcriptRounds: args.rounds,
      transcriptUploadedAt: now,
      transcriptExpiresAt,
      linkedFeedbackIds: [],
      expiresAt: now + SESSIONS_RETENTION_MS,
    })

    await ctx.db.patch("playtestInstallations", installRes.doc._id, {
      sessionCount: installRes.doc.sessionCount + 1,
    })

    return { ok: true as const, sessionId: args.sessionId }
  },
})

/**
 * Self-service deletion: verifies installationSecret hash, deletes all Convex records for that installation,
 * and returns any S3 transcript keys to delete from private object storage.
 */
export const deleteInstallationData = serverMutation({
  args: {
    installationId: v.string(),
    secretHash: v.string(),
    adminOverride: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const install = await ctx.db
      .query("playtestInstallations")
      .withIndex("by_installation_id", (q) => q.eq("installationId", args.installationId))
      .unique()

    if (!install) {
      return { ok: true as const, deletedSessions: 0, deletedEvents: 0, deletedErrors: 0, transcriptKeys: [] as string[] }
    }

    if (!args.adminOverride && install.secretHash !== args.secretHash) {
      return { ok: false as const, error: "secret_mismatch" as const, deletedSessions: 0, deletedEvents: 0, deletedErrors: 0, transcriptKeys: [] as string[] }
    }

    const sessions = await ctx.db
      .query("playtestSessions")
      .withIndex("by_installation", (q) => q.eq("installationId", args.installationId))
      .collect()
    const transcriptKeys: string[] = []
    for (const s of sessions) {
      if (s.transcriptKey) transcriptKeys.push(s.transcriptKey)
      await ctx.db.delete("playtestSessions", s._id)
    }

    const events = await ctx.db
      .query("playtestEvents")
      .withIndex("by_installation", (q) => q.eq("installationId", args.installationId))
      .collect()
    for (const ev of events) await ctx.db.delete("playtestEvents", ev._id)

    const errors = await ctx.db
      .query("playtestErrors")
      .withIndex("by_installation", (q) => q.eq("installationId", args.installationId))
      .collect()
    for (const err of errors) await ctx.db.delete("playtestErrors", err._id)

    await ctx.db.delete("playtestInstallations", install._id)

    return {
      ok: true as const,
      deletedSessions: sessions.length,
      deletedEvents: events.length,
      deletedErrors: errors.length,
      transcriptKeys,
    }
  },
})

/**
 * Deletes a single session and its timeline/error rows (admin action). Returns its S3 transcript key if present.
 */
export const deleteSessionAdmin = serverMutation({
  args: { sessionId: v.string() },
  handler: async (ctx, args) => {
    const session = await ctx.db
      .query("playtestSessions")
      .withIndex("by_session_id", (q) => q.eq("sessionId", args.sessionId))
      .unique()
    if (!session) return { deleted: false, transcriptKey: null as string | null }

    const events = await ctx.db
      .query("playtestEvents")
      .withIndex("by_session_ts", (q) => q.eq("sessionId", args.sessionId))
      .collect()
    for (const ev of events) await ctx.db.delete("playtestEvents", ev._id)

    const errors = await ctx.db
      .query("playtestErrors")
      .withIndex("by_session_ts", (q) => q.eq("sessionId", args.sessionId))
      .collect()
    for (const err of errors) await ctx.db.delete("playtestErrors", err._id)

    const transcriptKey = session.transcriptKey ?? null
    await ctx.db.delete("playtestSessions", session._id)
    return { deleted: true, transcriptKey }
  },
})

/**
 * Removes all synthetic test data without touching any real player records.
 */
export const purgeSyntheticData = serverMutation({
  args: {},
  handler: async (ctx) => {
    const sessions = await ctx.db
      .query("playtestSessions")
      .withIndex("by_synthetic_started", (q) => q.eq("isSynthetic", true))
      .collect()
    const transcriptKeys: string[] = []
    for (const s of sessions) {
      if (s.transcriptKey) transcriptKeys.push(s.transcriptKey)
      await ctx.db.delete("playtestSessions", s._id)
    }

    const events = await ctx.db
      .query("playtestEvents")
      .withIndex("by_synthetic", (q) => q.eq("isSynthetic", true))
      .collect()
    for (const ev of events) await ctx.db.delete("playtestEvents", ev._id)

    const errors = await ctx.db
      .query("playtestErrors")
      .withIndex("by_synthetic_ts", (q) => q.eq("isSynthetic", true))
      .collect()
    for (const err of errors) await ctx.db.delete("playtestErrors", err._id)

    const installs = await ctx.db
      .query("playtestInstallations")
      .withIndex("by_synthetic_last_seen", (q) => q.eq("isSynthetic", true))
      .collect()
    for (const inst of installs) await ctx.db.delete("playtestInstallations", inst._id)

    return {
      deletedSessions: sessions.length,
      deletedEvents: events.length,
      deletedErrors: errors.length,
      deletedInstallations: installs.length,
      transcriptKeys,
    }
  },
})

/**
 * Purges expired rows according to retention windows and returns expired S3 transcript keys to remove.
 */
export const purgeExpiredData = serverMutation({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const now = Date.now()
    const limit = Math.min(args.limit ?? 200, 500)
    const expiredTranscriptKeys: string[] = []

    const expiredEvents = await ctx.db
      .query("playtestEvents")
      .withIndex("by_expires", (q) => q.lt("expiresAt", now))
      .take(limit)
    for (const row of expiredEvents) await ctx.db.delete("playtestEvents", row._id)

    const expiredErrors = await ctx.db
      .query("playtestErrors")
      .withIndex("by_expires", (q) => q.lt("expiresAt", now))
      .take(limit)
    for (const row of expiredErrors) await ctx.db.delete("playtestErrors", row._id)

    const expiredSessions = await ctx.db
      .query("playtestSessions")
      .withIndex("by_expires", (q) => q.lt("expiresAt", now))
      .take(limit)
    for (const row of expiredSessions) {
      if (row.transcriptKey) expiredTranscriptKeys.push(row.transcriptKey)
      await ctx.db.delete("playtestSessions", row._id)
    }

    // Also clear expired transcripts on still-retained sessions (90d transcript vs 180d session retention).
    // A session with none has no date, which the index lists before every number.
    const expiredTranscripts = await ctx.db
      .query("playtestSessions")
      .withIndex("by_transcript_expires", (q) => q.gt("transcriptExpiresAt", 0).lt("transcriptExpiresAt", now))
      .take(limit)
    for (const s of expiredTranscripts) {
      if (s.transcriptKey) expiredTranscriptKeys.push(s.transcriptKey)
      await ctx.db.patch("playtestSessions", s._id, {
        hasTranscript: false,
        transcriptKey: undefined,
        transcriptBytes: undefined,
        transcriptExpiresAt: undefined,
      })
    }

    return {
      deletedEvents: expiredEvents.length,
      deletedErrors: expiredErrors.length,
      deletedSessions: expiredSessions.length,
      clearedTranscriptRefs: expiredTranscripts.length,
      expiredTranscriptKeys,
    }
  },
})

/**
 * Admin dashboard dataset query. Strictly partitions `isSynthetic: false` (real) vs `true` (test).
 */
export const adminDashboardData = serverQuery({
  args: {
    isSynthetic: v.boolean(),
    sinceMs: v.optional(v.number()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const limit = Math.min(args.limit ?? 500, 1000)
    const since = args.sinceMs ?? 0

    const [sessions, errors, installations, realSample, syntheticSample] = await Promise.all([
      ctx.db
        .query("playtestSessions")
        .withIndex("by_synthetic_started", (q) =>
          since > 0 ? q.eq("isSynthetic", args.isSynthetic).gte("startedAt", since) : q.eq("isSynthetic", args.isSynthetic)
        )
        .order("desc")
        .take(limit),
      ctx.db
        .query("playtestErrors")
        .withIndex("by_synthetic_ts", (q) =>
          since > 0 ? q.eq("isSynthetic", args.isSynthetic).gte("ts", since) : q.eq("isSynthetic", args.isSynthetic)
        )
        .order("desc")
        .take(limit * 2),
      ctx.db
        .query("playtestInstallations")
        .withIndex("by_synthetic_last_seen", (q) =>
          since > 0 ? q.eq("isSynthetic", args.isSynthetic).gte("lastSeenAt", since) : q.eq("isSynthetic", args.isSynthetic)
        )
        .order("desc")
        .take(limit),
      ctx.db
        .query("playtestSessions")
        .withIndex("by_synthetic_started", (q) => q.eq("isSynthetic", false))
        .take(1),
      ctx.db
        .query("playtestSessions")
        .withIndex("by_synthetic_started", (q) => q.eq("isSynthetic", true))
        .take(1),
    ])

    return {
      sessions,
      errors,
      installations: installations.map((inst) => ({
        installationId: inst.installationId,
        appVersion: inst.appVersion,
        os: inst.os,
        osVersion: inst.osVersion,
        arch: inst.arch,
        gpuRenderer: inst.gpuRenderer,
        firstSeenAt: inst.firstSeenAt,
        lastSeenAt: inst.lastSeenAt,
        sessionCount: inst.sessionCount,
        launchCount: inst.launchCount ?? 0,
        detectedProviders: inst.detectedProviders ?? [],
      })),
      hasRealData: realSample.length > 0 || (!args.isSynthetic && installations.length > 0),
      hasSyntheticData: syntheticSample.length > 0,
    }
  },
})

/**
 * Admin single-session detail query: session summary + ordered timeline events + technical errors.
 */
export const adminSessionDetail = serverQuery({
  args: { sessionId: v.string() },
  handler: async (ctx, args) => {
    const session = await ctx.db
      .query("playtestSessions")
      .withIndex("by_session_id", (q) => q.eq("sessionId", args.sessionId))
      .unique()
    if (!session) return null

    const [events, errors, siblingSessions] = await Promise.all([
      ctx.db
        .query("playtestEvents")
        .withIndex("by_session_ts", (q) => q.eq("sessionId", args.sessionId))
        .order("asc")
        .take(500),
      ctx.db
        .query("playtestErrors")
        .withIndex("by_session_ts", (q) => q.eq("sessionId", args.sessionId))
        .order("asc")
        .take(200),
      ctx.db
        .query("playtestSessions")
        .withIndex("by_installation", (q) => q.eq("installationId", session.installationId))
        .order("desc")
        .take(20),
    ])

    return {
      session,
      events,
      errors,
      installationSessions: siblingSessions.map((s) => ({
        sessionId: s.sessionId,
        saveId: s.saveId,
        adventureId: s.adventureId,
        launchKind: s.launchKind,
        status: s.status,
        startedAt: s.startedAt,
        durationMs: s.durationMs,
        errorCount: s.errorCount,
        hasTranscript: s.hasTranscript,
      })),
    }
  },
})

/**
 * Increments a daily anonymous desktop aggregate counter (installer script fetch or version check). Zero PII.
 */
export const recordDesktopMetric = serverMutation({
  args: {
    day: v.string(),
    kind: v.union(v.literal("install_script"), v.literal("version_check")),
    platform: v.string(),
    version: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const now = Date.now()
    const existing = await ctx.db
      .query("desktopMetrics")
      .withIndex("by_key", (q) =>
        q.eq("day", args.day).eq("kind", args.kind).eq("platform", args.platform).eq("version", args.version)
      )
      .unique()
    if (existing) {
      await ctx.db.patch("desktopMetrics", existing._id, {
        count: existing.count + 1,
        updatedAt: now,
      })
      return { count: existing.count + 1 }
    }
    await ctx.db.insert("desktopMetrics", {
      day: args.day,
      kind: args.kind,
      platform: args.platform,
      ...(args.version ? { version: args.version } : {}),
      count: 1,
      updatedAt: now,
    })
    return { count: 1 }
  },
})

/**
 * Reads recent daily anonymous desktop metrics for the admin dashboard.
 */
export const adminDesktopMetrics = serverQuery({
  args: {
    sinceDay: v.optional(v.string()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const sinceDay = args.sinceDay ?? ""
    const limit = Math.min(args.limit ?? 500, 1000)
    const rows = sinceDay
      ? await ctx.db
          .query("desktopMetrics")
          .withIndex("by_day", (q) => q.gte("day", sinceDay))
          .order("desc")
          .take(limit)
      : await ctx.db.query("desktopMetrics").withIndex("by_day").order("desc").take(limit)
    return rows
  },
})
