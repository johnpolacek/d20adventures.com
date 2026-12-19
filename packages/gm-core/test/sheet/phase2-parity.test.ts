import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { magicItemById } from "@d20/srd/magic-items"
import { activateItem } from "../../src/sheet/item-spend"
import { itemLabel } from "../../src/sheet/items"
import { copyScrollToSpellbook } from "../../src/sheet/scrolls"
import type { Sheet } from "../../src/sheet/sheet"
import { resolveTeleportRoll } from "../../src/sheet/spell-mechanics/illusions-travel-high"
import { type Castee, castSpell, spellById } from "../../src/sheet/spells"

const heroSheet = (path: string) =>
  (JSON.parse(readFileSync(new URL(`../../../../content/settings/realm-of-myr/adventures/${path}`, import.meta.url), "utf8")) as { sheet: Sheet }).sheet

const lyraBase = heroSheet("welcome-to-kordavos/characters/1749159962941.json")
const archmageSheet: Sheet = { ...lyraBase, level: 17 }
const lyra: Castee = { id: "lyra", name: "Lyra", type: "pc", sheet: archmageSheet, hitPoints: 70, position: { x: 0, y: 0 } }
const ally: Castee = { id: "branka", name: "Branka", type: "pc", sheet: heroSheet("welcome-to-kordavos/characters/branka-stoneveil.json"), hitPoints: 14, position: { x: 5, y: 0 } }
const foe: Castee = { id: "bandit", name: "Bandit", type: "npc", statBlock: "bandit", hitPoints: 11, position: { x: 10, y: 0 } }
const spell = (id: string) => spellById.get(id)!

test("SRD 5.2.1 p. 153 Plane Shift: willing creatures ONLY (rejects hostile/unwilling targets)", () => {
  // Unwilling foe rejected.
  const hostile = castSpell({ characters: [lyra, foe], casterId: "lyra", spell: spell("plane-shift"), targets: ["bandit"], d20: () => 1, roll: () => 4 })
  assert.equal(hostile.saves.length, 0)
  assert.ok(hostile.facts.some((f) => f.includes("only willing creatures")))

  for (const passenger of [ally, { ...foe, yielded: true as const }]) {
    const args = { characters: [lyra, passenger], casterId: "lyra", spell: spell("plane-shift"), targets: ["lyra", passenger.id], d20: () => 10, roll: () => 4 }
    assert.ok(castSpell(args).facts.some(f => f.includes("only willing creatures")))
    assert.ok(castSpell({ ...args, choice: "unconfirmed" }).facts.some(f => f.includes("only willing creatures")))
    assert.ok(castSpell({ ...args, choice: "willing" }).facts.some(f => f.includes("link hands and Plane Shift")))
  }

  const solo = castSpell({ characters: [lyra], casterId: "lyra", spell: spell("plane-shift"), targets: ["lyra"], d20: () => 10, roll: () => 4 })
  assert.ok(solo.facts.some(f => f.includes("travels alone")))
})

test("SRD 5.2.1 p. 168 Teleport familiarity table and 3d10 Force mishap damage", () => {
  assert.equal(resolveTeleportRoll("permanent-circle", 1), "on-target")
  assert.equal(resolveTeleportRoll("very-familiar", 5), "mishap")
  assert.equal(resolveTeleportRoll("very-familiar", 25), "on-target")
  assert.equal(resolveTeleportRoll("false-destination", 40), "mishap")
  assert.equal(resolveTeleportRoll("false-destination", 75), "similar-area")

  const mishap = castSpell({
    characters: [lyra, ally],
    casterId: "lyra",
    spell: spell("teleport"),
    targets: ["lyra", "branka"],
    choice: "false-destination",
    d20: () => 10,
    roll: (() => {
      const seq = [10, 5, 5, 5] // d100=10 (mishap), 3d10 = 15 Force
      return () => seq.shift() ?? 5
    })(),
  })
  assert.ok(mishap.facts.some((f) => f.includes("Teleport Mishap")))
  assert.equal(mishap.characters.find((c) => c.id === "lyra")?.hitPoints, 55)
})

