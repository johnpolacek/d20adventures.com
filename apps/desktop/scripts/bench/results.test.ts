import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { planSeed } from "@d20/bench"
import { dirname, join } from "node:path"
import { test } from "node:test"
import { benchModels, benchV1, benchV2, categoryScore, priceSchema, probeIds, score } from "@d20/bench"
import type { TurnRecord } from "@d20/gm-core"
import { checkExpectWorld, repeatsOf, runPassed } from "../eval-reliability"
import { meter, sumMetered } from "../run-stamp"
import { stepsOf, agree, merge, modelDetails, modelResult, probeTaskTimes } from "./results"

const sha = "0123456789abcdef0123456789abcdef01234567"
const game = "0123456789ab"
const stamp = (over: Record<string, unknown> = {}) => ({
  provider: "claude",
  askedModel: "haiku",
  resolvedModel: "claude-haiku-5-5",
  effort: "medium",
  cliVersion: "1.0.0",
  gitSha: sha,
  gitDirty: false,
  gameVersion: game,
  gameDirty: false,
  suite: "bench-v1",
  at: "2026-12-01T23:00:00.000Z",
  ...over,
})
const metered = { calls: 10, reported: 10, tokens: { input: 1000, output: 200, cacheRead: 0, cacheWrite: 0 }, schema: { firstTry: 9, total: 10 }, models: ["claude-haiku-5-5"], efforts: ["medium"] }

// A sweep and probe file as playtest-sweep and check-probe write them: the first plan and probe wrong once.
function fixture(card: Record<string, unknown> = {}, probes: Record<string, unknown> = {}, suite = benchV1) {
  const dir = mkdtempSync(join(tmpdir(), "bench-results-"))
  for (let r = 1; r <= 3; r++)
    for (const plan of suite.plans) {
      mkdirSync(join(dir, `run${r}`, plan), { recursive: true })
      writeFileSync(join(dir, `run${r}`, plan, "summary.json"), JSON.stringify({ plan, seed: planSeed(suite.id, plan, r), ended: "completed", taskMs: [1000 * r, 2000 * r], deadContinues: 1, path: [{ encounter: "broken-silence", rounds: 1 }] }))
      writeFileSync(join(dir, `run${r}`, plan, "log.txt"), ">> start [0.0s, 1 beats]\n\n=== TURN 1 broken-silence\n[narration:intro] A sharp crack breaks the hush. @treeLine\n   (hero 100% health)\n>> continue [3.3s, 0 beats]\n")
    }
  // The first plan fails its first run, as the scorecard's tallies say.
  const planCount = suite.plans.length
  const each = suite.plans.flatMap((plan, i) => [1, 2, 3].map((run) => ({ plan, run, ended: "completed", pass: !(i === 0 && run === 1), minutes: 2, deadNpcViolations: [] })))
  writeFileSync(
    join(dir, "scorecard.json"),
    JSON.stringify({ label: "t", suite: suite.id, runs: 3, plans: suite.plans, everyTime: planCount - 1, flaky: 1, alwaysFail: 0, deadContinues: 1, repeats: 0, errors: 0, pcLineHijacks: 2, deadNpcViolations: 0, stageDrops: 3, stamp: stamp({ suite: suite.id }), metered, each, ...card })
  )
  const ids = probeIds(suite)
  // The first probe is wrong on its second run, and each run keeps its own ruling.
  const list = ids.map((id, i) => ({
    id,
    passes: i === 0 ? 2 : 3,
    runs: 3,
    each: [{ ms: [500, 500] }, { ms: [1500] }, { ms: [2000] }].map((e, r) => ({ ...e, pass: !(i === 0 && r === 1), faults: i === 0 && r === 1 ? ["check none, wanted perception"] : [], ruling: i === 0 && r === 1 ? "no roll" : "Perception DC 10, bonus 3" })),
  }))
  writeFileSync(join(dir, "probes.json"), JSON.stringify({ suite: suite.id, runs: 3, stamp: stamp({ suite: suite.id }), metered, probes: list, ...probes }))
  return { card: join(dir, "scorecard.json"), probes: join(dir, "probes.json") }
}

