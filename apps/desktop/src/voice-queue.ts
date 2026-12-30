// The host's clips go up one at a time, in the order the story reads them. Each belongs to a scope, the game, turn and
// voice it was said for. Entering another scope aborts the clip being made and drops the rest still queued, so a voice
// change, a new turn or leaving the game never leaves stale sentences ahead of the ones guests are waiting on. The same
// scope again, as a turn's story grows, keeps what is queued.
export function voiceQueue() {
  let chain: Promise<void> = Promise.resolve()
  let current: { key: string; abort: AbortController } | null = null
  return {
    enter(key: string | null): AbortSignal | null {
      if (current?.key === key) return current.abort.signal
      current?.abort.abort()
      current = key === null ? null : { key, abort: new AbortController() }
      return current?.abort.signal ?? null
    },
    add(signal: AbortSignal, job: (signal: AbortSignal) => Promise<void>) {
      // A clip that fails, even as it starts, never holds up the ones after it.
      chain = chain.then(() => (signal.aborted ? undefined : job(signal))).catch(() => {})
    },
    idle: () => chain,
  }
}
