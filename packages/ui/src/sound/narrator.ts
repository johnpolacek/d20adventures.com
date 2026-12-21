"use client"

import { audioDiag } from "./diag"
import { speechTrack } from "./speech-pose"
import { audio, bus, duck } from "./engine"
import type { Pronunciations } from "./pronunciations"
import { onSoundSetting } from "./settings"
import { isKokoroVoice, type KokoroVoiceId, parseVoiceGender } from "./voices"

// The narrator: the player's choice of voice, kept in the browser like the sound setting, and the voice itself, which
// Kokoro makes on the player's own machine. On, as the English woman, unless changed.

export const NARRATOR_VOICES = [
  { id: "bf_emma", label: "English Woman", gender: "female", other: "bm_george" },
  { id: "bm_george", label: "English Man", gender: "male", other: "bf_emma" },
  { id: "af_heart", label: "American Woman", gender: "female", other: "am_michael" },
  { id: "am_michael", label: "American Man", gender: "male", other: "af_heart" },
] as const
export type NarratorVoice = (typeof NARRATOR_VOICES)[number]["id"]
const DEFAULT: NarratorVoice = "bf_emma"

// A character's gender as their voice hears it: what the sheet says, or failing that the pronouns of their description.
// Undefined for a creature that is neither, which speaks in the narrator's voice.
export type Spoken = "female" | "male" | undefined
/** Either a resolved Kokoro voice id for a speaking character, or a legacy gender cue. */
export type SpeakerVoice = KokoroVoiceId | Spoken
export { parseVoiceGender as spokenGender }

// The voice a character's words are said in: their own resolved Kokoro voice when given, or the narrator's counterpart
// of the other gender when only gender is passed.
export function voiceFor(narrator: KokoroVoiceId, speaker: SpeakerVoice): KokoroVoiceId {
  if (isKokoroVoice(speaker)) return speaker
  const n = NARRATOR_VOICES.find((v) => v.id === narrator)
  return n && speaker && speaker !== n.gender ? n.other : narrator
}

