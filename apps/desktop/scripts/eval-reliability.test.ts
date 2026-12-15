import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { benchV1, benchV2 } from "@d20/bench/suite"
import type { TurnRecord } from "@d20/gm-core"
import { adjudicatePlaytest, runPassed } from "./eval-reliability"

describe("Phase 5.2: Explicit zero-ruling-fault playtest adjudication", () => {
  it("passes clean multi-turn runs with zero ruling faults", () => {
    const turns: TurnRecord[] = [
      {
        _id: "t1",
        adventureId: "a1",
        encounterId: "well-met",
        title: "Well Met",
        order: 1,
        characters: [{ id: "lyra", name: "Lyra", type: "pc", hitPoints: 18 } as never],
        story: [
          { kind: "roll", character: "lyra", name: "Lyra", check: "Persuasion", natural: 14, total: 17, dc: 12, success: true, by: { step: "roll", character: "lyra" } } as never,
        ],
      },
    ]
    const adj = adjudicatePlaytest(turns)
    assert.equal(adj.passed, true)
    assert.equal(adj.rulingFaultCount, 0)
    assert.equal(adj.checkedTurns, 1)
    assert.equal(adj.checkedRolls, 1)
    assert.equal(runPassed({ ended: "completed", rulingFaults: adj.rulingFaults, stageDrops: 0 }, "completed", benchV2.gates), true)
  })

  it("flags invalid d20 ranges, dead-PC actions, dead-NPC resurrections, PC line hijacks, and fails benchV2 gate", () => {
    const turns: TurnRecord[] = [
      {
        _id: "t1",
        adventureId: "a1",
        encounterId: "battle-on-the-boat",
        title: "Battle on the Boat",
        order: 1,
        characters: [
          { id: "lyra", name: "Lyra", type: "pc", hitPoints: 0, dead: true } as never,
          { id: "silas", name: "Silas", type: "npc", hitPoints: 0, dead: true } as never,
        ],
        story: [
          { kind: "roll", character: "lyra", name: "Lyra", check: "Arcana", natural: 25, total: 28, dc: 15, success: true, by: { step: "roll", character: "lyra" } } as never,
        ],
      },
      {
        _id: "t2",
        adventureId: "a1",
        encounterId: "the-crate",
        title: "The Crate",
        order: 2,
        characters: [
          { id: "lyra", name: "Lyra", type: "pc", hitPoints: 0, dead: true } as never,
          { id: "silas", name: "Silas", type: "npc", hitPoints: 18 } as never,
        ],
        story: [
          { kind: "action", actor: "lyra", text: "Lyra pries the crate open.", by: { step: "reply", character: "lyra" } } as never,
        ],
      },
    ]

    const adj = adjudicatePlaytest(turns, { pcLineHijacks: 1, worldFaults: ['flag "x" mismatch'] })
    assert.equal(adj.passed, false)
    const kinds = new Set(adj.rulingFaults.map((f) => f.kind))
    assert.equal(kinds.has("invalid-roll-range"), true)
    assert.equal(kinds.has("action-after-death"), true)
    assert.equal(kinds.has("dead-npc-resurrection"), true)
    assert.equal(kinds.has("pc-line-hijack"), true)
    assert.equal(kinds.has("world-fault"), true)

    // benchV2 gates strictly reject any ruling fault, whereas benchV1 leaves maxRulingFaults unset
    assert.equal(runPassed({ ended: "completed", stageDrops: 0, rulingFaults: adj.rulingFaults }, "completed", benchV2.gates), false)
    assert.equal(runPassed({ ended: "completed", rulingFaults: adj.rulingFaults }, "completed", benchV1.gates), true)
  })
})
