import { MathUtils, Quaternion, Vector3, type AnimationAction } from "three"
import { pointingHand } from "./hold"
import type { Pose, Rig } from "./ik"

// Wrist targets relative to the shoulders, in metres for a figure with 58 cm arms.
// Positive x is the actor's left. A second hand can mirror the first or lead it.
type Point = [number, number, number]
type Shape = {
  right?: Point
  left?: Point | "mirror"
  pitch?: number
  yaw?: number
  lean?: number
  twist?: number
}
type Gesture = { seconds: number; shape: (phase: number) => Shape }
const wave = (t: number, cycles = 1) => Math.sin(t * Math.PI * 2 * cycles)
const ease = (t: number) => MathUtils.smoothstep(t, 0, 1)
const gestures = {
  talk: { seconds: 2.6, shape: t => ({ right: [-0.26, -0.18 + 0.07 * wave(t, 2), 0.34 + 0.07 * wave(t)], twist: 5 * wave(t) }) },
  greet: { seconds: 1.7, shape: t => ({ right: [-0.43 + 0.11 * wave(t, 2), 0.25, 0.24], yaw: -6 }) },
  nod: { seconds: 0.95, shape: t => ({ pitch: 19 * Math.sin(t * Math.PI * 1.55) }) },
  "shake-head": { seconds: 1.2, shape: t => ({ yaw: 22 * wave(t, 1.65) }) },
  shrug: { seconds: 1.65, shape: () => ({ right: [-0.48, -0.05, 0.22], left: "mirror", pitch: -8, yaw: 9 }) },
  point: { seconds: 1.8, shape: () => ({ right: [-0.17, 0.01, 0.59], twist: 9, yaw: -9 }) },
  beckon: { seconds: 1.9, shape: t => ({ right: [-0.24, 0.02 + 0.1 * wave(t, 2), 0.34 - 0.14 * wave(t, 2)] }) },
  halt: { seconds: 1.65, shape: () => ({ right: [-0.24, 0.12, 0.49], lean: -5 }) },
  present: { seconds: 2.1, shape: t => ({ right: [-0.14 - 0.5 * ease(t * 1.6), -0.13, 0.36 - 0.16 * t], yaw: -20 * t }) },
  plead: { seconds: 2, shape: t => ({ right: [-0.12, -0.09 + 0.05 * wave(t), 0.38], left: "mirror", lean: 10, pitch: -16 }) },
  pray: { seconds: 2.8, shape: () => ({ right: [-0.052, -0.04, 0.24], left: "mirror", pitch: 23 }) },
  cheer: { seconds: 1.9, shape: t => ({ right: [-0.42, 0.46 + 0.07 * wave(t, 2), 0.09], left: "mirror", pitch: -19 }) },
  surrender: { seconds: 2.5, shape: () => ({ right: [-0.52, 0.28, 0.13], left: "mirror", lean: -6 }) },
  flinch: { seconds: 0.85, shape: () => ({ right: [-0.16, 0.12, 0.25], left: [-0.01, 0.04, 0.34], pitch: 17, yaw: 23, lean: -13 }) },
  threaten: { seconds: 1.6, shape: t => ({ right: [-0.28, 0.11, 0.32 + 0.1 * wave(t, 2)], lean: 10, pitch: -6 }) },
  salute: { seconds: 1.6, shape: () => ({ right: [-0.13, 0.19, 0.14], pitch: -4 }) },
  listen: { seconds: 2, shape: () => ({ right: [-0.17, 0.1, 0.04], yaw: 24, lean: 9 }) },
  ponder: { seconds: 2.4, shape: () => ({ right: [-0.055, 0.05, 0.18], pitch: 11, yaw: -8 }) },
  search: { seconds: 2.65, shape: t => ({ right: [-0.17 + 0.12 * wave(t), 0.19, 0.19], yaw: 35 * wave(t), lean: 8 }) },
  examine: { seconds: 2.5, shape: t => ({ right: [-0.23 + 0.09 * wave(t), -0.4, 0.38], lean: 26, pitch: 21 }) },
  reach: { seconds: 1.7, shape: () => ({ right: [-0.19, -0.19, 0.55], lean: 12, pitch: 7 }) },
  lift: { seconds: 2.15, shape: t => ({ right: [-0.21, -0.47 + 0.48 * ease(t * 1.6), 0.33], left: "mirror", lean: 24 - 30 * ease(t * 1.6), pitch: 14 }) },
  push: { seconds: 1.5, shape: t => ({ right: [-0.22, -0.08, 0.23 + 0.34 * ease((t - 0.2) * 2.6)], left: "mirror", lean: 17 * ease(t * 2) }) },
  pull: { seconds: 1.75, shape: t => ({ right: [-0.17, -0.17, 0.54 - 0.32 * ease(t * 1.6)], left: "mirror", lean: 14 - 30 * ease(t * 1.6) }) },
} satisfies Record<string, Gesture>

const postures = {
  kneel: { lean: 5 }, "lean-in": { lean: 17, pitch: -8 }, recoil: { lean: -17, pitch: 9 },
  slouch: { lean: 12, pitch: 13 }, proud: { lean: -8, pitch: -11 },
  wary: { twist: 19, yaw: -22, pitch: 6 }, mourn: { lean: 16, pitch: 29 }, bow: { lean: 35, pitch: 16 },
} satisfies Record<string, Shape>

