import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import type { Llm } from "@d20/gm-core"
import { conditionWords, withCondition } from "@d20/gm-core/sheet/conditions"
import { stable, killed, withDamage, withHealing, withHitPointsBy } from "@d20/gm-core/sheet/death"
import { longRest } from "@d20/gm-core/sheet/rest"
import { type CrimeRuntimeState, jailed } from "@d20/gm-core/story/crime-state"
import { quietProgressionSchema } from "@d20/gm-core/orchestration/advance-turn"
import { adventurePatchSchema } from "@d20/gm-core/wiki-adventures/adventure-patch"
import { z } from "zod"
import { strictModelSchema } from "./strict-state.mjs"
import { characterInfo } from "../src/character-info"
import { applyCharacterUpdates, characterState, desktopPatchSchema, nextCharacterState } from "./characters"
import { game, type Packs } from "./game"
import { judgeSays } from "./judged-way"
import { schemaLlm } from "./llm"
import { LocalStore } from "./store"

const packs: Packs = JSON.parse(readFileSync(new URL("../src-tauri/resources/packs.json", import.meta.url), "utf8"))
const pack = packs["welcome-to-kordavos"]
console.log = console.warn = console.error = () => {}
const unused = async (): Promise<never> => {
  throw new Error("Unexpected model request")
}
const offline: Llm = { generateText: unused, generateObject: unused }
async function setup() {
  const dir = mkdtempSync(join(tmpdir(), "d20-character-state-"))
  const path = join(dir, "save.sqlite")
  let store = new LocalStore(path, pack.artifacts.graph.encounterTransitions)
  await game(store, packs, offline)({ kind: "start", provider: "claude", party: ["branka-stoneveil", "milos-radan", "thalbern"].map((id) => ({ id, ai: false })) })
  // Past the line, to Garlan's table, so the scene has an NPC.
  await advance(store, {}, "the-front-of-the-line")
  const pc = store.current().characters.find((c) => c.name.startsWith("Milos"))!
  const giver = store.current().characters.find((c) => c.name.startsWith("Branka"))!
  const npc = store.current().characters.find((c) => c.type === "npc")!
  pc.equipment = [{ name: "Potion" }, { name: "Potion" }]
  pc.effects = [
    { name: "Fatigue", description: "Tired", duration: 1 },
    { name: "Ward", description: "Protected", duration: 3 },
  ]
  // Milos has cast one of his two level 1 spells.
  pc.spellSlots = [1]
  pc.rollRequired = { check: { kind: "skill", skill: "persuasion" }, rollType: "Persuasion", difficulty: 10, modifier: 4, mode: "normal" }
  pc.rollResult = 14
  giver.equipment = [{ name: "Rope", description: "Ten metres" }]
  store.save()
  return {
    get store() {
      return store
    },
    path,
    pc: structuredClone(pc),
    giver: structuredClone(giver),
    npc: structuredClone(npc),
    reopen() {
      store.close()
      store = new LocalStore(path, pack.artifacts.graph.encounterTransitions)
    },
    close() {
      store.close()
      rmSync(dir, { recursive: true, force: true })
    },
  }
}

function complete(store: LocalStore) {
  store.current().characters.forEach((c) => {
    c.hasReplied = true
    c.isComplete = true
  })
  store.save()
}
async function advance(store: LocalStore, patch: unknown, encounter = store.current().encounterId) {
  complete(store)
  let prompt = ""
  const llm: Llm = {
    generateText: unused,
    async generateObject({ schema, prompt: text }) {
      prompt = text
      return { object: schema.parse({ nextEncounterId: encounter, beats: [{ kind: "narration", text: "The party continues." }], adventurePatch: patch }) }
    },
  }
  await game(store, packs, llm)({ kind: "continue", turnId: store.current()._id })
  return prompt
}
const byId = (store: LocalStore, id: string) => store.current().characters.find((c) => c.id === id)!
// Hit points are the engine's, and a round's patch cannot set them, so a test sets them on the stored character.
function setCharacter(store: LocalStore, id: string, change: (c: ReturnType<typeof byId>) => ReturnType<typeof byId>) {
  const c = byId(store, id)
  Object.assign(c, change(c))
  store.save()
}

