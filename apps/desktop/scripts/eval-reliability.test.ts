import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { describe, it } from "node:test"
import { fileURLToPath } from "node:url"
import { gunzipSync } from "node:zlib"
import { benchV1, benchV2 } from "@d20/bench/suite"
import type { TurnRecord } from "@d20/gm-core"
import { adjudicatePlaytest, coherenceMetricsOf, deadNpcViolationsOf, runPassed } from "./eval-reliability"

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

  it("verifies all four recorded adventure playthroughs complete with zero ruling faults", () => {
    const dir = join(dirname(fileURLToPath(import.meta.url)), "playtests")
    const recorded = [
      { planId: "the-midnight-summons", file: "the-midnight-summons-verified-2026-12-16.json.gz" },
      { planId: "covert-cargo", file: "covert-cargo-verified-2026-12-16.json.gz" },
      { planId: "the-road-to-kordavos", file: "the-road-to-kordavos-verified-2026-12-16.json.gz" },
      { planId: "welcome-to-kordavos", file: "welcome-to-kordavos-verified-2026-12-16.json.gz" },
    ]
    for (const entry of recorded) {
      const save = JSON.parse(gunzipSync(readFileSync(join(dir, entry.file))).toString("utf8")) as {
        adventure: { planId: string; status: string }
        turns: TurnRecord[]
      }
      assert.equal(save.adventure.planId, entry.planId)
      assert.equal(save.adventure.status, "completed", `${entry.planId} must reach completed status`)
      const adj = adjudicatePlaytest(save.turns)
      assert.equal(adj.passed, true, `${entry.planId} ruling faults: ${JSON.stringify(adj.rulingFaults)}`)
      assert.equal(adj.rulingFaultCount, 0)
      assert.equal(deadNpcViolationsOf(save.turns).length, 0)
      const coh = coherenceMetricsOf(save.turns)
      assert.ok(coh.npcTurnsTotal >= 0)
      assert.ok(coh.silentNpcTurns <= coh.npcTurnsTotal)
    }
  })
})

describe("NPC behavioral coherence telemetry (coherenceMetricsOf)", () => {
  it("tracks roll-outcome NPC chatter, roll+turn overlap, 3+ call pile-ups, silent NPC turns, and unaddressed multi-party lines", () => {
    const turns: TurnRecord[] = [
      {
        _id: "t1",
        adventureId: "a1",
        encounterId: "the-shipment",
        title: "The Shipment",
        order: 1,
        characters: [
          { id: "lyra", name: "Lyra", type: "pc", hitPoints: 14 } as never,
          { id: "poppen", name: "Poppen", type: "pc", hitPoints: 14 } as never,
          { id: "thalbern", name: "Thalbern", type: "pc", hitPoints: 18 } as never,
          { id: "silas", name: "Silas", type: "npc", hitPoints: 16 } as never,
          { id: "reinhard", name: "Reinhard", type: "npc", hitPoints: 22 } as never,
        ],
        story: [
          // Intro beats are ignored
          { kind: "line", speaker: "silas", to: "lyra", text: "Check the crate.", by: { step: "intro" } } as never,
          // Lyra roll outcome has Silas speak (unaddressed!) and Reinhard act
          { kind: "roll", character: "lyra", name: "Lyra", check: "Arcana", natural: 15, total: 18, dc: 14, success: true, by: { step: "roll", character: "lyra" } } as never,
          { kind: "line", speaker: "silas", text: "Hurry up with that.", by: { step: "roll", character: "lyra" } } as never,
          { kind: "action", actor: "reinhard", text: "Reinhard folds his arms.", by: { step: "roll", character: "lyra" } } as never,
          // Poppen roll outcome has Silas react a second time
          { kind: "roll", character: "poppen", name: "Poppen", check: "Stealth", natural: 2, total: 8, dc: 14, success: false, by: { step: "roll", character: "poppen" } } as never,
          { kind: "line", speaker: "silas", to: "poppen", text: "Who is out there?", by: { step: "roll", character: "poppen" } } as never,
          // Silas takes his own NPC turn (3rd distinct call origin in the same round!)
          { kind: "line", speaker: "silas", to: "lyra", text: "Nevermind the crate.", by: { step: "npc", character: "silas" } } as never,
          // Reinhard takes a silent physical-only NPC turn
          { kind: "action", actor: "reinhard", text: "Reinhard draws his mace and watches the gangway.", by: { step: "npc", character: "reinhard" } } as never,
        ],
      },
    ]

    const metrics = coherenceMetricsOf(turns)
    assert.equal(metrics.rollOutcomes, 2)
    assert.equal(metrics.rollNpcLines, 2)
    assert.equal(metrics.rollNpcActions, 1)
    // Both Silas (roll:lyra + roll:poppen + npc:silas) and Reinhard (roll:lyra + npc:reinhard) overlap roll and npc turns
    assert.equal(metrics.sameNpcRollAndTurn, 2)
    // Only Silas hit 3 distinct call origins in one round
    assert.equal(metrics.npcMultiCallTurns, 1)
    assert.equal(metrics.npcTurnsTotal, 2)
    assert.equal(metrics.silentNpcTurns, 1)
    assert.equal(metrics.unaddressedMultiPartyLines, 1)
    assert.equal(metrics.details.length, 2)
    const silas = metrics.details.find((d) => d.npcId === "silas")
    assert.deepEqual(silas?.steps, ["roll:lyra", "roll:poppen", "npc:silas"])
    assert.equal(silas?.rollLines, 2)
    assert.equal(silas?.npcTurnLines, 1)
  })
})
