"use client"

import { useEffect } from "react"
import { audioDiag } from "./diag"
import { audio, bus, current, decode, onRunning } from "./engine"
import { soundOn } from "./settings"

// Only cues that can outlast a player's decision have a loop cut into the recording.
export const MUSIC = {
  valkarr: { level: 0.21, loop: false },
  prowl: { level: 0.15, loop: true },
  owlbear: { level: 0.28, loop: true },
  stones: { level: 0.26, loop: false },
  wollandora: { level: 0.16, loop: true },
  departure: { level: 0.25, loop: false },
  kordavos: { level: 0.4, loop: true },
  "south-gate": { level: 0.13, loop: true },
  harvest: { level: 0.19, loop: true },
}
export type MusicCue = keyof typeof MUSIC

// One cue per stretch of play. A suspended context holds the playhead. The next scene can
// cancel even a still-decoding track, and a finished theme stays finished on tab return.
export function useMusic(cue: MusicCue | null) {
  useEffect(() => {
    if (!cue) return
    const controller = new AbortController()
    const { signal } = controller
    let started = false
    let fadeOut: (() => void) | undefined
    const start = async () => {
      const c = current() ?? (cue === "kordavos" ? audio() : null)
      if (started || !soundOn() || c?.state !== "running") return
      started = true
      try {
        const buffer = await decode(c, `/stage/sounds/music/${cue}.mp3`, signal)
        if (signal.aborted) return
        const source = c.createBufferSource()
        const gain = c.createGain()
        const { level, loop } = MUSIC[cue]
        source.buffer = buffer
        source.loop = loop
        source.connect(gain).connect(bus("music"))
        gain.gain.setValueAtTime(0, c.currentTime)
        const attack = cue === "kordavos" ? 0.06 : cue === "owlbear" ? 0.45 : 1.5
        gain.gain.linearRampToValueAtTime(level, c.currentTime + attack)
        source.onended = () => {
          gain.disconnect()
          fadeOut = undefined
        }
        source.start()
        audioDiag("music.start", { cue, loop, level, t: c.currentTime })
        fadeOut = () => {
          const t = c.currentTime
          // Cut quickly for the branch and the shout interrupting the dance.
          const fade = cue === "valkarr" || cue === "harvest" ? 0.2 : 1.6
          const end = c.state === "running" ? t + fade : t
          const from = gain.gain.value
          gain.gain.cancelScheduledValues(t)
          gain.gain.setValueAtTime(from, t)
          gain.gain.linearRampToValueAtTime(0, end)
          source.stop(end)
          audioDiag("music.end", { cue, t, end })
        }
      } catch (error) {
        if (!signal.aborted) audioDiag("music.error", { cue, error: String(error) })
      }
    }
    const off = onRunning(start)
    void start()
    return () => {
      off()
      controller.abort()
      fadeOut?.()
    }
  }, [cue])
}