test("real turns transfer items, apply conditions/spell use, preserve history and resume without duplication", async () => {
  const t = await setup()
  try {
    setCharacter(t.store, t.pc.id, (c) => withHitPointsBy(c, 6))
    setCharacter(t.store, t.npc.id, (c) => withHitPointsBy(c, 15))
    // Conditions are the engine's too. The round's patch may end one its events ended, and gives none.
    setCharacter(t.store, t.pc.id, (c) => withCondition(withCondition(c, { id: "poisoned" }).character, { id: "restrained" }).character)
    complete(t.store)
    const before = structuredClone(t.store.current())
    const prompt = await advance(t.store, {
      characterUpdates: [
        {
          characterId: t.pc.id,
          conditionsEnded: ["poisoned"],
          inventoryChanges: [
            { op: "remove", name: "potion" },
            { op: "add", name: "Rope", description: "Ten metres" },
            { op: "add", name: "Gate token" },
          ],
          effectChanges: [{ op: "set", name: "Blessing", description: "Steady hands", duration: 2 }],
        },
        { characterId: t.giver.id, inventoryChanges: [{ op: "remove", name: "Rope" }] },
        { characterId: t.npc.id, inventoryChanges: [{ op: "add", name: "Ribbon" }] },
      ],
    })
    assert.match(prompt, /CURRENT SAVED CHARACTER STATE/)
    assert.match(prompt, /"name":"Potion"/)
    // The save counts slots spent, and the game master is sent the ones left. A Cleric of level 1 has two.
    assert.match(prompt, /"spellSlotsLeft":\[1,0,0,0,0,0,0,0,0\]/)
    assert.doesNotMatch(prompt, /"spellSlots":|"featureUses":/)
    assert.deepEqual(t.store.state!.turns[1], before)
    const c = byId(t.store, t.pc.id)
    // Milos has 9 hit points, set to 6 above, and 6 of 9 shows as 67%.
    assert.deepEqual([c.hitPoints, c.healthPercent], [6, 67])
    assert.deepEqual(c.conditions, [{ id: "restrained" }])
    assert.deepEqual(
      c.equipment!.map((e) => e.name),
      ["Potion", "Rope", "Gate token"]
    )
    assert.deepEqual(byId(t.store, t.giver.id).equipment, [])
    assert.deepEqual(
      c.effects!.map((e) => [e.name, e.duration]),
      [
        ["Ward", 2],
        ["Blessing", 2],
      ]
    )
    // A slot spent stays spent while the encounter lasts.
    assert.deepEqual(c.spellSlots, [1])
    assert.equal(c.rollRequired, undefined)
    assert.equal(c.rollResult, undefined)
    const snapshot = JSON.stringify(t.store.state)
    await assert.rejects(() => game(t.store, packs, offline)({ kind: "continue", turnId: before._id }), /already advanced/)
    assert.equal(JSON.stringify(t.store.state), snapshot)
    t.reopen()
    assert.equal(JSON.stringify(t.store.state), snapshot)

    const card = characterInfo(byId(t.store, t.pc.id), undefined, null, undefined)
    const cardText = [card.conditions ?? "", ...card.details!.flatMap((section) => section.items)].join("\n")
    for (const text of ["Restrained", "Gate token", "Rope. Ten metres", "Blessing, 2 rounds left"]) assert.ok(cardText.includes(text), text)

    await advance(t.store, { characterUpdates: [{ characterId: t.pc.id, conditionsEnded: ["restrained"], effectChanges: [{ op: "remove", name: "Blessing" }] }] }, "the-harvest-festival")
    const festival = byId(t.store, t.pc.id)
    assert.equal(festival.hitPoints, 6, "premade health must not replace live health")
    assert.equal(festival.conditions, undefined)
    assert.deepEqual(festival.equipment, c.equipment, "equipment must survive the encounter change")
    assert.deepEqual(
      festival.effects!.map((e) => [e.name, e.duration]),
      [["Ward", 1]]
    )
    assert.deepEqual(festival.spellSlots, [1], "a spent slot stays spent across an encounter change: only a rest gives it back")
    assert.equal(longRest(festival).character.spellSlots, undefined, "a Long Rest gives the slot back")
    assert.equal(
      t.store.current().characters.some((c) => c.id === t.npc.id),
      false
    )
    // Garlan is a Guard Captain with 75 hit points, set to 15 above, and 15 of 75 shows as 20%.
    assert.deepEqual([t.store.state!.characterStates![t.npc.id].hitPoints, t.store.state!.characterStates![t.npc.id].healthPercent], [15, 20])
    t.reopen()
    await advance(t.store, {})
    assert.deepEqual(byId(t.store, t.pc.id).effects, [])
    assert.equal(byId(t.store, t.pc.id).hitPoints, 6)
    const returned = nextCharacterState({ current: t.store.current().characters, next: [t.npc], remembered: t.store.state!.characterStates!, updates: [], encounterChanged: true })
    assert.equal(returned.characters[0].hitPoints, 15)
    assert.ok(returned.characters[0].equipment!.some((e) => e.name === "Ribbon"))
    // A new encounter ends Prone and keeps Poisoned. A new round of the same encounter keeps both.
    const worn = { ...byId(t.store, t.pc.id), conditions: [{ id: "prone" as const, turns: 2 }, { id: "poisoned" as const }] }
    const carry = (encounterChanged: boolean) => nextCharacterState({ current: [worn], next: [worn], remembered: {}, updates: [], encounterChanged }).characters[0].conditions
    assert.deepEqual(carry(true), [{ id: "poisoned" }])
    assert.deepEqual(carry(false), [{ id: "prone", turns: 1 }, { id: "poisoned" }])
    // Hidden by the Hide action: still hidden where the core kept them so on the next encounter, the same set, and out
    // of hiding where it did not.
    const hid = { ...byId(t.store, t.pc.id), conditions: [{ id: "invisible" as const }] }
    const { conditions: _, ...shown } = hid
    const hidden = (next: typeof hid) => nextCharacterState({ current: [hid], next: [next], remembered: {}, updates: [], encounterChanged: true }).characters[0].conditions
    assert.deepEqual(hidden(hid), [{ id: "invisible" }])
    assert.equal(hidden(shown as typeof hid), undefined)
    // What the core changed on the way in is kept: a Long Rest as the encounter opens brings the hero back to full, where
    // the remembered 6 of the last turn used to win and the rest was told but lost.
    const hurt = byId(t.store, t.pc.id)
    const dying = { ...hurt, hitPoints: 0, healthPercent: 0, deathSaves: { successes: 2, failures: 0 } }
    for (const next of [stable(dying), killed(dying)]) {
      const saved = nextCharacterState({ current: [dying], next: [next], remembered: {}, updates: [], encounterChanged: true })
      assert.equal(saved.characters[0].isComplete, true)
      assert.deepEqual(saved.characterStates[hurt.id].deathSaves, next.deathSaves)
      assert.equal(saved.characters[0].dead, next.dead)
    }
    const rested = longRest(hurt).character
    assert.ok(rested.hitPoints! > hurt.hitPoints!)
    const after = nextCharacterState({ current: [hurt], next: [rested], remembered: { [hurt.id]: characterState(hurt) }, updates: [], encounterChanged: true }).characters[0]
    assert.equal(after.hitPoints, rested.hitPoints)
    assert.equal(after.healthPercent, 100)
  } finally {
    t.close()
  }
})

