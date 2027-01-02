import { isFlung } from "@d20/gm-core/story/spell-phrases"
import { type AlteredVoiceId, alteredVoice, type MixedVoiceId, voiceById } from "./voices"

// The altered voices: a Kokoro voice made into something Kokoro cannot say by itself, such as someone speaking
// from behind a mask. Each engine calls this on the speech it has made, away from the page's thread, so the desktop
// app, the website and a hosted game's guests hear the same. Some of the mixed voices (mixed.ts) are shaped here too.

type Layer = {
  // How far the pitch is moved: under 1 is lower. The words do not get longer by it.
  pitch: number
  gain: number
  // How long after the first it speaks, so the layers are not heard as one throat.
  late?: number
  // Nothing much above this many Hz is kept, for a layer felt more than heard.
  dull?: number
}
// `slow` is how much longer the words take, at the same pitch, and `hall` how much of the hall is heard,
// with none for someone who stands in the room. `rasp` is a rough throat: how deep its flutter goes, and how hard the
// voice is pushed. Keep it off the deepest voices, where it is heard as a broken recording (John, 2026-12-27).
// `played` is how fast the recording is played, under 1 for lower and longer or over 1 for higher and shorter, and `speed` how fast the words are spoken
// before it, to keep the time. It moves a voice further than a layer's pitch can with nothing heard to break up.
type Recipe = { layers: Layer[]; slow?: number; hall?: number; rasp?: { depth: number; drive: number }; speed?: number; played?: number }

// A very big man: spoken faster, then played slower, with a little more weight at the bottom.
const huge = (speed: number, played: number): Recipe => ({
  layers: [
    { pitch: 1, gain: 1 },
    { pitch: 1, gain: 0.33, dull: 200 },
  ],
  speed,
  played,
})

// A small person, by the same means the other way: spoken slower, then played faster.
const small = (speed: number, played: number): Recipe => ({ layers: [{ pitch: 1, gain: 1 }], speed, played })

// A voice moved to another pitch, with more chest under the words when `chest` is given.
const shaped = (pitch: number, slow = 1, chest = 0, rasp?: Recipe["rasp"]): Recipe => ({
  layers: [{ pitch, gain: 1 }, ...(chest ? [{ pitch, gain: chest, dull: 500 }] : [])],
  slow,
  rasp,
})

const RECIPES: Record<AlteredVoiceId, Recipe> & Partial<Record<MixedVoiceId, Recipe>> = {
  // The Covenant's: a low voice through a wooden mask, its edge taken off and its chest left in.
  fx_masked: {
    layers: [
      { pitch: 0.84, gain: 1, dull: 2300 },
      { pitch: 0.84, gain: 0.22 },
      { pitch: 0.84, gain: 0.35, late: 0.004, dull: 700 },
    ],
    slow: 1.06,
    hall: 0.22,
  },
  fx_whisper: { layers: [{ pitch: 1, gain: 1 }], hall: 0.25 },
  mx_giant: huge(1.15, 0.8),
  mx_ogre: huge(1.1, 0.88),
  mx_old_bear: huge(1, 0.9),
  mx_brute: huge(1.12, 0.84),
  mx_gravel: huge(1.12, 0.84),
  mx_quarry: huge(1.12, 0.86),
  mx_warlord: huge(1.05, 0.92),
  mx_halfling: small(0.9, 1.2),
  mx_smuggler: shaped(1, 1, 0, { depth: 0.25, drive: 1.4 }),
  mx_captain: shaped(0.92, 1.02, 0.4),
  mx_stranger: shaped(0.94, 1.05, 0.2),
  mx_innkeeper: shaped(0.86, 1.04, 0.5),
  mx_magistrate: shaped(0.96),
  mx_farmer: shaped(0.94, 1.04, 0, { depth: 0.2, drive: 1.3 }),
  mx_old_king: shaped(1, 1.08, 0.3),
  mx_old_soldier: shaped(0.9, 1.08, 0.4, { depth: 0.4, drive: 1.6 }),
  mx_lord: shaped(0.93, 1.03, 0.3),
  mx_shield_maiden: shaped(0.92, 1, 0.2),
  mx_landlady: shaped(0.92, 1.03),
  mx_matriarch: shaped(0.86, 1.06, 0.2),
  mx_crone: shaped(0.94, 1.1, 0, { depth: 0.45, drive: 1.6 }),
}

