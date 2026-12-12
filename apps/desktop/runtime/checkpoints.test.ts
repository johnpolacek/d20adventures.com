import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import type { Llm } from "@d20/gm-core"
import type { DifficultyMode } from "@d20/gm-core/sheet/difficulty"
import { game, type Packs, transitionsOf } from "./game"
import { LocalStore, type Save } from "./store"

const packs: Packs = JSON.parse(readFileSync(new URL("../src-tauri/resources/packs.json", import.meta.url), "utf8"))
const failLlm: Llm = {
  generateText: async () => {
    throw new Error("no llm")
  },
  generateObject: async () => {
    throw new Error("no llm")
  },
}

function setup() {
  const dir = mkdtempSync(join(tmpdir(), "d20-checkpoints-"))
  const path = join(dir, "save.db")
  const store = new LocalStore(path, transitionsOf(packs))
  return {
    store,
    path,
    cleanup: () => {
      store.close()
      rmSync(dir, { recursive: true, force: true })
    },
  }
}

function makeSave(overrides: Partial<Save> = {}): Save {
  const advId = overrides.adventure?._id ?? "adv-1"
  const turnId = overrides.adventure?.currentTurnId ?? "turn-1"
  const base: Save = {
    version: 1,
    provider: "claude",
    rolls: {},
    adventure: {
      _id: advId,
      title: "Welcome to Kordavos",
      settingId: "realm-of-myr",
      planId: "welcome-to-kordavos",
      ownerId: "local-player",
      playerIds: ["local-player"],
      currentTurnId: turnId,
      currentEncounterId: "enc-1",
      status: "active",
      discoveries: [],
      entityUpdates: [],
      openThreads: [],
      resolvedThreadIds: [],
      adventureSummaryMarkdown: "",
      worldState: { flags: { metGuard: true }, deadNpcs: {}, factions: {}, attitudes: {} },
    },
    turns: [
      {
        _id: turnId,
        adventureId: advId,
        encounterId: "enc-1",
        title: "Market Gate",
        story: [{ kind: "narration", by: { step: "intro" }, text: "You arrive at the gate." }],
        characters: [
          {
            id: "branka",
            name: "Branka",
            type: "pc",
            userId: "local-player",
            image: "",
            archetype: "Fighter",
            race: "Human",
            appearance: "Armored",
            attributes: { strength: 16, dexterity: 12, constitution: 14, intelligence: 10, wisdom: 12, charisma: 10 },
            initiative: 12,
            hitPoints: 12,
            healthPercent: 100,
          },
        ],
        order: 1,
      },
    ],
    ...overrides,
  }
  return base
}

function makeDifficultySave(difficulty: DifficultyMode): Save {
  const base = makeSave()
  return {
    ...base,
    ...(difficulty !== "balanced" ? { difficulty } : {}),
    adventure: {
      ...base.adventure,
      ...(difficulty !== "balanced" ? { difficulty } : {}),
    },
  }
}