test("the story ends when every hero is dead", async () => {
  const t = await setup()
  try {
    // One hero dead: the others play on.
    const [first, ...rest] = t.store.current().characters.filter((c) => c.type === "pc")
    setCharacter(t.store, first.id, (c) => killed(c))
    await advance(t.store, {})
    assert.equal(t.store.state!.adventure.status, "active")
    // The last of them dead: no one is left to take a turn, and the adventure is over.
    for (const hero of rest) setCharacter(t.store, hero.id, (c) => killed(c))
    await advance(t.store, {})
    assert.equal(t.store.state!.adventure.status, "completed")
  } finally {
    t.close()
  }
})

test("refreshes do not stack effects, fallen PCs stay on the sheet, and later healing clears death", async () => {
  const t = await setup()
  try {
    // Milos takes 9, all his hit points, from the engine.
    setCharacter(t.store, t.pc.id, (c) => withDamage(c, 9).character)
    await advance(t.store, { characterUpdates: [{ characterId: t.pc.id, effectChanges: [{ op: "set", name: "Ward", description: "Stronger ward", duration: 4 }] }] })
    // Milos drops to 0 and is dying, and his next turn is a Death Saving Throw.
    assert.deepEqual(
      [byId(t.store, t.pc.id).dead, conditionWords(byId(t.store, t.pc.id)).includes("Unconscious"), byId(t.store, t.pc.id).isComplete, byId(t.store, t.pc.id).rollRequired?.rollType],
      [undefined, true, false, "Death Saving Throw"]
    )
    await advance(t.store, {})
    assert.deepEqual([byId(t.store, t.pc.id).hitPoints, byId(t.store, t.pc.id).healthPercent], [0, 0])
    assert.deepEqual(byId(t.store, t.pc.id).effects, [{ name: "Ward", description: "Stronger ward", duration: 3 }])
    // The engine heals him for 4.
    setCharacter(t.store, t.pc.id, (c) => withHealing(c, 4))
    await advance(t.store, { characterUpdates: [] })
    assert.equal(byId(t.store, t.pc.id).isComplete, false)
    assert.deepEqual([byId(t.store, t.pc.id).dead, conditionWords(byId(t.store, t.pc.id)).includes("Unconscious")], [undefined, false])
    // Healed from 0 by 4, and 4 of Milos's 9 shows as 44%.
    assert.deepEqual([byId(t.store, t.pc.id).hitPoints, byId(t.store, t.pc.id).healthPercent], [4, 44])
  } finally {
    t.close()
  }
})

