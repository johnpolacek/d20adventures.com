"use client"

import { served } from "@d20/stage/served"
import { audioDiag } from "./diag"
import { buildImpulse, REVERB_PRESETS, type ReverbSpace } from "./reverb"
import { onSoundSetting, onVolume, soundOn, volume, volumeGain, type VolumeKind } from "./settings"
import { VoicePool } from "./voice-pool"

// One AudioContext for every game sound, and a bus for each kind so each has its own level. Quiet by design: the
// master sits well under full scale, and each bus under that.
//
// Browsers start audio only once the player has touched the page, so the first press anywhere wakes it. Turning sound
// off, or leaving the tab, suspends the context: nothing plays and loops hold where they are.

export const BUSES = ["ui", "dice", "fx", "ambience", "music", "voice"] as const
export type Bus = (typeof BUSES)[number]
const MASTER = 0.45
const LEVELS: Record<Bus, number> = { ui: 1, dice: 1, fx: 1, ambience: 1, music: 1, voice: 1 }
// Which of the player's volumes each bus answers to (settings.ts).
const KIND: Record<Bus, VolumeKind> = { ui: "effects", dice: "effects", fx: "effects", ambience: "background", music: "music", voice: "voice" }
const level = (name: Bus) => LEVELS[name] * volumeGain(volume(KIND[name]))

let context: AudioContext | null = null
let master: GainNode | null = null
let musicDuck: GainNode | null = null
let reverbSend: GainNode | null = null
let convolver: ConvolverNode | null = null
let desiredReverb: ReverbSpace = "open"
let loadedReverb: Exclude<ReverbSpace, "open"> | null = null
const impulseBuffers = new Map<Exclude<ReverbSpace, "open">, AudioBuffer>()
const buses = new Map<Bus, GainNode>()
const running = new Set<() => void>()

function create() {
  // Prioritize sustained, glitch-free playback over minimum latency: default "interactive" asks macOS CoreAudio for a
  // 128-frame (2.67 ms) IO buffer, which overloads and drops audio cycles while 3D rendering or screen recording runs.
  const c = new AudioContext({ latencyHint: "playback" })
  master = c.createGain()
  master.gain.value = MASTER
  master.connect(c.destination)
  for (const name of BUSES) {
    const g = c.createGain()
    g.gain.value = mixedLevel(name)
    if (name === "music") {
      musicDuck = c.createGain()
      musicDuck.gain.value = 1
      g.connect(musicDuck)
      musicDuck.connect(master)
    } else {
      g.connect(master)
    }
    buses.set(name, g)
  }
  if (typeof c.createConvolver === "function") {
    reverbSend = c.createGain()
    reverbSend.gain.value = 0
    convolver = c.createConvolver()
    convolver.normalize = false
    const fxBus = buses.get("fx")
    if (fxBus) {
      fxBus.connect(reverbSend)
      reverbSend.connect(convolver)
      convolver.connect(master)
    }
    applyReverb(c, desiredReverb, true)
  }
  let lastState: string = c.state
  audioDiag("ctx.create", {
    state: c.state,
    sampleRate: c.sampleRate,
    baseLatency: typeof c.baseLatency === "number" ? c.baseLatency : undefined,
    outputLatency: typeof c.outputLatency === "number" ? c.outputLatency : undefined,
    vis: typeof document !== "undefined" ? document.visibilityState : undefined,
    soundOn: soundOn(),
  })
  c.onstatechange = () => {
    const nextState: string = c.state
    if (nextState !== lastState) {
      audioDiag("ctx.state", {
        from: lastState,
        to: nextState,
        t: c.currentTime,
        vis: typeof document !== "undefined" ? document.visibilityState : undefined,
        soundOn: soundOn(),
      })
      lastState = nextState
    }
    if (c.state === "running") for (const l of running) l()
  }
  return c
}

