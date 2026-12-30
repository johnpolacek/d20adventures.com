import { z } from "zod"
import { benchModels } from "./models"
import { probeIds, suites, type Suite } from "./suite"

// One bench release's results: what the site builds from. The results script writes it from stamped scorecards and
// probe files (apps/desktop/scripts/run-stamp.ts), and refuses a run without stamps. Phase 1 builds from a sample file
// of made-up scores, marked `sample`, which the site shows under a banner.

const count = z.number().int().nonnegative()

/** What ran, as run-stamp.ts stamps it. */
export const stampSchema = z.object({
  provider: z.string(),
  askedModel: z.string().optional(),
  resolvedModel: z.string().optional(),
  effort: z.string().optional(),
  cliVersion: z.string().optional(),
  gitSha: z.string().regex(/^[0-9a-f]{7,40}$/),
  gitDirty: z.boolean(),
  /** The game's fingerprint: runs on different commits with one game version played the same game. */
  gameVersion: z.string().regex(/^[0-9a-f]{12}$/).optional(),
  /** Whether the game's own files had uncommitted changes. */
  gameDirty: z.boolean().optional(),
  /** Every commit a sweep's runs were on, when more than one. */
  commits: z.array(z.string()).optional(),
  suite: z.string().optional(),
  at: z.iso.datetime({ offset: true }),
})

/** Cases split by how their runs went: right every run, right on some, or wrong on all, plus per-run pass counts. */
export const tallySchema = z
  .object({
    total: count,
    everyTime: count,
    flaky: count,
    alwaysWrong: count,
    /** Individual runs passed across all cases in this tally (for per-run pass rate). */
    passedRuns: count.optional(),
    /** Total individual runs across all cases in this tally (total * suite.runs). */
    totalRuns: count.optional(),
  })
  .refine((t) => t.everyTime + t.flaky + t.alwaysWrong === t.total, "everyTime, flaky and alwaysWrong must sum to total")
  .refine((t) => (t.passedRuns === undefined) === (t.totalRuns === undefined), "passedRuns and totalRuns must appear together")
  .refine((t) => t.passedRuns === undefined || t.passedRuns <= (t.totalRuns ?? 0), "passedRuns cannot exceed totalRuns")

/** A model's public list price, in US dollars per million tokens, as read on `readAt` from `source`. */
export const priceSchema = z.object({
  inputPerMTok: z.number().nonnegative(),
  outputPerMTok: z.number().nonnegative(),
  cacheReadPerMTok: z.number().nonnegative().optional(),
  readAt: z.iso.date(),
  source: z.url(),
})

export const modelResultSchema = z.object({
  /** An id from benchModels. */
  id: z.string(),
  stamps: z.array(stampSchema).min(1),
  plans: tallySchema,
  probes: tallySchema,
  /** Probe tallies by the suite's groups. */
  probeGroups: z.record(z.string(), tallySchema),
  /** Code checks across the plan runs: a fallen hero's story going on, an NPC line said twice, a run that errored, plus dead-NPC resurrections and story-clean drops. */
  faults: z.object({
    deadContinues: count,
    repeats: count,
    errors: count,
    pcLineHijacks: count.default(0),
    deadNpcViolations: count.default(0),
    stageDrops: count.default(0),
    rulingFaults: count.optional(),
    /** Figures left standing where no one should. The game picks each spot, so this never fails a run. */
    misplaced: count.optional(),
  }),
  schema: z.object({ firstTry: count, total: count, recovered: count.optional(), exhausted: count.optional() })
    .refine((s) => s.recovered === undefined && s.exhausted === undefined ||
      s.recovered !== undefined && s.exhausted !== undefined && s.firstTry + s.recovered + s.exhausted === s.total,
      "first tries and retry outcomes must account for each request"),
  calls: count,
  /**
   * Tasks: each player action the GM resolved, in plan runs and probes alike. Tokens, cost and time are put per task.
   */
  tasks: count,
  proof: z.string().optional(),
  replyMedianMs: z.number().nonnegative().optional(),
  planTokens: z.object({ input: count, output: count, cacheRead: count, cacheWrite: count }).optional(),
  /** Null where the CLI reported no tokens. */
  tokens: z.object({ input: count, output: count, cacheRead: count, cacheWrite: count }).nullable(),
  /** Seconds from a player's action to the GM's finished answer, in milliseconds: the median task and the 95th percentile. */
  taskMedianMs: z.number().nonnegative(),
  taskP95Ms: z.number().nonnegative(),
  price: priceSchema.nullable(),
})

