import assert from "node:assert/strict"
import { describe, it } from "node:test"
import type { Llm, TurnRecord } from "../../src/ports"
import type { RuntimeArtifacts } from "../../src/wiki-adventures/types"
import {
  applyEncounterPatch,
  buildPlaytesterPrompt,
  buildPlaytestReport,
  continueLocation,
  decidePlaytesterTurn,
  detectDeadNpcViolations,
  detectRepeatedNpcLines,
  detectRepeatedRefusedActions,
  detectSilentTurns,
  detectStalledEncounters,
  detectUnappliedDamage,
  formatPlaytesterReply,
  getPlaytestPersona,
  personaWithGoal,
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
  it("exposes all five personas including tactician and rejects unknown ids", () => {
    assert.deepEqual([...PLAYTEST_PERSONA_IDS], ["faithful", "munchkin", "staller", "sneak", "tactician"])
    assert.equal(getPlaytestPersona("munchkin").id, "munchkin")
    const tactician = getPlaytestPersona("tactician")
    assert.equal(tactician.id, "tactician")
    assert.match(tactician.goal, /locks|traps|pickpocket|reactive surfaces/i)
    assert.ok(tactician.defaultRolls.length >= 6)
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

  it("puts a goal ahead of the persona's habits, and tells the player where everyone stands", () => {
    const turn = makeTurn(1, "gate")
    const base = getPlaytestPersona("tactician")
    const ask = { hero: turn.characters[0], turn, recentTurns: [turn], roundsInEncounter: 1, recentReplies: [] }
    const { prompt } = buildPlaytesterPrompt({ ...ask, persona: personaWithGoal(base, "Shove a cultist."), standing: (characters) => characters.map((c) => c.name).join(" and ") })
    assert.match(prompt, /Priority for this test: Shove a cultist\./)
    assert.match(prompt, /in feet\nBranka and Stranger \(npc-2\)/, "a guard she has not met keeps his name to himself")
    assert.equal(personaWithGoal(base, "  "), base)
    assert.doesNotMatch(buildPlaytesterPrompt({ ...ask, persona: base }).prompt, /Where Everyone Stands|Priority for this test/)
  })

  it("includes confirmed dead NPCs and recent adventure summary in playtester prompt memory", () => {
    const turn = makeTurn(84, "gate")
    const prompt = buildPlaytesterPrompt({
      persona: getPlaytestPersona("faithful"),
      hero: turn.characters[0],
      turn,
      recentTurns: [turn],
      roundsInEncounter: 2,
      recentReplies: [],
      adventureSummary: "Thaddeus Blackthorn was slain during his speech.\nAstrid Blackthorn fell fighting the ancient dead.",
      worldState: {
        deadNpcs: {
          "thaddeus-blackthorn": { atEncounterId: "death-to-the-murderer", round: 65, name: "Thaddeus Blackthorn" },
          "astrid-blackthorn": { atEncounterId: "big-empty", round: 80, name: "Astrid Blackthorn" },
        },
      },
    })
    assert.match(prompt.prompt, /# Adventure Memory/)
    assert.match(prompt.prompt, /Confirmed dead earlier.*Thaddeus Blackthorn, Astrid Blackthorn/)
    assert.match(prompt.prompt, /Thaddeus Blackthorn was slain during his speech\./)
  })

  it("exposes prepared spells, dead PCs, solo-hero guidance, and Darkness recovery hint in playtester prompt", () => {
    const hero = {
      id: "thalbern",
      name: "Thalbern",
      type: "pc" as const,
      archetype: "Ranger",
      equipment: [{ name: "Longbow" }],
      sheet: { level: 3, spells: ["cure-wounds", "goodberry"] },
    }
    const turn = makeTurn(65, "gate", {
      characters: [
        hero as never,
        { id: "lyra", name: "Lyra Silvanus", type: "pc", dead: true, hitPoints: 0 } as never,
        { id: "poppen", name: "Poppen Quickfoot", type: "pc", dead: true, hitPoints: 0 } as never,
      ],
      story: [
        {
          kind: "feature",
          by: { step: "reply", character: "thalbern" },
          character: "thalbern",
          name: "Darkness",
          text: "Thalbern cannot see in darkness, so the Investigation check fails automatically.",
        } as never,
      ],
    })
    const prompt = buildPlaytesterPrompt({
      persona: getPlaytestPersona("faithful"),
      hero: turn.characters[0],
      turn,
      recentTurns: [turn],
      roundsInEncounter: 2,
      recentReplies: [],
    })
    assert.match(prompt.prompt, /Ranger \(Level 3\)/)
    assert.match(prompt.prompt, /Prepared Spells: cure-wounds, goodberry/)
    assert.match(prompt.prompt, /Confirmed dead earlier.*Lyra Silvanus, Poppen Quickfoot/)
    assert.match(prompt.prompt, /only living hero in the party/)
    assert.match(prompt.prompt, /auto-failed in Darkness/)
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

  it("detects unapplied damage, silent player turns, repeated refused actions, and dead continues", () => {
    const artifacts = mockArtifacts()
    const t1 = makeTurn(1, "gate", {
      characters: [
        { id: "hero-1", name: "Branka", type: "pc", hitPoints: 18, maxHitPoints: 18 } as never,
        { id: "guard-1", name: "Garlan", type: "npc", hitPoints: 12, maxHitPoints: 12 } as never,
      ],
      story: [
        { kind: "reply", by: { step: "reply", character: "hero-1" }, character: "hero-1", text: "I strike Garlan." },
        {
          kind: "roll",
          by: { step: "roll", character: "hero-1" },
          character: "hero-1",
          name: "Branka",
          check: "attack",
          natural: 16,
          total: 20,
          dc: 14,
          success: true,
          attack: { target: "guard-1", taken: 7 },
        },
      ],
    })
    // Turn 2: silent turn (reply with zero GM outcome beats)
    const t2 = makeTurn(2, "gate", {
      story: [{ kind: "reply", by: { step: "reply", character: "hero-1" }, character: "hero-1", text: "I inspect the gate lock." }],
    })
    // Turns 3 & 4: repeated refused action ("Out Of Range") with no roll
    const t3 = makeTurn(3, "gate", {
      story: [
        { kind: "reply", by: { step: "reply", character: "hero-1" }, character: "hero-1", text: "I swing at the distant archer." },
        { kind: "feature", by: { step: "reply", character: "hero-1" }, character: "hero-1", name: "Out Of Range", text: "Target is 40 ft away." },
      ],
    })
    const t4 = makeTurn(4, "gate", {
      story: [
        { kind: "reply", by: { step: "reply", character: "hero-1" }, character: "hero-1", text: "I swing at the archer again." },
        { kind: "feature", by: { step: "reply", character: "hero-1" }, character: "hero-1", name: "Out Of Range", text: "Target is still 40 ft away." },
      ],
    })

    const unapplied = detectUnappliedDamage([t1])
    assert.equal(unapplied.length, 1)
    assert.equal(unapplied[0].targetId, "guard-1")
    assert.equal(unapplied[0].damageDealt, 7)

    // When HP actually drops, unapplied damage does NOT fire
    const t1Applied = makeTurn(1, "gate", {
      characters: [
        { id: "hero-1", name: "Branka", type: "pc", hitPoints: 18, maxHitPoints: 18 } as never,
        { id: "guard-1", name: "Garlan", type: "npc", hitPoints: 5, maxHitPoints: 12 } as never,
      ],
      story: t1.story,
    })
    assert.equal(detectUnappliedDamage([t1Applied]).length, 0)

    const silent = detectSilentTurns([t1, t2])
    assert.equal(silent.length, 1)
    assert.equal(silent[0].turn, 2)

    const refusals = detectRepeatedRefusedActions([t1, t2, t3, t4])
    assert.equal(refusals.length, 1)
    assert.equal(refusals[0].rulingName, "Out Of Range")
    assert.deepEqual(refusals[0].turns, [3, 4])

    const report = buildPlaytestReport({
      runId: "mech-1",
      adventureId: "test-adv",
      artifacts,
      turns: [t1, t2, t3, t4],
      personaId: "tactician",
      ended: "completed",
      deadContinues: [{ encounterId: "gate", turn: 1 }, { encounterId: "square", turn: 3 }],
    })
    assert.equal(report.metrics.unappliedDamage, 1)
    assert.equal(report.metrics.silentTurns, 1)
    assert.equal(report.metrics.repeatedRefusals, 1)
    const kinds = new Set(report.findings.map((f) => f.kind))
    assert.ok(kinds.has("unapplied-damage"))
    assert.ok(kinds.has("silent-turn"))
    assert.ok(kinds.has("repeated-refused-action"))
    assert.equal(report.metrics.deadContinues, 2)
    assert.deepEqual(report.findings.filter((f) => f.kind === "dead-continue").map((f) => [f.encounterId, f.turn]), [["gate", 1], ["square", 3]])

    // Budget cap stops are not counted as game runtime-error blockers
    const capReport = buildPlaytestReport({
      runId: "cap-1",
      adventureId: "test-adv",
      artifacts,
      turns: [t1Applied],
      personaId: "faithful",
      ended: "budget cap reached",
      errors: ["continue: eval cap reached: 120712 of 120000 fresh tokens"],
    })
    assert.equal(capReport.metrics.errors, 0)
    assert.equal(capReport.findings.filter((f) => f.kind === "runtime-error").length, 0)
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

it("marks only planned, non-stalled chunk limits as minor and skips quiet companion waits", () => {
  const turn = makeTurn(6, "gate", { mode: "exploration" })
  const limit = (n: number, plannedLimit: boolean) => buildPlaytestReport({
    runId: "chunk", adventureId: "test", artifacts: mockArtifacts(), personaId: "faithful", ended: "step limit", plannedLimit,
    turns: Array.from({ length: n }, (_, i) => makeTurn(i + 1, "gate")),
  }).findings.find((f) => f.kind === "step-limit")?.severity
  assert.equal(limit(1, true), "minor")
  assert.equal(limit(1, false), "blocker")
  assert.equal(limit(8, true), "blocker")
  assert.deepEqual(continueLocation(turn), { encounterId: "gate", turn: 6 })
  const hero = turn.characters[0]
  turn.characters = [{ ...hero, isComplete: true }, { ...hero, id: "companion", controlledBy: "ai" } as typeof hero]
  assert.equal(continueLocation(turn), undefined)
  turn.story.push({ kind: "line", by: { step: "reply", character: hero.id }, speaker: hero.id, to: "companion", text: "Help!" })
  assert.equal(continueLocation(turn)?.turn, 6)
})

it("hides NPC names in the roster and speaker labels until a visible introduction, and resolves anonymous targets", async () => {
  const turn = makeTurn(1, "gate")
  const npc = turn.characters[1]
  npc.id = "garlan-guard"
  npc.archetype = "Guard"
  turn.story = [{ kind: "line", speaker: npc.id, by: { step: "npc", character: npc.id }, text: "Halt!" }]
  const ctx = { persona: getPlaytestPersona("faithful"), hero: turn.characters[0], turn, recentTurns: [turn], roundsInEncounter: 1, recentReplies: [] }
  const { prompt } = buildPlaytesterPrompt(ctx)
  assert.ok(prompt.includes("Guard") && !prompt.includes("Garlan") && !prompt.includes(npc.id))
  const result = await decidePlaytesterTurn({ generateObject: async () => ({ object: { action: "I nod.", intent: "Talk", targetId: "npc-2" } }) as never }, ctx)
  assert.equal(result.target?.id, npc.id)
  turn.story.push({ kind: "narration", by: { step: "round" }, text: "The guard introduces himself as Garlan." })
  assert.ok(buildPlaytesterPrompt(ctx).prompt.includes("Garlan (id: garlan-guard"))
})
