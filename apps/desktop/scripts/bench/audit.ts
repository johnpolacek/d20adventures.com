import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { checkPanel, reviewPanel } from "./panel"
import { type Details, detailsSchema, type PlanRun, probeIds, suites } from "@d20/bench"

// Calibration & anti-saturation audit for D20 Bench runs (`plans/bench-v2.md`).
// Inspects per-model detail JSON files (zero model calls) and surfaces:
//   - Saturated probes/plans (100% pass across all models -> candidates to prune)
//   - Broken/impossible probes (0% pass across all models -> check probe or prompt bug)
//   - Strongest model separators (largest pass-rate spread across models)
//   - Flaky probes (mixed pass/fail within individual models' 3-run sets)
//   - Plan telemetry totals (stageDrops, rulingFaults, pcLineHijacks, deadNpcViolations, misplaced)
//
// Usage:
//   pnpm --dir apps/desktop bench:audit [--suite bench-v2] [--dir ../../apps/bench/data/details]

export type ProbeRunDetail = { pass: boolean }
export type PlanRunDetail = Pick<PlanRun, "pass"> & Partial<Pick<PlanRun, "stageDrops" | "rulingFaults" | "pcLineHijacks" | "deadNpcViolations" | "misplaced">>
export type ModelDetailsFile = {
  suite?: string
  model?: string
  probes?: Record<string, ProbeRunDetail[]>
  plans?: Record<string, PlanRunDetail[]>
}

export type ItemAudit = {
  id: string
  passes: number
  runs: number
  passRate: number
  flakyModels: number
  minModelRate: number
  maxModelRate: number
  complete: boolean
  counts: Record<string, number>
  repeated: boolean
  spread: number
}

export type SuiteAuditReport = {
  suite: string
  models: string[]
  probes: {
    total: number
    evaluated: number
    saturated: ItemAudit[]
    impossible: ItemAudit[]
    noisy: ItemAudit[]
    separators: ItemAudit[]
    flaky: ItemAudit[]
  }
  plans: {
    total: number
    evaluated: number
    saturated: ItemAudit[]
    impossible: ItemAudit[]
    flaky: ItemAudit[]
    noisy: ItemAudit[]
    separators: ItemAudit[]
    telemetry: {
      stageDrops: number
      rulingFaults: number | null
      pcLineHijacks: number
      deadNpcViolations: number
      misplaced: number
    }
  }
}

function summarizeItems(
  ids: readonly string[],
  repeats: number,
  models: readonly { name: string; map: Record<string, { pass: boolean }[]> }[]
): ItemAudit[] {
  const out: ItemAudit[] = []
  for (const id of ids) {
    const counts: Record<string, number> = {}
    let passes = 0
    let runs = 0
    let flakyModels = 0
    let minRate = 1
    let maxRate = 0
    let seenModels = 0
    let complete = models.length >= 3
    for (const model of models) {
      const list = model.map[id]
      if (list?.length !== repeats) complete = false
      if (!list?.length) continue
      seenModels++
      const mPass = list.filter((r) => r.pass).length
      counts[model.name] = mPass
      const rate = mPass / list.length
      passes += mPass
      runs += list.length
      if (mPass > 0 && mPass < list.length) flakyModels++
      if (rate < minRate) minRate = rate
      if (rate > maxRate) maxRate = rate
    }
    if (seenModels === 0) continue
    out.push({
      id,
      passes,
      runs,
      passRate: runs ? passes / runs : 0,
      flakyModels,
      minModelRate: minRate,
      maxModelRate: maxRate,
      complete,
      counts,
      // At least two paired wins with no reversals. This is descriptive, not a significance test.
      repeated: complete && models.some(a => models.some(b => {
        const diff = a.map[id].map((r, i) => Number(r.pass) - Number(b.map[id][i].pass))
        return diff.every(n => n >= 0) && diff.filter(n => n > 0).length >= 2
      })),
      spread: maxRate - minRate,
    })
  }
  return out
}

