import { randomBytes, randomUUID } from "node:crypto"
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs"
import { arch as osArch, platform as osPlatform, release as osRelease } from "node:os"
import { join } from "node:path"
import {
  DEV_VERSION_SUFFIX,
  PlaytestQueue,
  TELEMETRY_SCHEMA_VERSION,
  playtestEventSchema,
  playtestPreferencesSchema,
  sanitizeText,
  sanitizeTranscriptForUpload,
  sharedTranscriptSchema,
  type PlaytestEvent,
  type PlaytestPreferences,
  type PlaytestQueueSnapshot,
  type PlaytestQueueStatus,
  type QueueDeliveryResult,
  type SessionEnv,
  type SharedTranscriptV1,
} from "@d20/gm-core/telemetry"
import { z } from "zod"
import pkg from "../package.json"

const PREFS_FILE = "playtesting-prefs.json"
const IDENTITY_FILE = "playtesting-identity.json"
const QUEUE_FILE = "playtesting-queue.json"
const ACTIVE_SESSION_FILE = "playtesting-active.json"
const INSTALL_SECRET_HEADER = "X-D20-Install-Secret"

type Identity = {
  installationId: string
  installationSecret: string
}

type ActiveSessionMarker = {
  sessionId: string
  saveId: string
  adventureId: string
  settingId: string
  provider: string
  model?: string
  startedAt: number
  lastSeenAt: number
  rounds: number
  encountersVisited: number
}

const activeMarkerSchema = z.object({
  sessionId: z.string().min(8).max(80),
  saveId: z.string().min(8).max(80),
  adventureId: z.string().min(1).max(120),
  settingId: z.string().min(1).max(120).default("realm-of-myr"),
  provider: z.string().min(1).max(120),
  model: z.string().max(120).optional(),
  startedAt: z.number().int().min(0),
  lastSeenAt: z.number().int().min(0),
  rounds: z.number().int().min(0).default(0),
  encountersVisited: z.number().int().min(0).default(0),
})

export const playtestingCommandSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("playtestingState"),
    currentVersion: z.string().optional(),
    gpuRenderer: z.string().max(120).optional(),
  }),
  z.object({
    kind: z.literal("playtestingSetPrefs"),
    currentVersion: z.string().optional(),
    statsAndDiagnostics: z.boolean(),
    transcripts: z.boolean(),
    promptedVersion: z.number().int().min(0).optional(),
  }),
  z.object({
    kind: z.literal("playtestingEnqueue"),
    currentVersion: z.string().optional(),
    gpuRenderer: z.string().max(120).optional(),
    events: z.array(playtestEventSchema).max(100).default([]),
    transcript: sharedTranscriptSchema.optional(),
    activeSession: activeMarkerSchema.nullable().optional(),
    flush: z.boolean().optional(),
  }),
  z.object({
    kind: z.literal("playtestingFlush"),
    currentVersion: z.string().optional(),
    gpuRenderer: z.string().max(120).optional(),
    force: z.boolean().optional(),
  }),
  z.object({
    kind: z.literal("playtestingDeleteData"),
    currentVersion: z.string().optional(),
    disableConsent: z.boolean().optional(),
  }),
])

export type PlaytestingCommand = z.input<typeof playtestingCommandSchema>

export type PlaytestingStateResponse = {
  preferences: PlaytestPreferences
  installationId: string
  env: SessionEnv
  queue: PlaytestQueueStatus
  recoveredInterruptedSession?: boolean
}

export type PlaytestingResponse =
  | PlaytestingStateResponse
  | (PlaytestingStateResponse & {
      sentEvents?: number
      sentTranscripts?: number
      droppedEvents?: number
      droppedTranscripts?: number
    })
  | {
      ok: boolean
      error?: string
      deletedSessions?: number
      deletedEvents?: number
      deletedErrors?: number
      deletedTranscripts?: number
      state: PlaytestingStateResponse
    }

function writeAtomic(path: string, content: string, mode?: number) {
  const tmp = `${path}.${process.pid}.${Date.now()}.tmp`
  writeFileSync(tmp, content, { encoding: "utf8", ...(mode ? { mode } : {}) })
  if (mode) {
    try {
      chmodSync(tmp, mode)
    } catch {}
  }
  renameSync(tmp, path)
}