function impulseFor(c: AudioContext, space: Exclude<ReverbSpace, "open">): AudioBuffer {
  let buf = impulseBuffers.get(space)
  if (!buf) {
    const [left, right] = buildImpulse(c.sampleRate, space)
    buf = c.createBuffer(2, left.length, c.sampleRate)
    buf.getChannelData(0).set(left)
    buf.getChannelData(1).set(right)
    impulseBuffers.set(space, buf)
  }
  return buf
}

function applyReverb(c: AudioContext, space: ReverbSpace, instant = false) {
  if (!reverbSend || !convolver) return
  if (space !== "open" && loadedReverb !== space) {
    convolver.buffer = impulseFor(c, space)
    loadedReverb = space
  }
  const wet = REVERB_PRESETS[space].wet
  const g = reverbSend.gain
  const t = c.currentTime
  if (instant) {
    g.setValueAtTime(wet, t)
    return
  }
  if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(t)
  else {
    g.cancelScheduledValues(t)
    g.setValueAtTime(g.value, t)
  }
  g.setTargetAtTime(wet, t, 0.14)
}

// Sets the FX bus's procedural room acoustics (`open` = dry, `wood` = tavern/hall, `cavern` = dungeon/crypt).
export function setReverb(space: ReverbSpace) {
  desiredReverb = space
  if (context) applyReverb(context, space)
}
const hidden = () => typeof document !== "undefined" && document.visibilityState === "hidden"

// The context, woken if it slept, or null when sound is off or the browser has none.
export function audio(): AudioContext | null {
  if (!soundOn() || typeof AudioContext === "undefined") return null
  if (!context) {
    context = create()
    flush(context)
  }
  if (context.state === "suspended" && !hidden()) {
    void context.resume().catch((err) => {
      audioDiag("ctx.resume-error", { source: "audio", state: context?.state, error: err instanceof Error ? err.message : String(err) })
    })
  } else if ((context.state as string) === "interrupted") {
    audioDiag("ctx.interrupted", { source: "audio", t: context.currentTime, vis: typeof document !== "undefined" ? document.visibilityState : undefined })
  }
  return context
}
// The context as it is, without waking it: for loops that wait for it to run.
export const current = () => context
export function bus(name: Bus): AudioNode {
  return buses.get(name)!
}
export function audioSnapshot() {
  const c = context
  const busGains: Partial<Record<Bus, number>> = {}
  const voiceCounts: Partial<Record<Bus, number>> = {}
  for (const name of BUSES) {
    const g = buses.get(name)
    if (g) busGains[name] = name === "music" && musicDuck ? g.gain.value * musicDuck.gain.value : g.gain.value
    voiceCounts[name] = pool.count(name)
  }
  return {
    state: c ? (c.state as string) : "none",
    t: c ? c.currentTime : undefined,
    sampleRate: c?.sampleRate,
    baseLatency: c && typeof c.baseLatency === "number" ? c.baseLatency : undefined,
    outputLatency: c && typeof c.outputLatency === "number" ? c.outputLatency : undefined,
    holds,
    soundOn: soundOn(),
    volumes: { voice: volume("voice"), effects: volume("effects"), background: volume("background"), music: volume("music") },
    busGains,
    voiceCounts,
  }
}
// Called each time the context starts running: after the first touch, sound turned back on, or the tab shown again.
export function onRunning(listener: () => void) {
  running.add(listener)
  return () => void running.delete(listener)
}

if (typeof window !== "undefined") {
  const wake = () => audio()
  window.addEventListener("pointerdown", wake, { once: true, capture: true })
  window.addEventListener("keydown", wake, { once: true, capture: true })
  document.addEventListener("visibilitychange", () => {
    if (!context) return
    const isHidden = hidden()
    const action = isHidden ? "suspend" : soundOn() ? "resume" : "noop"
    audioDiag("ctx.visibility", { vis: document.visibilityState, state: context.state, soundOn: soundOn(), action, t: context.currentTime })
    if (isHidden) {
      void context.suspend().catch((err) => {
        audioDiag("ctx.suspend-error", { source: "visibility", error: err instanceof Error ? err.message : String(err) })
      })
    } else if (soundOn()) {
      void context.resume().catch((err) => {
        audioDiag("ctx.resume-error", { source: "visibility", error: err instanceof Error ? err.message : String(err) })
      })
    }
  })
  onSoundSetting((on) => {
    audioDiag("setting.sound", { on, state: context?.state ?? "none", t: context?.currentTime })
    if (!on) {
      void context?.suspend().catch((err) => {
        audioDiag("ctx.suspend-error", { source: "setting", error: err instanceof Error ? err.message : String(err) })
      })
    } else audio()
  })
}

