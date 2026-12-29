import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import test from "node:test"
import {
  dailyGlobalBucket,
  extractClientIp,
  extractInstallSecret,
  hashInstallationSecret,
  hourlyIpBucket,
  isPlaytestingIngestEnabled,
  summarizePlaytestEvent,
} from "./auth"
import { computePlaytestMetrics, type PlaytestErrorRow, type PlaytestSessionRow } from "./metrics"
import { isAllowedPlaytestingKey, transcriptObjectKey } from "./s3"
import { buildSyntheticPlaytestingBundles } from "./synthetic"

function bundlesToRows() {
  const bundles = buildSyntheticPlaytestingBundles(1_760_500_000_000)
  const sessions: PlaytestSessionRow[] = []
  const errors: PlaytestErrorRow[] = []

  for (const b of bundles) {
    const start = b.events.find((e) => e.type === "session_started")
    const end = b.events.find((e) => e.type === "session_ended")
    assert.ok(start && start.type === "session_started")
    const sid = start.sessionId
    const encs = b.events
      .filter((e): e is Extract<typeof e, { type: "encounter_entered" }> => e.type === "encounter_entered")
      .map((e) => ({
        encounterId: e.data.encounterId,
        encounterTitle: e.data.encounterTitle,
        enteredAt: e.ts,
        durationMs: 120_000,
        rounds: 2,
        hadCombat: e.data.isCombat,
        errorCount: b.events.filter((err) => err.type === "technical_error" && err.data.encounterId === e.data.encounterId).length,
      }))

    const gmEvents = b.events.filter((e): e is Extract<typeof e, { type: "gm_call" }> => e.type === "gm_call")
    const errEvents = b.events.filter((e): e is Extract<typeof e, { type: "technical_error" }> => e.type === "technical_error")
    const actions = b.events.filter((e): e is Extract<typeof e, { type: "action_submitted" }> => e.type === "action_submitted")

    const loads = b.events.filter((e): e is Extract<typeof e, { type: "scene_loaded" }> => e.type === "scene_loaded")
    const plays = b.events.filter((e): e is Extract<typeof e, { type: "scene_played" }> => e.type === "scene_played")

    for (const err of errEvents) {
      errors.push({
        eventId: err.eventId,
        sessionId: sid,
        installationId: b.installationId,
        isSynthetic: true,
        ts: err.ts,
        category: err.data.category,
        code: err.data.code,
        severity: err.data.severity,
        fingerprint: err.data.fingerprint,
        message: err.data.message,
        source: err.data.source,
        adventureId: start.data.adventureId,
        encounterId: err.data.encounterId,
        turnOrder: err.data.turnOrder,
        assetPath: err.data.assetPath,
        appVersion: b.env.appVersion,
        os: b.env.os,
        arch: b.env.arch,
        provider: start.data.provider,
        model: start.data.model,
        graphicsTier: err.data.graphicsTier,
        recoverable: err.data.recoverable,
      })
    }

    sessions.push({
      sessionId: sid,
      installationId: b.installationId,
      saveId: start.data.saveId,
      isSynthetic: true,
      launchKind: start.data.launchKind,
      mode: start.data.mode,
      adventureId: start.data.adventureId,
      settingId: start.data.settingId,
      difficulty: start.data.difficulty,
      status: end && end.type === "session_ended" ? end.data.outcome : "active",
      endReason: end && end.type === "session_ended" ? end.data.reason : undefined,
      appVersion: b.env.appVersion,
      os: b.env.os,
      osVersion: b.env.osVersion,
      arch: b.env.arch,
      gpuRenderer: b.env.gpuRenderer,
      provider: start.data.provider,
      model: start.data.model,
      effort: start.data.effort,
      playbackSpeed: start.data.settings.playbackSpeed,
      graphicsTier: start.data.settings.graphicsTier,
      stageMotion: start.data.settings.stageMotion,
      party: start.data.party,
      startedAt: start.ts,
      lastEventAt: b.events[b.events.length - 1]!.ts,
      endedAt: end?.ts,
      durationMs: end && end.type === "session_ended" ? end.data.durationMs : 60_000,
      rounds: end && end.type === "session_ended" ? (end.data.rounds ?? 1) : 1,
      actionsCount: actions.length,
      suggestedActions: actions.filter((a) => a.data.inputSource === "suggested").length,
      editedSuggestions: actions.filter((a) => a.data.inputSource === "edited_suggestion").length,
      customActions: actions.filter((a) => a.data.inputSource === "custom").length,
      hotspotActions: actions.filter((a) => a.data.inputSource === "hotspot").length,
      checksCount: b.events.filter((e) => e.type === "check_resolved").length,
      checksPassed: b.events.filter((e) => e.type === "check_resolved" && e.data.success).length,
      combatEncounters: encs.filter((e) => e.hadCombat).length,
      encounters: encs,
      gmCalls: gmEvents.length,
      gmFailures: gmEvents.filter((g) => !g.data.ok).length,
      gmRetries: gmEvents.reduce((sum, g) => sum + g.data.retries, 0),
      gmSchemaRetries: gmEvents.reduce((sum, g) => sum + g.data.schemaRetries, 0),
      gmTimeouts: gmEvents.filter((g) => g.data.timedOut).length,
      gmTotalLatencyMs: gmEvents.reduce((sum, g) => sum + g.data.latencyMs, 0),
      gmLatencySample: gmEvents.map((g) => g.data.latencyMs),
      ...(loads.length || plays.length
        ? {
            scenes: {
              loads: loads.length,
              waitSample: loads.map((l) => l.data.waitMs),
              longestLoadFreezeMs: Math.max(0, ...loads.map((l) => l.data.longestFreezeMs)),
              seconds: plays.reduce((sum, p) => sum + p.data.seconds, 0),
              frames: plays.reduce((sum, p) => sum + Math.round(p.data.seconds * p.data.fps), 0),
              freezes: plays.reduce((sum, p) => sum + p.data.freezes, 0),
              longestFreezeMs: Math.max(0, ...plays.map((p) => p.data.longestFreezeMs)),
            },
          }
        : {}),
      errorCount: errEvents.length,
      fatalErrorCount: errEvents.filter((e) => e.data.severity === "fatal").length,
      errorCategories: [...new Set(errEvents.map((e) => e.data.category))],
      hasStats: true,
      hasTranscript: Boolean(b.transcript),
      linkedFeedbackIds: [],
    })
  }
  return { sessions, errors }
}

