import { planSeed, runStatus } from "@d20/bench/suite"
import { finished, preserveAttempt } from "./bench/resume"
import { spawn } from "node:child_process"
import { createWriteStream, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { DatabaseSync } from "node:sqlite"
import { build } from "esbuild"
import type { TurnRecord } from "@d20/gm-core"
import { type ForecastGrade, formatForecast, gradeForecast, optAll, parseExpectations } from "./eval-forecast"
import { adjudicatePlaytest, checkExpectWorld, expectedEnd, type ExpectWorld, type PlanEnd, type PlaytestAdjudication, type RepeatFault, repeatsOf, runPassed } from "./eval-reliability"
import { benchSuiteOf, loadRecordSuite, parseSuite, type Suite } from "./eval-suites"
import { type Metered, type Stamp, sumMetered } from "./run-stamp"
import { canonicalGame, gameVersion } from "./game-version"
import { planCosts, usageGate } from "./usage-gate"
import { type Wait, WAIT_KINDS, waitsByKind, waitsOf } from "./waits"

// The playtest scorecard: every plan, played some times each, summed into one table. One run of a plan is noisy, as the
// path drifts with the GM, so a change is judged on the sum. The code is bundled when the sweep starts, so the source
// can be edited while it runs, and the next sweep plays the edit.
//   pnpm --dir apps/desktop playtest:sweep [<plan> ...] [--runs 2] [--jobs 4] [--label name] [--suite practice|holdout|all] [--plans file] [--hypothesis "..."] [--expect "deadContinues<=3,repeats==0"] [--baseline scorecard.json] [--budget 1m] [--effort low]
//   pnpm --dir apps/desktop playtest:sweep --score <label>
//   pnpm --dir apps/desktop playtest:sweep --compare <before scorecard.json> <after scorecard.json>
// Each sweep writes scorecard.json beside its runs, under .logs/sweeps/<label>.
// A run passes when it ends where its plan should (the encounter of an `until`, or the adventure completed) with no
// errors and no repeated NPC line. Each plan is then right every time, at least once, or flaky, as check probes count
// them, and --expect grades "everyTime>=baseline,flaky==0".
// Read the load row first. Where the pacer's time differs between sweeps, or between runs of one, the machine was busier
// and every call is slower: compare only the runs whose load agrees.

const here = fileURLToPath(new URL(".", import.meta.url))
const argv = process.argv.slice(2)
const opt = (k: string) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : undefined)
const valued = new Set([
  "--jobs",
  "--runs",
  "--label",
  "--compare",
  "--provider",
  "--model",
  "--suite",
  "--plans",
  "--hypothesis",
  "--expect",
  "--baseline",
  "--budget",
  "--max-calls",
  "--session",
  "--effort",
])
const names = argv.filter((a, i) => !a.startsWith("--") && !valued.has(argv[i - 1] ?? ""))
const provider = opt("--provider")
const modelName = opt("--model")
const effort = opt("--effort")