// ── Ducking ──
// The ambience and score dip under the narrator and come back after the last words. Each hold is one voice speaking: the bed
// dips when the first begins and rises only once none has spoken for HOLD, so the gaps between sentences and between
// paragraphs ride through without the bed pumping. Tune these by ear on /dev/sound.
export const DUCK = {
  // The ambience's level under the voice, of its own: 0.7 is about 3 dB down, so the place is still heard beneath it.
  depth: 0.7,
  musicDepth: 0.45,
  // Seconds to settle down, from the first words.
  dip: 0.8,
  // Seconds of quiet after the last words before the bed rises.
  hold: 1.5,
  // Seconds to settle back up.
  ramp: 2.5,
}
let holds = 0
export function speaking() {
  return holds > 0
}
let rising: ReturnType<typeof setTimeout> | null = null
function mixedLevel(name: Bus) {
  const depth = name === "ambience" ? DUCK.depth : name === "music" ? DUCK.musicDepth : 1
  return level(name) * (holds || rising ? depth : 1)
}

function glide(name: Bus, seconds: number) {
  const c = context
  const g = buses.get(name)?.gain
  if (!c || !g) return
  const t = c.currentTime
  if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(t)
  else {
    g.cancelScheduledValues(t)
    g.setValueAtTime(g.value, t)
  }
  g.setTargetAtTime(mixedLevel(name), t, seconds / 3)
}
// Holds the ambience down while a voice speaks. Call the returned release when it stops: more than once is harmless.
export function duck(): () => void {
  if (rising) clearTimeout(rising)
  rising = null
  if (holds++ === 0) {
    glide("ambience", DUCK.dip)
    glide("music", DUCK.dip)
  }
  let held = true
  return () => {
    if (!held) return
    held = false
    if (--holds > 0) return
    rising = setTimeout(() => {
      rising = null
      if (holds === 0) {
        glide("ambience", DUCK.ramp)
        glide("music", DUCK.ramp)
      }
    }, DUCK.hold * 1000)
  }
}

// Brief music-bus ducking for heavy combat impacts and spell bursts (~3–5 dB for ~250–400 ms).
// Runs on a dedicated gain stage after the music bus so it never fights narrator ducking or volume glides,
// and schedules its full dip-hold-release envelope on the audio clock so it can never get stuck ducked.
export const MUSIC_DUCK = {
  /** Default gain multiplier during the dip (~ -4 dB). */
  depth: 0.63,
  /** Seconds to glide down on impact (clears transient without clicking). */
  attack: 0.02,
  /** Default milliseconds to hold the dip before recovery begins. */
  holdMs: 150,
  /** Default milliseconds to glide smoothly back to 1.0. */
  releaseMs: 160,
} as const

export interface MusicDuckOptions {
  /** Target gain multiplier during the dip (clamped to [0.25, 1]). Default 0.63 (~ -4 dB). */
  depth?: number
  /** Milliseconds to hold the dip before recovery begins. Default 150. */
  holdMs?: number
  /** Milliseconds to glide smoothly back to 1.0. Default 160. */
  releaseMs?: number
  /** Attack ramp in seconds. Default 0.02. */
  attack?: number
  /** Optional audio-clock delay in seconds before starting the dip. */
  delay?: number
}

interface DuckWindow {
  start: number
  holdEnd: number
  releaseEnd: number
  depth: number
  attack: number
}

