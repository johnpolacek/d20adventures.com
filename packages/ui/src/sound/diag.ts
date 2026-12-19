// Lightweight audio diagnostics bus shared by @d20/ui sound modules.
// Keeps a small in-memory ring buffer (inspectable in DevTools via window.__d20AudioDiag) and forwards events to an
// optional sink installed by the host app (e.g. apps/desktop/src/audio-diag.ts -> apps/desktop/.logs/audio.log).

export type AudioDiagDetail = Record<string, unknown>
export type AudioDiagEvent = { ts: number; kind: string; detail: AudioDiagDetail }
export type AudioDiagSink = (event: AudioDiagEvent) => void

const MAX_EVENTS = 250
const events: AudioDiagEvent[] = []
let sink: AudioDiagSink | null = null

export function setAudioDiagSink(next: AudioDiagSink | null): () => void {
  sink = next
  return () => {
    if (sink === next) sink = null
  }
}

export function getAudioDiagLog(): readonly AudioDiagEvent[] {
  return events
}

export function clearAudioDiagLog(): void {
  events.length = 0
}

export function audioDiag(kind: string, detail: AudioDiagDetail = {}): void {
  const event: AudioDiagEvent = { ts: Date.now(), kind, detail }
  events.push(event)
  if (events.length > MAX_EVENTS) events.shift()
  if (sink) {
    try {
      sink(event)
    } catch {
      // Diagnostic logging must never disrupt audio playback.
    }
  }
}

function formatValue(v: unknown): string {
  if (typeof v === "number") return Number.isInteger(v) ? String(v) : Number.isFinite(v) ? v.toFixed(3).replace(/\.?0+$/, "") : String(v)
  if (typeof v === "boolean") return v ? "true" : "false"
  if (typeof v === "string") {
    const clean = v.replace(/\s+/g, " ").trim()
    return /[\s=]/.test(clean) ? JSON.stringify(clean) : clean
  }
  if (Array.isArray(v)) return `[${v.map((item) => (typeof item === "string" || typeof item === "number" ? String(item) : JSON.stringify(item))).join(",")}]`
  return JSON.stringify(v)
}

export function formatAudioDiag(event: AudioDiagEvent): string {
  const iso = new Date(event.ts).toISOString()
  const parts: string[] = [iso, event.kind]
  for (const [k, v] of Object.entries(event.detail)) {
    if (v === undefined) continue
    parts.push(`${k}=${formatValue(v)}`)
  }
  return parts.join(" ")
}

if (typeof window !== "undefined") {
  ;(window as unknown as { __d20AudioDiag?: { events: () => readonly AudioDiagEvent[]; dump: () => string } }).__d20AudioDiag = {
    events: getAudioDiagLog,
    dump: () => events.map(formatAudioDiag).join("\n"),
  }
}
