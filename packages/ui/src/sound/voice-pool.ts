// Per-bus active voice registry with priority stealing: when a bus hits its voice cap, a higher-priority (or louder
// equal-priority) cue evicts the lowest-priority, quietest, oldest voice instead of being silently dropped.

export interface VoiceHandle {
  release: () => void
}

export interface VoiceRequest<B extends string> {
  bus: B
  priority: number
  gain: number
  now: number
  evict: () => void
}

interface ActiveVoice<B extends string> {
  bus: B
  priority: number
  gain: number
  now: number
  evict: () => void
  alive: boolean
}

export class VoicePool<B extends string> {
  private readonly active = new Map<B, Set<ActiveVoice<B>>>()

  constructor(private readonly caps: Record<B, number>) {}

  acquire(req: VoiceRequest<B>): VoiceHandle | null {
    const cap = this.caps[req.bus]
    if (cap <= 0) return null
    let set = this.active.get(req.bus)
    if (!set) {
      set = new Set()
      this.active.set(req.bus, set)
    }

    if (set.size >= cap) {
      let victim: ActiveVoice<B> | null = null
      for (const v of set) {
        if (
          !victim ||
          v.priority < victim.priority ||
          (v.priority === victim.priority && (v.gain < victim.gain || (v.gain === victim.gain && v.now < victim.now)))
        ) {
          victim = v
        }
      }
      if (!victim) return null
      const canSteal = req.priority > victim.priority || (req.priority === victim.priority && req.gain >= victim.gain)
      if (!canSteal) return null
      victim.alive = false
      set.delete(victim)
      try {
        victim.evict()
      } catch {
        // Evicting an already-ended audio node is harmless.
      }
    }

    const slot: ActiveVoice<B> = { ...req, alive: true }
    set.add(slot)
    return {
      release: () => {
        if (!slot.alive) return
        slot.alive = false
        set.delete(slot)
      },
    }
  }

  stop(bus: B) {
    const set = this.active.get(bus)
    if (!set) return
    for (const slot of set) {
      slot.alive = false
      slot.evict()
    }
    set.clear()
  }

  count(bus: B): number {
    return this.active.get(bus)?.size ?? 0
  }

  clear(): void {
    for (const set of this.active.values()) {
      for (const slot of set) slot.alive = false
      set.clear()
    }
  }
}