test("invalid character patches cannot partly advance, mutate the save, or fall back to summary-only", async () => {
  const t = await setup()
  try {
    complete(t.store)
    const before = JSON.stringify(t.store.state)
    const invalid = [
      [{ characterId: "unknown", conditionsEnded: ["prone"] }],
      // Conditions, death and flight are the engine's: a patch cannot give a condition, kill or mark anyone fled.
      [{ characterId: t.pc.id, status: "Poisoned" }],
      [{ characterId: t.pc.id, conditions: [{ id: "poisoned" }] }],
      [{ characterId: t.pc.id, conditionsGiven: ["poisoned"] }],
      [{ characterId: t.pc.id, dead: true }],
      [{ characterId: t.pc.id, fled: true }],
      [{ characterId: t.pc.id, conditionsEnded: ["wounded"] }],
      // Hit points are the engine's: a patch that sets health is refused.
      [{ characterId: t.pc.id, inventoryChanges: ["receives a shield"] }],
      [
        {
          characterId: t.pc.id,
          inventoryChanges: [
            { op: "add", name: "Shield" },
            { op: "remove", name: "Missing sword" },
          ],
        },
      ],
      // Spells and their slots are the engine's: a patch can mark none cast or restored.
      [{ characterId: t.pc.id, spellUseChanges: [{ name: "Light", isUsed: true }] }],
      [{ characterId: t.pc.id, spellSlots: [0] }],
      [{ characterId: t.pc.id, effectChanges: [{ op: "remove", name: "Absent" }] }],
      [{ characterId: t.pc.id, effectChanges: [{ op: "set", name: "Ward", description: "Invalid", duration: 0 }] }],
      [{ characterId: t.pc.id, healthPercent: 50 }],
      [{ characterId: t.pc.id, conditionsEnded: ["prone"], unrecognizedField: true }],
      [
        { characterId: t.pc.id, conditionsEnded: ["prone"] },
        { characterId: t.pc.id, conditionsEnded: ["poisoned"] },
      ],
    ]
    for (const characterUpdates of invalid) {
      await assert.rejects(() => advance(t.store, { summaryDelta: "Must not commit", characterUpdates }))
      assert.equal(JSON.stringify(t.store.state), before)
      t.reopen()
      assert.equal(JSON.stringify(t.store.state), before)
    }
  } finally {
    t.close()
  }
})

