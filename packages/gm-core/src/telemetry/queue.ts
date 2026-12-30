import {
  MAX_BATCH_EVENTS,
  MAX_QUEUE_EVENTS,
  MAX_QUEUE_TRANSCRIPTS,
  type PlaytestConsent,
  type PlaytestEvent,
  type SharedTranscriptV1,
} from "./schema"

export type QueueDeliveryResult =
  | { ok: true }
  | { ok: false; retryable: boolean; status?: number; retryAfterMs?: number; error?: string }

export type QueueTransport = {
  sendEvents: (events: PlaytestEvent[]) => Promise<QueueDeliveryResult>
  sendTranscript: (transcript: SharedTranscriptV1) => Promise<QueueDeliveryResult>
}

export type PlaytestQueueSnapshot = {
  version: 1
  events: PlaytestEvent[]
  transcripts: SharedTranscriptV1[]
  eventsRetryAt: number
  eventsAttempts: number
  transcriptsRetryAt: number
  transcriptsAttempts: number
  lastUploadedAt?: number
  lastError?: string
}

export type PlaytestQueueStatus = {
  pendingEvents: number
  pendingTranscripts: number
  eventsRetryAt: number
  transcriptsRetryAt: number
  lastUploadedAt?: number
  lastError?: string
}

const DEFAULT_BASE_BACKOFF_MS = 15_000
const DEFAULT_MAX_BACKOFF_MS = 30 * 60_000

export function computeBackoffMs(attempt: number, baseMs = DEFAULT_BASE_BACKOFF_MS, maxMs = DEFAULT_MAX_BACKOFF_MS): number {
  const clamped = Math.max(0, Math.min(attempt, 10))
  return Math.min(maxMs, baseMs * 2 ** clamped)
}

/**
 * Bounded, offline-safe, dual-channel local queue.
 *
 * Guarantees:
 * - Stats/diagnostics and transcripts are independently gated by consent.
 * - Withdrawing consent for one channel immediately discards queued data for that channel only.
 * - Deduplicates queued events by `eventId` and transcripts by `sessionId` (keeping latest snapshot).
 * - Never throws during flush; failed retryable uploads back off exponentially without blocking gameplay.
 */
export class PlaytestQueue {
  private consent: PlaytestConsent
  private events: PlaytestEvent[]
  private transcripts: SharedTranscriptV1[]
  private eventsRetryAt: number
  private eventsAttempts: number
  private transcriptsRetryAt: number
  private transcriptsAttempts: number
  private lastUploadedAt?: number
  private lastError?: string
  private readonly maxEvents: number
  private readonly maxTranscripts: number
  private readonly batchSize: number
  private readonly baseBackoffMs: number
  private readonly maxBackoffMs: number

  constructor(options?: {
    consent?: PlaytestConsent
    snapshot?: Partial<PlaytestQueueSnapshot>
    maxEvents?: number
    maxTranscripts?: number
    batchSize?: number
    baseBackoffMs?: number
    maxBackoffMs?: number
  }) {
    this.consent = {
      statsAndDiagnostics: Boolean(options?.consent?.statsAndDiagnostics),
      transcripts: Boolean(options?.consent?.transcripts),
    }
    this.maxEvents = options?.maxEvents ?? MAX_QUEUE_EVENTS
    this.maxTranscripts = options?.maxTranscripts ?? MAX_QUEUE_TRANSCRIPTS
    this.batchSize = Math.min(options?.batchSize ?? 50, MAX_BATCH_EVENTS)
    this.baseBackoffMs = options?.baseBackoffMs ?? DEFAULT_BASE_BACKOFF_MS
    this.maxBackoffMs = options?.maxBackoffMs ?? DEFAULT_MAX_BACKOFF_MS

    const snap = options?.snapshot
    this.events = this.consent.statsAndDiagnostics && Array.isArray(snap?.events) ? snap.events.slice(-this.maxEvents) : []
    this.transcripts =
      this.consent.transcripts && Array.isArray(snap?.transcripts)
        ? snap.transcripts.filter((t) => t.mode === "solo").slice(-this.maxTranscripts)
        : []
    this.eventsRetryAt = typeof snap?.eventsRetryAt === "number" ? snap.eventsRetryAt : 0
    this.eventsAttempts = typeof snap?.eventsAttempts === "number" ? snap.eventsAttempts : 0
    this.transcriptsRetryAt = typeof snap?.transcriptsRetryAt === "number" ? snap.transcriptsRetryAt : 0
    this.transcriptsAttempts = typeof snap?.transcriptsAttempts === "number" ? snap.transcriptsAttempts : 0
    this.lastUploadedAt = typeof snap?.lastUploadedAt === "number" ? snap.lastUploadedAt : undefined
    this.lastError = typeof snap?.lastError === "string" ? snap.lastError : undefined
  }

