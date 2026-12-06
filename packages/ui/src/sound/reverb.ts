// Procedural room acoustics for the stage FX bus: infers an acoustic space from the active ambience beds and builds
// lightweight, deterministic stereo impulse responses for Web Audio ConvolverNode (no external IR files needed).

export type ReverbSpace = "open" | "wood" | "cavern"

export interface ReverbPreset {
  readonly wet: number
  readonly seconds: number
  readonly decay: number
  readonly dampHz: number
}

export const REVERB_PRESETS: Record<ReverbSpace, ReverbPreset> = {
  open: { wet: 0, seconds: 0, decay: 1, dampHz: 4000 },
  // Taverns, inns, cabins, ship hulls: short, warm wooden room reflections.
  wood: { wet: 0.18, seconds: 0.55, decay: 3.6, dampHz: 3200 },
  // Dungeons, catacombs, crypts, caves: longer, darker stone tail.
  cavern: { wet: 0.34, seconds: 1.65, decay: 2.4, dampHz: 2200 },
}

const CAVERN_BEDS = new Set(["dungeon", "drip"])
const INDOOR_WOOD_BEDS = new Set(["hearth", "crowd", "roof-rain", "hull"])
const OUTDOOR_BEDS = new Set(["wind", "birds", "river"])

// Maps active set or room ambience beds to an acoustic space.
export function reverbSpaceFor(ambience: readonly string[]): ReverbSpace {
  let hasCavern = false
  let hasWood = false
  let hasOutdoor = false
  for (const bed of ambience) {
    if (CAVERN_BEDS.has(bed)) hasCavern = true
    if (INDOOR_WOOD_BEDS.has(bed)) hasWood = true
    if (OUTDOOR_BEDS.has(bed)) hasOutdoor = true
  }
  if (hasCavern) return "cavern"
  if (hasWood && !hasOutdoor) return "wood"
  return "open"
}

function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Generates deterministic, RMS-normalized stereo impulse-response channels with early reflections and high-frequency
// air/wall damping so switching rooms never spikes output level.
export function buildImpulse(sampleRate: number, space: Exclude<ReverbSpace, "open">): [Float32Array, Float32Array] {
  const preset = REVERB_PRESETS[space]
  const length = Math.max(1, Math.round(sampleRate * preset.seconds))
  const left = new Float32Array(length)
  const right = new Float32Array(length)
  const rand = mulberry32(space === "cavern" ? 0x51a7c0de : 0x7a0e1234)
  // 1-pole lowpass coefficient to soften upper frequencies as the tail decays.
  const alpha = Math.min(1, (2 * Math.PI * preset.dampHz) / (2 * Math.PI * preset.dampHz + sampleRate))
  let lpL = 0
  let lpR = 0

  for (let i = 0; i < length; i++) {
    const t = i / length
    const env = (1 - t) ** preset.decay
    // Slight pre-delay fade-in over first 8 ms keeps direct transients crisp.
    const pre = Math.min(1, i / Math.max(1, sampleRate * 0.008))
    const rawL = (rand() * 2 - 1) * env * pre
    const rawR = (rand() * 2 - 1) * env * pre
    lpL += alpha * (rawL - lpL)
    lpR += alpha * (rawR - lpR)
    left[i] = lpL
    right[i] = lpR
  }

  // Distinct stereo early-reflection taps give immediate sense of enclosure size.
  const earlyMs = space === "cavern" ? [14, 27, 43, 61] : [9, 16, 24, 33]
  const earlyAmp = space === "cavern" ? [0.42, 0.34, 0.28, 0.22] : [0.38, 0.28, 0.2, 0.14]
  for (let k = 0; k < earlyMs.length; k++) {
    const idxL = Math.min(length - 1, Math.round((earlyMs[k] / 1000) * sampleRate))
    const idxR = Math.min(length - 1, Math.round(((earlyMs[k] + 2.5) / 1000) * sampleRate))
    const sign = k % 2 === 0 ? 1 : -1
    left[idxL] += sign * earlyAmp[k]
    right[idxR] -= sign * earlyAmp[k]
  }

  // Normalize energy so cavern and wood tails stay consistent in perceived loudness.
  let sumSq = 0
  for (let i = 0; i < length; i++) sumSq += left[i] * left[i] + right[i] * right[i]
  const rms = Math.sqrt(sumSq / (length * 2))
  const scale = rms > 1e-6 ? 0.14 / rms : 1
  for (let i = 0; i < length; i++) {
    left[i] *= scale
    right[i] *= scale
  }
  return [left, right]
}
