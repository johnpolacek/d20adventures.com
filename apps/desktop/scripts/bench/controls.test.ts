import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { benchV2, probeIds } from "@d20/bench"
import { schemaLlm } from "../../runtime/llm"
import { evaluateProbe, type CheckProbe } from "../check-probe"
import { loadArraySuite } from "../eval-suites"

const controls = JSON.parse(readFileSync(new URL("controls.json", import.meta.url), "utf8"))
// A probe cut from the suite keeps its replies here, so the grader is still held to them.
const inSuite = new Set(probeIds(benchV2))
const cases = loadArraySuite<CheckProbe>("check-probes.json", "practice").filter((p) => inSuite.has(p.id) || p.id in controls)
for (const probe of cases) test(`v2 controls / ${probe.id}`, async () => {
  const { passSteps, wrongLast } = controls[probe.id]
  async function replay(steps: unknown[]) {
    let i = 0
    return evaluateProbe(probe, schemaLlm(async () => JSON.stringify(steps[i++])))
  }
  assert.equal(passSteps.length, probe.steps?.length ?? 1)
  assert.deepEqual((await replay(passSteps)).faults, [])
  const wrong = await replay([...passSteps.slice(0, -1), wrongLast])
  assert.equal(wrong.pass, false, "wrong reply got credit")
  if (probe.paired) {
    const failed = await replay([{ check: "dodge" }, ...passSteps.slice(1)])
    assert.equal(failed.pass, false)
    assert.equal((failed.got as { sequence: unknown[] }).sequence.length, 2)
  }
})
