import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { probeIds, suites } from "@d20/bench"

// Calibration & anti-saturation audit for D20 Bench runs (`plans/bench-v2.md`).
// Inspects per-model detail JSON files (zero model calls) and surfaces:
//   - Saturated probes/plans (100% pass across all models -> candidates to prune)
//   - Broken/impossible probes (0% pass across all models -> check probe or prompt bug)
//   - Strongest model separators (largest pass-rate spread across models)
//   - Flaky probes (mixed pass/fail within individual models' 3-run sets)
//   - Plan telemetry totals (stageDrops, rulingFaults, pcLineHijacks, deadNpcViolations)
//
// Usage:
//   pnpm --dir apps/desktop bench:audit [--suite bench-v2] [--dir ../../apps/bench/data/details]

export type ProbeRunDetail = { pass: boolean }
export type PlanRunDetail = {
  pass?: boolean
  status?: string
  stageDrops?: number
  rulingFaults?: number
  pcLineHijacks?: number
  deadNpcViolations?: number
}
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
    separators: ItemAudit[]
    flaky: ItemAudit[]
  }
  plans: {
    total: number
    evaluated: number
    saturated: ItemAudit[]
    separators: ItemAudit[]
    telemetry: {
      stageDrops: number
      rulingFaults: number
      pcLineHijacks: number
      deadNpcViolations: number
    }
  }
}

function summarizeItems(
  ids: readonly string[],
  models: readonly { name: string; map: Record<string, { pass: boolean }[]> }[]
): ItemAudit[] {
  const out: ItemAudit[] = []
  for (const id of ids) {
    let passes = 0
    let runs = 0
    let flakyModels = 0
    let minRate = 1
    let maxRate = 0
    let seenModels = 0
    for (const model of models) {
      const list = model.map[id]
      if (!list?.length) continue
      seenModels++
      const mPass = list.filter((r) => r.pass).length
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
    probeIds(suite),
    matching.map((f, idx) => ({ name: modelNames[idx], map: f.probes ?? {} }))
  )

  const planStats = summarizeItems(
    suite.plans,
    matching.map((f, idx) => ({
      name: modelNames[idx],
      map: Object.fromEntries(
        Object.entries(f.plans ?? {}).map(([planId, runs]) => [
          planId,
          runs.map((r) => ({ pass: r.pass ?? r.status === "completed" })),
        ])
      ),
    }))
  )

  const telemetry = { stageDrops: 0, rulingFaults: 0, pcLineHijacks: 0, deadNpcViolations: 0 }
  for (const f of matching) {
    for (const planId of suite.plans) {
      for (const run of f.plans?.[planId] ?? []) {
        telemetry.stageDrops += run.stageDrops ?? 0
        telemetry.rulingFaults += run.rulingFaults ?? 0
        telemetry.pcLineHijacks += run.pcLineHijacks ?? 0
        telemetry.deadNpcViolations += run.deadNpcViolations ?? 0
      }
    }
  }

  return {
    suite: suiteId,
    models: modelNames,
    probes: {
      total: probeIds(suite).length,
      evaluated: probeStats.length,
      saturated: probeStats.filter((p) => p.runs > 0 && p.passes === p.runs),
      impossible: probeStats.filter((p) => p.runs > 0 && p.passes === 0),
      separators: [...probeStats].filter((p) => p.spread > 0).sort((a, b) => b.spread - a.spread || a.passRate - b.passRate),
      flaky: [...probeStats].filter((p) => p.flakyModels > 0).sort((a, b) => b.flakyModels - a.flakyModels),
    },
    plans: {
      total: suite.plans.length,
      evaluated: planStats.length,
      saturated: planStats.filter((p) => p.runs > 0 && p.passes === p.runs),
      separators: [...planStats].filter((p) => p.spread > 0).sort((a, b) => b.spread - a.spread || a.passRate - b.passRate),
      telemetry,
    },
  }
}

export function formatAuditReport(report: SuiteAuditReport): string {
  const pct = (r: number) => `${Math.round(r * 100)}%`
  const lines = [
    `D20 Bench Calibration Audit (${report.suite}) — ${report.models.length} model(s): ${report.models.join(", ") || "none"}`,
    `Probes: ${report.probes.evaluated}/${report.probes.total} evaluated | ${report.probes.saturated.length} saturated (100%) | ${report.probes.impossible.length} impossible (0%) | ${report.probes.flaky.length} flaky`,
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
    `Plans: ${report.plans.evaluated}/${report.plans.total} evaluated | ${report.plans.saturated.length} saturated | telemetry: stageDrops=${report.plans.telemetry.stageDrops}, rulingFaults=${report.plans.telemetry.rulingFaults}, pcLineHijacks=${report.plans.telemetry.pcLineHijacks}, deadNpcViolations=${report.plans.telemetry.deadNpcViolations}`
  )
  return lines.join("\n")
}

function main() {
  const argv = process.argv.slice(2)
  const opt = (k: string) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : undefined)
  const suiteId = opt("--suite") ?? "bench-v2"
  const here = fileURLToPath(new URL(".", import.meta.url))
  const defaultDir = resolve(here, "../../../../apps/bench/data/details")
  const dir = resolve(opt("--dir") ?? defaultDir)
  const files: ModelDetailsFile[] = existsSync(dir)
    ? readdirSync(dir)
        .filter((f) => f.endsWith(".json"))
        .sort()
        .map((f) => JSON.parse(readFileSync(join(dir, f), "utf8")) as ModelDetailsFile)
    : []
  const report = auditSuiteDetails(suiteId, files)
  console.log(formatAuditReport(report))
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  main()
}
