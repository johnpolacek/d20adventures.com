import {
  MAX_DIAGNOSTIC_BUFFER_BYTES,
  MAX_DIAGNOSTIC_BUFFER_ENTRIES,
  TELEMETRY_SCHEMA_VERSION,
  sanitizeDiagnosticEntry,
  type DiagnosticEntry,
  type DiagnosticExport,
  type ErrorCategory,
  type ErrorSeverity,
  type GraphicsTier,
  type PlaybackSpeed,
} from "@d20/gm-core/telemetry"
import { onStageDiagnostic } from "@d20/stage/diagnostics"

const STORAGE_KEY = "d20.diagnostics.buffer.v1"

export type DiagnosticSceneContext = {
  adventureId?: string
  encounterId?: string
  turnOrder?: number
  graphicsTier?: GraphicsTier
  playbackSpeed?: PlaybackSpeed
  provider?: string
  model?: string
  sessionId?: string
}

type DiagnosticSubscriber = (entries: readonly DiagnosticEntry[]) => void
type DiagnosticSink = (entry: DiagnosticEntry) => void

let entries: DiagnosticEntry[] = []
let loaded = false
let installedStageHook = false
let sceneContext: DiagnosticSceneContext = {}
const subscribers = new Set<DiagnosticSubscriber>()
const sinks = new Set<DiagnosticSink>()
let seqCounter = 0

function makeDiagId(): string {
  seqCounter++
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return `diag_${crypto.randomUUID().replace(/-/g, "")}`
    }
  } catch {}
  return `diag_${Date.now().toString(36)}_${seqCounter}`
}

function loadFromStorage() {
  if (loaded) return
  loaded = true
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY)
    if (!raw) return
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed)) {
      entries = parsed.slice(-MAX_DIAGNOSTIC_BUFFER_ENTRIES)
    }
  } catch {
    entries = []
  }
}

function persistToStorage() {
  try {
    let serialized = JSON.stringify(entries)
    while (serialized.length > MAX_DIAGNOSTIC_BUFFER_BYTES && entries.length > 1) {
      entries.shift()
      serialized = JSON.stringify(entries)
    }
    globalThis.localStorage?.setItem(STORAGE_KEY, serialized)
  } catch {}
}

function notify() {
  const copy = [...entries]
  for (const sub of subscribers) {
    try {
      sub(copy)
    } catch {}
  }
}

export function setDiagnosticSceneContext(partial: Partial<DiagnosticSceneContext>): void {
  sceneContext = { ...sceneContext, ...partial }
}

export function clearDiagnosticSceneContext(): void {
  sceneContext = {}
}

export function recordDiagnostic(input: {
  source: string
  message: string
  category?: ErrorCategory
  code?: string
  severity?: ErrorSeverity
  encounterId?: string
  turnOrder?: number
  assetPath?: string
  graphicsTier?: GraphicsTier
  recoverable?: boolean
  stack?: string
  context?: Record<string, unknown>
  ts?: number
}): DiagnosticEntry {
  loadFromStorage()
  const entry = sanitizeDiagnosticEntry({
    id: makeDiagId(),
    ts: input.ts ?? Date.now(),
    source: input.source,
    message: input.message,
    category: input.category,
    code: input.code,
    severity: input.severity,
    encounterId: input.encounterId ?? sceneContext.encounterId,
    turnOrder: input.turnOrder ?? sceneContext.turnOrder,
    assetPath: input.assetPath,
    graphicsTier: input.graphicsTier ?? sceneContext.graphicsTier,
    recoverable: input.recoverable,
    stack: input.stack,
    context: {
      ...(sceneContext.adventureId ? { adventure: sceneContext.adventureId } : {}),
      ...(input.context ?? {}),
    },
  })

  // Deduplicate identical consecutive bursts within 5 seconds so hot render loops never flood the ring buffer.
  const last = entries[entries.length - 1]
  if (last && last.fingerprint === entry.fingerprint && entry.ts - last.ts < 5_000) {
    return last
  }

  entries.push(entry)
  if (entries.length > MAX_DIAGNOSTIC_BUFFER_ENTRIES) {
    entries.splice(0, entries.length - MAX_DIAGNOSTIC_BUFFER_ENTRIES)
  }
  persistToStorage()
  notify()

  for (const sink of sinks) {
    try {
      sink(entry)
    } catch {}
  }
  return entry
}