test("a model's row tallies plans, probes by group, tasks and tokens", () => {
  const f = fixture()
  const ran = modelResult("claude-haiku", f.card, f.probes)
  const { row } = ran
  const planCount = benchV1.plans.length
  const probeCount = probeIds(benchV1).length
  const firstGroup = Object.keys(benchV1.probes)[0]
  const firstGroupCount = benchV1.probes[firstGroup].length
  assert.equal(ran.sha, sha)
  assert.equal(ran.game, game)
  assert.deepEqual(row.plans, { total: planCount, everyTime: planCount - 1, flaky: 1, alwaysWrong: 0, passedRuns: planCount * 3 - 1, totalRuns: planCount * 3 })
  assert.deepEqual(row.probes, { total: probeCount, everyTime: probeCount - 1, flaky: 1, alwaysWrong: 0, passedRuns: probeCount * 3 - 1, totalRuns: probeCount * 3 })
  assert.deepEqual(row.probeGroups[firstGroup], { total: firstGroupCount, everyTime: firstGroupCount - 1, flaky: 1, alwaysWrong: 0, passedRuns: firstGroupCount * 3 - 1, totalRuns: firstGroupCount * 3 })
  assert.equal(row.tasks, planCount * 3 * 2 + probeCount * 3)
  assert.deepEqual(row.tokens, { input: 2000, output: 400, cacheRead: 0, cacheWrite: 0 })
  assert.deepEqual(row.schema, { firstTry: 18, total: 20 })
  assert.equal(row.faults.stageDrops, 3)
  const fullRow = { ...row, price: null }
  // Per-run pass rate: (14/15 + 143/144) / 2 instead of all-or-nothing (4/5 + 47/48) / 2.
  const wantPlanRate = (planCount * 3 - 1) / (planCount * 3)
  const wantProbeRate = (probeCount * 3 - 1) / (probeCount * 3)
  assert.equal(score(fullRow), Math.round(((wantPlanRate + wantProbeRate) / 2) * 1000) / 10)
  assert.equal(categoryScore(fullRow, benchV1.categories[0]), Math.round(wantPlanRate * 1000) / 10)
  const results = merge(undefined, "bench-v1", ran, fullRow, false)
  assert.equal(results.sample, false)
  assert.equal(results.release.gitSha, sha)
  assert.equal(results.release.gameVersion, game)
})

test("a model's details keep every run's ruling and transcript, and tally to its row", () => {
  const f = fixture()
  const { row } = modelResult("claude-haiku", f.card, f.probes)
  const details = modelDetails("claude-haiku", f.card, f.probes)
  const first = probeIds(benchV1)[0]
  assert.deepEqual(details.probes[first].map((r) => [r.pass, r.ruling]), [[true, "Perception DC 10, bonus 3"], [false, "no roll"], [true, "Perception DC 10, bonus 3"]])
  assert.deepEqual(details.probes[first][1].faults, ["check none, wanted perception"])
  assert.equal(details.probes[first][0].ms, 1000)
  const run = details.plans[benchV1.plans[0]][0]
  assert.equal(run.pass, false)
  assert.equal(run.deadContinues, 1)
  assert.deepEqual(run.transcript.map((e) => e.t), ["command", "turn", "beat", "health", "command"])
  assert.doesNotThrow(() => agree(row, details))
  // Runs from before figures out of place were counted leave the count out. Counted ones show and change no grade.
  assert.deepEqual([row.faults.misplaced, run.misplaced], [undefined, undefined])
  const each = benchV1.plans.flatMap((plan) => [1, 2, 3].map((r) => ({ plan, run: r, ended: "completed", pass: true, minutes: 2, misplaced: ["turn 1 broken-silence: in the river"] })))
  const placed = fixture({ misplaced: each.length, each })
  const counted = modelResult("claude-haiku", placed.card, placed.probes).row
  assert.equal(counted.faults.misplaced, each.length)
  assert.equal(counted.plans.everyTime, benchV1.plans.length)
  assert.deepEqual(modelDetails("claude-haiku", placed.card, placed.probes).plans[benchV1.plans[0]][0].misplaced, ["turn 1 broken-silence: in the river"])
  // Runs that tally otherwise than the row are not its proof.
  assert.throws(() => agree({ ...row, probes: { ...row.probes, everyTime: row.probes.total, flaky: 0, passedRuns: row.probes.totalRuns } }, details))
})

test("a probe file from before each run kept its ruling shows the one it has", () => {
  const ids = probeIds(benchV1)
  const old = ids.map((id, i) => ({
    id,
    passes: i === 0 ? 2 : 3,
    runs: 3,
    got: i === 0 ? null : { rollType: "Perception", difficulty: 10, modifier: 3, mode: "normal" },
    bonus: "none",
    each: [{ ms: [500] }, { ms: [1500] }, { ms: [2000] }].map((e, r) => ({ ...e, pass: !(i === 0 && r === 1), faults: [] })),
  }))
  const f = fixture({}, { probes: old })
  const details = modelDetails("claude-haiku", f.card, f.probes)
  // The ruling kept is the first wrong run's, or the first run's where none was wrong.
  assert.deepEqual(details.probes[ids[0]].map((r) => r.ruling), [null, "no roll", null])
  assert.deepEqual(details.probes[ids[1]].map((r) => r.ruling), ["Perception DC 10, bonus 3", null, null])
})

