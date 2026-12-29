import { z } from "zod"
import { storyBeatSchema } from "../story/beats"

export const TELEMETRY_SCHEMA_VERSION = 1 as const
export const PLAYTESTING_PROMPT_VERSION = 1 as const

export const MAX_EVENTS_BODY_BYTES = 128 * 1024
export const MAX_TRANSCRIPT_BODY_BYTES = 512 * 1024
export const MAX_BATCH_EVENTS = 100
export const MAX_QUEUE_EVENTS = 500
export const MAX_QUEUE_TRANSCRIPTS = 10
export const MAX_DIAGNOSTIC_BUFFER_ENTRIES = 200
export const MAX_DIAGNOSTIC_BUFFER_BYTES = 256 * 1024

export const RETENTION_DAYS = {
  events: 30,
  transcripts: 90,
  sessions: 180,
  errors: 180,
} as const

export const ERROR_CATEGORIES = [
  "wasm_init",
  "meshopt_decode",
  "ktx2_decode",
  "webgl_context_loss",
  "asset_load",
  "missing_asset",
  "gm_provider",
  "runtime_exception",
] as const
export type ErrorCategory = (typeof ERROR_CATEGORIES)[number]
export const errorCategorySchema = z.enum(ERROR_CATEGORIES)

export const ERROR_SEVERITIES = ["warning", "error", "fatal"] as const
export type ErrorSeverity = (typeof ERROR_SEVERITIES)[number]

export const ACTION_KINDS = ["reply", "roll", "skip", "react", "continue", "banter", "trade", "level", "other"] as const
export type ActionKind = (typeof ACTION_KINDS)[number]

export const INPUT_SOURCES = ["suggested", "edited_suggestion", "custom", "hotspot"] as const
export type InputSource = (typeof INPUT_SOURCES)[number]

export const CHECK_KINDS = ["skill", "save", "attack", "death_save", "concentration", "other"] as const
export type CheckKind = (typeof CHECK_KINDS)[number]

export const SESSION_OUTCOMES = ["active", "completed", "interrupted"] as const
export type SessionOutcome = (typeof SESSION_OUTCOMES)[number]

export const END_REASONS = ["adventure_completed", "navigated_home", "switched_save", "window_closed", "crash_recovery", "consent_withdrawn"] as const
export type EndReason = (typeof END_REASONS)[number]

export const LAUNCH_KINDS = ["start", "resume"] as const
export type LaunchKind = (typeof LAUNCH_KINDS)[number]

export const GRAPHICS_TIERS = ["mobile", "balanced", "high", "ultra"] as const
export type GraphicsTier = (typeof GRAPHICS_TIERS)[number]

export const PLAYBACK_SPEEDS = ["Normal", "Relaxed"] as const
export type PlaybackSpeed = (typeof PLAYBACK_SPEEDS)[number]

const shortId = z.string().trim().min(1).max(120)
const uuidLike = z.string().trim().min(8).max(80).regex(/^[A-Za-z0-9_-]+$/)
const shortLabel = z.string().trim().max(120)

export const playtestConsentSchema = z.object({
  statsAndDiagnostics: z.boolean().default(false),
  transcripts: z.boolean().default(false),
})
export type PlaytestConsent = z.infer<typeof playtestConsentSchema>

export const playtestPreferencesSchema = playtestConsentSchema.extend({
  promptedVersion: z.number().int().min(0).default(0),
  decidedAt: z.number().int().min(0).optional(),
})
export type PlaytestPreferences = z.infer<typeof playtestPreferencesSchema>

export const partyMemberMetaSchema = z.object({
  premadeId: shortId.optional(),
  isPremade: z.boolean(),
  className: shortLabel.optional(),
  species: shortLabel.optional(),
  level: z.number().int().min(1).max(20).default(1),
  aiControlled: z.boolean().default(false),
})
export type PartyMemberMeta = z.infer<typeof partyMemberMetaSchema>

export const sessionSettingsSchema = z.object({
  playbackSpeed: z.enum(PLAYBACK_SPEEDS).optional(),
  graphicsTier: z.enum(GRAPHICS_TIERS).optional(),
  stageMotion: z.boolean().optional(),
})
export type SessionSettings = z.infer<typeof sessionSettingsSchema>

export const sessionEnvSchema = z.object({
  appVersion: z.string().trim().min(1).max(40),
  os: z.string().trim().min(1).max(32),
  osVersion: z.string().trim().max(48).optional(),
  arch: z.string().trim().min(1).max(32),
  gpuRenderer: z.string().trim().max(120).optional(),
})
export type SessionEnv = z.infer<typeof sessionEnvSchema>

