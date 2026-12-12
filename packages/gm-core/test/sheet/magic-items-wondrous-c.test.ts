import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { magicItemById } from "@d20/srd/magic-items"
import type { Featured } from "../../src/sheet/class-rules"
import { deriveSheet } from "../../src/sheet/derive"
import { itemActiveFlySpeed, itemAttackOffenseModes, itemLanguages } from "../../src/sheet/item-effects"
import { activateItem, itemsRested } from "../../src/sheet/item-spend"
import { itemUseProblems } from "../../src/sheet/item-use"
import { itemLabel } from "../../src/sheet/items"
import type { OwnedItem, Sheet } from "../../src/sheet/sheet"

const wizardSheet = (items: OwnedItem[], overrides: Partial<Sheet> = {}): Sheet => ({
  species: "human",
  class: "wizard",
  background: "sage",
  level: 9,
  abilityScores: { str: 10, dex: 14, con: 14, int: 20, wis: 12, cha: 14 },
  classSkills: ["arcana", "investigation"],
  weapons: ["longsword"],
  items,
  ...overrides,
})

const clericSheet = (items: OwnedItem[]): Sheet => ({
  species: "human",
  class: "cleric",
  background: "acolyte",
  level: 9,
  abilityScores: { str: 14, dex: 12, con: 14, int: 10, wis: 18, cha: 12 },
  classSkills: ["religion", "insight"],
  weapons: ["mace"],
  items,
})

const makeHero = (items: OwnedItem[], overrides: Partial<Featured> = {}, sheetOverrides: Partial<Sheet> = {}): Featured => ({
  id: "hero",
  name: "Elara",
  type: "pc",
  sheet: wizardSheet(items, sheetOverrides),
  hitPoints: 56,
  ...overrides,
})

const makeElemental = (id = "elem", statBlock = "fire-elemental", hp = 102): Featured => ({
  id,
  name: "Fire Elemental",
  type: "npc",
  statBlock,
  hitPoints: hp,
})

const makeOgre = (id = "ogre", hp = 59): Featured => ({
  id,
  name: "Ogre",
  type: "npc",
  statBlock: "ogre",
  hitPoints: hp,
})

const fixed = (n: number) => () => n
const seq = (...values: number[]) => {
  let i = 0
  return () => values[Math.min(i++, values.length - 1)]
}

