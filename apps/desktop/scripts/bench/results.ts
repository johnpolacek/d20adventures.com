import { completeAttempts, proofId, verifyProof } from "@d20/bench/proof"
import { runStatus, planSeed, sentFileSchema } from "@d20/bench"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { answerOf, benchModels, casesSchema, type Details, detailsSchema, modelEffort, type ModelResult, type PlanRun, type ProbeRun, probeIds, type Results, resultsSchema, type Stamp, suites, type Tally, tallyOfRuns, wrongModel } from "@d20/bench"
import { canonicalGame, gameVersion } from "../game-version"
import { rulingOf } from "../probe-ruling"
import { type Metered, quantile } from "../run-stamp"
import { parseLog } from "./transcript"

// D20 Bench's results script: one model's stamped sweep scorecard and check probe file, read into its row of a
// results.json, beside the other models' rows of the same release (plans/bench.md, "How a result gets published").
//   pnpm --dir apps/desktop bench:results --model claude-haiku --sweep <label or scorecard.json> --probes <probes.json>
//     [--into ../bench/data/results.json] [--price price.json] [--trial] [--details-only]
// It refuses what it cannot publish: a file without stamps, stamps that differ, another suite, model or effort, fewer
// runs than the suite's, a run with uncommitted changes to the game, or another game version than the release it joins.
// Commits may differ where the game does not: game-version.ts fingerprints the files that decide how an eval plays.
// --trial lets short or dirty runs through to see the numbers, and never writes into apps/bench/data.
// --price names a JSON file of the model's list price ({ inputPerMTok, outputPerMTok, cacheReadPerMTok?, readAt, source }).
// Without it the row keeps the price it had, or none.
// Beside the row it writes the model's details, details/<model id>.json: every run of every probe with its ruling and
// faults, and every run of every plan with its faults and transcript. The site's pages for a model, a test and a run
// are built from them, since .logs is not in git. --details-only writes them for a row already published, and leaves
// the row as it is.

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
  misplaced?: number
  stamp?: Stamp & { mixed?: string[] }
  metered?: Omit<Metered, "ms">
  each?: {
    plan: string
    run: number
    ended: string
    pass: boolean
    minutes: number
    deadNpcViolations?: string[]
    worldFaults?: string[]
    misplaced?: string[]
    adjudication?: { rulingFaults: PlanRun["rulingFaults"]; checkedTurns: number; checkedRolls: number; checkedOutcomes: number; missingEvidence: number }
    repeatRecords?: { speaker: string; text: string; turns: number[] }[]
  }[]
}
// A probe's runs. A file written before check-probe.ts kept each run's ruling has one `got` for the probe: the first
// wrong run's, or the first run's where none was wrong.
type ProbeRunFile = { pass?: boolean; faults?: string[]; ruling?: string; got?: unknown; bonus?: string; space?: string; stoppedBy?: string | null; replies?: unknown[]; attempts?: ProbeRun["attempts"]; ms: number[] }
type ProbeFile = {
  suite?: string
  runs: number
  blind?: boolean
  stamp?: Stamp
  metered?: Omit<Metered, "ms">
  probes?: { id: string; passes: number; runs: number; got?: unknown; bonus?: string; space?: string; stoppedBy?: string | null; each: ProbeRunFile[] }[]
}
// A plan run's summary.json, as playtest.ts writes it.
type Summary = {
  ended: string
  path?: { encounter: string; rounds: number }[]
  deadContinues?: number
  repeats?: { speaker: string; text: string; turns: number[] }[]
  rulings?: { turn: number; who: string; name: string; text: string }[]
  pcLineHijacks?: number
  stageDrops?: number
  worldFaults?: string[]
  errors?: string[]
  stageDropDetails?: string[]
  taskMs?: number[]
  replyMs?: number[]
  seed?: string
  metered?: { calls: number }
}