export const diagnosticContextValueSchema = z.union([z.string().max(200), z.number().finite(), z.boolean()])
export const diagnosticContextSchema = z
  .record(z.string().min(1).max(48), diagnosticContextValueSchema)
  .refine((obj) => Object.keys(obj).length <= 16, "Too many context fields")

const baseEvent = {
  eventId: uuidLike,
  sessionId: uuidLike,
  seq: z.number().int().min(0).max(1_000_000),
  ts: z.number().int().min(1_577_836_800_000),
}

export const playtestEventSchema = z.discriminatedUnion("type", [
  z.object({
    ...baseEvent,
    type: z.literal("session_started"),
    data: z.object({
      launchKind: z.enum(LAUNCH_KINDS),
      saveId: uuidLike,
      adventureId: shortId,
      settingId: shortId.default("realm-of-myr"),
      difficulty: shortLabel.optional(),
      mode: z.enum(["solo", "hosted"]).default("solo"),
      provider: shortLabel,
      model: shortLabel.optional(),
      effort: shortLabel.optional(),
      party: z.array(partyMemberMetaSchema).max(12).default([]),
      settings: sessionSettingsSchema.default({}),
    }),
  }),
  z.object({
    ...baseEvent,
    type: z.literal("session_settings_changed"),
    data: z.object({
      provider: shortLabel.optional(),
      model: shortLabel.optional(),
      effort: shortLabel.optional(),
      playbackSpeed: z.enum(PLAYBACK_SPEEDS).optional(),
      graphicsTier: z.enum(GRAPHICS_TIERS).optional(),
      stageMotion: z.boolean().optional(),
      activeDurationMs: z.number().int().min(0).max(86_400_000 * 7).optional(),
    }),
  }),
  z.object({
    ...baseEvent,
    type: z.literal("session_ended"),
    data: z.object({
      outcome: z.enum(["completed", "interrupted"]),
      reason: z.enum(END_REASONS).optional(),
      durationMs: z.number().int().min(0).max(86_400_000 * 7),
      activeDurationMs: z.number().int().min(0).max(86_400_000 * 7).optional(),
      rounds: z.number().int().min(0).max(10_000).optional(),
      encountersVisited: z.number().int().min(0).max(500).optional(),
    }),
  }),
  z.object({
    ...baseEvent,
    type: z.literal("encounter_entered"),
    data: z.object({
      encounterId: shortId,
      encounterTitle: shortLabel.optional(),
      turnOrder: z.number().int().min(0).max(10_000),
      isCombat: z.boolean().default(false),
      previousEncounterId: shortId.optional(),
      previousDurationMs: z.number().int().min(0).max(86_400_000 * 7).optional(),
    }),
  }),
  z.object({
    ...baseEvent,
    type: z.literal("encounter_exited"),
    data: z.object({
      encounterId: shortId,
      durationMs: z.number().int().min(0).max(86_400_000 * 7),
      roundsInEncounter: z.number().int().min(0).max(10_000).optional(),
      combatRoundsInEncounter: z.number().int().min(0).max(10_000).optional(),
    }),
  }),
  z.object({
    ...baseEvent,
    type: z.literal("action_submitted"),
    data: z.object({
      turnOrder: z.number().int().min(0).max(10_000),
      encounterId: shortId.optional(),
      actionKind: z.enum(ACTION_KINDS),
      inputSource: z.enum(INPUT_SOURCES).optional(),
      isCombat: z.boolean().default(false),
    }),
  }),
  z.object({
    ...baseEvent,
    type: z.literal("check_resolved"),
    data: z.object({
      turnOrder: z.number().int().min(0).max(10_000),
      encounterId: shortId.optional(),
      checkKind: z.enum(CHECK_KINDS),
      success: z.boolean(),
      critical: z.boolean().optional(),
      dc: z.number().int().min(0).max(100).optional(),
    }),
  }),
  z.object({
    ...baseEvent,
    type: z.literal("combat_started"),
    data: z.object({
      encounterId: shortId,
      turnOrder: z.number().int().min(0).max(10_000),
    }),
  }),
  z.object({
    ...baseEvent,
    type: z.literal("combat_ended"),
    data: z.object({
      encounterId: shortId,
      turnOrder: z.number().int().min(0).max(10_000),
      rounds: z.number().int().min(0).max(10_000).optional(),
    }),
  }),
  z.object({
    ...baseEvent,
    type: z.literal("gm_call"),
    data: z.object({
      commandKind: z.enum(["start", "reply", "roll", "continue", "suggest", "ask", "react", "banter", "other"]),
      provider: shortLabel,
      model: shortLabel.optional(),
      effort: shortLabel.optional(),
      latencyMs: z.number().int().min(0).max(600_000),
      ok: z.boolean(),
      retries: z.number().int().min(0).max(20).default(0),
      schemaRetries: z.number().int().min(0).max(10).default(0),
      timedOut: z.boolean().default(false),
      errorCode: z.string().trim().max(80).optional(),
      encounterId: shortId.optional(),
      turnOrder: z.number().int().min(0).max(10_000).optional(),
    }),
  }),
  // How a scene ran on this computer: one event as it first shows, and one as the player leaves it. Numbers only.
  z.object({
    ...baseEvent,
    type: z.literal("scene_loaded"),
    data: z.object({
      encounterId: shortId,
      // From the story moving to the scene until it shows, and how much of that went on downloading its files.
      waitMs: z.number().int().min(0).max(3_600_000),
      downloadMs: z.number().int().min(0).max(3_600_000),
      longestFreezeMs: z.number().int().min(0).max(600_000),
      graphicsTier: z.enum(GRAPHICS_TIERS).optional(),
    }),
  }),
  z.object({
    ...baseEvent,
    type: z.literal("scene_played"),
    data: z.object({
      encounterId: shortId,
      seconds: z.number().min(0).max(604_800),
      fps: z.number().min(0).max(1000),
      // A freeze is a gap of a quarter of a second or more between two frames (packages/stage/src/frame-pace.ts).
      freezes: z.number().int().min(0).max(1_000_000),
      longestFreezeMs: z.number().int().min(0).max(600_000),
      // How far the stage lowered its own resolution to keep up. 1 is full.
      resolutionScale: z.number().min(0).max(4).optional(),
      graphicsTier: z.enum(GRAPHICS_TIERS).optional(),
    }),
  }),
  z.object({
    ...baseEvent,
    type: z.literal("technical_error"),
    data: z.object({
      category: errorCategorySchema,
      code: z.string().trim().min(1).max(80),
      severity: z.enum(ERROR_SEVERITIES).default("error"),
      message: z.string().trim().min(1).max(500),
      source: z.string().trim().min(1).max(100),
      fingerprint: z.string().trim().min(1).max(160),
      encounterId: shortId.optional(),
      turnOrder: z.number().int().min(0).max(10_000).optional(),
      assetPath: z.string().trim().max(240).optional(),
      graphicsTier: z.enum(GRAPHICS_TIERS).optional(),
      recoverable: z.boolean().default(true),
      stack: z.string().trim().max(2000).optional(),
      context: diagnosticContextSchema.optional(),
    }),
  }),
  z.object({
    ...baseEvent,
    type: z.literal("feedback_linked"),
    data: z.object({
      feedbackId: shortId,
      kind: z.enum(["general", "ending"]),
      rating: z.number().int().min(1).max(5).optional(),
    }),
  }),
  z.object({
    ...baseEvent,
    type: z.literal("app_launched"),
    data: z.object({
      detectedProviders: z.array(shortLabel).max(12).default([]),
      linkedAccount: z.boolean().optional(),
    }),
  }),
])
export type PlaytestEvent = z.infer<typeof playtestEventSchema>

