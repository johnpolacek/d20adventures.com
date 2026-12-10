import { hash01, hashSeed } from "../kit/rng"

// Default idle speed: a 2.5s idle loop reads as hurried breathing at full speed, so figures breathe calmly unless a
// figure spec sets its own `pace`.
export const DEFAULT_IDLE_PACE = 0.45

// Uncorrelated low-discrepancy steps (golden-ratio conjugate and sqrt(2) - 1) so cast members in the same scene start
// well apart in their breathing cycle and drift at slightly different rates rather than breathing in lockstep.
const PHI = 0.6180339887498949
const TEMPO_STEP = Math.SQRT2 - 1
const PACE_SPREAD = 0.12

export const isIdleClip = (name: string | undefined) => !!name && /(?:^|[\s_-])idle(?:$|[\s_-])/i.test(name)

export interface IdleTiming {
  pace: number
  phase: number
  time: number
}

export interface IdleTimingOptions {
  index?: number
  count?: number
  basePace?: number
  duration?: number
  sceneSeed?: string
}

const fract = (n: number) => ((n % 1) + 1) % 1

// Per-figure idle speed and starting offset, deterministic from the figure's id and cast slot.
// - With `count > 1`, starting phases are golden-ratio spaced across the cast and tempos vary ±12% around `basePace`,
//   so characters standing together never breathe in sync.
// - With `count` omitted (independent cards, such as a multiplayer lobby), both phase and tempo come from hashing `id`.
// - With `count === 1`, the lone figure plays at `basePace` from the start of the clip (`phase = 0`).
export function idleTiming(id: string, opts: IdleTimingOptions = {}): IdleTiming {
  const { index = 0, count, basePace = DEFAULT_IDLE_PACE, duration = 0, sceneSeed = "" } = opts
  let phase = 0
  let tempoUnit = 0.5
  if (count === undefined) {
    phase = hash01(hashSeed("idle-phase", id))
    tempoUnit = hash01(hashSeed("idle-tempo", id))
  } else if (count > 1) {
    const basePhase = hash01(hashSeed("idle-phase", sceneSeed))
    const baseTempo = hash01(hashSeed("idle-tempo", sceneSeed))
    phase = fract(basePhase + index * PHI)
    tempoUnit = fract(baseTempo + index * TEMPO_STEP)
  }
  const pace = basePace * (1 + (tempoUnit * 2 - 1) * PACE_SPREAD)
  const time = duration > 0 ? phase * duration : 0
  return { pace, phase, time }
}
