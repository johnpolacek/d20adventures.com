import { MathUtils, type AnimationAction, type AnimationClip, type AnimationMixer } from "three"

// Authored gesture and posture cue names recognized by the story schema and choreographer.
// Characters play only authored GLB clips that match a cue; unauthored cues stay in Idle
// instead of bending skeleton bones procedurally.
export const gestureNames = [
  "talk",
  "greet",
  "nod",
  "shake-head",
  "shrug",
  "point",
  "beckon",
  "halt",
  "present",
  "plead",
  "pray",
  "cheer",
  "surrender",
  "flinch",
  "threaten",
  "salute",
  "listen",
  "ponder",
  "search",
  "examine",
  "reach",
  "lift",
  "push",
  "pull",
] as const

export const postureNames = [
  "kneel",
  "lean-in",
  "recoil",
  "slouch",
  "proud",
  "wary",
  "mourn",
  "bow",
] as const

export type GestureName = (typeof gestureNames)[number]
export type PostureName = (typeof postureNames)[number]
export type BodyCue = { gesture?: GestureName; posture?: PostureName }
export type BodyClips = Partial<Record<GestureName | PostureName, AnimationAction>>

const ease = (t: number) => MathUtils.smoothstep(t, 0, 1)
const normalize = (name: string) => name.trim().toLowerCase().replace(/[\s_-]+/g, "")

const CUE_NAMES: ReadonlyMap<string, GestureName | PostureName> = new Map(
  [...gestureNames, ...postureNames].map((cue) => [normalize(cue), cue])
)

/**
 * Finds all authored GLB clips matching any recognized gesture or posture name
 * (case/spacing insensitive, e.g. "Talk", "Greet", "Pray", "Shake Head", "Lean In", "Kneel")
 * and creates paused zero-weight actions ready for BodyLanguage to drive.
 */
export function authoredBodyClips(animations: readonly AnimationClip[], mixer: AnimationMixer): BodyClips {
  const out: BodyClips = {}
  for (const clip of animations) {
    const key = CUE_NAMES.get(normalize(clip.name))
    if (!key || out[key]) continue
    const action = mixer.clipAction(clip)
    action.paused = true
    action.play()
    action.setEffectiveWeight(0)
    out[key] = action
  }
  return out
}

// Plays authored gesture and posture clips from a figure's GLB.
// Never mutates skeleton bones procedurally when a figure lacks an authored clip for a cue.
export class BodyLanguage {
  private cue: BodyCue = {}
  private elapsed = 0
  private strength = 0
  private releasing = false
  private action?: AnimationAction
  private weight = 0
  kneeling = 0

  constructor(private clips: BodyClips) {}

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
    return this.cue.posture === "kneel" && !this.releasing && !!this.clips.kneel
  }

  has(name: GestureName | PostureName) {
    return !!this.clips[name]
  }

  before() {}

  after() {}

  private get activeClip(): { action: AnimationAction; loop: boolean } | undefined {
    const { gesture, posture } = this.cue
    if (gesture && this.clips[gesture]) return { action: this.clips[gesture]!, loop: false }
    if (posture && this.clips[posture]) return { action: this.clips[posture]!, loop: true }
    return undefined
  }

  get gestureDuration() {
    const active = this.activeClip
    return active ? active.action.getClip().duration : 0
  }

  // The library holds the stance while its authored clip loops or is scrubbed in either direction.
  sample(time: number) {
    this.elapsed = 0
    this.strength = 1
    return this.advance(time, true, true, true, true)
  }

  // Returns the share of idle replaced by an authored gesture or posture clip.
  advance(dt: number, enabled: boolean, freeHands: boolean, upright: boolean, standing: boolean) {
    this.action?.setEffectiveWeight(0)
    this.action = undefined
    this.kneeling = this.weight = 0
    const { posture, gesture } = this.cue
    if (!gesture && !posture) return 0
    if (!enabled) {
      this.cue = {}
      return 0
    }
    this.elapsed += dt
    this.strength = MathUtils.clamp(this.strength + dt * (this.releasing ? -4 : 4), 0, 1)
    if (this.strength === 0 && this.releasing) this.cue = {}
    const blend = ease(this.strength)
    const active = freeHands && upright && standing ? this.activeClip : undefined
    if (!active) return 0
    const duration = active.action.getClip().duration
    if (duration <= 0) return 0
    if (active.loop) {
      this.weight = blend
      this.action = active.action
      active.action.time = this.elapsed % duration
      active.action.setEffectiveWeight(this.weight)
      if (posture === "kneel") this.kneeling = blend
      return this.weight
    }
    const t = this.elapsed / duration
    if (t >= 1) return 0
    this.weight = Math.min(blend, ease(this.elapsed * 4)) * ease((1 - t) * 4)
    this.action = active.action
    active.action.time = this.elapsed
    active.action.setEffectiveWeight(this.weight)
    return this.weight
  }
}