class Refused extends Error {}
const refuse = (why: string): never => {
  throw new Refused(why)
}
const read = <T>(file: string) => {
  if (!existsSync(file)) refuse(`no file at ${file}`)
  return JSON.parse(readFileSync(file, "utf8")) as T
}
const sameSet = (a: string[], b: string[]) => a.length === b.length && new Set(a).size === a.length && new Set(b).size === b.length && a.every((id) => b.includes(id))

const inputs = read<{ id: string; steps?: unknown[]; paired?: boolean }[]>(resolve(here, "../check-probes.json"))
export const stepsOf = (id: string) => inputs.find(p => p.id === id)?.steps?.length ?? 1

export function probeTaskTimes(run: Pick<ProbeRunFile, "ms" | "attempts">) {
  const steps = new Map<number, number>()
  run.ms.forEach((ms, i) => {
    const step = run.attempts?.[i]?.step ?? 1
    steps.set(step, (steps.get(step) ?? 0) + ms)
  })
  return [...steps.values()]
}

function tallyOf(passes: number[], runs: number): Tally {
  const everyTime = passes.filter((p) => p === runs).length
  const alwaysWrong = passes.filter((p) => p === 0).length
  const passedRuns = passes.reduce((a, b) => a + b, 0)
  return { total: passes.length, everyTime, flaky: passes.length - everyTime - alwaysWrong, alwaysWrong, passedRuns, totalRuns: passes.length * runs }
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
    const wrong = wrongModel(model, s)
    if (wrong) refuse(`the ${what} ${wrong}`)
    const wantEffort = modelEffort(model)
    if (s.effort !== wantEffort) refuse(`the ${what} ran at ${s.effort ?? "the default"} effort, not ${wantEffort}`)
    if ((s.gameDirty ?? s.gitDirty) && !trial) refuse(`the ${what} ran with uncommitted changes to the game`)
  }
  const sweepStamp = stamps[0][1]!
  const probeStamp = stamps[1][1]!
  if (canonicalGame(sweepStamp.gameVersion) !== canonicalGame(probeStamp.gameVersion)) refuse(`the sweep played game ${sweepStamp.gameVersion}, the probes game ${probeStamp.gameVersion}`)
  if (!trial && (card.runs !== suite.runs || probes.runs !== suite.runs)) refuse(`${suite.id} runs each case ${suite.runs} times: the sweep ran ${card.runs}, the probes ${probes.runs}`)
  if (!sameSet(card.plans, suite.plans)) refuse(`the sweep played ${card.plans.join(", ")}, not ${suite.id}'s plans`)
  const ids = probeIds(suite)
  if (!sameSet(probed.map((p) => p.id), ids)) refuse(`the probe file holds other probes than ${suite.id}'s ${ids.length}`)

  const strict = suite.id === "bench-v2"
  if (strict) {
    if (!sweepStamp.resolvedModel?.trim() || sweepStamp.resolvedModel.includes(" + ") || sweepStamp.resolvedModel !== probeStamp.resolvedModel)
      refuse("a release needs one resolved model across every sweep and probe")
    if (card.runs !== probes.runs) refuse("incomplete repetitions")
    const expected = suite.plans.flatMap((plan) => Array.from({ length: card.runs }, (_, i) => `${plan}:${i + 1}`))
    if (!sameSet((card.each ?? []).map((e) => `${e.plan}:${e.run}`), expected)) refuse("missing or duplicate plan runs")
    for (const e of card.each ?? []) {
      if (!e.adjudication?.checkedTurns || !e.adjudication.rulingFaults) refuse(`${e.plan} run ${e.run} lacks saved ruling evidence`)
    }
    for (const p of probed) {
      if (p.runs !== card.runs || p.each.length !== card.runs || p.passes !== p.each.filter((e) => e.pass).length)
        refuse(`${p.id} has incomplete or inconsistent runs`)
      for (const e of p.each) {
        if (!e.attempts?.length || e.attempts.length !== e.ms.length || e.replies?.length !== e.ms.length || typeof e.pass !== "boolean" || !completeAttempts({ ...e, pass: e.pass, faults: e.faults ?? [] }, stepsOf(p.id), inputs.find(x => x.id === p.id)?.paired))
          refuse(`${p.id} has incomplete attempts or a budget or provider interruption`)
      }
    }
  }

  const byId = new Map(probed.map((p) => [p.id, p]))
  const probeGroups = Object.fromEntries(Object.entries(suite.probes).map(([group, list]) => [group, tallyOf(list.map((id) => byId.get(id)!.passes), probes.runs)]))

  // A task is one plan command or one probe step, including any schema retry.
  const out = dirname(scorecardPath)
  const taskMs: number[] = []
  const replyMs: number[] = []
  for (let r = 1; r <= card.runs; r++)
    for (const plan of card.plans) {
      const file = join(out, `run${r}`, plan, "summary.json")
      const s = existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as Summary) : undefined
      if (!s) refuse(`no summary for ${plan} run ${r} at ${file}`)
      if (strict) {
        const entry = card.each?.find(e => e.plan === plan && e.run === r)
        if (runStatus(s) !== "scored" || entry?.ended !== s!.ended) refuse(`${plan} run ${r} was interrupted or the summary changed`)
        if (s!.seed !== planSeed(suite.id, plan, r)) refuse(`${plan} run ${r} has the wrong seed`)
      }
      replyMs.push(...(s!.replyMs ?? []))
      // A crashed run has no task times, and is already a failed plan with an error.
      if (!s!.taskMs && !s!.ended.startsWith("crashed")) refuse(`${plan} run ${r} has no task times: it ran before playtest.ts recorded them`)
      taskMs.push(...(s!.taskMs ?? []))
    }
  for (const p of probed) for (const e of p.each) taskMs.push(...probeTaskTimes(e))

  // Tokens only where every call reported them. A partial count would undercount, so it shows as none.
  const meters = [card.metered, probes.metered]
  const reportedAll = meters.every((m) => m?.tokens && m.reported === m.calls)
  const tokens = reportedAll
    ? meters.reduce(
        (t, m) => ({ input: t.input + m!.tokens!.input, output: t.output + m!.tokens!.output, cacheRead: t.cacheRead + m!.tokens!.cacheRead, cacheWrite: t.cacheWrite + m!.tokens!.cacheWrite }),
        { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }
      )
    : null

  const strip = ({ mixed: _mixed, ...s }: Stamp & { mixed?: string[] }): Stamp => ({ ...s, ...(s.gameVersion ? { gameVersion: canonicalGame(s.gameVersion) } : {}) })
  const planPasses = card.plans.map((plan) => (card.each ?? []).filter((e) => e.plan === plan && e.pass).length)
  const plansTally: Tally =
    card.each?.length === card.plans.length * card.runs
      ? tallyOf(planPasses, card.runs)
      : { total: card.plans.length, everyTime: card.everyTime!, flaky: card.flaky!, alwaysWrong: card.alwaysFail! }
  const schemaTotal = meters.reduce((n, m) => n + (m?.schema.total ?? 0), 0)
  if (!trial && schemaTotal === 0) refuse("no structured answers were completed (every call failed)")
  return {
    game: canonicalGame(sweepStamp.gameVersion)!,
    sha: sweepStamp.gitSha,
    row: {
      id: model.id,
      stamps: [strip(sweepStamp), strip(probeStamp)],
      plans: plansTally,
      probes: tallyOf(ids.map((id) => byId.get(id)!.passes), probes.runs),
      probeGroups,
      faults: {
        deadContinues: card.deadContinues,
        repeats: card.repeats,
        errors: card.errors,
        pcLineHijacks: card.pcLineHijacks ?? 0,
        deadNpcViolations: card.deadNpcViolations ?? 0,
        stageDrops: card.stageDrops ?? 0,
        ...(card.misplaced !== undefined ? { misplaced: card.misplaced } : {}),
        ...(suite.gates && card.each?.every((e) => e.adjudication?.rulingFaults)
          ? { rulingFaults: card.each.reduce((n, e) => n + e.adjudication!.rulingFaults!.length, 0) } : {}),
      },
      schema: {
        firstTry: meters.reduce((n, m) => n + (m?.schema.firstTry ?? 0), 0),
        total: schemaTotal,
        ...(meters.every((m) => m?.schema.recovered !== undefined && m.schema.exhausted !== undefined) ? {
          recovered: meters.reduce((n, m) => n + m!.schema.recovered!, 0),
          exhausted: meters.reduce((n, m) => n + m!.schema.exhausted!, 0),
        } : {}),
      },
      calls: meters.reduce((n, m) => n + (m?.calls ?? 0), 0),
      tasks: taskMs.length,
      tokens,
      planTokens: card.metered?.reported === card.metered?.calls ? card.metered?.tokens ?? undefined : undefined,
      replyMedianMs: replyMs.length ? quantile(replyMs, 0.5) : undefined,
      taskMedianMs: quantile(taskMs, 0.5) ?? 0,
      taskP95Ms: quantile(taskMs, 0.95) ?? 0,
    },
  }
}