export type BodyCue = { gesture?: keyof typeof gestures; posture?: keyof typeof postures }
export const gestureNames = Object.keys(gestures) as (keyof typeof gestures)[]
export const postureNames = Object.keys(postures) as (keyof typeof postures)[]

// One transient gesture over a stance held until the paragraph changes. Native clips
// can take over the idle layer only while the actor is standing with empty hands.
export class BodyLanguage {
  private cue: BodyCue = {}
  private elapsed = 0
  private strength = 0
  private releasing = false
  private previous?: Pose
  private action?: AnimationAction
  private shape?: Shape
  private weight = 0
  private arms = false
  kneeling = 0

  private pointing: ReturnType<typeof pointingHand>
  constructor(private rig: Rig, private clips: Partial<Record<"talk" | "greet" | "pray", AnimationAction>>, private staffHand?: "L" | "R") {
    this.pointing = pointingHand(rig.bones, staffHand === "R" ? "L" : "R")
  }

  set(cue: BodyCue | null) {
    if (!cue) {
      this.releasing = true
      return
    }
    if (!cue.posture || cue.posture !== this.cue.posture) this.strength = 0
    this.cue = cue
    this.elapsed = 0
    this.releasing = false
  }

  get low() {
    return this.cue.posture === "kneel" && !this.releasing
  }

  before() {
    this.pointing?.restore()
    if (this.previous) this.rig.restore(this.previous)
    this.previous = undefined
  }

  private get nativeGesture() {
    const { gesture, posture } = this.cue
    return !posture && (gesture === "talk" || gesture === "greet" || gesture === "pray") ? this.clips[gesture] : undefined
  }

  get gestureDuration() {
    const { gesture } = this.cue
    return gesture ? this.nativeGesture?.getClip().duration || gestures[gesture].seconds : 0
  }

  // The library holds the stance while its gesture loops or is scrubbed in either direction.
  sample(time: number) {
    this.elapsed = 0
    this.strength = 1
    return this.advance(time, true, true, true, true)
  }

  // Returns the share of idle used by a native gesture.
  advance(dt: number, enabled: boolean, freeHands: boolean, upright: boolean, standing: boolean) {
    this.action?.setEffectiveWeight(0)
    this.action = undefined
    this.shape = undefined
    this.kneeling = this.weight = 0
    const { posture, gesture } = this.cue
    if (!gesture && !posture) return 0
    if (!enabled || !this.rig.complete) {
      this.cue = {}
      return 0
    }
    this.elapsed += dt
    this.strength = MathUtils.clamp(this.strength + dt * (this.releasing ? -4 : 4), 0, 1)
    if (this.strength === 0 && this.releasing) this.cue = {}
    const blend = ease(this.strength)
    if (posture === "kneel" && upright) this.kneeling = blend
    this.arms = freeHands
    const move: Gesture | undefined = gesture && gestures[gesture]
    if (!move) return 0
    const native = freeHands && upright && standing ? this.nativeGesture : undefined
    const duration = native?.getClip().duration || move.seconds
    const t = this.elapsed / duration
    if (t >= 1) return 0
    this.weight = Math.min(blend, ease(this.elapsed * 4)) * ease((1 - t) * 4)
    if (native) {
      this.action = native
      native.time = this.elapsed
      native.setEffectiveWeight(this.weight)
      return this.weight
    }
    this.shape = move.shape(t)
    return 0
  }

  // Applied after the mixer, before gaze, weapon grips, feet and hand props.
  after() {
    const stance: Shape | undefined = this.cue.posture && postures[this.cue.posture]
    const shape = this.shape
    if (!stance && !shape) return
    const rig = this.rig
    this.previous = rig.snapshot()
    const angle = (key: "pitch" | "yaw" | "lean" | "twist") => (stance?.[key] ?? 0) * ease(this.strength) + (shape?.[key] ?? 0) * this.weight
    // Rig.turn takes handle travel, half a degree per horizontal unit and 0.4 per vertical.
    const twist = angle("twist"), lean = angle("lean")
    const yaw = angle("yaw"), pitch = angle("pitch")
    if (twist || lean) rig.turn("chest", twist * 2, lean * 2.5)
    if (yaw || pitch) rig.turn("head", yaw * 2, pitch * 2.5)
    if (!this.arms || !shape?.right) return
    const r = rig.limbs.get("armR")!, l = rig.limbs.get("armL")!
    const center = r.upper.getWorldPosition(new Vector3()).lerp(l.upper.getWorldPosition(new Vector3()), 0.5)
    const orientation = rig.root.getWorldQuaternion(new Quaternion())
    const scale = (r.length() + l.length()) / 1.16
    const target = (p: Point) => new Vector3(...p).multiplyScalar(scale).applyQuaternion(orientation).add(center)
    const [x, y, z] = shape.right
    const mirror: Point = [-x, y, z]
    if (this.staffHand !== "R") r.reach(target(shape.right), target([-0.6, -0.48, -0.12]), this.weight)
    if (this.staffHand !== "L" && (shape.left || this.staffHand === "R")) {
      l.reach(target(!shape.left || shape.left === "mirror" ? mirror : shape.left), target([0.6, -0.48, -0.12]), this.weight)
    }
    if (this.cue.gesture === "point") {
      const arm = this.staffHand === "R" ? l : r
      const wrist = arm.end.quaternion.clone()
      arm.point(target([this.staffHand === "R" ? 0.17 : -0.17, 0.01, 1]))
      arm.end.quaternion.slerp(wrist, 1 - this.weight)
      arm.helpers()
      this.pointing?.apply(this.weight)
    }
  }
}