test("metrics aggregation accurately computes installations, resumes, drop-off, GM latency, and grouped error fingerprints", () => {
  const { sessions, errors } = bundlesToRows()
  const metrics = computePlaytestMetrics(sessions, errors)

  assert.equal(metrics.kpis.totalSessions, 7)
  assert.equal(metrics.kpis.uniqueInstallations, 6)
  assert.equal(metrics.kpis.returningInstallations, 1) // syn_inst_win_04 started then resumed
  assert.equal(metrics.kpis.startedSessions, 6)
  assert.equal(metrics.kpis.resumedSessions, 1)
  assert.equal(metrics.kpis.completedSessions, 4)
  assert.equal(metrics.kpis.interruptedSessions, 3)
  assert.equal(metrics.kpis.transcriptSessions, 2)
  assert.equal(metrics.kpis.gmTimeouts, 1)

  // KTX2 incomplete textures occurred across 2 separate installations in Covert Cargo -> grouped together!
  const ktxGroup = metrics.topFailures.find((f) => f.code === "KTX2_INCOMPLETE_TEXTURES")
  assert.ok(ktxGroup)
  assert.equal(ktxGroup.count, 2)
  assert.equal(ktxGroup.uniqueInstallations, 2)
  assert.equal(ktxGroup.affectedSessions, 2)

  // Only sessions that sent how their scenes ran are listed by computer
  assert.equal(metrics.byComputer.length, 1)
  assert.deepEqual({ ...metrics.byComputer[0], computer: undefined, platform: undefined }, { computer: undefined, platform: undefined, sessions: 1, medianWaitMs: 7400, fps: 48, freezesPerHour: 48, longestFreezeMs: 1180 })

  // Filtering by adventure narrows encounter funnel and sessions accurately
  const covert = computePlaytestMetrics(sessions, errors, { adventure: "covert-cargo" })
  assert.equal(covert.kpis.totalSessions, 3)
  assert.equal(covert.funnelAdventureId, "covert-cargo")
  assert.equal(covert.encounterFunnel[0]?.encounterId, "mordava-river-pier")
  assert.equal(covert.encounterFunnel[0]?.sessionsReached, 3)
  assert.equal(covert.encounterFunnel[1]?.encounterId, "barge-hold")
  assert.equal(covert.encounterFunnel[1]?.sessionsReached, 2)
  assert.equal(covert.encounterFunnel[1]?.dropOffPct, 33)

  // Filtering by fingerprint isolates only matching sessions
  const onlyKtx = computePlaytestMetrics(sessions, errors, { fingerprint: ktxGroup.fingerprint })
  assert.equal(onlyKtx.kpis.totalSessions, 2)
})

