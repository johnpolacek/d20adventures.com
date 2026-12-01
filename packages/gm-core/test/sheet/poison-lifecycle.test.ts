import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { unequipWeapon } from "../../src/sheet/inventory"
import { coatWeapon, withoutCoatings } from "../../src/sheet/poisons"
import { longRest, shortRest } from "../../src/sheet/rest"
import type { Sheet } from "../../src/sheet/sheet"

const thalbern = (
  JSON.parse(readFileSync(new URL("../../../../content/settings/realm-of-myr/adventures/welcome-to-kordavos/characters/thalbern.json", import.meta.url), "utf8")) as {
    sheet: Sheet
  }
).sheet

const poisoned: Sheet = { ...thalbern, pack: [{ id: "basic-poison", kind: "poison", count: 2 }] }

test("stowing a coated weapon wipes its poison, and leaves other coatings alone", () => {
  const sheet: Sheet = {
    ...thalbern,
    coated: { shortsword: { poisonId: "poison-basic", hitsLeft: 1, expiresAtOrder: 11 }, arrows: { poisonId: "poison-basic", hitsLeft: 3, expiresAtOrder: 11 } },
  }
  const stowed = unequipWeapon(sheet, "shortsword")
  assert.equal(stowed.ok, true)
  if (!stowed.ok) return
  assert.deepEqual(stowed.sheet.coated, { arrows: { poisonId: "poison-basic", hitsLeft: 3, expiresAtOrder: 11 } })
  const both = unequipWeapon({ ...sheet, coated: { shortsword: sheet.coated!.shortsword } }, "shortsword")
  assert.equal(both.ok && both.sheet.coated, undefined)
})

test("coating ammunition needs ammunition the hero owns, and coats no more pieces than they carry", () => {
  // Bolts: Thalbern carries no crossbow and no bolts.
  const bolts = coatWeapon(poisoned, "bolts", "basic-poison", { inCombat: false, currentOrder: 1 })
  assert.equal(bolts.ok, false)
  // Bolts in the pack are a bundle of 20, so Basic Poison coats all three pieces.
  const packed = coatWeapon({ ...poisoned, pack: [...poisoned.pack!, { id: "bolts", kind: "equipment" }] }, "bolts", "basic-poison", { inCombat: false, currentOrder: 1 })
  assert.equal(packed.ok, true)
  if (!packed.ok) return
  assert.equal(packed.sheet.coated?.bolts?.hitsLeft, 3)
  // Arrows for his Longbow, all shot: none left to coat.
  const spent = coatWeapon({ ...poisoned, stock: { carried: { arrows: 0 } } }, "arrows", "basic-poison", { inCombat: false, currentOrder: 1 })
  assert.equal(spent.ok, false)
  // Two arrows left: Basic Poison coats up to three pieces, so two.
  const two = coatWeapon({ ...poisoned, stock: { carried: { arrows: 2 } } }, "arrows", "basic-poison", { inCombat: false, currentOrder: 1 })
  assert.equal(two.ok, true)
  if (!two.ok) return
  assert.equal(two.sheet.coated?.arrows?.hitsLeft, 2)
  // The quiver for his Longbow, untouched: a full bundle, three coated.
  const full = coatWeapon(poisoned, "arrows", "basic-poison", { inCombat: false, currentOrder: 1 })
  assert.equal(full.ok && full.sheet.coated?.arrows?.hitsLeft, 3)
})

test("a rest dries Basic Poison, which lasts a minute, and keeps an injury poison, potent until delivered", () => {
  const sheet: Sheet = {
    ...thalbern,
    coated: { shortsword: { poisonId: "poison-basic", hitsLeft: 1, expiresAtOrder: 11 }, dagger: { poisonId: "serpent-venom", hitsLeft: 1 } },
  }
  const hero = { id: "thalbern", name: "Thalbern", type: "pc", sheet, hitPoints: 11 }
  for (const rested of [shortRest(hero, { roll: () => 1 }).character, longRest(hero).character]) {
    assert.deepEqual(rested.sheet?.coated, { dagger: { poisonId: "serpent-venom", hitsLeft: 1 } })
  }
  // At 0 hit points no rest is taken, but the hour still passes.
  const down = shortRest({ ...hero, hitPoints: 0 }, { roll: () => 1 }).character
  assert.deepEqual(down.sheet?.coated, { dagger: { poisonId: "serpent-venom", hitsLeft: 1 } })
})

test("a hero kept for adventures to come carries no coating", () => {
  const sheet: Sheet = { ...thalbern, coated: { dagger: { poisonId: "serpent-venom", hitsLeft: 1 } } }
  assert.equal(withoutCoatings(sheet).coated, undefined)
  assert.equal(withoutCoatings(thalbern), thalbern)
})

test("SRD 5.2.1 injury poison is applied as a Bonus Action", () => {
  const venom: Sheet = { ...thalbern, pack: [{ id: "serpent-venom", kind: "poison" }] }
  const coated = coatWeapon(venom, "shortsword", "serpent-venom", { inCombat: true, currentOrder: 1 })
  assert.equal(coated.ok && coated.actionCost, "bonus-action")
})
