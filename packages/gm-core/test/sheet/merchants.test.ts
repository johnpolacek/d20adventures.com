import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import {
  applyHaggleRoll,
  basePriceCpOf,
  haggleNatural,
  merchantRefusal,
  buyItem,
  effectivePriceCp,
  type MerchantDef,
  merchantDefSchema,
  merchantProblems,
  merchantView,
  sellItem,
  stockKeyOf,
} from "../../src/sheet/merchants"
import { emptyPartyPack } from "../../src/sheet/party-pack"
import type { Sheet } from "../../src/sheet/sheet"

const hero = (path: string) =>
  JSON.parse(readFileSync(new URL(`../../../../content/settings/realm-of-myr/adventures/${path}`, import.meta.url), "utf8")) as {
    name: string
    sheet: Sheet
  }

const branka = hero("welcome-to-kordavos/characters/branka-stoneveil.json").sheet

const karim: MerchantDef = merchantDefSchema.parse({
  id: "karim-jewels",
  npcId: "karim-the-jewel-merchant",
  name: "Karim's Jewel Stall",
  buys: ["custom", "magic", "equipment"],
  buyRate: 0.5,
  haggle: false,
  stock: [
    {
      kind: "custom",
      id: "asterian-blue-sapphire",
      name: "Asterian-Cut Blue Sapphire",
      description: "A deep blue sapphire cut in the modern Asterian style.",
      priceCp: 4000,
      qty: 1,
    },
  ],
})

const vesk: MerchantDef = merchantDefSchema.parse({
  id: "vesk-fence",
  npcId: "vesk-the-fence",
  name: "Vesk's Contraband Table",
  buys: ["equipment", "poison", "magic", "custom"],
  buyRate: 0.5,
  haggle: { dc: 15, maxDiscountPct: 15 },
  stock: [
    { kind: "equipment", id: "thieves-tools", qty: 2 },
    { kind: "poison", id: "basic-poison", qty: 3 },
    { kind: "magic", id: "potions-of-healing", variant: "Potion of Healing", qty: 2 },
    { kind: "magic", id: "spell-scroll", variant: "magic-missile", qty: 1 },
  ],
})

test("SRD auto-pricing derives equipment, poison, magic item rarity, and consumable half-prices accurately", () => {
  // Thieves' Tools = 25 gp = 2500 cp
  assert.equal(basePriceCpOf({ kind: "equipment", id: "thieves-tools" }), 2500)
  // Basic Poison = 100 gp = 10000 cp
  assert.equal(basePriceCpOf({ kind: "poison", id: "basic-poison" }), 10000)
  // Serpent Venom = 200 gp = 20000 cp
  assert.equal(basePriceCpOf({ kind: "poison", id: "serpent-venom" }), 20000)
  // Potion of Healing: common consumable = 100 gp / 2 = 50 gp = 5000 cp
  assert.equal(basePriceCpOf({ kind: "magic", id: "potions-of-healing", variant: "Potion of Healing" }), 5000)
  // Spell Scroll (Magic Missile, Level 1): common consumable = 50 gp = 5000 cp
  assert.equal(basePriceCpOf({ kind: "magic", id: "spell-scroll", variant: "magic-missile" }), 5000)
  // Spell Scroll (Fireball, Level 3): uncommon consumable = 400 gp / 2 = 200 gp = 20000 cp
  assert.equal(basePriceCpOf({ kind: "magic", id: "spell-scroll", variant: "fireball" }), 20000)
  // Ring of Protection: rare non-consumable = 4000 gp = 400000 cp
  assert.equal(basePriceCpOf({ kind: "magic", id: "ring-of-protection" }), 400000)
})

test("fixed-price merchants (haggle: false) enforce no haggling in both view and engine", () => {
  const view = merchantView(karim, undefined, [{ id: "branka", sheet: branka }], emptyPartyPack())
  assert.equal(view.fixedPrice, true)
  assert.equal(view.canHaggle, false)

  const denied = applyHaggleRoll(karim, undefined, 25, { inCombat: false })
  assert.equal(denied.ok, false)
})

