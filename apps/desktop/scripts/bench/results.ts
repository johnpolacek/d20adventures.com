import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { benchEffort, benchModels, type ModelResult, probeIds, type Results, resultsSchema, type Stamp, suites, type Tally } from "@d20/bench"
import { gameVersion } from "../game-version"
import { type Metered, quantile } from "../run-stamp"

// D20 Bench's results script: one model's stamped sweep scorecard and check probe file, read into its row of a
// results.json, beside the other models' rows of the same release (plans/bench.md, "How a result gets published").
//   pnpm --dir apps/desktop bench:results --model claude-haiku --sweep <label or scorecard.json> --probes <probes.json>
//     [--into ../bench/data/results.json] [--price price.json] [--trial]
// It refuses what it cannot publish: a file without stamps, stamps that differ, another suite, model or effort, fewer
// runs than the suite's, a run with uncommitted changes to the game, or another game version than the release it joins.
// Commits may differ where the game does not: game-version.ts fingerprints the files that decide how an eval plays.
// --trial lets short or dirty runs through to see the numbers, and never writes into apps/bench/data.
// --price names a JSON file of the model's list price ({ inputPerMTok, outputPerMTok, cacheReadPerMTok?, readAt, source }).
// Without it the row keeps the price it had, or none.

const here = fileURLToPath(new URL(".", import.meta.url))
const published = resolve(here, "../../../bench/data/results.json")
const argv = process.argv.slice(2)
const opt = (k: string) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : undefined)
const trial = argv.includes("--trial")

type Card = {
  label: string
  suite?: string
  runs: number
  plans: string[]
  everyTime?: number
  flaky?: number
  alwaysFail?: number
  deadContinues: number
  repeats: number
  errors: number
  pcLineHijacks?: number
  deadNpcViolations?: number
  stageDrops?: number
  stamp?: Stamp & { mixed?: string[] }
  metered?: Omit<Metered, "ms">
}
type ProbeFile = {
  suite?: string
  runs: number
  blind?: boolean
  stamp?: Stamp
  metered?: Omit<Metered, "ms">
  probes?: { id: string; passes: number; runs: number; each: { ms: number[] }[] }[]
}

class Refused extends Error {}
const refuse = (why: string): never => {
  throw new Refused(why)
}
const read = <T>(file: string) => {
  if (!existsSync(file)) refuse(`no file at ${file}`)
  return JSON.parse(readFileSync(file, "utf8")) as T
}
const sameSet = (a: string[], b: string[]) => a.length === b.length && new Set([...a, ...b]).size === a.length

function tallyOf(passes: number[], runs: number): Tally {
  const everyTime = passes.filter((p) => p === runs).length
  const alwaysWrong = passes.filter((p) => p === 0).length
  return { total: passes.length, everyTime, flaky: passes.length - everyTime - alwaysWrong, alwaysWrong }
}

// A provider as the stamp names it. The runtime takes "gemini" for Antigravity too.
const providerOf = (p: string) => (p === "gemini" ? "antigravity" : p)

// Stamps written before game versions get theirs from their commit. A clean tree means clean game files.
const withGame = (s: Stamp): Stamp => (s.gameVersion ? s : { ...s, gameVersion: gameVersion(s.gitSha), gameDirty: s.gitDirty })