test("auth helpers, S3 key guards, and production collection feature flag enforce boundaries", () => {
  const secretHash = hashInstallationSecret("0123456789abcdef0123456789abcdef")
  assert.equal(secretHash.length, 64)

  const missingReq = new Request("http://localhost:3000/api/playtesting/events", { method: "POST" })
  assert.equal(extractInstallSecret(missingReq), null)

  const shortReq = new Request("http://localhost:3000/api/playtesting/events", {
    method: "POST",
    headers: { "x-d20-install-secret": "short" },
  })
  assert.equal(extractInstallSecret(shortReq), null)

  const validReq = new Request("http://localhost:3000/api/playtesting/events", {
    method: "POST",
    headers: { "x-d20-install-secret": "0123456789abcdef0123456789abcdef" },
  })
  assert.equal(extractInstallSecret(validReq), "0123456789abcdef0123456789abcdef")

  // S3 key path safety
  const realKey = transcriptObjectKey("inst_abc", "sess_123", false)
  const synKey = transcriptObjectKey("inst_abc", "sess_123", true)
  assert.ok(realKey.startsWith("playtesting/transcripts/"))
  assert.ok(synKey.startsWith("playtesting/synthetic/"))
  assert.equal(isAllowedPlaytestingKey(realKey), true)
  assert.equal(isAllowedPlaytestingKey(synKey), true)
  assert.equal(isAllowedPlaytestingKey("feedback/records/foo.json"), false)
  assert.equal(isAllowedPlaytestingKey("../secrets.json"), false)

  // Production collection flag stays off by default in production
  const prevEnv = process.env.NODE_ENV
  const prevFlag = process.env.PLAYTESTING_INGEST_ENABLED
  try {
    delete process.env.PLAYTESTING_INGEST_ENABLED
    ;(process.env as Record<string, string | undefined>).NODE_ENV = "production"
    assert.equal(isPlaytestingIngestEnabled(), false)
    process.env.PLAYTESTING_INGEST_ENABLED = "1"
    assert.equal(isPlaytestingIngestEnabled(), true)
    process.env.PLAYTESTING_INGEST_ENABLED = "0"
    ;(process.env as Record<string, string | undefined>).NODE_ENV = "development"
    assert.equal(isPlaytestingIngestEnabled(), false)
  } finally {
    ;(process.env as Record<string, string | undefined>).NODE_ENV = prevEnv
    if (prevFlag === undefined) delete process.env.PLAYTESTING_INGEST_ENABLED
    else process.env.PLAYTESTING_INGEST_ENABLED = prevFlag
  }

  // Event summary formatting
  const bundles = buildSyntheticPlaytestingBundles()
  const summary = summarizePlaytestEvent(bundles[0]!.events[2]!)
  assert.ok(summary.includes("wasm_init"))
  assert.ok(summary.includes("WASM_CSP_BLOCKED"))
})

test("app-level diag_* diagnostic captures surface in error rollups without inflating gameplay session KPIs", () => {
  const { sessions, errors } = bundlesToRows()
  const ts = 1_760_500_000_000
  const diagSession: PlaytestSessionRow = {
    sessionId: "diag_title_screen_01",
    installationId: "inst_title_crash",
    saveId: "diag_title_screen_01",
    isSynthetic: true,
    launchKind: "start",
    mode: "solo",
    adventureId: "unknown",
    settingId: "realm-of-myr",
    status: "active",
    appVersion: "0.1.8",
    os: "win32",
    arch: "x64",
    provider: "unknown",
    party: [],
    startedAt: ts,
    lastEventAt: ts,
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
    errorCount: 1,
    fatalErrorCount: 0,
    errorCategories: ["wasm_init"],
    hasStats: true,
    hasTranscript: false,
    linkedFeedbackIds: [],
  }
  const diagError: PlaytestErrorRow = {
    eventId: "ev_title_wasm_01",
    sessionId: "diag_title_screen_01",
    installationId: "inst_title_crash",
    isSynthetic: true,
    ts,
    category: "wasm_init",
    code: "WASM_CSP_BLOCKED",
    severity: "error",
    fingerprint: "wasm_init:title_csp_blocked",
    message: "WebAssembly.instantiate blocked on Title Screen",
    source: "stage.gltf.meshopt",
    appVersion: "0.1.8",
    os: "win32",
    arch: "x64",
    recoverable: true,
  }

  const metrics = computePlaytestMetrics([...sessions, diagSession], [...errors, diagError])
  // Gameplay KPIs remain untouched
  assert.equal(metrics.kpis.totalSessions, 7)
  assert.equal(metrics.kpis.startedSessions, 6)
  assert.equal(metrics.kpis.activeSessions, 0)
  assert.equal(metrics.byAdventure.some((a) => a.adventureId === "unknown"), false)
  assert.equal(metrics.byProviderModel.some((p) => p.provider === "unknown"), false)
  assert.equal(metrics.sessions.some((s) => s.sessionId === "diag_title_screen_01"), false)

  // Title-screen WASM error surfaces in topFailures and platform breakdown
  const failure = metrics.topFailures.find((f) => f.fingerprint === "wasm_init:title_csp_blocked")
  assert.ok(failure)
  assert.equal(failure.count, 1)
  assert.equal(failure.latestSessionId, "diag_title_screen_01")
  const plat = metrics.byPlatformVersion.find((p) => p.appVersion === "0.1.8" && p.os === "win32")
  assert.ok(plat)
  assert.equal(plat.totalErrors, 1)
  assert.equal(plat.topCategory, "wasm_init")

  // Filtering by fingerprint or onlyErrors surfaces the diagnostic session so admins can click through
  const byFp = computePlaytestMetrics([...sessions, diagSession], [...errors, diagError], {
    fingerprint: "wasm_init:title_csp_blocked",
  })
  assert.equal(byFp.sessions.length, 1)
  assert.equal(byFp.sessions[0]?.sessionId, "diag_title_screen_01")
})