test("CLI correction retains every typed operation and rejects invented references before persistence", async () => {
  const t = await setup()
  try {
    const valid = {
      characterUpdates: [
        {
          characterId: t.pc.id,
          inventoryChanges: [
            { op: "add", name: "Token" },
            { op: "remove", name: "Potion" },
          ],
          effectChanges: [
            { op: "set", name: "Blessing", description: "Calm", duration: 2 },
            { op: "remove", name: "Fatigue" },
          ],
        },
      ],
    }
    assert.deepEqual(strictModelSchema(adventurePatchSchema).parse(valid), valid)
    assert.deepEqual(adventurePatchSchema.parse(desktopPatchSchema.parse(valid)), valid)
    const prompts: string[] = []
    const llm = schemaLlm(
      async (prompt) => {
        prompts.push(prompt)
        return JSON.stringify({ adventurePatch: prompts.length === 1 ? { characterUpdates: [{ characterId: t.pc.id, inventoryChanges: [{ op: "remove", name: "Missing sword" }] }] } : valid })
      },
      (patch) => {
        applyCharacterUpdates(t.store.current().characters, patch.characterUpdates)
      }
    )
    const result = await llm.generateObject({ prompt: "Resolve the turn", schema: z.object({ adventurePatch: z.unknown() }) })
    assert.equal(prompts.length, 2)
    assert.match(prompts[1], /does not have Missing sword/)
    assert.deepEqual(result.object.adventurePatch, valid)
    assert.deepEqual(t.store.current().characters.find((c) => c.id === t.pc.id)!.equipment, t.pc.equipment)
    const legacy = { characterUpdates: [{ characterId: t.pc.id, inventoryChanges: ["gained a token"] }] }
    assert.deepEqual(adventurePatchSchema.parse(legacy), legacy, "historical prose remains readable")
    assert.throws(() => desktopPatchSchema.parse(legacy), "new desktop writes require explicit changes")
    let omitted = 0
    const incomplete = schemaLlm(async () => {
      omitted++
      return JSON.stringify({ adventurePatch: { summaryDelta: "Forgot the state review" } })
    })
    await assert.rejects(() => incomplete.generateObject({ prompt: "Resolve the turn", schema: z.object({ adventurePatch: z.unknown().optional() }) }), /invalid response twice/)

    // A round left on a question names no hero changes, so leaving them out means none and costs no second ask. Bad ones still do.
    let asks = 0
    const quiet = (adventurePatch: unknown) =>
      schemaLlm(async () => {
        asks++
        return JSON.stringify({ nextEncounterId: "the-gates-of-kordavos", knowledge: [], summary: "Garlan asked.", adventurePatch })
      })
    for (const patch of [undefined, {}, { summaryDelta: "Garlan asked." }]) {
      asks = 0
      const { object } = await quiet(patch).generateObject({ prompt: "End the round", schema: quietProgressionSchema })
      assert.equal(asks, 1)
      assert.deepEqual((object.adventurePatch as { characterUpdates: unknown }).characterUpdates, [])
    }
    const { object: kept } = await quiet(valid).generateObject({ prompt: "End the round", schema: quietProgressionSchema })
    assert.deepEqual(kept.adventurePatch, valid, "changes it does give are kept")
    asks = 0
    await assert.rejects(() => quiet({ characterUpdates: "none" }).generateObject({ prompt: "End the round", schema: quietProgressionSchema }), /invalid response twice/)
    assert.equal(asks, 2)
    assert.equal(omitted, 2, "even a no-change response must explicitly review character updates")
  } finally {
    t.close()
  }
})

test("the next round opens on its focus moment, written with the turn itself", async () => {
  const t = await setup()
  try {
    complete(t.store)
    const turn = t.store.current()
    const focus = { id: t.giver.id, kind: "npc" as const, label: "The guard", pulled: [t.pc.id] }
    const { turnId } = await t.store.commitWikiTurnAdvance({
      adventureId: turn.adventureId,
      expectedCurrentTurnId: turn._id,
      expectedCurrentEncounterId: turn.encounterId,
      nextEncounterId: turn.encounterId,
      title: turn.title,
      story: [],
      characters: turn.characters,
      order: turn.order + 1,
      focus,
    })
    assert.deepEqual(t.store.state?.turns.find((row) => row._id === turnId)?.focus, focus)
  } finally {
    t.close()
  }
})

test("a party let out of the watchhouse goes back where it was taken, though no encounter authors that way", async () => {
  const t = await setup()
  try {
    const go = async (nextEncounterId: string, crime?: CrimeRuntimeState) => {
      complete(t.store)
      const turn = t.store.current()
      return t.store.commitWikiTurnAdvance({
        adventureId: turn.adventureId,
        expectedCurrentTurnId: turn._id,
        expectedCurrentEncounterId: turn.encounterId,
        nextEncounterId,
        title: turn.title,
        story: [],
        characters: turn.characters,
        order: turn.order + 1,
        ...(crime ? { crime } : {}),
      })
    }
    await go("the-harvest-festival")
    await go("kordavos-watchhouse-cell", jailed(undefined, "the-harvest-festival"))
    await assert.rejects(() => go("clan-conflict"), /Illegal encounter transition/)
    await go("the-harvest-festival")
    assert.equal(t.store.current().encounterId, "the-harvest-festival")
  } finally {
    t.close()
  }
})