export const eventsBatchRequestSchema = z
  .object({
    schemaVersion: z.literal(TELEMETRY_SCHEMA_VERSION),
    installationId: uuidLike,
    env: sessionEnvSchema,
    events: z.array(playtestEventSchema).min(1).max(MAX_BATCH_EVENTS),
  })
  .strict()
export type EventsBatchRequest = z.infer<typeof eventsBatchRequestSchema>

export const transcriptCharacterSchema = z.object({
  id: shortId,
  name: z.string().trim().min(1).max(120),
  type: z.enum(["pc", "npc"]),
  controlledBy: z.literal("ai").optional(),
  className: shortLabel.optional(),
  species: shortLabel.optional(),
  level: z.number().int().min(1).max(20).optional(),
})
export type TranscriptCharacter = z.infer<typeof transcriptCharacterSchema>

export const transcriptRoundSchema = z.object({
  order: z.number().int().min(1).max(10_000),
  encounterId: shortId,
  encounterTitle: shortLabel.optional(),
  sceneRound: z.number().int().min(1).max(10_000).optional(),
  mode: z.enum(["exploration", "combat"]).optional(),
  startedAt: z.number().int().min(0).optional(),
  completedAt: z.number().int().min(0).optional(),
  gmLatencyMs: z.number().int().min(0).max(600_000).optional(),
  provider: shortLabel.optional(),
  model: shortLabel.optional(),
  effort: shortLabel.optional(),
  story: z.array(storyBeatSchema).max(250),
  transition: z
    .object({
      fromEncounterId: shortId,
      toEncounterId: shortId,
    })
    .optional(),
})
export type TranscriptRound = z.infer<typeof transcriptRoundSchema>

