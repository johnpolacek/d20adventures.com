import { closeSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { createInterface } from "node:readline/promises"
import { fileURLToPath } from "node:url"
import { optAll, parseTokenBudget } from "./eval-forecast"

// What a playtest or a probe run will spend, asked before it starts. The run's size and its tokens projected from past
// runs, and the Claude plan's usage window as the CLI last reported it (runtime/cli.mjs writes it to LIMIT_FILE on each
// call). Two full sweeps and two full probe runs once spent a week's usage in an afternoon.
// --yes skips the question. Without a terminal to ask in, the run stops after the summary: an agent shows it to the
// person and runs again with --yes once they agree.
//
// Explicit experiment budgets:
//   --budget <tokens> (or D20_EVAL_BUDGET, e.g. 500k, 2m) caps projected fresh tokens.
//   --max-calls <n>   (or D20_EVAL_MAX_CALLS) caps projected model calls.
//   --session <name>  (or D20_EVAL_SESSION) tracks cumulative spend across runs in a session ledger.
//   --hypothesis ...  and --expect ... print the run's forecast before asking to spend tokens.

const logs = resolve(fileURLToPath(new URL(".", import.meta.url)), "../.logs")
export const LIMIT_FILE = join(logs, "usage-limit.json")
export const PROBE_TRACE = join(logs, "check-probe-trace.jsonl")
export const JUDGE_TRACE = join(logs, "scene-judge-trace.jsonl")
export const SESSIONS_DIR = join(logs, "eval-sessions")

type Line = { input?: number; written?: number; read?: number; output?: number; effort?: string }
export type Cost = { calls: number; fresh?: number; cached?: number }
type FullCost = { calls: number; fresh: number; cached: number }
const lines = (file: string): Line[] =>
  readFileSync(file, "utf8")
    .split("\n")
    .filter(Boolean)
    .flatMap((line) => {
      try {
        return [JSON.parse(line) as Line]
      } catch {
        return []
      }
    })
const costOf = (calls: Line[]): FullCost => ({
  calls: calls.length,
  fresh: calls.reduce((sum, c) => sum + (c.input ?? 0) + (c.written ?? 0) + (c.output ?? 0), 0),
  cached: calls.reduce((sum, c) => sum + (c.read ?? 0), 0),
})
const mean = (costs: FullCost[]): FullCost | undefined =>
  costs.length
    ? { calls: costs.reduce((s, c) => s + c.calls, 0) / costs.length, fresh: costs.reduce((s, c) => s + c.fresh, 0) / costs.length, cached: costs.reduce((s, c) => s + c.cached, 0) / costs.length }
    : undefined

/** One run of each plan, averaged over every past sweep that traced it: .logs/sweeps/<label>/run<n>/<plan>/gm-trace.jsonl. */
export function planCosts(plans: readonly string[]): Map<string, FullCost | undefined> {
  const seen = new Map<string, FullCost[]>(plans.map((plan) => [plan, []]))
  const sweeps = join(logs, "sweeps")
  if (existsSync(sweeps))
    // Single results are kept beside the sweeps' folders.
    for (const { name: label } of readdirSync(sweeps, { withFileTypes: true }).filter((entry) => entry.isDirectory()))
      for (const run of readdirSync(join(sweeps, label)).filter((name) => name.startsWith("run")))
        for (const plan of plans) {
          const file = join(sweeps, label, run, plan, "gm-trace.jsonl")
          const calls = existsSync(file) ? lines(file) : []
          if (calls.length) seen.get(plan)!.push(costOf(calls))
        }
  return new Map([...seen].map(([plan, costs]) => [plan, mean(costs)]))
}

/** One probe's call, averaged over the probes traced before: at `effort` where some were traced at it. */
export function probeCost(effort?: string): FullCost | undefined {
  const traced = existsSync(PROBE_TRACE) ? lines(PROBE_TRACE) : []
  const at = effort ? traced.filter((c) => c.effort === effort) : []
  const calls = at.length ? at : traced
  return calls.length ? { calls: 1, fresh: costOf(calls).fresh / calls.length, cached: costOf(calls).cached / calls.length } : undefined
}

/** One scene-judge call, averaged over past judge traces. */
export function judgeCost(): FullCost | undefined {
  const calls = existsSync(JUDGE_TRACE) ? lines(JUDGE_TRACE) : []
  return calls.length ? { calls: 1, fresh: costOf(calls).fresh / calls.length, cached: costOf(calls).cached / calls.length } : undefined
}

type Window = { utilization?: number; resetsAt?: number; status?: string }
type Limit = { at: number; status?: string; rateLimitType?: string; resetsAt?: number; isUsingOverage?: boolean; unifiedWindows?: Record<string, Window> }

const when = (seconds?: number) => (seconds ? new Date(seconds * 1000).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "unknown")
const ago = (ms: number) => {
  const minutes = Math.round((Date.now() - ms) / 60000)
  return minutes < 60 ? `${minutes} min ago` : minutes < 2880 ? `${Math.round(minutes / 60)} h ago` : `${Math.round(minutes / 1440)} days ago`
}
export const formatTokens = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1000 ? `${Math.round(n / 1000)}k` : String(Math.round(n)))

