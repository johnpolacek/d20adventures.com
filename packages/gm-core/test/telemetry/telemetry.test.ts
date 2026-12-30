import assert from "node:assert/strict"
import test from "node:test"
import {
  PlaytestQueue,
  TELEMETRY_SCHEMA_VERSION,
  classifyTechnicalError,
  computeBackoffMs,
  errorFingerprint,
  sanitizeAssetPath,
  sanitizeContext,
  sanitizeDiagnosticEntry,
  sanitizeStack,
  sanitizeText,
  sanitizeTranscriptForRegression,
  sanitizeTranscriptForUpload,
  playtestEventSchema,
  sharedTranscriptSchema,
  transcriptToBenchEntries,
  transcriptToSampledRounds,
  type PlaytestEvent,
  type QueueTransport,
  type SharedTranscriptV1,
} from "../../src/telemetry"

function makeEvent(id: string, seq = 1, sessionId = "sess_test_0001"): PlaytestEvent {
  return {
    eventId: id,
    sessionId,
    seq,
    ts: 1_760_000_000_000 + seq * 1000,
    type: "action_submitted",
    data: {
      turnOrder: seq,
      encounterId: "mordava-river-pier",
      actionKind: "reply",
      inputSource: "suggested",
      isCombat: false,
    },
  }
}

function makeTranscript(sessionId = "sess_test_0001"): SharedTranscriptV1 {
  return {
    schemaVersion: TELEMETRY_SCHEMA_VERSION,
    sessionId,
    installationId: "inst_test_0001",
    saveId: "save_test_0001",
    capturedAt: 1_760_000_050_000,
    mode: "solo",
    appVersion: "0.1.7",
    adventureId: "covert-cargo",
    settingId: "realm-of-myr",
    adventureTitle: "Covert Cargo",
    provider: "claude",
    model: "claude-sonnet-4-5",
    effort: "medium",
    ended: true,
    outcome: "completed",
    characters: [
      { id: "garlan", name: "Alice Hero", type: "pc", className: "fighter", level: 2 },
      { id: "thalbern", name: "Captain Thalbern", type: "npc" },
    ],
    rounds: [
      {
        order: 1,
        encounterId: "mordava-river-pier",
        encounterTitle: "Mordava River Pier",
        mode: "exploration",
        gmLatencyMs: 2400,
        story: [
          { kind: "narration", by: { step: "intro" }, text: "Fog curls across the pier." },
          { kind: "reply", by: { step: "reply", character: "garlan" }, character: "garlan", text: "Alice Hero checks the crate." },
          {
            kind: "line",
            by: { step: "npc", character: "thalbern" },
            speaker: "thalbern",
            to: "garlan",
            text: "Whispered secret",
            private: true,
          },
          {
            kind: "line",
            by: { step: "npc", character: "thalbern" },
            speaker: "thalbern",
            to: "garlan",
            text: "Stand back from the strongbox, Alice Hero!",
          },
        ],
      },
      {
        order: 2,
        encounterId: "mordava-river-pier",
        encounterTitle: "Mordava River Pier",
        mode: "exploration",
        story: [
          {
            kind: "roll",
            by: { step: "roll", character: "garlan" },
            character: "garlan",
            name: "Alice Hero",
            check: "Investigation",
            natural: 16,
            modifier: 1,
            total: 17,
            dc: 12,
            success: true,
          },
        ],
        transition: { fromEncounterId: "mordava-river-pier", toEncounterId: "barge-hold" },
      },
      {
        order: 3,
        encounterId: "barge-hold",
        encounterTitle: "The Barge Hold",
        mode: "combat",
        story: [
          { kind: "narration", by: { step: "intro" }, text: "Steel flashes below deck." },
        ],
      },
    ],
    errorMarkers: [
      {
        ts: 1_760_000_005_000,
        roundOrder: 1,
        encounterId: "mordava-river-pier",
        category: "wasm_init",
        code: "WASM_CSP_BLOCKED",
        message: "WebAssembly blocked by CSP",
      },
    ],
  }
}

