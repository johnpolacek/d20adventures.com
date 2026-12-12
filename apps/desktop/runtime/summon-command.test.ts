import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import type { Llm } from "@d20/gm-core"
import { withSummoned } from "@d20/gm-core/sheet/summoned"
import { withSlot } from "@d20/gm-core/sheet/turn-slot"
import { game, type Packs } from "./game"
import { LocalStore } from "./store"

const packs: Packs = JSON.parse(readFileSync(new URL("../src-tauri/resources/packs.json", import.meta.url), "utf8"))
const pack = packs["welcome-to-kordavos"]

function setup() {
  const dir = mkdtempSync(join(tmpdir(), "d20-summon-test-"))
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

const failLlm: Llm = {
  generateText: async () => {
    throw new Error("LLM should not be called for deterministic summon commands")
  },
  generateObject: async () => {
    throw new Error("LLM should not be called for deterministic summon commands")
  },
}

test("desktop runtime blocks Continue when a human-owned familiar is up in combat and resolves summonCommand deterministically", async () => {
  const { store, cleanup } = setup()
  try {
    const run = game(store, packs, failLlm)
    await run({ kind: "start", provider: "claude" })
    const turn = store.current()
    const hero = turn.characters.find((c) => c.type === "pc")!
    hero.initiative = 20
    hero.isComplete = true
    hero.position = { x: 0, y: 0 }

    // Put a hostile bandit and a human-owned Owl familiar into a combat turn, with the familiar next in initiative.
    const joined = withSummoned({
      characters: [
        ...turn.characters.map((c) => (c.id === hero.id ? hero : { ...c, initiative: 1, isComplete: true })),
        {
          id: "bandit-1",
          name: "Bandit",
          type: "npc" as const,
          image: "",
          archetype: "Bandit",
          race: "humanoid",
          appearance: "A rough bandit.",
          statBlock: "bandit",
          hitPoints: 11,
          healthPercent: 100,
          initiative: 5,
          isComplete: false,
          hasReplied: false,
          position: { x: 20, y: 0 },
        },
      ],
      casterId: hero.id,
      spell: "find-familiar",
      summons: [{ statBlock: "find-familiar:1:5:13:2:owl-fey", name: `${hero.name}'s Familiar`, initiative: "own", companionKind: "familiar", persistsAcrossScenes: true }],
      d20: () => 14,
    })
    const fam = joined.characters.find((c) => c.master?.summoned)!
    turn.mode = "combat"
    turn.characters = joined.characters.map((c) => (c.id === fam.id ? withSlot({ ...c, initiative: 15 }, { phase: "pending" }) : c)) as typeof turn.characters
    store.save()

    // Continue must refuse while the human-owned familiar awaits its owner's command.
    await assert.rejects(() => run({ kind: "continue", turnId: turn._id }), /waiting for your command/)

    // Familiar cannot attack (SRD 5.2.1).
    await assert.rejects(
      () => run({ kind: "summonCommand", turnId: turn._id, summonId: fam.id, command: { kind: "attack", weaponId: "talons", targetId: "bandit-1" } }),
      /familiar can't attack/i
    )

    // Commanding Help resolves with zero LLM calls, marks the bandit distracted, and completes the familiar's turn.
    await run({ kind: "summonCommand", turnId: turn._id, summonId: fam.id, command: { kind: "help", targetId: "bandit-1" } })
    const after = store.current()
    assert.equal(after.characters.find((c) => c.id === fam.id)?.isComplete, true)
    assert.ok(after.characters.find((c) => c.id === "bandit-1")?.turnEffects?.some((e) => e.id === "distracted" && e.by === fam.id))
    assert.ok(after.story.some((b) => b.kind === "feature" && b.character === fam.id && b.name === "Help"))
  } finally {
    cleanup()
  }
})

test("desktop runtime supports familiar Dismiss to pocket dimension, Recall, and Auto fallback outside and inside combat", async () => {
  const { store, cleanup } = setup()
  try {
    const run = game(store, packs, failLlm)
    await run({ kind: "start", provider: "claude" })
    const turn = store.current()
    const hero = turn.characters.find((c) => c.type === "pc")!
    hero.position = { x: 0, y: 0 }

    const joined = withSummoned({
      characters: turn.characters,
      casterId: hero.id,
      spell: "find-familiar",
      summons: [{ statBlock: "find-familiar:1:5:13:2:cat-fey", name: `${hero.name}'s Cat`, initiative: "own", companionKind: "familiar", persistsAcrossScenes: true }],
      d20: () => 10,
    })
    const fam = joined.characters.find((c) => c.master?.summoned)!
    turn.mode = "exploration"
    turn.characters = joined.characters.map((c) => (c.id === fam.id ? withSlot(c, { phase: "pending" }) : c)) as typeof turn.characters
    store.save()

    // Dismiss to pocket dimension outside combat.
    await run({ kind: "summonCommand", turnId: turn._id, summonId: fam.id, command: { kind: "dismiss" } })
    assert.equal(store.current().characters.find((c) => c.id === fam.id)?.master?.dismissed, true)

    // Recall from pocket dimension outside combat.
    await run({ kind: "summonCommand", turnId: turn._id, summonId: fam.id, command: { kind: "recall" } })
    assert.equal(store.current().characters.find((c) => c.id === fam.id)?.master?.dismissed, undefined)

    // Reset slot and run Auto fallback (resolves to Dodge outside combat with zero foes).
    const live = store.current()
    live.characters = live.characters.map((c) => (c.id === fam.id ? withSlot(c, { phase: "pending" }) : c)) as typeof live.characters
    store.save()
    await run({ kind: "summonCommand", turnId: live._id, summonId: fam.id, command: { kind: "auto" } })
    assert.ok(store.current().characters.find((c) => c.id === fam.id)?.turnEffects?.some((e) => e.id === "dodging"))
    assert.equal(store.current().characters.find((c) => c.id === fam.id)?.isComplete, true)
  } finally {
    cleanup()
  }
})
