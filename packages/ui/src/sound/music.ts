"use client"

import { useEffect } from "react"
import { audioDiag } from "./diag"
import { audio, bus, current, decode, duckMusic, MUSIC_DUCK, type MusicDuckOptions, onRunning } from "./engine"
import { onSoundSetting, onVolume, soundOn, volume, type VolumeKind } from "./settings"

export { duckMusic, MUSIC_DUCK, type MusicDuckOptions }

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

export interface MusicOpening {
  id?: string
  leadIn: boolean
  onReady: () => void
}

export interface MusicRuntime {
  audio: () => AudioContext | null
  current: () => AudioContext | null
  bus: () => AudioNode
  decode: (c: AudioContext, url: string, signal?: AbortSignal) => Promise<AudioBuffer>
  onRunning: (listener: () => void) => () => void
  soundOn: () => boolean
  onSoundSetting: (listener: (on: boolean) => void) => () => void
  volume: (kind: VolumeKind) => number
  onVolume: (listener: (kind: VolumeKind, value: number) => void) => () => void
  handoffSeconds?: number
  fadeSeconds?: (cue: MusicCue) => number
}

// The first phrase of Ascending the Vale, in seconds from playback, not from loading the scene.
const OPENING = { level: 0.56, hold: 4, end: 5.25 }
// Fast zero-overlap micro-fade when a new score preempts a still-fading track.
const DEFAULT_HANDOFF = 0.015
const defaultFadeSeconds = (cue: MusicCue) => (cue === "valkarr" || cue === "harvest" || cue === "betrayal" || cue === "mordava" ? 0.2 : 1.6)
const isDocumentHidden = () => typeof document !== "undefined" && document.hidden

function anchorGain(param: AudioParam, t: number) {
  if (param.cancelAndHoldAtTime) {
    param.cancelAndHoldAtTime(t)
  } else {
    param.cancelScheduledValues(t)
    param.setValueAtTime(param.value, t)
  }
}

interface PlayingTrack {
  cue: MusicCue
  ctx: AudioContext
  source: AudioBufferSourceNode
  gain: GainNode
  filter: BiquadFilterNode | null
  startAt: number
  stopAt: number
  stopCalled: boolean
  disposed: boolean
  fadeTimer: ReturnType<typeof setTimeout> | null
  settle?: () => void
}

interface MusicSession {
  generation: number
  state: "idle" | "decoding" | "playing" | "ended" | "stopped"
  buffer: AudioBuffer | null
  bufferCtx: AudioContext | null
  track: PlayingTrack | null
  dispose: () => void
}

export class MusicController {
  private generation = 0
  private currentSession: MusicSession | null = null
  private active: PlayingTrack | null = null
  private fading = new Set<PlayingTrack>()
  private readonly handoff: number
  private readonly fadeFor: (cue: MusicCue) => number

  constructor(private readonly runtime: MusicRuntime) {
    this.handoff = runtime.handoffSeconds ?? DEFAULT_HANDOFF
    this.fadeFor = runtime.fadeSeconds ?? defaultFadeSeconds
  }

  get activeCue(): MusicCue | null {
    return this.active && !this.active.disposed ? this.active.cue : null
  }

  get activeCount(): number {
    let n = this.active && !this.active.disposed ? 1 : 0
    for (const f of this.fading) {
      if (!f.disposed) n++
    }
    return n
  }

  private killTrack(track: PlayingTrack): void {
    if (track.disposed) return
    track.disposed = true
    track.settle = undefined
    if (track.fadeTimer) {
      clearTimeout(track.fadeTimer)
      track.fadeTimer = null
    }
    if (this.active === track) this.active = null
    this.fading.delete(track)
    track.source.onended = null
    const t = track.ctx.currentTime
    try {
      track.gain.gain.cancelScheduledValues(t)
      track.gain.gain.setValueAtTime(0, t)
    } catch {}
    if (!track.stopCalled) {
      track.stopCalled = true
      try {
        track.source.stop(t)
      } catch {}
    }
    try {
      track.source.disconnect()
    } catch {}
    try {
      track.filter?.disconnect()
    } catch {}
    try {
      track.gain.disconnect()
    } catch {}
  }

  private scheduleFadeCleanup(track: PlayingTrack): void {
    if (track.fadeTimer) {
      clearTimeout(track.fadeTimer)
      track.fadeTimer = null
    }
    const tick = () => {
      track.fadeTimer = null
      if (track.disposed) return
      const c = track.ctx
      if (c.state !== "running") {
        this.killTrack(track)
        return
      }
      const left = track.stopAt - c.currentTime
      if (left <= 0.005) {
        this.killTrack(track)
        return
      }
      track.fadeTimer = setTimeout(tick, Math.max(10, left * 1000))
    }
    const delayMs = Math.max(10, (track.stopAt - track.ctx.currentTime) * 1000)
    track.fadeTimer = setTimeout(tick, delayMs)
  }