test("storage validates the whole patch before writing and a duplicate commit cannot replay changes", async () => {
  const t = await setup()
  try {
    complete(t.store)
    const turn = t.store.current()
    const args = {
      adventureId: turn.adventureId,
      expectedCurrentTurnId: turn._id,
      expectedCurrentEncounterId: turn.encounterId,
      nextEncounterId: turn.encounterId,
      title: turn.title,
      story: [{ kind: "narration" as const, by: { step: "round" as const }, text: "The guard gives Milos a token." }],
      characters: turn.characters,
      order: turn.order + 1,
    }
    const before = JSON.stringify(t.store.state)
    await assert.rejects(
      () =>
        t.store.commitWikiTurnAdvance({
          ...args,
          adventurePatch: {
            characterUpdates: [
              { characterId: t.pc.id, inventoryChanges: [{ op: "add", name: "Token" }] },
              { characterId: t.giver.id, inventoryChanges: [{ op: "remove", name: "Absent" }] },
            ],
          },
        }),
      /does not have/
    )
    assert.equal(JSON.stringify(t.store.state), before)
    t.reopen()
    assert.equal(JSON.stringify(t.store.state), before)
    const patch = { characterUpdates: [{ characterId: t.pc.id, inventoryChanges: [{ op: "add" as const, name: "Token" }] }] }
    await t.store.commitWikiTurnAdvance({ ...args, adventurePatch: patch })
    const accepted = JSON.stringify(t.store.state)
    await assert.rejects(() => t.store.commitWikiTurnAdvance({ ...args, adventurePatch: patch }), /already advanced/)
    assert.equal(JSON.stringify(t.store.state), accepted)
    assert.equal(byId(t.store, t.pc.id).equipment!.filter((e) => e.name === "Token").length, 1)
  } finally {
    t.close()
  }
})

test("sceneFacts persist across continuing rounds and quiet round-ends, and clear on a new set", async () => {
  const t = await setup()
  try {
    // Round-end GM records two scene facts; both persist across SQLite reopen.
    complete(t.store)
    const writeFacts: Llm = {
      generateText: unused,
      async generateObject({ schema }) {
        return {
          object: schema.parse({
            nextEncounterId: t.store.current().encounterId,
            beats: [{ kind: "narration", text: "Garlan taps the ledger." }],
            sceneFacts: [
              { id: "garlan-ledger", text: "Garlan has opened the gate ledger." },
              { id: "guards-alert", text: "Two gate guards have stepped forward." },
            ],
            adventurePatch: {},
          }),
        }
      },
    }
    await game(t.store, packs, writeFacts)({ kind: "continue", turnId: t.store.current()._id })
    t.reopen()
    assert.deepEqual(t.store.current().sceneFacts, [
      { id: "garlan-ledger", text: "Garlan has opened the gate ledger." },
      { id: "guards-alert", text: "Two gate guards have stepped forward." },
    ])

    // Quiet round-end (turn ends on an NPC question): updates one fact and clears the other.
    t.store.current().story.push({ kind: "line", by: { step: "npc", character: t.npc.id }, speaker: t.npc.id, text: "Will you pay the toll?" })
    complete(t.store)
    let quietPrompt = ""
    const quietUpdate: Llm = {
      generateText: unused,
      async generateObject({ schema, prompt }) {
        quietPrompt = prompt
        return {
          object: schema.parse({
            nextEncounterId: t.store.current().encounterId,
            knowledge: [],
            summary: "Garlan waits for the toll.",
            sceneFacts: [{ id: "garlan-ledger", text: "Garlan holds his pen poised over the open ledger." }],
            clearSceneFacts: ["guards-alert"],
          }),
        }
      },
    }
    await game(t.store, packs, quietUpdate)({ kind: "continue", turnId: t.store.current()._id })
    assert.match(quietPrompt, /SETTLED IN THIS SCENE/)
    assert.match(quietPrompt, /\[garlan-ledger\]/)
    assert.deepEqual(t.store.current().sceneFacts, [{ id: "garlan-ledger", text: "Garlan holds his pen poised over the open ledger." }])

    // Transitioning to a different set clears sceneFacts.
    await advance(t.store, {}, "the-harvest-festival")
    assert.equal(t.store.current().sceneFacts, undefined)
  } finally {
    t.close()
  }
})

