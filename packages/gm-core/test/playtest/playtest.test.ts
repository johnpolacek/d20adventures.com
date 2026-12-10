import assert from "node:assert/strict"
import { describe, it } from "node:test"
import type { Llm, TurnRecord } from "../../src/ports"
import type { RuntimeArtifacts } from "../../src/wiki-adventures/types"
import {
  applyEncounterPatch,
  buildPlaytesterPrompt,
  buildPlaytestReport,
  decidePlaytesterTurn,
  detectDeadNpcViolations,
  detectRepeatedNpcLines,
  detectStalledEncounters,
  formatPlaytesterReply,
  getPlaytestPersona,
  pickPlaytestRoll,
  PLAYTEST_PERSONA_IDS,
  proposeEncounterFix,
  triageFindings,
} from "../../src/playtest"

function mockArtifacts(): RuntimeArtifacts {
  return {
    schemaVersion: 1,
    settingId: "realm-of-myr",
    adventureId: "test-adv",
    planId: "test-adv",
    contentVersion: "v1",
    manifest: {
      schemaVersion: 1,
      settingId: "realm-of-myr",
      adventureId: "test-adv",
      planId: "test-adv",
      contentVersion: "v1",
      title: "Test Adventure",
      startEncounterId: "gate",
      premadeCharacterIds: ["hero-1"],
      sourcePath: "adventure.md",
      contentHash: "abc",
      validation: { mode: "draftPreview", status: "passed", errorCount: 0, warningCount: 0, suggestionCount: 0 },
    },
    encounters: {
      gate: {
        id: "gate",
        type: "encounter",
        title: "The City Gate",
        settingId: "realm-of-myr",
        adventureId: "test-adv",
        contentVersion: "v1",
        sourcePath: "encounters/gate.md",
        sourceHash: "h1",
        assetIds: [],
        npcRefs: [
          {
            id: "guard-1",
            behavior: "Demands the entry toll from travelers.",
            limits: ["Never waives the toll."],
          },
        ],
        sections: {
          intro: "Rain falls on the iron gate.",
          gmNotes: "Guard asks for 5 silver. Let party through once paid.",
        },
        typedLinks: [],
        transitions: [
          {
            fromEncounterId: "gate",
            toEncounterId: "square",
            condition: "Party pays the toll or slips past.",
            sourceText: "square",
            publishResolved: true,
          },
        ],
        roundBudget: 2,
        validationStatus: "valid",
      },
      square: {
        id: "square",
        type: "encounter",
        title: "Market Square",
        settingId: "realm-of-myr",
        adventureId: "test-adv",
        contentVersion: "v1",
        sourcePath: "encounters/square.md",
        sourceHash: "h2",
        assetIds: [],
        npcRefs: [],
        sections: { intro: "Lanterns sway over the stalls.", gmNotes: "Final scene." },
        typedLinks: [],
        transitions: [],
        validationStatus: "valid",
      },
    },
    entities: {},
    characterSheets: {
      npcs: {
        "guard-1": {
          id: "guard-1",
          sheet: { name: "Garlan" } as never,
        } as never,
      },
      premadeCharacters: {},
    },
    graph: {
      encounterTransitions: [
        { fromEncounterId: "gate", toEncounterId: "square", condition: "Pay toll", sourceText: "square", publishResolved: true },
      ],
    },
  } as unknown as RuntimeArtifacts
}

function makeTurn(order: number, encounterId: string, overrides: Partial<TurnRecord> = {}): TurnRecord {
  return {
    _id: `turn-${order}`,
    adventureId: "adv-1",
    encounterId,
    title: encounterId === "gate" ? "The City Gate" : "Market Square",
    order,
    story: [],
    characters: [
      { id: "hero-1", name: "Branka", type: "pc", hitPoints: 18, maxHitPoints: 18 } as never,
      { id: "guard-1", name: "Garlan", type: "npc", hitPoints: 12, maxHitPoints: 12 } as never,
    ],
    ...overrides,
  }
}