  getConsent(): PlaytestConsent {
    return { ...this.consent }
  }

  /**
   * Updates consent and immediately purges any pending queued data for channels that were turned off.
   */
  setConsent(next: PlaytestConsent): { droppedEvents: number; droppedTranscripts: number } {
    let droppedEvents = 0
    let droppedTranscripts = 0
    this.consent = {
      statsAndDiagnostics: Boolean(next.statsAndDiagnostics),
      transcripts: Boolean(next.transcripts),
    }
    if (!this.consent.statsAndDiagnostics) {
      droppedEvents = this.events.length
      this.events = []
      this.eventsRetryAt = 0
      this.eventsAttempts = 0
    }
    if (!this.consent.transcripts) {
      droppedTranscripts = this.transcripts.length
      this.transcripts = []
      this.transcriptsRetryAt = 0
      this.transcriptsAttempts = 0
    }
    if (!this.consent.statsAndDiagnostics && !this.consent.transcripts) {
      this.lastError = undefined
    }
    return { droppedEvents, droppedTranscripts }
  }

  enqueueEvent(event: PlaytestEvent): boolean {
    if (!this.consent.statsAndDiagnostics) return false
    if (this.events.some((e) => e.eventId === event.eventId)) return false
    this.events.push(event)
    if (this.events.length > this.maxEvents) {
      this.events.splice(0, this.events.length - this.maxEvents)
    }
    return true
  }

  enqueueEvents(events: readonly PlaytestEvent[]): number {
    let added = 0
    for (const event of events) {
      if (this.enqueueEvent(event)) added++
    }
    return added
  }

  enqueueTranscript(transcript: SharedTranscriptV1): boolean {
    if (!this.consent.transcripts) return false
    if (transcript.mode !== "solo") return false
    const idx = this.transcripts.findIndex((t) => t.sessionId === transcript.sessionId)
    if (idx >= 0) {
      this.transcripts[idx] = transcript
    } else {
      this.transcripts.push(transcript)
      if (this.transcripts.length > this.maxTranscripts) {
        this.transcripts.splice(0, this.transcripts.length - this.maxTranscripts)
      }
    }
    return true
  }

  clearAll(): void {
    this.events = []
    this.transcripts = []
    this.eventsRetryAt = 0
    this.eventsAttempts = 0
    this.transcriptsRetryAt = 0
    this.transcriptsAttempts = 0
    this.lastError = undefined
  }

  status(): PlaytestQueueStatus {
    return {
      pendingEvents: this.events.length,
      pendingTranscripts: this.transcripts.length,
      eventsRetryAt: this.eventsRetryAt,
      transcriptsRetryAt: this.transcriptsRetryAt,
      lastUploadedAt: this.lastUploadedAt,
      lastError: this.lastError,
    }
  }

