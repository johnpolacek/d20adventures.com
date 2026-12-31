import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { test } from "node:test"
import { validateEvalSuites } from "../scripts/eval-check"
import { formatForecast, gradeForecast, parseExpectations, parseTokenBudget, readMetric } from "../scripts/eval-forecast"
import { checkExpectWorld, deadNpcViolationsOf, runPassed } from "../scripts/eval-reliability"
import { loadArraySuite, loadRecordSuite, parseSuite } from "../scripts/eval-suites"
import { checkBudget, readSessionLedger, recordSessionSpend, trueSpend } from "../scripts/usage-gate"

test("parseTokenBudget parses plain numbers and k/m suffixes", () => {
  assert.equal(parseTokenBudget("250000"), 250000)
  assert.equal(parseTokenBudget("500k"), 500_000)
  assert.equal(parseTokenBudget("1.5m"), 1_500_000)
  assert.equal(parseTokenBudget("2M"), 2_000_000)
  assert.throws(() => parseTokenBudget("abc"))
  assert.throws(() => parseTokenBudget("500g"))
})

test("parseExpectations and gradeForecast evaluate absolute and baseline-relative predictions", () => {
  const baseline = {
    deadContinues: 9,
    repeats: 2,
    minutes: 12.5,
    ended: { completed: 2 },
    calls: { continue: { n: 20, avgMs: 6000, maxMs: 9000 } },
  }
  const actual = {
    deadContinues: 5,
    repeats: 0,
    minutes: 10.2,
    ended: { completed: 2 },
    calls: { continue: { n: 18, avgMs: 5200, maxMs: 7500 } },
  }

  assert.equal(readMetric(actual, "calls.continue.avgMs"), 5200)
  assert.equal(readMetric(actual, "ended.completed"), 2)
  assert.equal(readMetric(actual, "missing.path"), undefined)

  const expectations = parseExpectations([
    "deadContinues<=5,repeats==0",
    "deadContinues<=baseline-3",
    "calls.continue.avgMs<=baseline*0.9",
    "minutes<baseline",
    "calls.continue.avgMs<4000",
  ])
  const grades = gradeForecast(actual, expectations, baseline)
  assert.deepEqual(
    grades.map((g) => g.status),
    ["hit", "hit", "hit", "hit", "hit", "miss"]
  )
  assert.equal(grades[2].expected, 6)
  assert.equal(grades[3].expected, 5400)

  const formatted = formatForecast("trim round-end prompt", grades)
  assert.match(formatted[0], /hypothesis: trim round-end prompt/)
  assert.match(formatted.at(-1)!, /forecast summary: 5 of 6 hit/)
})

test("gradeForecast marks baseline comparisons unknown when no baseline is provided", () => {
  const expectations = parseExpectations(["deadContinues<baseline"])
  const grades = gradeForecast({ deadContinues: 2 }, expectations)
  assert.equal(grades[0].status, "unknown")
  assert.match(grades[0].note ?? "", /no --baseline/)
})

