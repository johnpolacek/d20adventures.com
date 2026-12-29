import {
  TELEMETRY_SCHEMA_VERSION,
  sanitizeDiagnosticEntry,
  type PlaytestEvent,
  type SessionEnv,
  type SharedTranscriptV1,
} from "@d20/gm-core/telemetry"
import { hashInstallationSecret } from "./auth"

const HOUR = 60 * 60 * 1000
const MIN = 60 * 1000

export type SyntheticSeedBundle = {
  installationId: string
  secretHash: string
  env: SessionEnv
  events: PlaytestEvent[]
  transcript?: SharedTranscriptV1
}

function makeEvent<T extends PlaytestEvent["type"]>(
  sessionId: string,
  seq: number,
  ts: number,
  type: T,
  data: Extract<PlaytestEvent, { type: T }>["data"]
): PlaytestEvent {
  return {
    eventId: `syn_${sessionId}_e${String(seq).padStart(3, "0")}`,
    sessionId,
    seq,
    ts,
    type,
    data,
  } as PlaytestEvent
}

function errData(input: Parameters<typeof sanitizeDiagnosticEntry>[0]) {
  const clean = sanitizeDiagnosticEntry(input)
  return {
    category: clean.category,
    code: clean.code,
    severity: clean.severity,
    message: clean.message,
    source: clean.source,
    fingerprint: clean.fingerprint,
    ...(clean.encounterId ? { encounterId: clean.encounterId } : {}),
    ...(clean.turnOrder !== undefined ? { turnOrder: clean.turnOrder } : {}),
    ...(clean.assetPath ? { assetPath: clean.assetPath } : {}),
    ...(clean.graphicsTier ? { graphicsTier: clean.graphicsTier } : {}),
    recoverable: clean.recoverable,
    ...(clean.stack ? { stack: clean.stack } : {}),
    ...(clean.context ? { context: clean.context } : {}),
  }
}

/**
 * Generates deterministic synthetic sessions covering happy paths, resumed saves, Covert Cargo WebAssembly/KTX2
 * errors, WebGL context loss, GM provider timeouts/retries, and shared solo transcripts.
 * Always stored with `isSynthetic: true` so it never mixes with real player data.
 */
