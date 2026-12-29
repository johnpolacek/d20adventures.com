// How smoothly frames came, as someone watching felt it: every gap between two frames, kept as a few running numbers.
// The stage counts its own frames in one (stage.framePace), and watchLoad counts the page's while a scene is built and there
// is no stage yet. Both are read by the player stats (apps/desktop/src/scene-stats.ts) and by `pnpm perf scenes`.

/** A gap this long is seen as a stop, not as a slow frame. */
export const FREEZE_MS = 250
// A computer that slept leaves one gap of minutes, which nobody watched.
const ASLEEP_MS = 60_000

export type PaceStats = { seconds: number; frames: number; fps: number; longestMs: number; freezes: number }

export class FramePace {
  private ms = 0
  private frames = 0
  private longest = 0
  private freezes = 0

  add(gapMs: number) {
    if (!(gapMs > 0) || gapMs > ASLEEP_MS) return
    this.ms += gapMs
    this.frames++
    if (gapMs > this.longest) this.longest = gapMs
    if (gapMs >= FREEZE_MS) this.freezes++
  }

  /** The numbers so far, starting again from nothing. */
  take(): PaceStats {
    const stats = this.stats()
    this.ms = this.frames = this.longest = this.freezes = 0
    return stats
  }

  stats(): PaceStats {
    return {
      seconds: Math.round(this.ms / 100) / 10,
      frames: this.frames,
      fps: this.ms ? Math.round((this.frames * 10_000) / this.ms) / 10 : 0,
      longestMs: Math.round(this.longest),
      freezes: this.freezes,
    }
  }
}

/** Counts the page's frames until it is stopped. Time with the window hidden is left out. */
export function watchLoad(): () => PaceStats {
  const pace = new FramePace()
  let last = performance.now()
  let raf = requestAnimationFrame(function tick(now) {
    raf = requestAnimationFrame(tick)
    pace.add(now - last)
    last = now
  })
  const shown = () => {
    last = performance.now()
  }
  document.addEventListener("visibilitychange", shown)
  return () => {
    cancelAnimationFrame(raf)
    document.removeEventListener("visibilitychange", shown)
    return pace.stats()
  }
}