test("dev builds stay off the dashboard until asked for or picked by version", () => {
  const { sessions, errors } = bundlesToRows()
  const dev = sessions[0].sessionId
  const rows = sessions.map((s) => (s.sessionId === dev ? { ...s, appVersion: "0.1.15-dev" } : s))
  const shows = (filters = {}) => computePlaytestMetrics(rows, errors, filters).sessions.some((s) => s.sessionId === dev)
  assert.equal(shows(), false)
  assert.equal(shows({ devBuilds: true }), true)
  assert.equal(shows({ appVersion: "0.1.15-dev" }), true)
  assert.ok(computePlaytestMetrics(rows, errors).facets.appVersions.includes("0.1.15-dev"))
})

test("IP extraction resists spoofed X-Forwarded-For and transcript route authorizes before S3 writes", () => {
  const spoofedWithVercel = new Request("http://localhost:3000/api/playtesting/events", {
    method: "POST",
    headers: {
      "x-forwarded-for": "1.2.3.4, 203.0.113.9",
      "x-vercel-forwarded-for": "203.0.113.9",
    },
  })
  const cleanWithVercel = new Request("http://localhost:3000/api/playtesting/events", {
    method: "POST",
    headers: {
      "x-forwarded-for": "9.9.9.9, 203.0.113.9",
      "x-vercel-forwarded-for": "203.0.113.9",
    },
  })
  assert.equal(extractClientIp(spoofedWithVercel), "203.0.113.9")
  assert.equal(hourlyIpBucket(spoofedWithVercel, "events"), hourlyIpBucket(cleanWithVercel, "events"))

  const spoofedWithRealIp = new Request("http://localhost:3000/api/playtesting/events", {
    method: "POST",
    headers: {
      "x-forwarded-for": "1.2.3.4, 198.51.100.7",
      "x-real-ip": "198.51.100.7",
    },
  })
  assert.equal(extractClientIp(spoofedWithRealIp), "198.51.100.7")

  const xffOnly = new Request("http://localhost:3000/api/playtesting/events", {
    method: "POST",
    headers: {
      "x-forwarded-for": "1.2.3.4, 198.51.100.42",
    },
  })
  assert.equal(extractClientIp(xffOnly), "198.51.100.42")
  assert.ok(dailyGlobalBucket("delete").startsWith("global:delete:"))

  // Security ordering contract: transcript route must authorize installation/session BEFORE writing to S3
  const transcriptRoute = readFileSync(resolve(process.cwd(), "app/api/playtesting/transcript/route.ts"), "utf8")
  const authIdx = transcriptRoute.indexOf("authorizeTranscriptUpload")
  const s3Idx = transcriptRoute.indexOf("savePlaytestTranscript(")
  assert.ok(authIdx > 0 && s3Idx > 0 && authIdx < s3Idx, "authorizeTranscriptUpload must run before savePlaytestTranscript")
})

test("summarizePlaytestEvent formats app_launched with detected providers and link status", () => {
  const linked = summarizePlaytestEvent({
    eventId: "ev_launch_1",
    sessionId: "diag_launch_1",
    seq: 1,
    ts: 1_760_500_000_000,
    type: "app_launched",
    data: { detectedProviders: ["claude", "codex"], linkedAccount: true },
  })
  assert.equal(linked, "App launched (claude, codex) · linked")

  const none = summarizePlaytestEvent({
    eventId: "ev_launch_2",
    sessionId: "diag_launch_2",
    seq: 1,
    ts: 1_760_500_000_000,
    type: "app_launched",
    data: { detectedProviders: [], linkedAccount: false },
  })
  assert.equal(none, "App launched (no CLI detected)")
})