/** The usage window lines, as the CLI last reported them. */
export function limitLines(): string[] {
  if (!existsSync(LIMIT_FILE)) return ["usage: not reported yet. The first call of this run records it."]
  const limit = JSON.parse(readFileSync(LIMIT_FILE, "utf8")) as Limit
  const windows = Object.entries(limit.unifiedWindows ?? {})
  const out = windows.length
    ? windows.map(([name, w]) => `usage: ${name.replace("_", "-")} window ${Math.round((w.utilization ?? 0) * 100)}% used, ${w.status ?? "unknown"}, resets ${when(w.resetsAt)}`)
    : [`usage: ${limit.rateLimitType ?? "window"} ${limit.status ?? "unknown"}, resets ${when(limit.resetsAt)}`]
  if (limit.isUsingOverage) out.push("usage: calls are billed as overage now")
  out.push(`usage: as reported ${ago(limit.at)}`)
  return out
}

export type SessionRun = {
  at: string
  what: string
  calls: number
  fresh: number
  cached: number
  hypothesis?: string
  /** The live spend file of a capped run: one line a call, with its fresh tokens. */
  spend?: string
}

export type SessionLedger = {
  session: string
  budgetTokens?: number
  maxCalls?: number
  spentCalls: number
  spentFresh: number
  spentCached: number
  runs: SessionRun[]
}

const sessionPath = (session: string, dir = SESSIONS_DIR) => join(dir, `${session.replace(/[^a-zA-Z0-9._-]/g, "_")}.json`)

export function readSessionLedger(session: string, dir = SESSIONS_DIR): SessionLedger {
  const file = sessionPath(session, dir)
  if (!existsSync(file)) return { session, spentCalls: 0, spentFresh: 0, spentCached: 0, runs: [] }
  return JSON.parse(readFileSync(file, "utf8")) as SessionLedger
}

/** The ledger with each run charged what it really spent, where that is over its projection. A run is entered at its
 * projection before it starts, and one that went over once let the next pass the session's cap. */
export function trueSpend(ledger: SessionLedger): SessionLedger {
  let { spentCalls, spentFresh } = ledger
  for (const run of ledger.runs) {
    if (!run.spend || !existsSync(run.spend)) continue
    const calls = readFileSync(run.spend, "utf8").split("\n").filter(Boolean)
    spentCalls += Math.max(0, calls.length - run.calls)
    spentFresh += Math.max(0, calls.reduce((sum, line) => sum + (Number(line) || 0), 0) - run.fresh)
  }
  return { ...ledger, spentCalls, spentFresh }
}

// Runs in parallel may share a session. Each takes the session's lock to read, add and write its spend, so none is
// lost, and writes a whole file by renaming a finished one into place, so none is read half written. A lock left by a
// run that died is taken over once it is a minute old.
const LOCK_STALE_MS = 60_000
const LOCK_WAIT_MS = 30_000
const pause = (ms: number) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)

function withSessionLock<T>(file: string, work: () => T): T {
  const lock = `${file}.lock`
  const until = Date.now() + LOCK_WAIT_MS
  for (;;) {
    try {
      closeSync(openSync(lock, "wx"))
      break
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error
      let age = 0
      try {
        age = Date.now() - statSync(lock).mtimeMs
      } catch {
        continue
      }
      if (age > LOCK_STALE_MS) rmSync(lock, { force: true })
      else if (Date.now() > until) throw new Error(`The session ledger ${file} stayed locked for ${LOCK_WAIT_MS / 1000}s.`)
      else pause(25)
    }
  }
  try {
    return work()
  } finally {
    rmSync(lock, { force: true })
  }
}