// How an attack spell's words are said, over whatever voice says them: louder, and nothing else. Kokoro takes no
// direction, and an exclamation mark changes nothing it does. John heard distortion once the words were also made
// faster, higher, rough or given an echo (2027-01-01). No peak goes over `FLUNG_PEAK`, so none is clipped.
const FLUNG_LOUD = 1.45
const FLUNG_PEAK = 0.95

/** The Kokoro voice that says the words, whether or not they are altered after. */
export function baseVoice(voice: string): string {
  return alteredVoice(voice)?.base ?? voice
}

/** Whose English the words are sounded out in: "a" for American, "b" for British. */
export const accentOf = (voice: string) => (voiceById(baseVoice(voice))?.accent === "american" ? "a" : "b")

const recipeFor = (voice: string) => (RECIPES as Partial<Record<string, Recipe>>)[voice]

/** How fast Kokoro says the words for this voice, before they are altered. */
export const speedOf = (voice: string) => recipeFor(voice)?.speed ?? 1

/** The speech as this voice says it, and as an attack spell's words are flung when `text` is one. With nothing to change it is given back as it came. */
export function alterSpeech(spoken: Float32Array, rate: number, voice: string, text = ""): Float32Array {
  const recipe = recipeFor(voice)
  const voiced = recipe ? altered(spoken, rate, recipe) : spoken
  return isFlung(text) ? flung(voiced) : voiced
}

function flung(spoken: Float32Array): Float32Array {
  const peak = spoken.reduce((top, v) => Math.max(top, Math.abs(v)), 0)
  const by = Math.min(FLUNG_LOUD, FLUNG_PEAK / (peak || 1))
  return spoken.map((v) => v * by)
}

function altered(spoken: Float32Array, rate: number, recipe: Recipe): Float32Array {
  if (!spoken.length) return spoken
  const { layers, slow = 1, hall = 0, rasp, played = 1 } = recipe
  const audio = played === 1 ? spoken : slowed(spoken, played)
  const length = Math.round(audio.length * slow)
  const mixed = new Float32Array(length + Math.ceil(rate * Math.max(0, ...layers.map((l) => l.late ?? 0))))
  for (const { pitch, gain, late = 0, dull } of layers) {
    const moved = pitch === 1 && slow === 1 ? audio : stretch(resample(audio, pitch), length, rate)
    const layer = dull ? lowPass(moved, dull, rate) : moved
    const start = Math.round(late * rate)
    for (let i = 0; i < layer.length; i++) mixed[start + i] += gain * layer[i]
  }
  const said = rasp ? rasped(mixed, rasp.depth, rasp.drive, rate) : mixed
  return leveled(hall ? inHall(said, hall, rate) : eased(said, rate), loudness(audio))
}

// Roughened as a worn throat is: the loudness flutters 28 to 48 times a second, never evenly, and the peaks are pushed.
// The same words flutter the same way each time.
function rasped(x: Float32Array, depth: number, drive: number, rate: number) {
  const level = loudness(x) || 1
  const turn = Math.round(rate / 40)
  let seed = 7
  let phase = 0
  let hz = 38
  return x.map((v, i) => {
    if (i % turn === 0) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff
      hz = 28 + (20 * seed) / 0x7fffffff
    }
    phase += (2 * Math.PI * hz) / rate
    return Math.tanh((v / level) * drive * 0.4) * (1 - depth * (0.5 + 0.5 * Math.sin(phase)))
  })
}

