import {
  PLAYTESTING_PROMPT_VERSION,
  TELEMETRY_SCHEMA_VERSION,
  sanitizeTranscriptForUpload,
  type ActionKind,
  type CheckKind,
  type DiagnosticEntry,
  type EndReason,
  type GraphicsTier,
  type InputSource,
  type LaunchKind,
  type PartyMemberMeta,
  type PlaybackSpeed,
  type PlaytestEvent,
  type PlaytestPreferences,
  type PlaytestQueueStatus,
  type SessionEnv,
  type SharedTranscriptV1,
  type TranscriptCharacter,
  type TranscriptErrorMarker,
  type TranscriptRound,
} from "@d20/gm-core/telemetry"
import type { RollBeat } from "@d20/gm-core/story/beats"
import { useCallback, useEffect, useRef, useState } from "react"
import type { PlaytestingStateResponse } from "../runtime/playtesting"
import type { Save } from "../runtime/store"
import { type GameTelemetryCall, playtesting } from "./bridge"
import { clearDiagnosticSceneContext, recordDiagnostic, registerDiagnosticSink, setDiagnosticSceneContext } from "./diagnostics"
import { gpuMemory } from "./gpu-memory"
import { startSceneStats, stopSceneStats } from "./scene-stats"

const SAVE_IDS_KEY = "d20.playtest.saveIds.v1"
const FLUSH_INTERVAL_MS = 60_000