export const transcriptErrorMarkerSchema = z.object({
  ts: z.number().int().min(0),
  roundOrder: z.number().int().min(0).max(10_000).optional(),
  encounterId: shortId.optional(),
  category: errorCategorySchema,
  code: z.string().trim().min(1).max(80),
  message: z.string().trim().min(1).max(500),
})
export type TranscriptErrorMarker = z.infer<typeof transcriptErrorMarkerSchema>

export const sharedTranscriptSchema = z
  .object({
    schemaVersion: z.literal(TELEMETRY_SCHEMA_VERSION),
    sessionId: uuidLike,
    installationId: uuidLike,
    saveId: uuidLike,
    capturedAt: z.number().int().min(1_577_836_800_000),
    // Solo desktop sessions only; multiplayer is rejected until per-participant consent exists.
    mode: z.literal("solo"),
    appVersion: z.string().trim().min(1).max(40),
    adventureId: shortId,
    settingId: shortId.default("realm-of-myr"),
    adventureTitle: z.string().trim().min(1).max(160),
    difficulty: shortLabel.optional(),
    provider: shortLabel,
    model: shortLabel.optional(),
    effort: shortLabel.optional(),
    ended: z.boolean(),
    outcome: z.enum(SESSION_OUTCOMES),
    characters: z.array(transcriptCharacterSchema).max(80),
    rounds: z.array(transcriptRoundSchema).min(1).max(500),
    errorMarkers: z.array(transcriptErrorMarkerSchema).max(100).optional(),
  })
  .strict()
export type SharedTranscriptV1 = z.infer<typeof sharedTranscriptSchema>

export const deleteInstallationRequestSchema = z
  .object({
    schemaVersion: z.literal(TELEMETRY_SCHEMA_VERSION),
    installationId: uuidLike,
    reason: z.string().trim().max(120).optional(),
  })
  .strict()
export type DeleteInstallationRequest = z.infer<typeof deleteInstallationRequestSchema>

export const diagnosticEntrySchema = z.object({
  id: uuidLike,
  ts: z.number().int().min(0),
  category: errorCategorySchema,
  code: z.string().trim().min(1).max(80),
  severity: z.enum(ERROR_SEVERITIES),
  message: z.string().trim().min(1).max(500),
  source: z.string().trim().min(1).max(100),
  fingerprint: z.string().trim().min(1).max(160),
  encounterId: shortId.optional(),
  turnOrder: z.number().int().min(0).max(10_000).optional(),
  assetPath: z.string().trim().max(240).optional(),
  graphicsTier: z.enum(GRAPHICS_TIERS).optional(),
  recoverable: z.boolean().default(true),
  stack: z.string().trim().max(2000).optional(),
  context: diagnosticContextSchema.optional(),
})
export type DiagnosticEntry = z.infer<typeof diagnosticEntrySchema>

export const diagnosticExportSchema = z.object({
  schemaVersion: z.literal(TELEMETRY_SCHEMA_VERSION),
  exportedAt: z.number().int().min(0),
  appVersion: z.string().trim().max(40),
  os: z.string().trim().max(32),
  osVersion: z.string().trim().max(48).optional(),
  arch: z.string().trim().max(32),
  gpuRenderer: z.string().trim().max(120).optional(),
  sessionId: uuidLike.optional(),
  adventureId: shortId.optional(),
  encounterId: shortId.optional(),
  graphicsTier: z.enum(GRAPHICS_TIERS).optional(),
  playbackSpeed: z.enum(PLAYBACK_SPEEDS).optional(),
  provider: shortLabel.optional(),
  model: shortLabel.optional(),
  entries: z.array(diagnosticEntrySchema).max(MAX_DIAGNOSTIC_BUFFER_ENTRIES),
})
export type DiagnosticExport = z.infer<typeof diagnosticExportSchema>
