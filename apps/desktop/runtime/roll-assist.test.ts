import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import type { Llm } from "@d20/gm-core"
import { autoCreate, type CreationPick, createSheet } from "@d20/gm-core/sheet/create"
import type { Sheet } from "@d20/gm-core/sheet/sheet"
import type { RollBeat } from "@d20/gm-core/story/beats"
import { game, type Packs, pendingRollAssists } from "./game"
import { LocalStore } from "./store"

const packs: Packs = JSON.parse(readFileSync(new URL("../src-tauri/resources/packs.json", import.meta.url), "utf8"))
const pack = packs["welcome-to-kordavos"]

function setup() {
  const dir = mkdtempSync(join(tmpdir(), "d20-roll-assist-test-"))
  const path = join(dir, "save.sqlite")
  const store = new LocalStore(path, pack.artifacts.graph.encounterTransitions)
  return {
    store,
    cleanup: () => {
      store.close()
      rmSync(dir, { recursive: true, force: true })
    },
  }
}

const emptyBeatsLlm: Llm = {
  generateText: async () => {
    throw new Error("unexpected generateText")
  },
  generateObject: async (args) => ({ object: args.schema.parse({ beats: [] }) }),
}

const failLlm: Llm = {
  generateText: async () => {
    throw new Error("should not call LLM")
  },
  generateObject: async () => {
    throw new Error("should not call LLM")
  },
}

function makeSheet(classId: string, overrides: Partial<Sheet> = {}): Sheet {
  const pick = { class: classId, species: "human", background: "sage" } as unknown as CreationPick
  const result = createSheet(pick, autoCreate(pick))
  if ("problems" in result) assert.fail(result.problems.join("; "))
  return { ...result.sheet, ...overrides }
}

test("pendingRollAssists and assist command toggle Help on/off in combat with zero LLM calls", async () => {
  const { store, cleanup } = setup()
  try {
    const run = game(store, packs, failLlm)
    await run({ kind: "start", provider: "claude" })
    const turn = store.current()
    turn.mode = "combat"

    const [roller, helper] = turn.characters.filter((c) => c.type === "pc")
    assert.ok(roller && helper)
    roller.position = { x: 0, y: 0 }
    helper.position = { x: 5, y: 0 }
    helper.sheet = makeSheet("fighter", { classSkills: ["perception", "athletics"], otherSkills: [] })
    roller.hasReplied = true
    roller.isComplete = false
    roller.rollRequired = {
      check: { kind: "skill", skill: "perception" },
      rollType: "Perception",
      difficulty: 15,
      modifier: 2,
      mode: "normal",
    }
    store.save()

    const before = pendingRollAssists(store.current(), roller.id)
    assert.ok(before.some((a) => a.id === `help:${helper.id}` && a.grantsMode === "advantage" && a.cost === "action"))

    // Apply Help (zero LLM calls): updates rollRequired.mode to Advantage and consumes helper's Action in combat
    await run({ kind: "assist", turnId: turn._id, characterId: roller.id, assistId: `help:${helper.id}` })
    const afterApply = store.current()
    const updatedRoller = afterApply.characters.find((c) => c.id === roller.id)!
    const updatedHelper = afterApply.characters.find((c) => c.id === helper.id)!
    assert.equal(updatedRoller.rollRequired?.mode, "advantage")
    assert.deepEqual(updatedRoller.rollRequired?.reasons, [`Help from ${helper.name}`])
    assert.equal(updatedHelper.actionUsed, true)
    assert.equal(
      pendingRollAssists(afterApply, roller.id).some((a) => a.kind === "help"),
      false
    )

    // Toggle Help OFF before throwing: restores normal mode and helper's Action
    await run({ kind: "assist", turnId: turn._id, characterId: roller.id, assistId: `help:${helper.id}`, remove: true })
    const afterRemove = store.current()
    const restoredRoller = afterRemove.characters.find((c) => c.id === roller.id)!
    const restoredHelper = afterRemove.characters.find((c) => c.id === helper.id)!
    assert.equal(restoredRoller.rollRequired?.mode, "normal")
    assert.equal(restoredRoller.rollRequired?.reasons, undefined)
    assert.equal(restoredHelper.actionUsed, false)
  } finally {
    cleanup()
  }
})

