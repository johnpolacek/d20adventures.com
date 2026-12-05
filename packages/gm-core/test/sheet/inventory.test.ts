import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { deriveSheet } from "../../src/sheet/derive"
import {
  attuneItem,
  equipArmor,
  equipWeapon,
  gearViewOf,
  toggleShield,
  transferBetweenHeroAndPack,
  unattuneItem,
  unequipWeapon,
} from "../../src/sheet/inventory"
import { emptyPartyPack } from "../../src/sheet/party-pack"
import type { Sheet } from "../../src/sheet/sheet"

const hero = (path: string) =>
  JSON.parse(readFileSync(new URL(`../../../../content/settings/realm-of-myr/adventures/${path}`, import.meta.url), "utf8")) as {
    name: string
    sheet: Sheet
  }

const branka = hero("welcome-to-kordavos/characters/branka-stoneveil.json").sheet
const lyra = hero("welcome-to-kordavos/characters/1749159962941.json").sheet
const poppen = hero("welcome-to-kordavos/characters/1749307435667.json").sheet

test("equipArmor swaps armor out of combat, blocks in combat, and warns without blocking on missing training or Str", () => {
  const packed: Sheet = { ...branka, pack: [{ id: "chain-mail", kind: "equipment" }] }

  // Blocked in combat because donning/doffing armor takes minutes.
  const blocked = equipArmor(packed, "chain-mail", { inCombat: true })
  assert.equal(blocked.ok, false)

  // Out of combat: swaps breastplate into pack and dons chain mail (AC 16 + shield 2 + Defense 1 = 19).
  const swapped = equipArmor(packed, "chain-mail", { inCombat: false })
  assert.equal(swapped.ok, true)
  if (!swapped.ok) return
  assert.equal(swapped.sheet.armor, "chain-mail")
  assert.deepEqual(swapped.sheet.pack, [{ id: "breastplate", kind: "equipment" }])
  assert.equal(deriveSheet(swapped.sheet).armorClass, 19)
  assert.equal(swapped.warnings, undefined)

  // Doffing armor moves it into pack.
  const doffed = equipArmor(swapped.sheet, null, { inCombat: false })
  assert.equal(doffed.ok, true)
  if (!doffed.ok) return
  assert.equal(doffed.sheet.armor, undefined)
  assert.ok(doffed.sheet.pack?.some((e) => e.id === "chain-mail"))

  // Wizard putting on Chain Mail: allowed per SRD, but warns on missing training AND low Strength.
  const wizPacked: Sheet = { ...lyra, pack: [{ id: "chain-mail", kind: "equipment" }] }
  const wizArmor = equipArmor(wizPacked, "chain-mail", { inCombat: false })
  assert.equal(wizArmor.ok, true)
  if (!wizArmor.ok) return
  assert.ok(wizArmor.warnings && wizArmor.warnings.length >= 2)
})

test("toggleShield is free out of combat, needs Utilize action in combat, and moves Shield between slot and pack", () => {
  // Branka starts wearing a Shield.
  const blocked = toggleShield(branka, false, { inCombat: true, actionAvailable: false })
  assert.equal(blocked.ok, false)

  const stowed = toggleShield(branka, false, { inCombat: true, actionAvailable: true })
  assert.equal(stowed.ok, true)
  if (!stowed.ok) return
  assert.equal(stowed.sheet.shield, undefined)
  assert.deepEqual(stowed.sheet.pack, [{ id: "shield", kind: "equipment" }])

  const reEquipped = toggleShield(stowed.sheet, true, { inCombat: false })
  assert.equal(reEquipped.ok, true)
  if (!reEquipped.ok) return
  assert.equal(reEquipped.sheet.shield, true)
  assert.equal(reEquipped.sheet.pack, undefined)
})

test("equipWeapon and unequipWeapon move weapons between equipped slot and pack while preserving magic bindings", () => {
  const withMagicSword: Sheet = {
    ...branka,
    pack: [{ id: "longsword", kind: "equipment" }],
    items: [{ id: "weapon-1-2-or-3", variant: "+1", base: "longsword" }],
  }
  const equipped = equipWeapon(withMagicSword, "longsword")
  assert.equal(equipped.ok, true)
  if (!equipped.ok) return
  assert.ok(equipped.sheet.weapons?.includes("longsword"))
  assert.equal(equipped.sheet.pack, undefined)
  const view = gearViewOf(equipped.sheet)
  assert.ok(view.weapons.some((w) => w.id === "longsword" && w.name === "Longsword +1"))

  const stowed = unequipWeapon(equipped.sheet, "longsword")
  assert.equal(stowed.ok, true)
  if (!stowed.ok) return
  assert.ok(!stowed.sheet.weapons?.includes("longsword"))
  assert.deepEqual(stowed.sheet.pack, [{ id: "longsword", kind: "equipment" }])
})