interface DuckPoint {
  t: number
  v: number
  mode: "anchor" | "ramp" | "hold"
}

export class MusicDucker {
  private ctx: AudioContext | null = null
  private windows: DuckWindow[] = []
  private points: DuckPoint[] = []

  gainAt(t: number): number {
    if (this.points.length === 0) return 1
    if (t <= this.points[0].t) return this.points[0].v
    const last = this.points[this.points.length - 1]
    if (t >= last.t) return last.v
    for (let i = 1; i < this.points.length; i++) {
      const a = this.points[i - 1]
      const b = this.points[i]
      if (t <= b.t) {
        const span = b.t - a.t
        if (span <= 1e-9) return b.v
        return a.v + (b.v - a.v) * ((t - a.t) / span)
      }
    }
    return 1
  }

  duck(c: AudioContext, param: AudioParam, options: MusicDuckOptions = {}): void {
    const depth = Math.min(1, Math.max(0.25, options.depth ?? MUSIC_DUCK.depth))
    if (depth >= 1) return
    const now = c.currentTime
    const delay = Math.max(0, options.delay ?? 0)
    const attack = Math.min(0.1, Math.max(0.005, options.attack ?? MUSIC_DUCK.attack))
    const hold = Math.min(1.5, Math.max(0.04, (options.holdMs ?? MUSIC_DUCK.holdMs) / 1000))
    const release = Math.min(0.8, Math.max(0.05, (options.releaseMs ?? MUSIC_DUCK.releaseMs) / 1000))
    const start = now + delay
    const holdEnd = start + attack + hold
    const releaseEnd = holdEnd + release

    if (this.ctx !== c) {
      this.ctx = c
      this.windows = []
      this.points = []
    }

    const vNow = this.gainAt(now)
    const active = this.windows.filter((w) => w.releaseEnd > now && (delay > 0 || w.holdEnd > now))

    const merged: DuckWindow = { start, holdEnd, releaseEnd, depth, attack }
    const next: DuckWindow[] = []
    for (const w of active) {
      if (w.holdEnd > now && w.start <= merged.holdEnd && merged.start <= w.holdEnd) {
        merged.start = Math.min(merged.start, w.start)
        merged.holdEnd = Math.max(merged.holdEnd, w.holdEnd)
        merged.releaseEnd = Math.max(merged.releaseEnd, w.releaseEnd)
        merged.depth = Math.min(merged.depth, w.depth)
        merged.attack = Math.min(merged.attack, w.attack)
      } else {
        next.push(w)
      }
    }
    next.push(merged)
    next.sort((a, b) => a.start - b.start)
    this.windows = next

    const points: DuckPoint[] = [{ t: now, v: vNow, mode: "anchor" }]
    const push = (t: number, v: number, mode: "ramp" | "hold") => {
      const prev = points[points.length - 1]
      if (t <= prev.t + 1e-6) return
      points.push({ t, v, mode })
    }

    for (let i = 0; i < next.length; i++) {
      const w = next[i]
      const nextStart = next[i + 1]?.start ?? Infinity
      if (w.holdEnd <= now) {
        // Releasing tail of an older dip while a delayed future dip is queued.
        if (w.releaseEnd <= nextStart) {
          push(w.releaseEnd, 1, "ramp")
        } else if (nextStart > now) {
          const frac = (nextStart - now) / (w.releaseEnd - now)
          push(nextStart, vNow + (1 - vNow) * frac, "ramp")
        }
        continue
      }
      const prev = points[points.length - 1]
      if (w.start > prev.t + 1e-6) {
        push(w.start, prev.v, "hold")
      }
      const dipFrom = points[points.length - 1].t
      const dipAt = Math.min(w.holdEnd, dipFrom + w.attack)
      push(dipAt, w.depth, "ramp")
      if (w.holdEnd > dipAt + 1e-6) {
        push(w.holdEnd, w.depth, "hold")
      }
      if (w.releaseEnd <= nextStart) {
        push(w.releaseEnd, 1, "ramp")
      } else if (nextStart > w.holdEnd + 1e-6) {
        const frac = (nextStart - w.holdEnd) / (w.releaseEnd - w.holdEnd)
        push(nextStart, w.depth + (1 - w.depth) * frac, "ramp")
      }
    }

    if (param.cancelAndHoldAtTime) {
      param.cancelAndHoldAtTime(now)
    } else {
      param.cancelScheduledValues(now)
      param.setValueAtTime(vNow, now)
    }
    for (let i = 1; i < points.length; i++) {
      const p = points[i]
      if (p.mode === "hold") param.setValueAtTime(p.v, p.t)
      else param.linearRampToValueAtTime(p.v, p.t)
    }
    this.points = points
  }

