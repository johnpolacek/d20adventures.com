import { z } from "zod"
import { benchModels } from "./models"
import type { Tally } from "./results"
import { probeIds, suites } from "./suite"

// The proof behind a score: what each test asks, and what every run of it did. The site builds a page for each model,
// test, playthrough and run from these (plans/bench.md, "Detail views").
// - cases.json: a suite's tests as the GM meets them, written by apps/desktop/scripts/bench/cases.ts from the probes,
//   the plans and the compiled adventures.
// - details/<model id>.json: one model's runs, written by the results script beside its row. Raw runs live under
//   .logs, which git ignores, so whatever a page shows is copied here.

const named = z.object({ id: z.string(), title: z.string() })

/** A check probe, in words: the scene the GM is given, what the player does, and the ruling that is right. */
export const probeCaseSchema = z.object({
  id: z.string(),
  group: z.string(),
  adventure: named,
  encounter: named,
  /** The hero who acts, by name. */
  hero: z.string(),
  /** An NPC who acts in the hero's place, by name. */
  actor: z.string().optional(),
  /** The encounter's opening, as the GM reads it. */
  scene: z.array(z.string()),
  /** What has just happened, where the test says. */
  narrative: z.string().optional(),
  /** The encounter's notes for the GM. */
  notes: z.string().optional(),
  /** What the test sets before the action: allies, conditions, spent slots, where people stand. */
  setup: z.array(z.string()),
  action: z.string(),
  /** Everything the ruling is graded on, in parts a page can set apart. */
  ruling: z.object({
    /** What the action may be ruled as, each a name: "Persuasion", "No Roll". A run is right on any one of them. */
    as: z.array(z.string()).min(1),
    /** The mark the ruling wears: no roll at all, an attack, a spell, a class feature, or a check. */
    kind: z.enum(["none", "attack", "spell", "feature", "check"]),
    /** The target numbers the test takes. */
    dcs: z.array(z.number()).optional(),
    /** How the d20 is rolled, where the test says. */
    mode: z.enum(["advantage", "disadvantage", "normal"]).optional(),
    /** Everything else the ruling must hold, each a name and what it must be. */
    also: z.array(z.object({ label: z.string(), value: z.string() })),
  }),
  /** The probe's grading fields as check-probes.json gives them, for a page that shows what the code checks. */
  check: z.record(z.string(), z.unknown()),
})

const spoken = z.object({ who: z.string(), text: z.string() })

/** A playtest plan, in words: who plays, the dice they will roll, and what each scripted hero does in each encounter. */
export const planCaseSchema = z.object({
  id: z.string(),
  /** The adventure, and any the plan goes on to. */
  adventures: z.array(named).min(1),
  party: z.array(z.object({ id: z.string(), name: z.string(), ai: z.boolean() })).min(1),
  /** The d20 results the scripted heroes roll, in order. */
  rolls: z.array(z.number()),
  script: z.array(z.object({ encounter: named, lines: z.array(spoken) })),
  /** What a hero does once their lines for an encounter run out. */
  fallback: z.array(spoken),
  /** The encounter the run stops at, where it does not play to the adventure's end. */
  until: named.optional(),
  /** End-of-run world-state checks declared by the plan (NPC attitudes, faction standings, flags, recorded deaths). */
  worldChecks: z.array(z.string()).optional(),
})

export const casesSchema = z
  .object({
    format: z.literal(1),
    suite: z.string(),
    /** Every hero and NPC of the suite's adventures, id to name, for a transcript's speakers. */
    names: z.record(z.string(), z.string()),
    /** Every encounter of the suite's adventures, id to title. */
    encounters: z.record(z.string(), z.string()),
    probes: z.array(probeCaseSchema),
    plans: z.array(planCaseSchema),
  })
  .superRefine((c, ctx) => {
    const suite = suites[c.suite]
    if (!suite) return ctx.addIssue({ code: "custom", path: ["suite"], message: `unknown suite ${c.suite}` })
    const same = (a: string[], b: string[]) => a.length === b.length && a.every((id, i) => id === b[i])
    if (!same(c.plans.map((p) => p.id), suite.plans)) ctx.addIssue({ code: "custom", path: ["plans"], message: `not ${suite.id}'s plans, in its order` })
    if (!same(c.probes.map((p) => p.id), probeIds(suite))) ctx.addIssue({ code: "custom", path: ["probes"], message: `not ${suite.id}'s probes, in its order` })
  })

/** One run of a check probe. `ruling` is null for a run made before the harness kept each run's own. */
export const probeRunSchema = z.object({
  pass: z.boolean(),
  faults: z.array(z.string()),
  ruling: z.string().nullable(),
  /** The structured ruling the engine read from the model, with its Bonus Action and any move. Null where none was kept. */
  answer: z.record(z.string(), z.unknown()).nullable().optional(),
  /** What the model sent back, as JSON where it parsed: one reply, or two where the first failed the schema. */
  replies: z.array(z.unknown()).min(1).optional(),
  ms: z.number().nonnegative(),
})

