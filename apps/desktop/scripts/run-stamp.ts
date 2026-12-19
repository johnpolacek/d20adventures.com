import { execFileSync } from "node:child_process"
import { dirname } from "node:path"
import { fileURLToPath } from "node:url"
import type { CallMeter, SchemaMeter } from "../runtime/llm"
import { locate, runBounded } from "../runtime/cli.mjs"

// What ran, stamped on every eval's results, so two runs are compared only when they ran the same thing: the provider,
// the model and effort its CLI reports it ran (not the alias asked for), the CLI's version, the commit and the suite.
// D20 Bench publishes only stamped results (plans/bench.md).
export type Stamp = {
  provider: string
  askedModel?: string
  resolvedModel?: string
  effort?: string
  cliVersion?: string
  gitSha: string
  gitDirty: boolean
  // The game's fingerprint (game-version.ts) and whether its files had uncommitted changes. Runs on different commits
  // with one game version played the same game.
  gameVersion?: string
  gameDirty?: boolean
  // Every commit the runs were on, when a sweep's runs were on more than one.
  commits?: string[]
  suite?: string
  at: string
}

// What the calls of a run cost and how they went. Tokens are null where the CLI reported none, never zero.
export type Metered = {
  calls: number
  // Calls whose CLI reported tokens. Fewer than `calls` means the totals undercount.
  reported: number
  tokens: { input: number; output: number; cacheRead: number; cacheWrite: number } | null
  ms: number[]
  medianMs?: number
  p95Ms?: number
  // Structured answers that passed their schema on the first try, of all structured answers.
  schema: { firstTry: number; total: number; recovered?: number; exhausted?: number }
  models: string[]
  efforts: string[]
}

export const quantile = (values: number[], q: number) => {
  if (!values.length) return undefined
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]
}

export function meter() {
  const m: Metered = { calls: 0, reported: 0, tokens: null, ms: [], schema: { firstTry: 0, total: 0, recovered: 0, exhausted: 0 }, models: [], efforts: [] }
  const onCall: CallMeter = ({ ms, usage, model, effort }) => {
    m.calls++
    m.ms.push(ms)
    if (model && !m.models.includes(model)) m.models.push(model)
    if (effort && !m.efforts.includes(effort)) m.efforts.push(effort)
    if (!usage) return
    m.reported++
    const t = (m.tokens ??= { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 })
    t.input += usage.input_tokens ?? 0
    t.output += usage.output_tokens ?? 0
    t.cacheRead += usage.cache_read_input_tokens ?? 0
    t.cacheWrite += usage.cache_creation_input_tokens ?? 0
  }
  const onSchema: SchemaMeter = (firstTry, retry) => {
    m.schema.total++
    if (firstTry) m.schema.firstTry++
    if (retry) m.schema[retry] = (m.schema[retry] ?? 0) + 1
  }
  const report = (): Metered => ({ ...m, medianMs: quantile(m.ms, 0.5), p95Ms: quantile(m.ms, 0.95) })
  return { onCall, onSchema, report }
}

/** Sums the meters of several runs into one. */
export function sumMetered(all: (Metered | undefined)[]): Metered {
  const out: Metered = { calls: 0, reported: 0, tokens: null, ms: [], schema: { firstTry: 0, total: 0, recovered: 0, exhausted: 0 }, models: [], efforts: [] }
  for (const m of all) {
    if (!m) continue
    out.calls += m.calls
    out.reported += m.reported
    out.ms.push(...m.ms)
    out.schema.firstTry += m.schema.firstTry
    out.schema.total += m.schema.total
    for (const field of ["recovered", "exhausted"] as const) {
      const n = m.schema[field]
      if (n === undefined) delete out.schema[field]
      else if (out.schema[field] !== undefined) out.schema[field] += n
    }
    for (const x of m.models) if (!out.models.includes(x)) out.models.push(x)
    for (const x of m.efforts) if (!out.efforts.includes(x)) out.efforts.push(x)
    if (m.tokens) {
      const t = (out.tokens ??= { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 })
      t.input += m.tokens.input
      t.output += m.tokens.output
      t.cacheRead += m.tokens.cacheRead
      t.cacheWrite += m.tokens.cacheWrite
    }
  }
  return { ...out, medianMs: quantile(out.ms, 0.5), p95Ms: quantile(out.ms, 0.95) }
}

const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" }).trim()

// Run as its own process, since this file is bundled into the sweep's playtest and esbuild cannot be bundled.
function game(): { gameVersion?: string; gameDirty?: boolean } {
  try {
    const script = fileURLToPath(new URL("./game-version.ts", import.meta.url))
    return JSON.parse(execFileSync("pnpm", ["exec", "tsx", script, "--json"], { cwd: dirname(dirname(script)), encoding: "utf8" }).trim().split("\n").pop()!)
  } catch {
    return {}
  }
}

/** The stamp for a run, with the model and effort the meter saw the CLI report. More than one of either is named. */
export async function stamp(asked: { provider: string; model?: string; effort?: string; suite?: string }, ran?: Metered): Promise<Stamp> {
  let cliVersion: string | undefined
  try {
    const provider = asked.provider === "gemini" ? "antigravity" : asked.provider
    cliVersion = (await runBounded(locate(provider), ["--version"], { timeout: 8000 })).stdout.trim().split("\n").pop()
  } catch {
    cliVersion = undefined
  }
  return {
    provider: asked.provider,
    ...(asked.model ? { askedModel: asked.model } : {}),
    resolvedModel: ran?.models.length ? ran.models.join(" + ") : undefined,
    effort: ran?.efforts.length ? ran.efforts.join(" + ") : asked.effort,
    cliVersion,
    gitSha: git("rev-parse", "HEAD"),
    gitDirty: git("status", "--porcelain", "--untracked-files=no").length > 0,
    ...game(),
    ...(asked.suite ? { suite: asked.suite } : {}),
    at: new Date().toISOString(),
  }
}