type Kind = { n: number; avgMs: number; maxMs: number }
type Summary = {
  plan: string
  ended: string
  path?: { encounter: string; rounds: number }[]
  calls?: Record<string, Kind>
  deadContinues?: number
  repeats?: { speaker: string; text: string; turns: number[] }[]
  misplaced?: { encounterId: string; turn: number; line: string }[]
  rulings?: unknown[]
  pcLineHijacks?: number
  stageDrops?: number
  deadNpcViolations?: { npcId: string; turn: number; encounterId: string; kind: string; detail: string }[]
  worldFaults?: string[]
  errors?: string[]
  minutes?: number
  stamp?: Stamp
  metered?: Metered
}
// A GM prompt, told by its opening words, with its calls' time and output tokens.
type Prompt = { n: number; avgMs: number; maxMs: number; avgOut: number }
type Card = {
  label: string
  suite?: Suite
  hypothesis?: string
  expectations?: string[]
  baseline?: string
  forecast?: ForecastGrade[]
  runs: number
  plans: string[]
  ended: Record<string, number>
  calls: Record<string, Kind>
  deadContinues: number
  repeats: number
  misplaced: number
  rulings: number
  pcLineHijacks: number
  stageDrops: number
  deadNpcViolations: number
  worldFaults: number
  rulingFaults: number
  // What the save recorded for later: facts in `knowledge`, without which an NPC says again what it said, and the open
  // threads a chapter carries to the next adventure (runtime/story.ts).
  facts: number
  threads: number
  errors: number
  minutes: number
  prompts: Record<string, Prompt>
  // The machine's load, read off one prompt no change here touches: the pacer's average time in each run of the plans.
  // A sweep on a busy machine is slower in every call, so two sweeps compare only where these agree.
  load: number[]
  // How long a player who reads the story would have waited, in seconds (waits.ts).
  waits?: ReturnType<typeof waitsByKind>
  // Plans that passed every run, at least one, some but not all, and none.
  everyTime: number
  atLeastOnce: number
  flaky: number
  alwaysFail: number
  effort?: string
  // What ran, from the runs' stamps, and what all their calls cost. `mixed` names what differed between runs, which
  // makes the card unfit to publish.
  stamp?: Stamp & { mixed?: string[] }
  metered?: Omit<Metered, "ms">
  each: {
    plan: string
    run: number
    ended: string
    pass?: boolean
    minutes?: number
    dead?: number
    pcLineHijacks?: number
    stageDrops?: number
    deadNpcViolations?: string[]
    rulingFaults?: string[]
    adjudication?: PlaytestAdjudication
    worldFaults?: string[]
    repeats: string[]
    misplaced?: string[]
    repeatRecords?: RepeatFault[]
    errors: string[]
  }[]
}

const add = (into: Record<string, Kind>, k: string, v: Kind) => {
  const t = (into[k] ??= { n: 0, avgMs: 0, maxMs: 0 })
  t.avgMs = Math.round((t.avgMs * t.n + v.avgMs * v.n) / (t.n + v.n || 1))
  t.n += v.n
  t.maxMs = Math.max(t.maxMs, v.maxMs)
}

// The prompts a run's GM trace holds, by the first words after its opening blank lines.
function promptsOf(file: string, into: Record<string, Prompt>) {
  if (!existsSync(file)) return
  for (const line of readFileSync(file, "utf8").split("\n")) {
    if (!line.trim()) continue
    const t = JSON.parse(line) as { ms: number; head: string; output: number }
    // A prompt that opens on a label ("Adventure:", as a round's end does) is told by the label alone. A roll's and an
    // NPC turn's open on their rules, which come first so the model's cache holds them.
    const head = t.head.trim().replace(/\s+/g, " ")
    const label = head.match(/^([A-Z][\w ]{0,20}):/)?.[1]
    const k = label ? `${label}:` : head.slice(0, 40)
    const p = (into[k] ??= { n: 0, avgMs: 0, maxMs: 0, avgOut: 0 })
    p.avgMs = Math.round((p.avgMs * p.n + t.ms) / (p.n + 1))
    p.avgOut = Math.round((p.avgOut * p.n + t.output) / (p.n + 1))
    p.n++
    p.maxMs = Math.max(p.maxMs, t.ms)
  }
}

// The pacer's call times in a run's GM trace: a short prompt with a short answer, the same in every sweep. A judged
// scene's judge is asked where the pacer is elsewhere, so its calls are counted with them.
const PACERS = ["You keep the pace", "You are the judge of a tabletop scene"]
function paceOf(file: string): number[] {
  if (!existsSync(file)) return []
  return readFileSync(file, "utf8")
    .split("\n")
    .filter((line) => line.trim())
    .map((line) => JSON.parse(line) as { ms: number; head: string })
    .filter((t) => PACERS.some((pacer) => t.head.trim().startsWith(pacer)))
    .map((t) => t.ms)
}

function recorded(file: string) {
  if (!existsSync(file))
    return { facts: 0, threads: 0, hasSave: false, hazards: undefined, worldState: undefined as Record<string, unknown> | undefined, turns: undefined as TurnRecord[] | undefined }
  const db = new DatabaseSync(file, { readOnly: true })
  try {
    const row = db.prepare("select json from save").get() as { json: string } | undefined
    const saved = row ? (JSON.parse(row.json) as { adventure?: { hazards?: import("@d20/gm-core/sheet/hazards-state").HazardRuntimeState; knowledge?: unknown[]; openThreads?: unknown[]; worldState?: Record<string, unknown> }; turns?: TurnRecord[] }) : undefined
    const a = saved?.adventure
    return { facts: a?.knowledge?.length ?? 0, threads: a?.openThreads?.length ?? 0, hasSave: Boolean(a), hazards: a?.hazards, worldState: a?.worldState, turns: saved?.turns }
  } finally {
    db.close()
  }
}

