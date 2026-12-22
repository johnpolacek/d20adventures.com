import { AdditiveAnimationBlendMode, AnimationClip, MathUtils, Quaternion, QuaternionKeyframeTrack, Vector3, type AnimationAction, type AnimationMixer, type Object3D } from "three"
import { postureClip } from "./clips"

// Authored gesture and posture cue names recognized by the story schema and choreographer.
// Characters play only authored clips that match a cue; unauthored cues stay in Idle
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
 * Finds all authored clips matching any recognized gesture or posture name
 * (case/spacing insensitive, e.g. "Talk", "Greet", "Pray", "Shake Head", "Lean In", "Kneel")
 * and creates paused zero-weight actions ready for BodyLanguage to drive.
 */
export function authoredBodyClips(animations: readonly AnimationClip[], mixer: AnimationMixer, figure?: string): BodyClips {
  const out: BodyClips = {}
  // A native take always wins over a separate clip for the same figure.
  const extra = figureClip(figure, mixer.getRoot() as Object3D)
  for (const clip of extra ? [...animations, extra] : animations) {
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

// These two takes are shipped with Stage, shared by the library and play at every detail level.
function figureClip(figure: string | undefined, root: Object3D) {
  if (figure === "thalbern-hand-sculpt" || figure === "wollandora-hi3d-polish") return postureClip(root, "kneeling")
  if (figure !== "reinhard-jerkin") return
  const times = [0, 0.23, 0.48, 0.64, 0.94, 1.25]
  const pitch = [0, -2, 14, 16, -1, 0]
  const tracks = []
  for (const [name, share] of [["Neck", 0.4], ["Head", 0.6]] as const) {
    const bone = root.getObjectByName(name)
    if (!bone) return
    const axis = new Vector3(1, 0, 0).applyQuaternion(bone.getWorldQuaternion(new Quaternion()).invert())
    const values = pitch.flatMap(deg => new Quaternion().setFromAxisAngle(axis, MathUtils.degToRad(deg * share)).toArray())
    tracks.push(new QuaternionKeyframeTrack(name + ".quaternion", times, values))
  }
  return new AnimationClip("Nod", 1.25, tracks, AdditiveAnimationBlendMode)
}

// Plays authored gesture and posture clips.
// Never mutates skeleton bones procedurally when a figure lacks an authored clip for a cue.
export class BodyLanguage {
  private cue: BodyCue = {}
  private elapsed = 0
  private strength = 0
  private blendSeconds = 0.25
  private releasing = false
  private action?: AnimationAction
  private weight = 0
  kneeling = 0

  constructor(private clips: BodyClips) {}

  set(cue: BodyCue | null, blendSeconds = 0.25) {
    if (!cue) {
      this.releasing = true
      return
    }
    if (!cue.posture || cue.posture !== this.cue.posture) this.strength = 0
    this.blendSeconds = blendSeconds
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
    this.strength = MathUtils.clamp(this.strength + dt * (this.releasing ? -4 : 1 / this.blendSeconds), 0, 1)
    if (this.strength === 0 && this.releasing) this.cue = {}
    const blend = ease(this.strength)
    const active = upright && standing ? this.activeClip : undefined
    if (!active) return 0
    // The two additive takes leave the arms to the equipped weapon and the idle.
    const additive = active.action.getClip().blendMode === AdditiveAnimationBlendMode
    if (!freeHands && !additive) return 0
    const duration = active.action.getClip().duration
    if (duration <= 0) return 0
    if (active.loop) {
      this.weight = blend
      this.action = active.action
      active.action.time = this.elapsed % duration
      active.action.setEffectiveWeight(this.weight)
      if (posture === "kneel") this.kneeling = blend
      return additive ? 0 : this.weight
    }
    const t = this.elapsed / duration
    if (t >= 1) return 0
    this.weight = Math.min(blend, ease(this.elapsed * 4)) * ease((1 - t) * 4)
    this.action = active.action
    active.action.time = this.elapsed
    active.action.setEffectiveWeight(this.weight)
    return additive ? 0 : this.weight
  }
}
