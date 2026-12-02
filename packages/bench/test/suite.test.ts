import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { benchModels, probeIds, suites } from "../src/index"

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
