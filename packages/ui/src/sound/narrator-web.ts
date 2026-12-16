"use client"

import type { NarratorClip, NarratorDownload, NarratorEngine } from "./narrator"

// The narrator engine for a browser (narrator-worker.ts). Only where the graphics card can run it: without WebGPU it is
// slower than speech. A browser without one still gets the engine, which says it is not supported, so the setting can
// tell the player why there is no narrator.

// The voice's size as the player is told it, and where transformers.js keeps it once fetched.
const MEGABYTES = 330
const MODEL = "Kokoro-82M-v1.0-ONNX"
const CACHE = "transformers-cache"
// A browser that never answers about its graphics card has none, as far as the narrator goes.
const ADAPTER_MS = 2500

let share: number | null = null
const listeners = new Set<() => void>()
const tell = (s: number | null) => {
  share = s
  for (const l of listeners) l()
}
// How much of the voice has downloaded, 0 to 1, while it does. Null before and after.
export const voiceDownload = () => share
export function onVoiceDownload(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export interface NarratorWorkerLike {
  onmessage: ((e: MessageEvent) => void) | null
  onerror: ((e: ErrorEvent) => void) | null
  onmessageerror: ((e: MessageEvent) => void) | null
  postMessage: (msg: unknown) => void
  terminate: () => void
}

export type WebNarratorState =
  | { kind: "idle" }
  | { kind: "loading"; worker: NarratorWorkerLike; ready: Promise<void>; settle: { resolve: () => void; reject: (e: Error) => void } }
  | { kind: "ready"; worker: NarratorWorkerLike }
  | { kind: "failed"; error: Error }

export interface BrowserNarratorDeps {
  createWorker: () => NarratorWorkerLike
  requestAdapter: () => Promise<unknown>
  // Whether the voice is already kept in this browser. Never, when not given.
  cached?: () => Promise<boolean>
}

async function voiceCached(): Promise<boolean> {
  try {
    if (typeof caches === "undefined" || !(await caches.has(CACHE))) return false
    const kept = await (await caches.open(CACHE)).keys()
    return kept.some((r) => r.url.includes(MODEL) && r.url.endsWith(".onnx"))
  } catch {
    return false
  }
}

export function createBrowserNarrator(deps: BrowserNarratorDeps): NarratorEngine & { state: () => WebNarratorState; download: NarratorDownload } {
  let state: WebNarratorState = { kind: "idle" }
  let next = 0
  const waiting = new Map<number, { resolve: (c: NarratorClip) => void; reject: (e: Error) => void }>()

  const failWorker = (error: Error) => {
    const prev = state
    state = { kind: "failed", error }
    tell(null)
    if (prev.kind === "loading") {
      prev.settle.reject(error)
      prev.worker.terminate()
    } else if (prev.kind === "ready") {
      prev.worker.terminate()
    }
    const pending = [...waiting.values()]
    waiting.clear()
    for (const p of pending) p.reject(error)
  }

  const spawnWorker = (): NarratorWorkerLike => {
    const w = deps.createWorker()
    w.onmessage = (e) => {
      const m = e.data as
        | { type: "progress"; share: number }
        | { type: "ready" }
        | { type: "failed"; error?: string }
        | { type: "spoken"; id: number; audio?: Float32Array; rate?: number; error?: string }
      if (m.type === "progress") {
        tell(m.share)
      } else if (m.type === "ready") {
        tell(null)
        if (state.kind === "loading" && state.worker === w) {
          const { settle } = state
          state = { kind: "ready", worker: w }
          settle.resolve()
        }
      } else if (m.type === "failed") {
        if ((state.kind === "loading" || state.kind === "ready") && state.worker === w) {
          failWorker(new Error(m.error ?? "Narrator worker failed."))
        }
      } else if (m.type === "spoken") {
        const p = waiting.get(m.id)
        waiting.delete(m.id)
        if (m.audio && m.rate !== undefined) p?.resolve({ audio: m.audio, rate: m.rate })
        else p?.reject(new Error(m.error ?? "The narrator said nothing."))
      }
    }
    w.onerror = (e) => {
      const msg = e?.message || (e?.error instanceof Error ? e.error.message : "Narrator worker crashed.")
      failWorker(new Error(msg))
    }
    w.onmessageerror = () => {
      failWorker(new Error("Narrator worker message deserialization failed."))
    }
    return w
  }

  const currentState = () => state

  // Asked once: the answer does not change while the page is up.
  let supported: Promise<boolean> | null = null
  const download: NarratorDownload = {
    megabytes: MEGABYTES,
    share: voiceDownload,
    onShare: onVoiceDownload,
    supported: () =>
      (supported ??= Promise.race([
        deps.requestAdapter().then(Boolean, () => false),
        new Promise<boolean>((r) => setTimeout(() => r(false), ADAPTER_MS)),
      ])),
    cached: () => (deps.cached ? deps.cached() : Promise.resolve(false)),
    cancel: () => {
      if (state.kind !== "loading") return
      const prev = state
      state = { kind: "idle" }
      tell(null)
      prev.settle.reject(new Error("Narrator load cancelled."))
      prev.worker.terminate()
    },
  }
  const activeWorker = (): NarratorWorkerLike | null => (state.kind === "loading" || state.kind === "ready" ? state.worker : null)

  return {
    state: () => state,
    download,
    load: () => {
      if (state.kind === "ready") return Promise.resolve()
      if (state.kind === "loading") return state.ready
      const worker = spawnWorker()
      let resolveReady!: () => void
      let rejectReady!: (e: Error) => void
      const loadedPromise = new Promise<void>((resolve, reject) => {
        resolveReady = resolve
        rejectReady = reject
      })
      // A load that fails or is stopped before the worker is asked never waits on this.
      loadedPromise.catch(() => {})
      const ready = (async () => {
        // A browser that names WebGPU but has no adapter for it, as some do, has no narrator either.
        if (!(await deps.requestAdapter().catch(() => null))) {
          const err = new Error("No graphics card for the narrator.")
          failWorker(err)
          throw err
        }
        const cur = currentState()
        if (cur.kind !== "loading" || cur.worker !== worker) {
          throw cur.kind === "failed" ? cur.error : new Error("Narrator load cancelled.")
        }
        tell(0)
        worker.postMessage({ type: "load" })
        await loadedPromise
      })()
      state = { kind: "loading", worker, ready, settle: { resolve: resolveReady, reject: rejectReady } }
      return ready
    },
    say: (text, voice) =>
      new Promise<NarratorClip>((resolve, reject) => {
        const w = activeWorker()
        if (!w) {
          reject(state.kind === "failed" ? state.error : new Error("Narrator worker is not loaded."))
          return
        }
        const id = next++
        waiting.set(id, { resolve, reject })
        w.postMessage({ type: "speak", id, text, voice })
      }),
    names: async (list) => {
      const w = activeWorker()
      if (w) w.postMessage({ type: "names", names: list })
    },
  }
}

export function browserNarrator(): NarratorEngine | null {
  if (typeof Worker === "undefined" || typeof navigator === "undefined") return null
  const gpu = (navigator as Navigator & { gpu?: { requestAdapter: () => Promise<unknown> } }).gpu
  return createBrowserNarrator({
    createWorker: () => new Worker(new URL("./narrator-worker.ts", import.meta.url), { type: "module" }) as unknown as NarratorWorkerLike,
    requestAdapter: () => (gpu ? gpu.requestAdapter() : Promise.resolve(null)),
    cached: voiceCached,
  })
}
