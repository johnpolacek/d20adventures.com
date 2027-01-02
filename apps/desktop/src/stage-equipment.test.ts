import assert from "node:assert/strict"
import test from "node:test"
import type { Sheet } from "@d20/gm-core/sheet/sheet"
import type { StoryBeat } from "@d20/gm-core/story/beats"
import { blockEquipment, fighters, ownWeapons, stageEquipment, weaponOfReply } from "./stage-equipment"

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
    { id: "armed-ranger", type: "pc", hitPoints: 9, sheet: sheet("longbow", "shortsword"), armedWeapon: "shortsword" },
    { id: "monk", type: "pc", hitPoints: 9, sheet: sheet() },
    { id: "drake", type: "npc", hitPoints: 40 },
    { id: "marta", type: "npc", side: "none", hitPoints: 4 },
    { id: "fallen", type: "pc", hitPoints: 0, sheet: sheet("mace") },
    { id: "stunned", type: "pc", hitPoints: 5, sheet: sheet("mace"), conditions: [{ id: "stunned" }] },
    { id: "unseen", type: "npc", hitPoints: 5 },
  ], (id) => (id === "unseen" ? undefined : id))
  assert.deepEqual([...up], [["ranger", "longbow"], ["armed-ranger", "shortsword"], ["monk", null], ["drake", null]])
})

test("a figure's own weapons win over its stat block's, and leave the block's shield", () => {
  const cast = [{ id: "varchk", figure: { model: "/asset-library/characters/aldith/lod1.glb" } }, { id: "tor", figure: { model: "/asset-library/characters/tor-marros/lod1.glb" } }, { id: "card" }]
  assert.deepEqual(ownWeapons(cast, "varchk"), ["mace"])
  assert.equal(ownWeapons(cast, "tor"), undefined)
  assert.equal(ownWeapons(cast, "card"), undefined)
  const block = blockEquipment("guard")
  assert.deepEqual(block?.weapons, ["spear"])
  assert.deepEqual(blockEquipment("guard", ["longsword"]), { ...block, weapons: ["longsword"] })
  // A bystander with no block of its own still has what its figure carries.
  assert.deepEqual(blockEquipment(undefined, ["mace"]), { weapons: ["mace"], shield: false, fromBlock: true })
  assert.equal(blockEquipment(undefined), undefined)
  const up = fighters([{ id: "guard", type: "npc", hitPoints: 11, statBlock: "guard" }], (id) => id, () => ["longsword"])
  assert.deepEqual([...up], [["guard", "longsword"]])
})

test("a reply readies the weapon its attack is rolled with, before the roll is told", () => {
  const by = (step: string, character = "poppen") => ({ step, character })
  const reply = { kind: "reply", by: by("reply"), character: "poppen", text: "I whirl my sling." }
  const told = { kind: "action", by: by("reply"), actor: "poppen", text: "Poppen drops a bullet into his sling." }
  const roll = (check: string, character = "poppen", more = {}) => ({ kind: "roll", by: by("roll", character), character, check, attack: { target: "drake" }, ...more })
  const ask = (story: object[], beat: object, waiting?: string) => weaponOfReply(story as StoryBeat[], beat as StoryBeat, () => waiting)
  const sling = { character: "poppen", weapon: "sling" }
  assert.deepEqual(ask([reply, told, roll("Longbow", "thalbern"), roll("Sling"), roll("Dagger")], told), sling)
  // Still waiting on the dice.
  assert.deepEqual(ask([reply, told], told, "Sling"), sling)
  assert.equal(ask([reply, told], told, "Stealth"), null)
  // A spell, a check, a later reply's attack, and someone else in the reply ready nothing.
  assert.equal(ask([told, roll("Ray of Frost", "poppen", { spell: "Ray of Frost" }), roll("Sling")], told), null)
  assert.equal(ask([told, roll("Stealth", "poppen", { attack: undefined })], told), null)
  assert.equal(ask([told, reply, roll("Sling")], told), null)
  const other = { ...told, actor: "drake" }
  assert.equal(ask([other, roll("Sling", "drake")], other, "Sling"), null)
})