test("Open Spotlight skips deck NPCs on private hidden beats and passes Previous Round plus SETTLED IN THIS SCENE without leaking", async () => {
  const dir = mkdtempSync(join(tmpdir(), "d20-scene-state-"))
  const cargo = packs["covert-cargo"]
  const store = new LocalStore(join(dir, "save.sqlite"), cargo.artifacts.graph.encounterTransitions)
  try {
    await game(store, packs, offline)({ kind: "start", provider: "claude", adventure: "covert-cargo" })
    const r1 = store.current()
    const poppen = r1.characters.find((c) => c.name.startsWith("Poppen"))!
    const lyra = r1.characters.find((c) => c.name.startsWith("Lyra"))!
    const silas = r1.characters.find((c) => c.name === "Silas")!
    const reinhard = r1.characters.find((c) => c.name === "Reinhard")!
    // Seed Round 1 with Poppen's private hiding beat and Silas's public nod to Reinhard.
    r1.story.push(
      { kind: "action", by: { step: "reply", character: poppen.id }, actor: poppen.id, text: "Poppen crouches unseen behind the crate.", private: true },
      { kind: "action", by: { step: "npc", character: silas.id }, actor: silas.id, target: reinhard.id, text: "Silas gives Reinhard a single slow nod." }
    )
    complete(store)
    const advanceToR2: Llm = {
      generateText: unused,
      async generateObject({ schema }) {
        return {
          object: schema.parse({
            nextEncounterId: r1.encounterId,
            beats: [],
            sceneFacts: [{ id: "silas-nod", text: "Silas has given Reinhard the nod." }],
            adventurePatch: {},
          }),
        }
      },
    }
    await game(store, packs, judgeSays({}, advanceToR2))({ kind: "continue", turnId: r1._id })
    const r2 = store.current()
    assert.equal(r2.mode, "exploration")

    // 1. Poppen takes a private stay-hidden beat -> 0 NPC model calls should run when continuing.
    let npcCalls = 0
    const hiddenBeatLlm: Llm = judgeSays({}, {
      generateText: unused,
      async generateObject({ schema, prompt }) {
        const shape = schema instanceof z.ZodObject ? schema.shape : {}
        if ("actionSummary" in shape) npcCalls++
        if ("check" in shape) return { object: schema.parse({ check: "none" }) }
        if ("beats" in shape && prompt.includes("The player's words")) {
          return { object: schema.parse({ beats: [{ kind: "action", who: poppen.id, text: "Poppen stays hidden and silent.", private: true }] }) }
        }
        return { object: schema.parse({ met: false }) }
      },
    })
    await game(store, packs, hiddenBeatLlm)({ kind: "reply", turnId: r2._id, characterId: poppen.id, text: "Poppen stays hidden and silent." })
    await game(store, packs, hiddenBeatLlm)({ kind: "continue", turnId: r2._id })
    assert.equal(npcCalls, 0, "private hidden beat must not wake deck NPCs")

    // 2. Lyra takes an open unaddressed beat -> exactly 1 lead NPC acts (not all 3), sees Silas's R1 nod and sceneFacts, never sees Poppen.
    const npcPrompts: string[] = []
    const openBeatLlm: Llm = judgeSays({}, {
      generateText: unused,
      async generateObject({ schema, prompt }) {
        const shape = schema instanceof z.ZodObject ? schema.shape : {}
        if ("actionSummary" in shape) {
          npcPrompts.push(prompt)
          return { object: schema.parse({ actionSummary: "Waits.", beats: [{ kind: "action", who: reinhard.id, text: "Reinhard watches Lyra." }], actionType: "pass" }) }
        }
        if ("check" in shape) return { object: schema.parse({ check: "none" }) }
        if ("beats" in shape && prompt.includes("The player's words")) {
          return { object: schema.parse({ beats: [{ kind: "action", who: lyra.id, text: "Lyra studies the crate seams." }] }) }
        }
        return { object: schema.parse({ met: false }) }
      },
    })
    await game(store, packs, openBeatLlm)({ kind: "reply", turnId: r2._id, characterId: lyra.id, text: "Lyra studies the crate seams." })
    // Call continue twice: first runs the single lead NPC, second skips the remaining two unaddressed NPCs.
    await game(store, packs, openBeatLlm)({ kind: "continue", turnId: r2._id })
    await game(store, packs, openBeatLlm)({ kind: "continue", turnId: r2._id })
    assert.equal(npcPrompts.length, 1, "unaddressed open beat must wake at most one lead NPC")
    assert.match(npcPrompts[0], /SETTLED IN THIS SCENE/)
    assert.match(npcPrompts[0], /Silas has given Reinhard the nod\./)
    assert.match(npcPrompts[0], /Previous Round \(/)
    assert.match(npcPrompts[0], /Silas gives Reinhard a single slow nod\./)
    assert.doesNotMatch(npcPrompts[0], /crouches unseen behind the crate/)
  } finally {
    store.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test("one Stable hero wakes by the adventure clock with conscious companions, even after reloading", async () => {
  const t = await setup()
  try {
    const id = t.pc.id
    setCharacter(t.store, id, stable)
    const start = t.store.state!.adventure.clock?.seconds ?? 0
    await advance(t.store, {})
    t.reopen()
    const deadline = byId(t.store, id).deathSaves?.wakeAtSeconds
    assert.ok(deadline && deadline >= start + 3600 && deadline <= start + 14400)
    assert.equal(byId(t.store, id).hitPoints, 0)
    assert.equal(byId(t.store, id).rollRequired, undefined)
    t.store.state!.adventure.clock = { seconds: deadline - 60 }
    await advance(t.store, {})
    const awake = byId(t.store, id)
    assert.equal(awake.hitPoints, 1)
    assert.equal(awake.deathSaves, undefined)
    assert.equal(awake.isComplete, false)
  } finally {
    t.close()
  }
})

test("the downtime before the ball lets a Stable hero wake and take the full Long Rest", async () => {
  const t = await setup()
  try {
    const id = t.pc.id
    t.store.current().encounterId = "the-ambush"
    const start = t.store.state!.adventure.clock?.seconds ?? 0
    setCharacter(t.store, id, (c) => ({
      ...stable(c), hitDiceUsed: 1, deathSaves: { successes: 0, failures: 0, stable: true, wakeAtSeconds: start + 4 * 3600 },
    }))
    await advance(t.store, {}, "entry-to-the-ball")
    t.reopen()
    assert.equal(t.store.current().encounterId, "entry-to-the-ball")
    assert.ok(t.store.state!.adventure.clock!.seconds >= start + 12 * 3600)
    const rested = byId(t.store, id)
    assert.equal(rested.healthPercent, 100)
    assert.equal(rested.deathSaves, undefined)
    assert.equal(rested.hitDiceUsed ?? 0, 0)
    assert.equal(rested.spellSlots?.[0] ?? 0, 0)
  } finally {
    t.close()
  }
})

test("an NPC who fled an earlier encounter is not stuck fled in a later encounter", () => {
  const eamon = {
    id: "eamon",
    name: "Eamon Vellis",
    image: "",
    archetype: "Wizard",
    race: "Half-Elf",
    appearance: "Scholarly half-elf",
    type: "npc" as const,
    side: "party" as const,
    hitPoints: 12,
    healthPercent: 100,
    hasReplied: false,
    isComplete: false,
    initiative: 15,
  }
  const leftEarlier = { ...eamon, fled: true as const }
  const remembered = { eamon: characterState(leftEarlier) }
  const res = nextCharacterState({
    current: [],
    next: [eamon],
    remembered,
    updates: [],
    encounterChanged: true,
    alreadyStepped: true,
  })
  assert.equal(res.characters[0].fled, undefined)
  assert.equal(res.characters[0].isComplete, false)
})

test("alreadyStepped turns do not double-decrement condition durations", () => {
  const before = {
    id: "rogue",
    name: "Covenant Rogue",
    image: "",
    archetype: "Rogue",
    race: "Human",
    appearance: "Hooded rogue",
    type: "npc" as const,
    hitPoints: 27,
    healthPercent: 100,
    hasReplied: true,
    isComplete: true,
    initiative: 20,
    conditions: [{ id: "incapacitated" as const, source: "ilya-veles", turns: 2, spell: "sleep" }],
  }
  // Core advance-turn already stepped turns 2 -> 1 and marked the Incapacitated actor complete.
  const stepped = {
    ...before,
    hasReplied: true,
    isComplete: true,
    conditions: [{ id: "incapacitated" as const, source: "ilya-veles", turns: 1, spell: "sleep" }],
  }
  const res = nextCharacterState({
    current: [before],
    next: [stepped],
    remembered: { rogue: characterState(before) },
    updates: [],
    encounterChanged: false,
    alreadyStepped: true,
  })
  assert.deepEqual(res.characters[0].conditions, [{ id: "incapacitated", source: "ilya-veles", turns: 1, spell: "sleep" }])
  assert.equal(res.characters[0].isComplete, true)
})
