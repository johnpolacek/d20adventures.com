import assert from "node:assert/strict"
import { test } from "node:test"
import { adventureSensitivity, type Cases } from "../src/details"
import { completeAttempts, proofId } from "../src/proof"
import type { SentFile } from "../src/sent"

test("omitting an adventure drops every linked plan and its probes and reweights each half", () => {
  const adventure = (id: string) => ({ id, title: id })
  const cases = {
    plans: [
      { id: "chain", adventures: [adventure("a"), adventure("b")] },
      { id: "solo", adventures: [adventure("b")] },
    ],
    probes: [{ id: "first", adventure: adventure("a") }, { id: "second", adventure: adventure("b") }],
  } as Pick<Cases, "plans" | "probes">
  const pass = [{ pass: true }]
  const fail = [{ pass: false }]
  const row = { model: "one", plans: { chain: fail, solo: pass }, probes: { first: fail, second: fail } }
  const other = { ...row, model: "two", probes: { first: fail, second: pass } }
  const [a, b] = adventureSensitivity([row, other], cases)
  assert.deepEqual(a.omissions, [{ adventure: "a", score: 50, rank: 2 }])
  assert.equal(b.best, 1)
  assert.equal(b.omissions[0].score, 100)
})

test("the proof changes with the cases or prompt and rejects a different game", () => {
  const base = { suite: "bench-v2", gameVersion: "abc" }
  const cases = base as Cases
  const sent = { ...base, system: "first" } as SentFile
  const digest = proofId(cases, sent, "abc")
  assert.notEqual(digest, proofId({ ...cases, names: { bob: "Bob" } }, sent, "abc"))
  assert.notEqual(digest, proofId(cases, { ...sent, system: "other" }, "abc"))
  assert.throws(() => proofId(cases, sent, "xyz"), /one game/)
})

test("a retry cannot stand in for a second step", () => {
  const run = { pass: true, attempts: [{ step: 1, attempt: 0 }, { step: 1, attempt: 1 }], replies: [{}, {}], faults: [] }
  assert.equal(completeAttempts(run, 2), false)
  const failed = { ...run, pass: false, faults: ["step 1 failed"] }
  assert.equal(completeAttempts(failed, 2), true)
  assert.equal(completeAttempts(failed, 2, true), false)
  assert.equal(completeAttempts({ ...run, attempts: [{ step: 1, attempt: 0 }, { step: 2, attempt: 1 }] }, 2), false)
})