function readJson<T>(path: string): T | null {
  if (!existsSync(path)) return null
  try {
    return JSON.parse(readFileSync(path, "utf8")) as T
  } catch {
    return null
  }
}

export function readPreferences(dataDir: string): PlaytestPreferences {
  const raw = readJson<unknown>(join(dataDir, PREFS_FILE))
  const parsed = playtestPreferencesSchema.safeParse(raw)
  return parsed.success ? parsed.data : { statsAndDiagnostics: false, transcripts: false, promptedVersion: 0 }
}

function writePreferences(dataDir: string, prefs: PlaytestPreferences) {
  mkdirSync(dataDir, { recursive: true })
  writeAtomic(join(dataDir, PREFS_FILE), JSON.stringify(prefs, null, 2))
}

export function readOrCreateIdentity(dataDir: string): Identity {
  const file = join(dataDir, IDENTITY_FILE)
  const raw = readJson<Partial<Identity>>(file)
  if (raw?.installationId && raw?.installationSecret && raw.installationId.length >= 12 && raw.installationSecret.length >= 32) {
    return { installationId: raw.installationId, installationSecret: raw.installationSecret }
  }
  mkdirSync(dataDir, { recursive: true })
  const created: Identity = {
    installationId: `inst_${randomUUID().replace(/-/g, "")}`,
    installationSecret: randomBytes(32).toString("hex"),
  }
  writeAtomic(file, JSON.stringify(created, null, 2), 0o600)
  return created
}

function rotateIdentity(dataDir: string): Identity {
  mkdirSync(dataDir, { recursive: true })
  const created: Identity = {
    installationId: `inst_${randomUUID().replace(/-/g, "")}`,
    installationSecret: randomBytes(32).toString("hex"),
  }
  writeAtomic(join(dataDir, IDENTITY_FILE), JSON.stringify(created, null, 2), 0o600)
  return created
}

function loadQueue(dataDir: string, prefs: PlaytestPreferences): PlaytestQueue {
  const snap = readJson<Partial<PlaytestQueueSnapshot>>(join(dataDir, QUEUE_FILE))
  return new PlaytestQueue({
    consent: { statsAndDiagnostics: prefs.statsAndDiagnostics, transcripts: prefs.transcripts },
    snapshot: snap ?? undefined,
  })
}

function saveQueue(dataDir: string, queue: PlaytestQueue) {
  mkdirSync(dataDir, { recursive: true })
  writeAtomic(join(dataDir, QUEUE_FILE), JSON.stringify(queue.snapshot()))
}

function buildEnv(currentVersion?: string, gpuRenderer?: string): SessionEnv {
  const rawOs = osRelease()
  const cleanOsVer = rawOs.split("-")[0]?.slice(0, 32)
  const version = currentVersion?.trim() || pkg.version || "0.0.0"
  return {
    // The app in development says so (src-tauri/src/main.rs), and the dashboard leaves it out.
    appVersion: sanitizeText(process.env.D20_DEV_BUILD === "1" ? `${version}${DEV_VERSION_SUFFIX}` : version, 40),
    os: osPlatform(),
    ...(cleanOsVer ? { osVersion: cleanOsVer } : {}),
    arch: osArch(),
    ...(gpuRenderer ? { gpuRenderer: sanitizeText(gpuRenderer, 120) } : {}),
  }
}

function parseRetryAfterMs(response: Response): number | undefined {
  const raw = response.headers.get("retry-after")
  if (!raw) return undefined
  const seconds = Number(raw)
  if (Number.isFinite(seconds) && seconds > 0) return Math.min(30 * 60_000, seconds * 1000)
  return undefined
}