export function recordSessionSpend(
  session: string,
  entry: Omit<SessionRun, "at"> & { budgetTokens?: number; maxCalls?: number },
  dir = SESSIONS_DIR
): SessionLedger {
  mkdirSync(dir, { recursive: true })
  const file = sessionPath(session, dir)
  return withSessionLock(file, () => {
    const ledger = readSessionLedger(session, dir)
    if (entry.budgetTokens !== undefined) ledger.budgetTokens = entry.budgetTokens
    if (entry.maxCalls !== undefined) ledger.maxCalls = entry.maxCalls
    ledger.spentCalls += Math.round(entry.calls)
    ledger.spentFresh += Math.round(entry.fresh)
    ledger.spentCached += Math.round(entry.cached)
    ledger.runs.push({
      at: new Date().toISOString(),
      what: entry.what,
      calls: Math.round(entry.calls),
      fresh: Math.round(entry.fresh),
      cached: Math.round(entry.cached),
      ...(entry.hypothesis ? { hypothesis: entry.hypothesis } : {}),
      ...(entry.spend ? { spend: entry.spend } : {}),
    })
    const written = `${file}.${process.pid}.tmp`
    writeFileSync(written, `${JSON.stringify(ledger, null, 2)}\n`)
    renameSync(written, file)
    return ledger
  })
}

export type BudgetCheck = {
  ok: boolean
  reasons: string[]
  lines: string[]
}

export function checkBudget(params: {
  projected?: Cost
  budgetTokens?: number
  maxCalls?: number
  ledger?: SessionLedger
}): BudgetCheck {
  const { projected, ledger } = params
  const budgetTokens = params.budgetTokens ?? ledger?.budgetTokens
  const maxCalls = params.maxCalls ?? ledger?.maxCalls
  const spentFresh = ledger?.spentFresh ?? 0
  const spentCalls = ledger?.spentCalls ?? 0
  const addFresh = Math.round(projected?.fresh ?? 0)
  const addCalls = Math.round(projected?.calls ?? 0)
  const lines: string[] = []
  const reasons: string[] = []

  if (ledger) {
    lines.push(`session "${ledger.session}": ${ledger.runs.length} prior runs, ${spentCalls} calls, ${formatTokens(spentFresh)} fresh tokens spent`)
  }
  if (budgetTokens !== undefined) {
    const total = spentFresh + addFresh
    const rem = Math.max(0, budgetTokens - spentFresh)
    lines.push(
      projected?.fresh !== undefined
        ? `budget: ${formatTokens(budgetTokens)} fresh tokens (${formatTokens(rem)} remaining; this run ~${formatTokens(addFresh)})`
        : `budget: ${formatTokens(budgetTokens)} fresh tokens (${formatTokens(rem)} remaining; token projection unavailable until traced)`
    )
    if (projected?.fresh !== undefined && total > budgetTokens) {
      reasons.push(`projected fresh tokens (${formatTokens(total)}) exceed budget (${formatTokens(budgetTokens)})`)
    }
  }
  if (maxCalls !== undefined) {
    const total = spentCalls + addCalls
    const rem = Math.max(0, maxCalls - spentCalls)
    lines.push(`call cap: ${maxCalls} calls (${rem} remaining; this run ~${addCalls})`)
    if (projected && total > maxCalls) {
      reasons.push(`projected calls (${total}) exceed --max-calls (${maxCalls})`)
    }
  }
  return { ok: reasons.length === 0, reasons, lines }
}

const cliOpt = (argv: readonly string[], key: string) => {
  const idx = argv.indexOf(key)
  return idx >= 0 && argv[idx + 1] !== undefined ? argv[idx + 1] : undefined
}

export type GateOptions = {
  preview?: boolean
  hypothesis?: string
  expectations?: string[]
  budgetTokens?: number
  maxCalls?: number
  session?: string
  overBudget?: boolean
}

// The budget above checks a projection before the run. This holds the run to it as it goes: every model call of this
// process and the processes it starts adds its fresh tokens to one spend file, and a call past the cap is refused
// (runtime/llm.ts). A child process keeps the cap its parent armed. Returns the spend file where this process armed it.
function armLiveCap(budgetTokens?: number, maxCalls?: number): string | undefined {
  if (process.env.D20_EVAL_SPEND || (budgetTokens === undefined && maxCalls === undefined)) return
  const dir = join(logs, "eval-spend")
  mkdirSync(dir, { recursive: true })
  process.env.D20_EVAL_SPEND = join(dir, `${new Date().toISOString().replace(/[:.]/g, "-")}-${process.pid}.txt`)
  process.env.D20_EVAL_CAP = [budgetTokens !== undefined ? `tokens=${budgetTokens}` : "", maxCalls !== undefined ? `calls=${maxCalls}` : ""].filter(Boolean).join(",")
  return process.env.D20_EVAL_SPEND
}

