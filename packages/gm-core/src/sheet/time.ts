import { z } from "zod"

/**
 * Elapsed adventure time and SRD 5.2.1 duration/cooldown tracking.
 *
 * Pure, Convex-safe module (zero @d20/srd imports). Scoped strictly to SRD 5.2.1 mechanics:
 * - Combat round = 6 seconds (p. 13)
 * - Short Rest = 1 hour (p. 187)
 * - Long Rest = 8 hours, with a 16-hour wait after finishing before starting another (p. 185)
 * - Spell/ward durations (1 min / 10 min / 1 hr / 8 hr / 24 hr / 10 days / 120 days)
 * - Speak with Dead 10-day corpse cooldown (p. 164)
 * - Mundane light burn times (Torch/Candle 1 hr, Lamp/Lantern Oil 6 hr, pp. 96-99)
 */

export const SECONDS_PER_ROUND = 6
export const SECONDS_PER_MINUTE = 60
export const SECONDS_PER_HOUR = 3600
export const SECONDS_PER_DAY = 86400

export const SHORT_REST_SECONDS = SECONDS_PER_HOUR
export const LONG_REST_SECONDS = 8 * SECONDS_PER_HOUR
/** How long each rest takes, and the name its entries have in the story. */
export const REST_SECONDS = { short: SHORT_REST_SECONDS, long: LONG_REST_SECONDS } as const
export const REST_NAMES = { short: "Short Rest", long: "Long Rest" } as const
/** SRD 5.2.1 p. 185: "After you finish a Long Rest, you must wait at least 16 hours before starting another one." */
export const LONG_REST_COOLDOWN_SECONDS = 16 * SECONDS_PER_HOUR
/** SRD 5.2.1 p. 164: Speak with Dead cannot target the same corpse again for 10 days. */
export const SPEAK_WITH_DEAD_COOLDOWN_SECONDS = 10 * SECONDS_PER_DAY
/** Default exploration beat advancement (1 minute). */
export const DEFAULT_EXPLORATION_TURN_SECONDS = SECONDS_PER_MINUTE
/** Default encounter transition advancement (10 minutes). */
export const DEFAULT_TRANSITION_SECONDS = 10 * SECONDS_PER_MINUTE

export type TimeUnit = "second" | "round" | "minute" | "hour" | "day"

export const timedEntrySchema = z.object({
  expiresAt: z.number().int().min(0),
  label: z.string().min(1).max(160),
  kind: z.string().min(1).max(60),
  targetId: z.string().min(1).max(120).optional(),
})
export type TimedEntry = z.infer<typeof timedEntrySchema>

export const adventureClockSchema = z.object({
  seconds: z.number().int().min(0),
  lastLongRestAt: z.number().int().min(0).optional(),
  corpseSpokenAt: z.record(z.string(), z.number().int().min(0)).optional(),
  timers: z.record(z.string(), timedEntrySchema).optional(),
})
export type AdventureClock = z.infer<typeof adventureClockSchema>

export const emptyClock = (): AdventureClock => ({ seconds: 0 })

export function durationToSeconds(amount: number, unit: TimeUnit): number {
  const n = Math.max(0, Math.floor(amount))
  switch (unit) {
    case "second":
      return n
    case "round":
      return n * SECONDS_PER_ROUND
    case "minute":
      return n * SECONDS_PER_MINUTE
    case "hour":
      return n * SECONDS_PER_HOUR
    case "day":
      return n * SECONDS_PER_DAY
  }
}

export type ExpiredTimer = TimedEntry & { id: string }

