// Where a player in a headset stands, and when they are moved. The director's camera glides, circles and pushes in, and
// all of that is sickening when it moves your own head. So a headset holds one place, and goes to the next in the dark.

export type Point = readonly [number, number, number]
export interface Pose {
  position: Point
  target: Point
  fov: number
}
// What the director wants now. `shot` changes with every shot asked for.
export interface Wanted extends Pose {
  shot: number
}

const RAD = Math.PI / 180
export const VIEWPOINT = {
  // A headset has its own field of view, so a tight lens becomes standing nearer: as near as frames the subject at
  // this many degrees, and never nearer than `nearest` metres.
  fov: 60,
  nearest: 2,
  // The least a place is held, in seconds.
  hold: 1.6,
  // A new shot nearer than this, that looks the same way, is not worth the dark.
  step: 0.9,
  turn: 30 * RAD,
  // Within one shot only the subject walking off moves the player. The camera's own drift never does.
  walked: 3,
  out: 0.16,
  in: 0.24,
}

const gap = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
/** The turn about the vertical that faces from one point to another, 0 looking down -z as a three.js camera does. */
export const yawTo = (from: Point, to: Point) => Math.atan2(from[0] - to[0], from[2] - to[2])
const between = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))

/** Where to stand for a shot: drawn in along its own line of sight, which is clear, to make up for the lens. */
export function standFor({ position: p, target: t, fov }: Pose): Point {
  const d = gap(p, t)
  if (d <= VIEWPOINT.nearest) return p
  const near = Math.max(VIEWPOINT.nearest, (d * Math.tan((fov * RAD) / 2)) / Math.tan((VIEWPOINT.fov * RAD) / 2))
  const k = Math.min(1, near / d)
  return [t[0] + (p[0] - t[0]) * k, t[1] + (p[1] - t[1]) * k, t[2] + (p[2] - t[2]) * k]
}

export class Viewpoints {
  private held: Wanted | null = null
  private heldFor = 0
  private next: Wanted | null = null
  private phase: "lit" | "out" | "in" = "lit"
  private t = 0
  cuts = 0

  /** How dark the picture is, 0 to 1. */
  get dark() {
    if (this.phase === "out") return Math.min(1, this.t / VIEWPOINT.out)
    if (this.phase === "in") return 1 - Math.min(1, this.t / VIEWPOINT.in)
    return 0
  }

  private worth(want: Wanted) {
    const at = this.held
    if (!at) return true
    if (want.shot === at.shot) return gap(want.target, at.target) > VIEWPOINT.walked
    return gap(standFor(want), standFor(at)) > VIEWPOINT.step || between(yawTo(standFor(at), want.target), yawTo(standFor(at), at.target)) > VIEWPOINT.turn
  }

  /** Steps the fade. Returns the pose to stand at on the one frame, in the dark, when the player is to be moved. */
  update(dt: number, want: Wanted | null, now = false): Wanted | null {
    this.t += dt
    this.heldFor += dt
    if (!want) {
      if (this.phase === "out" && this.t >= VIEWPOINT.out) {
        this.phase = "in"
        this.t = 0
        return this.next ? this.arrive(this.next) : null
      }
      if (this.phase === "in" && this.t >= VIEWPOINT.in) this.phase = "lit"
      return null
    }
    if (!this.held) {
      this.phase = "in"
      return this.arrive(want)
    }
    if (this.phase === "out") {
      // Whoever asked last while the light went is where it comes up.
      if (now || this.worth(want)) this.next = want
      if (this.t < VIEWPOINT.out) return null
      this.phase = "in"
      return this.arrive(this.next ?? want)
    }
    if (this.phase === "in" && this.t >= VIEWPOINT.in) this.phase = "lit"
    if (this.phase === "lit" && (now || (this.heldFor >= VIEWPOINT.hold && this.worth(want)))) {
      this.phase = "out"
      this.t = 0
      this.next = want
    }
    return null
  }

  private arrive(at: Wanted) {
    this.held = at
    this.next = null
    this.heldFor = 0
    this.t = 0
    this.cuts++
    return at
  }
}
