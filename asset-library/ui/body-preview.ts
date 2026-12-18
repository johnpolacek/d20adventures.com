import { BodyLanguage, type BodyCue } from "@d20/stage/figures/body-language"
import { postureClip } from "@d20/stage/figures/clips"
import { DEFAULT_IDLE_PACE } from "@d20/stage/figures/idle"
import type { Rig } from "@d20/stage/figures/ik"
import { heldBy } from "@d20/stage/figures/props"
import { AnimationClip, AnimationMixer, type AnimationAction } from "three"

// Measure the bind pose once, before the viewer starts playing clips.
export function bodyPreview(rig: Rig, clips: AnimationClip[], idle: AnimationClip, mixer: AnimationMixer) {
  const hand = heldBy(rig.root)?.hand
  const knee = postureClip(rig.root, hand ? "both-knees" : "kneeling")
  const native = (name: string) => {
    const clip = clips.find(c => c.name === name)
    return clip && mixer.clipAction(clip)
  }
  const actions = { talk: native("Talk"), greet: native("Greet"), pray: native("Pray") }
  const body = new BodyLanguage(rig, actions, hand)
  const base = mixer.clipAction(idle)
  const kneel = knee && mixer.clipAction(knee)
  // The transport runs in seconds of the selected gesture, independent of the idle clip's length.
  const clock = new AnimationMixer(rig.root)
  const loop = new AnimationClip("Pose", 1, [])
  const timeline = clock.clipAction(loop)
  let active = false

  function hold(action: AnimationAction) {
    action.reset().play().setEffectiveWeight(0)
    action.paused = true
  }

  return {
    play(cue: BodyCue) {
      mixer.stopAllAction()
      body.set(cue)
      loop.name = [cue.posture, cue.gesture].filter(Boolean).join("-")
      loop.duration = body.gestureDuration || idle.duration / DEFAULT_IDLE_PACE
      hold(base)
      if (kneel) hold(kneel)
      for (const action of Object.values(actions)) if (action) hold(action)
      active = true
      return timeline.reset().play()
    },
    stop() {
      if (!active) return
      body.before()
      mixer.stopAllAction()
      for (const action of [base, ...Object.values(actions)]) action?.setEffectiveWeight(1)
      active = false
    },
    update(dt: number) {
      if (!active) return mixer.update(dt)
      body.before()
      clock.update(dt)
      const t = timeline.time
      // Return to the same breath at the loop boundary, even for a short gesture.
      base.time = body.gestureDuration
        ? Math.min(idle.duration, loop.duration * DEFAULT_IDLE_PACE / Math.PI) * Math.sin(Math.PI * t / loop.duration)
        : t * DEFAULT_IDLE_PACE
      base.setEffectiveWeight(1 - body.sample(t))
      kneel?.setEffectiveWeight(body.kneeling)
      mixer.update(0)
      body.after()
    },
  }
}