test("Guidance applied on pending roll adds its exact single +1d4 bonus in the resolved RollBeat and sets Concentration", async () => {
  const { store, cleanup } = setup()
  const origRandom = Math.random
  try {
    const run = game(store, packs, emptyBeatsLlm)
    await run({ kind: "start", provider: "claude" })
    const turn = store.current()
    turn.mode = "exploration"

    const [roller, cleric] = turn.characters.filter((c) => c.type === "pc")
    assert.ok(roller && cleric)
    roller.position = { x: 0, y: 0 }
    cleric.position = { x: 5, y: 0 }
    cleric.sheet = makeSheet("cleric", { cantrips: ["guidance", "sacred-flame", "thaumaturgy"] })
    roller.hasReplied = true
    roller.isComplete = false
    roller.rollRequired = {
      check: { kind: "skill", skill: "stealth" },
      rollType: "Stealth",
      difficulty: 15,
      modifier: 2,
      mode: "normal",
    }
    store.save()

    // Force d4 = 4 (Math.floor(0.99 * 4) + 1 = 4)
    Math.random = () => 0.99
    await run({ kind: "assist", turnId: turn._id, characterId: roller.id, assistId: `guidance:${cleric.id}` })

    const afterAssist = store.current()
    const updatedCleric = afterAssist.characters.find((c) => c.id === cleric.id)!
    const updatedRoller = afterAssist.characters.find((c) => c.id === roller.id)!
    assert.deepEqual(updatedCleric.concentration, { spell: "guidance" })
    assert.equal(updatedRoller.rollRequired?.assists?.length, 1)
    assert.equal(updatedRoller.rollRequired?.assists?.[0].bonus, 4)

    // Resolve roll: d20 = 10 -> 10 + roller's Stealth bonus + 4 (Guidance, counted ONCE!)
    await run({ kind: "roll", turnId: turn._id, characterId: roller.id, result: 10 })
    const settled = store.current()
    const rollBeat = settled.story.find((b): b is RollBeat => b.kind === "roll" && b.character === roller.id)
    assert.ok(rollBeat)
    const guidanceAdds = (rollBeat.adds ?? []).filter((a) => a.from === "Guidance")
    assert.deepEqual(guidanceAdds, [{ from: "Guidance", amount: 4 }])
    assert.equal(rollBeat.total, rollBeat.natural + (rollBeat.modifier ?? 0) + 4)

    const guidanceFeature = settled.story.find((b) => b.kind === "feature" && b.name === "Guidance")
    assert.ok(guidanceFeature)
  } finally {
    Math.random = origRandom
    cleanup()
  }
})

test("Bardic Inspiration added after a missed throw turns failure into success and spends the held die", async () => {
  const { store, cleanup } = setup()
  try {
    const run = game(store, packs, emptyBeatsLlm)
    await run({ kind: "start", provider: "claude" })
    const turn = store.current()
    turn.mode = "exploration"

    const [roller] = turn.characters.filter((c) => c.type === "pc")
    assert.ok(roller)
    roller.sheet = makeSheet("fighter", { classSkills: ["athletics", "perception"], otherSkills: [] })
    roller.inspiration = { die: 6, by: "milo" }
    roller.hasReplied = true
    roller.isComplete = false
    roller.rollRequired = {
      check: { kind: "skill", skill: "stealth" },
      rollType: "Stealth",
      difficulty: 15,
      modifier: 0,
      mode: "normal",
    }
    store.save()

    // Verify held Bardic Inspiration is surfaced
    const opts = pendingRollAssists(store.current(), roller.id)
    assert.ok(opts.some((o) => o.id === "bardic-inspiration:held" && o.afterMiss === true))

    // Player throws a 12 (misses DC 15), then applies held Bardic Inspiration rolling +5 -> 17 (Success!)
    await run({
      kind: "roll",
      turnId: turn._id,
      characterId: roller.id,
      result: 12,
      bardicAssist: { assistId: "bardic-inspiration:held", rolled: 5 },
    })

    const settled = store.current()
    const afterRoller = settled.characters.find((c) => c.id === roller.id)!
    assert.equal(afterRoller.inspiration, undefined)
    const rollBeat = settled.story.find((b): b is RollBeat => b.kind === "roll" && b.character === roller.id)
    assert.ok(rollBeat)
    assert.equal(rollBeat.inspired, 5)
    assert.equal(rollBeat.total, rollBeat.natural + (rollBeat.modifier ?? 0) + 5)
    assert.equal(rollBeat.success, true)
  } finally {
    cleanup()
  }
})

test("keepInspiration preserves a human player's held Bardic Inspiration die when they decline it on a miss", async () => {
  const { store, cleanup } = setup()
  try {
    const run = game(store, packs, emptyBeatsLlm)
    await run({ kind: "start", provider: "claude" })
    const turn = store.current()
    turn.mode = "exploration"

    const [roller] = turn.characters.filter((c) => c.type === "pc")
    assert.ok(roller)
    roller.sheet = makeSheet("fighter", { classSkills: ["athletics", "perception"], otherSkills: [] })
    roller.inspiration = { die: 6, by: "milo" }
    roller.hasReplied = true
    roller.isComplete = false
    roller.rollRequired = {
      check: { kind: "skill", skill: "stealth" },
      rollType: "Stealth",
      difficulty: 15,
      modifier: 0,
      mode: "normal",
    }
    store.save()

    await run({
      kind: "roll",
      turnId: turn._id,
      characterId: roller.id,
      result: 12,
      keepInspiration: true,
    })

    const settled = store.current()
    const afterRoller = settled.characters.find((c) => c.id === roller.id)!
    assert.deepEqual(afterRoller.inspiration, { die: 6, by: "milo" })
    const rollBeat = settled.story.find((b): b is RollBeat => b.kind === "roll" && b.character === roller.id)
    assert.ok(rollBeat)
    assert.equal(rollBeat.inspired, undefined)
    assert.equal(rollBeat.success, false)
  } finally {
    cleanup()
  }
})
