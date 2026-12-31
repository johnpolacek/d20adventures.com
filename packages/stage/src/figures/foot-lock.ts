// A planted foot held where it came down. A clip made in place takes its foot back under the figure at nearly the speed
// the figure goes, but never quite, so the foot creeps. This says how far to move the foot to undo the creep: feet.ts
// bends the leg to it in the game, and asset-library/pipeline/legcheck.ts asks it how much slip is left.
//
// Distances are metres. A foot is told of by its ball (the toes' bone), which stays down while the heel rises.

/** A foot is down while its ball is within this of the lowest its clip takes it, on a figure 1.8 m tall. */
export const DOWN = 0.015
/** The furthest a foot is moved off its clip. Past it the foot is let slip, for the leg would be wrenched. */
export const HOLD = 0.12
// How quickly a foot let go comes back to its clip, a second. It is there well before it lands again.
const RELEASE = 12

export interface Step {
  /** Where the clip has the ball of the foot, on the ground of the world. */
  x: number
  z: number
  /** How far the ball is above the lowest its clip takes it. */
  height: number
  /** How far ahead of the figure the ball is, in the figure's own frame. A planted foot goes back in it. */
  ahead: number
}

export class FootLock {
  x = 0
  z = 0
  private anchor: { x: number; z: number } | null = null
  private ahead: number | null = null

  get held() {
    return this.anchor !== null
  }
  /** One frame. After it `x` and `z` are how far to move the foot. `size` is the figure's height over 1.8 m. */
  step(foot: Step, dt: number, size = 1) {
    const back = this.ahead !== null && foot.ahead < this.ahead
    // A frame of no time moves nothing, so it neither plants a foot nor lifts it.
    if (dt <= 0) return
    this.ahead = foot.ahead
    const hold = HOLD * size
    if (back && foot.height < DOWN * size) {
      this.anchor ??= { x: foot.x + this.x, z: foot.z + this.z }
      this.x = this.anchor.x - foot.x
      this.z = this.anchor.z - foot.z
      const far = Math.hypot(this.x, this.z)
      // Put somewhere else at once, as on a rewind.
      if (far > hold * 3) return this.reset()
      if (far > hold) {
        this.x *= hold / far
        this.z *= hold / far
        this.anchor = { x: foot.x + this.x, z: foot.z + this.z }
      }
      return
    }
    this.release(dt)
  }
  /** The leg could take the foot only this share of the way. Where it got to is where it is held from now on. */
  short(share: number) {
    if (this.anchor) this.anchor = { x: this.anchor.x - this.x * (1 - share), z: this.anchor.z - this.z * (1 - share) }
    this.x *= share
    this.z *= share
  }
  /** One frame with nothing to hold the foot: it comes back to its clip. */
  release(dt: number) {
    this.anchor = null
    const left = Math.exp(-RELEASE * dt)
    this.x *= left
    this.z *= left
    if (Math.hypot(this.x, this.z) < 5e-4) this.x = this.z = 0
  }
  reset() {
    this.x = this.z = 0
    this.anchor = this.ahead = null
  }
}