/** Advance elapsed adventure time deterministically and collect any expired named timers. */
export function advanceClock(
  clock: AdventureClock | undefined,
  deltaSeconds: number
): { clock: AdventureClock; expired: ExpiredTimer[] } {
  const base = clock ?? emptyClock()
  const delta = Math.max(0, Math.floor(deltaSeconds))
  const nextSeconds = base.seconds + delta
  const expired: ExpiredTimer[] = []
  let nextTimers: Record<string, TimedEntry> | undefined
  if (base.timers) {
    const kept: Record<string, TimedEntry> = {}
    for (const [id, entry] of Object.entries(base.timers)) {
      if (entry.expiresAt <= nextSeconds) {
        expired.push({ id, ...entry })
      } else {
        kept[id] = entry
      }
    }
    if (Object.keys(kept).length > 0) nextTimers = kept
  }
  return {
    clock: {
      seconds: nextSeconds,
      ...(base.lastLongRestAt !== undefined ? { lastLongRestAt: base.lastLongRestAt } : {}),
      ...(base.corpseSpokenAt && Object.keys(base.corpseSpokenAt).length > 0 ? { corpseSpokenAt: { ...base.corpseSpokenAt } } : {}),
      ...(nextTimers ? { timers: nextTimers } : {}),
    },
    expired,
  }
}

/** Advance clock by one combat round (6s) or exploration turn (60s by default). */
export function advanceRoundClock(
  clock: AdventureClock | undefined,
  inCombat: boolean,
  explorationSeconds = DEFAULT_EXPLORATION_TURN_SECONDS
): { clock: AdventureClock; expired: ExpiredTimer[] } {
  return advanceClock(clock, inCombat ? SECONDS_PER_ROUND : explorationSeconds)
}

/** Advance clock on encounter transition (10 min default, or authored override). */
export function advanceTransitionClock(
  clock: AdventureClock | undefined,
  deltaSeconds = DEFAULT_TRANSITION_SECONDS
): { clock: AdventureClock; expired: ExpiredTimer[] } {
  return advanceClock(clock, deltaSeconds)
}

/** Check SRD 5.2.1 p. 185 16-hour wait after finishing a Long Rest before starting another one. */
export function canStartLongRest(clock: AdventureClock | undefined): { allowed: boolean; hoursRemaining: number } {
  if (!clock || clock.lastLongRestAt === undefined) return { allowed: true, hoursRemaining: 0 }
  const elapsedSince = clock.seconds - clock.lastLongRestAt
  if (elapsedSince >= LONG_REST_COOLDOWN_SECONDS) return { allowed: true, hoursRemaining: 0 }
  const remainingSec = LONG_REST_COOLDOWN_SECONDS - elapsedSince
  return { allowed: false, hoursRemaining: Math.ceil(remainingSec / SECONDS_PER_HOUR) }
}

/** Advance clock for a Short Rest (1 hr) or Long Rest (8 hr, stamping lastLongRestAt). */
export function advanceRestClock(
  clock: AdventureClock | undefined,
  kind: "short" | "long"
): { clock: AdventureClock; expired: ExpiredTimer[] } {
  const { clock: next, expired } = advanceClock(clock, kind === "long" ? LONG_REST_SECONDS : SHORT_REST_SECONDS)
  return {
    clock: kind === "long" ? { ...next, lastLongRestAt: next.seconds } : next,
    expired,
  }
}

/** Check SRD 5.2.1 p. 164 Speak with Dead 10-day cooldown for a specific corpse. */
export function canSpeakWithDead(clock: AdventureClock | undefined, corpseId: string): { allowed: boolean; daysRemaining: number } {
  const last = clock?.corpseSpokenAt?.[corpseId]
  if (last === undefined) return { allowed: true, daysRemaining: 0 }
  const elapsed = (clock?.seconds ?? 0) - last
  if (elapsed >= SPEAK_WITH_DEAD_COOLDOWN_SECONDS) return { allowed: true, daysRemaining: 0 }
  return { allowed: false, daysRemaining: Math.ceil((SPEAK_WITH_DEAD_COOLDOWN_SECONDS - elapsed) / SECONDS_PER_DAY) }
}

