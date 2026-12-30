import { benchModels, costPerTask, modelEffort, resultsSchema, score, type Results, type Tier } from "@d20/bench"
import rawResults from "../../bench/data/results.json"
import type { GmChoice } from "./gm-picker"

export type GmBenchMetrics = {
  id: string
  name: string
  maker: string
  tier: Tier
  score: number
  roundedScore: number
  medianSec: number
  centsPerTask: number | null
  effort: string
  plansPassed: number
  plansTotal: number
  probesPassed: number
  probesTotal: number
  /** The score of an older model of the same line, `name`, since this one has not run on the bench. */
  carried?: true
}

export type RecommendationBadge =
  | "Best Overall"
  | "Best Installed"
  | "Fast & Balanced"
  | "Fast & Smart"
  | "Best Value"
  | "Highest Score"

export type OrganizedChoice = GmChoice & {
  bench?: GmBenchMetrics
  badge?: RecommendationBadge
  reason?: string
}

export type ProviderGroup = {
  provider: string
  label: string
  choices: OrganizedChoice[]
}

export type OrganizedGmChoices = {
  suite: string
  recommended: OrganizedChoice[]
  benchmarked: OrganizedChoice[]
  other: ProviderGroup[]
  otherCount: number
  hasBenchmarked: boolean
}

const publishedResults = resultsSchema.parse(rawResults)

type BenchLookupEntry = {
  metrics: GmBenchMetrics
  provider: string
  modelSlug: string
  alias?: string
  strippedSlug: string
  resolvedSlugs: string[]
  normName: string
}

