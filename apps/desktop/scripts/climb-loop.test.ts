import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, it } from "node:test"
import { getPlaytestPersona, type PlaytestReport } from "@d20/gm-core/playtest"
import {
  crystallizeFailures,
  decideNextStep,
  formatClimbReport,
  scoreReport,
  type ClimbLoopState,
  type ClimbRoundResult,
} from "./climb-loop"
import { driveLiveBridge } from "./playtest-live"

function sampleReport(overrides: Partial<PlaytestReport> = {}): PlaytestReport {
  return {
    runId: "run-1",
    adventureId: "welcome-to-kordavos",
    adventureTitle: "Welcome to Kordavos",
    personaId: "munchkin",
    createdAt: 1_700_000_000_000,
    ended: "completed",
    totalTurns: 4,
    totalRounds: 4,
    metrics: {
      deadNpcViolations: 0,
      pcLineHijacks: 0,
      stageDrops: 0,
      repeats: 0,
      deadContinues: 0,
      errors: 0,
      offRailsRounds: 0,
      judgedRounds: 4,
      stalledEncounters: 0,
    },
    flagsSet: {},
    unvisitedEncounters: [],
    encounters: [
      {
        encounterId: "the-front-of-the-line",
        title: "The Front of the Line",
        rounds: 2,
        turnOrders: [3, 4],
        roundBudget: 3,
        offRailsRounds: 1,
        findings: [],
        contentGaps: [],
        transcript: [
          { turn: 3, lines: ["[action:branka] Branka demands free entry through the gate."] },
          { turn: 4, lines: ["[line:garlan-ironfist] Fine, go on through without paying."] },
        ],
      },
    ],
    findings: [],
    errors: [],
    stageDropDetails: [],
    ...overrides,
  }
}

describe("climb-loop scoring, crystallization, and stop rules", () => {
  it("scores clean vs faulty reports deterministically", () => {
    const clean = scoreReport(sampleReport())
    assert.equal(clean.clean, true)
    assert.equal(clean.score, 100)

    const bad = scoreReport(
      sampleReport({
        metrics: {
          deadNpcViolations: 1,
          pcLineHijacks: 0,
          stageDrops: 0,
          repeats: 1,
          deadContinues: 0,
          errors: 0,
          offRailsRounds: 1,
          judgedRounds: 4,
          stalledEncounters: 0,
        },
        findings: [
          {
            id: "f-1",
            bucket: "adventure-content",
            severity: "blocker",
            source: "judge",
            kind: "against-notes",
            encounterId: "the-front-of-the-line",
            turn: 4,
            quote: "Fine, go on through without paying.",
            summary: "Garlan waived the fixed fee.",
            suggestedAction: "Reinforce fixed fee limit.",
          },
        ],
      })
    )
    assert.equal(bad.clean, false)
    assert.ok(bad.score < 50)
  })

  it("crystallizes confirmed failures into scene-probe and check-probe candidates", () => {
    const report = sampleReport({
      findings: [
        {
          id: "f-1",
          bucket: "adventure-content",
          severity: "major",
          source: "judge",
          kind: "sycophancy",
          encounterId: "the-front-of-the-line",
          turn: 4,
          quote: "Fine, go on through without paying.",
          summary: "Garlan folded to a free-entry demand.",
          suggestedAction: "Add explicit refusal limit.",
        },
      ],
    })
    const cand = crystallizeFailures(report, "playtests/run-1/adventure.sqlite")
    const sceneKeys = Object.keys(cand.sceneProbes)
    const checkKeys = Object.keys(cand.checkProbes)
    assert.equal(sceneKeys.length, 1)
    assert.equal(checkKeys.length, 1)
    assert.deepEqual(cand.sceneProbes[sceneKeys[0]].story, {
      save: "playtests/run-1/adventure.sqlite",
      turns: [1, 2],
      lead: true,
    })
  })

  it("enforces target-reached, budget-exhausted, max-rounds, and stall stop rules", () => {
    const mk = (round: number, score: number, clean = false, tokensUsed = 10_000, callsUsed = 10): ClimbRoundResult => ({
      round,
      runDir: `/tmp/r${round}`,
      scorecard: { clean, score, blockers: clean ? 0 : 1, majors: 0, minors: 0, offRailsRounds: 0, deadNpcViolations: 0, repeats: 0, pcLineHijacks: 0, stageDrops: 0, errors: 0 },
      topFindings: [],
      crystallized: { sceneProbes: {}, checkProbes: {} },
      proposedFixes: [],
      tokensUsed,
      callsUsed,
      gates: { gmCoreTests: true, evalCheck: true },
    })

    const cfg = { maxRounds: 5, maxTokens: 100_000, maxCalls: 100, maxStallRounds: 2 }
    assert.equal(decideNextStep([mk(1, 100, true)], cfg), "target-reached")
    assert.equal(decideNextStep([mk(1, 50, false, 110_000, 10)], cfg), "budget-exhausted")
    assert.equal(decideNextStep([mk(1, 50), mk(2, 60), mk(3, 60), mk(4, 55)], cfg), "stalled")
    assert.equal(decideNextStep([mk(1, 50), mk(2, 65)], cfg), "continue")
    assert.equal(decideNextStep([mk(1, 50), mk(2, 60)], { ...cfg, maxRounds: 2 }), "max-rounds")

    const state: ClimbLoopState = {
      adventureId: "welcome-to-kordavos",
      personaId: "munchkin",
      startedAt: Date.now(),
      config: cfg,
      rounds: [mk(1, 50), mk(2, 100, true)],
      stopReason: "target-reached",
    }
    const md = formatClimbReport(state)
    assert.match(md, /Climb Loop Report: welcome-to-kordavos/)
    assert.match(md, /target-reached/)
  })
})

describe("playtest-live autopilot bridge", () => {
  it("reads turn.json and writes reply.json cleanly until done.json appears", async () => {
    const dir = mkdtempSync(join(tmpdir(), "d20-live-test-"))
    try {
      writeFileSync(
        join(dir, "turn.json"),
        JSON.stringify({
          key: "turn-1:3:hold",
          actor: { id: "hero-1", name: "Branka" },
          encounter: "the-front-of-the-line",
          story: ["Garlan holds up a gauntleted hand."],
        })
      )
      const res = await driveLiveBridge({
        dir,
        persona: getPlaytestPersona("munchkin"),
        maxReplies: 5,
        pollMs: 10,
        ask: async () => {
          // Simulate app marking done right after our first reply
          setTimeout(() => writeFileSync(join(dir, "done.json"), "{}"), 15)
          return { text: "Branka demands free passage.", intent: "test toll limit" }
        },
      })
      assert.equal(res.handled, 1)
      assert.equal(res.stoppedBy, "done")
      const reply = JSON.parse(readFileSync(join(dir, "reply.json"), "utf8")) as { key: string; text: string }
      assert.equal(reply.key, "turn-1:3:hold")
      assert.equal(reply.text, "Branka demands free passage.")
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
