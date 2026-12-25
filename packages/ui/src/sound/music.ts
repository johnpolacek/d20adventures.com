"use client"

import { useEffect } from "react"
import { audioDiag } from "./diag"
import { audio, bus, current, decode, onRunning } from "./engine"
import { onSoundSetting, onVolume, soundOn, volume } from "./settings"

// Only cues that can outlast a player's decision have a loop cut into the recording.
export const MUSIC = {
  mordava: { level: 0.13, loop: true },
  betrayal: { level: 0.21, loop: true },
  "six-vows": { level: 0.23, loop: false },
  valkarr: { level: 0.21, loop: false },
  prowl: { level: 0.15, loop: true },
  owlbear: { level: 0.28, loop: true },
  stones: { level: 0.26, loop: false },
  wollandora: { level: 0.16, loop: true },
  departure: { level: 0.25, loop: false },
  kordavos: { level: 0.4, loop: true },
  "south-gate": { level: 0.13, loop: true },
  harvest: { level: 0.19, loop: true },
  dragonbone: { level: 0.12, loop: true },
  "harvest-rehearsal": { level: 0.10, loop: false },
  "harvest-distant": { level: 0.052, loop: false },
}
export type MusicCue = keyof typeof MUSIC

// The first phrase of Ascending the Vale, in seconds from playback, not from loading the scene.
const OPENING = { level: 0.56, hold: 4, end: 5.25 }

// One cue per stretch of play. A suspended context holds the playhead. The next scene can
// cancel even a still-decoding track, and a finished theme stays finished on tab return.
export function useMusic(cue: MusicCue | null, opening?: { id?: string; leadIn: boolean; onReady: () => void }) {
  const openingId = cue === "valkarr" ? opening?.id : undefined
  useEffect(() => {
    if (!cue) return
    const controller = new AbortController()
    const { signal } = controller
    let started = false
    let fadeOut: (() => void) | undefined
    // Sample the opening once per cue and game. Releasing the narrator must not restart the track.
    let lead = cue === "valkarr" ? opening : undefined
    let timer: ReturnType<typeof setTimeout> | undefined
    let settle: (() => void) | undefined
    const release = () => {
      if (!lead) return
      clearTimeout(timer)
      settle?.()
      lead.onReady()
      lead = undefined
    }
    if (lead && (!lead.leadIn || !soundOn() || !volume("music"))) release()
    const offSound = lead && onSoundSetting((on) => { if (!on) release() })
    const offVolume = lead && onVolume((kind, value) => { if (kind === "music" && !value) release() })
    const start = async () => {
      if (started) return
      try {
        const c = current() ?? (lead || cue === "kordavos" ? audio() : null)
        if (!soundOn() || c?.state !== "running") return
        started = true
        const reprise = cue === "harvest-rehearsal" || cue === "harvest-distant"
        const buffer = await decode(c, `/stage/sounds/music/${reprise ? "harvest" : cue}.mp3`, signal)
        if (signal.aborted) return
        const source = c.createBufferSource()
        const gain = c.createGain()
        const { level, loop } = MUSIC[cue]
        source.buffer = buffer
        source.loop = loop
        if (cue === "harvest-distant") {
          const distance = c.createBiquadFilter()
          distance.type = "lowpass"
          distance.frequency.value = 920
          source.connect(distance).connect(gain)
        } else source.connect(gain)
        gain.connect(bus("music"))
        const t = c.currentTime
        gain.gain.setValueAtTime(0, t)
        if (lead) {
          gain.gain.linearRampToValueAtTime(OPENING.level, t + 0.08)
          gain.gain.setValueAtTime(OPENING.level, t + OPENING.hold)
          gain.gain.linearRampToValueAtTime(level, t + OPENING.end)
          clearTimeout(timer)
          // Follow the playhead if the tab slept. Muting skips the rest of the swell.
          let checkedAt = t
          const finish = () => {
            const left = t + OPENING.end - c.currentTime
            if (left <= 0.02 || (!document.hidden && c.currentTime === checkedAt)) return release()
            checkedAt = c.currentTime
            timer = setTimeout(finish, left * 1000)
          }
          timer = setTimeout(finish, OPENING.end * 1000)
          settle = () => {
            gain.gain.cancelScheduledValues(c.currentTime)
            gain.gain.setValueAtTime(level, c.currentTime)
          }
        } else {
          const attack = cue === "kordavos" ? 0.06 : cue === "owlbear" || cue === "betrayal" ? 0.45 : 1.5
          gain.gain.linearRampToValueAtTime(level, t + attack)
        }
        source.onended = () => {
          if (!signal.aborted) release()
          gain.disconnect()
          fadeOut = undefined
        }
        if (reprise) {
          gain.gain.setValueAtTime(level, t + 8)
          gain.gain.linearRampToValueAtTime(0, t + 10)
          source.start(0, 0, 10)
        } else source.start()
        audioDiag("music.start", { cue, loop, level, t, leadIn: lead && OPENING.end })
        fadeOut = () => {
          const t = c.currentTime
          // Cut quickly for the branch and the shout interrupting the dance.
          const fade = cue === "valkarr" || cue === "harvest" || cue === "betrayal" || cue === "mordava" ? 0.2 : 1.6
          const end = c.state === "running" ? t + fade : t
          const from = gain.gain.value
          gain.gain.cancelScheduledValues(t)
          gain.gain.setValueAtTime(from, t)
          gain.gain.linearRampToValueAtTime(0, end)
          source.stop(end)
          audioDiag("music.end", { cue, t, end })
        }
      } catch (error) {
        if (!signal.aborted) {
          release()
          audioDiag("music.error", { cue, error: String(error) })
        }
      }
    }
    const off = onRunning(start)
    void start()
    // Give the browser a moment to unlock and decode, excluding context creation.
    if (lead) timer = setTimeout(release, started ? 2500 : 500)
    return () => {
      clearTimeout(timer)
      offSound?.()
      offVolume?.()
      off()
      controller.abort()
      fadeOut?.()
    }
  }, [cue, openingId])
}