function randomId(prefix: string): string {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return `${prefix}_${crypto.randomUUID().replace(/-/g, "")}`
    }
  } catch {}
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`
}

/**
 * Stable pseudonymous UUID per saved adventure on this device so fresh starts and resumed saves
 * can be linked across sessions without ever sending local paths or user-chosen titles.
 */
export function pseudonymousSaveId(adventureKey: string): string {
  try {
    const raw = globalThis.localStorage?.getItem(SAVE_IDS_KEY)
    const map = raw ? (JSON.parse(raw) as Record<string, string>) : {}
    if (map[adventureKey]) return map[adventureKey]!
    const next = randomId("save")
    const entries = Object.entries(map).slice(-100)
    entries.push([adventureKey, next])
    globalThis.localStorage?.setItem(SAVE_IDS_KEY, JSON.stringify(Object.fromEntries(entries)))
    return next
  } catch {
    return randomId("save")
  }
}

export function extractPartyMeta(save: Save): PartyMemberMeta[] {
  const latest = save.turns[save.turns.length - 1]
  if (!latest) return []
  return latest.characters
    .filter((c) => c.type === "pc")
    .slice(0, 12)
    .map((c) => {
      const sheet = c.sheet as
        | {
            level?: number
            class?: string
            classes?: Array<{ id?: string; level?: number }>
            species?: string
          }
        | undefined
      const className = Array.isArray(sheet?.classes) && sheet.classes.length > 0
        ? sheet.classes.map((cls) => cls.id).filter(Boolean).join("/")
        : sheet?.class || c.archetype || undefined
      const level =
        typeof sheet?.level === "number"
          ? sheet.level
          : Array.isArray(sheet?.classes) && sheet.classes.length > 0
            ? sheet.classes.reduce((sum, cls) => sum + (cls.level ?? 0), 0) || 1
            : 1
      const isPremade = !c.id.startsWith("hero-") && !c.id.startsWith("custom-")
      return {
        ...(isPremade ? { premadeId: c.id.slice(0, 80) } : {}),
        isPremade,
        ...(className ? { className: className.slice(0, 80) } : {}),
        ...(c.race || sheet?.species ? { species: String(c.race || sheet?.species).slice(0, 80) } : {}),
        level: Math.max(1, Math.min(20, Math.floor(level))),
        aiControlled: c.controlledBy === "ai",
      }
    })
}

function classifyCheckKind(beat: RollBeat): CheckKind {
  if (beat.deathSave) return "death_save"
  if (beat.concentration) return "concentration"
  if (beat.attack) return "attack"
  const label = beat.check.toLowerCase()
  if (label.includes("saving throw") || label.includes("save")) return "save"
  if (label) return "skill"
  return "other"
}

export function buildSoloTranscriptSnapshot(input: {
  save: Save
  sessionId: string
  installationId: string
  saveId: string
  appVersion: string
  outcome: "active" | "completed" | "interrupted"
  errorMarkers: TranscriptErrorMarker[]
  roundLatencies: Map<number, { ms: number; model?: string; effort?: string }>
}): SharedTranscriptV1 | null {
  const { save } = input
  if (save.provider === "host" || save.adventure.ownerId !== "local-player") return null
  if (!save.turns.length) return null

  const charMap = new Map<string, TranscriptCharacter>()
  for (const turn of save.turns) {
    for (const c of turn.characters) {
      if (charMap.has(c.id)) continue
      const sheet = c.sheet as { level?: number; class?: string; species?: string } | undefined
      const controlledBy = "controlledBy" in c && (c as { controlledBy?: string }).controlledBy === "ai" ? ("ai" as const) : undefined
      charMap.set(c.id, {
        id: c.id,
        name: c.name,
        type: c.type === "pc" ? "pc" : "npc",
        ...(controlledBy ? { controlledBy } : {}),
        ...(sheet?.class || c.archetype ? { className: String(sheet?.class || c.archetype).slice(0, 80) } : {}),
        ...(c.race || sheet?.species ? { species: String(c.race || sheet?.species).slice(0, 80) } : {}),
        ...(typeof sheet?.level === "number" ? { level: Math.max(1, Math.min(20, Math.floor(sheet.level))) } : {}),
      })
    }
  }

  const ordered = [...save.turns].sort((a, b) => a.order - b.order)
  let prevEnc: string | null = null
  let sceneRound = 0
  const rounds: TranscriptRound[] = ordered.map((turn, idx) => {
    if (turn.encounterId === prevEnc) sceneRound++
    else sceneRound = 1
    const nextTurn = ordered[idx + 1]
    const timing = input.roundLatencies.get(turn.order)
    const createdAt = (turn as { createdAt?: unknown }).createdAt
    const round: TranscriptRound = {
      order: turn.order,
      encounterId: turn.encounterId,
      ...(turn.title ? { encounterTitle: turn.title } : {}),
      sceneRound,
      ...(turn.mode === "combat" || turn.mode === "exploration" ? { mode: turn.mode } : {}),
      ...(typeof createdAt === "number" ? { startedAt: createdAt } : {}),
      ...(typeof turn.updatedAt === "number" ? { completedAt: turn.updatedAt } : {}),
      ...(timing ? { gmLatencyMs: timing.ms } : {}),
      provider: save.provider,
      ...(timing?.model || save.model ? { model: timing?.model || save.model } : {}),
      ...(timing?.effort ? { effort: timing.effort } : {}),
      story: turn.story ?? [],
      ...(nextTurn && nextTurn.encounterId !== turn.encounterId
        ? { transition: { fromEncounterId: turn.encounterId, toEncounterId: nextTurn.encounterId } }
        : {}),
    }
    prevEnc = turn.encounterId
    return round
  })

  return sanitizeTranscriptForUpload({
    schemaVersion: TELEMETRY_SCHEMA_VERSION,
    sessionId: input.sessionId,
    installationId: input.installationId,
    saveId: input.saveId,
    capturedAt: Date.now(),
    mode: "solo",
    appVersion: input.appVersion,
    adventureId: save.adventure.planId,
    settingId: save.adventure.settingId || "realm-of-myr",
    adventureTitle: save.adventure.title || save.adventure.planId,
    ...(save.difficulty ? { difficulty: save.difficulty } : {}),
    provider: save.provider,
    ...(save.model ? { model: save.model } : {}),
    ended: save.adventure.status === "completed",
    outcome: input.outcome,
    characters: [...charMap.values()].slice(0, 80),
    rounds: rounds.slice(-500),
    ...(input.errorMarkers.length > 0 ? { errorMarkers: input.errorMarkers.slice(-100) } : {}),
  })
}

type ActiveSessionTracker = {
  sessionId: string
  saveId: string
  adventureKey: string
  adventureId: string
  settingId: string
  mode: "solo" | "hosted"
  provider: string
  model?: string
  effort?: string
  startedAt: number
  lastTurnCount: number
  lastBeatCount: number
  currentEncounterId: string
  currentEncounterEnteredAt: number
  currentEncounterRounds: number
  currentEncounterCombatRounds: number
  inCombat: boolean
  combatStartTurn: number
  encountersVisited: Set<string>
  seq: number
  ended: boolean
  errorMarkers: TranscriptErrorMarker[]
  roundLatencies: Map<number, { ms: number; model?: string; effort?: string }>
  latestSave: Save
}

export type PlaytestingHook = {
  ready: boolean
  preferences: PlaytestPreferences
  needsPrompt: boolean
  installationId: string
  env: SessionEnv
  queue: PlaytestQueueStatus
  activeSessionId: string | null
  savingPrefs: boolean
  flushing: boolean
  deleting: boolean
  deleteMessage: string | null
  updatePreferences: (next: { statsAndDiagnostics: boolean; transcripts: boolean; markPrompted?: boolean }) => Promise<void>
  flushNow: () => Promise<void>
  deleteSharedData: () => Promise<{ ok: boolean; message: string }>
  beginSession: (args: {
    save: Save
    launchKind: LaunchKind
    mode: "solo" | "hosted"
    settings: { playbackSpeed?: PlaybackSpeed; graphicsTier?: GraphicsTier; stageMotion?: boolean }
  }) => void
  trackSaveChange: (save: Save, telemetryCalls?: GameTelemetryCall[]) => void
  trackAction: (args: {
    turnOrder: number
    encounterId?: string
    actionKind: ActionKind
    inputSource?: InputSource
    isCombat: boolean
  }) => void
  trackSettingsChange: (args: {
    provider?: string
    model?: string
    effort?: string
    playbackSpeed?: PlaybackSpeed
    graphicsTier?: GraphicsTier
    stageMotion?: boolean
  }) => void
  trackFeedbackLinked: (args: { feedbackId: string; kind: "general" | "ending"; rating?: number }) => void
  trackAppLaunch: (args: { detectedProviders: string[]; linkedAccount?: boolean }) => void
  endSession: (reason: EndReason) => void
}

const DEFAULT_PREFS: PlaytestPreferences = {
  statsAndDiagnostics: false,
  transcripts: false,
  promptedVersion: 0,
}

const DEFAULT_ENV: SessionEnv = {
  appVersion: "0.1.7",
  os: "unknown",
  arch: "unknown",
}

const DEFAULT_QUEUE: PlaytestQueueStatus = {
  pendingEvents: 0,
  pendingTranscripts: 0,
  eventsRetryAt: 0,
  transcriptsRetryAt: 0,
}

export function usePlaytesting(): PlaytestingHook {
  const [ready, setReady] = useState(false)
  const [preferences, setPreferences] = useState<PlaytestPreferences>(DEFAULT_PREFS)
  const [installationId, setInstallationId] = useState("")
  const [env, setEnv] = useState<SessionEnv>(DEFAULT_ENV)
  const [queue, setQueue] = useState<PlaytestQueueStatus>(DEFAULT_QUEUE)
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null)
  const [savingPrefs, setSavingPrefs] = useState(false)
  const [flushing, setFlushing] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteMessage, setDeleteMessage] = useState<string | null>(null)

  const prefsRef = useRef(preferences)
  prefsRef.current = preferences
  const readyRef = useRef(false)
  const installIdRef = useRef(installationId)
  installIdRef.current = installationId
  const envRef = useRef(env)
  envRef.current = env
  const sessionRef = useRef<ActiveSessionTracker | null>(null)
  const appDiagSessionIdRef = useRef<string | null>(null)
  const appDiagSeqRef = useRef(0)
  const launchSentRef = useRef(false)
  const pendingLaunchRef = useRef<{ detectedProviders: string[]; linkedAccount?: boolean } | null>(null)
  const bootDiagnosticsRef = useRef<DiagnosticEntry[]>([])
  const pendingEventsRef = useRef<PlaytestEvent[]>([])
  const gpuRef = useRef<string | undefined>(undefined)

  useEffect(() => {
    try {
      gpuRef.current = gpuMemory()?.gpu
    } catch {}
  }, [])

  const applyState = useCallback((res: PlaytestingStateResponse) => {
    prefsRef.current = res.preferences
    readyRef.current = true
    setPreferences(res.preferences)
    setInstallationId(res.installationId)
    setEnv(res.env)
    setQueue(res.queue)
    setReady(true)
  }, [])

  const pushToRuntime = useCallback((opts?: { flush?: boolean; transcript?: SharedTranscriptV1 | null; clearMarker?: boolean }) => {
    const prefs = prefsRef.current
    const eventsToSend = prefs.statsAndDiagnostics ? pendingEventsRef.current.splice(0, 100) : []
    if (!prefs.statsAndDiagnostics) pendingEventsRef.current = []
    const transcriptToSend = prefs.transcripts && opts?.transcript?.mode === "solo" ? opts.transcript : undefined

    const active = sessionRef.current
    const activeSession =
      opts?.clearMarker || !active || active.ended || !prefs.statsAndDiagnostics
        ? null
        : {
            sessionId: active.sessionId,
            saveId: active.saveId,
            adventureId: active.adventureId,
            settingId: active.settingId,
            provider: active.provider,
            ...(active.model ? { model: active.model } : {}),
            startedAt: active.startedAt,
            lastSeenAt: Date.now(),
            rounds: active.latestSave.turns.length,
            encountersVisited: active.encountersVisited.size,
          }

    if (eventsToSend.length === 0 && !transcriptToSend && !opts?.flush && !opts?.clearMarker) return

    void playtesting({
      kind: "playtestingEnqueue",
      ...(gpuRef.current ? { gpuRenderer: gpuRef.current } : {}),
      events: eventsToSend,
      ...(transcriptToSend ? { transcript: transcriptToSend } : {}),
      ...(opts?.clearMarker || activeSession ? { activeSession } : {}),
      ...(opts?.flush ? { flush: true } : {}),
    })
      .then((res) => {
        if (res && "queue" in res) setQueue(res.queue)
      })
      .catch(() => {
        // Never disrupt gameplay if telemetry IPC fails.
      })
  }, [])

  const enqueue = useCallback(<T extends PlaytestEvent["type"]>(type: T, data: Extract<PlaytestEvent, { type: T }>["data"], ts = Date.now()) => {
    if (!prefsRef.current.statsAndDiagnostics) return
    const active = sessionRef.current
    if (!active) return
    active.seq++
    pendingEventsRef.current.push({
      eventId: randomId("ev"),
      sessionId: active.sessionId,
      seq: active.seq,
      ts,
      type,
      data,
    } as PlaytestEvent)
    if (pendingEventsRef.current.length >= 25) {
      pushToRuntime({ flush: true })
    }
  }, [pushToRuntime])

  const forwardDiagnostic = useCallback(
    (entry: DiagnosticEntry) => {
      const active = sessionRef.current
      if (active) {
        active.errorMarkers.push({
          ts: entry.ts,
          ...(entry.turnOrder !== undefined ? { roundOrder: entry.turnOrder } : {}),
          ...(entry.encounterId ? { encounterId: entry.encounterId } : {}),
          category: entry.category,
          code: entry.code,
          message: entry.message,
        })
        if (active.errorMarkers.length > 100) active.errorMarkers.shift()
      }

      // Hold early boot diagnostics in memory only until opt-in preferences load; discard immediately if opted out.
      if (!readyRef.current) {
        if (bootDiagnosticsRef.current.length < 50) bootDiagnosticsRef.current.push(entry)
        return
      }
      if (!prefsRef.current.statsAndDiagnostics) return

      const sessionId = active ? active.sessionId : (appDiagSessionIdRef.current ??= randomId("diag"))
      const seq = active ? ++active.seq : ++appDiagSeqRef.current
      pendingEventsRef.current.push({
        eventId: randomId("ev"),
        sessionId,
        seq,
        ts: entry.ts,
        type: "technical_error",
        data: {
          category: entry.category,
          code: entry.code,
          severity: entry.severity,
          message: entry.message,
          source: entry.source,
          fingerprint: entry.fingerprint,
          ...(entry.encounterId ? { encounterId: entry.encounterId } : {}),
          ...(entry.turnOrder !== undefined ? { turnOrder: entry.turnOrder } : {}),
          ...(entry.assetPath ? { assetPath: entry.assetPath } : {}),
          ...(entry.graphicsTier ? { graphicsTier: entry.graphicsTier } : {}),
          recoverable: entry.recoverable,
          ...(entry.stack ? { stack: entry.stack } : {}),
          ...(entry.context ? { context: entry.context } : {}),
        },
      })

      const urgent =
        !active ||
        entry.severity === "fatal" ||
        entry.category === "wasm_init" ||
        entry.category === "meshopt_decode" ||
        entry.category === "ktx2_decode" ||
        entry.category === "webgl_context_loss" ||
        pendingEventsRef.current.length >= 25
      if (urgent) {
        pushToRuntime({ flush: true })
      }
    },
    [pushToRuntime]
  )

  const emitAppLaunch = useCallback(
    (payload: { detectedProviders: string[]; linkedAccount?: boolean }) => {
      if (launchSentRef.current) return
      pendingLaunchRef.current = payload
      if (!readyRef.current || !prefsRef.current.statsAndDiagnostics) return
      launchSentRef.current = true
      pendingLaunchRef.current = null
      const detectedProviders = Array.from(
        new Set(payload.detectedProviders.map((p) => p.trim()).filter(Boolean))
      ).slice(0, 16)
      const sessionId = (appDiagSessionIdRef.current ??= randomId("diag"))
      const seq = ++appDiagSeqRef.current
      pendingEventsRef.current.push({
        eventId: randomId("ev"),
        sessionId,
        seq,
        ts: Date.now(),
        type: "app_launched",
        data: {
          detectedProviders,
          ...(payload.linkedAccount !== undefined ? { linkedAccount: payload.linkedAccount } : {}),
        },
      })
      pushToRuntime({ flush: true })
    },
    [pushToRuntime]
  )

  // Initial state load + crash recovery flush on startup.
  useEffect(() => {
    let live = true
    void playtesting({
      kind: "playtestingState",
      ...(gpuRef.current ? { gpuRenderer: gpuRef.current } : {}),
    })
      .then((res) => {
        if (!live || !res || !("preferences" in res)) return
        applyState(res)
        const early = bootDiagnosticsRef.current.splice(0)
        if (res.preferences.statsAndDiagnostics) {
          for (const entry of early) forwardDiagnostic(entry)
          if (pendingLaunchRef.current && !launchSentRef.current) {
            emitAppLaunch(pendingLaunchRef.current)
          }
        }
        if ((res.preferences.statsAndDiagnostics && res.queue.pendingEvents > 0) || (res.preferences.transcripts && res.queue.pendingTranscripts > 0)) {
          void playtesting({
            kind: "playtestingFlush",
            ...(gpuRef.current ? { gpuRenderer: gpuRef.current } : {}),
          })
            .then((flushed) => {
              if (live && flushed && "queue" in flushed) setQueue(flushed.queue)
            })
            .catch(() => {})
        }
      })
      .catch(() => {
        if (live) {
          readyRef.current = true
          bootDiagnosticsRef.current = []
          setReady(true)
        }
      })
    return () => {
      live = false
    }
  }, [applyState, emitAppLaunch, forwardDiagnostic])

  // Forward local diagnostic buffer entries into opt-in telemetry ONLY when statsAndDiagnostics is ON.
  useEffect(() => {
    return registerDiagnosticSink(forwardDiagnostic)
  }, [forwardDiagnostic])

  // Periodic background flush every 60s when opted in.
  useEffect(() => {
    const timer = setInterval(() => {
      if (!prefsRef.current.statsAndDiagnostics && !prefsRef.current.transcripts) return
      if (pendingEventsRef.current.length > 0) {
        pushToRuntime({ flush: true })
      }
    }, FLUSH_INTERVAL_MS)
    return () => clearInterval(timer)
  }, [pushToRuntime])

  const buildCurrentTranscript = useCallback((outcome: "active" | "completed" | "interrupted"): SharedTranscriptV1 | null => {
    const active = sessionRef.current
    if (!active || active.mode !== "solo" || !prefsRef.current.transcripts || !installIdRef.current) return null
    return buildSoloTranscriptSnapshot({
      save: active.latestSave,
      sessionId: active.sessionId,
      installationId: installIdRef.current,
      saveId: active.saveId,
      appVersion: envRef.current.appVersion,
      outcome,
      errorMarkers: active.errorMarkers,
      roundLatencies: active.roundLatencies,
    })
  }, [])

  const endSession = useCallback(
    (reason: EndReason) => {
      const active = sessionRef.current
      if (!active || active.ended) return
      active.ended = true
      const now = Date.now()
      stopSceneStats()
      const outcome = active.latestSave.adventure.status === "completed" || reason === "adventure_completed" ? "completed" : "interrupted"

      if (prefsRef.current.statsAndDiagnostics) {
        if (active.currentEncounterId) {
          enqueue(
            "encounter_exited",
            {
              encounterId: active.currentEncounterId,
              durationMs: Math.max(0, now - active.currentEncounterEnteredAt),
              roundsInEncounter: active.currentEncounterRounds,
              combatRoundsInEncounter: active.currentEncounterCombatRounds,
            },
            now
          )
        }
        enqueue(
          "session_ended",
          {
            outcome,
            reason,
            durationMs: Math.max(0, now - active.startedAt),
            rounds: active.latestSave.turns.length,
            encountersVisited: active.encountersVisited.size,
          },
          now
        )
      }

      const transcript = buildCurrentTranscript(outcome)
      pushToRuntime({ flush: true, transcript, clearMarker: true })
      sessionRef.current = null
      setActiveSessionId(null)
      clearDiagnosticSceneContext()
    },
    [buildCurrentTranscript, enqueue, pushToRuntime]
  )

  // Best-effort session end when window closes.
  useEffect(() => {
    const onUnload = () => {
      if (sessionRef.current && !sessionRef.current.ended) {
        endSession("window_closed")
      }
    }
    addEventListener("pagehide", onUnload)
    return () => removeEventListener("pagehide", onUnload)
  }, [endSession])

  const beginSession = useCallback<PlaytestingHook["beginSession"]>(
    ({ save, launchKind, mode, settings }) => {
      const adventureKey = `${mode}:${save.adventure._id}`
      if (sessionRef.current && !sessionRef.current.ended) {
        if (sessionRef.current.adventureKey === adventureKey) return
        endSession("switched_save")
      }

      const now = Date.now()
      const sessionId = randomId("sess")
      const saveId = pseudonymousSaveId(adventureKey)
      const latestTurn = save.turns[save.turns.length - 1]
      const encounterId = latestTurn?.encounterId ?? save.adventure.currentEncounterId ?? "opening"
      const isCombat = latestTurn?.mode === "combat"

      const tracker: ActiveSessionTracker = {
        sessionId,
        saveId,
        adventureKey,
        adventureId: save.adventure.planId,
        settingId: save.adventure.settingId || "realm-of-myr",
        mode,
        provider: save.provider,
        model: save.model,
        startedAt: now,
        lastTurnCount: save.turns.length,
        lastBeatCount: latestTurn?.story?.length ?? 0,
        currentEncounterId: encounterId,
        currentEncounterEnteredAt: now,
        currentEncounterRounds: latestTurn ? 1 : 0,
        currentEncounterCombatRounds: isCombat ? 1 : 0,
        inCombat: isCombat,
        combatStartTurn: latestTurn?.order ?? 1,
        encountersVisited: new Set([encounterId]),
        seq: 0,
        ended: false,
        errorMarkers: [],
        roundLatencies: new Map(),
        latestSave: save,
      }
      sessionRef.current = tracker
      setActiveSessionId(sessionId)
      setDiagnosticSceneContext({
        adventureId: tracker.adventureId,
        encounterId,
        turnOrder: latestTurn?.order,
        graphicsTier: settings.graphicsTier,
        playbackSpeed: settings.playbackSpeed,
        provider: save.provider,
        model: save.model,
        sessionId,
      })

      if (prefsRef.current.statsAndDiagnostics) {
        enqueue(
          "session_started",
          {
            launchKind,
            saveId,
            adventureId: tracker.adventureId,
            settingId: tracker.settingId,
            ...(save.difficulty ? { difficulty: save.difficulty } : {}),
            mode,
            provider: save.provider,
            ...(save.model ? { model: save.model } : {}),
            party: extractPartyMeta(save),
            settings,
          },
          now
        )
        enqueue(
          "encounter_entered",
          {
            encounterId,
            ...(latestTurn?.title ? { encounterTitle: latestTurn.title } : {}),
            turnOrder: latestTurn?.order ?? 1,
            isCombat,
          },
          now + 1
        )
        pushToRuntime({ flush: true })
      }
      startSceneStats(encounterId, { loaded: (data) => enqueue("scene_loaded", data), played: (data) => enqueue("scene_played", data) })
    },
    [endSession, enqueue, pushToRuntime]
  )

  const trackSaveChange = useCallback<PlaytestingHook["trackSaveChange"]>(
    (save, telemetryCalls) => {
      const active = sessionRef.current
      if (!active || active.ended) return
      active.latestSave = save
      const now = Date.now()
      const latestTurn = save.turns[save.turns.length - 1]
      const currentOrder = latestTurn?.order ?? save.turns.length

      if (telemetryCalls?.length) {
        for (const call of telemetryCalls) {
          if (call.model) active.model = call.model
          if (call.effort) active.effort = call.effort
          active.roundLatencies.set(currentOrder, { ms: call.latencyMs, model: call.model, effort: call.effort })
          enqueue(
            "gm_call",
            {
              commandKind: call.commandKind,
              provider: call.provider,
              ...(call.model ? { model: call.model } : {}),
              ...(call.effort ? { effort: call.effort } : {}),
              latencyMs: call.latencyMs,
              ok: call.ok,
              retries: call.retries,
              schemaRetries: call.schemaRetries,
              timedOut: call.timedOut,
              ...(call.errorCode ? { errorCode: call.errorCode } : {}),
              encounterId: latestTurn?.encounterId,
              turnOrder: currentOrder,
            },
            now
          )
          if (!call.ok) {
            recordDiagnostic({
              category: "gm_provider",
              code: call.errorCode ?? "GM_PROVIDER_ERROR",
              severity: call.timedOut ? "error" : "warning",
              source: "runtime.gm",
              message: `${call.provider} ${call.commandKind} failed (${call.errorCode ?? "error"}) after ${call.latencyMs}ms`,
              encounterId: latestTurn?.encounterId,
              turnOrder: currentOrder,
              context: {
                provider: call.provider,
                ...(call.model ? { model: call.model } : {}),
                timedOut: call.timedOut,
                retries: call.retries,
              },
            })
          }
        }
      }

      if (latestTurn) {
        setDiagnosticSceneContext({
          adventureId: save.adventure.planId,
          encounterId: latestTurn.encounterId,
          turnOrder: latestTurn.order,
          provider: save.provider,
          model: active.model ?? save.model,
        })

        // Record new roll beats as structured check_resolved events.
        const sameTurn = save.turns.length === active.lastTurnCount
        const prevBeats = sameTurn ? active.lastBeatCount : 0
        const newBeats = (latestTurn.story ?? []).slice(prevBeats)
        for (const beat of newBeats) {
          if (beat.kind === "roll") {
            enqueue(
              "check_resolved",
              {
                turnOrder: latestTurn.order,
                encounterId: latestTurn.encounterId,
                checkKind: classifyCheckKind(beat),
                success: beat.success,
                ...(beat.attack?.critical ? { critical: true } : {}),
                dc: beat.dc,
              },
              now
            )
          }
        }

        const isCombatNow = latestTurn.mode === "combat"
        if (!sameTurn) {
          active.currentEncounterRounds++
          if (isCombatNow) active.currentEncounterCombatRounds++
        }

        if (latestTurn.encounterId !== active.currentEncounterId) {
          const prevEnc = active.currentEncounterId
          const prevDur = Math.max(0, now - active.currentEncounterEnteredAt)
          if (active.inCombat) {
            enqueue("combat_ended", {
              encounterId: prevEnc,
              turnOrder: latestTurn.order,
              rounds: Math.max(1, latestTurn.order - active.combatStartTurn),
            })
            active.inCombat = false
          }
          enqueue("encounter_exited", {
            encounterId: prevEnc,
            durationMs: prevDur,
            roundsInEncounter: active.currentEncounterRounds,
            combatRoundsInEncounter: active.currentEncounterCombatRounds,
          })
          enqueue("encounter_entered", {
            encounterId: latestTurn.encounterId,
            ...(latestTurn.title ? { encounterTitle: latestTurn.title } : {}),
            turnOrder: latestTurn.order,
            isCombat: isCombatNow,
            previousEncounterId: prevEnc,
            previousDurationMs: prevDur,
          })
          active.currentEncounterId = latestTurn.encounterId
          active.currentEncounterEnteredAt = now
          active.currentEncounterRounds = 1
          active.currentEncounterCombatRounds = isCombatNow ? 1 : 0
          active.encountersVisited.add(latestTurn.encounterId)
          if (isCombatNow) {
            active.inCombat = true
            active.combatStartTurn = latestTurn.order
            enqueue("combat_started", { encounterId: latestTurn.encounterId, turnOrder: latestTurn.order })
          }
          const snapshot = buildCurrentTranscript("active")
          pushToRuntime({ flush: true, transcript: snapshot })
        } else if (isCombatNow && !active.inCombat) {
          active.inCombat = true
          active.combatStartTurn = latestTurn.order
          enqueue("combat_started", { encounterId: latestTurn.encounterId, turnOrder: latestTurn.order })
        } else if (!isCombatNow && active.inCombat) {
          active.inCombat = false
          enqueue("combat_ended", {
            encounterId: latestTurn.encounterId,
            turnOrder: latestTurn.order,
            rounds: Math.max(1, latestTurn.order - active.combatStartTurn),
          })
        }

        active.lastTurnCount = save.turns.length
        active.lastBeatCount = latestTurn.story?.length ?? 0
      }

      if (save.adventure.status === "completed") {
        endSession("adventure_completed")
      }
    },
    [buildCurrentTranscript, endSession, enqueue, pushToRuntime]
  )

  const trackAction = useCallback<PlaytestingHook["trackAction"]>(
    (args) => {
      enqueue("action_submitted", {
        turnOrder: args.turnOrder,
        ...(args.encounterId ? { encounterId: args.encounterId } : {}),
        actionKind: args.actionKind,
        ...(args.inputSource ? { inputSource: args.inputSource } : {}),
        isCombat: args.isCombat,
      })
    },
    [enqueue]
  )

  const trackSettingsChange = useCallback<PlaytestingHook["trackSettingsChange"]>(
    (args) => {
      setDiagnosticSceneContext({
        ...(args.graphicsTier ? { graphicsTier: args.graphicsTier } : {}),
        ...(args.playbackSpeed ? { playbackSpeed: args.playbackSpeed } : {}),
        ...(args.provider ? { provider: args.provider } : {}),
        ...(args.model ? { model: args.model } : {}),
      })
      const active = sessionRef.current
      if (active) {
        if (args.provider) active.provider = args.provider
        if (args.model) active.model = args.model
        if (args.effort) active.effort = args.effort
      }
      enqueue("session_settings_changed", {
        ...args,
        ...(active ? { activeDurationMs: Math.max(0, Date.now() - active.startedAt) } : {}),
      })
    },
    [enqueue]
  )

  const trackFeedbackLinked = useCallback<PlaytestingHook["trackFeedbackLinked"]>(
    (args) => {
      enqueue("feedback_linked", args)
      pushToRuntime({ flush: true })
    },
    [enqueue, pushToRuntime]
  )

  const updatePreferences = useCallback<PlaytestingHook["updatePreferences"]>(async (next) => {
    setSavingPrefs(true)
    setDeleteMessage(null)
    try {
      if (!next.statsAndDiagnostics) {
        pendingEventsRef.current = []
        bootDiagnosticsRef.current = []
        pendingLaunchRef.current = null
        appDiagSessionIdRef.current = null
        appDiagSeqRef.current = 0
      }
      const res = await playtesting({
        kind: "playtestingSetPrefs",
        statsAndDiagnostics: next.statsAndDiagnostics,
        transcripts: next.transcripts,
        ...(next.markPrompted ? { promptedVersion: PLAYTESTING_PROMPT_VERSION } : {}),
      })
      if (res && "preferences" in res) {
        applyState(res)
        if (res.preferences.statsAndDiagnostics && pendingLaunchRef.current && !launchSentRef.current) {
          emitAppLaunch(pendingLaunchRef.current)
        }
      }
    } finally {
      setSavingPrefs(false)
    }
  }, [applyState, emitAppLaunch])

  const flushNow = useCallback(async () => {
    setFlushing(true)
    try {
      pushToRuntime({ flush: true })
      const res = await playtesting({
        kind: "playtestingFlush",
        ...(gpuRef.current ? { gpuRenderer: gpuRef.current } : {}),
        force: true,
      })
      if (res && "queue" in res) setQueue(res.queue)
    } finally {
      setFlushing(false)
    }
  }, [pushToRuntime])

  const deleteSharedData = useCallback(async () => {
    setDeleting(true)
    setDeleteMessage(null)
    try {
      pendingEventsRef.current = []
      bootDiagnosticsRef.current = []
      pendingLaunchRef.current = null
      launchSentRef.current = false
      appDiagSessionIdRef.current = null
      appDiagSeqRef.current = 0
      const res = await playtesting({ kind: "playtestingDeleteData", disableConsent: true })
      if (res && "state" in res) {
        applyState(res.state)
        if (res.ok) {
          const msg = `Deleted ${res.deletedSessions ?? 0} sessions and ${res.deletedTranscripts ?? 0} transcripts. Sharing is now off.`
          setDeleteMessage(msg)
          return { ok: true, message: msg }
        }
        const err = res.error ?? "Could not delete shared data."
        setDeleteMessage(err)
        return { ok: false, message: err }
      }
      const fallback = "Could not delete shared data."
      setDeleteMessage(fallback)
      return { ok: false, message: fallback }
    } finally {
      setDeleting(false)
    }
  }, [applyState])

  return {
    ready,
    preferences,
    needsPrompt: ready && preferences.promptedVersion < PLAYTESTING_PROMPT_VERSION,
    installationId,
    env,
    queue,
    activeSessionId,
    savingPrefs,
    flushing,
    deleting,
    deleteMessage,
    updatePreferences,
    flushNow,
    deleteSharedData,
    beginSession,
    trackSaveChange,
    trackAction,
    trackSettingsChange,
    trackFeedbackLinked,
    trackAppLaunch: emitAppLaunch,
    endSession,
  }
}
