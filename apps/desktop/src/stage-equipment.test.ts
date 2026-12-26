import assert from "node:assert/strict"
import test from "node:test"
import type { Sheet } from "@d20/gm-core/sheet/sheet"
import { fighters, stageEquipment } from "./stage-equipment"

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

test("everyone in a fight stands ready with their first weapon, but not bystanders, the fallen or the stunned", () => {
  const sheet = (...weapons: string[]) => ({ weapons }) as unknown as Sheet
  const up = fighters([
    { id: "ranger", type: "pc", hitPoints: 9, sheet: sheet("longbow", "shortsword") },
    { id: "monk", type: "pc", hitPoints: 9, sheet: sheet() },
    { id: "drake", type: "npc", hitPoints: 40 },
    { id: "marta", type: "npc", side: "none", hitPoints: 4 },
    { id: "fallen", type: "pc", hitPoints: 0, sheet: sheet("mace") },
    { id: "stunned", type: "pc", hitPoints: 5, sheet: sheet("mace"), conditions: [{ id: "stunned" }] },
    { id: "unseen", type: "npc", hitPoints: 5 },
  ], (id) => (id === "unseen" ? undefined : id))
  assert.deepEqual([...up], [["ranger", "longbow"], ["monk", null], ["drake", null]])
})
