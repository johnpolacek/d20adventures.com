import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, rmSync, statSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"
import { TELEMETRY_SCHEMA_VERSION, type PlaytestEvent, type SharedTranscriptV1 } from "@d20/gm-core/telemetry"
import { emitStageDiagnostic, onStageDiagnostic } from "@d20/stage/diagnostics"
import { playtestingCommand, type PlaytestingStateResponse } from "./playtesting"

function makeTempDir() {
  return mkdtempSync(join(tmpdir(), "d20-playtesting-test-"))
}

function sampleEvent(eventId: string, sessionId = "sess_desktop_01", seq = 1): PlaytestEvent {
  return {
    eventId,
    sessionId,
    seq,
    ts: 1_760_000_000_000 + seq * 1000,
    type: "session_started",
    data: {
      launchKind: "start",
      saveId: "save_desktop_01",
      adventureId: "covert-cargo",
      settingId: "realm-of-myr",
      mode: "solo",
      provider: "claude",
      model: "claude-sonnet-4-5",
      party: [{ premadeId: "garlan", isPremade: true, className: "fighter", level: 2, aiControlled: false }],
      settings: { playbackSpeed: "Relaxed", graphicsTier: "balanced", stageMotion: true },
    },
  }
}

function sampleTranscript(installationId: string): SharedTranscriptV1 {
  return {
    schemaVersion: TELEMETRY_SCHEMA_VERSION,
    sessionId: "sess_desktop_01",
    installationId,
    saveId: "save_desktop_01",
    capturedAt: 1_760_000_050_000,
    mode: "solo",
    appVersion: "0.1.7",
    adventureId: "covert-cargo",
    settingId: "realm-of-myr",
    adventureTitle: "Covert Cargo",
    provider: "claude",
    ended: true,
    outcome: "completed",
    characters: [{ id: "garlan", name: "Garlan", type: "pc", level: 2 }],
    rounds: [
      {
        order: 1,
        encounterId: "mordava-river-pier",
        story: [{ kind: "narration", by: { step: "intro" }, text: "Mist over the pier." }],
      },
    ],
  }
}

test("the app in development reports its version as a dev build", async () => {
  const dir = makeTempDir()
  const before = process.env.D20_DEV_BUILD
  const version = async () =>
    ((await playtestingCommand({ kind: "playtestingState", currentVersion: "0.1.7" }, { dataDir: dir, site: "http://localhost:3000" })) as PlaytestingStateResponse).env.appVersion
  try {
    delete process.env.D20_DEV_BUILD
    assert.equal(await version(), "0.1.7")
    process.env.D20_DEV_BUILD = "1"
    assert.equal(await version(), "0.1.7-dev")
  } finally {
    if (before === undefined) delete process.env.D20_DEV_BUILD
    else process.env.D20_DEV_BUILD = before
    rmSync(dir, { recursive: true, force: true })
  }
})