  private fadeOutTrack(track: PlayingTrack): void {
    if (track.disposed) return
    track.settle = undefined
    if (this.active === track) this.active = null
    const c = track.ctx
    const t = c.currentTime
    // Context suspended/muted, or the track has not even begun sounding yet: tear down immediately
    // so no orphaned gain ramp lingers until tab resume.
    if (c.state !== "running" || t < track.startAt) {
      this.killTrack(track)
      audioDiag("music.end", { cue: track.cue, t, end: t })
      return
    }
    const end = Math.min(track.stopAt, t + this.fadeFor(track.cue))
    anchorGain(track.gain.gain, t)
    track.gain.gain.linearRampToValueAtTime(0, end)
    track.stopAt = end
    this.fading.add(track)
    this.scheduleFadeCleanup(track)
    audioDiag("music.end", { cue: track.cue, t, end })
  }

  // Ensures no prior active or fading track overlaps the new track's [startAt, ...) playback interval.
  // Any track still sounding on the running context ramps smoothly to 0 over <= handoff seconds and stops
  // at or before the returned startAt.
  private prepareForStart(c: AudioContext): number {
    if (this.active) this.fadeOutTrack(this.active)
    const t = c.currentTime
    let startAt = t
    for (const old of [...this.fading]) {
      if (old.disposed) {
        this.fading.delete(old)
        continue
      }
      if (old.ctx !== c || c.state !== "running" || old.stopAt <= t || old.startAt >= t) {
        this.killTrack(old)
        continue
      }
      const end = Math.min(old.stopAt, t + this.handoff)
      if (end < old.stopAt) {
        anchorGain(old.gain.gain, t)
        old.gain.gain.linearRampToValueAtTime(0, end)
        old.stopAt = end
      }
      if (!old.stopCalled) {
        old.stopCalled = true
        try {
          old.source.stop(old.stopAt)
        } catch {}
      }
      this.scheduleFadeCleanup(old)
      if (old.stopAt > startAt) startAt = old.stopAt
    }
    return startAt
  }