test("attuneItem enforces combat block, prerequisites, 3-slot cap, and Thief 4-slot cap; unattuneItem blocks cursed items", () => {
  const withRings: Sheet = {
    ...branka,
    items: [
      { id: "ring-of-protection" },
      { id: "cloak-of-protection" },
      { id: "amulet-of-health" },
      { id: "boots-of-elvenkind" },
      { id: "bracers-of-defense" },
      { id: "wand-of-web" },
    ],
  }

  // Blocked in combat.
  assert.equal(attuneItem(withRings, 0, { inCombat: true }).ok, false)

  // Prerequisite check: Fighter is not a Spellcaster, so Wand of Web fails.
  const prereqFail = attuneItem(withRings, 5, { inCombat: false })
  assert.equal(prereqFail.ok, false)

  // Attune up to 3 items.
  let s = withRings
  for (const idx of [0, 1, 2]) {
    const r = attuneItem(s, idx, { inCombat: false })
    assert.equal(r.ok, true)
    if (r.ok) s = r.sheet
  }
  assert.equal(gearViewOf(s).attunement.used, 3)
  assert.equal(gearViewOf(s).attunement.limit, 3)

  // 4th attunement blocked at standard 3-slot cap.
  const fourth = attuneItem(s, 4, { inCombat: false })
  assert.equal(fourth.ok, false)

  // Thief level 13 (Use Magic Device) gets 4 attunement slots!
  const thief13: Sheet = {
    ...poppen,
    level: 13,
    subclass: "thief",
    items: [
      { id: "ring-of-protection", attuned: true },
      { id: "cloak-of-protection", attuned: true },
      { id: "amulet-of-health", attuned: true },
      { id: "bracers-of-defense" },
    ],
  }
  assert.equal(gearViewOf(thief13).attunement.limit, 4)
  const thiefFourth = attuneItem(thief13, 3, { inCombat: false })
  assert.equal(thiefFourth.ok, true)

  // Unattune regular item succeeds.
  const unattuned = unattuneItem(s, 0)
  assert.equal(unattuned.ok, true)
  if (unattuned.ok) assert.equal(unattuned.sheet.items?.[0].attuned, undefined)

  // Unattune cursed item is blocked.
  const cursedSheet: Sheet = { ...branka, items: [{ id: "berserker-axe", base: "battleaxe", attuned: true }] }
  const cursedFail = unattuneItem(cursedSheet, 0)
  assert.equal(cursedFail.ok, false)
})

test("transferBetweenHeroAndPack moves copper, pack gear, and magic items while clearing attunement on exit", () => {
  const heroA: Sheet = {
    ...branka,
    copper: 1800,
    pack: [{ id: "thieves-tools", kind: "equipment" }, { id: "basic-poison", kind: "poison", count: 2 }],
    items: [{ id: "ring-of-protection", attuned: true }],
  }
  const heroB: Sheet = { ...lyra, copper: 500, pack: [] }

  // Deposit coin into Party Pack.
  const depCoin = transferBetweenHeroAndPack(heroA, emptyPartyPack(), { direction: "toParty", what: "copper", amount: 500 })
  assert.equal(depCoin.ok, true)
  if (!depCoin.ok) return
  assert.equal(depCoin.from.copper, 1300)
  assert.equal(depCoin.partyPack.copper, 500)

  // Take coin from Party Pack to heroB.
  const takeCoin = transferBetweenHeroAndPack(heroB, depCoin.partyPack, { direction: "fromParty", what: "copper", amount: 300 })
  assert.equal(takeCoin.ok, true)
  if (!takeCoin.ok) return
  assert.equal(takeCoin.from.copper, 800)
  assert.equal(takeCoin.partyPack.copper, 200)

  // Deposit magic item to Party Pack: attunement clears!
  const depItem = transferBetweenHeroAndPack(depCoin.from, takeCoin.partyPack, { direction: "toParty", what: "item", index: 0 })
  assert.equal(depItem.ok, true)
  if (!depItem.ok) return
  assert.equal(depItem.from.items, undefined)
  assert.deepEqual(depItem.partyPack.items, [{ id: "ring-of-protection" }])

  // Take magic item from Party Pack to heroB.
  const takeItem = transferBetweenHeroAndPack(takeCoin.from, depItem.partyPack, { direction: "fromParty", what: "item", index: 0 })
  assert.equal(takeItem.ok, true)
  if (!takeItem.ok) return
  assert.deepEqual(takeItem.from.items, [{ id: "ring-of-protection" }])
  assert.deepEqual(takeItem.partyPack.items, [])

  // Transfer pack entry directly hero-to-hero (qty 1 of 2 basic-poison).
  const toHero = transferBetweenHeroAndPack(
    depItem.from,
    takeItem.partyPack,
    { direction: "toHero", targetHeroId: "lyra", what: "pack", index: 1, qty: 1 },
    takeItem.from
  )
  assert.equal(toHero.ok, true)
  if (!toHero.ok) return
  assert.deepEqual(toHero.from.pack, [{ id: "thieves-tools", kind: "equipment" }, { id: "basic-poison", kind: "poison" }])
  assert.deepEqual(toHero.to?.pack, [{ id: "basic-poison", kind: "poison" }])
})