/**
 * A model's runs, for the pages behind its row: each probe run's ruling and faults, and each plan run's faults and
 * transcript. Read from the files `modelResult` took the row from, so call that first to refuse what cannot be shown.
 */
export function modelDetails(modelId: string, scorecardPath: string, probesPath: string, plansPath = resolve(here, "../playtest-plans.json")): Details {
  const card = read<Card>(scorecardPath)
  const probes = read<ProbeFile>(probesPath)
  const heroes = read<Record<string, { hero: string }>>(plansPath)
  const out = dirname(scorecardPath)
  const graded = new Map((card.each ?? []).map((e) => [`${e.plan}:${e.run}`, e]))

  const plans: Details["plans"] = {}
  for (const plan of card.plans) {
    plans[plan] = []
    for (let r = 1; r <= card.runs; r++) {
      const at = join(out, `run${r}`, plan)
      const grade = graded.get(`${plan}:${r}`) ?? refuse(`the scorecard does not grade ${plan} run ${r}. Score it again with playtest:sweep --score`)
      const s = read<Summary>(join(at, "summary.json"))
      const log = join(at, "log.txt")
      const run: PlanRun = {
        pass: grade.pass,
        ended: s.ended,
        seed: s.seed,
        coverage: grade.adjudication?.checkedOutcomes !== undefined ? grade.adjudication : undefined,
        minutes: grade.minutes,
        path: s.path ?? [],
        deadContinues: s.deadContinues ?? 0,
        repeats: grade.repeatRecords ?? s.repeats ?? [],
        errors: s.errors ?? [],
        deadNpcViolations: grade.deadNpcViolations ?? [],
        worldFaults: grade.worldFaults ?? s.worldFaults ?? [],
        pcLineHijacks: s.pcLineHijacks ?? 0,
        stageDrops: s.stageDrops ?? 0,
        ...(s.stageDropDetails ? { stageDropDetails: s.stageDropDetails } : {}),
        ...(suites[card.suite!]?.gates && grade.adjudication ? { rulingFaults: grade.adjudication.rulingFaults } : {}),
        ...(grade.misplaced ? { misplaced: grade.misplaced } : {}),
        rulings: s.rulings ?? [],
        transcript: existsSync(log) ? parseLog(readFileSync(log, "utf8"), heroes[plan]?.hero ?? "hero") : refuse(`no log for ${plan} run ${r} at ${log}`),
      }
      plans[plan].push(run)
    }
  }

  const probed: Details["probes"] = {}
  for (const p of probes.probes ?? []) {
    const kept = p.each.findIndex((e) => e.pass === false)
    probed[p.id] = p.each.map((e, i) => ({
      // Runs before each kept its own pass are in order, wrong ones counted by `passes`.
      pass: e.pass ?? i < p.passes,
      faults: e.faults ?? [],
      ruling: e.ruling ?? (i === Math.max(kept, 0) && "got" in p ? rulingOf({ got: p.got, bonus: p.bonus, space: p.space, stoppedBy: p.stoppedBy }) : null),
      // Only a run that kept its own ruling kept its answer.
      answer: e.ruling !== undefined && "got" in e ? answerOf(e) : null,
      // What the model sent back, kept by runs since check-probe.ts kept it.
      ...(e.replies?.length ? { replies: e.replies } : {}),
      ...(e.attempts?.length ? { attempts: e.attempts } : {}),
      ms: e.ms.reduce((a, b) => a + b, 0),
    }))
  }
  return detailsSchema.parse({ format: 1, suite: card.suite, gameVersion: card.stamp?.gameVersion, model: modelId, probes: probed, plans })
}

