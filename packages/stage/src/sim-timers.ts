// Frame-stepped timer queue driven by Stage.step(dt), so stage waits pause with rendering
// (tab hidden, offscreen, paused) and stay locked to clamped dt / hit-stop frames.
export interface TimerHandle {
  cancel(): void
}

interface Entry {
  due: number
  fire: () => void
  onCancel?: () => void
  alive: boolean
}

export class SimTimers {
  private readonly entries = new Set<Entry>()
  private now = 0

  get size(): number {
    return this.entries.size
  }

  /** Schedules `fire` after `seconds` of accumulated `tick(dt)` time. Zero or negative fires on the next `tick`. */
  schedule(seconds: number, fire: () => void, onCancel?: () => void): TimerHandle {
    const entry: Entry = { due: this.now + Math.max(0, seconds), fire, onCancel, alive: true }
    this.entries.add(entry)
    return {
      cancel: () => {
        if (!entry.alive) return
        entry.alive = false
        this.entries.delete(entry)
        entry.onCancel?.()
      },
    }
  }

  /** Resolves `true` once `seconds` of `tick(dt)` time has elapsed, or `false` if cancelled/cleared first. */
  wait(seconds: number): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      this.schedule(
        seconds,
        () => resolve(true),
        () => resolve(false)
      )
    })
  }

  /** Advances all live timers by `dt` seconds and fires those whose due time has been reached. */
  tick(dt: number): void {
    if (dt < 0) return
    this.now += dt
    if (!this.entries.size) return
    for (const entry of [...this.entries]) {
      if (!entry.alive) continue
      if (entry.due <= this.now + 1e-9) {
        entry.alive = false
        this.entries.delete(entry)
        entry.fire()
      }
    }
  }

  /** Cancels every pending timer, invoking each `onCancel` hook once. */
  clear(): void {
    for (const entry of [...this.entries]) {
      if (!entry.alive) continue
      entry.alive = false
      this.entries.delete(entry)
      entry.onCancel?.()
    }
  }
}
