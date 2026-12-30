// The pace of a poll loop. It polls at `baseMs` while what it reads keeps changing or work is under way, then slows,
// doubling up to `maxMs` while nothing changes. A hidden page does not poll at all, and showing or focusing it again
// polls at once. `wake()` polls at once too, after a local action that will change what the poll reads.
// With `idle`, a loop that has read nothing new for `afterMs` slows on to `maxMs`, until `stir()` or a change.
export class PollPace {
  private quiet = 0
  private busyAt = Date.now()
  private waker: (() => void) | null = null
  // Asked to poll at once while a poll was under way, which may have read what was there before.
  private woken = false

  constructor(
    readonly baseMs: number,
    readonly maxMs: number,
    readonly idle?: { afterMs: number; maxMs: number }
  ) {}

  get idling(): boolean {
    return Boolean(this.idle && Date.now() - this.busyAt >= this.idle.afterMs)
  }

  /** Polls at once if the loop has gone idle, as someone is back or work has begun. */
  stir() {
    if (this.idling) this.wake()
  }

  private restart() {
    this.quiet = 0
    this.busyAt = Date.now()
  }

  /** The pause after a poll. A busy poll keeps the base pace. Two quiet polls pass at it before the pace slows. */
  next(busy: boolean): number {
    if (busy) {
      this.restart()
      return this.baseMs
    }
    this.quiet++
    return Math.min(this.idling ? this.idle!.maxMs : this.maxMs, this.baseMs * 2 ** Math.max(0, this.quiet - 2))
  }

  /** Back to the base pace, ending the pause under way. Called during a poll, it skips the pause after it. */
  wake() {
    this.restart()
    if (this.waker) this.waker()
    else this.woken = true
  }

  /** Waits out the pause after a poll. False once `signal` aborts. */
  after(busy: boolean, signal: AbortSignal): Promise<boolean> {
    return this.wait(this.next(busy), signal)
  }

  wait(ms: number, signal: AbortSignal): Promise<boolean> {
    if (signal.aborted) return Promise.resolve(false)
    if (this.woken) {
      this.woken = false
      return Promise.resolve(true)
    }
    const doc = typeof document === "undefined" ? null : document
    const win = typeof window === "undefined" ? null : window
    return new Promise((resolve) => {
      let timer: ReturnType<typeof setTimeout> | null = null
      const finish = (ok: boolean) => {
        if (timer !== null) clearTimeout(timer)
        doc?.removeEventListener("visibilitychange", onShown)
        win?.removeEventListener("focus", onShown)
        signal.removeEventListener("abort", onAbort)
        if (this.waker === onWake) this.waker = null
        resolve(ok)
      }
      const onAbort = () => finish(false)
      const onWake = () => finish(true)
      const onShown = () => {
        if (doc?.visibilityState === "hidden") return
        this.restart()
        finish(true)
      }
      // A page hidden when the pause ends waits to be shown.
      timer = setTimeout(() => {
        timer = null
        if (doc?.visibilityState !== "hidden") finish(true)
      }, Math.max(0, ms))
      doc?.addEventListener("visibilitychange", onShown)
      win?.addEventListener("focus", onShown)
      signal.addEventListener("abort", onAbort, { once: true })
      this.waker = onWake
    })
  }
}
