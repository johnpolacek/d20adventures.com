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

// A run is right when it ended where its plan should, with no errors and no repeated line.
export const runPassed = (s: { ended: string; errors?: string[]; repeats?: unknown[] }, expected: string) => s.ended === expected && !s.errors?.length && !s.repeats?.length
