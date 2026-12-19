import { authoredBodyClips, BodyLanguage, gestureNames, postureNames, type BodyCue } from "@d20/stage/figures/body-language"
import { DEFAULT_IDLE_PACE } from "@d20/stage/figures/idle"
import type { Rig } from "@d20/stage/figures/ik"
import { AnimationClip, AnimationMixer, type AnimationAction } from "three"

// Previews only authored gesture and posture clips available to the figure in play.
export function bodyPreview(rig: Rig, clips: AnimationClip[], idle: AnimationClip, mixer: AnimationMixer, figure?: string) {
  const actions = authoredBodyClips(clips, mixer, figure)
  const gestures = gestureNames.filter((name) => !!actions[name])
  const postures = postureNames.filter((name) => !!actions[name])
  if (!gestures.length && !postures.length) return undefined
  const body = new BodyLanguage(actions)
  const base = mixer.clipAction(idle)
  // The transport runs in seconds of the selected authored clip, independent of the idle clip's length.
  const clock = new AnimationMixer(rig.root)
  const loop = new AnimationClip("Pose", 1, [])
  const timeline = clock.clipAction(loop)
  let active = false

  function hold(action: AnimationAction) {
    action.reset().play().setEffectiveWeight(0)
    action.paused = true
  }

  return {
    gestures,
    postures,
    play(cue: BodyCue) {
      mixer.stopAllAction()
      body.set(cue)
      loop.name = [cue.posture, cue.gesture].filter(Boolean).join("-")
      loop.duration = body.gestureDuration || idle.duration / DEFAULT_IDLE_PACE
      hold(base)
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
      mixer.update(0)
      body.after()
    },
  }
}