  snapshot(): PlaytestQueueSnapshot {
    return {
      version: 1,
      events: [...this.events],
      transcripts: [...this.transcripts],
      eventsRetryAt: this.eventsRetryAt,
      eventsAttempts: this.eventsAttempts,
      transcriptsRetryAt: this.transcriptsRetryAt,
      transcriptsAttempts: this.transcriptsAttempts,
      ...(this.lastUploadedAt !== undefined ? { lastUploadedAt: this.lastUploadedAt } : {}),
      ...(this.lastError !== undefined ? { lastError: this.lastError } : {}),
    }
  }

  async flush(
    transport: QueueTransport,
    options?: { now?: number; force?: boolean; maxBatches?: number }
  ): Promise<{ sentEvents: number; sentTranscripts: number; droppedEvents: number; droppedTranscripts: number }> {
    const now = options?.now ?? Date.now()
    const force = Boolean(options?.force)
    const maxBatches = options?.maxBatches ?? 5
    let sentEvents = 0
    let sentTranscripts = 0
    let droppedEvents = 0
    let droppedTranscripts = 0

    if (this.consent.statsAndDiagnostics && this.events.length > 0 && (force || now >= this.eventsRetryAt)) {
      let batches = 0
      let size = this.batchSize
      while (this.events.length > 0 && batches < maxBatches && this.consent.statsAndDiagnostics) {
        const batch = this.events.slice(0, size)
        let result: QueueDeliveryResult
        try {
          result = await transport.sendEvents(batch)
        } catch (err) {
          result = { ok: false, retryable: true, error: err instanceof Error ? err.message : "Network error" }
        }
        if (!result.ok && result.status === 413 && batch.length > 1) {
          // Too much at once, though each may be fine alone. Only one too large by itself is dropped.
          size = Math.ceil(batch.length / 2)
          continue
        }
        batches++
        if (result.ok) {
          this.events.splice(0, batch.length)
          sentEvents += batch.length
          this.eventsAttempts = 0
          this.eventsRetryAt = 0
          this.lastUploadedAt = now
          this.lastError = undefined
        } else if (!result.retryable) {
          // Permanent rejection (4xx schema/size error): discard bad batch so later events aren't blocked.
          this.events.splice(0, batch.length)
          droppedEvents += batch.length
          this.lastError = result.error ?? `Rejected (${result.status ?? "4xx"})`
        } else {
          const delay = result.retryAfterMs ?? computeBackoffMs(this.eventsAttempts, this.baseBackoffMs, this.maxBackoffMs)
          this.eventsAttempts++
          this.eventsRetryAt = now + delay
          this.lastError = result.error ?? "Upload deferred"
          break
        }
      }
    }

    if (this.consent.transcripts && this.transcripts.length > 0 && (force || now >= this.transcriptsRetryAt)) {
      let sentCount = 0
      while (this.transcripts.length > 0 && sentCount < 3 && this.consent.transcripts) {
        sentCount++
        const item = this.transcripts[0]!
        let result: QueueDeliveryResult
        try {
          result = await transport.sendTranscript(item)
        } catch (err) {
          result = { ok: false, retryable: true, error: err instanceof Error ? err.message : "Network error" }
        }
        if (result.ok) {
          this.transcripts.shift()
          sentTranscripts++
          this.transcriptsAttempts = 0
          this.transcriptsRetryAt = 0
          this.lastUploadedAt = now
          this.lastError = undefined
        } else if (!result.retryable) {
          this.transcripts.shift()
          droppedTranscripts++
          this.lastError = result.error ?? `Rejected (${result.status ?? "4xx"})`
        } else {
          const delay = result.retryAfterMs ?? computeBackoffMs(this.transcriptsAttempts, this.baseBackoffMs, this.maxBackoffMs)
          this.transcriptsAttempts++
          this.transcriptsRetryAt = now + delay
          this.lastError = result.error ?? "Upload deferred"
          break
        }
      }
    }

    return { sentEvents, sentTranscripts, droppedEvents, droppedTranscripts }
  }
}
