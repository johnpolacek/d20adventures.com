// Sample only live animation frames. Ignore pauses and allow shader compilation
// and target reallocations to settle before judging the next level.
export class DynamicResolution {
  scale = 1
  private average = 0
  private slow = 0
  private fast = 0
  private cooldown = 0.75

  reset() {
    this.scale = 1
    this.settle()
  }

  settle() {
    this.cooldown = 0.75
    this.average = this.slow = this.fast = 0
  }

  // Seconds per frame. Return true only when the drawing buffer must change.
  sample(seconds: number) {
    if (seconds <= 0 || seconds > 0.25) {
      this.settle()
      return false
    }
    if (this.cooldown > 0) {
      this.cooldown -= seconds
      return false
    }
    // Exponential mean over ~250 ms. A single long frame must not cost a step.
    const dt = Math.min(seconds, 0.1)
    this.average += (dt - this.average) * (1 - Math.exp(-dt / 0.25))
    this.slow = this.average > 0.026 ? this.slow + dt : 0
    this.fast = this.average < 0.0185 ? this.fast + dt : 0
    if (this.slow >= 0.4 && this.scale > 0.75) this.scale -= 0.125
    else if (this.fast >= 4 && this.scale < 1) this.scale += 0.0625
    else return false
    this.settle()
    return true
  }
}