test("consent defaults to disabled and strictly separates stats and transcript channels", async () => {
  const queue = new PlaytestQueue()
  assert.deepEqual(queue.getConsent(), { statsAndDiagnostics: false, transcripts: false })
  assert.equal(queue.enqueueEvent(makeEvent("ev_00000001")), false)
  assert.equal(queue.enqueueTranscript(makeTranscript()), false)
  assert.equal(queue.status().pendingEvents, 0)
  assert.equal(queue.status().pendingTranscripts, 0)

  // Enable only stats: accepts events, rejects transcripts
  queue.setConsent({ statsAndDiagnostics: true, transcripts: false })
  assert.equal(queue.enqueueEvent(makeEvent("ev_00000001")), true)
  assert.equal(queue.enqueueTranscript(makeTranscript()), false)
  assert.equal(queue.status().pendingEvents, 1)
  assert.equal(queue.status().pendingTranscripts, 0)

  // Enable both, queue transcript, then revoke only stats -> events dropped, transcript kept
  queue.setConsent({ statsAndDiagnostics: true, transcripts: true })
  assert.equal(queue.enqueueTranscript(makeTranscript()), true)
  assert.equal(queue.status().pendingTranscripts, 1)

  const dropStats = queue.setConsent({ statsAndDiagnostics: false, transcripts: true })
  assert.equal(dropStats.droppedEvents, 1)
  assert.equal(dropStats.droppedTranscripts, 0)
  assert.equal(queue.status().pendingEvents, 0)
  assert.equal(queue.status().pendingTranscripts, 1)

  // Revoke transcripts -> transcript dropped immediately
  const dropTranscripts = queue.setConsent({ statsAndDiagnostics: false, transcripts: false })
  assert.equal(dropTranscripts.droppedTranscripts, 1)
  assert.equal(queue.status().pendingTranscripts, 0)
})

test("sanitization strips secrets, tokens, emails, private paths, and forbidden context keys", () => {
  const dirty =
    "Failed calling Bearer eyJhbGciOiJIUzI1NiJ9.abcdef with sk-ant-api03-secretvalue12345 and OPENAI_API_KEY=sk-proj-9876543210abcdef at /Users/john/Documents/save.sqlite and C:\\Users\\john\\Desktop\\file.json for user@example.com?token=abc123&x=1"
  const clean = sanitizeText(dirty, 500)
  assert.ok(!clean.includes("eyJhbGciOiJIUzI1NiJ9"))
  assert.ok(!clean.includes("sk-ant-api03"))
  assert.ok(!clean.includes("sk-proj-9876543210"))
  assert.ok(!clean.includes("/Users/john"))
  assert.ok(!clean.includes("C:\\Users\\john"))
  assert.ok(!clean.includes("user@example.com"))
  assert.ok(!clean.includes("token=abc123"))

  const stack = sanitizeStack("Error at http://127.0.0.1:54321/stage/basis.js\n  at file:///Users/alice/app/gltf.ts:44")
  assert.ok(stack && !stack.includes("54321") && !stack.includes("/Users/alice"))

  const asset = sanitizeAssetPath("http://127.0.0.1:51234/asset-library/props/strongbox/lod0.ktx2.glb?token=secret")
  assert.equal(asset, "asset-library/props/strongbox/lod0.ktx2.glb")

  const ctx = sanitizeContext({
    apiKey: "sk-123456789012345",
    authorization: "Bearer secret",
    rawRequest: "prompt text",
    adventure: "covert-cargo",
    retries: 2,
    recoverable: true,
    note: "Loaded from /Users/john/d20/cache.glb",
  })
  assert.deepEqual(ctx, {
    adventure: "covert-cargo",
    retries: 2,
    recoverable: true,
    note: "Loaded from [REDACTED_PATH]/cache.glb",
  })
})

