import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import type { Llm } from "@d20/gm-core"
import { game, type Packs, transitionsOf } from "./game"
import { LocalStore } from "./store"

const packs: Packs = JSON.parse(readFileSync(new URL("../src-tauri/resources/packs.json", import.meta.url), "utf8"))
const noLlm: Llm = {
  generateObject: async () => {
    throw new Error("Inventory commands must never invoke the LLM")
  },
  generateText: async () => {
    throw new Error("Inventory commands must never invoke the LLM")
  },
}

test("desktop inventory command equips, swaps, transfers to Party Pack, and persists via keepHero with zero LLM calls", async () => {
  const dir = mkdtempSync(join(tmpdir(), "d20-inv-"))
  const store = new LocalStore(join(dir, "save.db"), transitionsOf(packs))
  try {
    await game(store, packs, noLlm)({ kind: "start", provider: "claude", adventure: "welcome-to-kordavos" })
    const turn = store.current()
    const branka = turn.characters.find((c) => c.id === "branka-stoneveil")!
    assert.ok(branka.sheet)
    // Seed 18 gp if packs.json hasn't been rebuilt yet.
    if (!branka.sheet.copper) {
      branka.sheet.copper = 1800
      store.save()
    }
    const startingCp = branka.sheet.copper

    // Deposit 5 gp (500 cp) into the Party Pack with zero LLM calls.
    await game(store, packs, noLlm)({
      kind: "inventory",
      turnId: turn._id,
      characterId: "branka-stoneveil",
      action: { kind: "transfer", op: { direction: "toParty", what: "copper", amount: 500 } },
    })
    const updatedBranka = store.current().characters.find((c) => c.id === "branka-stoneveil")!
    assert.equal(updatedBranka.sheet?.copper, startingCp - 500)
    assert.equal(store.state!.adventure.partyPack?.copper, 500)
    // Persisted via keepHero so coin carries to future adventures.
    assert.equal(store.kept()["branka-stoneveil"]?.sheet.copper, startingCp - 500)

    // Stow Shield and re-equip it.
    await game(store, packs, noLlm)({
      kind: "inventory",
      turnId: turn._id,
      characterId: "branka-stoneveil",
      action: { kind: "toggleShield", equip: false },
    })
    const afterStow = store.current().characters.find((c) => c.id === "branka-stoneveil")!
    assert.equal(afterStow.sheet?.shield, undefined)
    assert.deepEqual(afterStow.sheet?.pack, [{ id: "shield", kind: "equipment" }])

    await game(store, packs, noLlm)({
      kind: "inventory",
      turnId: turn._id,
      characterId: "branka-stoneveil",
      action: { kind: "toggleShield", equip: true },
    })
    const afterEquip = store.current().characters.find((c) => c.id === "branka-stoneveil")!
    assert.equal(afterEquip.sheet?.shield, true)
    assert.equal(afterEquip.sheet?.pack, undefined)
  } finally {
    store.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