test("refuses what it cannot publish", () => {
  const refused = (card: Record<string, unknown>, probes: Record<string, unknown> = {}, model = "claude-haiku") =>
    assert.throws(() => {
      const f = fixture(card, probes)
      modelResult(model, f.card, f.probes)
    })
  refused({ stamp: undefined })
  refused({ suite: "practice" })
  refused({ stamp: stamp({ effort: "high" }) })
  refused({ stamp: stamp({ gitDirty: true, gameDirty: true }) })
  refused({ stamp: { ...stamp(), mixed: ["gameVersion"] } })
  refused({ stamp: stamp({ askedModel: "opus" }) })
  // The alias "haiku" has moved to a newer model, or the run never said which one answered.
  refused({ stamp: stamp({ resolvedModel: "claude-haiku-9" }) })
  refused({}, { stamp: stamp({ resolvedModel: "claude-haiku-9" }) })
  refused({ stamp: stamp({ resolvedModel: undefined }) })
  refused({ runs: 1 })
  refused({}, { stamp: stamp({ gameVersion: "fedcba987654" }) })
  refused({}, { blind: true, probes: undefined })
  refused({}, {}, "claude-opus")
})

test("tokens are none when any call went unreported", () => {
  const f = fixture({ metered: { ...metered, reported: 9 } })
  assert.equal(modelResult("claude-haiku", f.card, f.probes).row.tokens, null)
})

test("a release takes rows from one game version, on any commit", () => {
  const f = fixture()
  const { row } = modelResult("claude-haiku", f.card, f.probes)
  const results = merge(undefined, "bench-v1", { game, sha }, { ...row, price: null }, false)
  const other = "fedcba9876543210fedcba9876543210fedcba98"
  // Another commit with the same game joins the release.
  assert.deepEqual(merge(results, "bench-v1", { game, sha: other }, { ...row, id: "claude-sonnet", price: null }, false).models.map((m) => m.id), ["claude-sonnet", "claude-haiku"])
  // Another game does not, and its stamps cannot start a release named for this one.
  assert.throws(() => merge(results, "bench-v1", { game: "fedcba987654", sha }, { ...row, price: null }, false))
  assert.throws(() => merge(results, "bench-v1", { game: "fedcba987654", sha }, { ...row, price: null }, true))
  // Uncommitted changes outside the game leave a run clean.
  const elsewhere = { ...row, stamps: row.stamps.map((s) => ({ ...s, gitDirty: true, gameDirty: false })), price: null }
  assert.doesNotThrow(() => merge(undefined, "bench-v1", { game, sha }, elsewhere, false))
})

test("every bench model has a valid price file", () => {
  for (const model of benchModels) {
    const raw = JSON.parse(readFileSync(new URL(`./prices/${model.id}.json`, import.meta.url), "utf8"))
    priceSchema.parse(raw)
  }
})

test("repeatsOf ignores short-line word overlap while catching verbatim and paraphrase repeats", () => {
  const turn = (order: number, speaker: string, text: string) =>
    ({ order, story: [{ kind: "line", speaker, text }] }) as unknown as TurnRecord
  // A short line like "Will you go?" has only 1 four-letter word ("will") and must not false-match an earlier line containing "will".
  assert.deepEqual(
    repeatsOf([
      turn(5, "wollandora", "Walk, Thalbern. My arts will not knit flesh."),
      turn(7, "wollandora", "Will you go?"),
    ]),
    []
  )
  // Verbatim >= 20 chars still flags.
  assert.equal(
    repeatsOf([
      turn(6, "wollandora", "You look like you've seen better nights, ranger."),
      turn(7, "wollandora", "You look like you've seen better nights, ranger."),
    ]).length,
    1
  )
  // Paraphrase where both lines have >= 5 four-letter words still flags.
  assert.equal(
    repeatsOf([
      turn(2, "garlan", "You at the front. Name and business, and three marks."),
      turn(3, "garlan", "You over there. Name and business, and three marks."),
    ]).length,
    1
  )
})

test("modelDetails preserves off-floor stoppedBy rulings as answer.ruling", () => {
  const ids = probeIds(benchV1)
  const list = ids.map((id, i) => ({
    id,
    passes: i === 0 ? 2 : 3,
    runs: 3,
    each: [
      { ms: [500], pass: true, faults: [], ruling: "no roll, Not Their Spell", got: null, bonus: "none", stoppedBy: "Not Their Spell" },
      { ms: [600], pass: i !== 0, faults: i === 0 ? ["ruling none, wanted Not Their Spell"] : [], ruling: "no roll", got: null, bonus: "none", stoppedBy: i === 0 ? null : "Not Their Spell" },
      { ms: [700], pass: true, faults: [], ruling: "no roll, Not Their Spell", got: null, bonus: "none", stoppedBy: "Not Their Spell" },
    ],
  }))
  const f = fixture({}, { probes: list })
  const details = modelDetails("claude-haiku", f.card, f.probes)
  assert.deepEqual(details.probes[ids[0]][0].answer, { bonus: "none", ruling: "Not Their Spell" })
  assert.deepEqual(details.probes[ids[0]][1].answer, { bonus: "none", ruling: null })
})