  play(cue: MusicCue | null, opening?: MusicOpening): () => void {
    // Dispose any prior session first so rapid swaps or concurrent mounts never leave two sessions active.
    if (this.currentSession) {
      const prev = this.currentSession
      this.currentSession = null
      prev.dispose()
    }
    const gen = ++this.generation
    if (!cue) return () => {}

    const controller = new AbortController()
    const { signal } = controller
    // Sample the opening once per cue and game. Releasing the narrator must not restart the track.
    let lead = cue === "valkarr" ? opening : undefined
    let timer: ReturnType<typeof setTimeout> | undefined

    const session: MusicSession = {
      generation: gen,
      state: "idle",
      buffer: null,
      bufferCtx: null,
      track: null,
      dispose: () => {},
    }

    const release = () => {
      if (!lead) return
      clearTimeout(timer)
      timer = undefined
      if (session.state === "playing") session.track?.settle?.()
      const ready = lead.onReady
      lead = undefined
      ready()
    }

    if (lead && (!lead.leadIn || !this.runtime.soundOn() || !this.runtime.volume("music"))) release()
    const offSound = this.runtime.onSoundSetting((on) => {
      if (!on) release()
    })
    const offVolume = this.runtime.onVolume((kind, value) => {
      if (kind !== "music") return
      if (!value) release()
      else if (session.state === "idle") void start()
    })

    const start = async () => {
      if (session.state !== "idle" || signal.aborted || gen !== this.generation) return
      try {
        const c = this.runtime.current() ?? (lead || cue === "kordavos" ? this.runtime.audio() : null)
        if (!this.runtime.soundOn() || !this.runtime.volume("music") || !c || c.state !== "running") return
        session.state = "decoding"
        const reprise = cue === "harvest-rehearsal" || cue === "harvest-distant"
        const buffer =
          session.buffer && session.bufferCtx === c
            ? session.buffer
            : await this.runtime.decode(c, `/stage/sounds/music/${reprise ? "harvest" : cue}.mp3`, signal)
        if (signal.aborted || session.state !== "decoding" || gen !== this.generation) return
        if (!this.runtime.soundOn() || !this.runtime.volume("music") || c.state !== "running") {
          // Tab hid, sound muted, or music volume dropped to zero mid-decode: cache the decoded buffer
          // and stay idle so tab resume / unmute starts cleanly without re-fetching.
          session.buffer = buffer
          session.bufferCtx = c
          session.state = "idle"
          return
        }

        const startAt = this.prepareForStart(c)
        const now = c.currentTime
        const source = c.createBufferSource()
        const gain = c.createGain()
        const { level, loop } = MUSIC[cue]
        source.buffer = buffer
        source.loop = loop
        let filter: BiquadFilterNode | null = null
        if (cue === "harvest-distant") {
          filter = c.createBiquadFilter()
          filter.type = "lowpass"
          filter.frequency.value = 920
          source.connect(filter).connect(gain)
        } else {
          source.connect(gain)
        }
        gain.connect(this.runtime.bus())

        const track: PlayingTrack = {
          cue,
          ctx: c,
          source,
          gain,
          filter,
          startAt,
          stopAt: reprise ? startAt + 10 : Infinity,
          stopCalled: false,
          disposed: false,
          fadeTimer: null,
        }
        session.track = track
        session.state = "playing"
        this.active = track

        gain.gain.setValueAtTime(0, now)
        if (startAt > now) gain.gain.setValueAtTime(0, startAt)
        if (lead) {
          gain.gain.linearRampToValueAtTime(OPENING.level, startAt + 0.08)
          gain.gain.setValueAtTime(OPENING.level, startAt + OPENING.hold)
          gain.gain.linearRampToValueAtTime(level, startAt + OPENING.end)
          clearTimeout(timer)
          // Follow the playhead if the tab slept. Muting skips the rest of the swell.
          let checkedAt = startAt
          const finish = () => {
            if (session.state !== "playing" || track.disposed) return
            const left = startAt + OPENING.end - c.currentTime
            if (left <= 0.02 || (!isDocumentHidden() && c.currentTime === checkedAt)) return release()
            checkedAt = c.currentTime
            timer = setTimeout(finish, left * 1000)
          }
          timer = setTimeout(finish, (startAt - now + OPENING.end) * 1000)
          track.settle = () => {
            if (track.disposed || session.state !== "playing") return
            const cur = c.currentTime
            anchorGain(gain.gain, cur)
            if (c.state === "running") gain.gain.linearRampToValueAtTime(level, cur + 0.06)
            else gain.gain.setValueAtTime(level, cur)
          }
        } else {
          const attack = cue === "kordavos" ? 0.06 : cue === "owlbear" || cue === "betrayal" ? 0.45 : 1.5
          gain.gain.linearRampToValueAtTime(level, startAt + attack)
        }

        source.onended = () => {
          if (track.disposed) return
          if (session.state === "playing" && !signal.aborted) {
            session.state = "ended"
            release()
          }
          track.disposed = true
          track.settle = undefined
          if (track.fadeTimer) {
            clearTimeout(track.fadeTimer)
            track.fadeTimer = null
          }
          if (this.active === track) this.active = null
          this.fading.delete(track)
          try {
            source.disconnect()
          } catch {}
          try {
            filter?.disconnect()
          } catch {}
          try {
            gain.disconnect()
          } catch {}
        }

        if (reprise) {
          gain.gain.setValueAtTime(level, startAt + 8)
          gain.gain.linearRampToValueAtTime(0, startAt + 10)
          source.start(startAt, 0, 10)
        } else {
          source.start(startAt)
        }
        audioDiag("music.start", { cue, loop, level, t: startAt, leadIn: lead && OPENING.end })
      } catch (error) {
        if (!signal.aborted && session.state === "decoding") {
          session.state = "ended"
          release()
          audioDiag("music.error", { cue, error: String(error) })
        }
      }
    }

    const offRunning = this.runtime.onRunning(() => {
      if (session.state === "idle") void start()
    })

    session.dispose = () => {
      if (session.state === "stopped") return
      session.state = "stopped"
      if (this.currentSession === session) this.currentSession = null
      clearTimeout(timer)
      timer = undefined
      lead = undefined
      offSound()
      offVolume()
      offRunning()
      controller.abort()
      session.buffer = null
      session.bufferCtx = null
      if (session.track) {
        const tr = session.track
        session.track = null
        this.fadeOutTrack(tr)
      }
    }

    this.currentSession = session
    void start()
    // Give the browser a moment to unlock and decode, excluding context creation.
    if (lead) timer = setTimeout(release, session.state === "decoding" ? 2500 : 500)
    return session.dispose
  }

  /** Immediately stop and disconnect all music tracks (used for clean teardown / tests). */
  stopAll(): void {
    if (this.currentSession) {
      const prev = this.currentSession
      this.currentSession = null
      prev.dispose()
    }
    if (this.active) this.killTrack(this.active)
    for (const f of [...this.fading]) this.killTrack(f)
  }
}

const defaultController = new MusicController({
  audio,
  current,
  bus: () => bus("music"),
  decode,
  onRunning,
  soundOn,
  onSoundSetting,
  volume,
  onVolume,
})

// One cue per stretch of play. A suspended context holds the playhead. The next scene can
// cancel even a still-decoding track, and a finished theme stays finished on tab return.
export function useMusic(cue: MusicCue | null, opening?: MusicOpening) {
  const openingId = cue === "valkarr" ? opening?.id : undefined
  useEffect(() => defaultController.play(cue, opening), [cue, openingId])
}
