import { DEAD_CONTINUES_PER_ENCOUNTER, deadContinuesLimit, MAX_DEAD_CONTINUES } from "@d20/bench/suite"
import type { TurnRecord } from "@d20/gm-core"
import { normalizeWorldState, type NpcAttitude, type WorldState } from "@d20/gm-core/story/world-state"

export { DEAD_CONTINUES_PER_ENCOUNTER, deadContinuesLimit, MAX_DEAD_CONTINUES }

// How often an eval case holds over repeated runs. The GM answers differently each time, so one run's pass can be luck:
// a case is right every time, at least once, flaky (some runs right, some wrong), or wrong every time.

// What a set of probed results comes to. A probe cut short by --fail-fast counts as wrong in at least one run.
export function summarize(entries: { pass: boolean; passes?: number; runs?: number; each?: { ms: number[]; fresh: number; cached: number }[] }[]) {
  const passesOf = (e: (typeof entries)[number]) => e.passes ?? (e.pass ? 1 : 0)
  const everyTime = entries.filter((e) => e.pass).length
  const atLeastOnce = entries.filter((e) => passesOf(e) > 0).length
  const alwaysFail = entries.filter((e) => passesOf(e) === 0).length
  const flaky = atLeastOnce - everyTime
  const ms = entries.flatMap((e) => e.each?.flatMap((r) => r.ms) ?? []).sort((a, b) => a - b)
  const at = (q: number) => (ms.length ? ms[Math.min(ms.length - 1, Math.floor(q * ms.length))] : undefined)
  const total = entries.length
  return {
    total,
    everyTime,
    atLeastOnce,
    flaky,
    alwaysFail,
    // The old names, kept so earlier forecasts still grade: a pass is a pass every time.
    passed: everyTime,
    failed: total - everyTime,
    passRate: total ? Math.round((everyTime / total) * 1000) / 1000 : 1,
    calls: ms.length,
    fresh: entries.reduce((sum, e) => sum + (e.each?.reduce((s, r) => s + r.fresh, 0) ?? 0), 0),
    cached: entries.reduce((sum, e) => sum + (e.each?.reduce((s, r) => s + r.cached, 0) ?? 0), 0),
    ...(ms.length ? { medianMs: at(0.5), p95Ms: at(0.95) } : {}),
  }
}

export type PlanEnd = { until?: string; then?: string }
// Where a plan should end: the first `until` along its chain, or the last adventure completed.
export function expectedEnd(plan: string, plans: Record<string, PlanEnd>): string {
  for (let at: string | undefined = plan, n = 0; at && n < 6; at = plans[at]?.then, n++) if (plans[at]?.until) return `reached ${plans[at].until}`
  return "completed"
}

// A run is right when it ended where its plan should, with no errors, repeated lines, resurrected dead NPCs,
// world-state faults, or excessive dead continues (> deadContinuesLimit(path.length)).
export const runPassed = (
  s: {
    ended: string
    path?: unknown[]
    errors?: string[]
    repeats?: unknown[]
    deadNpcViolations?: unknown[]
    worldFaults?: string[]
    deadContinues?: number
  },
  expected: string
) =>
  s.ended === expected &&
  !s.errors?.length &&
  !s.repeats?.length &&
  !s.deadNpcViolations?.length &&
  !s.worldFaults?.length &&
  (s.deadContinues ?? 0) <= deadContinuesLimit(s.path?.length)

export type ExpectWorldFlag = boolean | string | number
export type ExpectWorld = {
  deadNpcs?: string[]
  flags?: Record<string, ExpectWorldFlag | ExpectWorldFlag[]>
  factions?: Record<string, { min?: number; max?: number }>
  attitudes?: Record<string, NpcAttitude[]>
}

export type DeadNpcViolation = {
  npcId: string
  turn: number
  encounterId: string
  kind: "alive" | "beat"
  detail: string
}

type CharacterLike = TurnRecord["characters"][number] & {
  dead?: boolean
  hitPoints?: number
  master?: { summoned?: boolean }
}

