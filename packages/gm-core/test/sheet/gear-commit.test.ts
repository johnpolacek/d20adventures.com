import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { createAdventure } from "../../src/orchestration/adventure"
import type { AdventureRecord, GmPorts, Store, TurnRecord } from "../../src/ports"
import { type MerchantDef, merchantDefSchema, stockKeyOf } from "../../src/sheet/merchants"
import { emptyPartyPack, packEntryCount } from "../../src/sheet/party-pack"
import type { Sheet } from "../../src/sheet/sheet"
import { gearChanged } from "../../src/story/gear-commit"
import { mergeTurnFields } from "../../src/story/merge-turn"
import type { TurnCharacter } from "../../src/types/adventure"

const { sheet } = JSON.parse(readFileSync(new URL("../../../../content/settings/realm-of-myr/adventures/welcome-to-kordavos/characters/branka-stoneveil.json", import.meta.url), "utf8")) as { sheet: Sheet }
const vesk: MerchantDef = merchantDefSchema.parse({
  id: "vesk-fence",
  npcId: "vesk",
  name: "Vesk's Table",
  buys: ["equipment"],
  buyRate: 0.5,
  haggle: { dc: 15, maxDiscountPct: 15 },
  stock: [{ kind: "equipment", id: "thieves-tools", qty: 2 }],
})
const TOOLS = 2500
const buy = { kind: "buy", merchantId: vesk.id, stockKey: stockKeyOf(vesk.stock[0]), payFrom: "hero" } as const

// The site's core: no locks, and a store whose reads and writes each take their own trip, as they do to the database.
function game(copper: number, more: Partial<AdventureRecord> = {}) {
  const heroes = ["Branka", "Milos"].map((name) => ({ id: name.toLowerCase(), name, type: "pc", userId: "player", healthPercent: 100, sheet: { ...sheet, copper } }))
  let turn = { _id: "turn", adventureId: "game", encounterId: "stalls", order: 1, mode: "exploration", story: [], characters: [...heroes, { id: "vesk", name: "Vesk", type: "npc", healthPercent: 100 }] } as unknown as TurnRecord
  let adventure = { _id: "game", settingId: "myr", planId: "fair", ownerId: "player", playerIds: ["player"], ...more } as unknown as AdventureRecord
  const kept: number[] = []
  const store: Partial<Store> = {
    getTurn: async () => structuredClone(turn),
    getAdventure: async () => structuredClone(adventure),
    mergeTurn: async (patch) => (turn = { ...turn, ...mergeTurnFields(turn as never, patch as never) } as TurnRecord),
    patchAdventure: async ({ patch }) => void (adventure = { ...adventure, ...patch }),
    commitGear: async ({ patchCharacters, appendStory, expected, partyPack, merchants, crime }) => {
      if (gearChanged(adventure, turn, expected)) return false
      turn = { ...turn, ...mergeTurnFields(turn as never, { patchCharacters, appendStory } as never) } as TurnRecord
      adventure = { ...adventure, ...(partyPack ? { partyPack } : {}), ...(merchants ? { merchants } : {}), ...(crime ? { crime } : {}) }
      return true
    },
    keepHero: async (hero) => void kept.push(hero.sheet.copper ?? 0),
  }
  const ports = {
    store,
    llm: { generateObject: () => assert.fail("no model is asked"), generateText: () => assert.fail("no model is asked") },
    content: { isWikiAdventure: () => true, loadPlan: async () => null, loadWikiRuntime: async () => ({ artifacts: { encounters: { stalls: { merchants: [vesk] } } } }) },
    narration: { afterTurn: () => {} },
    identity: async () => "player",
  } as unknown as GmPorts
  const branka = () => turn.characters[0] as TurnCharacter
  return { core: createAdventure(ports), store, kept, branka, turn: () => turn, adventure: () => adventure, tools: () => (branka().sheet!.pack ?? []).filter((entry) => "id" in entry && entry.id === "thieves-tools").reduce((sum, entry) => sum + packEntryCount(entry as never), 0) }
}
const at = { turnId: "turn", characterId: "branka" }

test("two purchases sent together never both spend the same coins", async () => {
  const play = game(TOOLS)
  const had = play.tools()
  const answers = await Promise.all([play.core.applyTradeAction({ ...at, action: buy }), play.core.applyTradeAction({ ...at, action: buy })])
  assert.deepEqual(answers.map((answer) => answer.ok).sort(), [false, true])
  assert.match((answers.find((answer) => !answer.ok) as { reason: string }).reason, /changed while you were busy/)
  assert.equal(play.branka().sheet!.copper, 0)
  assert.equal(play.tools(), had + 1)
  assert.equal(play.turn().story.length, 1, "one purchase is told")
  assert.deepEqual(play.kept, [0], "the refused one never reaches the hero's own file")
})

test("coins two heroes put in the Party Pack at once are never lost", async () => {
  const play = game(1000, { partyPack: emptyPartyPack() })
  const put = (characterId: string) => play.core.applyInventoryAction({ turnId: "turn", characterId, action: { kind: "transfer", op: { direction: "toParty", what: "copper", amount: 1000 } } })
  const answers = await Promise.all([put("branka"), put("milos")])
  assert.deepEqual(answers.map((answer) => answer.ok).sort(), [false, true])
  const purses = (play.turn().characters as TurnCharacter[]).reduce((sum, hero) => sum + (hero.sheet?.copper ?? 0), 0)
  assert.equal(purses + play.adventure().partyPack!.copper, 2000)
})

test("a hero's side of a trade is never saved without the pack's and the merchant's", async () => {
  const play = game(TOOLS)
  play.store.patchAdventure = async () => {
    throw new Error("The connection dropped.")
  }
  await play.core.applyTradeAction({ ...at, action: buy }).catch(() => undefined)
  const paid = play.branka().sheet!.copper === 0
  assert.equal(Boolean(play.adventure().merchants?.[vesk.id]), paid, "both are saved, or neither is")
})

test("two fines paid at once are each paid for", async () => {
  const fine = (id: string) => ({ id, encounterId: "stalls", offenderId: "branka", offense: "theft" as const, witnessIds: ["vesk"], fineCp: 500, status: "confronted" as const })
  const play = game(2000, { crime: { incidents: [fine("one"), fine("two")] } })
  const pay = (incidentId: string) => play.core.applyCrimeAction({ turnId: "turn", action: { kind: "payFine", incidentId, characterId: "branka", payFrom: "hero" } })
  const answers = await Promise.all([pay("one"), pay("two")])
  assert.deepEqual(answers.map((answer) => answer.ok).sort(), [false, true])
  const settled = play.adventure().crime!.incidents.filter((incident) => incident.status === "fined").length
  assert.deepEqual([settled, play.branka().sheet!.copper], [1, 1500])
})

test("one trade after another still goes through, and a finished adventure takes none", async () => {
  const play = game(TOOLS * 2)
  for (const left of [TOOLS, 0]) {
    assert.ok((await play.core.applyTradeAction({ ...at, action: buy })).ok)
    assert.equal(play.branka().sheet!.copper, left)
  }
  const over = game(TOOLS, { status: "completed", endedAt: 1 })
  assert.deepEqual(await over.core.applyTradeAction({ ...at, action: buy }), { ok: false, reason: "This adventure is complete." })
  assert.equal(over.branka().sheet!.copper, TOOLS)
})