test("technical error classification and fingerprinting group Covert Cargo WASM/KTX2/WebGL failures consistently", () => {
  const wasm = classifyTechnicalError({
    message: "WebAssembly.instantiate blocked by Content Security Policy",
    source: "stage.gltf.ktx2",
    assetPath: "stage/basis/basis_transcoder.wasm",
  })
  assert.equal(wasm.category, "wasm_init")
  assert.equal(wasm.code, "KTX2_WASM_INIT_FAILED")

  const ktx = classifyTechnicalError({
    message: "Incomplete KTX2 textures for asset-library/props/strongbox/lod0.glb",
    source: "stage.gltf.ktx2",
    assetPath: "asset-library/props/strongbox/lod0.ktx2.glb",
  })
  assert.equal(ktx.category, "ktx2_decode")
  assert.equal(ktx.code, "KTX2_INCOMPLETE_TEXTURES")

  const webgl = classifyTechnicalError({
    message: "WebGL context lost",
    source: "stage.webgl",
  })
  assert.equal(webgl.category, "webgl_context_loss")
  assert.equal(webgl.code, "WEBGL_CONTEXT_LOST")

  const fp1 = errorFingerprint({
    category: "wasm_init",
    code: "WASM_CSP_BLOCKED",
    source: "stage.gltf",
    message: "Failed at offset 1024 address 0xdeadbeef",
  })
  const fp2 = errorFingerprint({
    category: "wasm_init",
    code: "WASM_CSP_BLOCKED",
    source: "stage.gltf",
    message: "Failed at offset 4096 address 0xcafebabe",
  })
  assert.equal(fp1, fp2)

  const diag = sanitizeDiagnosticEntry({
    id: "diag_1",
    ts: 1_760_000_000_000,
    source: "stage.gltf",
    message: "WebAssembly failed for /Users/secret/app.wasm with sk-ant-secretkey12345678",
    assetPath: "http://127.0.0.1:4444/stage/basis/basis_transcoder.wasm?key=abc",
  })
  assert.equal(diag.category, "wasm_init")
  assert.equal(diag.assetPath, "stage/basis/basis_transcoder.wasm")
  assert.ok(!diag.message.includes("/Users/secret"))
  assert.ok(!diag.message.includes("sk-ant-secretkey"))
})

test("queue deduplicates, bounds capacity, retries with exponential backoff, and recovers from offline", async () => {
  const queue = new PlaytestQueue({
    consent: { statsAndDiagnostics: true, transcripts: true },
    maxEvents: 3,
    maxTranscripts: 2,
    batchSize: 2,
    baseBackoffMs: 1000,
    maxBackoffMs: 8000,
  })

  // Deduplication + maxEvents cap
  assert.equal(queue.enqueueEvent(makeEvent("ev_00000001", 1)), true)
  assert.equal(queue.enqueueEvent(makeEvent("ev_00000001", 1)), false)
  assert.equal(queue.enqueueEvent(makeEvent("ev_00000002", 2)), true)
  assert.equal(queue.enqueueEvent(makeEvent("ev_00000003", 3)), true)
  assert.equal(queue.enqueueEvent(makeEvent("ev_00000004", 4)), true)
  assert.equal(queue.status().pendingEvents, 3)
  assert.deepEqual(
    queue.snapshot().events.map((e) => e.eventId),
    ["ev_00000002", "ev_00000003", "ev_00000004"]
  )

  // Offline / transient failure triggers backoff and keeps items queued
  let calls = 0
  const offlineTransport: QueueTransport = {
    sendEvents: async () => {
      calls++
      return { ok: false, retryable: true, status: 503, error: "Offline" }
    },
    sendTranscript: async () => ({ ok: false, retryable: true, error: "Offline" }),
  }

  const t0 = 1_760_000_000_000
  const r1 = await queue.flush(offlineTransport, { now: t0 })
  assert.equal(r1.sentEvents, 0)
  assert.equal(calls, 1)
  assert.equal(queue.status().pendingEvents, 3)
  assert.equal(queue.status().eventsRetryAt, t0 + computeBackoffMs(0, 1000, 8000))

  // Calling flush before retryAt skips network completely
  await queue.flush(offlineTransport, { now: t0 + 500 })
  assert.equal(calls, 1)

  // Persist snapshot and restore into fresh queue
  const restored = new PlaytestQueue({
    consent: { statsAndDiagnostics: true, transcripts: true },
    snapshot: queue.snapshot(),
    batchSize: 2,
  })
  assert.equal(restored.status().pendingEvents, 3)

  // Once back online after retryAt, flushes in batches of 2 then 1
  const received: string[][] = []
  const onlineTransport: QueueTransport = {
    sendEvents: async (batch) => {
      received.push(batch.map((e) => e.eventId))
      return { ok: true }
    },
    sendTranscript: async () => ({ ok: true }),
  }
  const r2 = await restored.flush(onlineTransport, { now: t0 + 2000 })
  assert.equal(r2.sentEvents, 3)
  assert.deepEqual(received, [["ev_00000002", "ev_00000003"], ["ev_00000004"]])
  assert.equal(restored.status().pendingEvents, 0)

  // Non-retryable 400 discards bad batch instead of wedging forever
  restored.enqueueEvent(makeEvent("ev_bad_0001", 5))
  const r3 = await restored.flush(
    {
      sendEvents: async () => ({ ok: false, retryable: false, status: 400, error: "Invalid schema" }),
      sendTranscript: async () => ({ ok: true }),
    },
    { now: t0 + 3000 }
  )
  assert.equal(r3.droppedEvents, 1)
  assert.equal(restored.status().pendingEvents, 0)
})

