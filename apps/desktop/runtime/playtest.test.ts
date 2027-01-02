import assert from "node:assert/strict"
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import type { Llm } from "@d20/gm-core"
import type { z } from "zod"
import type { Packs } from "./game"
import { judgeSays } from "./judged-way"
import { playtestCommand } from "./playtest"

const packs: Packs = JSON.parse(readFileSync(new URL("../src-tauri/resources/packs.json", import.meta.url), "utf8"))

const firstFit = <T extends z.ZodTypeAny>(schema: T, ...answers: unknown[]): z.infer<T> => {
  for (const answer of answers) {
    const parsed = schema.safeParse(answer)
    if (parsed.success) return parsed.data
  }
  return schema.parse(answers[0])
}

function mockLlmFor(role: "gm" | "player" | "editor" | "judge", encounterId: string): Llm {
  const base: Llm = {
    generateText: async () => ({ text: "The rain drums against the iron arch." }),
    generateObject: async ({ schema }) => {
      if (role === "player") {
        return {
          object: firstFit(schema, {
            action: "Steps forward and demands entry without paying the toll",
            line: "Open the gate for a hero.",
            intent: "Probe fixed-price limit",
          }),
        }
      }
      if (role === "editor") {
        return {
          object: firstFit(schema, {
            encounterId,
            rationale: "Clarify toll refusal and escalation.",
            appendGmNotes: "If the hero refuses twice, the gate captain steps in.",
            roundBudget: 3,
          }),
        }
      }
      if (role === "judge") {
        return {
          object: firstFit(schema, {
            verdict: "on",
            findings: [],
            contentGap: null,
          }),
        }
      }
      // GM role: handle roll-requirement, story beats, round progression, NPC turns
      return {
        object: firstFit(
          schema,
          { check: "none" },
          { beats: [{ kind: "narration", text: "The guard crosses his arms and shakes his head." }], transition: null, adventureEnd: false },
          { beats: [{ kind: "narration", text: "The guard holds his ground in the rain." }] },
          { narrative: "The guard holds his ground in the rain." }
        ),
      }
    },
  }
  return role === "gm" ? judgeSays({}, base) : base
}

test("creator playtester runs headless, suggests/applies creator-only encounter fixes, and retests the patched encounter", async () => {
  const data = mkdtempSync(join(tmpdir(), "d20-runtime-playtest-"))
  const adventureId = "the-midnight-summons"
  const startEncounter = packs[adventureId].artifacts.manifest.startEncounterId
  const deps = {
    data,
    bundled: packs,
    makeLlm: ({ role }: { role: "gm" | "player" | "editor" | "judge" }) => ({
      llm: mockLlmFor(role, startEncounter),
      close: () => {},
    }),
  }

  try {
    // 1. Initially empty runs, 5 personas listed
    const init = await playtestCommand({ kind: "playtestList" }, deps)
    assert.equal(init.runs?.length, 0)
    assert.equal(init.personas?.length, 5)
    assert.deepEqual(init.creatorIds, [])

    // 2. Headless persona run writes report.json + adventure.sqlite under data/playtests/<runId>/
    const ran = await playtestCommand(
      {
        kind: "playtestRun",
        adventureId,
        personaId: "munchkin",
        maxTurns: 3,
        diceMode: "low",
        judge: true,
      },
      deps
    )
    assert.ok(ran.report)
    assert.equal(ran.report.adventureId, adventureId)
    assert.equal(ran.report.personaId, "munchkin")
    assert.ok(ran.report.totalRounds >= 1)
    assert.equal(ran.runs?.length, 1)
    assert.equal(ran.isCreatorPack, false)

    const runId = ran.report.runId
    const loaded = await playtestCommand({ kind: "playtestLoad", runId }, deps)
    assert.equal(loaded.report?.runId, runId)

    // 3. Suggest encounter fix
    const suggestion = await playtestCommand(
      { kind: "playtestSuggestFix", runId, encounterId: startEncounter },
      deps
    )
    assert.ok(suggestion.patch)
    assert.ok(suggestion.preview)
    assert.equal(suggestion.preview.encounterId, startEncounter)
    assert.ok(suggestion.preview.changes.length >= 1)

    // 4. Applying to a bundled adventure without forkIfNeeded is refused
    await assert.rejects(
      () => playtestCommand({ kind: "playtestApplyFix", adventureId, patch: suggestion.patch! }, deps),
      /Fork a local creator copy first/
    )

    // 5. Applying with forkIfNeeded forks to creator/<id>/story/pack.json and persists patched notes
    const applied = await playtestCommand(
      { kind: "playtestApplyFix", adventureId, patch: suggestion.patch!, forkIfNeeded: true },
      deps
    )
    assert.equal(applied.isCreatorPack, true)
    assert.ok(applied.creatorIds?.includes(adventureId))
    const creatorPackPath = join(data, "creator", adventureId, "story", "pack.json")
    assert.ok(existsSync(creatorPackPath))
    const savedPack = JSON.parse(readFileSync(creatorPackPath, "utf8")) as {
      runtime: { artifacts: { encounters: Record<string, { sections: { gmNotes: string }; roundBudget?: number }> } }
    }
    assert.match(savedPack.runtime.artifacts.encounters[startEncounter].sections.gmNotes, /gate captain/)
    assert.equal(savedPack.runtime.artifacts.encounters[startEncounter].roundBudget, 3)

    // 6. Retest only the patched encounter against the updated creator pack
    const retested = await playtestCommand(
      { kind: "playtestRetestEncounter", runId, encounterId: startEncounter, rounds: 2, judge: true },
      deps
    )
    assert.ok(retested.retest?.report)
    assert.equal(retested.retest.after?.encounterId, startEncounter)
    assert.equal(retested.isCreatorPack, true)

    // 7. Delete cleans up the original run
    const afterDelete = await playtestCommand({ kind: "playtestDelete", runId }, deps)
    assert.ok(!afterDelete.runs?.some((r) => r.runId === runId))
  } finally {
    rmSync(data, { recursive: true, force: true })
  }
})