export const resultsSchema = z
  .object({
    format: z.literal(1),
    suite: z.string(),
    /** Made-up scores for building the site. Never published as results. */
    sample: z.boolean(),
    /** gitSha: the commit the release began on. gameVersion: the game every row played, which real results must name. */
    release: z.object({ gitSha: z.string(), gameVersion: z.string().optional(), at: z.iso.datetime({ offset: true }) }),
    models: z.array(modelResultSchema).min(1),
  })
  .superRefine((r, ctx) => {
    const suite = suites[r.suite]
    if (!suite) return ctx.addIssue({ code: "custom", path: ["suite"], message: `unknown suite ${r.suite}` })
    const seen = new Set<string>()
    r.models.forEach((m, i) => {
      const at = (...p: (string | number)[]) => ["models", i, ...p]
      if (!benchModels.some((b) => b.id === m.id)) ctx.addIssue({ code: "custom", path: at("id"), message: `unknown model ${m.id}` })
      if (seen.has(m.id)) ctx.addIssue({ code: "custom", path: at("id"), message: `model ${m.id} listed twice` })
      seen.add(m.id)
      if (m.plans.total !== suite.plans.length) ctx.addIssue({ code: "custom", path: at("plans"), message: `${suite.id} has ${suite.plans.length} plans` })
      if (m.probes.total !== probeIds(suite).length) ctx.addIssue({ code: "custom", path: at("probes"), message: `${suite.id} has ${probeIds(suite).length} probes` })
      for (const [group, ids] of Object.entries(suite.probes)) {
        if (m.probeGroups[group]?.total !== ids.length) ctx.addIssue({ code: "custom", path: at("probeGroups", group), message: `${group} has ${ids.length} probes` })
      }
      if (m.schema.firstTry > m.schema.total) ctx.addIssue({ code: "custom", path: at("schema"), message: "firstTry exceeds total" })
      m.stamps.forEach((s, j) => {
        if (s.suite !== r.suite) ctx.addIssue({ code: "custom", path: at("stamps", j, "suite"), message: `stamp is for ${s.suite ?? "no suite"}` })
        // Real results are one frozen game: every run on its version, none with uncommitted changes to it.
        // Commits may differ, when they changed only files outside the game (an update post, the bench site).
        if (r.sample) return
        if (s.gameDirty ?? s.gitDirty) ctx.addIssue({ code: "custom", path: at("stamps", j, "gameDirty"), message: "ran with uncommitted changes to the game" })
        if (!r.release.gameVersion) ctx.addIssue({ code: "custom", path: ["release", "gameVersion"], message: "real results name their game version" })
        else if (s.gameVersion !== r.release.gameVersion) ctx.addIssue({ code: "custom", path: at("stamps", j, "gameVersion"), message: "played another game version than the release" })
      })
    })
  })

export type Stamp = z.infer<typeof stampSchema>
export type Tally = z.infer<typeof tallySchema>
export type ModelResult = z.infer<typeof modelResultSchema>
export type Results = z.infer<typeof resultsSchema>

const rate = (t: Tally) => (t.totalRuns ? (t.passedRuns ?? 0) / t.totalRuns : t.total ? t.everyTime / t.total : 0)

/** A category's per-run pass rate, 0 to 100 (falling back to every-time rate when per-run counts are absent). */
export function categoryScore(m: ModelResult, category: Suite["categories"][number]) {
  const tallies = category.plans ? [m.plans] : (category.groups ?? []).map((g) => m.probeGroups[g]).filter(Boolean)
  if (tallies.length > 0 && tallies.every((t) => t.totalRuns !== undefined)) {
    const totalRuns = tallies.reduce((n, t) => n + (t.totalRuns ?? 0), 0)
    const passedRuns = tallies.reduce((n, t) => n + (t.passedRuns ?? 0), 0)
    return totalRuns ? Math.round((passedRuns / totalRuns) * 1000) / 10 : 0
  }
  const total = tallies.reduce((n, t) => n + t.total, 0)
  const right = tallies.reduce((n, t) => n + t.everyTime, 0)
  return total ? Math.round((right / total) * 1000) / 10 : 0
}

/** The headline score, 0 to 100: plans and probes weigh half each, scored by per-run pass rate. */
export const score = (m: Pick<ModelResult, "plans" | "probes">) => Math.round(((rate(m.plans) + rate(m.probes)) / 2) * 1000) / 10

/** Fresh tokens a task, input and output, leaving out cache reads. */
export const tokensPerTask = (m: ModelResult) => (m.tokens && m.tasks ? Math.round((m.tokens.input + m.tokens.output + m.tokens.cacheWrite) / m.tasks) : null)

/** What a task costs at list price, in US dollars. */
export function costPerTask(m: ModelResult) {
  if (!m.tokens || !m.tasks || !m.price) return null
  const { input, output, cacheRead, cacheWrite } = m.tokens
  const p = m.price
  const dollars = ((input + cacheWrite) * p.inputPerMTok + output * p.outputPerMTok + cacheRead * (p.cacheReadPerMTok ?? p.inputPerMTok)) / 1e6
  return dollars / m.tasks
}

export function costPerPlan(m: ModelResult) {
  return m.planTokens && m.plans.totalRuns ? costPerTask({ ...m, tokens: m.planTokens, tasks: m.plans.totalRuns }) : null
}
