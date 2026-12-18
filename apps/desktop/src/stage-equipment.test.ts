import assert from "node:assert/strict"
import test from "node:test"
import type { Sheet } from "@d20/gm-core/sheet/sheet"
import { stageEquipment } from "./stage-equipment"

test("Thalbern keeps his modeled armor, belt and quiver when the sheet lists worn gear", () => {
  const sheet = { armor: "studded-leather-armor", weapons: ["longbow", "shortsword"], shield: false,
    pack: [{ kind: "equipment", id: "backpack" }, { kind: "equipment", id: "quiver" }],
    items: [{ id: "cloak-of-protection", attuned: true }, { id: "amulet-of-health", attuned: true }] } as Sheet
  const original = structuredClone(sheet)
  assert.deepEqual(stageEquipment(sheet), { weapons: ["longbow", "shortsword"], shield: false })
  assert.deepEqual(sheet, original)
})

test("the stage still shows active weapon and shield magic", () => {
  const sheet = { armor: "chain-shirt", weapons: ["longsword", "shortbow"], shield: true,
    items: [{ id: "holy-avenger", base: "longsword", attuned: true }, { id: "spellguard-shield", base: "shield", attuned: true }] } as Sheet
  const gear = stageEquipment(sheet)
  assert.deepEqual(gear.enchanted, { longsword: "holy-avenger", shield: "spellguard-shield" })
  assert.equal(gear.shieldStyle, "kite")
  assert.deepEqual(stageEquipment({ ...sheet, shield: false, weapons: [] }), { weapons: [], shield: false })
})