function makeTransport(site: string, identity: Identity, env: SessionEnv, fetchImpl: typeof fetch) {
  const base = site.replace(/\/$/, "")
  const headers = {
    "Content-Type": "application/json",
    [INSTALL_SECRET_HEADER]: identity.installationSecret,
  }

  const classifyResponse = async (res: Response): Promise<QueueDeliveryResult> => {
    if (res.ok) return { ok: true }
    const data = (await res.json().catch(() => ({}))) as { error?: string; disabled?: boolean }
    const retryable = res.status === 429 || res.status >= 500
    return {
      ok: false,
      retryable,
      status: res.status,
      retryAfterMs: parseRetryAfterMs(res),
      error: data.error ?? `HTTP ${res.status}`,
    }
  }

  return {
    sendEvents: async (events: PlaytestEvent[]): Promise<QueueDeliveryResult> => {
      try {
        const res = await fetchImpl(`${base}/api/playtesting/events`, {
          method: "POST",
          headers,
          body: JSON.stringify({
            schemaVersion: TELEMETRY_SCHEMA_VERSION,
            installationId: identity.installationId,
            env,
            events,
          }),
          signal: AbortSignal.timeout(8_000),
        })
        return await classifyResponse(res)
      } catch {
        return { ok: false, retryable: true, error: "Offline or unreachable" }
      }
    },
    sendTranscript: async (transcript: SharedTranscriptV1): Promise<QueueDeliveryResult> => {
      try {
        const sanitized = sanitizeTranscriptForUpload({
          ...transcript,
          installationId: identity.installationId,
        })
        const res = await fetchImpl(`${base}/api/playtesting/transcript`, {
          method: "POST",
          headers,
          body: JSON.stringify(sanitized),
          signal: AbortSignal.timeout(12_000),
        })
        return await classifyResponse(res)
      } catch {
        return { ok: false, retryable: true, error: "Offline or unreachable" }
      }
    },
  }
}