type PlanSpec = PlanEnd & { expectWorld?: ExpectWorld }

function score(label: string, out: string, plans: string[], runs: number, ends: Record<string, PlanSpec>, suite: Suite = "practice"): Card {
  const gates = benchSuiteOf(suite)?.gates
  const card: Card = {
    label,
    runs,
    plans,
    ended: {},
    calls: {},
    deadContinues: 0,
    repeats: 0,
    misplaced: 0,
    rulings: 0,
    pcLineHijacks: 0,
    stageDrops: 0,
    deadNpcViolations: 0,
    worldFaults: 0,
    rulingFaults: 0,
    facts: 0,
    threads: 0,
    errors: 0,
    minutes: 0,
    prompts: {},
    load: [],
    everyTime: 0,
    atLeastOnce: 0,
    flaky: 0,
    alwaysFail: 0,
    each: [],
  }
  const stamps: Stamp[] = []
  const meters: Metered[] = []
  const waits: Wait[] = []
  for (let r = 1; r <= runs; r++) {
    const paced = plans.flatMap((plan) => paceOf(join(out, `run${r}`, plan, "gm-trace.jsonl")))
    card.load.push(paced.length ? Math.round(paced.reduce((a, b) => a + b, 0) / paced.length) : 0)
  }
  for (const plan of plans) {
    const expected = expectedEnd(plan, ends)
    let passes = 0
    for (let r = 1; r <= runs; r++) {
      const dir = join(out, `run${r}`, plan)
      const file = join(dir, "summary.json")
      const s: Summary = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { plan, ended: "no summary" }
      if (suite === "bench-v2" && (runStatus(s) !== "scored" || !existsSync(join(dir, "adventure.sqlite"))))
        throw new Error(`Incomplete ${plan} run ${r}. Resume the sweep before scoring.`)
      const ended = s.ended.startsWith("crashed") ? "crashed" : s.ended
      card.ended[ended] = (card.ended[ended] ?? 0) + 1
      for (const [k, v] of Object.entries(s.calls ?? {})) add(card.calls, k, v)
      card.deadContinues += s.deadContinues ?? 0
      card.misplaced += s.misplaced?.length ?? 0
      card.rulings += s.rulings?.length ?? 0
      card.pcLineHijacks += s.pcLineHijacks ?? 0
      card.stageDrops += s.stageDrops ?? 0
      card.deadNpcViolations += s.deadNpcViolations?.length ?? 0
      const kept = recorded(join(dir, "adventure.sqlite"))
      const repeats = kept.turns && !ends[plan]?.then ? repeatsOf(kept.turns) : (s.repeats ?? [])
      card.repeats += repeats.length
      const worldFaults = kept.hasSave && ends[plan]?.expectWorld ? checkExpectWorld(kept.worldState, ends[plan].expectWorld, kept.turns, kept.hazards) : (s.worldFaults ?? [])
      if (gates?.maxRulingFaults !== undefined && !kept.turns?.length) worldFaults.push("No saved turns to verify rulings")
      card.worldFaults += worldFaults.length
      const adjudication = adjudicatePlaytest(kept.turns ?? [], {
        worldFaults,
        // The stage gate is independent. Discarded PC dialogue remains telemetry.
        pcLineHijacks: gates ? undefined : s.pcLineHijacks,
      })
      card.rulingFaults += adjudication.rulingFaultCount
      card.errors += s.errors?.length ?? 0
      card.facts += kept.facts
      card.threads += kept.threads
      card.minutes = Math.round((card.minutes + (s.minutes ?? 0)) * 10) / 10
      if (s.stamp) stamps.push(withGame(s.stamp))
      if (s.metered) meters.push(s.metered)
      promptsOf(join(dir, "gm-trace.jsonl"), card.prompts)
      if (existsSync(join(dir, "log.txt"))) waits.push(...waitsOf(readFileSync(join(dir, "log.txt"), "utf8")))
      const pass = runPassed({ ...s, repeats, worldFaults, rulingFaults: adjudication.rulingFaults }, expected, gates)
      if (pass) passes++
      card.each.push({
        plan,
        run: r,
        ended: s.ended,
        pass,
        minutes: s.minutes,
        dead: s.deadContinues,
        pcLineHijacks: s.pcLineHijacks,
        stageDrops: s.stageDrops,
        deadNpcViolations: (s.deadNpcViolations ?? []).map((v) => `turn ${v.turn} ${v.detail}`),
        rulingFaults: adjudication.rulingFaults.map((f) => `[${f.kind}] turn ${f.turn} (${f.encounterId}): ${f.detail}`),
        adjudication,
        worldFaults,
        repeats: repeats.map((x) => `${x.speaker}: ${x.text}`),
        repeatRecords: repeats,
        misplaced: (s.misplaced ?? []).map((m) => `turn ${m.turn} ${m.encounterId}: ${m.line}`),
        errors: s.errors ?? [],
      })
    }
    if (passes === runs) card.everyTime++
    if (passes > 0) card.atLeastOnce++
    if (passes === 0) card.alwaysFail++
  }
  card.flaky = card.atLeastOnce - card.everyTime
  if (waits.length) card.waits = waitsByKind(waits)
  if (meters.length) {
    const { ms: _ms, ...summed } = sumMetered(meters)
    card.metered = summed
  }
  if (stamps.length) {
    // A parallel child's `--version` probe can time out and stamp `""`; only two distinct non-empty cliVersions are mixed.
    const cliVersions = [...new Set(stamps.map((x) => x.cliVersion).filter((v): v is string => !!v))]
    const differ = (k: keyof Stamp) =>
      k === "cliVersion"
        ? cliVersions.length > 1
        : k === "gameVersion"
          ? new Set(stamps.map((x) => String(canonicalGame(x.gameVersion)))).size > 1
          : new Set(stamps.map((x) => String(x[k]))).size > 1
    // Commits may differ when the game did not: a run's game version is what must match (game-version.ts).
    const mixed: string[] = (["provider", "askedModel", "cliVersion", "gameVersion", "gameDirty", "suite"] as const).filter(differ)
    if (gates && stamps.length !== plans.length * runs) mixed.push("missing stamp")
    if (gates && (differ("resolvedModel") || differ("effort"))) mixed.push("resolved model or effort")
    const commits = [...new Set(stamps.map((x) => x.gitSha))]
    card.stamp = {
      ...stamps[0],
      cliVersion: cliVersions[0] ?? stamps[0].cliVersion,
      gitDirty: stamps.some((x) => x.gitDirty),
      ...(commits.length > 1 ? { commits } : {}),
      resolvedModel: card.metered?.models.join(" + ") || stamps[0].resolvedModel,
      effort: card.metered?.efforts.join(" + ") || stamps[0].effort,
      ...(mixed.length ? { mixed } : {}),
    }
  }
  return card
}