// A paragraph's sentences in the voices that read them: the words inside quote marks in the speaker's, the rest in the
// narrator's. Each piece keeps the place of its sentence in sentences(text) and whether it is spoken dialogue.
function pieces(text: string, voice: KokoroVoiceId, speaker: SpeakerVoice): { text: string; voice: KokoroVoiceId; sentence: number; spoken: boolean }[] {
  const said = voiceFor(voice, speaker)
  if (!speaker) return sentences(text).map((t, sentence) => ({ text: t, voice, sentence, spoken: false }))
  const out: { text: string; voice: KokoroVoiceId; sentence: number; spoken: boolean }[] = []
  let quoted = false
  for (const [sentence, s] of sentences(text).entries()) {
    for (const [i, part] of s.split(/["“”]/).entries()) {
      if (i > 0) quoted = !quoted
      const t = part.trim()
      if (/[\p{L}\p{N}]/u.test(t)) out.push({ text: t, voice: quoted ? said : voice, sentence, spoken: quoted })
    }
  }
  return out
}

const KEY = "d20.narrator"
const listeners = new Set<() => void>()

// A guest in a hosted game hears the voice the host chose, and only turns it on or off. Undefined everywhere else.
const GUEST_KEY = "d20.narrator.guest"
let hostVoice: NarratorVoice | null | undefined
export function setHostVoice(voice: string | null | undefined) {
  const next = voice === undefined ? undefined : (NARRATOR_VOICES.find((n) => n.id === voice)?.id ?? null)
  if (next === hostVoice) return
  hostVoice = next
  for (const l of listeners) l()
}
// Whether the voice is the host's, so the setting offers on and off and not a choice of voices.
export const voiceIsHosts = () => hostVoice !== undefined

// The chosen voice, or null when the narrator is off.
export function narratorVoice(): NarratorVoice | null {
  if (hostVoice !== undefined) {
    try {
      return localStorage.getItem(GUEST_KEY) === "off" ? null : hostVoice
    } catch {
      return hostVoice
    }
  }
  try {
    const v = localStorage.getItem(KEY)
    if (v === "off") return null
    return NARRATOR_VOICES.find((n) => n.id === v)?.id ?? unchosen
  } catch {
    return unchosen
  }
}
// The voice before the player picks one. The website starts with none, since its voice is a large download.
let unchosen: NarratorVoice | null = DEFAULT
export function setNarratorDefault(voice: NarratorVoice | null) {
  unchosen = voice
}
export function setNarratorVoice(voice: NarratorVoice | null) {
  try {
    if (hostVoice !== undefined) localStorage.setItem(GUEST_KEY, voice ? "on" : "off")
    else {
      localStorage.setItem(KEY, voice ?? "off")
      if (voice) localStorage.setItem(LAST_KEY, voice)
    }
  } catch {}
  if (voice) warm()
  else stopDownload()
  for (const l of listeners) l()
}
// Whether the player has said yes or no to a narrator on this device, so a voice that is a download asks only once.
export function narratorChosen(): boolean {
  if (hostVoice !== undefined) return true
  try {
    return localStorage.getItem(KEY) !== null
  } catch {
    return true
  }
}
// The story panel's speaker: off, or back on in the voice last heard.
const LAST_KEY = "d20.narrator.last"
export function toggleNarrator() {
  if (narratorVoice()) return setNarratorVoice(null)
  let last: string | null = null
  try {
    last = localStorage.getItem(LAST_KEY)
  } catch {}
  setNarratorVoice(NARRATOR_VOICES.find((n) => n.id === last)?.id ?? DEFAULT)
}
export function onNarratorChange(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

// ── The model ──
// What makes the speech. The desktop app sets one that runs Kokoro in Node beside the game. The website sets
// narrator-web.ts, which runs it on the graphics card. Without one there is no narrator: on a browser's processor
// Kokoro made speech slower than it plays, and stalled on the play screen.
export type NarratorClip = { audio: Float32Array; rate: number }
// A voice the player's browser has to fetch before it can speak, as the website's is (narrator-web.ts). The desktop
// app's voice ships with it and a guest's is the host's, so neither has one, and nothing about a download is shown.
export type NarratorDownload = {
  megabytes: number
  // How much has come in, 0 to 1, while it does. Null before and after.
  share: () => number | null
  onShare: (listener: () => void) => () => void
  // Whether this browser and its graphics card can run the voice at all.
  supported: () => Promise<boolean>
  // Whether the voice is already kept in this browser, so nothing is fetched.
  cached: () => Promise<boolean>
  // Stops a download under way. What had fully arrived is kept.
  cancel: () => void
}
export type NarratorEngine = {
  load: () => Promise<void>
  download?: NarratorDownload
  // Aborted once no one wants the sentence: the paragraph was stopped, or the engine was replaced.
  say: (text: string, voice: KokoroVoiceId, signal?: AbortSignal) => Promise<NarratorClip>
  // The adventure's pronunciations (pronunciations.ts), for every sentence said after.
  names?: (list: Pronunciations) => Promise<void>
}

let engine: NarratorEngine | null = null
export type NarratorState = "cold" | "loading" | "ready" | "failed"
let state: NarratorState = "cold"
// Why it failed: it never loaded, or it loaded and then went quiet.
let failure: "load" | "stall" | null = null
// Bumped with each load, so one that was stopped does not mark the narrator ready or failed when it settles.
let loadId = 0
// Bumped with each engine, so a load the last one started does not mark the new one ready.
let generation = 0
// Puts an engine in place and returns the one it replaced. What the last engine made or was making is dropped, its
// sentences still being made are aborted, and the narrator's trust in it starts over. A voice already chosen warms the
// new one, as nothing else would.
export function setNarratorEngine(e: NarratorEngine | null): NarratorEngine | null {
  const prev = engine
  if (e === engine) return prev
  audioDiag("narrator.engine", { prev: prev ? "set" : "none", next: e ? "set" : "none", prevState: state })
  engine = e
  generation++
  loadId++
  state = "cold"
  failure = null
  spokeOnce = false
  for (const c of clips.values()) if (!c.settled) c.abort.abort()
  clips.clear()
  if (narratorVoice()) warm()
  if (names && e?.names) e.names(names).catch(() => {})
  for (const l of listeners) l()
  return prev
}
// An engine for as long as a screen is up: the release puts back the one before, unless another has taken over since.
export function holdNarratorEngine(e: NarratorEngine): () => void {
  const prev = setNarratorEngine(e)
  return () => {
    if (engine === e) setNarratorEngine(prev)
  }
}
// Whether this player can hear a narrator, for the setting to show.
// A guest whose host has no narrator has none either.
export const narratorAvailable = () => engine !== null && hostVoice !== null
// Where the voice stands, for the setting to show a load under way or one that failed.
export const narratorState = () => state
export const narratorFailure = () => (state === "failed" ? failure : null)
export const narratorDownload = () => engine?.download ?? null
// Picking Off while the voice is still coming in stops the download.
function stopDownload() {
  if (state !== "loading" || !engine?.download) return
  loadId++
  state = "cold"
  engine.download.cancel()
}

// Starts loading the model, so it is ready when the story is. A failed load tries again next time.
export function warmNarrator() {
  if (warm()) for (const l of listeners) l()
}
// Whether a load was started. The callers that tell the listeners themselves use this one.
function warm(): boolean {
  if (state === "loading" || state === "ready") return false
  if (!engine) return false
  state = "loading"
  failure = null
  const gen = generation
  const id = ++loadId
  const current = engine
  const loadStart = Date.now()
  audioDiag("narrator.state", { to: "loading" })
  current.load().then(
    () => {
      if (gen !== generation || id !== loadId) return
      state = "ready"
      audioDiag("narrator.state", { to: "ready", ms: Date.now() - loadStart })
      if (names && current.names) current.names(names).catch(() => {})
      for (const l of listeners) l()
    },
    (err) => {
      if (gen !== generation || id !== loadId) return
      state = "failed"
      failure = "load"
      audioDiag("narrator.state", { to: "failed", failure: "load", ms: Date.now() - loadStart, error: err instanceof Error ? err.message : String(err) })
      for (const l of listeners) l()
    }
  )
  return true
}
export const narratorReady = () => state === "ready"

// Sentences already made, so a replay or a step back is heard at once. One still being made is shared by everyone who
// asks for it, and aborted once the last of them lets go. One asked for with no signal is kept to the end.
type Made = { clip: Promise<NarratorClip>; abort: AbortController; users: number; kept: boolean; settled: boolean }
const clips = new Map<string, Made>()

// The names the playing adventure says its own way. New ones forget the sentences made with the last.
let namesKey = "{}"
let names: Pronunciations | null = null
export function setNarratorNames(list: Pronunciations) {
  const key = JSON.stringify(list)
  if (key === namesKey) return
  namesKey = key
  names = list
  for (const c of clips.values()) if (!c.settled) c.abort.abort()
  clips.clear()
  if (engine?.names) engine.names(list).catch(() => {})
}
const KEEP = 80
function say(text: string, voice: KokoroVoiceId, signal?: AbortSignal): Promise<NarratorClip> {
  if (signal?.aborted) return Promise.reject(signal.reason)
  const key = `${voice}|${text}`
  let made = clips.get(key)
  if (!made) {
    if (!engine) return Promise.reject(new Error("No narrator"))
    const abort = new AbortController()
    const m: Made = { clip: engine.say(text, voice, abort.signal), abort, users: 0, kept: false, settled: false }
    m.clip.then(
      () => {
        m.settled = true
      },
      () => {
        m.settled = true
        if (clips.get(key) === m) clips.delete(key)
      }
    )
    clips.set(key, m)
    if (clips.size > KEEP) clips.delete(clips.keys().next().value!)
    made = m
  }
  const m = made
  if (!signal) m.kept = true
  else if (!signal.aborted) {
    m.users++
    signal.addEventListener(
      "abort",
      () => {
        m.users--
        // Looked at once the current work is done, so a paragraph that takes over the next one's sentence keeps it.
        queueMicrotask(() => {
          if (m.users > 0 || m.kept || m.settled) return
          m.abort.abort()
          if (clips.get(key) === m) clips.delete(key)
        })
      },
      { once: true }
    )
  }
  return m.clip
}

// A paragraph in sentences, short ones kept with the next, so the first is heard soon and none runs past the model's
// limit.
export function sentences(text: string): string[] {
  const parts = text
    .replace(/\s+/g, " ")
    .trim()
    .split(/(?<=[.!?…]["”’)]?)\s+/)
  const out: string[] = []
  for (const p of parts) {
    if (out.length && out[out.length - 1].length < 40) out[out.length - 1] += ` ${p}`
    else if (p) out.push(p)
  }
  return out
}

// Which of a paragraph's sentences, as the narrator reads them, holds a phrase: where a cue tied to those words plays.
// The first, when no sentence holds it.
export function sentenceOf(text: string, phrase: string): number {
  const want = phrase.replace(/\s+/g, " ").trim().toLowerCase().slice(0, 40)
  if (!want) return 0
  return Math.max(0, sentences(text).findIndex((s) => s.toLowerCase().includes(want)))
}

// A paragraph's pieces as the narrator says them, each with its clip, made once and kept like the rest. The host of a
// hosted game makes them so its guests hear the same words (hosted-voice.ts in the desktop app).
export function narrationClips(text: string, voice: KokoroVoiceId, speaker?: SpeakerVoice) {
  return pieces(text, voice, speaker).map((p) => ({ text: p.text, voice: p.voice, clip: (signal?: AbortSignal) => say(p.text, p.voice, signal) }))
}

// Makes a paragraph ahead of time, for the one the player will read next. `signal` lets it go when that is no longer so.
export function prepareNarration(text: string, voice: KokoroVoiceId, speaker?: SpeakerVoice, signal?: AbortSignal) {
  if (state !== "ready") return
  for (const p of pieces(text, voice, speaker)) say(p.text, p.voice, signal).catch(() => {})
}

// Narration sits over the other sounds: the voice bus is at the master's level, so the words are lifted above it, though
// not so far that the place's beds are lost under them. The player's Voice volume goes on top (settings.ts).
const LIFT = 1.3

// A sentence that has not come after this long is given up, so the story never waits on a narrator that has stalled.
// The wait does not run while the words are paused, as under the first-look tour, since nothing waits on them then.
// Kokoro takes about 3 s a sentence, and far longer while a new game is starting, so a first sentence that is only
// slow does not turn the narrator off: it is off until the page is loaded again only if that sentence fails, or has
// still not come after STALLED_MS.
const LATE_MS = 12_000
const STALLED_MS = 60_000
let spokeOnce = false
function failNarrator() {
  if (spokeOnce || state !== "ready") return
  state = "failed"
  failure = "stall"
  audioDiag("narrator.state", { to: "failed", failure: "stall" })
  for (const l of listeners) l()
}

// A paragraph being read aloud: `done` settles when the last sentence ends, or at once when stopped, with whether any of
// it was heard. `pause` holds the words where they are and `resume` goes on from there. `progress` is how much of the
// paragraph has been heard, 0 to 1, each piece weighed by its length, so it moves steadily while later ones are still
// being made.
// `stalling` is a first sentence that came late before the narrator has ever spoken: the paragraph is given up and
// `done` has settled, but the sentence is still watched, and the narrator is turned off if it fails or never comes.
export type SpeakPhase =
  | { kind: "buffering" }
  | { kind: "playing" }
  | { kind: "paused"; heldAt: number }
  | { kind: "stalling" }
  | { kind: "stopped" }

export type Speaking = { mouth?: () => { open: number; round: number } | undefined; done: Promise<boolean>; stop: () => void; pause: () => void; resume: () => void; progress: () => number; phase?: () => SpeakPhase }

// Halfband 2x windowed-sinc upsampler (Blackman window, 16 taps per odd sample). Kokoro outputs 24 kHz PCM while
// macOS/WebKit runs AudioContext at 48 kHz; WebKit's AudioBufferSourceNode linearly interpolates mismatched rates,
// creating mirrored spectral aliasing above 12 kHz and extra real-time work on the audio IO thread. Upsampling once
// per clip gives a bandlimited 48 kHz buffer with >65 dB stopband rejection and 1:1 playback on 48 kHz devices.
const UPSAMPLE_HALF = 8
const UPSAMPLE_TAPS = (() => {
  const taps = new Float32Array(UPSAMPLE_HALF)
  let sum = 0
  for (let k = 0; k < UPSAMPLE_HALF; k++) {
    const d = k + 0.5
    const sinc = (k % 2 === 0 ? 1 : -1) / (Math.PI * d)
    const win = 0.42 + 0.5 * Math.cos((Math.PI * d) / UPSAMPLE_HALF) + 0.08 * Math.cos((2 * Math.PI * d) / UPSAMPLE_HALF)
    taps[k] = sinc * win
    sum += taps[k]
  }
  const scale = 0.5 / sum
  for (let k = 0; k < UPSAMPLE_HALF; k++) taps[k] *= scale
  return taps
})()

export function upsample2x(input: Float32Array): Float32Array {
  const len = input.length
  const out = new Float32Array(len * 2)
  if (!len) return out
  const last = len - 1
  for (let n = 0; n < len; n++) {
    out[n * 2] = input[n]
    let acc = 0
    for (let k = 0; k < UPSAMPLE_HALF; k++) {
      const a = n - k
      const b = n + 1 + k
      acc += UPSAMPLE_TAPS[k] * (input[a < 0 ? 0 : a] + input[b > last ? last : b])
    }
    out[n * 2 + 1] = acc
  }
  return out
}

// Maximum stereo pan for spoken dialogue: wide enough to place a speaker clearly left or right of center without
// pushing speech uncomfortably hard into a single ear on headphones.
export const VOICE_PAN_MAX = 0.65
export function clampVoicePan(pan: number | undefined): number {
  if (pan === undefined || !Number.isFinite(pan)) return 0
  return Math.max(-VOICE_PAN_MAX, Math.min(VOICE_PAN_MAX, pan))
}

export interface SpeakRuntime {
  context: Pick<AudioContext, "currentTime" | "createGain" | "createBufferSource" | "createBuffer"> & {
    sampleRate?: number
    state?: AudioContextState
    createStereoPanner?: () => StereoPannerNode
  }
  voiceBus: AudioNode
  duck: () => () => void
  onSoundOff: (cb: () => void) => () => void
  synthesize: (text: string, voice: KokoroVoiceId, signal?: AbortSignal) => Promise<NarratorClip>
  hasSpokenOnce: () => boolean
  markSpoken: () => void
  onStalled: () => void
  lateMs?: number
  stalledMs?: number
}

export function createSpeaking(
  text: string,
  voice: KokoroVoiceId,
  runtime: SpeakRuntime,
  onSentence?: (index: number) => void,
  speaker?: SpeakerVoice,
  pan?: number | (() => number)
): Speaking | null {
  const lines = pieces(text, voice, speaker)
  if (!lines.length) return null
  const c = runtime.context
  const lateMs = runtime.lateMs ?? LATE_MS
  const stalledMs = runtime.stalledMs ?? STALLED_MS
  const speakStart = Date.now()
  audioDiag("narrator.speak-start", {
    pieces: lines.length,
    voice,
    speaker: speaker ?? "none",
    state: c.state,
    t: c.currentTime,
  })
  // Aborted once the paragraph is stopped, or once a stall being watched settles.
  const making = new AbortController()
  const made = lines.map((p) => runtime.synthesize(p.text, p.voice, making.signal))
  for (const m of made) m.catch(() => {})
  const total = lines.reduce((n, p) => n + p.text.length, 0)
  // Each piece's place on the paragraph's own clock, which stands still while paused. `base` is when that clock read
  // zero on the context's, and `phase.heldAt` is where it stopped when paused.
  type Piece = { mouth?: ReturnType<typeof speechTrack>; buffer: AudioBuffer; start: number; weight: number; sentence: number; first: boolean; spoken: boolean; src?: AudioBufferSourceNode }
  const placed: Piece[] = []
  let base = c.currentTime + 0.05
  let phase: SpeakPhase = { kind: "buffering" }
  // Stalling is over as far as the paragraph goes: nothing more is played, paused or resumed.
  const isStopped = () => phase.kind === "stopped" || phase.kind === "stalling"
  const isPaused = () => phase.kind === "paused"
  const now = () => (phase.kind === "paused" ? phase.heldAt : c.currentTime - base)
  let skipped = 0
  let all = false
  let heardAny = false
  let finish = () => {}
  // The ambience dips while the words are heard, and eases back after (engine.ts, DUCK).
  let unduck: (() => void) | null = null
  const heard: ReturnType<typeof setTimeout>[] = []
  let lateTimer: ReturnType<typeof setTimeout> | null = null
  let cancelLate: (() => void) | null = null
  let stalledTimer: ReturnType<typeof setTimeout> | null = null
  let panTimer: ReturnType<typeof setInterval> | null = null
  const gain = c.createGain()
  gain.gain.value = LIFT
  gain.connect(runtime.voiceBus)
  let speechGain: GainNode | null = null
  let speechPanner: StereoPannerNode | null = null
  const samplePan = () => clampVoicePan(typeof pan === "function" ? pan() : pan)
  const applyPan = (instant: boolean) => {
    if (!speechPanner) return
    const next = samplePan()
    if (!instant && typeof speechPanner.pan.setTargetAtTime === "function") {
      speechPanner.pan.setTargetAtTime(next, c.currentTime, 0.06)
    } else {
      speechPanner.pan.value = next
    }
  }
  if (pan !== undefined && typeof c.createStereoPanner === "function") {
    speechGain = c.createGain()
    speechGain.gain.value = LIFT
    speechPanner = c.createStereoPanner()
    speechGain.connect(speechPanner)
    speechPanner.connect(runtime.voiceBus)
    applyPan(true)
  }
  const stopPanTrack = () => {
    if (panTimer !== null) {
      clearInterval(panTimer)
      panTimer = null
    }
  }
  const startPanTrack = () => {
    if (!speechPanner || typeof pan !== "function" || panTimer !== null) return
    panTimer = setInterval(() => applyPan(false), 120)
  }
  const clearStalled = () => {
    if (stalledTimer !== null) {
      clearTimeout(stalledTimer)
      stalledTimer = null
    }
  }
  const clearLate = () => {
    if (lateTimer !== null) {
      clearTimeout(lateTimer)
      lateTimer = null
    }
    const wake = cancelLate
    cancelLate = null
    wake?.()
  }
  const silence = (p: Piece) => {
    if (!p.src) return
    p.src.onended = null
    p.src.stop()
    p.src = undefined
  }
  // Lets go of the sound and settles `done`. Stopped or stalling, nothing more is played.
  const release = (next: { kind: "stopped" } | { kind: "stalling" }, reason: string) => {
    phase = next
    if (next.kind === "stopped") making.abort()
    clearLate()
    stopPanTrack()
    heard.forEach(clearTimeout)
    heard.length = 0
    placed.forEach(silence)
    gain.disconnect()
    speechGain?.disconnect()
    speechPanner?.disconnect()
    unduck?.()
    unduck = null
    audioDiag("narrator.stop", {
      reason,
      kind: next.kind,
      heardAny,
      skipped,
      pieces: lines.length,
      ms: Date.now() - speakStart,
      t: c.currentTime,
    })
    finish()
  }
  // A stall being watched is the narrator's to judge, not the paragraph's, so stopping the paragraph leaves it running.
  const stopWith = (reason: string) => {
    if (phase.kind === "stopped" || phase.kind === "stalling") return
    release({ kind: "stopped" }, reason)
  }
  const stop = () => stopWith("caller")
  const watchStall = (m: Promise<NarratorClip>) => {
    const watchStart = Date.now()
    release({ kind: "stalling" }, "stalling")
    const settle = (stalled: boolean) => {
      if (phase.kind !== "stalling") return
      clearStalled()
      phase = { kind: "stopped" }
      making.abort()
      audioDiag("narrator.stall-settled", { stalled, ms: Date.now() - watchStart })
      if (stalled) runtime.onStalled()
    }
    stalledTimer = setTimeout(() => {
      stalledTimer = null
      settle(true)
    }, stalledMs)
    m.then(
      () => settle(false),
      () => settle(true)
    )
  }
  // The last piece has ended once they are all made and none is left to play.
  const ended = () => {
    if (isStopped() || phase.kind === "paused") return
    if (!placed.some((p) => p?.spoken && p.src)) stopPanTrack()
    // The audio clock can round down when onended fires. There is no later event to check it again.
    if (all && placed.every((p) => !p.src)) stopWith("ended")
  }
  const play = (p: Piece) => {
    if (isStopped() || phase.kind === "paused") return
    const offset = Math.max(0, now() - p.start)
    if (offset >= p.buffer.duration) return
    const src = c.createBufferSource()
    src.buffer = p.buffer
    if (p.spoken && speechGain) {
      applyPan(!placed.some((x) => x?.spoken && x.src))
      src.connect(speechGain)
      startPanTrack()
    } else {
      src.connect(gain)
    }
    src.start(Math.max(c.currentTime, base + p.start), offset)
    src.onended = () => {
      p.src = undefined
      ended()
    }
    p.src = src
    phase = { kind: "playing" }
    if (!unduck) unduck = runtime.duck()
    if (onSentence && p.first && offset === 0) heard.push(setTimeout(() => phase.kind !== "stopped" && onSentence(p.sentence), Math.max(0, (base + p.start - c.currentTime) * 1000)))
  }
  // Sound turned off mid-sentence holds the context, so the narration would never end: it stops instead.
  const unsound = runtime.onSoundOff(() => stopWith("sound-off"))
  const done = new Promise<boolean>((resolve) => {
    finish = () => {
      unsound()
      resolve(heardAny)
    }
    void (async () => {
      let at = 0
      for (const [i, m] of made.entries()) {
        if (isStopped()) return
        const pieceWaitStart = Date.now()
        const late = new Promise<"late" | "stopped">((r) => {
          cancelLate = () => r("stopped")
          const wait = () => {
            lateTimer = setTimeout(() => {
              lateTimer = null
              if (isStopped()) return r("stopped")
              if (!isPaused()) return r("late")
              wait()
            }, lateMs)
          }
          wait()
        })
        let pieceError: string | null = null
        const clip = await Promise.race([
          m.catch((err) => {
            pieceError = err instanceof Error ? err.message : String(err)
            return null
          }),
          late,
        ])
        const waitMs = Date.now() - pieceWaitStart
        if (lateTimer !== null) {
          clearTimeout(lateTimer)
          lateTimer = null
        }
        cancelLate = null
        if (isStopped() || clip === "stopped") return
        if (clip === "late") {
          const action = !heardAny && !runtime.hasSpokenOnce() ? "watchStall" : "break"
          audioDiag("narrator.late", {
            piece: i + 1,
            of: lines.length,
            voice: lines[i].voice,
            lateMs,
            waitMs,
            heardAny,
            spokenOnce: runtime.hasSpokenOnce(),
            action,
          })
          if (action === "watchStall") return watchStall(m)
          break
        }
        if (!clip) {
          audioDiag("narrator.piece-error", {
            piece: i + 1,
            of: lines.length,
            voice: lines[i].voice,
            ms: waitMs,
            error: pieceError ?? "null-clip",
          })
          skipped += lines[i].text.length
          continue
        }
        runtime.markSpoken()
        heardAny = true
        const use2x = typeof c.sampleRate === "number" && c.sampleRate >= clip.rate * 1.5
        const samples = use2x ? upsample2x(clip.audio) : clip.audio
        const rate = use2x ? clip.rate * 2 : clip.rate
        const buffer = c.createBuffer(1, samples.length, rate)
        buffer.copyToChannel(samples as Float32Array<ArrayBuffer>, 0)
        const currentPos = now()
        if (i > 0 && at > 0 && currentPos > at + 0.08) {
          audioDiag("narrator.gap", {
            piece: i + 1,
            of: lines.length,
            voice: lines[i].voice,
            gapMs: Math.round((currentPos - at) * 1000),
            waitMs,
            t: c.currentTime,
          })
        } else if (waitMs > 2500) {
          audioDiag("narrator.slow-synth", {
            piece: i + 1,
            of: lines.length,
            voice: lines[i].voice,
            waitMs,
            durSec: buffer.duration,
          })
        }
        const p: Piece = { buffer, start: Math.max(at, currentPos), weight: lines[i].text.length, sentence: lines[i].sentence, first: lines[i - 1]?.sentence !== lines[i].sentence, spoken: lines[i].spoken }
        if (p.spoken) p.mouth = speechTrack(samples, rate)
        at = p.start + buffer.duration
        placed[i] = p
        if (!isPaused()) play(p)
      }
      if (isStopped()) return
      all = true
      // Pieces given up leave holes, so the list is closed up before the end is looked for.
      for (let i = placed.length - 1; i >= 0; i--) if (!placed[i]) placed.splice(i, 1)
      if (!heardAny) return stopWith("empty")
      ended()
    })()
  })
  const pause = () => {
    if (isStopped() || phase.kind === "paused") return
    const heldAt = Math.max(0, now())
    phase = { kind: "paused", heldAt }
    audioDiag("narrator.pause", { heldAt, t: c.currentTime })
    stopPanTrack()
    heard.forEach(clearTimeout)
    heard.length = 0
    placed.forEach(silence)
    unduck?.()
    unduck = null
  }
  const resume = () => {
    if (phase.kind !== "paused") return
    audioDiag("narrator.resume", { heldAt: phase.heldAt, t: c.currentTime })
    base = c.currentTime + 0.05 - phase.heldAt
    phase = placed.some(Boolean) ? { kind: "playing" } : { kind: "buffering" }
    for (const p of placed) if (p) play(p)
    ended()
  }
  const progress = () => {
    if (isStopped()) return heardAny ? 1 : 0
    const t = now()
    let got = skipped
    for (const p of placed) if (p) got += p.weight * Math.min(1, Math.max(0, (t - p.start) / p.buffer.duration))
    return total ? Math.min(1, got / total) : 0
  }
  const mouth = () => {
    if (phase.kind !== "playing") return
    const t = now()
    const p = placed.find(p => p?.src && p.spoken && t >= p.start && t < p.start + p.buffer.duration)
    return p?.mouth?.(t - p.start)
  }
  return { done, stop, pause, resume, progress, mouth, phase: () => phase }
}

const activeSpeakings = new Set<Speaking>()

export function narratorSnapshot() {
  return {
    state,
    failure,
    voice: narratorVoice(),
    spokeOnce,
    active: activeSpeakings.size,
    activePhases: [...activeSpeakings].map((s) => s.phase?.().kind ?? "unknown"),
  }
}

// Reads a paragraph aloud on the voice bus. Null when there is no sound to play it on. `onSentence` is told as each
// sentence is heard, by its place in sentences(text), so what the stage shows keeps time with the words. A speaker's
// resolved Kokoro voice (or legacy gender cue) says their quoted words in their voice (voiceFor), panned left-right via
// `pan` when supplied while narration stays centered.
export function speak(
  text: string,
  voice: KokoroVoiceId,
  onSentence?: (index: number) => void,
  speaker?: SpeakerVoice,
  pan?: number | (() => number)
): Speaking | null {
  const c = audio()
  // A context still waking from the first touch, or held while the tab is hidden, plays the words once it runs.
  if (!c || state !== "ready") {
    audioDiag("narrator.speak-blocked", { hasCtx: Boolean(c), ctxState: c?.state ?? "none", narratorState: state })
    return null
  }
  const gen = generation
  const sp = createSpeaking(
    text,
    voice,
    {
      context: c,
      voiceBus: bus("voice"),
      duck,
      onSoundOff: (cb) => onSoundSetting((on) => !on && cb()),
      synthesize: say,
      hasSpokenOnce: () => gen !== generation || spokeOnce,
      markSpoken: () => {
        if (gen === generation) spokeOnce = true
      },
      onStalled: () => {
        if (gen === generation) failNarrator()
      },
    },
    onSentence,
    speaker,
    pan
  )
  if (sp) {
    activeSpeakings.add(sp)
    void sp.done.finally(() => activeSpeakings.delete(sp))
  }
  return sp
}
