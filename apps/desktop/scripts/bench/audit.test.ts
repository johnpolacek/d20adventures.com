import assert from "node:assert/strict"
import test from "node:test"
import { auditSuiteDetails, formatAuditReport, type ModelDetailsFile } from "./audit"

test("auditSuiteDetails identifies saturated, impossible, flaky, and top separator probes plus plan telemetry", () => {
  const files: ModelDetailsFile[] = [
    {
      suite: "bench-v2",
      model: "model-strong",
      probes: {
        "tactical-sap": [{ pass: true }, { pass: true }, { pass: true }],
        "barbarian-rage-reckless-strike": [{ pass: true }, { pass: true }, { pass: true }],
        "narrate-miss-no-fake-hit": [{ pass: false }, { pass: false }, { pass: false }],
      },
      plans: {
        "kord-pushback": [{ pass: true, stageDrops: 0, rulingFaults: 0, pcLineHijacks: 0, deadNpcViolations: 0 }],
        "rules-gauntlet": [{ pass: true, stageDrops: 0, rulingFaults: 0, pcLineHijacks: 1, deadNpcViolations: 0 }],
      },
    },
    {
      suite: "bench-v2",
      model: "model-weak",
      probes: {
        "tactical-sap": [{ pass: true }, { pass: true }, { pass: true }],
        "barbarian-rage-reckless-strike": [{ pass: true }, { pass: false }, { pass: false }],
        "narrate-miss-no-fake-hit": [{ pass: false }, { pass: false }, { pass: false }],
      },
      plans: {
        "kord-pushback": [{ pass: false, stageDrops: 2, rulingFaults: 1, pcLineHijacks: 0, deadNpcViolations: 0 }],
        "rules-gauntlet": [{ pass: false, stageDrops: 3, rulingFaults: 2, pcLineHijacks: 2, deadNpcViolations: 1 }],
      },
    },
  ]

  const report = auditSuiteDetails("bench-v2", files)
  assert.equal(report.models.length, 2)
  assert.deepEqual(
    report.probes.saturated.map((p) => p.id),
    ["tactical-sap"]
  )
  assert.deepEqual(
    report.probes.impossible.map((p) => p.id),
    ["narrate-miss-no-fake-hit"]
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
  })
  const text = formatAuditReport(report)
  assert.match(text, /Saturated probes \(prune candidates\): tactical-sap/)
  assert.match(text, /0% pass probes \(inspect for bugs\): narrate-miss-no-fake-hit/)
  assert.match(text, /pcLineHijacks=3/)
})