/** Refuses details whose tallies are not the row's, so a score and its proof cannot part. */
export function agree(row: Pick<ModelResult, "id" | "plans" | "probes">, details: Details) {
  const same = (a: Tally, b: Tally) =>
    a.total === b.total &&
    a.everyTime === b.everyTime &&
    a.flaky === b.flaky &&
    a.alwaysWrong === b.alwaysWrong &&
    (b.passedRuns === undefined || (a.passedRuns === b.passedRuns && a.totalRuns === b.totalRuns))
  const say = (t: Tally) =>
    `${t.everyTime} every time, ${t.flaky} flaky, ${t.alwaysWrong} always wrong${t.totalRuns !== undefined ? ` (${t.passedRuns}/${t.totalRuns} runs)` : ""}`
  const plans = tallyOfRuns(Object.values(details.plans))
  const probes = tallyOfRuns(Object.values(details.probes))
  if (!same(plans, row.plans)) refuse(`${row.id}'s plan runs tally ${say(plans)}, its row ${say(row.plans)}`)
  if (!same(probes, row.probes)) refuse(`${row.id}'s probe runs tally ${say(probes)}, its row ${say(row.probes)}`)
}

/** The results file with this model's row in place: a new release when the file was sample data or empty. */
export function merge(existing: Results | undefined, suite: string, ran: { game: string; sha: string }, row: ModelResult, newRelease: boolean): Results {
  const fresh = !existing || (existing.sample && !trial) || newRelease
  if (!fresh && existing.suite !== suite) refuse(`${existing.suite} results cannot take a ${suite} row. Pass --new-release to start over`)
  if (!fresh && canonicalGame(existing.release.gameVersion) !== canonicalGame(ran.game))
    refuse(`the release is game ${existing.release.gameVersion ?? "unversioned"} and this model played game ${ran.game}. Every model of a release plays one game. Pass --new-release to start over`)
  const base: Results = fresh ? { format: 1, suite, sample: false, release: { gitSha: ran.sha, gameVersion: ran.game, at: new Date().toISOString() }, models: [] } : existing
  const models = [...base.models.filter((m) => m.id !== row.id), row].sort((a, b) => benchModels.findIndex((m) => m.id === a.id) - benchModels.findIndex((m) => m.id === b.id))
  return resultsSchema.parse({ ...base, sample: trial, models })
}