export function modelResult(modelId: string, scorecardPath: string, probesPath: string): { row: Omit<ModelResult, "price">; game: string; sha: string } {
  const model = benchModels.find((m) => m.id === modelId) ?? refuse(`no bench model ${modelId}. Models: ${benchModels.map((m) => m.id).join(", ")}`)
  const card = read<Card>(scorecardPath)
  const probes = read<ProbeFile>(probesPath)
  const suite = suites[card.suite ?? ""] ?? refuse(`the sweep ran suite ${card.suite ?? "practice"}, not a bench suite. Run it with --suite bench-v1`)
  if (probes.suite !== suite.id) refuse(`the probes ran suite ${probes.suite ?? "practice"}, the sweep ${suite.id}`)
  if (probes.blind || !probes.probes) refuse("the probe file is blind or has no probes")
  const probed = probes.probes!
  if (card.everyTime === undefined || card.flaky === undefined || card.alwaysFail === undefined) refuse("the scorecard has no per-plan tallies. Score it again with playtest:sweep --score")

  // What ran: stamped, the same throughout, and the model and effort the bench names.
  const stamps: [string, Stamp | undefined][] = [
    ["sweep", card.stamp && withGame(card.stamp)],
    ["probes", probes.stamp && withGame(probes.stamp)],
  ]
  for (const [what, s] of stamps) {
    if (!s) return refuse(`the ${what} file has no stamp`)
    if ((s as Card["stamp"])?.mixed?.length) refuse(`the ${what} runs differ in ${(s as Card["stamp"])!.mixed!.join(", ")}`)
    if (s.suite !== suite.id) refuse(`the ${what} stamp is for suite ${s.suite ?? "none"}`)
    if (providerOf(s.provider) !== model.provider) refuse(`the ${what} ran on ${s.provider}, not ${model.provider}`)
    if (s.askedModel !== model.model) refuse(`the ${what} asked for model ${s.askedModel ?? "the default"}, not ${model.model}`)
    if (s.effort !== benchEffort) refuse(`the ${what} ran at ${s.effort ?? "the default"} effort, not ${benchEffort}`)
    if ((s.gameDirty ?? s.gitDirty) && !trial) refuse(`the ${what} ran with uncommitted changes to the game`)
  }
  const sweepStamp = stamps[0][1]!
  const probeStamp = stamps[1][1]!
  if (sweepStamp.gameVersion !== probeStamp.gameVersion) refuse(`the sweep played game ${sweepStamp.gameVersion}, the probes game ${probeStamp.gameVersion}`)
  if (!trial && (card.runs !== suite.runs || probes.runs !== suite.runs)) refuse(`${suite.id} runs each case ${suite.runs} times: the sweep ran ${card.runs}, the probes ${probes.runs}`)
  if (!sameSet(card.plans, suite.plans)) refuse(`the sweep played ${card.plans.join(", ")}, not ${suite.id}'s plans`)
  const ids = probeIds(suite)
  if (!sameSet(probed.map((p) => p.id), ids)) refuse(`the probe file holds other probes than ${suite.id}'s ${ids.length}`)

  const byId = new Map(probed.map((p) => [p.id, p]))
  const probeGroups = Object.fromEntries(Object.entries(suite.probes).map(([group, list]) => [group, tallyOf(list.map((id) => byId.get(id)!.passes), probes.runs)]))

  // Tasks: each command a plan sent the GM, from every run's summary, and each probe run.
  const out = dirname(scorecardPath)
  const taskMs: number[] = []
  for (let r = 1; r <= card.runs; r++)
    for (const plan of card.plans) {
      const file = join(out, `run${r}`, plan, "summary.json")
      const s = existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as { ended: string; taskMs?: number[] }) : undefined
      if (!s) refuse(`no summary for ${plan} run ${r} at ${file}`)
      // A crashed run has no task times, and is already a failed plan with an error.
      if (!s!.taskMs && !s!.ended.startsWith("crashed")) refuse(`${plan} run ${r} has no task times: it ran before playtest.ts recorded them`)
      taskMs.push(...(s!.taskMs ?? []))
    }
  for (const p of probed) for (const e of p.each) taskMs.push(e.ms.reduce((a, b) => a + b, 0))

  // Tokens only where every call reported them. A partial count would undercount, so it shows as none.
  const meters = [card.metered, probes.metered]
  const reportedAll = meters.every((m) => m?.tokens && m.reported === m.calls)
  const tokens = reportedAll
    ? meters.reduce(
        (t, m) => ({ input: t.input + m!.tokens!.input, output: t.output + m!.tokens!.output, cacheRead: t.cacheRead + m!.tokens!.cacheRead, cacheWrite: t.cacheWrite + m!.tokens!.cacheWrite }),
        { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }
      )
    : null

  const strip = ({ mixed: _mixed, ...s }: Stamp & { mixed?: string[] }): Stamp => s
  return {
    game: sweepStamp.gameVersion!,
    sha: sweepStamp.gitSha,
    row: {
      id: model.id,
      stamps: [strip(sweepStamp), probeStamp],
      plans: { total: card.plans.length, everyTime: card.everyTime!, flaky: card.flaky!, alwaysWrong: card.alwaysFail! },
      probes: tallyOf(ids.map((id) => byId.get(id)!.passes), probes.runs),
      probeGroups,
      faults: {
        deadContinues: card.deadContinues,
        repeats: card.repeats,
        errors: card.errors,
        pcLineHijacks: card.pcLineHijacks ?? 0,
        deadNpcViolations: card.deadNpcViolations ?? 0,
        stageDrops: card.stageDrops ?? 0,
      },
      schema: {
        firstTry: meters.reduce((n, m) => n + (m?.schema.firstTry ?? 0), 0),
        total: meters.reduce((n, m) => n + (m?.schema.total ?? 0), 0),
      },
      calls: meters.reduce((n, m) => n + (m?.calls ?? 0), 0),
      tasks: taskMs.length,
      tokens,
      taskMedianMs: quantile(taskMs, 0.5) ?? 0,
      taskP95Ms: quantile(taskMs, 0.95) ?? 0,
    },
  }
}