  reset(c: AudioContext, param: AudioParam): void {
    const now = c.currentTime
    param.cancelScheduledValues(now)
    param.setValueAtTime(1, now)
    this.ctx = c
    this.windows = []
    this.points = []
  }
}

const musicDucker = new MusicDucker()

/** Briefly dips the music bus (~3–5 dB for ~250–400 ms) so major combat hits land cleanly over loud score. */
export function duckMusic(options: MusicDuckOptions = {}): void {
  const c = context
  if (!c || !musicDuck || c.state !== "running" || !soundOn() || !volume("music")) return
  musicDucker.duck(c, musicDuck.gain, options)
}

// A volume moved: its buses follow within a moment, the ambience still under the voice if it is speaking.
onVolume((kind, value) => {
  audioDiag("setting.volume", { kind, value, gain: volumeGain(value) })
  for (const name of BUSES) {
    if (KIND[name] === kind) glide(name, 0.15)
  }
})

// ── Files ──
// Long tracks use this directly so only the playing score stays decoded.
export async function decode(c: AudioContext, url: string, signal?: AbortSignal) {
  const response = await fetch(served(url), { signal })
  if (!response.ok) throw new Error(`${url}: ${response.status}`)
  return c.decodeAudioData(await response.arrayBuffer())
}

const buffers = new Map<string, Promise<AudioBuffer>>()
// A decoded file, fetched once. A failed load tries again next time.
export function load(c: AudioContext, url: string) {
  let b = buffers.get(url)
  if (!b) {
    b = decode(c, url)
    b.catch((err) => {
      buffers.delete(url)
      audioDiag("load.error", { url, error: err instanceof Error ? err.message : String(err) })
    })
    buffers.set(url, b)
  }
  return b
}

// Takes of one cue, played in turn so a sound heard twice in a row is not the same.
const turns = new Map<string, number>()
export function nextTake(urls: string[]) {
  const key = urls[0]
  const n = turns.get(key) ?? Math.floor(Math.random() * urls.length)
  turns.set(key, n + 1)
  return urls[n % urls.length]
}

// ── Crowding ──
// A busy moment, a volley or a fireball on five, must not stack into one loud smear. Each bus has a cap on the sounds
// sounding at once; when full, a higher-priority (or louder equal-priority) cue evicts the quietest/lowest-priority
// active voice instead of dropping a strike or spell. The same cue fired twice in a moment is staggered a little rather
// than stacked, and one that would have to wait too long is dropped. A sound too quiet to hear takes no voice.
// After Brushwild's audio (kevintngo/procedural-rpg, MIT).
const VOICES: Record<Bus, number> = { ui: 8, dice: 12, fx: 16, ambience: 8, music: 2, voice: 4 }
// Seconds kept between two starts of one cue, and the longest a repeat may wait for its turn.
const REPEAT_GAP = 0.035
const MAX_STAGGER = 0.12
const QUIET = 0.0004
const pool = new VoicePool<Bus>(VOICES)
const nextFree = new Map<string, number>()
const generations = new Map<Bus, number>()

