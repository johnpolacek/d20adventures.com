import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import type { Llm } from "@d20/gm-core"
import type { Sheet } from "@d20/gm-core/sheet/sheet"
import { game, type Packs, transitionsOf } from "./game"
import { LocalStore } from "./store"

const packs: Packs = JSON.parse(readFileSync(new URL("../src-tauri/resources/packs.json", import.meta.url), "utf8"))
console.log = console.warn = console.error = () => {}
const offline: Llm = {
  generateText: async () => {
    throw new Error("offline")
  },
  generateObject: async () => {
    throw new Error("offline")
  },
}
// A game master who tells a roll's outcome, or moves the story on within the encounter it names.
const told = (encounterId?: string): Llm => ({
  ...offline,
  generateObject: async ({ schema }) => {
    for (const answer of [{ beats: [{ kind: "narration", text: "The blade bites." }] }, { nextEncounterId: encounterId, beats: [{ kind: "narration", text: "The moment passes." }] }]) {
      const parsed = schema.safeParse(answer)
      if (parsed.success) return { object: parsed.data }
    }
    throw new Error("no fit")
  },
})
const THALBERN = "thalbern"
const party = [
  { id: THALBERN, ai: false },
  { id: "1749159962941", ai: true },
  { id: "1749307435667", ai: true },
]
function setup() {
  const dir = mkdtempSync(join(tmpdir(), "d20-poison-test-"))
  const store = new LocalStore(join(dir, "save.sqlite"), transitionsOf(packs))
  return {
    store,
    cleanup: () => {
      store.close()
      rmSync(dir, { recursive: true, force: true })
    },
  }
}
const hero = (store: LocalStore, id: string) => store.current().characters.find((c) => c.id === id)!
const dried = { shortsword: { poisonId: "poison-basic", hitsLeft: 3, expiresAtOrder: 1 } }

test("a hero's attack roll reads the turn's order, so Basic Poison dried a minute ago deals nothing", async () => {
  const { store, cleanup } = setup()
  try {
    await game(store, packs, offline)({ kind: "start", provider: "claude", adventure: "welcome-to-kordavos", party })
    const turn = store.current()
    turn.order = 5
    turn.characters.push({ id: "bandit", name: "Bandit", type: "npc", statBlock: "bandit", hitPoints: 50, position: hero(store, THALBERN).position } as never)
    hero(store, THALBERN).sheet = { ...(hero(store, THALBERN).sheet as Sheet), coated: dried }
    store.save()
    await store.submitReply({
      turnId: turn._id,
      characterId: THALBERN,
      story: [{ kind: "reply", by: { step: "reply", character: THALBERN }, character: THALBERN, text: "I stab the bandit." }],
      rollRequirement: { attack: { weapon: "shortsword", target: "bandit" }, rollType: "Shortsword", difficulty: 12, modifier: 5, mode: "normal" },
    })
    await game(store, packs, told())({ kind: "roll", turnId: turn._id, characterId: THALBERN, result: 20 })
    // The hit spends none of the dried coating, and tells no poison.
    assert.equal((hero(store, THALBERN).sheet as Sheet).coated?.shortsword?.hitsLeft, 3)
    assert.ok(!store.current().story.some((beat) => JSON.stringify(beat).includes("Basic Poison")))
  } finally {
    cleanup()
  }
})

test("as a round ends a dried coating is wiped, and a hero is kept with no coating", async () => {
  const { store, cleanup } = setup()
  try {
    await game(store, packs, offline)({ kind: "start", provider: "claude", adventure: "welcome-to-kordavos", party })
    const turn = store.current()
    turn.order = 5
    hero(store, THALBERN).sheet = { ...(hero(store, THALBERN).sheet as Sheet), coated: dried, pack: [{ id: "basic-poison", kind: "poison" }] }
    store.save()
    // Coated with fresh poison out of combat, the hero is kept for later adventures with the vial spent and no coating.
    await game(store, packs, offline)({ kind: "inventory", turnId: turn._id, characterId: THALBERN, action: { kind: "coatWeapon", weaponId: "dagger", poisonId: "basic-poison" } })
    assert.ok((hero(store, THALBERN).sheet as Sheet).coated?.dagger)
    assert.equal(store.kept()[THALBERN]?.sheet.coated, undefined)
    for (const c of store.current().characters) {
      c.isComplete = true
      c.hasReplied = true
    }
    store.save()
    await game(store, packs, told(turn.encounterId))({ kind: "continue", turnId: turn._id })
    assert.equal(store.current().order, 6)
    // The dried shortsword is wiped. The dagger, coated at order 5, keeps its poison until order 15.
    assert.deepEqual(Object.keys((hero(store, THALBERN).sheet as Sheet).coated ?? {}), ["dagger"])
  } finally {
    cleanup()
  }
})