test("haggle rolls scale discounts, lock after one attempt, and reduce effective prices", () => {
  // Exact DC 15 -> at least 50% of maxDiscountPct (8%)
  const exact = applyHaggleRoll(vesk, undefined, 15, { inCombat: false })
  assert.equal(exact.ok, true)
  if (!exact.ok) return
  assert.equal(exact.discountPct, 8)
  assert.equal(exact.state.hagglePct, -8)

  // Second attempt is locked and refused.
  const second = applyHaggleRoll(vesk, exact.state, 25, { inCombat: false })
  assert.equal(second.ok, false)

  // DC + 5 (20) -> full 15% maxDiscountPct
  const max = applyHaggleRoll(vesk, undefined, 20, { inCombat: false })
  assert.equal(max.ok, true)
  if (!max.ok) return
  assert.equal(max.discountPct, 15)
  assert.equal(effectivePriceCp(2500, max.state.hagglePct), 2125)

  // Failed haggle locks at 0% discount.
  const failed = applyHaggleRoll(vesk, undefined, 10, { inCombat: false })
  assert.equal(failed.ok, true)
  if (!failed.ok) return
  assert.equal(failed.discountPct, 0)
  assert.equal(failed.state.hagglePct, 0)
  assert.equal(applyHaggleRoll(vesk, failed.state, 20, { inCombat: false }).ok, false)
})

test("buyItem and sellItem conserve coin, block during combat, and preserve buyback integrity", () => {
  const richHero: Sheet = { ...branka, copper: 10000 }
  const partyPack = { copper: 5000, gear: [], items: [] }
  const toolsKey = stockKeyOf(vesk.stock[0])
  const potionKey = stockKeyOf(vesk.stock[2])

  // Blocked in combat.
  assert.equal(buyItem(vesk, undefined, richHero, partyPack, toolsKey, "hero", { inCombat: true }).ok, false)

  // Buy Thieves' Tools (2500 cp) from hero purse.
  const boughtTools = buyItem(vesk, undefined, richHero, partyPack, toolsKey, "hero", { inCombat: false })
  assert.equal(boughtTools.ok, true)
  if (!boughtTools.ok) return
  assert.equal(boughtTools.hero.copper, 7500)
  assert.equal(boughtTools.partyPack.copper, 5000)
  assert.equal(boughtTools.state.stock[toolsKey], 1)
  assert.deepEqual(boughtTools.hero.pack, [{ id: "thieves-tools", kind: "equipment" }])

  // Buy Potion of Healing (5000 cp) from Party Pack purse.
  const boughtPotion = buyItem(vesk, boughtTools.state, boughtTools.hero, boughtTools.partyPack, potionKey, "party", { inCombat: false })
  assert.equal(boughtPotion.ok, true)
  if (!boughtPotion.ok) return
  assert.equal(boughtPotion.hero.copper, 7500)
  assert.equal(boughtPotion.partyPack.copper, 0)
  assert.equal(boughtPotion.state.stock[potionKey], 1)
  assert.deepEqual(boughtPotion.hero.items, [{ id: "potions-of-healing", variant: "Potion of Healing" }])

  // Sell Thieves' Tools back at 50% (1250 cp): hero gains 1250 cp, item enters buyback at 1250 cp.
  const soldTools = sellItem(vesk, boughtPotion.state, boughtPotion.hero, boughtPotion.partyPack, { source: "pack", index: 0 }, { inCombat: false })
  assert.equal(soldTools.ok, true)
  if (!soldTools.ok) return
  assert.equal(soldTools.hero.copper, 8750)
  assert.equal(soldTools.hero.pack, undefined)
  assert.equal(soldTools.state.buyback.length, 1)

  // Buyback restores the exact item for the exact 1250 cp paid (net zero coin loss on sell + buyback!).
  const boughtBack = buyItem(vesk, soldTools.state, soldTools.hero, soldTools.partyPack, "buyback:0", "hero", { inCombat: false })
  assert.equal(boughtBack.ok, true)
  if (!boughtBack.ok) return
  assert.equal(boughtBack.hero.copper, 7500)
  assert.equal(boughtBack.state.buyback.length, 0)
  assert.deepEqual(boughtBack.hero.pack, [{ id: "thieves-tools", kind: "equipment" }])
})