// Stop a preview, including scheduled notes and samples still decoding.
export function stopBus(to: Bus) {
  const active = pool.count(to)
  if (active > 0) audioDiag("bus.stop", { bus: to, active, t: context?.currentTime })
  generations.set(to, (generations.get(to) ?? 0) + 1)
  pool.stop(to)
  if (to === "music" && context && musicDuck) musicDucker.reset(context, musicDuck.gain)
}

function fadeEvict(c: AudioContext, gain: GainNode, stoppable: { stop: (when?: number) => void }) {
  const t = c.currentTime
  try {
    if (gain.gain.cancelAndHoldAtTime) gain.gain.cancelAndHoldAtTime(t)
    else {
      gain.gain.cancelScheduledValues(t)
      gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), t)
    }
    gain.gain.setTargetAtTime(0.0001, t, 0.006)
    stoppable.stop(t + 0.025)
  } catch {
    // Source already ended or never started.
  }
}

// Seconds a cue keyed `key` should wait so it does not land on itself, or null to drop it.
function stagger(c: AudioContext, key: string, delay: number): number | null {
  const at = c.currentTime + delay
  const wait = Math.max(0, (nextFree.get(key) ?? 0) - at)
  if (wait > MAX_STAGGER) return null
  nextFree.set(key, at + wait + REPEAT_GAP)
  return wait
}

function connectToBus(c: AudioContext, tail: AudioNode, to: Bus, pan?: number) {
  if (pan && Math.abs(pan) > 0.01 && typeof c.createStereoPanner === "function") {
    const p = c.createStereoPanner()
    p.pan.value = Math.max(-1, Math.min(1, pan))
    tail.connect(p)
    p.connect(bus(to))
    return
  }
  tail.connect(bus(to))
}

export interface PlayOptions {
  gain?: number
  // Seconds from now.
  delay?: number
  // Playback rate: a little off 1 varies a take. `vary` picks one at random within that much either side.
  rate?: number
  vary?: number
  // A lowpass in Hz, to soften or push a sound back.
  muffle?: number
  // Stereo pan (-1 left .. +1 right) relative to the camera.
  pan?: number
  // Plays only so many seconds, rising in over the first of them and falling away over the last: a stretch of a long bed.
  swell?: { seconds: number; rise: number; fall: number }
  // Voice-stealing priority when a bus is full (footsteps/cloth: -1, default: 0, hits/spells/growls: 2).
  priority?: number
}
// One take of a cue on a bus. Resolves when it has started, or not at all if it could not load.
export async function play(urls: string[], to: Bus, o: PlayOptions = {}) {
  const c = audio()
  if (!c) return
  const gain = o.gain ?? 1
  if (!(gain > QUIET)) return
  const generation = generations.get(to)
  const take = nextTake(urls)
  const buffer = await load(c, take).catch(() => null)
  if (!buffer) {
    audioDiag("play.drop", { reason: "load-failed", bus: to, url: take })
    return
  }
  if (c.state !== "running") {
    audioDiag("play.drop", { reason: "ctx-not-running", bus: to, url: take, state: c.state })
    return
  }
  if (generations.get(to) !== generation) {
    audioDiag("play.drop", { reason: "bus-stopped", bus: to, url: take })
    return
  }
  const wait = stagger(c, urls[0], o.delay ?? 0)
  if (wait === null) {
    audioDiag("play.drop", { reason: "stagger", bus: to, url: take })
    return
  }
  const src = c.createBufferSource()
  const g = c.createGain()
  const handle = pool.acquire({
    bus: to,
    priority: o.priority ?? 0,
    gain,
    now: c.currentTime,
    evict: () => fadeEvict(c, g, src),
  })
  if (!handle) {
    audioDiag("play.drop", { reason: "voice-cap", bus: to, url: take, active: pool.count(to), priority: o.priority ?? 0, gain })
    return
  }
  src.onended = handle.release
  src.buffer = buffer
  src.playbackRate.value = (o.rate ?? 1) * (1 + (Math.random() * 2 - 1) * (o.vary ?? 0.04))
  g.gain.value = gain
  let tail: AudioNode = g
  if (o.muffle) {
    const low = c.createBiquadFilter()
    low.type = "lowpass"
    low.frequency.value = o.muffle
    g.connect(low)
    tail = low
  }
  src.connect(g)
  connectToBus(c, tail, to, o.pan)
  const start = c.currentTime + (o.delay ?? 0) + wait
  if (o.swell) {
    const { seconds, rise, fall } = o.swell
    g.gain.setValueAtTime(0, c.currentTime)
    g.gain.setValueAtTime(0, start)
    g.gain.linearRampToValueAtTime(gain, start + rise)
    g.gain.setValueAtTime(gain, start + seconds - fall)
    g.gain.linearRampToValueAtTime(0, start + seconds)
  }
  src.start(start)
  if (o.swell) src.stop(start + o.swell.seconds)
}
// Starts loading files the player is about to hear, so the first one is not late. Before the first touch there is no
// context to decode with, so they wait for it.
const waiting = new Set<string>()
export function preload(urls: string[]) {
  for (const u of urls) waiting.add(u)
  if (context) flush(context)
}
function flush(c: AudioContext) {
  for (const u of waiting) void load(c, u).catch(() => {})
  waiting.clear()
}