export async function playtestingCommand(
  input: PlaytestingCommand,
  options: { dataDir: string; site: string; fetchImpl?: typeof fetch; now?: number }
): Promise<PlaytestingResponse> {
  const cmd = playtestingCommandSchema.parse(input)
  const { dataDir, site } = options
  const fetchImpl = options.fetchImpl ?? fetch
  const now = options.now ?? Date.now()
  mkdirSync(dataDir, { recursive: true })

  let prefs = readPreferences(dataDir)
  let identity = readOrCreateIdentity(dataDir)
  const env = buildEnv(cmd.currentVersion, "gpuRenderer" in cmd ? cmd.gpuRenderer : undefined)

  if (cmd.kind === "playtestingState") {
    const queue = loadQueue(dataDir, prefs)
    let recoveredInterruptedSession = false
    const markerPath = join(dataDir, ACTIVE_SESSION_FILE)
    const stale = readJson<ActiveSessionMarker>(markerPath)
    if (stale) {
      rmSync(markerPath, { force: true })
      if (prefs.statsAndDiagnostics && stale.sessionId) {
        const durationMs = Math.max(0, stale.lastSeenAt - stale.startedAt)
        queue.enqueueEvent({
          eventId: `ev_${randomUUID().replace(/-/g, "")}`,
          sessionId: stale.sessionId,
          seq: 999_999,
          // When it was last seen, not when the app was next opened, which may be days on and would count as play.
          ts: stale.lastSeenAt + 1,
          type: "session_ended",
          data: {
            outcome: "interrupted",
            reason: "crash_recovery",
            durationMs,
            rounds: stale.rounds,
            encountersVisited: stale.encountersVisited,
          },
        })
        saveQueue(dataDir, queue)
        recoveredInterruptedSession = true
      }
    }
    return {
      preferences: prefs,
      installationId: identity.installationId,
      env,
      queue: queue.status(),
      ...(recoveredInterruptedSession ? { recoveredInterruptedSession: true } : {}),
    }
  }

  if (cmd.kind === "playtestingSetPrefs") {
    prefs = {
      statsAndDiagnostics: cmd.statsAndDiagnostics,
      transcripts: cmd.transcripts,
      promptedVersion: Math.max(prefs.promptedVersion, cmd.promptedVersion ?? prefs.promptedVersion),
      decidedAt: now,
    }
    writePreferences(dataDir, prefs)
    const queue = loadQueue(dataDir, {
      ...prefs,
      // Load existing snapshot unfiltered so setConsent can accurately report & drop disabled channels.
      statsAndDiagnostics: true,
      transcripts: true,
    })
    const dropped = queue.setConsent({
      statsAndDiagnostics: prefs.statsAndDiagnostics,
      transcripts: prefs.transcripts,
    })
    saveQueue(dataDir, queue)
    if (!prefs.statsAndDiagnostics) {
      rmSync(join(dataDir, ACTIVE_SESSION_FILE), { force: true })
    }
    return {
      preferences: prefs,
      installationId: identity.installationId,
      env,
      queue: queue.status(),
      droppedEvents: dropped.droppedEvents,
      droppedTranscripts: dropped.droppedTranscripts,
    }
  }

  if (cmd.kind === "playtestingEnqueue") {
    const queue = loadQueue(dataDir, prefs)
    if (prefs.statsAndDiagnostics && cmd.events.length > 0) {
      queue.enqueueEvents(cmd.events)
    }
    if (prefs.transcripts && cmd.transcript && cmd.transcript.mode === "solo") {
      queue.enqueueTranscript(
        sanitizeTranscriptForUpload({
          ...cmd.transcript,
          installationId: identity.installationId,
          appVersion: env.appVersion,
        })
      )
    }

    const markerPath = join(dataDir, ACTIVE_SESSION_FILE)
    if (cmd.activeSession === null) {
      rmSync(markerPath, { force: true })
    } else if (cmd.activeSession && prefs.statsAndDiagnostics) {
      writeAtomic(markerPath, JSON.stringify(cmd.activeSession))
    }

    let flushRes = { sentEvents: 0, sentTranscripts: 0, droppedEvents: 0, droppedTranscripts: 0 }
    if (cmd.flush && (prefs.statsAndDiagnostics || prefs.transcripts)) {
      const transport = makeTransport(site, identity, env, fetchImpl)
      flushRes = await queue.flush(transport, { now })
    }
    saveQueue(dataDir, queue)

    return {
      preferences: prefs,
      installationId: identity.installationId,
      env,
      queue: queue.status(),
      ...flushRes,
    }
  }

  if (cmd.kind === "playtestingFlush") {
    const queue = loadQueue(dataDir, prefs)
    const transport = makeTransport(site, identity, env, fetchImpl)
    const flushRes = await queue.flush(transport, { now, force: Boolean(cmd.force) })
    saveQueue(dataDir, queue)
    return {
      preferences: prefs,
      installationId: identity.installationId,
      env,
      queue: queue.status(),
      ...flushRes,
    }
  }

  // playtestingDeleteData
  const base = site.replace(/\/$/, "")
  const queue = loadQueue(dataDir, prefs)
  try {
    const res = await fetchImpl(`${base}/api/playtesting/delete`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        [INSTALL_SECRET_HEADER]: identity.installationSecret,
      },
      body: JSON.stringify({
        schemaVersion: TELEMETRY_SCHEMA_VERSION,
        installationId: identity.installationId,
        reason: "player_requested_in_settings",
      }),
      signal: AbortSignal.timeout(15_000),
    })
    const body = (await res.json().catch(() => ({}))) as {
      ok?: boolean
      error?: string
      deletedSessions?: number
      deletedEvents?: number
      deletedErrors?: number
      deletedTranscripts?: number
    }
    if (!res.ok) {
      return {
        ok: false,
        error: body.error ?? `Could not delete shared data (HTTP ${res.status}).`,
        state: {
          preferences: prefs,
          installationId: identity.installationId,
          env,
          queue: queue.status(),
        },
      }
    }

    queue.clearAll()
    saveQueue(dataDir, queue)
    rmSync(join(dataDir, ACTIVE_SESSION_FILE), { force: true })
    identity = rotateIdentity(dataDir)
    if (cmd.disableConsent !== false) {
      prefs = {
        ...prefs,
        statsAndDiagnostics: false,
        transcripts: false,
        decidedAt: now,
      }
      writePreferences(dataDir, prefs)
    }

    return {
      ok: true,
      deletedSessions: body.deletedSessions ?? 0,
      deletedEvents: body.deletedEvents ?? 0,
      deletedErrors: body.deletedErrors ?? 0,
      deletedTranscripts: body.deletedTranscripts ?? 0,
      state: {
        preferences: prefs,
        installationId: identity.installationId,
        env,
        queue: queue.status(),
      },
    }
  } catch {
    return {
      ok: false,
      error: "Could not reach D20 Adventures right now. Check your connection and try again.",
      state: {
        preferences: prefs,
        installationId: identity.installationId,
        env,
        queue: queue.status(),
      },
    }
  }
}