test("SRD 5.2.1 p. 175 Wish: safe <=L8 duplication vs Stress mode with 33% permanent loss", () => {
  const safe = castSpell({ characters: [lyra], casterId: "lyra", spell: spell("wish"), targets: ["lyra"], choice: "duplicate", d20: () => 10, roll: () => 10 })
  assert.ok(safe.facts.some((f) => f.includes("zero Wish stress")))

  const stressLost = castSpell({
    characters: [lyra],
    casterId: "lyra",
    spell: spell("wish"),
    targets: ["lyra"],
    choice: "stress",
    d20: () => 10,
    roll: (() => {
      const seq = [2, 3, 25] // 2d4=5 days, d100=25 (<= 33 -> lost forever)
      return () => seq.shift() ?? 10
    })(),
  })
  assert.ok(stressLost.facts.some((f) => f.includes("never cast Wish again")))
  assert.equal(stressLost.characters[0]?.spellEffects?.find((e) => e.spell === "wish")?.choice, "lost-forever")
})

test("SRD 5.2.1 Detect Magic scans magic items and respects Arcanist's Magic Aura nonmagical masking", () => {
  const maskedAlly: Castee = {
    ...ally,
    sheet: { ...ally.sheet!, items: [{ id: "ring-of-protection", attuned: true }] },
    spellEffects: [{ spell: "arcanists-magic-aura", by: "lyra", choice: "nonmagical" }],
  }
  const maskedScan = castSpell({ characters: [lyra, maskedAlly], casterId: "lyra", spell: spell("detect-magic"), targets: [], d20: () => 10, roll: () => 4 })
  assert.ok(!maskedScan.facts.some((f) => f.includes("Ring of Protection")))

  const plainAlly: Castee = { ...ally, sheet: { ...ally.sheet!, items: [{ id: "ring-of-protection", attuned: true }] } }
  const plainScan = castSpell({ characters: [lyra, plainAlly], casterId: "lyra", spell: spell("detect-magic"), targets: [], d20: () => 10, roll: () => 4 })
  assert.ok(plainScan.facts.some((f) => f.includes("Ring of Protection")))
})

test("SRD 5.2.1 Magic Items: Cube of Force (6 spells DC 17), Instant Fortress (zero-damage push), Manual of Golems (6d6 Psychic), Spell Scroll copy", () => {
  // Cube of Force runs in full with its 6 SRD 5.2.1 spells.
  const cube = magicItemById.get("cube-of-force")!
  assert.equal(itemLabel(cube), "run")
  assert.equal(cube.spells?.length, 6)

  // Instant Fortress pushes creatures clear with ZERO damage (2024 SRD 5.2.1 p. 227).
  const fortHolder = { ...lyra, sheet: { ...archmageSheet, items: [{ id: "instant-fortress", attuned: true as const }] } }
  const deployed = activateItem({ characters: [fortHolder, foe], actorId: "lyra", itemId: "instant-fortress", mode: "expand", roll: () => 10 })
  assert.equal(deployed.characters.find((c) => c.id === "bandit")?.hitPoints, 11)
  assert.ok(deployed.facts.some((f) => f.includes("zero damage")))

  // Manual of Golems deals 6d6 Psychic to a level-1 hero without two L5 slots (SRD 5.2.1 p. 229).
  const novice = { ...ally, sheet: { ...ally.sheet!, items: [{ id: "manual-of-golems" }] } }
  const readFail = activateItem({ characters: [novice], actorId: "branka", itemId: "manual-of-golems", mode: "read", roll: () => 2 })
  assert.equal(readFail.characters[0]?.hitPoints, 2) // 14 - 12 (6*2) = 2
  assert.ok(readFail.facts.some((f) => f.includes("12 Psychic damage")))

  // Spell Scroll copy into Wizard spellbook (DC 10 + spell level Arcana, consumes scroll either way).
  const withScroll: Sheet = { ...lyraBase, items: [{ id: "spell-scroll", variant: "fireball" }] }
  const copied = copyScrollToSpellbook(withScroll, 0, 15)
  assert.ok("passed" in copied && copied.passed)
  assert.ok(copied.sheet.spellbook?.includes("fireball"))
  assert.equal(copied.sheet.items?.length ?? 0, 0)
})
