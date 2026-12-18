import assert from "node:assert/strict"
import test from "node:test"
import type { Sheet } from "@d20/gm-core/sheet/sheet"
import { stageEquipment } from "./stage-equipment"

test("the stage follows worn armor, carried packs and active magic without changing the sheet", () => {
  const sheet = { armor: "chain-shirt", weapons: ["longsword", "shortbow"], shield: true,
    pack: [{ kind: "equipment", id: "backpack" }],
    items: [{ id: "holy-avenger", base: "longsword", attuned: true }, { id: "spellguard-shield", base: "shield", attuned: true },
      { id: "cloak-of-protection", attuned: true }, { id: "amulet-of-health" }] } as Sheet
  const original = structuredClone(sheet)
  const gear = stageEquipment(sheet)
  assert.equal(gear.armor, "chain-shirt")
  assert.equal(gear.back, "both")
  assert.equal(gear.cloak, "cloak-of-protection")
  assert.equal(gear.amulet, undefined)
  assert.deepEqual(gear.enchanted, { longsword: "holy-avenger", shield: "spellguard-shield" })
  assert.equal(gear.shieldStyle, "kite")
  assert.deepEqual(sheet, original)
  const unequipped = stageEquipment({ ...sheet, armor: undefined, shield: false, weapons: [], pack: [] })
  assert.equal(unequipped.enchanted, undefined)
  assert.equal(unequipped.armor, undefined)
  assert.equal(unequipped.back, undefined)
})

test("a starting pack contains a backpack, a loose item with a similar name does not", () => {
  const sheet = { weapons: [] } as unknown as Sheet
  assert.equal(stageEquipment(sheet, [{ name: "Explorer’s Pack" }]).back, "pack")
  assert.equal(stageEquipment(sheet, [{ name: "Explorer’s Pack strap" }]).back, undefined)
})