export function buildSyntheticPlaytestingBundles(now = Date.now()): SyntheticSeedBundle[] {
  const bundles: SyntheticSeedBundle[] = []

  // 1. Covert Cargo on Windows x64 hitting WebAssembly CSP block + KTX2 incomplete textures (interrupted, with transcript)
  {
    const inst = "syn_inst_win_01"
    const sid = "syn_sess_covert_wasm_01"
    const saveId = "syn_save_covert_01"
    const t0 = now - 6 * HOUR
    const wasmErr = errData({
      id: "d1",
      ts: t0 + 18_000,
      source: "stage.gltf.ktx2",
      category: "wasm_init",
      code: "WASM_CSP_BLOCKED",
      severity: "error",
      message: "WebAssembly.instantiate blocked by Content Security Policy while loading basis_transcoder.wasm",
      assetPath: "stage/basis/basis_transcoder.wasm",
      encounterId: "mordava-river-pier",
      turnOrder: 1,
      graphicsTier: "balanced",
      recoverable: true,
      stack: "CompileError: WebAssembly.instantiate(): Refused to compile or instantiate WebAssembly module\n  at KTX2Loader.init (KTX2Loader.js:244)\n  at loadPacked (gltf.ts:82)",
      context: { adventure: "covert-cargo", fallbackToPlainGlb: true, workerLimit: 2 },
    })
    const ktxErr = errData({
      id: "d2",
      ts: t0 + 19_500,
      source: "stage.gltf.ktx2",
      category: "ktx2_decode",
      code: "KTX2_INCOMPLETE_TEXTURES",
      severity: "warning",
      message: "Incomplete KTX2 textures for asset-library/props/strongbox/lod0.glb — falling back to plain GLB",
      assetPath: "asset-library/props/strongbox/lod0.ktx2.glb",
      encounterId: "mordava-river-pier",
      turnOrder: 1,
      graphicsTier: "balanced",
      recoverable: true,
      context: { adventure: "covert-cargo", fallbackSucceeded: false },
    })
    const meshoptErr = errData({
      id: "d3",
      ts: t0 + 20_200,
      source: "stage.gltf.meshopt",
      category: "wasm_init",
      code: "MESHOPT_WASM_INIT_FAILED",
      severity: "fatal",
      message: "WebAssembly instantiation failed for MeshoptDecoder while loading thalbern-hand-sculpt/lod1.glb",
      assetPath: "asset-library/characters/thalbern-hand-sculpt/lod1.glb",
      encounterId: "mordava-river-pier",
      turnOrder: 1,
      graphicsTier: "balanced",
      recoverable: false,
      context: { adventure: "covert-cargo" },
    })

    const events: PlaytestEvent[] = [
      makeEvent(sid, 1, t0, "session_started", {
        launchKind: "start",
        saveId,
        adventureId: "covert-cargo",
        settingId: "realm-of-myr",
        difficulty: "balanced",
        mode: "solo",
        provider: "claude",
        model: "claude-sonnet-4-5",
        effort: "medium",
        party: [{ premadeId: "garlan", isPremade: true, className: "fighter", species: "human", level: 2, aiControlled: false }],
        settings: { playbackSpeed: "Relaxed", graphicsTier: "balanced", stageMotion: true },
      }),
      makeEvent(sid, 2, t0 + 2_000, "encounter_entered", {
        encounterId: "mordava-river-pier",
        encounterTitle: "Mordava River Pier",
        turnOrder: 1,
        isCombat: false,
      }),
      makeEvent(sid, 3, t0 + 18_000, "technical_error", wasmErr),
      makeEvent(sid, 4, t0 + 19_500, "technical_error", ktxErr),
      makeEvent(sid, 5, t0 + 20_200, "technical_error", meshoptErr),
      makeEvent(sid, 6, t0 + 95_000, "action_submitted", {
        turnOrder: 1,
        encounterId: "mordava-river-pier",
        actionKind: "reply",
        inputSource: "suggested",
        isCombat: false,
      }),
      makeEvent(sid, 7, t0 + 99_400, "gm_call", {
        commandKind: "reply",
        provider: "claude",
        model: "claude-sonnet-4-5",
        effort: "medium",
        latencyMs: 4210,
        ok: true,
        retries: 0,
        schemaRetries: 0,
        timedOut: false,
        encounterId: "mordava-river-pier",
        turnOrder: 1,
      }),
      makeEvent(sid, 8, t0 + 115_000, "check_resolved", {
        turnOrder: 1,
        encounterId: "mordava-river-pier",
        checkKind: "skill",
        success: true,
        dc: 12,
      }),
      makeEvent(sid, 9, t0 + 2_900, "scene_loaded", {
        encounterId: "mordava-river-pier",
        waitMs: 7_400,
        downloadMs: 4_100,
        longestFreezeMs: 1_180,
        graphicsTier: "balanced",
      }),
      makeEvent(sid, 10, t0 + 4 * MIN - 10, "scene_played", {
        encounterId: "mordava-river-pier",
        seconds: 225,
        fps: 48.2,
        freezes: 3,
        longestFreezeMs: 640,
        resolutionScale: 0.85,
        graphicsTier: "balanced",
      }),
      makeEvent(sid, 11, t0 + 4 * MIN, "session_ended", {
        outcome: "interrupted",
        reason: "navigated_home",
        durationMs: 4 * MIN,
        activeDurationMs: 3.5 * MIN,
        rounds: 2,
        encountersVisited: 1,
      }),
    ]

    const transcript: SharedTranscriptV1 = {
      schemaVersion: TELEMETRY_SCHEMA_VERSION,
      sessionId: sid,
      installationId: inst,
      saveId,
      capturedAt: t0 + 4 * MIN,
      mode: "solo",
      appVersion: "0.1.7",
      adventureId: "covert-cargo",
      settingId: "realm-of-myr",
      adventureTitle: "Covert Cargo",
      difficulty: "balanced",
      provider: "claude",
      model: "claude-sonnet-4-5",
      effort: "medium",
      ended: false,
      outcome: "interrupted",
      characters: [
        { id: "garlan", name: "Garlan Vance", type: "pc", className: "fighter", species: "human", level: 2 },
        { id: "thalbern", name: "Captain Thalbern", type: "npc" },
        { id: "poppen", name: "Poppen", type: "npc" },
      ],
      rounds: [
        {
          order: 1,
          encounterId: "mordava-river-pier",
          encounterTitle: "Mordava River Pier",
          sceneRound: 1,
          mode: "exploration",
          startedAt: t0,
          completedAt: t0 + 120_000,
          gmLatencyMs: 4210,
          provider: "claude",
          model: "claude-sonnet-4-5",
          effort: "medium",
          story: [
            {
              kind: "narration",
              by: { step: "intro" },
              text: "River fog hangs low over the timber pilings of Mordava Pier. A banded iron strongbox rests beside two salt barrels while Captain Thalbern checks the manifest by lantern light.",
            },
            {
              kind: "reply",
              by: { step: "reply", character: "garlan" },
              character: "garlan",
              text: "I inspect the strongbox seal before Thalbern notices.",
            },
            {
              kind: "roll",
              by: { step: "roll", character: "garlan" },
              character: "garlan",
              name: "Garlan Vance",
              check: "Investigation",
              natural: 14,
              modifier: 1,
              total: 15,
              dc: 12,
              success: true,
            },
            {
              kind: "action",
              by: { step: "roll", character: "garlan" },
              actor: "garlan",
              text: "Garlan crouches beside the barrels and traces the cracked wax seal on the iron clasp.",
              posture: "kneel",
            },
            {
              kind: "line",
              by: { step: "npc", character: "thalbern" },
              speaker: "thalbern",
              to: "garlan",
              text: "Hands off the Guild strongbox, friend. Unless you carry the factor's writ, step back to the lantern.",
              delivery: "sharply",
            },
          ],
        },
      ],
      errorMarkers: [
        {
          ts: t0 + 18_000,
          roundOrder: 1,
          encounterId: "mordava-river-pier",
          category: "wasm_init",
          code: "WASM_CSP_BLOCKED",
          message: wasmErr.message,
        },
        {
          ts: t0 + 20_200,
          roundOrder: 1,
          encounterId: "mordava-river-pier",
          category: "wasm_init",
          code: "MESHOPT_WASM_INIT_FAILED",
          message: meshoptErr.message,
        },
      ],
    }

    bundles.push({
      installationId: inst,
      secretHash: hashInstallationSecret(`secret_${inst}`),
      env: { appVersion: "0.1.7", os: "win32", osVersion: "10.0.22631", arch: "x64", gpuRenderer: "NVIDIA GeForce RTX 3060" },
      events,
      transcript,
    })
  }

  // 2. Covert Cargo on macOS arm64 hitting KTX2 warning (same fingerprint!) then recovering & completing
  {
    const inst = "syn_inst_mac_02"
    const sid = "syn_sess_covert_ok_02"
    const saveId = "syn_save_covert_02"
    const t0 = now - 18 * HOUR
    const ktxErr = errData({
      id: "d4",
      ts: t0 + 11_000,
      source: "stage.gltf.ktx2",
      category: "ktx2_decode",
      code: "KTX2_INCOMPLETE_TEXTURES",
      severity: "warning",
      message: "Incomplete KTX2 textures for asset-library/props/strongbox/lod0.glb — falling back to plain GLB",
      assetPath: "asset-library/props/strongbox/lod0.ktx2.glb",
      encounterId: "mordava-river-pier",
      turnOrder: 1,
      graphicsTier: "high",
      recoverable: true,
    })
    bundles.push({
      installationId: inst,
      secretHash: hashInstallationSecret(`secret_${inst}`),
      env: { appVersion: "0.1.7", os: "darwin", osVersion: "24.3", arch: "arm64", gpuRenderer: "Apple M2" },
      events: [
        makeEvent(sid, 1, t0, "session_started", {
          launchKind: "start",
          saveId,
          adventureId: "covert-cargo",
          settingId: "realm-of-myr",
          difficulty: "balanced",
          mode: "solo",
          provider: "codex",
          model: "gpt-5.2-codex",
          effort: "medium",
          party: [{ premadeId: "lyra", isPremade: true, className: "rogue", species: "elf", level: 2, aiControlled: false }],
          settings: { playbackSpeed: "Normal", graphicsTier: "high", stageMotion: true },
        }),
        makeEvent(sid, 2, t0 + 2_000, "encounter_entered", {
          encounterId: "mordava-river-pier",
          encounterTitle: "Mordava River Pier",
          turnOrder: 1,
          isCombat: false,
        }),
        makeEvent(sid, 3, t0 + 11_000, "technical_error", ktxErr),
        makeEvent(sid, 4, t0 + 2 * MIN, "action_submitted", {
          turnOrder: 1,
          encounterId: "mordava-river-pier",
          actionKind: "reply",
          inputSource: "custom",
          isCombat: false,
        }),
        makeEvent(sid, 5, t0 + 2 * MIN + 3_100, "gm_call", {
          commandKind: "reply",
          provider: "codex",
          model: "gpt-5.2-codex",
          effort: "medium",
          latencyMs: 3100,
          ok: true,
          retries: 0,
          schemaRetries: 0,
          timedOut: false,
          encounterId: "mordava-river-pier",
          turnOrder: 1,
        }),
        makeEvent(sid, 6, t0 + 9 * MIN, "encounter_entered", {
          encounterId: "barge-hold",
          encounterTitle: "The Barge Hold",
          turnOrder: 4,
          isCombat: true,
          previousEncounterId: "mordava-river-pier",
          previousDurationMs: 9 * MIN,
        }),
        makeEvent(sid, 7, t0 + 11 * MIN, "combat_started", { encounterId: "barge-hold", turnOrder: 4 }),
        makeEvent(sid, 8, t0 + 12 * MIN, "action_submitted", {
          turnOrder: 5,
          encounterId: "barge-hold",
          actionKind: "reply",
          inputSource: "edited_suggestion",
          isCombat: true,
        }),
        makeEvent(sid, 9, t0 + 12 * MIN + 3_480, "gm_call", {
          commandKind: "reply",
          provider: "codex",
          model: "gpt-5.2-codex",
          effort: "medium",
          latencyMs: 3480,
          ok: true,
          retries: 0,
          schemaRetries: 1,
          timedOut: false,
          encounterId: "barge-hold",
          turnOrder: 5,
        }),
        makeEvent(sid, 10, t0 + 14 * MIN, "check_resolved", {
          turnOrder: 5,
          encounterId: "barge-hold",
          checkKind: "attack",
          success: true,
          critical: true,
          dc: 13,
        }),
        makeEvent(sid, 11, t0 + 18 * MIN, "combat_ended", { encounterId: "barge-hold", turnOrder: 7, rounds: 4 }),
        makeEvent(sid, 12, t0 + 21 * MIN, "encounter_entered", {
          encounterId: "customs-house-dock",
          encounterTitle: "Customs House Dock",
          turnOrder: 8,
          isCombat: false,
          previousEncounterId: "barge-hold",
          previousDurationMs: 12 * MIN,
        }),
        makeEvent(sid, 13, t0 + 28 * MIN, "session_ended", {
          outcome: "completed",
          reason: "adventure_completed",
          durationMs: 28 * MIN,
          activeDurationMs: 26 * MIN,
          rounds: 10,
          encountersVisited: 3,
        }),
      ],
    })
  }

  // 3. Welcome to Kordavos — completed solo playthrough on macOS with shared transcript
  {
    const inst = "syn_inst_mac_03"
    const sid = "syn_sess_kordavos_done_03"
    const saveId = "syn_save_kordavos_03"
    const t0 = now - 30 * HOUR
    const events: PlaytestEvent[] = [
      makeEvent(sid, 1, t0, "session_started", {
        launchKind: "start",
        saveId,
        adventureId: "welcome-to-kordavos",
        settingId: "realm-of-myr",
        difficulty: "balanced",
        mode: "solo",
        provider: "claude",
        model: "claude-sonnet-4-5",
        effort: "medium",
        party: [
          { premadeId: "garlan", isPremade: true, className: "fighter", species: "human", level: 1, aiControlled: false },
          { premadeId: "branka", isPremade: true, className: "cleric", species: "dwarf", level: 1, aiControlled: true },
        ],
        settings: { playbackSpeed: "Relaxed", graphicsTier: "high", stageMotion: true },
      }),
      makeEvent(sid, 2, t0 + 1_500, "encounter_entered", {
        encounterId: "the-gates-of-kordavos",
        encounterTitle: "The Gates of Kordavos",
        turnOrder: 1,
        isCombat: false,
      }),
      makeEvent(sid, 3, t0 + 2 * MIN, "action_submitted", {
        turnOrder: 1,
        encounterId: "the-gates-of-kordavos",
        actionKind: "reply",
        inputSource: "suggested",
        isCombat: false,
      }),
      makeEvent(sid, 4, t0 + 2 * MIN + 2_650, "gm_call", {
        commandKind: "reply",
        provider: "claude",
        model: "claude-sonnet-4-5",
        effort: "medium",
        latencyMs: 2650,
        ok: true,
        retries: 0,
        schemaRetries: 0,
        timedOut: false,
        encounterId: "the-gates-of-kordavos",
        turnOrder: 1,
      }),
      makeEvent(sid, 5, t0 + 7 * MIN, "encounter_entered", {
        encounterId: "market-square",
        encounterTitle: "Kordavos Market Square",
        turnOrder: 4,
        isCombat: false,
        previousEncounterId: "the-gates-of-kordavos",
        previousDurationMs: 7 * MIN,
      }),
      makeEvent(sid, 6, t0 + 10 * MIN, "action_submitted", {
        turnOrder: 5,
        encounterId: "market-square",
        actionKind: "reply",
        inputSource: "hotspot",
        isCombat: false,
      }),
      makeEvent(sid, 7, t0 + 10 * MIN + 2_920, "gm_call", {
        commandKind: "reply",
        provider: "claude",
        model: "claude-sonnet-4-5",
        effort: "medium",
        latencyMs: 2920,
        ok: true,
        retries: 0,
        schemaRetries: 0,
        timedOut: false,
        encounterId: "market-square",
        turnOrder: 5,
      }),
      makeEvent(sid, 8, t0 + 16 * MIN, "encounter_entered", {
        encounterId: "the-gilded-flagon",
        encounterTitle: "The Gilded Flagon",
        turnOrder: 8,
        isCombat: false,
        previousEncounterId: "market-square",
        previousDurationMs: 9 * MIN,
      }),
      makeEvent(sid, 9, t0 + 18 * MIN, "check_resolved", {
        turnOrder: 9,
        encounterId: "the-gilded-flagon",
        checkKind: "skill",
        success: true,
        dc: 11,
      }),
      makeEvent(sid, 10, t0 + 24 * MIN, "session_ended", {
        outcome: "completed",
        reason: "adventure_completed",
        durationMs: 24 * MIN,
        activeDurationMs: 23 * MIN,
        rounds: 11,
        encountersVisited: 3,
      }),
    ]

    const transcript: SharedTranscriptV1 = {
      schemaVersion: TELEMETRY_SCHEMA_VERSION,
      sessionId: sid,
      installationId: inst,
      saveId,
      capturedAt: t0 + 24 * MIN,
      mode: "solo",
      appVersion: "0.1.7",
      adventureId: "welcome-to-kordavos",
      settingId: "realm-of-myr",
      adventureTitle: "Welcome to Kordavos",
      difficulty: "balanced",
      provider: "claude",
      model: "claude-sonnet-4-5",
      effort: "medium",
      ended: true,
      outcome: "completed",
      characters: [
        { id: "garlan", name: "Garlan Vance", type: "pc", className: "fighter", species: "human", level: 1 },
        { id: "branka", name: "Branka", type: "pc", controlledBy: "ai", className: "cleric", species: "dwarf", level: 1 },
        { id: "watch-sergeant", name: "Sergeant Korin", type: "npc" },
      ],
      rounds: [
        {
          order: 1,
          encounterId: "the-gates-of-kordavos",
          encounterTitle: "The Gates of Kordavos",
          sceneRound: 1,
          mode: "exploration",
          startedAt: t0,
          completedAt: t0 + 2 * MIN + 2_650,
          gmLatencyMs: 2650,
          provider: "claude",
          model: "claude-sonnet-4-5",
          effort: "medium",
          story: [
            {
              kind: "narration",
              by: { step: "intro" },
              text: "Autumn sun warms the limestone arch of Kordavos Gate. Carts queue beside the customs table while Sergeant Korin waves travelers forward.",
            },
            {
              kind: "reply",
              by: { step: "reply", character: "garlan" },
              character: "garlan",
              text: "I step up to the gate sergeant and ask where a traveler can find honest work.",
            },
            {
              kind: "line",
              by: { step: "npc", character: "watch-sergeant" },
              speaker: "watch-sergeant",
              to: "garlan",
              text: "Try the Gilded Flagon off Market Square — the factor's been asking after steady blades since sunrise.",
              delivery: "warmly",
            },
          ],
          transition: { fromEncounterId: "the-gates-of-kordavos", toEncounterId: "market-square" },
        },
        {
          order: 2,
          encounterId: "market-square",
          encounterTitle: "Kordavos Market Square",
          sceneRound: 1,
          mode: "exploration",
          startedAt: t0 + 7 * MIN,
          completedAt: t0 + 10 * MIN + 2_920,
          gmLatencyMs: 2920,
          provider: "claude",
          model: "claude-sonnet-4-5",
          effort: "medium",
          story: [
            {
              kind: "narration",
              by: { step: "intro" },
              text: "Canvas awnings ripple above stalls of smoked river trout, brass lanterns, and spiced cider.",
            },
            {
              kind: "reply",
              by: { step: "reply", character: "garlan" },
              character: "garlan",
              text: "Head straight across the square toward the Gilded Flagon.",
            },
            {
              kind: "action",
              by: { step: "npc", character: "branka" },
              actor: "branka",
              text: "Branka adjusts her shield strap and falls into step beside Garlan as the tavern sign creaks overhead.",
              pace: "walk",
            },
          ],
          transition: { fromEncounterId: "market-square", toEncounterId: "the-gilded-flagon" },
        },
      ],
    }

    bundles.push({
      installationId: inst,
      secretHash: hashInstallationSecret(`secret_${inst}`),
      env: { appVersion: "0.1.7", os: "darwin", osVersion: "24.2", arch: "arm64", gpuRenderer: "Apple M3 Pro" },
      events,
      transcript,
    })
  }

  // 4 & 5. Welcome to Kordavos — interrupted first session, then RESUMED on same saveId and completed!
  {
    const inst = "syn_inst_win_04"
    const saveId = "syn_save_kordavos_return_04"
    const sid1 = "syn_sess_kordavos_part1_04"
    const sid2 = "syn_sess_kordavos_part2_05"
    const t1 = now - 56 * HOUR
    const t2 = now - 32 * HOUR

    bundles.push({
      installationId: inst,
      secretHash: hashInstallationSecret(`secret_${inst}`),
      env: { appVersion: "0.1.6", os: "win32", osVersion: "10.0.19045", arch: "x64", gpuRenderer: "AMD Radeon RX 6700 XT" },
      events: [
        makeEvent(sid1, 1, t1, "session_started", {
          launchKind: "start",
          saveId,
          adventureId: "welcome-to-kordavos",
          settingId: "realm-of-myr",
          difficulty: "story",
          mode: "solo",
          provider: "antigravity",
          model: "gemini-2.5-pro",
          effort: "medium",
          party: [{ isPremade: false, className: "wizard", species: "tiefling", level: 1, aiControlled: false }],
          settings: { playbackSpeed: "Normal", graphicsTier: "balanced", stageMotion: true },
        }),
        makeEvent(sid1, 2, t1 + 1_000, "encounter_entered", {
          encounterId: "the-gates-of-kordavos",
          encounterTitle: "The Gates of Kordavos",
          turnOrder: 1,
          isCombat: false,
        }),
        makeEvent(sid1, 3, t1 + 4 * MIN, "action_submitted", {
          turnOrder: 2,
          encounterId: "the-gates-of-kordavos",
          actionKind: "reply",
          inputSource: "custom",
          isCombat: false,
        }),
        makeEvent(sid1, 4, t1 + 4 * MIN + 3_800, "gm_call", {
          commandKind: "reply",
          provider: "antigravity",
          model: "gemini-2.5-pro",
          effort: "medium",
          latencyMs: 3800,
          ok: true,
          retries: 0,
          schemaRetries: 0,
          timedOut: false,
        }),
        makeEvent(sid1, 5, t1 + 8 * MIN, "encounter_entered", {
          encounterId: "market-square",
          encounterTitle: "Kordavos Market Square",
          turnOrder: 4,
          isCombat: false,
          previousEncounterId: "the-gates-of-kordavos",
          previousDurationMs: 8 * MIN,
        }),
        makeEvent(sid1, 6, t1 + 12 * MIN, "session_ended", {
          outcome: "interrupted",
          reason: "window_closed",
          durationMs: 12 * MIN,
          rounds: 5,
          encountersVisited: 2,
        }),
      ],
    })

    bundles.push({
      installationId: inst,
      secretHash: hashInstallationSecret(`secret_${inst}`),
      env: { appVersion: "0.1.7", os: "win32", osVersion: "10.0.19045", arch: "x64", gpuRenderer: "AMD Radeon RX 6700 XT" },
      events: [
        makeEvent(sid2, 1, t2, "session_started", {
          launchKind: "resume",
          saveId,
          adventureId: "welcome-to-kordavos",
          settingId: "realm-of-myr",
          difficulty: "story",
          mode: "solo",
          provider: "antigravity",
          model: "gemini-2.5-pro",
          effort: "medium",
          party: [{ isPremade: false, className: "wizard", species: "tiefling", level: 1, aiControlled: false }],
          settings: { playbackSpeed: "Normal", graphicsTier: "high", stageMotion: true },
        }),
        makeEvent(sid2, 2, t2 + 1_000, "encounter_entered", {
          encounterId: "market-square",
          encounterTitle: "Kordavos Market Square",
          turnOrder: 5,
          isCombat: false,
        }),
        makeEvent(sid2, 3, t2 + 5 * MIN, "encounter_entered", {
          encounterId: "the-gilded-flagon",
          encounterTitle: "The Gilded Flagon",
          turnOrder: 7,
          isCombat: false,
          previousEncounterId: "market-square",
          previousDurationMs: 5 * MIN,
        }),
        makeEvent(sid2, 4, t2 + 7 * MIN, "gm_call", {
          commandKind: "reply",
          provider: "antigravity",
          model: "gemini-2.5-pro",
          effort: "medium",
          latencyMs: 3420,
          ok: true,
          retries: 0,
          schemaRetries: 0,
          timedOut: false,
        }),
        makeEvent(sid2, 5, t2 + 14 * MIN, "session_ended", {
          outcome: "completed",
          reason: "adventure_completed",
          durationMs: 14 * MIN,
          rounds: 9,
          encountersVisited: 2,
        }),
      ],
    })
  }

  // 6. The Midnight Summons — Linux x64 with Ollama GM timeout + retry + WebGL context loss
  {
    const inst = "syn_inst_linux_05"
    const sid = "syn_sess_midnight_webgl_06"
    const saveId = "syn_save_midnight_06"
    const t0 = now - 72 * HOUR
    const webglErr = errData({
      id: "d5",
      ts: t0 + 11 * MIN,
      source: "stage.webgl",
      category: "webgl_context_loss",
      code: "WEBGL_CONTEXT_LOST",
      severity: "error",
      message: "WebGL rendering context lost while rendering watchtower-courtyard",
      encounterId: "watchtower-courtyard",
      turnOrder: 4,
      graphicsTier: "ultra",
      recoverable: true,
      context: { adventure: "the-midnight-summons", gpuReset: true },
    })
    const gmTimeoutErr = errData({
      id: "d6",
      ts: t0 + 15 * MIN,
      source: "runtime.gm",
      category: "gm_provider",
      code: "GM_TIMEOUT",
      severity: "error",
      message: "ollama request_timeout after 120000ms on reply command",
      encounterId: "watchtower-courtyard",
      turnOrder: 5,
      recoverable: true,
      context: { provider: "ollama", model: "qwen2.5:14b" },
    })

    bundles.push({
      installationId: inst,
      secretHash: hashInstallationSecret(`secret_${inst}`),
      env: { appVersion: "0.1.7", os: "linux", osVersion: "6.8", arch: "x64", gpuRenderer: "Mesa Intel Arc A750" },
      events: [
        makeEvent(sid, 1, t0, "session_started", {
          launchKind: "start",
          saveId,
          adventureId: "the-midnight-summons",
          settingId: "realm-of-myr",
          difficulty: "tactician",
          mode: "solo",
          provider: "ollama",
          model: "qwen2.5:14b",
          party: [{ premadeId: "milos", isPremade: true, className: "bard", species: "halfling", level: 1, aiControlled: false }],
          settings: { playbackSpeed: "Relaxed", graphicsTier: "ultra", stageMotion: true },
        }),
        makeEvent(sid, 2, t0 + 2_000, "encounter_entered", {
          encounterId: "watchtower-courtyard",
          encounterTitle: "Watchtower Courtyard",
          turnOrder: 1,
          isCombat: true,
        }),
        makeEvent(sid, 3, t0 + 4 * MIN, "gm_call", {
          commandKind: "reply",
          provider: "ollama",
          model: "qwen2.5:14b",
          latencyMs: 14_200,
          ok: true,
          retries: 1,
          schemaRetries: 1,
          timedOut: false,
          encounterId: "watchtower-courtyard",
          turnOrder: 2,
        }),
        makeEvent(sid, 4, t0 + 11 * MIN, "technical_error", webglErr),
        makeEvent(sid, 5, t0 + 12 * MIN, "session_settings_changed", { graphicsTier: "balanced" }),
        makeEvent(sid, 6, t0 + 15 * MIN, "gm_call", {
          commandKind: "reply",
          provider: "ollama",
          model: "qwen2.5:14b",
          latencyMs: 120_000,
          ok: false,
          retries: 1,
          schemaRetries: 0,
          timedOut: true,
          errorCode: "GM_TIMEOUT",
          encounterId: "watchtower-courtyard",
          turnOrder: 5,
        }),
        makeEvent(sid, 7, t0 + 15 * MIN + 100, "technical_error", gmTimeoutErr),
        makeEvent(sid, 8, t0 + 17 * MIN, "session_ended", {
          outcome: "interrupted",
          reason: "crash_recovery",
          durationMs: 17 * MIN,
          rounds: 5,
          encountersVisited: 1,
        }),
      ],
    })
  }

  // 7. Covert Cargo — Asset hash mismatch + missing model fallback on Windows, completed
  {
    const inst = "syn_inst_win_06"
    const sid = "syn_sess_covert_asset_07"
    const saveId = "syn_save_covert_07"
    const t0 = now - 96 * HOUR
    const hashErr = errData({
      id: "d7",
      ts: t0 + 9_000,
      source: "runtime.files",
      category: "asset_load",
      code: "ASSET_HASH_MISMATCH",
      severity: "error",
      message: "SHA-256 hash mismatch after downloading asset-library/characters/poppen-hi3d-bright/lod1.glb",
      assetPath: "asset-library/characters/poppen-hi3d-bright/lod1.glb",
      encounterId: "mordava-river-pier",
      turnOrder: 1,
      graphicsTier: "balanced",
      recoverable: true,
    })
    const missingErr = errData({
      id: "d8",
      ts: t0 + 10_500,
      source: "stage.models",
      category: "missing_asset",
      code: "MISSING_MODEL",
      severity: "warning",
      message: "Figure for poppen failed to load; showing 2D standee fallback",
      assetPath: "asset-library/characters/poppen-hi3d-bright/lod1.glb",
      encounterId: "mordava-river-pier",
      turnOrder: 1,
      graphicsTier: "balanced",
      recoverable: true,
    })

    bundles.push({
      installationId: inst,
      secretHash: hashInstallationSecret(`secret_${inst}`),
      env: { appVersion: "0.1.7", os: "win32", osVersion: "10.0.22631", arch: "x64", gpuRenderer: "Intel Iris Xe" },
      events: [
        makeEvent(sid, 1, t0, "session_started", {
          launchKind: "start",
          saveId,
          adventureId: "covert-cargo",
          settingId: "realm-of-myr",
          difficulty: "balanced",
          mode: "solo",
          provider: "openai",
          model: "gpt-4.1",
          party: [{ premadeId: "garlan", isPremade: true, className: "fighter", species: "human", level: 2, aiControlled: false }],
          settings: { playbackSpeed: "Normal", graphicsTier: "balanced", stageMotion: false },
        }),
        makeEvent(sid, 2, t0 + 1_000, "encounter_entered", {
          encounterId: "mordava-river-pier",
          encounterTitle: "Mordava River Pier",
          turnOrder: 1,
          isCombat: false,
        }),
        makeEvent(sid, 3, t0 + 9_000, "technical_error", hashErr),
        makeEvent(sid, 4, t0 + 10_500, "technical_error", missingErr),
        makeEvent(sid, 5, t0 + 3 * MIN, "gm_call", {
          commandKind: "reply",
          provider: "openai",
          model: "gpt-4.1",
          latencyMs: 2240,
          ok: true,
          retries: 0,
          schemaRetries: 0,
          timedOut: false,
        }),
        makeEvent(sid, 6, t0 + 11 * MIN, "encounter_entered", {
          encounterId: "barge-hold",
          encounterTitle: "The Barge Hold",
          turnOrder: 4,
          isCombat: true,
          previousEncounterId: "mordava-river-pier",
          previousDurationMs: 11 * MIN,
        }),
        makeEvent(sid, 7, t0 + 22 * MIN, "session_ended", {
          outcome: "completed",
          reason: "adventure_completed",
          durationMs: 22 * MIN,
          rounds: 8,
          encountersVisited: 2,
        }),
      ],
    })
  }

  return bundles
}