/**
 * A playthrough, line by line, as playtest.ts logs it.
 * - turn: a new round, in an encounter.
 * - chapter: the story goes on to the plan's next adventure.
 * - command: what a player sent the GM, how long the GM took, and how many story beats came back. None is a dead turn.
 * - ask: the roll the GM asked of a hero.
 * - beat: a piece of the story. `who` is who acts or speaks.
 * - health: each hero's health, where it changed.
 * - note: anything else the log holds.
 */
export const transcriptEntrySchema = z.discriminatedUnion("t", [
  z.object({ t: z.literal("turn"), n: z.number(), encounter: z.string() }),
  z.object({ t: z.literal("chapter"), adventure: z.string() }),
  z.object({
    t: z.literal("command"),
    kind: z.string(),
    who: z.string().optional(),
    text: z.string().optional(),
    /** The d20 a scripted roll came up, and the second die under Advantage or Disadvantage. */
    d20: z.string().optional(),
    seconds: z.number().nonnegative(),
    beats: z.number().int().nonnegative().optional(),
    failed: z.string().optional(),
  }),
  z.object({ t: z.literal("ask"), who: z.string(), text: z.string() }),
  z.object({ t: z.literal("beat"), kind: z.string(), who: z.string().optional(), text: z.string() }),
  z.object({ t: z.literal("health"), of: z.array(z.object({ who: z.string(), percent: z.number().nullable(), levelDue: z.number().optional() })) }),
  z.object({ t: z.literal("note"), text: z.string() }),
])

/** One run of a playtest plan: how it was graded, every fault the code checks found, and its transcript. */
export const planRunSchema = z.object({
  pass: z.boolean(),
  ended: z.string(),
  minutes: z.number().nonnegative(),
  path: z.array(z.object({ encounter: z.string(), rounds: z.number() })),
  /** Commands that brought back no story. */
  deadContinues: z.number().int().nonnegative(),
  repeats: z.array(z.object({ speaker: z.string(), text: z.string(), turns: z.array(z.number()) })),
  errors: z.array(z.string()),
  deadNpcViolations: z.array(z.string()),
  worldFaults: z.array(z.string()),
  pcLineHijacks: z.number().int().nonnegative(),
  stageDrops: z.number().int().nonnegative(),
  /** What the game ruled out of a hero's move: a spell they do not know, an attack out of reach. */
  rulings: z.array(z.object({ turn: z.number(), who: z.string(), name: z.string(), text: z.string() })),
  transcript: z.array(transcriptEntrySchema),
})

export const detailsSchema = z
  .object({
    format: z.literal(1),
    suite: z.string(),
    /** An id from benchModels. */
    model: z.string(),
    probes: z.record(z.string(), z.array(probeRunSchema).min(1)),
    plans: z.record(z.string(), z.array(planRunSchema).min(1)),
  })
  .superRefine((d, ctx) => {
    const suite = suites[d.suite]
    if (!suite) return ctx.addIssue({ code: "custom", path: ["suite"], message: `unknown suite ${d.suite}` })
    if (!benchModels.some((b) => b.id === d.model)) ctx.addIssue({ code: "custom", path: ["model"], message: `unknown model ${d.model}` })
    const whole = (have: string[], want: string[]) => have.length === want.length && want.every((id) => have.includes(id))
    if (!whole(Object.keys(d.plans), suite.plans)) ctx.addIssue({ code: "custom", path: ["plans"], message: `not ${suite.id}'s plans` })
    if (!whole(Object.keys(d.probes), probeIds(suite))) ctx.addIssue({ code: "custom", path: ["probes"], message: `not ${suite.id}'s probes` })
  })

export type ProbeCase = z.infer<typeof probeCaseSchema>
export type PlanCase = z.infer<typeof planCaseSchema>
export type Cases = z.infer<typeof casesSchema>
export type ProbeRun = z.infer<typeof probeRunSchema>
export type PlanRun = z.infer<typeof planRunSchema>
export type TranscriptEntry = z.infer<typeof transcriptEntrySchema>
export type Details = z.infer<typeof detailsSchema>

/** Cases by how their runs went, as a model's row tallies them. The site checks a row's tallies against its details. */
export function tallyOfRuns(cases: { pass: boolean }[][]): Tally {
  const everyTime = cases.filter((runs) => runs.every((r) => r.pass)).length
  const alwaysWrong = cases.filter((runs) => runs.every((r) => !r.pass)).length
  const totalRuns = cases.reduce((n, runs) => n + runs.length, 0)
  const passedRuns = cases.reduce((n, runs) => n + runs.filter((r) => r.pass).length, 0)
  return { total: cases.length, everyTime, flaky: cases.length - everyTime - alwaysWrong, alwaysWrong, passedRuns, totalRuns }
}