/**
 * Flags any non-summoned NPC that dies on an earlier turn and then appears alive in a later turn (`!dead` and
 * `hitPoints > 0` or unset) or acts/speaks in a later turn's story. Dead NPCs remaining in `turn.characters` with
 * `dead: true` or `hitPoints <= 0` are valid and not flagged.
 */
export function deadNpcViolationsOf(turns: readonly TurnRecord[]): DeadNpcViolation[] {
  const dead = new Set<string>()
  const violations: DeadNpcViolation[] = []
  for (const turn of turns) {
    const order = turn.order ?? 0
    for (const raw of turn.characters) {
      const c = raw as CharacterLike
      if (c.type !== "npc" || !dead.has(c.id)) continue
      if (!c.dead && (c.hitPoints === undefined || c.hitPoints > 0)) {
        violations.push({
          npcId: c.id,
          turn: order,
          encounterId: turn.encounterId,
          kind: "alive",
          detail: `${c.name} appeared alive in ${turn.encounterId}`,
        })
      }
    }
    for (const beat of turn.story as { kind: string; actor?: string; speaker?: string; text?: string }[]) {
      if (beat.kind === "action" && beat.actor && dead.has(beat.actor)) {
        violations.push({
          npcId: beat.actor,
          turn: order,
          encounterId: turn.encounterId,
          kind: "beat",
          detail: `action by dead NPC ${beat.actor}: ${(beat.text ?? "").slice(0, 100)}`,
        })
      } else if (beat.kind === "line" && beat.speaker && dead.has(beat.speaker)) {
        violations.push({
          npcId: beat.speaker,
          turn: order,
          encounterId: turn.encounterId,
          kind: "beat",
          detail: `line by dead NPC ${beat.speaker}: ${(beat.text ?? "").slice(0, 100)}`,
        })
      }
    }
    for (const raw of turn.characters) {
      const c = raw as CharacterLike
      if (c.type !== "npc" || c.master?.summoned) continue
      if (c.dead === true || (typeof c.hitPoints === "number" && c.hitPoints <= 0)) dead.add(c.id)
    }
  }
  return violations
}

/** Checks end-of-run `worldState` against a playtest plan's declared `expectWorld` assertions. */
export function checkExpectWorld(worldState: Partial<WorldState> | undefined, expect?: ExpectWorld): string[] {
  if (!expect) return []
  const ws = normalizeWorldState(worldState)
  const faults: string[] = []
  for (const npcId of expect.deadNpcs ?? []) {
    if (!ws.deadNpcs[npcId]) faults.push(`deadNpc "${npcId}" not recorded in worldState.deadNpcs`)
  }
  for (const [key, want] of Object.entries(expect.flags ?? {})) {
    const allowed = Array.isArray(want) ? want : [want]
    if (!allowed.includes(ws.flags[key] as ExpectWorldFlag)) {
      faults.push(
        allowed.length === 1
          ? `flag "${key}" was ${JSON.stringify(ws.flags[key])}, expected ${JSON.stringify(allowed[0])}`
          : `flag "${key}" was ${JSON.stringify(ws.flags[key])}, expected one of [${allowed.map((v) => JSON.stringify(v)).join(", ")}]`
      )
    }
  }
  for (const [factionId, range] of Object.entries(expect.factions ?? {})) {
    const score = ws.factions[factionId] ?? 0
    if (range.min !== undefined && score < range.min) faults.push(`faction "${factionId}" was ${score}, expected >= ${range.min}`)
    if (range.max !== undefined && score > range.max) faults.push(`faction "${factionId}" was ${score}, expected <= ${range.max}`)
  }
  for (const [npcId, allowed] of Object.entries(expect.attitudes ?? {})) {
    const got = ws.attitudes[npcId] ?? "indifferent"
    if (!allowed.includes(got)) faults.push(`attitude of "${npcId}" was "${got}", expected one of [${allowed.join(", ")}]`)
  }
  return faults
}