const normSlug = (value: string) => value.trim().toLowerCase()
const stripOpenRouter = (value: string) => normSlug(value).replace(/^openrouter\//, "")
const normName = (value: string) => value.toLowerCase().replace(/[^a-z0-9.]+/g, " ").trim()

function buildBenchIndex(results: Results): BenchLookupEntry[] {
  const entries: BenchLookupEntry[] = []
  for (const row of results.models) {
    const meta = benchModels.find((m) => m.id === row.id)
    if (!meta) continue
    const s = score(row)
    const dollars = costPerTask(row)
    const metrics: GmBenchMetrics = {
      id: row.id,
      name: meta.name,
      maker: meta.maker,
      tier: meta.tier,
      score: s,
      roundedScore: Math.round(s),
      medianSec: Math.round((row.taskMedianMs / 1000) * 10) / 10,
      centsPerTask: dollars == null ? null : Math.round(dollars * 10000) / 100,
      effort: row.stamps[0]?.effort ?? modelEffort(meta),
      plansPassed: row.plans.passedRuns ?? row.plans.everyTime,
      plansTotal: row.plans.totalRuns ?? row.plans.total,
      probesPassed: row.probes.passedRuns ?? row.probes.everyTime,
      probesTotal: row.probes.totalRuns ?? row.probes.total,
    }
    const resolvedSlugs = [
      ...new Set(
        row.stamps
          .map((st) => st.resolvedModel ?? st.askedModel)
          .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
          .map(stripOpenRouter)
      ),
    ]
    entries.push({
      metrics,
      provider: meta.provider,
      modelSlug: normSlug(meta.model),
      alias: meta.alias,
      strippedSlug: stripOpenRouter(meta.model),
      resolvedSlugs,
      normName: normName(meta.name),
    })
  }
  return entries
}

const defaultIndex = buildBenchIndex(publishedResults)

/**
 * Matches a runtime provider/model choice to its published D20 Bench metrics, if evaluated. Claude's CLI lists aliases
 * such as `opus`, which name its newest model, so the model behind one is matched first. An alias whose newest model
 * has not run takes the score of the last one that did, marked `carried`.
 */
export function matchBenchMetrics(choice: GmChoice, results?: Results): GmBenchMetrics | undefined {
  const index = results ? buildBenchIndex(results) : defaultIndex
  const slug = choice.model ? normSlug(choice.model) : undefined
  const real = choice.resolved ?? choice.model
  const stripped = real ? stripOpenRouter(real) : undefined

  if (slug) {
    // 1. Exact provider + CLI slug match (e.g. codex:gpt-6.2-sol, antigravity:gemini-helium-medium).
    const exact = index.find((e) => e.provider === choice.provider && e.modelSlug === slug)
    if (exact) return exact.metrics

    // 2. Cross-provider slug match (e.g. OpenRouter `deepseek/deepseek-v4.1-flash` or resolved `claude-opus-5-5`).
    const bySlug = index.find((e) => e.strippedSlug === stripped || e.resolvedSlugs.includes(stripped!))
    if (bySlug) return bySlug.metrics
  }

  // 3. Exact normalized display name match (e.g. `GPT-6.2-Sol` -> `GPT-6.2 Sol`, or single-model provider defaults).
  const candidateName = normName(choice.name)
  if (candidateName) {
    const byName = index.find((e) => e.normName === candidateName)
    if (byName) return byName.metrics
  }

  // 4. An alias that has moved to a model the bench has not run.
  const line = index.find((e) => e.provider === choice.provider && e.alias !== undefined && e.alias === slug)
  if (line) return { ...line.metrics, carried: true }

  return undefined
}

const byScoreDesc = (a: OrganizedChoice, b: OrganizedChoice) => {
  const am = a.bench!
  const bm = b.bench!
  return bm.score - am.score || am.medianSec - bm.medianSec || (am.centsPerTask ?? Infinity) - (bm.centsPerTask ?? Infinity)
}

/** Formats median turn time (e.g. `4.3s`, `26.1s`). */
export function formatBenchSeconds(seconds: number): string {
  return `${seconds.toFixed(1)}s`
}

/** Formats cost per task in cents, matching D20 Bench (e.g. `0.1¢`, `4.0¢`, `10¢`). */
export function formatBenchCents(cents: number | null): string {
  if (cents == null) return "—"
  return `${cents < 10 ? cents.toFixed(1) : Math.round(cents)}¢`
}

/** True when a model's median turn time feels noticeably slow in live play. */
export function isSlowGm(metrics: Pick<GmBenchMetrics, "medianSec">): boolean {
  return metrics.medianSec >= 15
}

/**
 * Organizes available GM choices using published D20 Bench results:
 * - `recommended`: curated top picks from what is installed (best overall, fast & balanced, best value, highest score)
 * - `benchmarked`: remaining installed models with D20 Bench scores, sorted highest score first
 * - `other`: unranked/local models grouped by provider
 */
export function organizeGmChoices(
  choices: readonly GmChoice[],
  providerLabels: Record<string, string>,
  options?: { currentKey?: string; results?: Results }
): OrganizedGmChoices {
  const results = options?.results ?? publishedResults
  const enriched: OrganizedChoice[] = choices.map((c) => ({
    ...c,
    bench: matchBenchMetrics(c, results),
  }))

  const withBench = enriched.filter((c): c is OrganizedChoice & { bench: GmBenchMetrics } => Boolean(c.bench)).sort(byScoreDesc)
  const withoutBench = enriched.filter((c) => !c.bench)

  // Deduplicate by bench model id for recommendations so the same model exposed by two providers (e.g. OpenCode + OpenRouter)
  // never takes two recommendation slots. Prefer the currently selected choice if present.
  const uniqueById = new Map<string, OrganizedChoice & { bench: GmBenchMetrics }>()
  for (const c of withBench) {
    const existing = uniqueById.get(c.bench.id)
    if (!existing || (options?.currentKey && c.key === options.currentKey)) {
      uniqueById.set(c.bench.id, c)
    }
  }
  const pool = [...uniqueById.values()].sort(byScoreDesc)

  const recommended: OrganizedChoice[] = []
  const pickedKeys = new Set<string>()
  const pickedIds = new Set<string>()

  const take = (choice: OrganizedChoice & { bench: GmBenchMetrics }, badge: RecommendationBadge, reason: string) => {
    if (pickedIds.has(choice.bench.id)) return
    pickedKeys.add(choice.key)
    pickedIds.add(choice.bench.id)
    recommended.push({ ...choice, badge, reason })
  }

  // 1. Best Overall: highest-scoring responsive model (score >= 85, <= 8s), or strongest balance (score >= 80, <= 10s),
  // falling back to the top-scoring model installed if none meet those speed/score thresholds.
  const fastSmart = pool.filter((c) => c.bench.score >= 85 && c.bench.medianSec <= 8)
  const balancedInstalled = pool.filter((c) => c.bench.score >= 80 && c.bench.medianSec <= 10)
  const bestOverall = fastSmart[0] ?? balancedInstalled[0] ?? pool[0]
  if (bestOverall) {
    if (fastSmart.length > 0) {
      take(bestOverall, "Best Overall", "Top intelligence & fast turns")
    } else if (balancedInstalled.length > 0) {
      take(bestOverall, "Best Overall", "Best balance of quality & speed")
    } else if (bestOverall.bench.score >= 90 && isSlowGm(bestOverall.bench)) {
      take(bestOverall, "Highest Score", "Top bench score, slower turns")
    } else {
      take(bestOverall, "Best Installed", "Highest D20 Bench score here")
    }
  }

  // 2. Fast & Balanced: another strong fast model (>= 85, <= 6s) that is faster or notably cheaper than Best Overall.
  if (bestOverall) {
    const fastBalanced = pool
      .filter((c) => {
        if (pickedIds.has(c.bench.id)) return false
        if (c.bench.score < 85 || c.bench.medianSec > 6) return false
        const faster = c.bench.medianSec < bestOverall.bench.medianSec - 0.3
        const cheaper =
          c.bench.centsPerTask != null &&
          bestOverall.bench.centsPerTask != null &&
          c.bench.centsPerTask <= bestOverall.bench.centsPerTask * 0.7
        return faster || cheaper
      })
      .sort((a, b) => a.bench.medianSec - b.bench.medianSec || b.bench.score - a.bench.score)[0]
    if (fastBalanced) {
      const faster = fastBalanced.bench.medianSec < bestOverall.bench.medianSec - 0.3
      take(fastBalanced, "Fast & Balanced", faster ? "Fastest turns at lower cost" : "Strong GM quality at lower cost")
    }
  }

  // 3. Additional top-left frontier pick (score >= 88 and <= 6s, e.g. Gemini Helium beside Claude).
  const fastFrontier = pool.find((c) => !pickedIds.has(c.bench.id) && c.bench.score >= 88 && c.bench.medianSec <= 6)
  if (fastFrontier) {
    take(fastFrontier, "Fast & Smart", "High intelligence & snappy turns")
  }

  // 4. Best Value: low-cost powerhouse (score >= 80, <= 2¢/task, <= 10s).
  const valueCandidates = pool
    .filter((c) => !pickedIds.has(c.bench.id) && c.bench.score >= 80 && c.bench.centsPerTask != null && c.bench.centsPerTask <= 2 && c.bench.medianSec <= 10)
    .sort((a, b) => {
      const aUltra = (a.bench.centsPerTask ?? Infinity) <= 1 ? 1 : 0
      const bUltra = (b.bench.centsPerTask ?? Infinity) <= 1 ? 1 : 0
      if (aUltra !== bUltra) return bUltra - aUltra
      const aEff = a.bench.score / Math.max(a.bench.centsPerTask ?? 1, 0.15)
      const bEff = b.bench.score / Math.max(b.bench.centsPerTask ?? 1, 0.15)
      return bEff - aEff || a.bench.medianSec - b.bench.medianSec
    })
  if (valueCandidates[0]) {
    take(valueCandidates[0], "Best Value", "Strong GM at a fraction of the cost")
  }

  // 5. Highest Score: surface a slower #1 intelligence leader (e.g. Grok 4.7 or Gemini 4 Neon) if it beats Best Overall by >= 1.5 pts.
  if (bestOverall) {
    const highestScore = pool.find((c) => !pickedIds.has(c.bench.id) && c.bench.score >= bestOverall.bench.score + 1.5)
    if (highestScore) {
      take(
        highestScore,
        "Highest Score",
        isSlowGm(highestScore.bench) ? "Top bench score, slower turns" : "Highest D20 Bench score here"
      )
    }
  }

  const benchmarked = withBench.filter((c) => !pickedKeys.has(c.key))

  // Group unbenchmarked choices by provider, keeping each provider's order intact.
  const otherMap = new Map<string, ProviderGroup>()
  for (const c of withoutBench) {
    const label = c.source ?? providerLabels[c.provider] ?? c.provider
    const groupKey = `${c.provider}:${label}`
    let group = otherMap.get(groupKey)
    if (!group) {
      group = { provider: c.provider, label, choices: [] }
      otherMap.set(groupKey, group)
    }
    group.choices.push(c)
  }

  return {
    suite: results.suite,
    recommended,
    benchmarked,
    other: [...otherMap.values()],
    otherCount: withoutBench.length,
    hasBenchmarked: withBench.length > 0,
  }
}