test("merchantProblems catches missing NPCs, unknown SRD items, missing custom prices, and duplicate stock", () => {
  assert.deepEqual(merchantProblems(karim, ["karim-the-jewel-merchant"]), [])
  assert.deepEqual(merchantProblems(vesk, ["vesk-the-fence"]), [])

  const badNpc = merchantProblems(karim, ["someone-else"])
  assert.ok(badNpc.some((p) => p.includes("not listed in this encounter")))

  const badStock = merchantProblems(
    merchantDefSchema.parse({
      id: "broken",
      npcId: "bob",
      name: "Broken Stall",
      stock: [
        { kind: "equipment", id: "not-a-real-sword", qty: 1 },
        { kind: "custom", id: "mystery-gem", qty: 1 },
        { kind: "equipment", id: "dagger", qty: 1 },
        { kind: "equipment", id: "dagger", qty: 2 },
      ],
    }),
    ["bob"]
  )
  assert.ok(badStock.some((p) => p.includes("not SRD equipment")))
  assert.ok(badStock.some((p) => p.includes("must specify name")))
  assert.ok(badStock.some((p) => p.includes("must specify priceCp")))
  assert.ok(badStock.some((p) => p.includes("duplicate stock item")))
})

test("a merchant who is dead, gone or hostile does not trade", () => {
  const liora = { id: "vesk-the-fence", name: "Vesk", type: "npc" }
  assert.equal(merchantRefusal(vesk, { characters: [liora] }), undefined)
  assert.match(merchantRefusal(vesk, { characters: [] }) ?? "", /not here/)
  assert.match(merchantRefusal(vesk, { characters: [{ ...liora, fled: true as const }] }) ?? "", /not here/)
  assert.match(merchantRefusal(vesk, { characters: [{ ...liora, dead: true as const }] }) ?? "", /dead/)
  assert.match(merchantRefusal(vesk, { characters: [liora], worldState: { deadNpcs: { "vesk-the-fence": { atEncounterId: "x", round: 1 } } } }) ?? "", /dead/)
  assert.match(merchantRefusal(vesk, { characters: [liora], worldState: { attitudes: { "vesk-the-fence": "hostile" } } }) ?? "", /hostile|will not trade/)
  assert.equal(merchantRefusal(vesk, { characters: [liora], worldState: { attitudes: { "vesk-the-fence": "unfriendly" } } }), undefined)
})

test("a haggle at Disadvantage needs both d20s and keeps the lower, and one at Advantage keeps the higher", () => {
  assert.deepEqual(haggleNatural("disadvantage", 18), { reason: "Haggling with this merchant is at Disadvantage: roll two d20s." })
  assert.deepEqual(haggleNatural("disadvantage", 18, 4), { natural: 4 })
  assert.deepEqual(haggleNatural("advantage", 4, 18), { natural: 18 })
  assert.deepEqual(haggleNatural("advantage", 4), { natural: 4 })
  assert.deepEqual(haggleNatural("normal", 9, 18), { natural: 9 })
})

test("buyback keeps an item's own value, charges what was paid for it, and stacks it with its twins", () => {
  const gem = { id: "asterian-blue-sapphire", kind: "custom" as const, name: "Asterian-Cut Blue Sapphire", valueCp: 4000 }
  const hero: Sheet = { ...branka, copper: 0, pack: [{ ...gem, count: 2 }] }
  const sold = sellItem(karim, undefined, hero, emptyPartyPack(), { source: "pack", index: 0 }, { inCombat: false })
  assert.equal(sold.ok, true)
  if (!sold.ok) return
  assert.equal(sold.hero.copper, 2000)
  const view = merchantView(karim, sold.state, [{ id: "branka", sheet: sold.hero }])
  assert.equal(view.stock.find((s) => s.key === "buyback:0")?.priceCp, 2000)
  const back = buyItem(karim, sold.state, sold.hero, emptyPartyPack(), "buyback:0", "hero", { inCombat: false })
  assert.equal(back.ok, true)
  if (!back.ok) return
  assert.equal(back.hero.copper, 0)
  // Two sapphires again, in one stack, each still worth 40 gp: sold again, one fetches 20 gp.
  assert.deepEqual(back.hero.pack, [{ ...gem, count: 2 }])
  const again = sellItem(karim, back.state, back.hero, emptyPartyPack(), { source: "pack", index: 0 }, { inCombat: false })
  assert.equal(again.ok && again.hero.copper, 2000)
})