function main() {
  const modelId = opt("--model") ?? refuse("pass --model <bench model id>")
  const sweepArg = opt("--sweep") ?? refuse("pass --sweep <label or scorecard.json>")
  const scorecard = sweepArg.endsWith(".json") ? resolve(sweepArg) : resolve(here, "../../.logs/sweeps", sweepArg, "scorecard.json")
  const probesFile = resolve(opt("--probes") ?? refuse("pass --probes <check-probe --out file>"))
  const into = resolve(opt("--into") ?? (trial ? resolve(here, "../../.logs/bench/trials", read<Card>(scorecard).suite ?? "practice", "results.json") : published))
  if (trial && into.startsWith(dirname(published) + "/")) refuse("a --trial row never goes into apps/bench/data")

  const existing = existsSync(into) ? resultsSchema.parse(JSON.parse(readFileSync(into, "utf8"))) : undefined

  if (trial && existing && !existing.sample) refuse("trial output needs its own directory")

  // The details go beside the results file, and name the tests the site's cases do.
  const detailsFile = join(dirname(into), "details", `${modelId}.json`)
  const casesFile = join(dirname(into), "cases.json")
  const bind = (details: Details, game: string | undefined, expected?: string) => {
    if (details.suite !== "bench-v2" || (trial && !existsSync(casesFile))) return
    const cases = casesSchema.parse(read(casesFile))
    if (trial && !cases.gameVersion) return
    const sent = sentFileSchema.parse(read(join(dirname(into), "sent.json")))
    details.proof = proofId(cases, sent, game)
    if (existing && !argv.includes("--new-release") && existing.models.some(m => m.proof !== details.proof)) refuse("case definitions changed")
    if (!trial) verifyProof(cases, sent, details, game, expected ?? details.proof)
  }
  const writeDetails = (details: Details) => {
    if (!trial) {
      const cases = existsSync(casesFile) ? casesSchema.parse(JSON.parse(readFileSync(casesFile, "utf8"))) : refuse(`no cases at ${casesFile}. Run bench:cases first`)
      if (cases.suite !== details.suite) refuse(`the cases are ${cases.suite}'s and this run ${details.suite}'s. Run bench:cases --suite ${details.suite}`)
    }
    mkdirSync(dirname(detailsFile), { recursive: true })
    writeFileSync(detailsFile, `${JSON.stringify(details)}\n`)
    console.log(`  details: ${Object.keys(details.probes).length} probes and ${Object.keys(details.plans).length} plans, ${Object.values(details.plans).flat().length} transcripts, into ${detailsFile}`)
  }
  if (argv.includes("--details-only")) {
    // The row stands as published, so its own stamps are not judged again. The files must be the runs it was made
    // from: stamped at the same moments, for the same suite, with the same tallies.
    const published = existing?.models.find((m) => m.id === modelId) ?? refuse(`${into} has no row for ${modelId} to give details to`)
    const details = modelDetails(modelId, scorecard, probesFile)
    if (existing!.suite !== details.suite) refuse(`the row is ${existing!.suite}'s and this run ${details.suite}'s`)
    const ran = [read<Card>(scorecard).stamp?.at, read<ProbeFile>(probesFile).stamp?.at]
    if (!sameSet(ran.map(String), published.stamps.map((s) => s.at))) refuse(`the row's runs are stamped ${published.stamps.map((s) => s.at).join(" and ")}, these files ${ran.join(" and ")}`)
    if (details.suite === "bench-v2" && !published.proof) refuse("missing proof on published row")
    bind(details, existing!.release.gameVersion, published.proof)
    agree(published, details)
    console.log(`${modelId}: details only, the row in ${into} left as it is`)
    writeDetails(details)
    return
  }

  const { row, game, sha } = modelResult(modelId, scorecard, probesFile)
  const details = modelDetails(modelId, scorecard, probesFile)
  bind(details, game)
  row.proof = details.proof
  agree(row, details)
  const kept = existing && !existing.sample ? existing.models.find((m) => m.id === modelId)?.price : undefined
  const price = opt("--price") ? read<ModelResult["price"]>(resolve(opt("--price")!)) : (kept ?? null)
  const results = merge(existing, suites[row.stamps[0].suite!]!.id, { game, sha }, { ...row, price }, argv.includes("--new-release"))
  writeDetails(details)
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
