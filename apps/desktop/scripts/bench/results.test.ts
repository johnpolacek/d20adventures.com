import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { benchModels, benchV1, priceSchema, probeIds } from "@d20/bench"
import { merge, modelResult } from "./results"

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
function fixture(card: Record<string, unknown> = {}, probes: Record<string, unknown> = {}) {
  const dir = mkdtempSync(join(tmpdir(), "bench-results-"))
  for (let r = 1; r <= 3; r++)
    for (const plan of benchV1.plans) {
      mkdirSync(join(dir, `run${r}`, plan), { recursive: true })
      writeFileSync(join(dir, `run${r}`, plan, "summary.json"), JSON.stringify({ plan, ended: "completed", taskMs: [1000 * r, 2000 * r] }))
    }
  writeFileSync(
    join(dir, "scorecard.json"),
    JSON.stringify({ label: "t", suite: "bench-v1", runs: 3, plans: benchV1.plans, everyTime: 6, flaky: 1, alwaysFail: 0, deadContinues: 1, repeats: 0, errors: 0, pcLineHijacks: 2, deadNpcViolations: 0, stageDrops: 3, stamp: stamp(), metered, ...card })
  )
  const ids = probeIds(benchV1)
  const list = ids.map((id, i) => ({ id, passes: i === 0 ? 2 : 3, runs: 3, each: [{ ms: [500, 500] }, { ms: [1500] }, { ms: [2000] }] }))
  writeFileSync(join(dir, "probes.json"), JSON.stringify({ suite: "bench-v1", runs: 3, stamp: stamp(), metered, probes: list, ...probes }))
  return { card: join(dir, "scorecard.json"), probes: join(dir, "probes.json") }
}

test("a model's row tallies plans, probes by group, tasks and tokens", () => {
  const f = fixture()
  const ran = modelResult("claude-haiku", f.card, f.probes)
  const { row } = ran
  assert.equal(ran.sha, sha)
  assert.equal(ran.game, game)
  assert.deepEqual(row.plans, { total: 7, everyTime: 6, flaky: 1, alwaysWrong: 0 })
  assert.deepEqual(row.probes, { total: 40, everyTime: 39, flaky: 1, alwaysWrong: 0 })
  assert.deepEqual(row.probeGroups.Attack, { total: 9, everyTime: 8, flaky: 1, alwaysWrong: 0 })
  assert.equal(row.tasks, 7 * 3 * 2 + 40 * 3)
  assert.deepEqual(row.tokens, { input: 2000, output: 400, cacheRead: 0, cacheWrite: 0 })
  assert.deepEqual(row.schema, { firstTry: 18, total: 20 })
  assert.equal(row.faults.stageDrops, 3)
  const results = merge(undefined, "bench-v1", ran, { ...row, price: null }, false)
  assert.equal(results.sample, false)
  assert.equal(results.release.gitSha, sha)
  assert.equal(results.release.gameVersion, game)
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