test("a session is charged what a run really spent, where that is over its projection", () => {
  const dir = mkdtempSync(join(tmpdir(), "spend-"))
  try {
    const over = join(dir, "over.txt")
    const under = join(dir, "under.txt")
    writeFileSync(over, "700\n800\n0\n")
    writeFileSync(under, "100\n")
    recordSessionSpend("s", { what: "over", calls: 2, fresh: 1000, cached: 0, spend: over }, dir)
    recordSessionSpend("s", { what: "under", calls: 5, fresh: 900, cached: 0, spend: under }, dir)
    recordSessionSpend("s", { what: "no file", calls: 1, fresh: 50, cached: 0 }, dir)
    const { spentCalls, spentFresh } = trueSpend(readSessionLedger("s", dir))
    assert.deepEqual([spentCalls, spentFresh], [3 + 5 + 1, 1500 + 900 + 50])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test("checkBudget and session ledger enforce cumulative token and call caps", () => {
  const dir = mkdtempSync(join(tmpdir(), "d20-eval-budget-"))
  try {
    const first = checkBudget({
      projected: { calls: 10, fresh: 200_000, cached: 500_000 },
      budgetTokens: 500_000,
      maxCalls: 25,
    })
    assert.equal(first.ok, true)

    recordSessionSpend(
      "prompt-tune",
      { what: "probe batch 1", calls: 10, fresh: 200_000, cached: 500_000, budgetTokens: 500_000, maxCalls: 25 },
      dir
    )
    const ledger = readSessionLedger("prompt-tune", dir)
    assert.equal(ledger.spentCalls, 10)
    assert.equal(ledger.spentFresh, 200_000)

    const second = checkBudget({
      projected: { calls: 12, fresh: 250_000, cached: 400_000 },
      ledger,
    })
    assert.equal(second.ok, true)

    const third = checkBudget({
      projected: { calls: 10, fresh: 350_000, cached: 400_000 },
      ledger,
    })
    assert.equal(third.ok, false)
    assert.ok(third.reasons.some((r) => r.includes("fresh tokens")))

    const overCalls = checkBudget({
      projected: { calls: 20, fresh: 100_000, cached: 100_000 },
      ledger,
    })
    assert.equal(overCalls.ok, false)
    assert.ok(overCalls.reasons.some((r) => r.includes("--max-calls")))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test("practice and holdout eval suites stay disjoint and pass deterministic pre-flight validation", async () => {
  assert.equal(parseSuite(undefined), "practice")
  assert.equal(parseSuite("holdout"), "holdout")
  assert.equal(parseSuite("all"), "all")
  assert.throws(() => parseSuite("invalid"))

  const practiceChecks = loadArraySuite<{ id: string }>("check-probes.json", "practice")
  const holdoutChecks = loadArraySuite<{ id: string }>("check-probes.json", "holdout")
  const allChecks = loadArraySuite<{ id: string }>("check-probes.json", "all")
  assert.ok(practiceChecks.length > 0)
  assert.ok(holdoutChecks.length > 0)
  assert.equal(allChecks.length, practiceChecks.length + holdoutChecks.length)
  const practiceIds = new Set(practiceChecks.map((p) => p.id))
  for (const p of holdoutChecks) assert.equal(practiceIds.has(p.id), false, `overlap on ${p.id}`)

  const allScenes = loadRecordSuite("scene-probes.json", "all")
  const allPlans = loadRecordSuite("playtest-plans.json", "all")
  assert.ok(Object.keys(allScenes).length > Object.keys(loadRecordSuite("scene-probes.json", "practice")).length)
  assert.ok(Object.keys(allPlans).length > Object.keys(loadRecordSuite("playtest-plans.json", "practice")).length)

  const check = await validateEvalSuites("all")
  assert.deepEqual(check.errors, [])
})

test("deadNpcViolationsOf allows dead NPCs to stay listed with dead: true and flags resurrections or beats", () => {
  const baseTurn = (order: number, encounterId: string, characters: unknown[], story: unknown[]) =>
    ({
      _id: `t-${order}`,
      adventureId: "adv-1",
      encounterId,
      title: encounterId,
      order,
      characters,
      story,
    }) as Parameters<typeof deadNpcViolationsOf>[0][number]

  // Turn 1: bandit dies; Turn 2: bandit still listed with dead: true -> valid (0 violations).
  const clean = deadNpcViolationsOf([
    baseTurn(1, "ambush", [{ id: "bandit", name: "Bandit", type: "npc", hitPoints: 0, dead: true }], []),
    baseTurn(2, "ambush", [{ id: "bandit", name: "Bandit", type: "npc", hitPoints: 0, dead: true }], []),
  ])
  assert.deepEqual(clean, [])

  // Turn 2: dead bandit reappears alive AND speaks -> 2 violations; summoned NPC ignored.
  const bad = deadNpcViolationsOf([
    baseTurn(
      1,
      "ambush",
      [
        { id: "bandit", name: "Bandit", type: "npc", hitPoints: 0, dead: true },
        { id: "spirit", name: "Wolf Spirit", type: "npc", hitPoints: 0, dead: true, master: { summoned: true } },
      ],
      []
    ),
    baseTurn(
      2,
      "tavern",
      [
        { id: "bandit", name: "Bandit", type: "npc", hitPoints: 11 },
        { id: "spirit", name: "Wolf Spirit", type: "npc", hitPoints: 10, master: { summoned: true } },
      ],
      [{ kind: "line", by: { step: "npc", character: "bandit" }, speaker: "bandit", text: "Back again!" }]
    ),
  ])
  assert.equal(bad.length, 2)
  assert.deepEqual(
    bad.map((v) => `${v.npcId}:${v.kind}`),
    ["bandit:alive", "bandit:beat"]
  )
})

test("checkExpectWorld and runPassed grade world-state invariants and dead-NPC violations", () => {
  const ws = {
    deadNpcs: { silas: { atEncounterId: "hold", round: 3, name: "Silas" } },
    flags: { "oathStone.reachedKordavos": true },
    factions: { "city-watch": -10 },
    attitudes: { "garlan-ironfist": "unfriendly" as const },
  }
  assert.deepEqual(
    checkExpectWorld(ws, {
      deadNpcs: ["silas"],
      flags: { "oathStone.reachedKordavos": true },
      factions: { "city-watch": { max: 0 } },
      attitudes: { "garlan-ironfist": ["unfriendly", "hostile"] },
    }),
    []
  )

  const faults = checkExpectWorld(ws, {
    deadNpcs: ["bandit"],
    flags: { "oathStone.reachedKordavos": false },
    factions: { "city-watch": { min: 5 } },
    attitudes: { "garlan-ironfist": ["friendly"], "barok-redbeard": ["hostile"] },
  })
  assert.equal(faults.length, 5)

  assert.equal(runPassed({ ended: "completed", errors: [], repeats: [], deadNpcViolations: [], worldFaults: [], deadContinues: 5 }, "completed"), true)
  assert.equal(runPassed({ ended: "completed", errors: [], repeats: [], deadNpcViolations: [], worldFaults: [], deadContinues: 6 }, "completed"), false)
  assert.equal(runPassed({ ended: "completed", errors: [], repeats: [], deadNpcViolations: [{ npcId: "silas" }], worldFaults: [] }, "completed"), false)
  assert.equal(runPassed({ ended: "completed", errors: [], repeats: [], deadNpcViolations: [], worldFaults: ["bad flag"] }, "completed"), false)
})

test("runs in parallel on one session record every spend and leave a whole ledger", async () => {
  const dir = mkdtempSync(join(tmpdir(), "d20-session-race-"))
  const gate = fileURLToPath(new URL("../scripts/usage-gate.ts", import.meta.url))
  const code = `const { recordSessionSpend } = await import(${JSON.stringify(gate)}); for (let i = 0; i < 5; i++) recordSessionSpend("shared", { what: "run", calls: 1, fresh: 100, cached: 0 }, ${JSON.stringify(dir)})`
  try {
    const runs = Array.from({ length: 8 }, () =>
      new Promise<number | null>((done) => spawn(process.execPath, ["--import", "tsx", "--input-type=module", "-e", code], { stdio: "inherit" }).on("exit", done))
    )
    assert.deepEqual(await Promise.all(runs), Array(8).fill(0))
    const ledger = readSessionLedger("shared", dir)
    assert.equal(ledger.spentCalls, 40)
    assert.equal(ledger.spentFresh, 4000)
    assert.equal(ledger.runs.length, 40)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
