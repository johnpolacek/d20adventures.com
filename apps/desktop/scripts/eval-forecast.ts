// Hypotheses and metric forecasts for eval runs (playtest sweeps and check probes).
// Declare what a change should move before spending tokens, then grade each prediction against the result
// (and an optional baseline scorecard).

export type Comparator = "<" | "<=" | ">" | ">=" | "==" | "!="

export type Expectation = {
  raw: string
  metric: string
  op: Comparator
  target: number | "baseline"
  /** Optional relative offset from baseline, e.g. `baseline-1` or `baseline*0.9`. */
  baselineDelta?: number
  baselineFactor?: number
}

export type ForecastGrade = {
  raw: string
  metric: string
  op: Comparator
  expected: number | undefined
  actual: number | undefined
  baseline?: number
  status: "hit" | "miss" | "unknown"
  note?: string
}

/** Parses token/number shorthands like "500k", "1.5m", "250000". */
export function parseTokenBudget(raw: string): number {
  const s = raw.trim().toLowerCase().replace(/_/g, "")
  const m = s.match(/^(\d+(?:\.\d+)?)([km])?$/)
  if (!m) throw new Error(`Invalid token budget "${raw}". Use a number or suffix k/m (e.g. 500k, 1.5m).`)
  const n = Number(m[1])
  const mult = m[2] === "m" ? 1_000_000 : m[2] === "k" ? 1_000 : 1
  return Math.round(n * mult)
}

/**
 * Parses `--expect` expressions like:
 *   "deadContinues<=3"
 *   "repeats==0,calls.continue.avgMs<5000"
 *   "deadContinues<baseline"
 *   "calls.continue.avgMs<=baseline*0.9"
 *   "deadContinues<=baseline-2"
 */
export function parseExpectations(inputs: string[]): Expectation[] {
  const out: Expectation[] = []
  for (const input of inputs) {
    for (const part of input.split(",")) {
      const raw = part.trim()
      if (!raw) continue
      const match = raw.match(/^([A-Za-z0-9_.:-]+)\s*(<=|>=|==|!=|<|>)\s*(.+)$/)
      if (!match) throw new Error(`Invalid expectation "${raw}". Use <metric><op><value>, e.g. deadContinues<=3 or repeats<baseline.`)
      const [, metric, op, rhsRaw] = match
      const rhs = rhsRaw.trim()
      const baseMatch = rhs.match(/^baseline(?:([+-]\d+(?:\.\d+)?)|(\*\d+(?:\.\d+)?))?$/)
      if (baseMatch) {
        const delta = baseMatch[1] ? Number(baseMatch[1]) : undefined
        const factor = baseMatch[2] ? Number(baseMatch[2].slice(1)) : undefined
        out.push({
          raw,
          metric,
          op: op as Comparator,
          target: "baseline",
          ...(delta !== undefined ? { baselineDelta: delta } : {}),
          ...(factor !== undefined ? { baselineFactor: factor } : {}),
        })
        continue
      }
      const num = Number(rhs)
      if (!Number.isFinite(num)) throw new Error(`Invalid expectation target "${rhs}" in "${raw}". Expected a number or baseline.`)
      out.push({ raw, metric, op: op as Comparator, target: num })
    }
  }
  return out
}

/** Reads a numeric metric by dot path (e.g. `deadContinues`, `calls.continue.avgMs`, `ended.completed`). */
export function readMetric(record: Record<string, unknown>, path: string): number | undefined {
  let cur: unknown = record
  for (const key of path.split(".")) {
    if (cur === null || cur === undefined || typeof cur !== "object") return undefined
    cur = (cur as Record<string, unknown>)[key]
  }
  return typeof cur === "number" && Number.isFinite(cur) ? cur : undefined
}

const compare = (actual: number, op: Comparator, expected: number): boolean => {
  switch (op) {
    case "<":
      return actual < expected
    case "<=":
      return actual <= expected
    case ">":
      return actual > expected
    case ">=":
      return actual >= expected
    case "==":
      return actual === expected
    case "!=":
      return actual !== expected
  }
}

export function gradeForecast(
  actualRecord: Record<string, unknown>,
  expectations: Expectation[],
  baselineRecord?: Record<string, unknown>
): ForecastGrade[] {
  return expectations.map((exp) => {
    const actual = readMetric(actualRecord, exp.metric)
    if (exp.target === "baseline") {
      const base = baselineRecord ? readMetric(baselineRecord, exp.metric) : undefined
      if (base === undefined) {
        return {
          raw: exp.raw,
          metric: exp.metric,
          op: exp.op,
          expected: undefined,
          actual,
          status: "unknown",
          note: baselineRecord ? `metric "${exp.metric}" missing in baseline` : "no --baseline scorecard provided",
        }
      }
      const expected =
        exp.baselineFactor !== undefined
          ? Math.round(base * exp.baselineFactor * 1000) / 1000
          : exp.baselineDelta !== undefined
            ? Math.round((base + exp.baselineDelta) * 1000) / 1000
            : base
      if (actual === undefined) {
        return { raw: exp.raw, metric: exp.metric, op: exp.op, expected, actual, baseline: base, status: "unknown", note: `metric "${exp.metric}" missing in result` }
      }
      return { raw: exp.raw, metric: exp.metric, op: exp.op, expected, actual, baseline: base, status: compare(actual, exp.op, expected) ? "hit" : "miss" }
    }
    if (actual === undefined) {
      return { raw: exp.raw, metric: exp.metric, op: exp.op, expected: exp.target, actual, status: "unknown", note: `metric "${exp.metric}" missing in result` }
    }
    return { raw: exp.raw, metric: exp.metric, op: exp.op, expected: exp.target, actual, status: compare(actual, exp.op, exp.target) ? "hit" : "miss" }
  })
}

export function formatForecast(hypothesis: string | undefined, grades: ForecastGrade[]): string[] {
  const lines: string[] = []
  if (hypothesis) lines.push(`hypothesis: ${hypothesis}`)
  for (const g of grades) {
    const tag = g.status === "hit" ? "HIT " : g.status === "miss" ? "MISS" : "????"
    const base = g.baseline !== undefined ? ` (baseline ${g.baseline})` : ""
    const tail = g.note ? ` — ${g.note}` : ` — got ${g.actual}, expected ${g.op} ${g.expected}${base}`
    lines.push(`forecast ${tag}  ${g.raw}${tail}`)
  }
  if (grades.length) {
    const hits = grades.filter((g) => g.status === "hit").length
    lines.push(`forecast summary: ${hits} of ${grades.length} hit`)
  }
  return lines
}

/** Collects all values passed to a repeatable CLI flag like `--expect a --expect b`. */
export function optAll(argv: readonly string[], flag: string): string[] {
  const out: string[] = []
  for (let i = 0; i < argv.length; i++) if (argv[i] === flag && argv[i + 1] !== undefined) out.push(argv[i + 1])
  return out
}