/** The results file with this model's row in place: a new release when the file was sample data or empty. */
export function merge(existing: Results | undefined, suite: string, ran: { game: string; sha: string }, row: ModelResult, newRelease: boolean): Results {
  const fresh = !existing || existing.sample || newRelease
  if (!fresh && existing.suite !== suite) refuse(`${existing.suite} results cannot take a ${suite} row. Pass --new-release to start over`)
  if (!fresh && existing.release.gameVersion !== ran.game)
    refuse(`the release is game ${existing.release.gameVersion ?? "unversioned"} and this model played game ${ran.game}. Every model of a release plays one game. Pass --new-release to start over`)
  const base: Results = fresh ? { format: 1, suite, sample: false, release: { gitSha: ran.sha, gameVersion: ran.game, at: new Date().toISOString() }, models: [] } : existing
  const models = [...base.models.filter((m) => m.id !== row.id), row].sort((a, b) => benchModels.findIndex((m) => m.id === a.id) - benchModels.findIndex((m) => m.id === b.id))
  return resultsSchema.parse({ ...base, models })
}

function main() {
  const modelId = opt("--model") ?? refuse("pass --model <bench model id>")
  const sweepArg = opt("--sweep") ?? refuse("pass --sweep <label or scorecard.json>")
  const scorecard = sweepArg.endsWith(".json") ? resolve(sweepArg) : resolve(here, "../../.logs/sweeps", sweepArg, "scorecard.json")
  const probesFile = resolve(opt("--probes") ?? refuse("pass --probes <check-probe --out file>"))
  const into = resolve(opt("--into") ?? (trial ? resolve(here, "../../.logs/bench/trial-results.json") : published))
  if (trial && into === published) refuse("a --trial row never goes into apps/bench/data")

  const { row, game, sha } = modelResult(modelId, scorecard, probesFile)
  const existing = existsSync(into) ? resultsSchema.parse(JSON.parse(readFileSync(into, "utf8"))) : undefined
  const kept = existing && !existing.sample ? existing.models.find((m) => m.id === modelId)?.price : undefined
  const price = opt("--price") ? read<ModelResult["price"]>(resolve(opt("--price")!)) : (kept ?? null)
  const results = merge(existing, suites[row.stamps[0].suite!]!.id, { game, sha }, { ...row, price }, argv.includes("--new-release"))
  mkdirSync(dirname(into), { recursive: true })
  writeFileSync(into, `${JSON.stringify(results, null, 2)}\n`)

  const t = (x: Tally) => `${x.everyTime} of ${x.total} every time, ${x.flaky} flaky, ${x.alwaysWrong} always wrong`
  console.log(`${modelId} into ${into}${trial ? " (trial)" : ""}`)
  console.log(`  plans: ${t(row.plans)}`)
  console.log(`  probes: ${t(row.probes)}`)
  console.log(`  schema first try: ${row.schema.firstTry} of ${row.schema.total}, ${row.calls} calls, ${row.tasks} tasks`)
  console.log(`  task median ${(row.taskMedianMs / 1000).toFixed(1)}s, p95 ${(row.taskP95Ms / 1000).toFixed(1)}s, tokens ${row.tokens ? `${row.tokens.input} in / ${row.tokens.output} out` : "not reported"}`)
  console.log(`  price: ${price ? `$${price.inputPerMTok} / $${price.outputPerMTok} per MTok, read ${price.readAt}` : "none. Pass --price"}`)
  console.log(`  release game ${results.release.gameVersion}, from commit ${results.release.gitSha.slice(0, 8)}: ${results.models.map((m) => m.id).join(", ")}`)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main()
  } catch (error) {
    process.stderr.write(`bench:results refused: ${error instanceof Error ? error.message : error}\n`)
    process.exit(1)
  }
}