/** Prints what the run will spend, checks explicit budgets, and asks to go on. Returns only when the run may start. */
export async function usageGate(
  what: string,
  projected: Cost | undefined,
  unknown: string[] = [],
  options: GateOptions = {}
): Promise<void> {
  const argv = process.argv.slice(2)
  process.env.D20_LIMIT_FILE = LIMIT_FILE

  const budgetRaw = options.budgetTokens !== undefined ? String(options.budgetTokens) : (cliOpt(argv, "--budget") ?? process.env.D20_EVAL_BUDGET)
  const budgetTokens = budgetRaw ? parseTokenBudget(budgetRaw) : undefined
  const maxCallsRaw = options.maxCalls !== undefined ? String(options.maxCalls) : (cliOpt(argv, "--max-calls") ?? process.env.D20_EVAL_MAX_CALLS)
  const maxCalls = maxCallsRaw ? Number(maxCallsRaw) : undefined
  if (maxCalls !== undefined && (!Number.isSafeInteger(maxCalls) || maxCalls < 0)) throw new Error(`Invalid --max-calls "${maxCallsRaw}"`)
  const session = options.session ?? cliOpt(argv, "--session") ?? process.env.D20_EVAL_SESSION
  const hypothesis = options.hypothesis ?? cliOpt(argv, "--hypothesis")
  const expectations = options.expectations ?? optAll(argv, "--expect")
  const overBudget = options.overBudget ?? argv.includes("--over-budget")

  const ledger = session ? trueSpend(readSessionLedger(session)) : undefined
  const budget = checkBudget({ projected, budgetTokens, maxCalls, ledger })

  const write = (line: string) => process.stdout.write(`${line}\n`)
  write(`\n${what}`)
  if (hypothesis) write(`hypothesis: ${hypothesis}`)
  if (expectations.length) write(`forecast: ${expectations.join(", ")}`)
  write(
    projected?.fresh !== undefined
      ? `projected: about ${Math.round(projected.calls)} model calls, ${formatTokens(projected.fresh)} fresh tokens and ${formatTokens(projected.cached ?? 0)} cache reads`
      : projected
        ? `projected: about ${Math.round(projected.calls)} model calls (no past token trace yet)`
        : "projected: no past runs traced to project from"
  )
  if (unknown.length) write(`projected: no past trace for ${unknown.join(", ")}, so they are left out`)
  for (const line of budget.lines) write(line)
  for (const line of limitLines()) write(line)

  if (!budget.ok && !overBudget) {
    for (const r of budget.reasons) write(`BLOCKED: ${r}`)
    write("Not started. Narrow the run (--only, --runs 1), raise --budget / --max-calls, or pass --over-budget.")
    process.exit(3)
  }

  if (options.preview) return
  const commitSession = () => {
    // A session's budget spans its runs, so this run may spend only what the session has left.
    const tokensLeft = budgetTokens ?? ledger?.budgetTokens
    const callsLeft = maxCalls ?? ledger?.maxCalls
    const spend = armLiveCap(tokensLeft === undefined ? undefined : Math.max(0, tokensLeft - (ledger?.spentFresh ?? 0)), callsLeft === undefined ? undefined : Math.max(0, callsLeft - (ledger?.spentCalls ?? 0)))
    if (session) {
      recordSessionSpend(session, {
        what,
        calls: projected?.calls ?? 0,
        fresh: projected?.fresh ?? 0,
        cached: projected?.cached ?? 0,
        budgetTokens,
        maxCalls,
        hypothesis,
        spend,
      })
    }
  }

  if (argv.includes("--yes")) {
    commitSession()
    return
  }
  if (!process.stdin.isTTY) {
    write("\nNot started. Show this to the person, and run again with --yes once they agree.")
    process.exit(2)
  }
  const ask = createInterface({ input: process.stdin, output: process.stdout })
  const answer = (await ask.question("Start? [y/N] ")).trim().toLowerCase()
  ask.close()
  if (answer !== "y" && answer !== "yes") {
    write("Not started.")
    process.exit(0)
  }
  commitSession()
}