describe("Batch 6C: Spell-Storing, Elemental Command & Control Wondrous Items (SRD 5.2.1)", () => {
  it("labels all 16 Batch 6C items as 'run'", () => {
    const ids = [
      "ioun-stone",
      "ring-of-spell-storing",
      "ring-of-elemental-command",
      "necklace-of-prayer-beads",
      "wind-fan",
      "amulet-of-the-planes",
      "cubic-gate",
      "hat-of-disguise",
      "hat-of-many-spells",
      "candle-of-invocation",
      "dragon-orb",
      "dimensional-shackles",
      "eversmoking-bottle",
      "lantern-of-revealing",
      "sphere-of-annihilation",
      "talisman-of-the-sphere",
    ]
    for (const id of ids) {
      const item = magicItemById.get(id)
      assert.ok(item, `missing ${id}`)
      assert.equal(itemLabel(item), "run", `${id} should be 'run'`)
    }
  })

  it("Ioun Stone (Absorption, Greater Absorption, Reserve) cancels spells up to 20 levels and stores up to 4 levels", () => {
    const hero = makeHero([{ id: "ioun-stone", variant: "Absorption", attuned: true, used: { absorbed: 17 } }])
    // Level 5 refused (max 4)
    const tooHigh = activateItem({ characters: [hero], actorId: "hero", itemId: "ioun-stone", charges: 5, roll: fixed(1) })
    assert.ok(tooHigh.problem)
    // Level 3 burns out the stone (17 + 3 = 20)
    const burned = activateItem({ characters: [hero], actorId: "hero", itemId: "ioun-stone", charges: 3, roll: fixed(1) })
    assert.equal(burned.characters[0].sheet?.items, undefined)

    // Reserve stores and casts up to 4 levels
    const resHero = makeHero([{ id: "ioun-stone", variant: "Reserve", attuned: true }])
    const stored = activateItem({ characters: [resHero], actorId: "hero", itemId: "ioun-stone", mode: "store", charges: 3, roll: fixed(1) })
    assert.equal(stored.characters[0].sheet?.items?.[0]?.used?.stored, 3)
    assert.deepEqual(itemUseProblems(stored.characters[0].sheet!), [])
    const over = activateItem({ characters: stored.characters, actorId: "hero", itemId: "ioun-stone", mode: "store", charges: 2, roll: fixed(1) })
    assert.ok(over.problem)
    const cast = activateItem({ characters: stored.characters, actorId: "hero", itemId: "ioun-stone", mode: "cast", charges: 2, roll: fixed(1) })
    assert.equal(cast.characters[0].sheet?.items?.[0]?.used?.stored, 1)
  })

  it("Ring of Spell Storing stores and casts up to 5 levels of spells", () => {
    const hero = makeHero([{ id: "ring-of-spell-storing", attuned: true }])
    const s1 = activateItem({ characters: [hero], actorId: "hero", itemId: "ring-of-spell-storing", mode: "store", charges: 3, roll: fixed(1) })
    const s2 = activateItem({ characters: s1.characters, actorId: "hero", itemId: "ring-of-spell-storing", mode: "store", charges: 2, roll: fixed(1) })
    assert.equal(s2.characters[0].sheet?.items?.[0]?.used?.stored, 5)
    assert.deepEqual(itemUseProblems(s2.characters[0].sheet!), [])
    const c1 = activateItem({ characters: s2.characters, actorId: "hero", itemId: "ring-of-spell-storing", mode: "cast", charges: 3, roll: fixed(1) })
    assert.equal(c1.characters[0].sheet?.items?.[0]?.used?.stored, 2)
  })

  it("Ring of Elemental Command grants plane focus, Elemental Bane Advantage, Compulsion DC 18, and charged spells", () => {
    const fireHero = makeHero([{ id: "ring-of-elemental-command", variant: "Fire", attuned: true }])
    const derivedFire = deriveSheet(fireHero.sheet!)
    assert.ok(derivedFire.immunities.includes("fire"))
    assert.ok(itemLanguages(fireHero.sheet!).includes("ignan"))

    const airHero = makeHero([{ id: "ring-of-elemental-command", variant: "Air", attuned: true }])
    assert.ok(deriveSheet(airHero.sheet!).resistances.includes("lightning"))
    assert.equal(itemActiveFlySpeed(airHero), 30)

    // Elemental Bane Advantage against Elementals
    const elem = makeElemental()
    assert.ok(itemAttackOffenseModes(fireHero, elem, { id: "longsword" }).some((m) => m.mode === "advantage" && m.from === "Ring of Elemental Command"))

    // Compulsion DC 18 Wis save -> Charmed
    const compelled = activateItem({
      characters: [fireHero, elem],
      actorId: "hero",
      itemId: "ring-of-elemental-command",
      mode: "compel",
      targetId: "elem",
      roll: fixed(1),
      d20: fixed(3),
    })
    assert.ok(compelled.characters[1].conditions?.some((c) => c.id === "charmed"))

    // Cast Fireball (2 charges, DC 18 Dex, 8d6 Fire)
    const ogre = makeOgre()
    const fb = activateItem({
      characters: [fireHero, ogre],
      actorId: "hero",
      itemId: "ring-of-elemental-command",
      mode: "fireball",
      targetIds: ["ogre"],
      roll: fixed(3), // 24 Fire
      d20: fixed(2),
    })
    assert.equal(fb.characters[0].sheet?.items?.[0]?.spent, 2)
    assert.equal(fb.characters[1].hitPoints, 35)
    // Wrong plane spell refused
    const wrong = activateItem({ characters: [fireHero, ogre], actorId: "hero", itemId: "ring-of-elemental-command", mode: "chain-lightning", targetId: "ogre", roll: fixed(3) })
    assert.ok(wrong.problem)
  })

  it("Necklace of Prayer Beads casts Curing (lvl 2 Cure Wounds) & Bless as Bonus Actions once per dawn", () => {
    const cleric: Featured = {
      id: "hero",
      name: "Vael",
      type: "pc",
      sheet: clericSheet([{ id: "necklace-of-prayer-beads", attuned: true }]),
      hitPoints: 20,
    }
    // 4d8 rolling 4 each + 4 Wis = 20 healed -> 40 HP
    const cured = activateItem({ characters: [cleric], actorId: "hero", itemId: "necklace-of-prayer-beads", mode: "curing", roll: fixed(4) })
    assert.equal(cured.characters[0].hitPoints, 40)
    assert.equal(cured.characters[0].sheet?.items?.[0]?.used?.curing, 1)
    assert.deepEqual(itemUseProblems(cured.characters[0].sheet!), [])
    const again = activateItem({ characters: cured.characters, actorId: "hero", itemId: "necklace-of-prayer-beads", mode: "curing", roll: fixed(4) })
    assert.ok(again.problem)
    const rested = itemsRested(cured.characters[0].sheet!, "long", fixed(1))
    assert.equal(rested.sheet.items?.[0]?.used, undefined)
  })

  it("Wind Fan casts Gust of Wind safely once per dawn and tears on cumulative 20% fail", () => {
    const hero = makeHero([{ id: "wind-fan" }])
    const ogre = makeOgre()
    const first = activateItem({ characters: [hero, ogre], actorId: "hero", itemId: "wind-fan", targetId: "ogre", roll: fixed(10), d20: fixed(2) })
    assert.equal(first.characters[0].sheet?.items?.[0]?.used?.uses, 1)
    // Second use same day rolling 15 <= 20% -> tears into tatters!
    const torn = activateItem({ characters: first.characters, actorId: "hero", itemId: "wind-fan", targetId: "ogre", roll: fixed(15), d20: fixed(2) })
    assert.equal(torn.characters[0].sheet?.items, undefined)
  })

  it("Amulet of the Planes, Cubic Gate, Hat of Disguise, and Hat of Many Spells run deterministically", () => {
    const hero = makeHero([
      { id: "amulet-of-the-planes", attuned: true },
      { id: "cubic-gate" },
      { id: "hat-of-disguise", attuned: true },
      { id: "hat-of-many-spells", attuned: true },
    ])
    // Amulet: fail DC 15 Arcana (2 + 9 = 11 < 15), d100 = 95 -> Astral Plane
    const amulet = activateItem({ characters: [hero], actorId: "hero", itemId: "amulet-of-the-planes", roll: fixed(95), d20: fixed(2) })
    assert.match(amulet.facts.join(" "), /Astral Plane/)

    // Cubic Gate spends 1 of 3 charges
    const gate = activateItem({ characters: [hero], actorId: "hero", itemId: "cubic-gate", mode: "plane-shift", roll: fixed(1) })
    assert.equal(gate.characters[0].sheet?.items?.[1]?.spent, 1)

    // Hat of Disguise toggles disguised state
    const hat = activateItem({ characters: [hero], actorId: "hero", itemId: "hat-of-disguise", roll: fixed(1) })
    assert.ok(hat.characters[0].spellEffects?.some((e) => e.spell === "item:hat-of-disguise:disguised"))

    // Hat of Many Spells: fail DC 13 Arcana (lvl 3 spell), d100 = 68 -> Poisoned
    const mishap = activateItem({ characters: [hero], actorId: "hero", itemId: "hat-of-many-spells", charges: 3, roll: fixed(68), d20: fixed(2) })
    assert.ok(mishap.characters[0].conditions?.some((c) => c.id === "poisoned"))
    // Success consumes Unknown Spell until Short/Long Rest
    const ok = activateItem({ characters: [hero], actorId: "hero", itemId: "hat-of-many-spells", charges: 3, roll: fixed(1), d20: fixed(10) })
    assert.equal(ok.characters[0].sheet?.items?.[3]?.used?.["Unknown Spell"], 1)
    assert.equal(itemsRested(ok.characters[0].sheet!, "short", fixed(1)).sheet.items?.[3]?.used, undefined)
  })

  it("Candle of Invocation grants D20 Test Advantage while lit, tracks 240 min burn, or casts Gate destroying itself", () => {
    const hero = makeHero([{ id: "candle-of-invocation", attuned: true }])
    const lit = activateItem({ characters: [hero], actorId: "hero", itemId: "candle-of-invocation", mode: "light", roll: fixed(1) })
    assert.ok(itemAttackOffenseModes(lit.characters[0], makeOgre(), { id: "longsword" }).some((m) => m.from === "Candle of Invocation"))
    const snuffed = activateItem({ characters: lit.characters, actorId: "hero", itemId: "candle-of-invocation", mode: "light", charges: 10, roll: fixed(1) })
    assert.equal(snuffed.characters[0].sheet?.items?.[0]?.used?.minutes, 10)
    // Fresh candle Gate destroys it
    const gated = activateItem({ characters: [hero], actorId: "hero", itemId: "candle-of-invocation", mode: "gate", roll: fixed(98) })
    assert.equal(gated.characters[0].sheet?.items, undefined)
    assert.match(gated.facts.join(" "), /Ysgard/)
  })

  it("Dragon Orb requires DC 15 Cha control, casts level 9 Cure Wounds (4 charges) & Death Ward (2 charges)", () => {
    const hero = makeHero([{ id: "dragon-orb", attuned: true }], { hitPoints: 10 })
    // Control check succeeds (15 + 2 = 17 >= 15)
    const ctrl = activateItem({ characters: [hero], actorId: "hero", itemId: "dragon-orb", mode: "control", roll: fixed(1), d20: fixed(15) })
    assert.ok(ctrl.characters[0].spellEffects?.some((e) => e.spell === "item:dragon-orb:controlled"))
    // Level 9 Cure Wounds: 18d8 rolling 2 each = 36 HP -> 46 HP
    const heal = activateItem({ characters: ctrl.characters, actorId: "hero", itemId: "dragon-orb", mode: "cure-wounds", roll: fixed(2) })
    assert.equal(heal.characters[0].hitPoints, 46)
    assert.equal(heal.characters[0].sheet?.items?.[0]?.spent, 4)
    // Death Ward: 2 charges
    const ward = activateItem({ characters: heal.characters, actorId: "hero", itemId: "dragon-orb", mode: "death-ward", roll: fixed(1) })
    assert.ok(ward.characters[0].spellEffects?.some((e) => e.spell === "death-ward"))
    assert.equal(ward.characters[0].sheet?.items?.[0]?.spent, 6)
  })

  it("Dimensional Shackles, Eversmoking Bottle, and Lantern of Revealing run cleanly", () => {
    const hero = makeHero([{ id: "dimensional-shackles" }, { id: "eversmoking-bottle" }, { id: "lantern-of-revealing" }])
    const ogre: Featured = { ...makeOgre(), conditions: [{ id: "incapacitated" }] }
    const bound = activateItem({ characters: [hero, ogre], actorId: "hero", itemId: "dimensional-shackles", targetId: "ogre", roll: fixed(1) })
    assert.ok(bound.characters[1].spellEffects?.some((e) => e.spell === "item:dimensional-shackles:bound"))

    const smoke = activateItem({ characters: [hero], actorId: "hero", itemId: "eversmoking-bottle", roll: fixed(1) })
    assert.ok(smoke.characters[0].spellEffects?.some((e) => e.spell === "item:eversmoking-bottle:open"))

    const lantern = activateItem({ characters: [hero], actorId: "hero", itemId: "lantern-of-revealing", roll: fixed(1) })
    assert.ok(lantern.characters[0].spellEffects?.some((e) => e.spell === "item:lantern-of-revealing:lit"))
  })

  it("Sphere of Annihilation + Talisman of the Sphere grant Advantage on DC 25 Arcana, 10+10*Int move, and 8d10 Force obliteration", () => {
    const hero = makeHero([{ id: "sphere-of-annihilation" }, { id: "talisman-of-the-sphere", attuned: true }])
    // Int 20 (+5) + Prof 4 = +9 Arcana; Talisman gives Advantage: rolls 4 and 18 -> 18 + 9 = 27 >= 25!
    const ctrl = activateItem({
      characters: [hero],
      actorId: "hero",
      itemId: "sphere-of-annihilation",
      mode: "control",
      roll: fixed(1),
      d20: seq(4, 18),
    })
    assert.ok(ctrl.characters[0].spellEffects?.some((e) => e.spell === "item:sphere-of-annihilation:controlled"))

    // Move onto Ogre (59 HP): 8d10 rolling 8 each = 64 Force -> obliterated!
    const ogre = makeOgre("ogre", 59)
    const struck = activateItem({
      characters: [ctrl.characters[0], ogre],
      actorId: "hero",
      itemId: "sphere-of-annihilation",
      mode: "move",
      targetId: "ogre",
      roll: fixed(8),
      d20: fixed(5), // fail DC 19 Dex
    })
    assert.equal(struck.characters[1].dead, true)
    assert.match(struck.facts.join(" "), /60 feet/) // 10 + 10*5 = 60 ft with Talisman!
  })
})
