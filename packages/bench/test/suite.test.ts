import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { benchModels, casesSchema, detailsSchema, probeIds, resultsSchema, suites, tallyOfRuns, wrongModel } from "../src/index"

// Each suite names only plans and probes that exist, each once, so a renamed case fails here rather than on a run.
const read = (file: string) => JSON.parse(readFileSync(new URL(`../../../apps/desktop/scripts/${file}`, import.meta.url), "utf8"))
const plans = new Set(Object.keys(read("playtest-plans.json")))
const probes = new Set((read("check-probes.json") as { id: string }[]).map((p) => p.id))

for (const suite of Object.values(suites)) {
  test(`${suite.id} names plans and probes that exist, once each`, () => {
    assert.deepEqual(suite.plans.filter((id) => !plans.has(id)), [])
    assert.deepEqual(probeIds(suite).filter((id) => !probes.has(id)), [])
    assert.equal(new Set(suite.plans).size, suite.plans.length)
    assert.equal(new Set(probeIds(suite)).size, probeIds(suite).length)
  })

  test(`${suite.id} puts each probe group in exactly one category`, () => {
    const placed = suite.categories.flatMap((c) => c.groups ?? []).sort()
    assert.deepEqual(placed, Object.keys(suite.probes).sort())
  })
}

test("bench models have unique ids", () => {
  assert.equal(new Set(benchModels.map((m) => m.id)).size, benchModels.length)
})

test("a run counts for a model only when that version answered it", () => {
  const opus = { model: "claude-opus-5-5", alias: "opus" }
  assert.equal(wrongModel(opus, { askedModel: "opus", resolvedModel: "claude-opus-5-5" }), undefined)
  assert.equal(wrongModel(opus, { askedModel: "claude-opus-5-5" }), undefined)
  assert.match(wrongModel(opus, { askedModel: "opus", resolvedModel: "claude-opus-5-6" })!, /ran on resolved model claude-opus-5-6/)
  assert.match(wrongModel(opus, { askedModel: "opus" })!, /no resolved model/)
  assert.match(wrongModel(opus, { askedModel: "sonnet", resolvedModel: "claude-opus-5-5" })!, /asked for model sonnet/)
  assert.match(wrongModel({ model: "grok-4.7" }, {})!, /asked for model the default/)
})

test("each published row ran on the version its name gives", () => {
  const raw = JSON.parse(readFileSync(new URL("../../../apps/bench/data/results.json", import.meta.url), "utf8"))
  for (const row of resultsSchema.parse(raw).models) for (const stamp of row.stamps) assert.equal(wrongModel(benchModels.find((m) => m.id === row.id)!, stamp), undefined, row.id)
})

test("sample results.json parses with fault telemetry fields", () => {
  const raw = JSON.parse(readFileSync(new URL("../../../apps/bench/data/results.json", import.meta.url), "utf8"))
  const parsed = resultsSchema.parse(raw)
  for (const m of parsed.models) {
    assert.equal(typeof m.faults.pcLineHijacks, "number")
    assert.equal(typeof m.faults.deadNpcViolations, "number")
    assert.equal(typeof m.faults.stageDrops, "number")
  }
})

test("the site's cases and each model's details parse, and details tally to their rows", () => {
  const data = new URL("../../../apps/bench/data/", import.meta.url)
  const results = resultsSchema.parse(JSON.parse(readFileSync(new URL("results.json", data), "utf8")))
  const cases = casesSchema.parse(JSON.parse(readFileSync(new URL("cases.json", data), "utf8")))
  assert.equal(cases.suite, results.suite)
  if (results.sample) return
  for (const row of results.models) {
    const details = detailsSchema.parse(JSON.parse(readFileSync(new URL(`details/${row.id}.json`, data), "utf8")))
    assert.equal(details.model, row.id)
    assert.deepEqual(tallyOfRuns(Object.values(details.plans)), row.plans)
    assert.deepEqual(tallyOfRuns(Object.values(details.probes)), row.probes)
  }
})
