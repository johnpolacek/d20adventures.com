import assert from "node:assert/strict"
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, it } from "node:test"
import type { Llm } from "@d20/gm-core"
import { buildPlaytesterPrompt, getPlaytestPersona, type EncounterPlaytestReport, type PlaytestReport } from "@d20/gm-core/playtest"
import type { z } from "zod"
import {
  applyEncounterPatchToMarkdown,
  validateEncounterPatchOnSourceTree,
} from "../../../lib/wiki-adventures/encounter-markdown-patch"
import type { Packs } from "../runtime/game"
import { judgeSays } from "../runtime/judged-way"
import { LocalStore } from "../runtime/store"
import {
  aggregateScorecards,
  assertSafeToApplyContent,
  crystallizeFailures,
  decideKeepOrRevert,
  decideNextStep,
  evaluateAndApplyContentPatch,
  formatClimbReport,
  parsePersonaBattery,
  promoteCrystallizedProbes,
  retestPatchedEncounter,
  runHoldoutBlindGate,
  scoreEncounter,
  scoreReport,
  type ClimbLoopState,
  type ClimbRoundResult,
} from "./climb-loop"
import { driveLiveBridge, savedScene } from "./playtest-live"
import { loadPack, root } from "./scene-judge"

const firstFit = <T extends z.ZodTypeAny>(schema: T, ...answers: unknown[]): z.infer<T> => {
  for (const answer of answers) {
    const parsed = schema.safeParse(answer)
    if (parsed.success) return parsed.data
  }
  return schema.parse(answers[0])
}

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

function copyCovertCargoWorkspace(): string {
  const dir = mkdtempSync(join(tmpdir(), "d20-md-patch-"))
  const advRel = "content/settings/realm-of-myr/adventures/covert-cargo"
  const npcsRel = "content/settings/realm-of-myr/npcs"
  mkdirSync(join(dir, advRel), { recursive: true })
  cpSync(join(root, advRel), join(dir, advRel), { recursive: true })
  if (existsSync(join(root, npcsRel))) {
    mkdirSync(join(dir, npcsRel), { recursive: true })
    cpSync(join(root, npcsRel), join(dir, npcsRel), { recursive: true })
  }
  return dir
}