// Played slower or faster with nothing added: each new sample is weighed from the sixteen around it, since a straight line
// between two leaves a hiss above the voice.
const REACH = 8
function slowed(x: Float32Array, by: number) {
  const out = new Float32Array(Math.floor(x.length / by))
  for (let i = 0; i < out.length; i++) {
    const at = i * by
    const k = Math.floor(at)
    let sum = 0
    for (let j = k - REACH + 1; j <= k + REACH; j++) {
      const d = Math.PI * (at - j)
      const near = d === 0 ? 1 : (Math.sin(d) / d) * (0.5 + 0.5 * Math.cos(d / REACH))
      sum += (x[j] ?? 0) * near
    }
    out[i] = sum
  }
  return out
}

// Played slower or faster: lower and longer, or higher and shorter.
function resample(x: Float32Array, by: number) {
  const out = new Float32Array(Math.floor(x.length / by))
  for (let i = 0; i < out.length; i++) {
    const at = i * by
    const k = Math.floor(at)
    out[i] = (x[k] ?? 0) * (1 - at + k) + (x[k + 1] ?? 0) * (at - k)
  }
  return out
}

// The same pitch at another length (WSOLA): short pieces laid over each other, each taken from where it runs on best
// from the last.
function stretch(x: Float32Array, length: number, rate: number) {
  const piece = 2 * Math.round(rate * 0.02)
  const half = piece / 2
  const reach = Math.round(rate * 0.01)
  const out = new Float32Array(length + piece)
  const by = x.length / length
  let last = 0
  for (let o = 0; o < length; o += half) {
    const want = Math.round(o * by)
    let best = want
    if (o > 0) {
      let top = Number.NEGATIVE_INFINITY
      for (let at = Math.max(0, want - reach); at <= want + reach; at += 2) {
        let match = 0
        for (let i = 0; i < half; i += 4) match += (x[at + i] ?? 0) * (x[last + half + i] ?? 0)
        if (match > top) {
          top = match
          best = at
        }
      }
    }
    for (let i = 0; i < piece; i++) out[o + i] += (x[best + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / piece))
    last = best
  }
  return out.subarray(0, length)
}

function lowPass(x: Float32Array, hz: number, rate: number) {
  const a = 1 - Math.exp((-2 * Math.PI * hz) / rate)
  let held = 0
  return x.map((v) => {
    held += a * (v - held)
    return held
  })
}

// The stone hall the voice stands in: four echoes of different lengths that die away, each softer in its high notes.
// The end is cut short, or the next words would wait for it.
const DIES = 1.3
const TAIL = 0.5
const ECHOES = [0.0297, 0.0371, 0.0411, 0.0437]
function inHall(x: Float32Array, wet: number, rate: number) {
  const tail = Math.round(rate * TAIL)
  const n = x.length + tail
  const out = new Float32Array(n)
  out.set(x)
  for (const seconds of ECHOES) {
    const late = Math.round(seconds * rate)
    const keep = 10 ** ((-3 * seconds) / DIES)
    const echo = new Float32Array(n)
    let held = 0
    for (let i = 0; i < n; i++) {
      held += 0.45 * ((echo[i - late] ?? 0) - held)
      echo[i] = (x[i] ?? 0) + keep * held
      out[i] += (wet * echo[i]) / ECHOES.length
    }
  }
  for (let i = 0; i < tail; i++) out[x.length + i] *= 1 - i / tail
  return out
}

// Let down to nothing over its last hundredth of a second, so it never ends on a click.
function eased(x: Float32Array, rate: number) {
  const n = Math.min(x.length, Math.round(rate * 0.01))
  for (let i = 0; i < n; i++) x[x.length - 1 - i] *= i / n
  return x
}

// How loud the spoken parts are, leaving the silences out.
function loudness(x: Float32Array) {
  let sum = 0
  let n = 0
  for (const v of x) {
    if (Math.abs(v) < 0.01) continue
    sum += v * v
    n++
  }
  return n ? Math.sqrt(sum / n) : 0
}

// As loud as the voice it was made from, with the peaks rounded off so none is clipped.
function leveled(x: Float32Array, want: number) {
  const by = want / (loudness(x) || 1)
  return x.map((v) => Math.tanh(v * by))
}