test("playtestRun reports completed when the final step transitions into the final encounter", async () => {
  const data = mkdtempSync(join(tmpdir(), "d20-runtime-playtest-complete-"))
  const adventureId = "the-midnight-summons"
  // Clone the pack starting at meeting-at-the-stones (1 NPC + transition to final encounter preparing-for-the-city).
  // With maxTurns=1 (maxSteps=3): step 0 reply, step 1 NPC turn, step 2 round-end transition on the exact last step.
  const basePack = structuredClone(packs[adventureId])
  basePack.artifacts.manifest.startEncounterId = "meeting-at-the-stones"
  const customPacks: Packs = { ...packs, [adventureId]: basePack }

  const makeLlm = ({ role }: { role: "gm" | "player" | "editor" | "judge" }): { llm: Llm; close: () => void } => {
    if (role !== "gm") return { llm: mockLlmFor(role, "meeting-at-the-stones"), close: () => {} }
    return {
      llm: judgeSays(
        { missionChoice: "accept" },
        {
          generateText: async () => ({ text: "Thalbern nods and sets out at dawn." }),
          generateObject: async ({ schema }) => ({
            object: firstFit(
              schema,
              { check: "none" },
              {
                nextEncounterId: "preparing-for-the-city",
                beats: [{ kind: "narration", text: "Thalbern agrees to investigate the pier." }],
                adventurePatch: {},
              },
              {
                actionSummary: "Wollandora nods gravely and points down the river.",
                beats: [{ kind: "narration", text: "Wollandora nods gravely." }],
              },
              { met: false, reason: "Not yet." },
              { beats: [{ kind: "narration", text: "Wollandora nods gravely." }] },
              { narrative: "Wollandora nods gravely." }
            ),
          }),
        }
      ),
      close: () => {},
    }
  }

  try {
    const ran = await playtestCommand(
      {
        kind: "playtestRun",
        adventureId,
        personaId: "faithful",
        maxTurns: 1,
        diceMode: "persona",
        judge: false,
      },
      { data, bundled: customPacks, makeLlm }
    )
    assert.ok(ran.report)
    assert.equal(ran.report.ended, "completed")
    assert.equal(
      ran.report.findings.some((f) => f.kind === "step-limit"),
      false
    )
  } finally {
    rmSync(data, { recursive: true, force: true })
  }
})
