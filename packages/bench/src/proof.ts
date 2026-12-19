// Server-side validation shared by calibration, export and the static site.
import { createHash } from "node:crypto"
import type { Cases, Details, ProbeRun } from "./details"
import type { SentFile } from "./sent"
import { interrupted, planSeed, runPassed, runStatus, suites } from "./suite"

export function proofId(cases: Cases, sent: SentFile, game?: string) {
  if (!game || cases.gameVersion !== game || sent.gameVersion !== game || cases.suite !== sent.suite)
    throw new Error("Cases, prompts and scores must name one game and suite")
  return createHash("sha256").update(JSON.stringify([cases, sent])).digest("hex")
}

export function completeAttempts(run: Pick<ProbeRun, "attempts" | "pass" | "replies" | "faults">, steps: number, paired = false) {
  const attempts = run.attempts
  if (!attempts?.length || attempts.length !== run.replies?.length || run.faults.some(interrupted)) return false
  let step = 0, attempt = -1
  for (const a of attempts) {
    if (a.step === step + 1) {
      step++
      attempt = -1
    }
    if (!step || a.step !== step || a.attempt !== ++attempt || attempt > 1 || step > steps) return false
  }
  return (step === steps || (!run.pass && !paired)) && run.pass === !run.faults.length
}

export function verifyProof(cases: Cases, sent: SentFile, details: Details, game?: string, expected?: string) {
  const suite = suites[cases.suite]
  const digest = proofId(cases, sent, game)
  if (details.gameVersion !== game || details.suite !== cases.suite || expected !== digest || details.proof !== digest)
    throw new Error(`${details.model} has mismatched game or case definitions`)
  for (const p of cases.probes) {
    const runs = details.probes[p.id]
    const steps = Array.isArray(p.check.steps) ? p.check.steps.length : 1
    if (runs.length !== suite.runs || runs.some(r => !completeAttempts(r, steps, p.paired))) throw new Error(`Incomplete attempts for ${p.id}`)
  }
  for (const [id, runs] of Object.entries(details.plans)) {
    const until = cases.plans.find(p => p.id === id)?.until
    const expectedEnd = until ? `reached ${until.id}` : "completed"
    if (runs.length !== suite.runs || runs.some((r, i) =>
      runStatus(r) !== "scored" || !r.rulingFaults || !r.coverage ||
      r.seed !== planSeed(suite.id, id, i + 1) || r.pass !== runPassed(r, expectedEnd, suite.gates)))
      throw new Error(`Incomplete or unseeded plan ${id}`)
  }
}
