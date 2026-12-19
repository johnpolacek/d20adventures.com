import assert from "node:assert/strict"
import { test } from "node:test"
import { benchV1, benchV2, checkOf, markedAnswer, pairedGap, planFailures, planSensitivity, replyLabel } from "../src/index"

test("a stage drop and a ruling fault are explained even at the correct ending", () => {
  const run = { ended: "completed", stageDrops: 1, rulingFaults: [{}] }
  assert.deepEqual(planFailures(run, "completed", benchV2.gates), ["1 dropped stage direction", "1 ruling fault"])
  assert.deepEqual(planFailures(run, "completed", benchV1.gates), [])
})

test("a world miss is explained once and other ruling faults still count", () => {
  const miss = { kind: "world-fault", detail: "missed the square" }
  const run = { ended: "completed", worldFaults: [miss.detail], rulingFaults: [miss] }
  const explain = (rulingFaults: unknown[]) => planFailures({ ...run, rulingFaults }, "completed", benchV2.gates)
  assert.deepEqual(explain([miss]), ["1 missed world or path check"])
  assert.deepEqual(explain([miss, { kind: "roll" }]), ["1 missed world or path check", "1 ruling fault"])
  assert.deepEqual(explain([{ ...miss, detail: "missing flag" }]), ["1 missed world or path check", "1 ruling fault"])
  assert.deepEqual(planFailures({ ...run, worldFaults: [] }, "completed", benchV2.gates), ["1 ruling fault"])
})

test("rank sensitivity omits the same complete plan and shares ties", () => {
  const panel = ["a", "b"].map((model) => ({
    model,
    probes: { test: [{ pass: true }] },
    plans: { first: [{ pass: model === "a" }, { pass: model === "a" }], second: [{ pass: true }, { pass: true }] },
  }))
  const [a, b] = planSensitivity(panel)
  assert.deepEqual(pairedGap(panel[0], panel[1]), { low: 0, high: 50 })
  assert.deepEqual(pairedGap(panel[1], panel[1]), { low: 0, high: 0 })
  assert.deepEqual([a.low, a.high, a.best, a.worst], [100, 100, 1, 1])
  assert.deepEqual([b.low, b.high, b.best, b.worst], [50, 100, 1, 2])
})

test("two steps are not a schema retry and old replies are neutral", () => {
  const run = { attempts: [{ step: 1, attempt: 0 }, { step: 2, attempt: 0 }, { step: 2, attempt: 1 }] }
  assert.equal(replyLabel(run, 0), "Raw Model JSON · Step 1")
  assert.equal(replyLabel(run, 1), "Raw Model JSON · Step 2")
  assert.equal(replyLabel(run, 2), "Raw Model JSON · Step 2 · Schema retry 1")
  assert.equal(replyLabel({ replies: [{}, {}] }, 1), "Raw Model JSON · Reply 2")
})

test("failed movement checks appear in the assertions and cannot look all green", () => {
  const check = checkOf({ id: "sample", checks: ["attack"], offHand: "none", movedAfter: { any: true } })
  assert.deepEqual(check, { checks: ["attack"], offHand: "none", movedAfter: { any: true } })
  const result = markedAnswer(check, { rollType: "attack" }, ["no post-action move, wanted move-attack-move"])
  assert.equal(result.lines.some((l) => l.mark === "right"), false)
})
