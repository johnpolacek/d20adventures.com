import type { Element } from "../effects"

// What a blow does to the clock of the figures it touches, and to no one else's: the hit-stop of a heavy blow or a
// Critical Hit, and how a figure felled by fire, frost or lightning stands a moment before it falls (Stage.setDown).
// The camera, the particles and the page run on.

/** Seconds. `cap` is the most one figure is stopped within `window`, however many blows land on it or it lands. */
export const HIT_STOP = { heavy: 0.05, crit: 0.06, cap: 0.065, window: 0.5 }

export type Finish = Extract<Element, "fire" | "frost" | "lightning">
/** Seconds a felled figure stays up: frozen stiff by frost, jerking with lightning. */
export const FINISH_HOLD: Record<Finish, number> = { fire: 0, frost: 0.21, lightning: 0.24 }
export const isFinish = (element?: Element): element is Finish => element !== undefined && element in FINISH_HOLD

const DONE = 1e-6

export class ContactHolds {
  private stops = new Map<string, { left: number; spent: number; age: number }>()
  private finishes = new Map<string, { element: Finish; left: number }>()

  get size() {
    return this.stops.size + this.finishes.size
  }
  /** Stops a figure where it is. Stops do not add up, and together never pass the cap. */
  stop(id: string, seconds: number) {
    const s = this.stops.get(id) ?? { left: 0, spent: 0, age: 0 }
    const more = Math.min(seconds - s.left, HIT_STOP.cap - s.spent)
    if (more <= 0) return
    s.left += more
    s.spent += more
    this.stops.set(id, s)
  }
  finish(id: string, element: Finish) {
    if (FINISH_HOLD[element]) this.finishes.set(id, { element, left: FINISH_HOLD[element] })
  }
  /**
   * One frame of a figure's own time: how much of `dt` it moves through, and what still holds it up. `real` is the
   * frame before any slow motion. A hit-stop is measured in that, and a finish in `dt`, as its effect is.
   */
  pace(id: string, dt: number, real = dt): { dt: number; finish?: Finish; left: number } {
    let own = dt
    const s = this.stops.get(id)
    if (s && real > 0) {
      const held = Math.min(real, s.left)
      s.left -= held
      s.age += real
      own *= 1 - held / real
      if (s.left <= DONE && s.age >= HIT_STOP.window) this.stops.delete(id)
    }
    const f = this.finishes.get(id)
    if (!f) return { dt: own, left: 0 }
    const held = Math.min(dt, f.left)
    f.left -= held
    if (f.element === "frost") own = Math.min(own, dt - held)
    if (f.left > DONE) return { dt: own, finish: f.element, left: f.left }
    this.finishes.delete(id)
    return { dt: own, left: 0 }
  }
  /** Lets go of a figure stood up again, or laid down at once. */
  release(id: string) {
    this.stops.delete(id)
    this.finishes.delete(id)
  }
  clear() {
    this.stops.clear()
    this.finishes.clear()
  }
}