/** Record that Speak with Dead was cast on `corpseId` at the current clock time. */
export function recordSpeakWithDead(clock: AdventureClock | undefined, corpseId: string): AdventureClock {
  const base = clock ?? emptyClock()
  return {
    ...base,
    corpseSpokenAt: { ...(base.corpseSpokenAt ?? {}), [corpseId]: base.seconds },
  }
}

/** Register or replace a named timer expiring `durationSec` seconds from now. */
export function setClockTimer(
  clock: AdventureClock | undefined,
  id: string,
  entry: { durationSec: number; label: string; kind: string; targetId?: string }
): AdventureClock {
  const base = clock ?? emptyClock()
  const expiresAt = base.seconds + Math.max(1, Math.floor(entry.durationSec))
  return {
    ...base,
    timers: {
      ...(base.timers ?? {}),
      [id]: {
        expiresAt,
        label: entry.label,
        kind: entry.kind,
        ...(entry.targetId ? { targetId: entry.targetId } : {}),
      },
    },
  }
}

export function hasActiveTimer(clock: AdventureClock | undefined, id: string): boolean {
  const entry = clock?.timers?.[id]
  if (!entry) return false
  return entry.expiresAt > (clock?.seconds ?? 0)
}

export function clearClockTimer(clock: AdventureClock | undefined, id: string): AdventureClock {
  const base = clock ?? emptyClock()
  if (!base.timers || !(id in base.timers)) return base
  const next = { ...base.timers }
  delete next[id]
  return {
    ...base,
    ...(Object.keys(next).length > 0 ? { timers: next } : { timers: undefined }),
  }
}

/** Expire spellEffects carrying `expiresAtSeconds` on characters when elapsed adventure time passes them. */
export function expireTimedSpellEffects<
  T extends {
    id?: string
    name?: string
    concentration?: { spell: string }
    spellEffects?: readonly { spell: string; by: string; expiresAtSeconds?: number }[]
  },
>(characters: readonly T[], nowSeconds: number): { characters: T[]; facts: string[] } {
  const facts: string[] = []
  let anyChanged = false
  const nextChars = characters.map((character) => {
    const effects = character.spellEffects
    if (!effects?.length) return character
    const expiredSpells = new Set<string>()
    const kept = effects.filter((e) => {
      if (e.expiresAtSeconds !== undefined && e.expiresAtSeconds <= nowSeconds) {
        expiredSpells.add(e.spell)
        return false
      }
      return true
    })
    if (expiredSpells.size === 0) return character
    anyChanged = true
    const clearConc = character.concentration && expiredSpells.has(character.concentration.spell)
    for (const sp of expiredSpells) {
      facts.push(`${character.name ?? "A creature"}'s ${sp} expires.`)
    }
    return {
      ...character,
      spellEffects: kept.length ? kept : undefined,
      ...(clearConc ? { concentration: undefined } : {}),
    }
  })
  return { characters: anyChanged ? nextChars : [...characters], facts }
}

/** Human-readable elapsed adventure time for prompts and UI ("Day 1, 0h 15m elapsed"). */
export function formatElapsedTime(clock: AdventureClock | undefined): string {
  const total = clock?.seconds ?? 0
  const days = Math.floor(total / SECONDS_PER_DAY)
  const remDay = total % SECONDS_PER_DAY
  const hours = Math.floor(remDay / SECONDS_PER_HOUR)
  const remHour = remDay % SECONDS_PER_HOUR
  const minutes = Math.floor(remHour / SECONDS_PER_MINUTE)
  const seconds = remHour % SECONDS_PER_MINUTE
  const parts: string[] = []
  if (days > 0) parts.push(`Day ${days + 1}`)
  if (hours > 0) parts.push(`${hours}h`)
  if (minutes > 0 || (days === 0 && hours === 0 && seconds === 0)) parts.push(`${minutes}m`)
  if (seconds > 0 && hours === 0 && days === 0) parts.push(`${seconds}s`)
  return parts.join(" ")
}
