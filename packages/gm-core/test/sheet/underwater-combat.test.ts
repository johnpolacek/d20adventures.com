import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { attacksOf } from "../../src/sheet/attack"
import { attackRequirement, type InScene } from "../../src/sheet/attack-roll"
import type { Sheet } from "../../src/sheet/sheet"
import { hasUnderwaterFireResistance, isUnderwater } from "../../src/sheet/underwater"

const heroSheet = (path: string) =>
  (JSON.parse(readFileSync(new URL(`../../../../content/settings/realm-of-myr/adventures/${path}`, import.meta.url), "utf8")) as { sheet: Sheet }).sheet

const brankaBase = heroSheet("welcome-to-kordavos/characters/branka-stoneveil.json")
const bandit: InScene = { id: "bandit", name: "Bandit", type: "npc", statBlock: "bandit", hitPoints: 11, position: { x: 5, y: 0 } }

test("SRD 5.2.1 p. 16 Underwater Combat: non-Piercing melee has Disadvantage without Swim Speed; Piercing melee has none", () => {
  const withWeapons: Sheet = { ...brankaBase, weapons: ["longsword", "rapier", "trident"] }
  const fighter: InScene = { id: "branka", name: "Branka", type: "pc", sheet: withWeapons, hitPoints: 14, position: { x: 0, y: 0 } }
  const attacks = attacksOf(fighter)
  const longsword = attacks.find((a) => a.id === "longsword")!
  const rapier = attacks.find((a) => a.id === "rapier")!

  // Slashing longsword underwater without Swim Speed -> Disadvantage.
  const slashRes = attackRequirement({ character: fighter, target: bandit, attack: longsword, present: [fighter, bandit], underwater: true })
  assert.ok("roll" in slashRes)
  assert.equal(slashRes.roll.mode, "disadvantage")

  // Piercing rapier underwater without Swim Speed -> Normal (no Disadvantage).
  const pierceRes = attackRequirement({ character: fighter, target: bandit, attack: rapier, present: [fighter, bandit], underwater: true })
  assert.ok("roll" in pierceRes)
  assert.equal(pierceRes.roll.mode, "normal")

  // Swim Speed (e.g. Ring of Swimming / Alter Self aquatic) removes melee Disadvantage even for Slashing!
  const swimmer: InScene = { ...fighter, spellEffects: [{ spell: "alter-self", by: "branka", choice: "aquatic" }] }
  const swimSlash = attackRequirement({ character: swimmer, target: bandit, attack: longsword, present: [swimmer, bandit], underwater: true })
  assert.ok("roll" in swimSlash)
  assert.equal(swimSlash.roll.mode, "normal")

  // Freedom of Movement removes underwater attack penalties completely (SRD 5.2.1 p. 134).
  const free: InScene = { ...fighter, spellEffects: [{ spell: "freedom-of-movement", by: "milos" }] }
  const freeSlash = attackRequirement({ character: free, target: bandit, attack: longsword, present: [free, bandit], underwater: true })
  assert.ok("roll" in freeSlash)
  assert.equal(freeSlash.roll.mode, "normal")
})

test("SRD 5.2.1 p. 16 Underwater Combat: ranged weapons have Disadvantage in normal range and auto-miss beyond normal range (no exemptions)", () => {
  const archer: InScene = {
    id: "archer",
    name: "Archer",
    type: "pc",
    sheet: { ...brankaBase, weapons: ["shortbow", "light-crossbow", "javelin"] },
    hitPoints: 14,
    position: { x: 0, y: 0 },
  }
  const crossbow = attacksOf(archer).find((a) => a.id === "light-crossbow")! // 80/320
  const floor = { solids: [], doors: [] }

  // Within normal range (40 ft <= 80 ft): Disadvantage (even for crossbow — 2024 SRD 5.2.1 has NO ranged exemptions).
  const nearTarget: InScene = { ...bandit, position: { x: 40, y: 0 } }
  const nearRes = attackRequirement({ character: archer, target: nearTarget, attack: crossbow, present: [archer, nearTarget], floor, underwater: true })
  assert.ok("roll" in nearRes)
  assert.equal(nearRes.roll.mode, "disadvantage")

  // Beyond normal range (120 ft > 80 ft): automatic miss ruling!
  const farTarget: InScene = { ...bandit, position: { x: 120, y: 0 } }
  const farRes = attackRequirement({ character: archer, target: farTarget, attack: crossbow, present: [archer, farTarget], floor, underwater: true })
  assert.ok("ruling" in farRes)
  assert.equal(farRes.ruling.name, "Underwater Range")
})

test("SRD 5.2.1 p. 16: underwater Fire Resistance applies to Fire damage while honoring Steam Breath exemption", () => {
  assert.equal(hasUnderwaterFireResistance("fire", { underwater: true }), true)
  assert.equal(hasUnderwaterFireResistance("cold", { underwater: true }), false)
  assert.equal(hasUnderwaterFireResistance("fire", { underwater: false }), false)
  assert.equal(hasUnderwaterFireResistance("fire", { underwater: true, ignoresUnderwaterFireResistance: true }), false)

  // Floor water detection respects Water Walk and elevation z > 0.
  const waterFloor = {
    solids: [],
    doors: [],
    water: [[{ x: -20, y: -20 }, { x: 20, y: -20 }, { x: 20, y: 20 }, { x: -20, y: 20 }]],
  }
  assert.equal(isUnderwater({ type: "npc", position: { x: 0, y: 0 } }, { floor: waterFloor }), true)
  assert.equal(isUnderwater({ type: "npc", position: { x: 0, y: 0, z: 10 } }, { floor: waterFloor }), false)
  assert.equal(isUnderwater({ type: "npc", position: { x: 0, y: 0 }, spellEffects: [{ spell: "water-walk", by: "milos" }] }, { floor: waterFloor }), false)
})
