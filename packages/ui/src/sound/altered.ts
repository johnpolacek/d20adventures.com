import { type AlteredVoiceId, alteredVoice, type KokoroVoiceId } from "./voices"

// The altered voices: a Kokoro voice made into something Kokoro cannot say by itself, such as someone speaking
// from behind a mask. Each engine calls this on the speech it has made, away from the page's thread, so the desktop
// app, the website and a hosted game's guests hear the same.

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
// with none for someone who stands in the room.
type Recipe = { layers: Layer[]; slow?: number; hall?: number }

const RECIPES: Record<AlteredVoiceId, Recipe> = {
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
  // A big, gruff man: lower and a little slower, with more chest under the words.
  fx_gruff: {
    layers: [
      { pitch: 0.86, gain: 1 },
      { pitch: 0.86, gain: 0.5, dull: 500 },
    ],
    slow: 1.06,
  },
}

/** The Kokoro voice that says the words, whether or not they are altered after. */
export function baseVoice(voice: string): KokoroVoiceId | string {
  return alteredVoice(voice)?.base ?? voice
}

/** The speech as this voice says it. Any voice that is not an altered one is given back as it came. */
export function alterSpeech(audio: Float32Array, rate: number, voice: string): Float32Array {
  const altered = alteredVoice(voice)
  if (!altered || !audio.length) return audio
  const { layers, slow = 1, hall = 0 } = RECIPES[altered.id]
  const length = Math.round(audio.length * slow)
  const mixed = new Float32Array(length + Math.ceil(rate * Math.max(0, ...layers.map((l) => l.late ?? 0))))
  for (const { pitch, gain, late = 0, dull } of layers) {
    const moved = pitch === 1 && slow === 1 ? audio : stretch(resample(audio, pitch), length, rate)
    const layer = dull ? lowPass(moved, dull, rate) : moved
    const start = Math.round(late * rate)
    for (let i = 0; i < layer.length; i++) mixed[start + i] += gain * layer[i]
  }
  return leveled(hall ? inHall(mixed, hall, rate) : eased(mixed, rate), loudness(audio))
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