/** Pure calibration & saturation audit across loaded model detail files for a suite. */
export function auditSuiteDetails(suiteId: string, files: readonly ModelDetailsFile[]): SuiteAuditReport {
  const suite = suites[suiteId]
  if (!suite) throw new Error(`Unknown bench suite "${suiteId}". Available: ${Object.keys(suites).join(", ")}`)
  const matching = files.filter((f) => !f.suite || f.suite === suiteId)
  const modelNames = matching.map((f, idx) => f.model ?? `model-${idx + 1}`)

  const probeStats = summarizeItems(
    probeIds(suite), suite.runs,
    matching.map((f, idx) => ({ name: modelNames[idx], map: f.probes ?? {} }))
  )

  const planStats = summarizeItems(
    suite.plans, suite.runs,
    matching.map((f, idx) => ({ name: modelNames[idx], map: f.plans ?? {} }))
  )

  if (new Set(modelNames).size !== modelNames.length) throw new Error("Duplicate model in calibration panel")
  const telemetry: SuiteAuditReport["plans"]["telemetry"] = { stageDrops: 0, rulingFaults: 0, pcLineHijacks: 0, deadNpcViolations: 0, misplaced: 0 }
  if (!planStats.length) telemetry.rulingFaults = null
  for (const f of matching) {
    for (const planId of suite.plans) {
      for (const run of f.plans?.[planId] ?? []) {
        telemetry.stageDrops += run.stageDrops ?? 0
        if (!run.rulingFaults) telemetry.rulingFaults = null
        else if (telemetry.rulingFaults !== null) telemetry.rulingFaults += run.rulingFaults.length
        telemetry.pcLineHijacks += run.pcLineHijacks ?? 0
        telemetry.deadNpcViolations += run.deadNpcViolations?.length ?? 0
        telemetry.misplaced += run.misplaced?.length ?? 0
      }
    }
  }

  return {
    suite: suiteId,
    models: modelNames,
    probes: {
      total: probeIds(suite).length,
      evaluated: probeStats.length,
      saturated: probeStats.filter((p) => p.complete && p.passes === p.runs),
      impossible: probeStats.filter((p) => p.complete && p.passes === 0),
      noisy: probeStats.filter(p => p.complete && !p.repeated && p.flakyModels > 0),
      separators: [...probeStats].filter((p) => p.repeated).sort((a, b) => b.spread - a.spread || a.passRate - b.passRate),
      flaky: [...probeStats].filter((p) => p.flakyModels > 0).sort((a, b) => b.flakyModels - a.flakyModels),
    },
    plans: {
      total: suite.plans.length,
      evaluated: planStats.length,
      saturated: planStats.filter((p) => p.complete && p.passes === p.runs),
      impossible: planStats.filter(p => p.complete && !p.passes),
      flaky: planStats.filter(p => p.flakyModels > 0),
      noisy: planStats.filter(p => p.complete && !p.repeated && p.flakyModels > 0),
      separators: [...planStats].filter((p) => p.repeated).sort((a, b) => b.spread - a.spread || a.passRate - b.passRate),
      telemetry,
    },
  }
}

export function formatAuditReport(report: SuiteAuditReport): string {
  const pct = (r: number) => `${Math.round(r * 100)}%`
  const lines = [
    `D20 Bench Calibration Audit (${report.suite}) — ${report.models.length} model(s): ${report.models.join(", ") || "none"}`,
    `Saturation, zero-pass and separator lists require at least 3 distinct models and all ${suites[report.suite].runs} runs per model.`,
    `Probes: ${report.probes.evaluated}/${report.probes.total} evaluated | ${report.probes.saturated.length} saturated (100%) | ${report.probes.impossible.length} with no passes | ${report.probes.flaky.length} flaky`,
  ]
  if (report.probes.saturated.length) {
    lines.push(`  Saturated probes (prune candidates): ${report.probes.saturated.map((p) => p.id).join(", ")}`)
  }
  if (report.probes.impossible.length) {
    lines.push(`  0% pass probes (inspect for bugs): ${report.probes.impossible.map((p) => p.id).join(", ")}`)
  }
  if (report.probes.separators.length) {
    lines.push(
      `  Top probe separators: ${report.probes.separators
        .slice(0, 10)
        .map((p) => `${p.id} (${pct(p.minModelRate)}..${pct(p.maxModelRate)}, ${p.passes}/${p.runs})`)
        .join(", ")}`
    )
  }
  lines.push(
    `Plans: ${report.plans.evaluated}/${report.plans.total} evaluated | ${report.plans.saturated.length} saturated | telemetry: stageDrops=${report.plans.telemetry.stageDrops}, rulingFaults=${report.plans.telemetry.rulingFaults ?? "unavailable"}, pcLineHijacks=${report.plans.telemetry.pcLineHijacks}, deadNpcViolations=${report.plans.telemetry.deadNpcViolations}, misplaced=${report.plans.telemetry.misplaced}`
  )
  lines.push("Repeated differences require two wins with no reversal. Counts follow the model order above. These are review candidates only.")
  for (const [label, items] of Object.entries({ probes: report.probes, plans: report.plans })) {
    for (const key of ["separators", "noisy", "impossible", "flaky"] as const)
      lines.push(`${label} ${key} (${items[key].length}) ${items[key].map(p => `${p.id} [${report.models.map(m => p.counts[m] ?? "?").join(", ")}] ${p.flakyModels} mixed`).join(" · ")}`)
  }
  return lines.join("\n")
}

function main() {
  const argv = process.argv.slice(2)
  const opt = (k: string) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : undefined)
  const suiteId = opt("--suite") ?? "bench-v2"
  const here = fileURLToPath(new URL(".", import.meta.url))
  const defaultDir = resolve(here, "../../../../apps/bench/data/details")
  const dir = resolve(opt("--dir") ?? defaultDir)
  const files: Details[] = existsSync(dir)
    ? readdirSync(dir)
        .filter((f) => f.endsWith(".json"))
        .sort()
        .map((f) => detailsSchema.parse(JSON.parse(readFileSync(join(dir, f), "utf8"))))
    : []
  const sensitivity = argv.includes("--strict") ? checkPanel(suiteId, files, opt("--models")?.split(",") ?? [], resolve(dir, "..")) : undefined
  const report = auditSuiteDetails(suiteId, files)
  const review = reviewPanel(files, suiteId)
  if (argv.includes("--json")) return console.log(JSON.stringify({ report, sensitivity, review }, null, 2))
  if (sensitivity) console.log(JSON.stringify(sensitivity))
  if (report.models.length) console.log(JSON.stringify(review))
  console.log(formatAuditReport(report))
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  try {
    main()
  } catch (error) {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  }
}