// Runs stamped before game versions get theirs from their commit. A clean tree means clean game files.
const withGame = (s: Stamp): Stamp => (s.gameVersion ? s : { ...s, gameVersion: gameVersion(s.gitSha), gameDirty: s.gitDirty })

const sec = (ms?: number) => (ms === undefined ? "-" : `${(ms / 1000).toFixed(1)}s`)

function table(cards: Card[]) {
  const rows: [string, ...string[]][] = [["", ...cards.map((c) => c.label)]]
  const row = (name: string, f: (c: Card) => string) => rows.push([name, ...cards.map(f)])
  row("runs", (c) => `${c.plans.length}×${c.runs}${c.effort ? ` at ${c.effort} effort` : ""}`)
  // Older scorecards have no per-run rule, so they show "-".
  row("plans right every time", (c) => (c.everyTime === undefined ? "-" : `${c.everyTime} of ${c.plans.length}`))
  row("plans flaky / always wrong", (c) => (c.everyTime === undefined ? "-" : `${c.flaky} / ${c.alwaysFail}`))
  row("ended", (c) => Object.entries(c.ended).map(([k, v]) => `${k} ${v}`).join(", "))
  row("minutes played", (c) => String(c.minutes))
  row("load: pacer by run", (c) => (c.load?.length ? c.load.map(sec).join(" / ") : "-"))
  row("ran", (c) => (c.stamp ? `${c.stamp.provider} ${c.stamp.resolvedModel ?? "?"} ${c.stamp.effort ?? ""}${c.stamp.mixed ? ` MIXED ${c.stamp.mixed.join(",")}` : ""}` : "-"))
  row("tokens in / out", (c) => (c.metered?.tokens ? `${(c.metered.tokens.input / 1000).toFixed(0)}k / ${(c.metered.tokens.output / 1000).toFixed(0)}k${c.metered.reported < c.metered.calls ? ` (${c.metered.reported} of ${c.metered.calls} calls reported)` : ""}` : c.metered ? "not reported" : "-"))
  row("schema right first try", (c) => (c.metered?.schema.total ? `${c.metered.schema.firstTry} of ${c.metered.schema.total}` : "-"))
  row("call median / p95", (c) => (c.metered?.medianMs !== undefined ? `${sec(c.metered.medianMs)} / ${sec(c.metered.p95Ms)}` : "-"))
  for (const kind of WAIT_KINDS)
    if (cards.some((c) => c.waits?.[kind])) row(`felt wait: ${kind} median / p90`, (c) => (c.waits?.[kind] ? `${c.waits[kind].median}s / ${c.waits[kind].p90}s` : "-"))
  row("dead continues", (c) => String(c.deadContinues))
  row("REPEAT lines", (c) => String(c.repeats))
  row("misplaced figures", (c) => String(c.misplaced ?? "-"))
  row("rulings", (c) => String(c.rulings))
  row("PC line hijacks", (c) => String(c.pcLineHijacks ?? "-"))
  row("stage drops", (c) => String(c.stageDrops ?? "-"))
  row("dead NPC violations", (c) => String(c.deadNpcViolations ?? "-"))
  row("world faults", (c) => String(c.worldFaults ?? "-"))
  row("facts recorded", (c) => String(c.facts ?? "-"))
  row("open threads", (c) => String(c.threads ?? "-"))
  row("errors", (c) => String(c.errors))
  const kinds = [...new Set(cards.flatMap((c) => Object.keys(c.calls)))]
  for (const k of kinds) row(`${k} n / avg / max`, (c) => (c.calls[k] ? `${c.calls[k].n} / ${sec(c.calls[k].avgMs)} / ${sec(c.calls[k].maxMs)}` : "-"))
  // The GM prompts that take the most time in all, first.
  const total = (k: string) => Math.max(...cards.map((c) => (c.prompts[k] ? c.prompts[k].n * c.prompts[k].avgMs : 0)))
  const prompts = [...new Set(cards.flatMap((c) => Object.keys(c.prompts)))].sort((a, b) => total(b) - total(a)).slice(0, 8)
  for (const k of prompts) row(`"${k}" n / avg / out`, (c) => (c.prompts[k] ? `${c.prompts[k].n} / ${sec(c.prompts[k].avgMs)} / ${c.prompts[k].avgOut}` : "-"))
  const widths = rows[0].map((_, i) => Math.max(...rows.map((r) => r[i].length)))
  for (const r of rows) console.log(r.map((cell, i) => cell.padEnd(widths[i])).join(" | "))
}