test("runPassed enforces bench-v2 stageDrops gate without changing bench-v1", () => {
  const base = { ended: "completed", path: [{ encounter: "a" }], errors: [], repeats: [], deadNpcViolations: [], worldFaults: [], deadContinues: 0, stageDrops: 1 }
  assert.equal(runPassed(base, "completed", benchV1.gates), true)
  assert.equal(runPassed(base, "completed", benchV2.gates), false)
  assert.equal(runPassed({ ...base, stageDrops: 0 }, "completed", benchV2.gates), true)
})

test("a sequence retries one task, then records a separate task", () => {
  const attempts = [{ step: 1, attempt: 0 }, { step: 1, attempt: 1 }, { step: 2, attempt: 0 }]
  assert.deepEqual(probeTaskTimes({ attempts, ms: [400, 200, 700] }), [600, 700])
  assert.deepEqual(probeTaskTimes({ ms: [400, 200] }), [600])
})

test("reaching the end cannot substitute for visiting the requested branch", () => {
  const want = { visited: ["the-disturbance"] }
  assert.equal(checkExpectWorld({}, want, [{ encounterId: "the-fake" }]).length, 1)
  assert.deepEqual(checkExpectWorld({}, want, [{ encounterId: "the-disturbance" }]), [])
})

test("v2 exports proof and rejects mixed, incomplete or interrupted runs", () => {
  const f = fixture({}, {}, benchV2)
  const card = JSON.parse(readFileSync(f.card, "utf8"))
  const probes = JSON.parse(readFileSync(f.probes, "utf8"))
  const fault = { kind: "invalid-roll-range", turn: 4, encounterId: "square", detail: "Rolled 25" }
  for (const e of card.each) e.adjudication = { checkedTurns: 5, rulingFaults: e.pass ? [] : [fault] }
  for (const p of probes.probes) for (const e of p.each) {
    if (stepsOf(p.id) > 1) e.ms = Array(stepsOf(p.id)).fill(500)
    e.attempts = e.ms.map((_: number, i: number) => stepsOf(p.id) > 1 ? { step: i + 1, attempt: 0 } : { step: 1, attempt: i })
    e.replies = e.ms.map(() => ({}))
  }
  const readRow = () => {
    writeFileSync(f.card, JSON.stringify(card))
    writeFileSync(f.probes, JSON.stringify(probes))
    return modelResult("claude-haiku", f.card, f.probes).row
  }
  const row = readRow()
  assert.equal(row.faults.rulingFaults, 1)
  const details = modelDetails(row.id, f.card, f.probes)
  agree(row, details)
  assert.deepEqual(details.plans[benchV2.plans[0]][0].rulingFaults, [fault])
  assert.deepEqual(details.probes[probes.probes[0].id][0].attempts, probes.probes[0].each[0].attempts)
  const summary = join(dirname(f.card), "run1", benchV2.plans[0], "summary.json")
  const original = readFileSync(summary, "utf8")
  writeFileSync(summary, JSON.stringify({ ...JSON.parse(original), ended: "budget cap reached", errors: [] }))
  assert.throws(readRow, /interrupted/)
  writeFileSync(summary, original)
  const seq = probes.probes.find((p: { id: string }) => stepsOf(p.id) > 1).each[0]
  const kept = structuredClone(seq)
  for (const list of [seq.ms, seq.attempts, seq.replies]) list.pop()
  assert.throws(readRow, /incomplete attempts/)
  Object.assign(seq, kept)
  probes.stamp.resolvedModel = "another"
  assert.throws(readRow, /resolved model/)
  probes.stamp.resolvedModel = card.stamp.resolvedModel
  probes.probes[0].each[0].faults = ["eval cap reached"]
  assert.throws(readRow, /budget/)
  probes.probes[0].each.pop()
  assert.throws(readRow, /incomplete/)
  card.each[0] = card.each[1]
  assert.throws(readRow, /duplicate plan/)
})

test("each schema outcome counts once and retry totals survive a sweep", () => {
  const a = meter()
  a.onSchema(true)
  a.onSchema(false, "recovered")
  const b = meter()
  b.onSchema(false, "exhausted")
  assert.deepEqual(a.report().schema, { firstTry: 1, total: 2, recovered: 1, exhausted: 0 })
  assert.deepEqual(sumMetered([a.report(), b.report()]).schema, { firstTry: 1, total: 3, recovered: 1, exhausted: 1 })
})