test("manual checkpoints save immutable snapshots, list newest first, reload with safety backup, and delete", async () => {
  const { store, cleanup } = setup()
  try {
    store.replace(makeSave())
    const first = store.saveCheckpoint("Before bargaining with the watch")
    assert.equal(first.label, "Before bargaining with the watch")
    assert.equal(first.kind, "manual")
    assert.equal(first.turnOrder, 1)
    assert.equal(first.encounterTitle, "Market Gate")

    // Mutate live state thoroughly (HP, rolls, worldState, crime, hazards)
    store.state!.rolls["turn-1:branka"] = [4]
    store.state!.turns[0].characters[0].hitPoints = 3
    store.state!.turns[0].characters[0].healthPercent = 25
    store.state!.adventure.worldState = { flags: { metGuard: false }, deadNpcs: {}, factions: {}, attitudes: {} }
    store.state!.adventure.crime = { incidents: [] }
    store.save()

    const second = store.saveCheckpoint()
    assert.equal(second.label, "Market Gate · Turn 1")

    const listed = store.listCheckpoints()
    assert.equal(listed.length, 2)
    assert.equal(listed[0].id, second.id)
    assert.equal(listed[1].id, first.id)

    // Load first checkpoint -> restores exact prior state AND creates a safety backup
    const loaded = store.loadCheckpoint(first.id)
    assert.ok(loaded.backup)
    assert.equal(loaded.backup.kind, "backup")
    assert.equal(store.state!.turns[0].characters[0].hitPoints, 12)
    assert.deepEqual(store.state!.rolls, {})
    assert.equal(store.state!.adventure.worldState?.flags?.metGuard, true)
    assert.equal(store.state!.adventure.crime, undefined)

    // Loading the safety backup brings back the state right before reload
    store.loadCheckpoint(loaded.backup.id)
    assert.equal(store.state!.turns[0].characters[0].hitPoints, 3)
    assert.deepEqual(store.state!.rolls["turn-1:branka"], [4])

    // Delete removes a checkpoint and rejects missing ids
    store.deleteCheckpoint(second.id)
    assert.ok(!store.listCheckpoints().some((c) => c.id === second.id))
    assert.throws(() => store.deleteCheckpoint("nonexistent"), /no longer saved/i)
  } finally {
    cleanup()
  }
})

test("rewindToTurn restores exact earlier turn snapshot and handles legacy saves without auto snapshots", async () => {
  const { store, cleanup } = setup()
  try {
    const start = makeSave()
    store.replace(start)
    // Commit turn 2 via commitWikiTurnAdvance
    const t2 = await store.commitWikiTurnAdvance({
      adventureId: start.adventure._id,
      expectedCurrentTurnId: "turn-1",
      expectedCurrentEncounterId: "enc-1",
      nextEncounterId: "enc-1",
      title: "Market Gate",
      story: [{ kind: "narration", by: { step: "round" }, text: "Round two begins." }],
      characters: start.turns[0].characters.map((c) => ({ ...c, hitPoints: 5, healthPercent: 42 })),
      order: 2,
      worldState: { flags: { alarmRaised: true }, deadNpcs: {}, factions: {}, attitudes: {} },
    })
    assert.equal(store.state!.turns.length, 2)
    assert.equal(store.state!.adventure.currentTurnId, t2.turnId)
    assert.equal(store.state!.adventure.worldState?.flags?.alarmRaised, true)

    // Rewind to turn 1 using auto snapshot
    const rewound = store.rewindToTurn("turn-1")
    assert.ok(rewound.backup)
    assert.equal(store.state!.turns.length, 1)
    assert.equal(store.state!.adventure.currentTurnId, "turn-1")
    assert.equal(store.state!.turns[0].characters[0].hitPoints, 12)
    assert.equal(store.state!.adventure.worldState?.flags?.alarmRaised, undefined)

    // Legacy fallback: clear auto snapshots and rewind from turn 2 to turn 1
    store.loadCheckpoint(rewound.backup.id)
    assert.equal(store.state!.turns.length, 2)
    store.db.exec("DELETE FROM checkpoints WHERE kind='auto'")
    store.rewindToTurn("turn-1")
    assert.equal(store.state!.turns.length, 1)
    assert.equal(store.state!.adventure.currentTurnId, "turn-1")
    assert.equal(store.state!.turns[0].characters[0].hitPoints, 12)
  } finally {
    cleanup()
  }
})