function detail(card: Card) {
  for (const e of card.each) {
    console.log(`${e.pass === undefined ? "" : e.pass ? "pass " : "FAIL "}${e.plan} run ${e.run}: ${e.ended}${e.minutes ? ` in ${e.minutes} min` : ""}, ${e.dead ?? "?"} dead`)
    for (const r of e.repeats) console.log(`  REPEAT ${r}`)
    for (const m of e.misplaced ?? []) console.log(`  MISPLACED ${m}`)
    for (const v of e.deadNpcViolations ?? []) console.log(`  DEAD_NPC ${v}`)
    for (const f of e.worldFaults ?? []) console.log(`  WORLD ${f}`)
    for (const x of e.errors) console.log(`  ERROR ${x.slice(0, 160)}`)
  }
}

async function main() {
  if (argv.includes("--compare")) {
    const files = [opt("--compare")!, ...names]
    const cards = files.map((f) => JSON.parse(readFileSync(resolve(f), "utf8")) as Card)
    table(cards)
    for (const c of cards) {
      if (c.hypothesis || c.forecast?.length) {
        console.log("")
        for (const line of formatForecast(c.hypothesis, c.forecast ?? [])) console.log(`[${c.label}] ${line}`)
      }
    }
    return
  }
  // --score <label>: the scorecard of a sweep already run, again.
  if (argv.includes("--score")) {
    const label = names[0]
    const out = resolve(here, "../.logs/sweeps", label)
    const old = JSON.parse(readFileSync(join(out, "scorecard.json"), "utf8")) as Card
    const oldSuite = old.suite ?? "practice"
    const card = score(label, out, old.plans, old.runs, loadRecordSuite<PlanSpec>("playtest-plans.json", oldSuite, opt("--plans")), oldSuite)
    if (old.effort) card.effort = old.effort
    if (old.suite) card.suite = old.suite
    if (old.hypothesis) card.hypothesis = old.hypothesis
    if (old.expectations?.length) {
      card.expectations = old.expectations
      const baselineCard = old.baseline && existsSync(old.baseline) ? (JSON.parse(readFileSync(old.baseline, "utf8")) as Record<string, unknown>) : undefined
      card.baseline = old.baseline
      card.forecast = gradeForecast(card as unknown as Record<string, unknown>, parseExpectations(old.expectations), baselineCard)
    }
    writeFileSync(join(out, "scorecard.json"), `${JSON.stringify(card, null, 2)}\n`)
    table([card])
    if (card.hypothesis || card.forecast?.length) {
      console.log("")
      for (const line of formatForecast(card.hypothesis, card.forecast ?? [])) console.log(line)
    }
    return
  }
  const suite = parseSuite(opt("--suite"))
  const plansFile = opt("--plans")
  const ends = loadRecordSuite<PlanSpec>("playtest-plans.json", suite, plansFile)
  const all = Object.keys(ends)
  // A bench suite plays its own plans, not the plans they go on to, which their runs play anyway.
  const plans = names.length ? names : (benchSuiteOf(suite)?.plans ?? all)
  for (const p of plans) if (!all.includes(p)) throw new Error(`No plan ${p} in ${suite} suite. Plans: ${all.join(", ")}`)
  const runs = Number(opt("--runs") ?? 2)
  const defaultJobs = provider === "codex" || provider === "grok" ? 1 : 4
  const jobs = Math.max(1, Math.min(4, Number(opt("--jobs") ?? defaultJobs)))
  const resume = argv.includes("--resume")
  const hypothesis = opt("--hypothesis")
  const expectRaw = optAll(argv, "--expect")
  const expectations = parseExpectations(expectRaw)
  const baselinePath = opt("--baseline") ? resolve(opt("--baseline")!) : undefined
  const baselineCard = baselinePath ? (JSON.parse(readFileSync(baselinePath, "utf8")) as Record<string, unknown>) : undefined
  const label = opt("--label") ?? new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")
  const out = resolve(here, "../.logs/sweeps", label)
  const allJobs = Array.from({ length: runs }, (_, r) => plans.map((plan) => ({ plan, run: r + 1 }))).flat()
  const expected = { suite, askedModel: modelName, provider, effort, gameVersion: resume && suite === "bench-v2" ? gameVersion() : undefined }
  const queue = resume ? allJobs.filter((job) => !finished(out, suite, job, expected)) : [...allJobs]
  const skipped = allJobs.length - queue.length
  const costs = planCosts(plans)
  const remainingKnown = queue.filter((job) => costs.get(job.plan))
  const sum = (key: "calls" | "fresh" | "cached") => remainingKnown.reduce((total, job) => total + costs.get(job.plan)![key], 0)
  const missingTrace = [...new Set(queue.map((j) => j.plan))].filter((plan) => !costs.get(plan))
  if (queue.length) {
    await usageGate(
      `sweep (${suite}): ${queue.length} of ${allJobs.length} playthroughs${skipped ? ` (resuming ${label}, ${skipped} already done)` : ""}${effort ? ` at ${effort} effort` : ""}`,
      remainingKnown.length ? { calls: sum("calls"), fresh: sum("fresh"), cached: sum("cached") } : undefined,
      missingTrace,
      { hypothesis, expectations: expectRaw }
    )
  }
  mkdirSync(out, { recursive: true })
  // The bundle sits beside playtest.ts, so the paths it finds from its own file are the same.
  const bundle = join(here, `.playtest-${label}.mjs`)
  if (queue.length) {
    await build({
      entryPoints: [join(here, "playtest.ts")],
      outfile: bundle,
      bundle: true,
      platform: "node",
      target: "node24",
      format: "esm",
      banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
      logLevel: "warning",
    })
  }
  // Written first, so a sweep cut short can be scored with --score.
  const meta = {
    label,
    suite,
    ...(hypothesis ? { hypothesis } : {}),
    ...(expectRaw.length ? { expectations: expectRaw } : {}),
    ...(baselinePath ? { baseline: baselinePath } : {}),
    ...(effort ? { effort } : {}),
    runs,
    plans,
  }
  writeFileSync(join(out, "scorecard.json"), `${JSON.stringify(meta, null, 2)}\n`)
  console.log(`sweep ${label} (${suite}): ${plans.length} plans × ${runs} runs${skipped ? ` (${skipped} resumed, ${queue.length} to run)` : ""}, ${jobs} at once, into ${out}`)
  const started = Date.now()
  let aborted = false
  let errorStreak = 0
  try {
    if (queue.length) {
      await Promise.all(
        Array.from({ length: Math.min(jobs, queue.length) }, async () => {
          for (let job = queue.shift(); job; job = queue.shift()) {
            const into = join(out, `run${job.run}`)
            preserveAttempt(join(into, job.plan))
            const seed = planSeed(suite, job.plan, job.run)
            mkdirSync(join(into, job.plan), { recursive: true })
            const engine = createWriteStream(join(into, job.plan, "engine.log"))
            const extra = [
              ...(seed ? ["--seed", seed] : []),
              ...(plansFile ? ["--plans", resolve(plansFile)] : []),
              ...(!plansFile && suite !== "practice" ? ["--suite", suite] : []),
              ...(provider ? ["--provider", provider] : []),
              ...(modelName ? ["--model", modelName] : []),
              ...(effort ? ["--effort", effort] : []),
            ]
            const child = spawn(process.execPath, [...process.execArgv, bundle, job.plan, "--single", "--out", into, ...extra], { stdio: ["ignore", "pipe", "pipe"] })
            child.stdout.pipe(engine)
            child.stderr.pipe(engine)
            await new Promise((done) => child.on("exit", done))
            const file = join(into, job.plan, "summary.json")
            const s = existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as Summary) : undefined
            console.log(`${job.plan} run ${job.run}: ${s?.ended ?? "no summary"}${s?.minutes ? ` in ${s.minutes} min` : ""} (${Math.round((Date.now() - started) / 60000)} min in)`)
            const providerOutage = runStatus(s) !== "scored"
            if (providerOutage) {
              errorStreak++
              if ((errorStreak >= 2 || s?.ended === "budget cap reached") && !aborted) {
                aborted = true
                queue.length = 0
                console.error(`\nsweep aborted early: provider errors / usage limit (${errorStreak} runs stopped). Completed runs are preserved; re-run with --label ${label} --resume after reset.`)
              }
            } else {
              errorStreak = 0
            }
          }
        })
      )
    }
  } finally {
    rmSync(bundle, { force: true })
  }
  if (aborted || allJobs.some(({ run, plan }) => {
    const path = join(out, `run${run}`, plan, "summary.json")
    return !existsSync(path) || runStatus(JSON.parse(readFileSync(path, "utf8"))) !== "scored"
  })) {
    console.error("Incomplete sweep. Resume with the same label.")
    process.exit(2)
  }
  const card = score(label, out, plans, runs, ends, suite)
  card.suite = suite
  if (effort) card.effort = effort
  if (hypothesis) card.hypothesis = hypothesis
  if (expectRaw.length) {
    card.expectations = expectRaw
    if (baselinePath) card.baseline = baselinePath
    card.forecast = gradeForecast(card as unknown as Record<string, unknown>, expectations, baselineCard)
  }
  writeFileSync(join(out, "scorecard.json"), `${JSON.stringify(card, null, 2)}\n`)
  detail(card)
  console.log("")
  table([card])
  if (card.hypothesis || card.forecast?.length) {
    console.log("")
    for (const line of formatForecast(card.hypothesis, card.forecast ?? [])) console.log(line)
  }
  console.log(`\nscorecard: ${join(out, "scorecard.json")}`)
  if (aborted) process.exit(2)
}

void main().catch((error) => {
  console.error(error)
  process.exit(1)
})