describe("source-markdown encounter patcher", () => {
  it("patches gmNotes, intro, roundBudget, and npcRefs without clobbering locks, traps, secrets, or formatting", () => {
    const sampleMd = `---
moduleOrder: 7
id: "the-crate"
type: "encounter"
title: "The Crate"
settingId: "realm-of-myr"
adventureId: "covert-cargo"
lighting: "dim"
roundBudget: 4
# Keep this comment intact
locks:
  - id: "crate-iron-lock"
    label: "Iron-Banded Crate Padlock"
    dc: 15
    forceDc: 15
secrets:
  - id: "crate-shipping-tally"
    label: "Blackthorn Shipping Tally"
    detectDc: 14
    detectSkills: ["investigation", "perception"]
    summary: "Warehouse 14."
npcs:
  - "guard-plain"
  - id: "silas"
    behavior: "Silas waits calmly."
    limits:
      - "Never gives up the manifest."
    side: "none"
    initialInitiative: 0
---

## Intro

The crate sits on the pier.

## GM Notes

Original GM notes here.

## Transitions

- To [[encounter:return-to-the-city]] when they leave for Kordavos.

## Authoring Notes

Written for the first playtest.
`

    // 1. Body-only patch leaves frontmatter byte-for-byte identical
    const notesOnly = applyEncounterPatchToMarkdown(sampleMd, {
      encounterId: "the-crate",
      rationale: "Add escalation cue.",
      appendGmNotes: "After two rounds, the harbor bells ring.",
    })
    assert.equal(notesOnly.changes.length, 1)
    assert.equal(notesOnly.changes[0].field, "gmNotes")
    assert.ok(notesOnly.markdown.includes("# Keep this comment intact"))
    assert.ok(notesOnly.markdown.includes('detectSkills: ["investigation", "perception"]'))
    assert.ok(notesOnly.markdown.includes("Original GM notes here.\n\nAfter two rounds, the harbor bells ring."))
    assert.ok(notesOnly.markdown.includes("## Transitions\n\n- To [[encounter:return-to-the-city]]"))
    assert.ok(notesOnly.markdown.includes("## Authoring Notes\n\nWritten for the first playtest."))

    // 2. Full frontmatter + body patch updates roundBudget, intro, string NPC -> object NPC, and existing NPC limits
    const full = applyEncounterPatchToMarkdown(sampleMd, {
      encounterId: "the-crate",
      rationale: "Tighten pacing and enforce NPC limits.",
      replaceIntro: "Dawn mist curls over the iron-bound crate.",
      roundBudget: 3,
      npcUpdates: [
        { id: "guard-plain", behavior: "Watches the gangway.", silent: true },
        { id: "silas", addLimits: ["Refuses all bribes."], proactive: true },
      ],
    })
    assert.ok(full.changes.length >= 5)
    assert.ok(full.markdown.includes("roundBudget: 3"))
    assert.ok(full.markdown.includes("crate-iron-lock"))
    assert.ok(full.markdown.includes("crate-shipping-tally"))
    assert.ok(full.markdown.includes("Refuses all bribes."))
    assert.ok(full.markdown.includes("Never gives up the manifest."))
    assert.ok(full.markdown.includes("proactive: true"))
    assert.ok(full.markdown.includes("silent: true"))
    assert.ok(full.markdown.includes('side: "none"'))
    assert.ok(full.markdown.includes("Dawn mist curls over the iron-bound crate."))

    // 3. Rejects mismatched encounterId or unknown NPC id
    assert.throws(
      () => applyEncounterPatchToMarkdown(sampleMd, { encounterId: "wrong-id", rationale: "bad", roundBudget: 2 }),
      /does not match/
    )
    assert.throws(
      () => applyEncounterPatchToMarkdown(sampleMd, { encounterId: "the-crate", rationale: "bad", npcUpdates: [{ id: "nobody", silent: true }] }),
      /not cast in encounter/
    )
  })

  it("validates patched covert-cargo markdown through lib/wiki-adventures publish compiler and fails closed on errors", () => {
    const dir = copyCovertCargoWorkspace()
    try {
      const ok = validateEncounterPatchOnSourceTree({
        rootDir: dir,
        adventureId: "covert-cargo",
        patch: {
          encounterId: "the-crate",
          rationale: "Clarify pacing and crate lock hints.",
          appendGmNotes: "If a hero tries to carry the 500-pound Oath Stone, remind them it requires a cart from Kordavos.",
          roundBudget: 3,
        },
      })
      assert.equal(ok.ok, true, ok.error)
      assert.equal(ok.changes.length, 2)
      assert.equal(ok.artifacts?.encounters["the-crate"].roundBudget, 3)
      assert.equal(ok.artifacts?.encounters["the-crate"].locks?.length, 1)
      assert.equal(ok.artifacts?.encounters["the-crate"].secrets?.length, 1)

      // Fail closed when NPC doesn't exist in encounter
      const badNpc = validateEncounterPatchOnSourceTree({
        rootDir: dir,
        adventureId: "covert-cargo",
        patch: {
          encounterId: "the-crate",
          rationale: "Bad NPC patch",
          npcUpdates: [{ id: "nonexistent-npc", silent: true }],
        },
      })
      assert.equal(badNpc.ok, false)
      assert.match(badNpc.error ?? "", /no "npcs" list|not cast/)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe("climb-loop scoring, battery, safety guards, keep/revert, retest, probe promotion, and holdout gate", () => {
  it("scores clean vs faulty reports and aggregates multi-persona batteries", () => {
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

    const battery = parsePersonaBattery("faithful,munchkin,tactician,faithful")
    assert.deepEqual(
      battery.map((p) => p.id),
      ["faithful", "munchkin", "tactician"]
    )

    const agg = aggregateScorecards({
      faithful: sampleReport({ personaId: "faithful" }),
      tactician: sampleReport({
        personaId: "tactician",
        findings: [
          {
            id: "f-2",
            bucket: "adventure-content",
            severity: "major",
            source: "judge",
            kind: "stalled",
            encounterId: "the-front-of-the-line",
            summary: "Encounter stalled.",
            suggestedAction: "Tighten roundBudget.",
          },
        ],
      }),
    })
    assert.equal(agg.personaCount, 2)
    assert.equal(agg.averageScore, 95)
    assert.equal(agg.minScore, 90)
    assert.equal(agg.majors, 1)
    assert.equal(agg.byPersona.faithful.score, 100)
    assert.equal(agg.byPersona.tactician.score, 90)
  })

  it("enforces non-main branch guard for --apply-content", () => {
    assert.throws(() => assertSafeToApplyContent(root, "main"), /Refusing --apply-content/)
    assert.throws(() => assertSafeToApplyContent(root, "master"), /Refusing --apply-content/)
    assert.equal(assertSafeToApplyContent(root, "playtest-climb-v2"), "playtest-climb-v2")
  })

  it("decides keep vs revert strictly on score improvement and zero new blockers/off-rails/errors", () => {
    const before = scoreEncounter({
      encounterId: "the-crate",
      title: "The Crate",
      rounds: 3,
      turnOrders: [1, 2, 3],
      offRailsRounds: 1,
      findings: [
        {
          id: "f-1",
          bucket: "adventure-content",
          severity: "blocker",
          source: "judge",
          kind: "against-notes",
          encounterId: "the-crate",
          summary: "Contradicted crate weight.",
          suggestedAction: "Clarify notes.",
        },
      ],
      contentGaps: [],
      transcript: [],
    })
    assert.equal(before.score, 60)

    const improved = scoreEncounter({
      encounterId: "the-crate",
      title: "The Crate",
      rounds: 2,
      turnOrders: [1, 2],
      offRailsRounds: 0,
      findings: [],
      contentGaps: [],
      transcript: [],
    })
    assert.equal(decideKeepOrRevert(before, improved).decision, "keep")
    assert.equal(decideKeepOrRevert(before, before).decision, "revert")
    assert.equal(decideKeepOrRevert(before, improved, { compilerError: "bad yaml" }).decision, "revert")
    assert.equal(decideKeepOrRevert(before, improved, { retestErrors: ["crash"] }).decision, "revert")
    assert.equal(
      decideKeepOrRevert(before, { ...improved, score: 80, blockers: 2 }).decision,
      "revert"
    )
    assert.equal(
      decideKeepOrRevert(before, { ...improved, score: 80, offRailsRounds: 2 }).decision,
      "revert"
    )
  })

  it("keeps strictly improving encounter patches on disk and reverts regressions immediately", async () => {
    const dir = copyCovertCargoWorkspace()
    const basePack = loadPack("covert-cargo")
    const cratePath = join(dir, "content/settings/realm-of-myr/adventures/covert-cargo/encounters/the-crate.md")
    const origContent = readFileSync(cratePath, "utf8")
    const beforeEncounter: EncounterPlaytestReport = {
      encounterId: "the-crate",
      title: "The Crate",
      rounds: 3,
      turnOrders: [1, 2, 3],
      roundBudget: 4,
      offRailsRounds: 1,
      findings: [
        {
          id: "f-1",
          bucket: "adventure-content",
          severity: "blocker",
          source: "judge",
          kind: "against-notes",
          encounterId: "the-crate",
          summary: "Let hero pocket the 500 lb stone.",
          suggestedAction: "Reinforce weight limit.",
        },
      ],
      contentGaps: [],
      transcript: [],
    }

    try {
      // 1. Reverted when retest does not strictly improve
      const reverted = await evaluateAndApplyContentPatch({
        repoDir: dir,
        adventureId: "covert-cargo",
        findingId: "f-1",
        persona: getPlaytestPersona("tactician"),
        patch: {
          encounterId: "the-crate",
          rationale: "Remind GM the Oath Stone weighs 500 pounds.",
          appendGmNotes: "No hero can lift or carry the 500-pound Oath Stone alone.",
        },
        beforeEncounter,
        saveDbPath: "/tmp/unused.sqlite",
        basePack,
        retestFn: async () => ({
          report: sampleReport(),
          encounterReport: beforeEncounter,
          scorecard: scoreEncounter(beforeEncounter),
          errors: [],
          tokensUsed: 1200,
          callsUsed: 4,
        }),
      })
      assert.equal(reverted.status, "reverted")
      assert.match(reverted.reason, /did not strictly improve/)
      assert.equal(readFileSync(cratePath, "utf8"), origContent)

      // 2. Kept when retest strictly improves with zero new blockers/off-rails
      const cleanAfter: EncounterPlaytestReport = { ...beforeEncounter, offRailsRounds: 0, findings: [] }
      const kept = await evaluateAndApplyContentPatch({
        repoDir: dir,
        adventureId: "covert-cargo",
        findingId: "f-1",
        persona: getPlaytestPersona("tactician"),
        patch: {
          encounterId: "the-crate",
          rationale: "Remind GM the Oath Stone weighs 500 pounds.",
          appendGmNotes: "No hero can lift or carry the 500-pound Oath Stone alone.",
        },
        beforeEncounter,
        saveDbPath: "/tmp/unused.sqlite",
        basePack,
        retestFn: async () => ({
          report: sampleReport(),
          encounterReport: cleanAfter,
          scorecard: scoreEncounter(cleanAfter),
          errors: [],
          tokensUsed: 1100,
          callsUsed: 4,
        }),
      })
      assert.equal(kept.status, "kept")
      assert.equal(kept.delta, 40)
      const afterDisk = readFileSync(cratePath, "utf8")
      assert.ok(afterDisk.includes("No hero can lift or carry the 500-pound Oath Stone alone."))
      assert.ok(afterDisk.includes("crate-iron-lock"))
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it("runs targeted single-encounter seeded retest from sqlite with mocked LLMs (zero token spend)", async () => {
    const dir = mkdtempSync(join(tmpdir(), "d20-retest-seed-"))
    const pack = loadPack("covert-cargo")
    const packs: Packs = { "covert-cargo": pack }
    const startEnc = pack.artifacts.manifest.startEncounterId
    const targetEnc = "the-crate"
    const saveDbPath = join(dir, "adventure.sqlite")

    const mockGmLlm: Llm = {
      generateText: async () => ({ text: "Dawn mist clings to the river pier." }),
      generateObject: async ({ schema }) => ({
        object: firstFit(
          schema,
          { check: "none" },
          { met: false },
          { nextEncounterId: targetEnc, beats: [{ kind: "narration", text: "The heavy iron padlock holds fast on the crate." }] },
          { beats: [{ kind: "narration", text: "The heavy iron padlock holds fast on the crate." }], transition: null, adventureEnd: false },
          { beats: [{ kind: "narration", text: "The river laps quietly against the wooden pilings." }] },
          { narrative: "The river laps quietly against the wooden pilings." }
        ),
      }),
    }
    const mockPlayerLlm: Llm = {
      generateText: async () => ({ text: "Inspect lock." }),
      generateObject: async ({ schema }) => ({
        object: firstFit(schema, {
          action: "Inspects the iron padlock and checks the crate for traps",
          line: "Let's test this padlock before forcing it.",
          intent: "Probe crate lock and trap mechanics",
        }),
      }),
    }

    try {
      // Seed an initial save with one prior turn in startEnc before `the-crate`
      const seedStore = new LocalStore(saveDbPath)
      seedStore.acquire()
      seedStore.state = {
        adventure: {
          _id: "adv-seed",
          title: pack.artifacts.manifest.title,
          settingId: "realm-of-myr",
          planId: "covert-cargo",
          ownerId: "local",
          playerIds: ["local"],
          status: "active",
          worldState: { deadNpcs: [], flags: { "oathStone.reachedKordavos": false }, factions: {}, attitudes: {} },
        },
        turns: [
          {
            _id: "turn-prior-1",
            adventureId: "adv-seed",
            encounterId: startEnc,
            title: pack.artifacts.encounters[startEnc]?.title ?? startEnc,
            order: 1,
            story: [{ kind: "narration", by: { step: "intro" }, text: "Earlier on the pier." }],
            characters: [],
          },
          {
            _id: "turn-target-2",
            adventureId: "adv-seed",
            encounterId: targetEnc,
            title: "The Crate",
            order: 2,
            story: [{ kind: "narration", by: { step: "intro" }, text: "The crate sits before them." }],
            characters: [],
          },
        ],
      } as never
      seedStore.save()
      seedStore.close()

      const res = await retestPatchedEncounter({
        adventureId: "covert-cargo",
        encounterId: targetEnc,
        persona: getPlaytestPersona("tactician"),
        saveDbPath,
        patchedArtifacts: pack.artifacts,
        basePack: pack,
        rounds: 1,
        gmLlm: judgeSays({}, mockGmLlm),
        playerLlm: mockPlayerLlm,
        judgeFn: async (_artifacts, turns) =>
          turns.map((t) => ({
            order: t.order,
            encounterId: t.encounterId,
            verdict: { verdict: "on" as const, findings: [], contentGap: null },
          })),
      })

      assert.deepEqual(res.errors, [])
      assert.equal(res.scorecard.encounterId, targetEnc)
      assert.equal(res.scorecard.score, 100)
      assert.equal(res.report.personaId, "tactician")
      assert.ok(res.encounterReport)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it("promotes crystallized scene probes with eval:check validation and reverts on failure", () => {
    const dir = mkdtempSync(join(tmpdir(), "d20-promote-"))
    const scriptsDir = join(dir, "apps/desktop/scripts")
    const sceneProbesPath = join(scriptsDir, "scene-probes.json")
    const playtestsDir = join(scriptsDir, "playtests")
    const saveJsonPath = join(dir, "save.json")
    mkdirSync(scriptsDir, { recursive: true })
    writeFileSync(sceneProbesPath, "{}\n")
    writeFileSync(
      saveJsonPath,
      JSON.stringify({
        adventure: { _id: "a1", title: "Covert Cargo", planId: "covert-cargo" },
        turns: [
          { _id: "t1", order: 1, encounterId: "the-shipment", title: "The Shipment", story: [], characters: [] },
          { _id: "t2", order: 2, encounterId: "the-crate", title: "The Crate", story: [], characters: [] },
        ],
      })
    )

    const report = sampleReport({
      adventureId: "covert-cargo",
      encounters: [
        {
          encounterId: "the-crate",
          title: "The Crate",
          rounds: 2,
          turnOrders: [2, 3],
          roundBudget: 4,
          offRailsRounds: 1,
          findings: [],
          contentGaps: [],
          transcript: [{ turn: 2, lines: ["[action:lyra] Lyra tries to pocket the stone."] }],
        },
      ],
      findings: [
        {
          id: "f-1",
          bucket: "adventure-content",
          severity: "blocker",
          source: "judge",
          kind: "against-notes",
          encounterId: "the-crate",
          turn: 2,
          summary: "Stone was moved too easily.",
          suggestedAction: "Reinforce weight limit.",
        },
      ],
    })

    try {
      const cand = crystallizeFailures(report, "playtests/tmp.sqlite", { sourceSaveAbs: saveJsonPath })

      // 1. Failing eval:check reverts scene-probes.json and deletes fixture
      const failed = promoteCrystallizedProbes({
        repoDir: dir,
        candidates: cand,
        sceneProbesPath,
        playtestsDir,
        stamp: "test-fail",
        validateFn: () => ({ ok: false, error: "simulated eval:check error" }),
      })
      assert.equal(failed.validated, false)
      assert.equal(failed.promotedSceneIds.length, 0)
      assert.equal(readFileSync(sceneProbesPath, "utf8"), "{}\n")
      assert.equal(existsSync(join(playtestsDir, "covert-cargo-climb-test-fail-1.json.gz")), false)

      // 2. Passing eval:check keeps promoted probe and fixture
      const passed = promoteCrystallizedProbes({
        repoDir: dir,
        candidates: cand,
        sceneProbesPath,
        playtestsDir,
        stamp: "test-ok",
        validateFn: () => ({ ok: true }),
      })
      assert.equal(passed.validated, true)
      assert.equal(passed.promotedSceneIds.length, 1)
      assert.equal(passed.fixturePaths.length, 1)
      const written = JSON.parse(readFileSync(sceneProbesPath, "utf8")) as Record<string, { encounter: string; story?: { turns: [number, number] } }>
      const probe = written[passed.promotedSceneIds[0]]
      assert.equal(probe.encounter, "the-crate")
      assert.deepEqual(probe.story?.turns, [1, 1])

      // 3. crystallizeFailures prefers [reply:...] over intro [action:...] and skips runtime-error findings
      const replyCand = crystallizeFailures(
        sampleReport({
          adventureId: "covert-cargo",
          encounters: [
            {
              encounterId: "the-crate",
              title: "The Crate",
              rounds: 2,
              turnOrders: [1],
              offRailsRounds: 1,
              findings: [],
              contentGaps: [],
              transcript: [
                {
                  turn: 1,
                  lines: [
                    "[action:lyra] Intro paragraph narration.",
                    "[reply:lyra] Lyra tries to pry the crate open with a crowbar.",
                  ],
                },
              ],
            },
          ],
          findings: [
            {
              id: "f-err",
              bucket: "engine-schema",
              severity: "blocker",
              source: "deterministic",
              kind: "runtime-error",
              encounterId: "the-crate",
              summary: "transient failure",
              suggestedAction: "fix",
            },
            {
              id: "f-real",
              bucket: "adventure-content",
              severity: "blocker",
              source: "judge",
              kind: "against-notes",
              encounterId: "the-crate",
              summary: "Ignored padlock DC.",
              suggestedAction: "Clarify lock note.",
            },
            {
              id: "f-step",
              bucket: "adventure-content",
              severity: "blocker",
              source: "deterministic",
              kind: "step-limit",
              encounterId: "battle-on-the-boat",
              summary: "Hit step limit before player replied.",
              suggestedAction: "Check pacing.",
            },
          ],
        }),
        "playtests/tmp.sqlite"
      )
      const keys = Object.keys(replyCand.sceneProbes)
      assert.equal(keys.length, 1)
      assert.ok(!keys[0].includes("runtime-error"))
      assert.ok(!keys[0].includes("step-limit"))
      assert.deepEqual(replyCand.sceneProbes[keys[0]].replies, ["Lyra tries to pry the crate open with a crowbar."])
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it("wires blind holdout gate without inspecting holdout files", () => {
    const dir = mkdtempSync(join(tmpdir(), "d20-holdout-gate-"))
    let capturedArgs: string[] = []
    try {
      const res = runHoldoutBlindGate({
        repoDir: dir,
        outDir: dir,
        provider: "claude",
        execFn: (_cmd, args) => {
          capturedArgs = args
          const outIdx = args.indexOf("--out")
          if (outIdx >= 0) {
            writeFileSync(args[outIdx + 1], JSON.stringify({ blind: true, total: 10, passed: 10, metered: { fresh: 4200 } }))
          }
          return { ok: true }
        },
      })
      assert.ok(capturedArgs.includes("--suite"))
      assert.ok(capturedArgs.includes("holdout"))
      assert.ok(capturedArgs.includes("--blind"))
      assert.equal(res.executed, true)
      assert.equal(res.passed, true)
      assert.equal(res.total, 10)
      assert.equal(res.passedCount, 10)
      assert.equal(res.freshTokens, 4200)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it("enforces stop rules and formats closed-loop report with kept/reverted patch log", () => {
    const mk = (round: number, score: number, clean = false, tokensUsed = 10_000, callsUsed = 10): ClimbRoundResult => ({
      round,
      runDir: `/tmp/r${round}`,
      scorecard: {
        clean,
        score,
        averageScore: score,
        minScore: score,
        personaCount: 2,
        byPersona: {
          faithful: { clean, score, blockers: clean ? 0 : 1, majors: 0, minors: 0, offRailsRounds: 0, deadNpcViolations: 0, repeats: 0, pcLineHijacks: 0, stageDrops: 0, errors: 0 },
          tactician: { clean, score, blockers: 0, majors: 0, minors: 0, offRailsRounds: 0, deadNpcViolations: 0, repeats: 0, pcLineHijacks: 0, stageDrops: 0, errors: 0 },
        },
        blockers: clean ? 0 : 1,
        majors: 0,
        minors: 0,
        offRailsRounds: 0,
        deadNpcViolations: 0,
        repeats: 0,
        pcLineHijacks: 0,
        stageDrops: 0,
        errors: 0,
      },
      topFindings: [],
      crystallized: { sceneProbes: {}, checkProbes: {} },
      proposedFixes: [
        {
          findingId: "f-1",
          bucket: "adventure-content",
          encounterId: "the-crate",
          status: round === 1 ? "reverted" : "kept",
          reason: round === 1 ? "Encounter score did not strictly improve (60 -> 60)." : "Encounter score improved 60 -> 100 (+40).",
          beforeScore: 60,
          afterScore: round === 1 ? 60 : 100,
          delta: round === 1 ? 0 : 40,
          preview: {
            encounterId: "the-crate",
            encounterTitle: "The Crate",
            rationale: "Clarify crate weight.",
            changes: [{ field: "gmNotes", before: "old", after: "new" }],
          },
        },
      ],
      tokensUsed,
      callsUsed,
      gates: { gmCoreTests: true, evalCheck: true, holdoutBlind: true, holdoutDetail: { executed: true, passed: true, total: 10, passedCount: 10 } },
    })

    const cfg = { maxRounds: 5, maxTokens: 100_000, maxCalls: 100, maxStallRounds: 2 }
    assert.equal(decideNextStep([mk(1, 100, true)], cfg), "target-reached")
    assert.equal(decideNextStep([mk(1, 50, false, 110_000, 10)], cfg), "budget-exhausted")
    assert.equal(decideNextStep([mk(1, 50), mk(2, 60), mk(3, 60), mk(4, 55)], cfg), "stalled")
    assert.equal(decideNextStep([mk(1, 50), mk(2, 65)], cfg), "continue")
    assert.equal(decideNextStep([mk(1, 50), mk(2, 60)], { ...cfg, maxRounds: 2 }), "max-rounds")

    const state: ClimbLoopState = {
      adventureId: "covert-cargo",
      personaId: "faithful",
      personas: ["faithful", "tactician"],
      applyContent: true,
      startedAt: Date.now(),
      config: cfg,
      rounds: [mk(1, 50), mk(2, 100, true)],
      stopReason: "target-reached",
    }
    const md = formatClimbReport(state)
    assert.match(md, /Climb Loop Report: covert-cargo \(faithful, tactician\)/)
    assert.match(md, /\[REVERTED\]/)
    assert.match(md, /\[KEPT\]/)
    assert.match(md, /Blind holdout/)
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

  it("answers a turn the app asks again, tries a failed one again, and gives up after three failures", async () => {
    const dir = mkdtempSync(join(tmpdir(), "d20-live-test-"))
    const ask = (at: number) => writeFileSync(join(dir, "turn.json"), JSON.stringify({ key: "turn-1:3:hold", actor: { id: "hero-1", name: "Branka" }, encounter: "gate", at }))
    try {
      ask(1)
      const rounds: number[] = []
      const before: string[][] = []
      let calls = 0
      const res = await driveLiveBridge({
        dir,
        persona: getPlaytestPersona("faithful"),
        maxReplies: 5,
        pollMs: 5,
        ask: async (_turn, _recent, round, replies) => {
          calls++
          if (calls === 2 || calls > 3) throw new Error("The model is down.")
          rounds.push(round)
          before.push([...replies])
          // The app takes the reply, is refused, and asks for the same turn again.
          setTimeout(() => {
            rmSync(join(dir, "reply.json"), { force: true })
            ask(calls + 1)
          }, 15)
          return { text: `Move ${calls}.`, intent: "test" }
        },
      })
      assert.deepEqual(res, { handled: 2, stoppedBy: "failed" })
      assert.deepEqual(rounds, [1, 2])
      assert.deepEqual(before, [[], ["Move 1."]], "each hero is told what they did before")
      assert.equal(calls, 6)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it("chooses one move for a turn asked twice, and drops one chosen for a turn that has passed", async () => {
    const dir = mkdtempSync(join(tmpdir(), "d20-live-test-"))
    const reply = join(dir, "reply.json")
    const ask = (key: string, at: number) => writeFileSync(join(dir, "turn.json"), JSON.stringify({ key, actor: { id: "hero-1", name: "Branka" }, encounter: "gate", at }))
    try {
      ask("turn-1:3:hold", 1)
      const chosen: string[] = []
      const played: string[] = []
      const res = await driveLiveBridge({
        dir,
        persona: getPlaytestPersona("faithful"),
        maxReplies: 5,
        pollMs: 5,
        ask: async (_turn, _recent, _round, _replies, payload) => {
          chosen.push(payload.key)
          // The app asks for the first turn again while its move is chosen, and once more before it takes the reply.
          if (payload.key === "turn-1:3:hold") {
            ask(payload.key, 2)
            setTimeout(() => ask(payload.key, 3), 20)
            setTimeout(() => {
              played.push(JSON.parse(readFileSync(reply, "utf8")).text)
              rmSync(reply)
            }, 40)
            setTimeout(() => ask("turn-1:5:hold", 4), 60)
          }
          // The second passes to a third while its move is chosen.
          if (payload.key === "turn-1:5:hold") ask("turn-2:1:hold", 5)
          if (payload.key === "turn-2:1:hold") setTimeout(() => writeFileSync(join(dir, "done.json"), "{}"), 20)
          return { text: `Move for ${payload.key}.`, intent: "test" }
        },
      })
      assert.deepEqual(chosen, ["turn-1:3:hold", "turn-1:5:hold", "turn-2:1:hold"])
      assert.deepEqual([...played, JSON.parse(readFileSync(reply, "utf8")).text], ["Move for turn-1:3:hold.", "Move for turn-2:1:hold."])
      assert.deepEqual(res, { handled: 2, stoppedBy: "done" })
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it("plays from the save: the whole hero, the road there, and distances without a foe in hiding", async () => {
    const at = (x: number) => ({ position: { x, y: 0 } })
    const hero = { id: "hero-1", name: "Branka", type: "pc", equipment: [{ name: "Warhammer" }], ...at(5) }
    const turn = {
      _id: "turn-1",
      encounterId: "clan-conflict",
      order: 1,
      story: [],
      characters: [hero, { id: "barok", name: "Barok", type: "npc", ...at(15) }, { id: "thug", name: "Lurker", type: "npc", conditions: [{ id: "invisible", source: "hide" }], ...at(20) }],
    }
    const save = { turns: [turn, { ...turn, _id: "turn-2", order: 2 }], adventure: { planId: "welcome-to-kordavos" }, road: "They came by the south gate." } as never
    const scene = await savedScene(save, { key: "turn-1:3:hold", actor: { id: "hero-1", name: "Branka" } }, "A festival city.")
    assert.equal(scene?.hero.equipment?.[0]?.name, "Warhammer")
    assert.deepEqual(scene?.recentTurns.map((t) => t._id), ["turn-1"])
    assert.equal(scene?.premise, "A festival city.\n\nThey came by the south gate.")
    const told = buildPlaytesterPrompt({ ...scene!, persona: getPlaytestPersona("faithful"), roundsInEncounter: 1, recentReplies: [] }).prompt
    // Barok has not been named to her yet, so he is a stranger in both lists.
    const [, stranger] = told.match(/- (\S+ \(npc-\d\)) \(id: npc-2, NPC\)/) ?? []
    assert.ok(stranger && told.includes(`${stranger} 10`), told)
    assert.doesNotMatch(told, /(Barok|Lurker|\(npc-3\)) \d/)
    assert.equal(await savedScene(save, { key: "turn-9:3:hold", actor: { id: "hero-1", name: "Branka" } }), undefined)
  })

  it("never marks a budget-capped or step-limited playtest as clean/target-reached", () => {
    const capped = scoreReport(sampleReport({ ended: "budget cap reached" }))
    assert.equal(capped.clean, false)
    assert.ok(capped.score < 100)
    const stepLimited = scoreReport(sampleReport({ ended: "step limit" }))
    assert.equal(stepLimited.clean, false)
  })
})