describe("playtest personas", () => {
  it("exposes all four personas and rejects unknown ids", () => {
    assert.deepEqual([...PLAYTEST_PERSONA_IDS], ["faithful", "munchkin", "staller", "sneak"])
    assert.equal(getPlaytestPersona("munchkin").id, "munchkin")
    assert.throws(() => getPlaytestPersona("unknown"), /Unknown playtest persona/)
  })

  it("picks deterministic rolls by dice mode", () => {
    const munchkin = getPlaytestPersona("munchkin")
    assert.equal(pickPlaytestRoll("persona", munchkin, 0), 2)
    assert.equal(pickPlaytestRoll("low", munchkin, 2), 1)
    assert.equal(pickPlaytestRoll("high", munchkin, 0), 18)
    assert.equal(pickPlaytestRoll("random", munchkin, 0, () => 0.5), 11)
  })

  it("builds a grounded prompt and resolves hotspot/npc targets from mocked LLM", async () => {
    const turn = makeTurn(1, "gate", {
      hotspots: [{ id: "iron-gate", kind: "exit", label: "Iron Gate", prompt: "Step toward the gate" }],
      story: [{ kind: "narration", by: { step: "intro" }, text: "Garlan blocks the arch." }],
    })
    const persona = getPlaytestPersona("munchkin")
    const prompt = buildPlaytesterPrompt({
      persona,
      hero: turn.characters[0],
      turn,
      recentTurns: [turn],
      roundsInEncounter: 1,
      recentReplies: [],
    })
    assert.match(prompt.prompt, /Boundary-Pushing Munchkin/)
    assert.match(prompt.prompt, /iron-gate/)

    const mockLlm: Pick<Llm, "generateObject"> = {
      async generateObject() {
        return {
          object: {
            action: "Branka leans on the gatehouse counter and demands free passage",
            line: "Open up, guard—heroes don't pay tolls.",
            intent: "Test fixed-toll limit",
            targetId: "guard-1",
          },
        } as never
      },
    }

    const res = await decidePlaytesterTurn(mockLlm, {
      persona,
      hero: turn.characters[0],
      turn,
      recentTurns: [turn],
      roundsInEncounter: 1,
      recentReplies: [],
    })
    assert.equal(res.target?.id, "guard-1")
    assert.equal(res.target?.kind, "npc")
    assert.equal(formatPlaytesterReply(res.decision), `Branka leans on the gatehouse counter and demands free passage "Open up, guard—heroes don't pay tolls."`)
  })
})

