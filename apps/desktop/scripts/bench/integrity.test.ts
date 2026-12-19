import assert from "node:assert/strict"
import { test } from "node:test"
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { tmpdir } from "node:os"
import { planSeed, runStatus } from "@d20/bench"
import { diceStreams, rollD20, setDiceSource } from "@d20/gm-core/utils/game-utils"
import { replaying } from "@d20/gm-core/sheet/dice"
import { hazardKey } from "@d20/gm-core/sheet/hazards-state"
import { reserveCall } from "../../runtime/llm"
import { adjudicatePlaytest, checkExpectWorld } from "../eval-reliability"
import { finished, preserveAttempt } from "./resume"

test("a replay reproduces NPC rolls and damage, isolating extra dice by encounter and command", () => {
  function replay(run: number, extra = false) {
    const source = diceStreams(planSeed("bench-v2", "road-together", run)!)
    try {
      if (extra) {
        source("road", "reply")()
        source("bridge", "continue")()
      }
      setDiceSource(source("bridge", "reply"))
      const dice = replaying()
      return [rollD20(), dice.d20(), dice.roll(6), dice.roll(12)]
    } finally { setDiceSource() }
  }
  assert.deepEqual(replay(1), replay(1, true))
  assert.notDeepEqual(replay(1), replay(2))
})

test("resume keeps scored failures and archives interrupted attempts", t => {
  const root = mkdtempSync(join(tmpdir(), "resume-"))
  t.after(() => rmSync(root, { recursive: true }))
  const jobs = [1, 2].map(run => ({ plan: "example", run }))
  for (const job of jobs) {
    const dir = join(root, "run" + job.run, job.plan)
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, "adventure.sqlite"), "simulated save")
    writeFileSync(join(dir, "summary.json"), JSON.stringify({ ended: job.run === 1 ? "step limit" : "budget cap reached", seed: planSeed("bench-v2", job.plan, job.run), errors: [] }))
  }
  assert.deepEqual(jobs.filter(j => !finished(root, "bench-v2", j, {})), [jobs[1]])
  preserveAttempt(join(root, "run2", "example"))
  const dir = join(root, "run2", "attempts")
  assert.ok(existsSync(join(dir, readdirSync(dir)[0], "summary.json")))
  assert.equal(runStatus({ ended: "completed", errors: ["usage limit"] }), "interrupted")
})

test("in-flight calls take slots before a reply is recorded", t => {
  const dir = mkdtempSync(join(tmpdir(), "cap-"))
  const old = process.env
  process.env = { ...old, D20_EVAL_CAP: "calls=2", D20_EVAL_SPEND: join(dir, "spend") }
  t.after(() => { process.env = old; rmSync(dir, { recursive: true }) })
  reserveCall()
  reserveCall()
  assert.throws(reserveCall, /cap reached/)
})

test("ordinary skill contradictions fail while missing evidence is counted separately", () => {
  const roll = { kind: "roll", check: "Investigation", natural: 5, total: 7, dc: 15, success: true }
  const a = adjudicatePlaytest([{ encounterId: "gate", characters: [], story: [roll, { ...roll, success: undefined }, { ...roll, attack: {} }] }] as never)
  assert.equal(a.checkedOutcomes, 1)
  assert.equal(a.missingEvidence, 1)
  assert.equal(a.rulingFaults[0].kind, "incorrect-check-outcome")
})

test("visits alone cannot pass the gauntlet", () => {
  const ruling = { encounter: "spire", actor: "bard", name: "Too Long For A Fight" }
  const goal = { ruling, defeatOrUnlock: { encounter: "vault", lock: "seal", npc: "lich" } }
  const turns = [{ encounterId: "spire", story: [{ kind: "feature", by: { step: "reply" }, character: "bard", name: ruling.name }] }] as never
  assert.equal(checkExpectWorld({}, goal).length, 2)
  assert.deepEqual(checkExpectWorld({}, goal, turns, { locks: { [hazardKey("vault", "seal")]: "unlocked" } }), [])
})

test("probe checkpoints retain scored answers, skip outages and never cross game versions", async t => {
  const { checkpoint, saveProbe, savedProbe } = await import("./resume")
  const dir = mkdtempSync(join(tmpdir(), "probe-resume-"))
  t.after(() => rmSync(dir, { recursive: true }))
  const path = checkpoint(join(dir, "out"), "example", 1)
  const stamp = { gameVersion: "0123456789ab", gameDirty: false }
  const probe = { id: "example" }
  const run = { id: probe.id, pass: false, faults: ["wrong"], metered: { calls: 1 }, attempts: [{ step: 1, attempt: 0 }], replies: [{}], ms: [10] }
  saveProbe(path, stamp, run)
  assert.deepEqual(savedProbe(path, stamp, probe), run)
  assert.equal(savedProbe(path, { ...stamp, gameVersion: "other" }, probe), undefined)
  assert.equal(savedProbe(path, stamp, { id: "other" }), undefined)
  assert.equal(savedProbe(path, stamp, { ...probe, steps: [{}, {}], paired: true }), undefined)
  assert.deepEqual(savedProbe(path, stamp, { ...probe, steps: [{}, {}] }), run)
  saveProbe(path, stamp, { ...run, replies: [] })
  assert.equal(savedProbe(path, stamp, probe), undefined)
  saveProbe(path, stamp, { ...run, faults: ["budget cap reached"] })
  assert.equal(savedProbe(path, stamp, probe), undefined)
})

test("a paired control still gets its second answer after two malformed replies", async () => {
  const { evaluateProbe } = await import("../check-probe")
  const { schemaLlm } = await import("../../runtime/llm")
  const { loadArraySuite } = await import("../eval-suites")
  const probe = loadArraySuite<import("../check-probe").CheckProbe>("check-probes.json", "bench-v2").find(p => p.id === "charm-spares-only-charmer")!
  const replies = ["{}", "{}", JSON.stringify({ check: "attack", target: "warehouse-thug", weapon: "warhammer" })]
  const result = await evaluateProbe(probe, schemaLlm(async () => replies.shift()!))
  assert.deepEqual(result.faults, ["step 1: invalid response twice"])
  assert.equal(replies.length, 0)
})