export function getDiagnostics(): DiagnosticEntry[] {
  loadFromStorage()
  return [...entries]
}

export function clearDiagnostics(): void {
  loaded = true
  entries = []
  try {
    globalThis.localStorage?.removeItem(STORAGE_KEY)
  } catch {}
  notify()
}

export function subscribeDiagnostics(fn: DiagnosticSubscriber): () => void {
  loadFromStorage()
  subscribers.add(fn)
  return () => {
    subscribers.delete(fn)
  }
}

export function registerDiagnosticSink(fn: DiagnosticSink): () => void {
  sinks.add(fn)
  return () => {
    sinks.delete(fn)
  }
}

export function installStageDiagnosticCapture(): () => void {
  if (installedStageHook) return () => {}
  installedStageHook = true
  const unsub = onStageDiagnostic((ev) => {
    recordDiagnostic({
      category: ev.category,
      code: ev.code,
      severity: ev.severity,
      source: ev.source,
      message: ev.message,
      assetPath: ev.assetPath,
      recoverable: ev.recoverable,
      stack: ev.stack,
      context: ev.context,
    })
  })
  return () => {
    installedStageHook = false
    unsub()
  }
}

export function exportDiagnosticsBundle(meta: {
  appVersion: string
  os: string
  osVersion?: string
  arch: string
  gpuRenderer?: string
  sessionId?: string
}): DiagnosticExport {
  loadFromStorage()
  return {
    schemaVersion: TELEMETRY_SCHEMA_VERSION,
    exportedAt: Date.now(),
    appVersion: meta.appVersion,
    os: meta.os,
    ...(meta.osVersion ? { osVersion: meta.osVersion } : {}),
    arch: meta.arch,
    ...(meta.gpuRenderer ? { gpuRenderer: meta.gpuRenderer } : {}),
    ...(meta.sessionId || sceneContext.sessionId ? { sessionId: meta.sessionId ?? sceneContext.sessionId } : {}),
    ...(sceneContext.adventureId ? { adventureId: sceneContext.adventureId } : {}),
    ...(sceneContext.encounterId ? { encounterId: sceneContext.encounterId } : {}),
    ...(sceneContext.graphicsTier ? { graphicsTier: sceneContext.graphicsTier } : {}),
    ...(sceneContext.playbackSpeed ? { playbackSpeed: sceneContext.playbackSpeed } : {}),
    ...(sceneContext.provider ? { provider: sceneContext.provider } : {}),
    ...(sceneContext.model ? { model: sceneContext.model } : {}),
    entries: [...entries],
  }
}

/**
 * Formats a compact sanitized diagnostics snippet (<= 15,000 chars) suitable for attaching to voluntary player feedback.
 */
export function formatDiagnosticsForFeedback(meta: {
  appVersion: string
  os: string
  osVersion?: string
  arch: string
  gpuRenderer?: string
  sessionId?: string
}): string {
  const full = exportDiagnosticsBundle(meta)
  const sliceCounts = [30, 15, 8, 4, 0]
  for (const count of sliceCounts) {
    const compact: DiagnosticExport = {
      ...full,
      entries: full.entries.slice(-count).map((e) => ({
        ...e,
        ...(e.stack ? { stack: e.stack.slice(0, 600) } : {}),
      })),
    }
    const text = JSON.stringify(compact, null, 2)
    if (text.length <= 15_000) return text
  }
  return JSON.stringify({ ...full, entries: [] }, null, 2).slice(0, 15_000)
}