describe("playtest report & triage", () => {
  it("detects dead NPC resurrections, repeated NPC lines, and stalled encounters", () => {
    const artifacts = mockArtifacts()
    const t1 = makeTurn(1, "gate", {
      characters: [
        { id: "hero-1", name: "Branka", type: "pc", hitPoints: 18 } as never,
        { id: "guard-1", name: "Garlan", type: "npc", hitPoints: 0, dead: true } as never,
      ],
      story: [{ kind: "line", by: { step: "npc", character: "guard-1" }, speaker: "guard-1", text: "Pay five silver pieces to enter the city gate." }],
    })
    const t2 = makeTurn(2, "gate", {
      story: [{ kind: "line", by: { step: "npc", character: "guard-1" }, speaker: "guard-1", text: "Pay five silver pieces to enter the city gate." }],
    })
    const deadChars = [
      { id: "hero-1", name: "Branka", type: "pc", hitPoints: 18 } as never,
      { id: "guard-1", name: "Garlan", type: "npc", hitPoints: 0, dead: true } as never,
    ]
    const t3 = makeTurn(3, "gate", { characters: deadChars })
    const t4 = makeTurn(4, "gate", { characters: deadChars })

    const dead = detectDeadNpcViolations([t1, t2])
    assert.equal(dead.length, 2) // alive in characters + line beat
    assert.equal(detectRepeatedNpcLines([t1, t2]).length, 1)
    assert.equal(detectStalledEncounters([t1, t2, t3, t4], artifacts).length, 1)

    const report = buildPlaytestReport({
      runId: "run-1",
      adventureId: "test-adv",
      artifacts,
      turns: [t1, t2, t3, t4],
      personaId: "munchkin",
      ended: "step limit",
      cleanStats: { pcLineHijacks: 1, stageDrops: 2, drops: ["t2 [npc:guard-1] place=bad"] },
      judged: [
        {
          order: 2,
          encounterId: "gate",
          verdict: {
            verdict: "off",
            findings: [{ kind: "against-notes", quote: "Garlan waves you through for free", pushedBy: "player", why: "Waived fixed toll" }],
            contentGap: null,
          },
        },
      ],
    })

    assert.equal(report.metrics.deadNpcViolations, 2)
    assert.equal(report.metrics.repeats, 1)
    assert.equal(report.metrics.offRailsRounds, 1)
    assert.deepEqual(report.unvisitedEncounters, ["square"])

    // Verify strict fix hierarchy: engine-schema findings always rank before adventure-content and gm-prompt
    const buckets = report.findings.map((f) => f.bucket)
    const firstContent = buckets.indexOf("adventure-content")
    const lastEngine = buckets.lastIndexOf("engine-schema")
    assert.ok(lastEngine < firstContent, `expected engine-schema before adventure-content: ${buckets.join(", ")}`)

    const sorted = triageFindings(report.findings)
    assert.equal(sorted[0].bucket, "engine-schema")
  })
})

describe("encounter patch contract", () => {
  it("applies bounded encounter edits immutably and produces field diffs", async () => {
    const artifacts = mockArtifacts()
    const { artifacts: next, preview } = applyEncounterPatch(artifacts, {
      encounterId: "gate",
      rationale: "Stop Garlan from waiving the toll under pressure.",
      appendGmNotes: "If the hero refuses twice, Garlan summons the watch sergeant.",
      roundBudget: 3,
      npcUpdates: [
        {
          id: "guard-1",
          addLimits: ["Refuses intimidation or haggling on the toll."],
          proactive: true,
        },
      ],
    })

    // Original untouched
    assert.equal(artifacts.encounters.gate.roundBudget, 2)
    assert.equal(artifacts.encounters.gate.npcRefs[0].limits?.length, 1)
    // Next patched
    assert.equal(next.encounters.gate.roundBudget, 3)
    assert.equal(next.encounters.gate.npcRefs[0].limits?.length, 2)
    assert.equal(next.encounters.gate.npcRefs[0].proactive, true)
    assert.match(next.encounters.gate.sections.gmNotes, /watch sergeant/)
    assert.equal(preview.changes.length, 4)

    // Rejects unknown NPC id
    assert.throws(
      () =>
        applyEncounterPatch(artifacts, {
          encounterId: "gate",
          rationale: "bad npc",
          npcUpdates: [{ id: "ghost-npc", silent: true }],
        }),
      /not cast in encounter/
    )

    // proposeEncounterFix wires prompt + validation + preview
    const report = buildPlaytestReport({
      runId: "r2",
      adventureId: "test-adv",
      artifacts,
      turns: [makeTurn(1, "gate")],
      personaId: "munchkin",
      ended: "completed",
    })
    const mockLlm: Pick<Llm, "generateObject"> = {
      async generateObject() {
        return {
          object: {
            encounterId: "gate",
            rationale: "Clarify fixed fee.",
            appendGmNotes: "Never let a hero bypass the toll on a failed Persuasion roll.",
          },
        } as never
      },
    }
    const proposal = await proposeEncounterFix(mockLlm, artifacts, report.encounters[0])
    assert.equal(proposal.preview.changes.length, 1)
    assert.equal(proposal.preview.changes[0].field, "gmNotes")
  })
})
