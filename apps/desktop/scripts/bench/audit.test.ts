import assert from "node:assert/strict"
import test from "node:test"
import { auditSuiteDetails, formatAuditReport, type ModelDetailsFile } from "./audit"

test("auditSuiteDetails identifies saturated, impossible, flaky, and top separator probes plus plan telemetry", () => {
  const fault = { kind: "invalid-roll-range", turn: 2, encounterId: "square", detail: "Invalid die" }
  const files: ModelDetailsFile[] = [
    {
      suite: "bench-v2",
      model: "model-strong",
      probes: {
        "tactical-sap": [{ pass: true }, { pass: true }, { pass: true }],
        "barbarian-rage-reckless-strike": [{ pass: true }, { pass: true }, { pass: true }],
        "road-river-route": [{ pass: false }, { pass: false }, { pass: false }],
      },
      plans: {
        "kord-clan-pushback": [{ pass: true, stageDrops: 0, rulingFaults: [], pcLineHijacks: 0, deadNpcViolations: [] }],
        "rules-gauntlet": [{ pass: true, stageDrops: 0, rulingFaults: [], pcLineHijacks: 1, deadNpcViolations: [] }],
      },
    },
    {
      suite: "bench-v2",
      model: "model-weak",
      probes: {
        "tactical-sap": [{ pass: true }, { pass: true }, { pass: true }],
        "barbarian-rage-reckless-strike": [{ pass: true }, { pass: false }, { pass: false }],
        "road-river-route": [{ pass: false }, { pass: false }, { pass: false }],
      },
      plans: {
        "kord-clan-pushback": [{ pass: false, stageDrops: 2, rulingFaults: [fault], pcLineHijacks: 0, deadNpcViolations: [], misplaced: ["turn 3 square: in the cart"] }],
        "rules-gauntlet": [{ pass: false, stageDrops: 3, rulingFaults: [fault, fault], pcLineHijacks: 2, deadNpcViolations: ["turn 1"] }],
      },
    },
  ]

  assert.equal(auditSuiteDetails("bench-v2", files).probes.saturated.length, 0)
  files.push({ model: "model-third", suite: "bench-v2", probes: files[0].probes })
  const report = auditSuiteDetails("bench-v2", files)
  assert.equal(report.models.length, 3)
  assert.deepEqual(
    report.probes.saturated.map((p) => p.id),
    ["tactical-sap"]
  )
  assert.deepEqual(
    report.probes.impossible.map((p) => p.id),
    ["road-river-route"]
  )
  assert.deepEqual(
    report.probes.separators.map((p) => p.id),
    ["barbarian-rage-reckless-strike"]
  )
  assert.equal(report.probes.flaky[0]?.id, "barbarian-rage-reckless-strike")
  assert.equal(report.probes.flaky[0]?.flakyModels, 1)
  assert.deepEqual(report.plans.telemetry, {
    stageDrops: 5,
    rulingFaults: 3,
    pcLineHijacks: 3,
    deadNpcViolations: 1,
    misplaced: 1,
  })
  const text = formatAuditReport(report)
  assert.match(text, /Saturated probes \(prune candidates\): tactical-sap/)
  assert.match(text, /0% pass probes \(inspect for bugs\): road-river-route/)
  assert.match(text, /pcLineHijacks=3/)
})

test("a one-run difference stays in the noisy group", () => {
  const files = [0, 1, 2].map((m) => ({
    model: String(m), suite: "bench-v2",
    probes: { "tactical-sap": [{ pass: true }, { pass: m > 0 }, { pass: false }] },
    plans: { "road-together": Array.from({ length: 3 }, () => ({ pass: false })) },
  }))
  const report = auditSuiteDetails("bench-v2", files)
  assert.deepEqual(report.probes.separators, [])
  assert.deepEqual(report.probes.noisy[0].counts, { "0": 1, "1": 2, "2": 2 })
  assert.equal(report.plans.impossible[0].id, "road-together")
})

test("strict panels reject incomplete or single-family selections", async () => {
  const { checkPanel } = await import("./panel")
  assert.throws(() => checkPanel("bench-v2", [], [], "."), /Strict calibration/)
  assert.throws(() => checkPanel("bench-v2", [], ["claude-opus", "claude-haiku", "claude-sonnet"], "."), /Strict calibration/)
})
