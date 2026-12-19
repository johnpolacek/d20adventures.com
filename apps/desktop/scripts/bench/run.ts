import { execFileSync, spawnSync } from "node:child_process"
import { existsSync, mkdirSync, statSync } from "node:fs"
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { benchModels, modelEffort, suites } from "@d20/bench"

// Runs one model on a D20 Bench suite: its plans as a playtest sweep, then its check probes, each with the provider,
// model, effort and runs the bench names, then the results script (plans/bench.md).
//   pnpm --dir apps/desktop bench:run --model claude-haiku [--suite bench-v1] [--runs 3] [--jobs 4] [--budget 3m]
//     [--max-calls n] [--only plans|probes] [--dry-run] [--yes] [--trial] [--into directory/results.json]
// The sweep and the probes each print their usage gate and ask first, as every eval does. --yes answers them.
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
const sha = execFileSync("git", ["rev-parse", "--short=8", "HEAD"], { encoding: "utf8" }).trim()
const label = opt("--label") ?? `${suite.id}-${model.id}-${sha}${trial ? `-trial${runs}` : ""}`
const probesOut = resolve(desktop, ".logs/bench", `${label}-probes.json`)
mkdirSync(resolve(desktop, ".logs/bench"), { recursive: true })

const effort = modelEffort(model)
const common = ["--suite", suite.id, "--provider", model.provider, "--model", model.model, "--effort", effort, "--runs", String(runs)]
const pass = (k: string) => (opt(k) ? [k, opt(k)!] : [])
const gates = [...pass("--budget"), ...pass("--max-calls"), ...(argv.includes("--yes") ? ["--yes"] : [])]
const steps: [string, string[]][] = []
if (only !== "probes") steps.push(["sweep", ["tsx", "scripts/playtest-sweep.ts", ...common, "--label", label, ...(resume ? ["--resume"] : []), ...pass("--jobs"), ...gates]])
if (only !== "plans") steps.push(["probes", ["tsx", "scripts/check-probe.ts", ...common, "--out", probesOut, ...(dry ? ["--dry-run"] : gates)]])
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