test("a batch too large to send goes in halves, and only an event too large by itself is dropped", async () => {
  const queue = new PlaytestQueue({ consent: { statsAndDiagnostics: true, transcripts: false }, batchSize: 8 })
  for (let i = 1; i <= 8; i++) queue.enqueueEvent(makeEvent(`ev_0000000${i}`, i))
  const sent: string[] = []
  const flushed = await queue.flush({
    sendEvents: async (batch) => {
      if (batch.length > 2 || batch.some((e) => e.eventId === "ev_00000003")) return { ok: false, retryable: false, status: 413, error: "Batch payload too large." }
      sent.push(...batch.map((e) => e.eventId))
      return { ok: true }
    },
    sendTranscript: async () => ({ ok: true }),
  }, { maxBatches: 10 })
  assert.deepEqual(sent, ["ev_00000001", "ev_00000002", "ev_00000004", "ev_00000005", "ev_00000006", "ev_00000007", "ev_00000008"])
  assert.equal(flushed.droppedEvents, 1)
  assert.equal(queue.status().pendingEvents, 0)
})

test("transcript validation refuses multiplayer, strips private beats, and adapts cleanly to eval & Bench formats", () => {
  const base = makeTranscript()
  const hostedAttempt = { ...base, mode: "hosted" }
  assert.equal(sharedTranscriptSchema.safeParse(hostedAttempt).success, false)

  const sanitized = sanitizeTranscriptForUpload(base)
  // Private line beat must be stripped defensively
  assert.equal(sanitized.rounds[0]!.story.length, 3)
  assert.ok(!sanitized.rounds[0]!.story.some((b) => "private" in b && b.private))

  // SampledRound adapter keeps rolling `before` within same encounter and resets on encounter change
  const sampled = transcriptToSampledRounds(sanitized)
  assert.equal(sampled.length, 3)
  assert.equal(sampled[0]!.before, undefined)
  assert.equal(sampled[1]!.before?.length, 3)
  assert.equal(sampled[1]!.sceneRound, 2)
  assert.equal(sampled[2]!.before, undefined)
  assert.equal(sampled[2]!.kind, "combat")

  // Bench adapter emits turn/command/beat/note entries
  const bench = transcriptToBenchEntries(sanitized)
  assert.ok(bench.some((e) => e.t === "turn" && e.encounter === "mordava-river-pier"))
  assert.ok(bench.some((e) => e.t === "command" && e.kind === "reply"))
  assert.ok(bench.some((e) => e.t === "note" && e.text.includes("WASM_CSP_BLOCKED")))

  // Regression redactor removes identifying IDs and replaces PC names
  const regression = sanitizeTranscriptForRegression(sanitized)
  assert.equal(regression.characters[0]!.name, "Hero 1")
  assert.equal(regression.characters[1]!.name, "Captain Thalbern")
  assert.ok(!JSON.stringify(regression).includes("Alice Hero"))
  assert.ok(!JSON.stringify(regression).includes("inst_test_0001"))
})

test("playtestEventSchema accepts app_launched heartbeat with detectedProviders and linkedAccount", () => {
  const valid = playtestEventSchema.safeParse({
    eventId: "ev_launch_0001",
    sessionId: "diag_launch_0001",
    seq: 1,
    ts: 1_760_000_000_000,
    type: "app_launched",
    data: {
      detectedProviders: ["claude", "codex"],
      linkedAccount: true,
    },
  })
  assert.equal(valid.success, true)

  const invalid = playtestEventSchema.safeParse({
    eventId: "ev_launch_0002",
    sessionId: "diag_launch_0001",
    seq: 2,
    ts: 1_760_000_000_000,
    type: "app_launched",
    data: {
      detectedProviders: "claude",
    },
  })
  assert.equal(invalid.success, false)
})