// ── Made sounds ──
let hiss: AudioBuffer | null = null
// A second of white noise, made once.
export function noise(c: AudioContext) {
  if (!hiss) {
    hiss = c.createBuffer(1, c.sampleRate, c.sampleRate)
    const d = hiss.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  }
  return hiss
}
// A gain that rises to `peak` at `t` over `attack` and dies away over `decay` seconds, into a bus.
export function envelope(c: AudioContext, to: Bus, t: number, peak: number, decay: number, attack = 0.002, pan?: number) {
  const g = c.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack)
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay)
  connectToBus(c, g, to, pan)
  return g
}
// Sine envelope shared by body thumps and pitched glass partials. A short attack gives the usual percussive hit.
export function thump(c: AudioContext, to: Bus, t: number, o: { peak: number; from: number; to: number; length: number; attack?: number; pan?: number; priority?: number }) {
  if (!(o.peak > QUIET)) return
  const osc = c.createOscillator()
  const g = envelope(c, to, t, o.peak, o.length, o.attack ?? 0.006, o.pan)
  const handle = pool.acquire({
    bus: to,
    priority: o.priority ?? 0,
    gain: o.peak,
    now: c.currentTime,
    evict: () => fadeEvict(c, g, osc),
  })
  if (!handle) {
    g.disconnect()
    return
  }
  osc.onended = handle.release
  osc.type = "sine"
  osc.frequency.setValueAtTime(o.from, t)
  osc.frequency.exponentialRampToValueAtTime(o.to, t + o.length)
  osc.connect(g)
  osc.start(t)
  osc.stop(t + o.length + (o.attack ?? 0) + 0.05)
}
// Noise through a band that slides from `from` to `to` Hz: air moving. No pitch, so never a chime.
export function whoosh(c: AudioContext, to: Bus, t: number, o: { peak: number; from: number; to: number; length: number; attack?: number; q?: number; pan?: number; priority?: number }) {
  if (!(o.peak > QUIET)) return
  const src = c.createBufferSource()
  const attack = o.attack ?? o.length * 0.35
  const g = envelope(c, to, t, o.peak, o.length - attack, attack, o.pan)
  const handle = pool.acquire({
    bus: to,
    priority: o.priority ?? 0,
    gain: o.peak,
    now: c.currentTime,
    evict: () => fadeEvict(c, g, src),
  })
  if (!handle) {
    g.disconnect()
    return
  }
  src.onended = handle.release
  src.buffer = noise(c)
  const band = c.createBiquadFilter()
  band.type = "bandpass"
  band.Q.value = o.q ?? 1.2
  band.frequency.setValueAtTime(o.from, t)
  band.frequency.exponentialRampToValueAtTime(o.to, t + o.length)
  src.connect(band).connect(g)
  src.start(t, Math.random() * 0.4, o.length + 0.05)
}
