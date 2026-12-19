import { planCosts, probeCost, usageGate } from "../usage-gate"
import { loadArraySuite, parseSuite } from "../eval-suites"
import { checkpoint, savedProbe, finished, preserveAttempt } from "./resume"
import { gameDirty, gameVersion } from "../game-version"
import { execFileSync, spawnSync } from "node:child_process"
import { existsSync, mkdirSync, readdirSync, statSync } from "node:fs"
import { join, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { benchModels, modelEffort, suites } from "@d20/bench"

const root = resolve(fileURLToPath(new URL(".", import.meta.url)), "../../../..")

function newestFile(dir: string): { path: string; mtimeMs: number } | undefined {
  if (!existsSync(dir)) return undefined
  let latest: { path: string; mtimeMs: number } | undefined
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    const found = entry.isDirectory() ? newestFile(full) : { path: full, mtimeMs: statSync(full).mtimeMs }
    if (found && (!latest || found.mtimeMs > latest.mtimeMs)) latest = found
  }
  return latest
}

function checkStageResources(desktopDir: string, dry: boolean) {
  const index = resolve(desktopDir, "src-tauri/resources/adventures/index.json")
  if (!existsSync(index)) {
    throw new Error("Missing apps/desktop/src-tauri/resources/adventures/index.json. Run pnpm --dir apps/desktop prepare:runtime first.")
  }
  const builtMs = statSync(index).mtimeMs
  let newest: { path: string; mtimeMs: number } | undefined
  for (const sub of ["plans", "sets", "stagings"]) {
    const candidate = newestFile(resolve(root, "packages/stage/src", sub))
    if (candidate && (!newest || candidate.mtimeMs > newest.mtimeMs)) newest = candidate
  }
  if (newest && newest.mtimeMs - builtMs > 1000) {
    const msg = `Bundled stage resources (${relative(root, index)}) are older than ${relative(root, newest.path)}. Run pnpm --dir apps/desktop prepare:runtime before running D20 Bench.`
    if (dry) console.warn(`WARN: ${msg}`)
    else throw new Error(msg)
  }
}

// Runs one model on a D20 Bench suite: its plans as a playtest sweep, then its check probes, each with the provider,
// model, effort and runs the bench names, then the results script (plans/bench.md).
//   pnpm --dir apps/desktop bench:run --model claude-haiku [--suite bench-v1] [--runs 3] [--jobs 4] [--budget 3m]
//     [--max-calls n] [--session name] [--label name] [--resume] [--only plans|probes] [--dry-run] [--yes] [--trial] [--into directory/results.json]
// One approval and one spend ledger cover both child processes.
// Fewer --runs than the suite's makes a trial: its row goes to .logs/bench/trials/<suite>/results.json, never to the site.
// --dry-run prints the commands and validates the probes with zero model calls.

const here = fileURLToPath(new URL(".", import.meta.url))
const desktop = resolve(here, "../..")
const argv = process.argv.slice(2)
const opt = (k: string) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : undefined)

const model = benchModels.find((m) => m.id === opt("--model"))
if (!model) throw new Error(`Pass --model, one of ${benchModels.map((m) => m.id).join(", ")}`)
const suite = suites[opt("--suite") ?? "bench-v1"]
if (!suite) throw new Error(`No bench suite ${opt("--suite")}. Suites: ${Object.keys(suites).join(", ")}`)
const runs = Number(opt("--runs") ?? suite.runs)
const trial = argv.includes("--trial") || runs < suite.runs
const dry = argv.includes("--dry-run")
const resume = argv.includes("--resume")
const only = opt("--only")
checkStageResources(desktop, dry)
const sha = execFileSync("git", ["rev-parse", "--short=8", "HEAD"], { encoding: "utf8" }).trim()
const label = opt("--label") ?? `${suite.id}-${model.id}-${sha}${trial ? `-trial${runs}` : ""}`
const probesOut = resolve(desktop, ".logs/bench", `${label}-probes.json`)
mkdirSync(resolve(desktop, ".logs/bench"), { recursive: true })