test("disabling participation prevents any queuing or network transmission and hides local secret", async () => {
  const dir = makeTempDir()
  try {
    let fetchCalls = 0
    const fakeFetch: typeof fetch = async () => {
      fetchCalls++
      return new Response(JSON.stringify({ ok: true }), { status: 200 })
    }

    const state = (await playtestingCommand(
      { kind: "playtestingState", currentVersion: "0.1.7" },
      { dataDir: dir, site: "http://localhost:3000", fetchImpl: fakeFetch }
    )) as PlaytestingStateResponse

    assert.equal(state.preferences.statsAndDiagnostics, false)
    assert.equal(state.preferences.transcripts, false)
    assert.ok(state.installationId.startsWith("inst_"))
    assert.equal("installationSecret" in state, false)

    // Verify 0600 permissions on identity file on POSIX
    const mode = statSync(join(dir, "playtesting-identity.json")).mode & 0o777
    assert.equal(mode, 0o600)

    const enqueued = (await playtestingCommand(
      {
        kind: "playtestingEnqueue",
        events: [sampleEvent("ev_disabled_01")],
        transcript: sampleTranscript(state.installationId),
        flush: true,
      },
      { dataDir: dir, site: "http://localhost:3000", fetchImpl: fakeFetch }
    )) as PlaytestingStateResponse

    assert.equal(fetchCalls, 0)
    assert.equal(enqueued.queue.pendingEvents, 0)
    assert.equal(enqueued.queue.pendingTranscripts, 0)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test("offline queueing, consent withdrawal, crash recovery, and self-service deletion work end-to-end", async () => {
  const dir = makeTempDir()
  try {
    const requests: Array<{ url: string; secret: string | null; body: unknown }> = []
    let online = false
    const fakeFetch: typeof fetch = async (url, init) => {
      const headers = new Headers(init?.headers)
      const body = init?.body ? JSON.parse(String(init.body)) : null
      requests.push({ url: String(url), secret: headers.get("X-D20-Install-Secret"), body })
      if (!online) throw new Error("ECONNREFUSED")
      if (String(url).endsWith("/delete")) {
        return new Response(JSON.stringify({ ok: true, deletedSessions: 2, deletedEvents: 5, deletedErrors: 1, deletedTranscripts: 1 }), { status: 200 })
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 })
    }

    // Opt in to both channels
    const opted = (await playtestingCommand(
      { kind: "playtestingSetPrefs", statsAndDiagnostics: true, transcripts: true, promptedVersion: 1 },
      { dataDir: dir, site: "http://localhost:3000", fetchImpl: fakeFetch, now: 1_760_000_000_000 }
    )) as PlaytestingStateResponse
    const originalInstallId = opted.installationId

    // Enqueue while offline -> persists to disk, does not throw, backs off
    const queuedOffline = (await playtestingCommand(
      {
        kind: "playtestingEnqueue",
        events: [sampleEvent("ev_offline_01")],
        transcript: sampleTranscript(originalInstallId),
        activeSession: {
          sessionId: "sess_desktop_01",
          saveId: "save_desktop_01",
          adventureId: "covert-cargo",
          settingId: "realm-of-myr",
          provider: "claude",
          startedAt: 1_760_000_000_000,
          lastSeenAt: 1_760_000_040_000,
          rounds: 2,
          encountersVisited: 1,
        },
        flush: true,
      },
      { dataDir: dir, site: "http://localhost:3000", fetchImpl: fakeFetch, now: 1_760_000_040_000 }
    )) as PlaytestingStateResponse

    assert.equal(queuedOffline.queue.pendingEvents, 1)
    assert.equal(queuedOffline.queue.pendingTranscripts, 1)
    assert.ok(queuedOffline.queue.eventsRetryAt > 1_760_000_040_000)

    // Crash recovery on next boot detects stale active marker and appends session_ended (crash_recovery)
    const recovered = (await playtestingCommand(
      { kind: "playtestingState" },
      { dataDir: dir, site: "http://localhost:3000", fetchImpl: fakeFetch, now: 1_760_000_120_000 }
    )) as PlaytestingStateResponse
    assert.equal(recovered.recoveredInterruptedSession, true)
    assert.equal(recovered.queue.pendingEvents, 2)
    const saved = JSON.parse(readFileSync(join(dir, "playtesting-queue.json"), "utf8")) as { events: { type: string; ts: number }[] }
    assert.equal(saved.events.find((e) => e.type === "session_ended")?.ts, 1_760_000_040_001, "the session ends when it was last seen, not at the next start")

    // Withdraw ONLY transcript consent -> drops pending transcript, keeps stats events
    const statsOnly = (await playtestingCommand(
      { kind: "playtestingSetPrefs", statsAndDiagnostics: true, transcripts: false },
      { dataDir: dir, site: "http://localhost:3000", fetchImpl: fakeFetch, now: 1_760_000_130_000 }
    )) as PlaytestingStateResponse & { droppedEvents?: number; droppedTranscripts?: number }
    assert.equal(statsOnly.droppedEvents, 0)
    assert.equal(statsOnly.droppedTranscripts, 1)
    assert.equal(statsOnly.queue.pendingEvents, 2)
    assert.equal(statsOnly.queue.pendingTranscripts, 0)

    // Come back online and flush -> sends events with install secret header, never sends transcript
    online = true
    requests.length = 0
    const flushed = (await playtestingCommand(
      { kind: "playtestingFlush", force: true },
      { dataDir: dir, site: "http://localhost:3000", fetchImpl: fakeFetch, now: 1_760_000_200_000 }
    )) as PlaytestingStateResponse & { sentEvents?: number; sentTranscripts?: number }
    assert.equal(flushed.sentEvents, 2)
    assert.equal(flushed.sentTranscripts, 0)
    assert.equal(requests.length, 1)
    assert.equal(requests[0]!.url, "http://localhost:3000/api/playtesting/events")
    assert.ok(requests[0]!.secret && requests[0]!.secret.length >= 32)

    // Self-service deletion calls /delete with matching secret, rotates installationId, disables consent
    const identityBefore = JSON.parse(readFileSync(join(dir, "playtesting-identity.json"), "utf8")) as {
      installationId: string
      installationSecret: string
    }
    const deleted = await playtestingCommand(
      { kind: "playtestingDeleteData", disableConsent: true },
      { dataDir: dir, site: "http://localhost:3000", fetchImpl: fakeFetch, now: 1_760_000_250_000 }
    )
    assert.ok("ok" in deleted && deleted.ok === true)
    assert.equal(deleted.deletedSessions, 2)
    assert.equal(deleted.state.preferences.statsAndDiagnostics, false)
    assert.equal(deleted.state.preferences.transcripts, false)
    assert.notEqual(deleted.state.installationId, originalInstallId)
    const deleteReq = requests[requests.length - 1]!
    assert.equal(deleteReq.url, "http://localhost:3000/api/playtesting/delete")
    assert.equal(deleteReq.secret, identityBefore.installationSecret)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test("stage diagnostic listeners never throw or interrupt rendering", () => {
  const seen: string[] = []
  const offBad = onStageDiagnostic(() => {
    throw new Error("Simulated diagnostic sink crash")
  })
  const offGood = onStageDiagnostic((ev) => {
    seen.push(`${ev.category}:${ev.code}`)
  })
  try {
    assert.doesNotThrow(() => {
      emitStageDiagnostic({
        category: "wasm_init",
        code: "WASM_CSP_BLOCKED",
        severity: "error",
        source: "stage.gltf.ktx2",
        message: "WebAssembly blocked by CSP",
      })
    })
    assert.deepEqual(seen, ["wasm_init:WASM_CSP_BLOCKED"])
  } finally {
    offBad()
    offGood()
  }
})