test("corrupted checkpoint JSON or schema fails safely without overwriting live save", () => {
  const { store, cleanup } = setup()
  try {
    store.replace(makeSave())
    const cp = store.saveCheckpoint("Good slot")

    // Corrupt JSON payload directly in SQLite
    store.db.prepare("UPDATE checkpoints SET json=? WHERE id=?").run("{not valid json", cp.id)
    assert.throws(() => store.loadCheckpoint(cp.id), /corrupted/i)
    assert.equal(store.state!.turns[0].characters[0].hitPoints, 12)

    // Corrupt version / missing turn
    store.db.prepare("UPDATE checkpoints SET json=? WHERE id=?").run(JSON.stringify({ version: 99, adventure: { _id: "adv-1", currentTurnId: "turn-1" }, turns: [], rolls: {} }), cp.id)
    assert.throws(() => store.loadCheckpoint(cp.id), /newer version/i)

    store.db.prepare("UPDATE checkpoints SET json=? WHERE id=?").run(JSON.stringify({ version: 1, adventure: { _id: "adv-1", currentTurnId: "missing" }, turns: [], rolls: {} }), cp.id)
    assert.throws(() => store.loadCheckpoint(cp.id), /corrupted/i)
    // Live save remained intact
    assert.equal(store.state!.adventure.currentTurnId, "turn-1")
  } finally {
    cleanup()
  }
})

test("Honour Mode enforces single-save lock until wipe, and permanently preserves Dishonoured state on reload", async () => {
  const { store, cleanup } = setup()
  try {
    store.replace(makeDifficultySave("honour"))
    // Active Honour Mode refuses manual save slots, loading, and rewinding, and skips auto turn snapshots
    assert.equal(store.listCheckpoints({ includeAuto: true }).length, 0)
    assert.throws(() => store.saveCheckpoint("Cheeky save"), /Honour Mode uses a single save/i)
    assert.throws(() => store.loadCheckpoint("any"), /Honour Mode uses a single save/i)
    assert.throws(() => store.rewindToTurn("turn-1"), /Honour Mode uses a single save/i)

    // Party wipes -> Dishonoured flag recorded permanently via patchAdventure
    await store.patchAdventure({
      adventureId: "adv-1",
      patch: { honour: { failed: true, failedAt: 55555, failedEncounterId: "enc-1", failedTurnOrder: 1 } },
    })
    assert.equal(store.state!.honour?.failed, true)
    assert.equal(store.saves()[0].honour?.failed, true)

    // Now Dishonoured: manual save slots & reload are unlocked
    const cp = store.saveCheckpoint("After dishonour")
    assert.equal(cp.kind, "manual")

    // Even if a stored checkpoint lacked the failed flag, reloading preserves Dishonoured permanently
    const withoutFailed = structuredClone(store.state!)
    delete withoutFailed.honour
    delete withoutFailed.adventure.honour
    store.db.prepare("UPDATE checkpoints SET json=? WHERE id=?").run(JSON.stringify(withoutFailed), cp.id)

    store.loadCheckpoint(cp.id)
    assert.equal(store.state!.honour?.failed, true)
    assert.equal(store.state!.adventure.honour?.failed, true)
  } finally {
    cleanup()
  }
})

test("desktop game() RPC exposes start with difficulty and checkpoint commands", async () => {
  const { store, cleanup } = setup()
  try {
    const run = game(store, packs, failLlm)
    await run({ kind: "start", provider: "claude", difficulty: "tactician" })
    assert.equal(store.state!.difficulty, "tactician")
    assert.equal(store.state!.adventure.difficulty, "tactician")
    assert.equal(store.saves()[0].difficulty, "tactician")

    await run({ kind: "saveCheckpoint", label: "Before the gate" })
    const cps = store.listCheckpoints()
    assert.equal(cps.length, 1)
    assert.equal(cps[0].label, "Before the gate")

    await run({ kind: "listCheckpoints" })
    await run({ kind: "loadCheckpoint", id: cps[0].id })
    await run({ kind: "deleteCheckpoint", id: cps[0].id })
    assert.ok(!store.listCheckpoints().some((c) => c.id === cps[0].id))

    // Starting an Honour run locks checkpoint RPCs
    await run({ kind: "start", provider: "claude", difficulty: "honour", replace: true })
    assert.equal(store.state!.difficulty, "honour")
    await assert.rejects(() => run({ kind: "saveCheckpoint", label: "Nope" }), /Honour Mode uses a single save/i)
  } finally {
    cleanup()
  }
})