const effort = modelEffort(model)
const common = ["--suite", suite.id, "--provider", model.provider, "--model", model.model, "--effort", effort, "--runs", String(runs)]
const pass = (k: string) => (opt(k) ? [k, opt(k)!] : [])
if (!Number.isSafeInteger(runs) || runs < 1 || (only && !["plans", "probes"].includes(only))) throw new Error("Invalid runs or phase")
const output = resolve(desktop, ".logs/sweeps", label)
const expected = { suite: suite.id, provider: model.provider, askedModel: model.model, effort, gameVersion: resume && suite.id === "bench-v2" ? gameVersion() : undefined }
const jobs = only === "probes" ? [] : suite.plans.flatMap(plan => Array.from({ length: runs }, (_, i) => ({ plan, run: i + 1 })))
  .filter(job => !resume || !finished(output, suite.id, job, expected))
const costs = planCosts(suite.plans)
const known = jobs.flatMap(job => costs.get(job.plan) ?? [])
const missing = [...new Set(jobs.filter(job => !costs.get(job.plan)).map(job => job.plan))]
const probeStamp = { ...expected, gameDirty: resume && suite.id === "bench-v2" ? gameDirty() : undefined }
const count = only === "plans" ? 0 : loadArraySuite<{ id: string; steps?: unknown[]; paired?: boolean }>("check-probes.json", parseSuite(suite.id)).reduce((n, p) => {
  const needed = Array.from({ length: runs }, (_, i) => i).filter(i => !resume || !savedProbe(checkpoint(probesOut, p.id, i), probeStamp, p))
  return n + needed.length * (p.steps?.length ?? 1)
}, 0)
const unit = probeCost(effort)
const projected = {
  calls: known.reduce((n, c) => n + c.calls, count),
  fresh: known.reduce((n, c) => n + c.fresh, count * (unit?.fresh ?? 0)),
  cached: known.reduce((n, c) => n + c.cached, count * (unit?.cached ?? 0)),
}
if (count && !unit) missing.push("probe tokens")
await usageGate(`${model.name} at ${effort}, ${jobs.length} playthroughs and up to ${count} probe steps before retries`, projected, missing, { preview: dry })
// Children inherit D20_EVAL_CAP and D20_EVAL_SPEND. Charge the session only once.
delete process.env.D20_EVAL_SESSION
delete process.env.D20_EVAL_BUDGET
delete process.env.D20_EVAL_MAX_CALLS
const gates = dry ? [] : ["--yes"]
const effectiveJobs = opt("--jobs") ?? (model.provider === "codex" || model.provider === "grok" ? "1" : undefined)
const jobsArg = effectiveJobs ? ["--jobs", effectiveJobs] : []
const steps: [string, string[]][] = []
if (only !== "probes") steps.push(["sweep", ["tsx", "scripts/playtest-sweep.ts", ...common, "--label", label, ...(resume ? ["--resume"] : []), ...jobsArg, ...gates]])
if (only !== "plans") steps.push(["probes", ["tsx", "scripts/check-probe.ts", ...common, "--out", probesOut, ...(resume ? ["--resume"] : []), ...jobsArg, ...(dry ? ["--dry-run"] : gates)]])
const priceFile = resolve(here, "prices", `${model.id}.json`)
const resultsArgs = [
  "tsx",
  "scripts/bench/results.ts",
  "--model",
  model.id,
  "--sweep",
  label,
  "--probes",
  probesOut,
  ...(existsSync(priceFile) ? ["--price", priceFile] : []),
  ...pass("--into"),
  ...(trial ? ["--trial"] : []),
]

const started = Date.now()
console.log(`bench: ${model.name} (${model.provider} ${model.model}, ${effort} effort) on ${suite.id} at ${sha}, ${runs} runs${trial ? ", a trial" : ""}`)
for (const [name, args] of steps) {
  console.log(`\n$ pnpm exec ${args.join(" ")}`)
  if (dry && name === "sweep") continue
  if (!dry && name === "probes") preserveAttempt(probesOut)
  const r = spawnSync("pnpm", ["exec", ...args], { cwd: desktop, stdio: "inherit" })
  // check-probe exits 1 when any probe is wrong, which is a score, not a failure of the run, once it wrote its file.
  const scored = name === "probes" && r.status === 1 && existsSync(probesOut) && statSync(probesOut).mtimeMs > started
  if (r.status !== 0 && !scored) {
    console.error(`bench: ${name} stopped with ${r.status ?? r.signal}`)
    process.exit(r.status ?? 1)
  }
}
console.log(`\n$ pnpm exec ${resultsArgs.join(" ")}`)
if (dry || only) process.exit(0)
const r = spawnSync("pnpm", ["exec", ...resultsArgs], { cwd: desktop, stdio: "inherit" })
process.exit(r.status ?? 1)
