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
    await game(store, packs, noLlm)({ kind: "start", provider: "claude", adventure: "welcome-to-kordavos", party: ["branka-stoneveil", "milos-radan", "thalbern"].map((id) => ({ id, ai: false })) })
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

    // In combat, donning/doffing a Shield spends the Utilize Action and coating a weapon with Basic Poison spends the Bonus Action.
    const combatTurn = store.current()
    combatTurn.mode = "combat"
    const brankaCombat = combatTurn.characters.find((c) => c.id === "branka-stoneveil")!
    brankaCombat.sheet = {
      ...brankaCombat.sheet!,
      weapons: [...(brankaCombat.sheet!.weapons ?? []), "dagger"],
      pack: [
        { id: "basic-poison", kind: "poison", count: 2 },
      ],
    }
    store.save()

    // Spend Utilize Action to doff Shield -> succeeds and marks actionUsed.
    await game(store, packs, noLlm)({
      kind: "inventory",
      turnId: combatTurn._id,
      characterId: "branka-stoneveil",
      action: { kind: "toggleShield", equip: false },
    })
    assert.equal(store.current().characters.find((c) => c.id === "branka-stoneveil")!.actionUsed, true)

    // Trying to don the Shield again in the same combat turn is refused (Action already spent).
    await assert.rejects(
      () =>
        game(store, packs, noLlm)({
          kind: "inventory",
          turnId: combatTurn._id,
          characterId: "branka-stoneveil",
          action: { kind: "toggleShield", equip: true },
        }),
      /Utilize action/
    )

    // Bonus Action is still available in the same turn: coating dagger with Basic Poison succeeds and marks bonusActionUsed.
    await game(store, packs, noLlm)({
      kind: "inventory",
      turnId: combatTurn._id,
      characterId: "branka-stoneveil",
      action: { kind: "coatWeapon", weaponId: "dagger", poisonId: "basic-poison" },
    })
    assert.equal(store.current().characters.find((c) => c.id === "branka-stoneveil")!.bonusActionUsed, true)

    // Trying to coat again in the same combat turn is refused (Bonus Action already spent).
    await assert.rejects(
      () =>
        game(store, packs, noLlm)({
          kind: "inventory",
          turnId: combatTurn._id,
          characterId: "branka-stoneveil",
          action: { kind: "coatWeapon", weaponId: "dagger", poisonId: "basic-poison" },
        }),
      /Bonus Action/
    )
  } finally {
    store.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test("desktop trade command executes buy, fixed-price lock, haggle, and sell against compiled Kordavos merchants with zero LLM calls", async () => {
  const dir = mkdtempSync(join(tmpdir(), "d20-trade-"))
  const store = new LocalStore(join(dir, "save.db"), transitionsOf(packs))
  try {
    await game(store, packs, noLlm)({ kind: "start", provider: "claude", adventure: "welcome-to-kordavos", party: ["branka-stoneveil", "milos-radan", "thalbern"].map((id) => ({ id, ai: false })) })
    // Move the active encounter to the-harvest-festival (Dmitri keeps fixed prices).
    const turn = store.current()
    turn.encounterId = "the-harvest-festival"
    const branka = turn.characters.find((c) => c.id === "branka-stoneveil")!
    assert.ok(branka.sheet)
    assert.ok((branka.sheet.copper ?? 0) > 0, "rebuilt packs.json should seed premade starting copper")
    branka.sheet.copper = 5000 // 50 gp
    store.save()

    // A merchant whose NPC is not in the scene does not trade.
    await assert.rejects(
      () =>
        game(store, packs, noLlm)({
          kind: "trade",
          turnId: turn._id,
          characterId: "branka-stoneveil",
          action: { kind: "buy", merchantId: "dmitri-goods", stockKey: "equipment:healers-kit", payFrom: "hero" },
        }),
      /not here/
    )
    turn.characters.push({ id: "npcs-1749870310278", name: "Dmitri Volkov", type: "npc", side: "none" } as never)
    store.save()

    // Dmitri enforces haggle: false at runtime.
    await assert.rejects(
      () =>
        game(store, packs, noLlm)({
          kind: "trade",
          turnId: turn._id,
          characterId: "branka-stoneveil",
          action: { kind: "haggle", merchantId: "dmitri-goods", d20: 20 },
        }),
      /fixed prices/
    )

    // Haggle with Vesk the Fence (DC 15, 15% max discount) on a natural 20, less Branka's -1, then buy Thieves' Tools (25 gp -> 2150 cp).
    turn.encounterId = "labyrinthine-stalls"
    turn.characters.push({ id: "vesk-the-fence", name: "Vesk", type: "npc", side: "none" } as never)
    store.save()
    await game(store, packs, noLlm)({
      kind: "trade",
      turnId: turn._id,
      characterId: "branka-stoneveil",
      action: { kind: "haggle", merchantId: "vesk-fence", d20: 20 },
    })
    assert.equal(store.state!.adventure.merchants?.["vesk-fence"]?.hagglePct, -14)

    await game(store, packs, noLlm)({
      kind: "trade",
      turnId: turn._id,
      characterId: "branka-stoneveil",
      action: { kind: "buy", merchantId: "vesk-fence", stockKey: "equipment:thieves-tools", payFrom: "hero" },
    })
    const afterBuy = store.current().characters.find((c) => c.id === "branka-stoneveil")!
    assert.equal(afterBuy.sheet?.copper, 2850)
    assert.equal(afterBuy.sheet?.pack?.some((e) => e.id === "thieves-tools"), true)
    assert.equal(store.kept()["branka-stoneveil"]?.sheet.copper, 2850)

    // Sell the Thieves' Tools back to Vesk at 50% base value (1250 cp).
    const idx = afterBuy.sheet!.pack!.findIndex((e) => e.id === "thieves-tools")
    await game(store, packs, noLlm)({
      kind: "trade",
      turnId: turn._id,
      characterId: "branka-stoneveil",
      action: { kind: "sell", merchantId: "vesk-fence", source: "pack", index: idx },
    })
    const afterSell = store.current().characters.find((c) => c.id === "branka-stoneveil")!
    assert.equal(afterSell.sheet?.copper, 4100)
    assert.equal(store.state!.adventure.merchants?.["vesk-fence"]?.buyback?.length, 1)
  } finally {
    store.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test("two heroes who put coins in the Party Pack at the same moment lose none", async () => {
  const dir = mkdtempSync(join(tmpdir(), "d20-inv-"))
  const store = new LocalStore(join(dir, "save.db"), transitionsOf(packs))
  try {
    const party = ["branka-stoneveil", "milos-radan"]
    await game(store, packs, noLlm)({ kind: "start", provider: "claude", adventure: "welcome-to-kordavos", party: [...party, "thalbern"].map((id) => ({ id, ai: false })) })
    const turn = store.current()
    for (const hero of turn.characters) if (hero.sheet && party.includes(hero.id)) hero.sheet.copper = 1000
    store.save()
    const deposit = (characterId: string) =>
      game(store, packs, noLlm)({ kind: "inventory", turnId: turn._id, characterId, action: { kind: "transfer", op: { direction: "toParty", what: "copper", amount: 400 } } })
    const answers = await Promise.allSettled(party.map(deposit))
    const purses = store.current().characters.filter((c) => party.includes(c.id)).reduce((sum, c) => sum + (c.sheet?.copper ?? 0), 0)
    const paidIn = answers.filter((answer) => answer.status === "fulfilled").length
    assert.ok(paidIn >= 1)
    assert.equal(store.state!.adventure.partyPack?.copper, paidIn * 400)
    assert.equal(purses + paidIn * 400, 2000)
  } finally {
    store.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
