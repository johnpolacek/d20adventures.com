import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { magicItemById } from "@d20/srd/magic-items"
import { strike } from "../../src/sheet/attack"
import type { Featured } from "../../src/sheet/class-rules"
import { deriveSheet } from "../../src/sheet/derive"
import { itemActiveSenses } from "../../src/sheet/item-effects"
import { activateItem, itemsRested } from "../../src/sheet/item-spend"
import { countOf, itemUseProblems } from "../../src/sheet/item-use"
import { itemLabel } from "../../src/sheet/items"
import type { OwnedItem, Sheet } from "../../src/sheet/sheet"

const wizardSheet = (items: OwnedItem[], overrides: Partial<Sheet> = {}): Sheet => ({
  species: "human",
  class: "wizard",
  background: "sage",
  level: 9,
  abilityScores: { str: 10, dex: 14, con: 14, int: 18, wis: 12, cha: 10 },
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
  hitPoints: 60,
  ...overrides,
})

const makeOgre = (id = "ogre", hp = 59): Featured => ({
  id,
  name: "Ogre",
  type: "npc",
  statBlock: "ogre",
  hitPoints: hp,
})

const makeSkeleton = (id = "skel", hp = 13): Featured => ({
  id,
  name: "Skeleton",
  type: "npc",
  statBlock: "skeleton",
  hitPoints: hp,
})

const makeWaterElemental = (id = "welem", hp = 114): Featured => ({
  id,
  name: "Water Elemental",
  type: "npc",
  statBlock: "water-elemental",
  hitPoints: hp,
})

const fixed = (n: number) => () => n
const seq = (...values: number[]) => {
  let i = 0
  return () => values[Math.min(i++, values.length - 1)]
}

describe("Batch 6B: Combat, Utility & Stat-Book Wondrous Items (SRD 5.2.1)", () => {
  it("labels all 23 Batch 6B items as 'run'", () => {
    const ids = [
      "bead-of-force",
      "bead-of-nourishment",
      "decanter-of-endless-water",
      "dust-of-disappearance",
      "dust-of-dryness",
      "dust-of-sneezing-and-choking",
      "gem-of-brightness",
      "gem-of-seeing",
      "helm-of-brilliance",
      "horn-of-blasting",
      "iron-bands",
      "necklace-of-fireballs",
      "pearl-of-power",
      "pipes-of-haunting",
      "rope-of-entanglement",
      "talisman-of-pure-good",
      "talisman-of-ultimate-evil",
      "manual-of-bodily-health",
      "manual-of-gainful-exercise",
      "manual-of-quickness-of-action",
      "tome-of-clear-thought",
      "tome-of-leadership-and-influence",
      "tome-of-understanding",
    ]
    for (const id of ids) {
      const item = magicItemById.get(id)
      assert.ok(item, `missing ${id}`)
      assert.equal(itemLabel(item), "run", `${id} should be 'run'`)
    }
  })

  it("Bead of Force consumes 1 bead, deals 5d4 Force + encloses on fail, and avoids damage on save", () => {
    const hero = makeHero([{ id: "bead-of-force", count: 3 }])
    const ogre1 = makeOgre("ogre1", 59)
    const ogre2 = makeOgre("ogre2", 59)
    // 5d4 rolling 3 each = 15 Force; ogre1 rolls 2 (fail), ogre2 rolls 19 (pass)
    const res = activateItem({
      characters: [hero, ogre1, ogre2],
      actorId: "hero",
      itemId: "bead-of-force",
      targetIds: ["ogre1", "ogre2"],
      roll: fixed(3),
      d20: seq(2, 19),
    })
    const nextHero = res.characters.find((c) => c.id === "hero")!
    const nextOgre1 = res.characters.find((c) => c.id === "ogre1")!
    const nextOgre2 = res.characters.find((c) => c.id === "ogre2")!
    assert.equal(nextHero.sheet?.items?.[0]?.count, 2)
    assert.equal(nextOgre1.hitPoints, 44)
    assert.ok(nextOgre1.spellEffects?.some((e) => e.spell === "item:bead-of-force:enclosed"))
    assert.equal(nextOgre2.hitPoints, 59)
    assert.ok(!nextOgre2.spellEffects?.some((e) => e.spell === "item:bead-of-force:enclosed"))
  })

  it("Bead of Nourishment consumes 1 bead and provides 1 day of Rations", () => {
    const hero = makeHero([{ id: "bead-of-nourishment", count: 2 }])
    const res = activateItem({ characters: [hero], actorId: "hero", itemId: "bead-of-nourishment", roll: fixed(1) })
    assert.equal(countOf(res.characters[0].sheet!.items![0]), 1)
    assert.match(res.facts.join(" "), /Rations/)
  })

  it("Decanter of Endless Water Geyser deals 1d4 Bludgeoning and Prone on failed DC 13 Str save", () => {
    const hero = makeHero([{ id: "decanter-of-endless-water" }])
    const ogre = makeOgre("ogre", 59)
    const res = activateItem({
      characters: [hero, ogre],
      actorId: "hero",
      itemId: "decanter-of-endless-water",
      mode: "geyser",
      targetId: "ogre",
      roll: fixed(4),
      d20: fixed(2),
    })
    const nextOgre = res.characters.find((c) => c.id === "ogre")!
    assert.equal(nextOgre.hitPoints, 55)
    assert.ok(nextOgre.conditions?.some((c) => c.id === "prone"))
  })

  it("Dust of Disappearance consumes the dust and turns hero and allies Invisible for 2d4 minutes", () => {
    const hero = makeHero([{ id: "dust-of-disappearance" }])
    const ally: Featured = { id: "ally", name: "Bram", type: "pc", sheet: clericSheet([]), hitPoints: 50 }
    const res = activateItem({
      characters: [hero, ally],
      actorId: "hero",
      itemId: "dust-of-disappearance",
      targetIds: ["ally"],
      roll: fixed(3),
    })
    const nextHero = res.characters.find((c) => c.id === "hero")!
    const nextAlly = res.characters.find((c) => c.id === "ally")!
    assert.equal(nextHero.sheet?.items, undefined)
    assert.ok(nextHero.conditions?.some((c) => c.id === "invisible"))
    assert.ok(nextAlly.conditions?.some((c) => c.id === "invisible"))
    assert.match(res.facts.join(" "), /6 minutes/)
  })

  it("Dust of Dryness deals 10d6 Necrotic (DC 13 Con half) to a Water Elemental and tracks pinches", () => {
    const hero = makeHero([{ id: "dust-of-dryness" }])
    const elem = makeWaterElemental("welem", 114)
    const res = activateItem({
      characters: [hero, elem],
      actorId: "hero",
      itemId: "dust-of-dryness",
      targetId: "welem",
      roll: fixed(4),
      d20: fixed(2), // fail DC 13 Con -> 40 Necrotic
    })
    const nextHero = res.characters.find((c) => c.id === "hero")!
    const nextElem = res.characters.find((c) => c.id === "welem")!
    assert.equal(nextElem.hitPoints, 74)
    assert.equal(nextHero.sheet?.items?.[0]?.used?.pinches, 1)
    assert.deepEqual(itemUseProblems(nextHero.sheet!), [])
    // Long rest does NOT restore pinches!
    const rested = itemsRested(nextHero.sheet!, "long", fixed(1))
    assert.equal(rested.sheet.items?.[0]?.used?.pinches, 1)
  })

  it("Dust of Sneezing and Choking incapacitates living creatures on failed DC 15 Con save while Undead auto-succeed", () => {
    const hero = makeHero([{ id: "dust-of-sneezing-and-choking" }])
    const skel = makeSkeleton("skel", 13)
    const res = activateItem({
      characters: [hero, skel],
      actorId: "hero",
      itemId: "dust-of-sneezing-and-choking",
      targetIds: ["skel"],
      roll: fixed(1),
      d20: fixed(2), // hero fails DC 15 Con; skeleton auto-succeeds
    })
    const nextHero = res.characters.find((c) => c.id === "hero")!
    const nextSkel = res.characters.find((c) => c.id === "skel")!
    assert.ok(nextHero.conditions?.some((c) => c.id === "incapacitated"))
    assert.ok(!nextSkel.conditions?.some((c) => c.id === "incapacitated"))
  })

  it("Gem of Brightness light/beam/cone spends 0/1/5 charges and blinds on failed DC 15 Con save", () => {
    const hero = makeHero([{ id: "gem-of-brightness" }])
    const ogre = makeOgre("ogre", 59)
    const light = activateItem({ characters: [hero, ogre], actorId: "hero", itemId: "gem-of-brightness", mode: "light", roll: fixed(1) })
    assert.ok(light.characters[0].spellEffects?.some((e) => e.spell === "item:gem-of-brightness:light"))
    assert.equal(light.characters[0].sheet?.items?.[0]?.spent, undefined)

    const cone = activateItem({
      characters: light.characters,
      actorId: "hero",
      itemId: "gem-of-brightness",
      mode: "cone",
      targetIds: ["ogre"],
      roll: fixed(1),
      d20: fixed(2),
    })
    assert.equal(cone.characters[0].sheet?.items?.[0]?.spent, 5)
    assert.ok(!cone.characters[0].spellEffects?.some((e) => e.spell === "item:gem-of-brightness:light"))
    assert.ok(cone.characters[1].conditions?.some((c) => c.id === "blinded"))
  })

  it("Gem of Seeing spends 1 charge for Truesight 120 ft and regains 1d3 charges at dawn", () => {
    const hero = makeHero([{ id: "gem-of-seeing", attuned: true }])
    const res = activateItem({ characters: [hero], actorId: "hero", itemId: "gem-of-seeing", roll: fixed(1) })
    const nextHero = res.characters[0]
    assert.equal(nextHero.sheet?.items?.[0]?.spent, 1)
    assert.deepEqual(itemActiveSenses(nextHero), [{ type: "truesight", range: 120 }])
    const rested = itemsRested(nextHero.sheet!, "long", fixed(2))
    assert.equal(rested.sheet.items?.[0]?.spent, undefined)
  })

  it("Helm of Brilliance grants Fire Resistance, +1d6 Fire blazing weapon in strike(), Fireball DC 18, and d20-1 explosion", () => {
    const hero = makeHero([{ id: "helm-of-brilliance", attuned: true }])
    const derived = deriveSheet(hero.sheet!)
    assert.ok(derived.resistances.includes("fire"))

    // Ignite weapon flames (+1d6 Fire)
    const lit = activateItem({ characters: [hero], actorId: "hero", itemId: "helm-of-brilliance", mode: "flames", roll: fixed(1) })
    const ogre = makeOgre("ogre", 59)
    // Longsword (1d8+0) + Helm flames (1d6 Fire): rolling 5 on d8 and 4 on d6 = 9
    const hit = strike({ attacker: lit.characters[0], target: ogre, weapon: "longsword", dice: [18], roll: seq(5, 4) })
    assert.equal(hit.damage?.total, 9)

    // Cast Fireball using 1 fire opal
    const fb = activateItem({
      characters: [lit.characters[0], ogre],
      actorId: "hero",
      itemId: "helm-of-brilliance",
      mode: "fireball",
      targetIds: ["ogre"],
      roll: fixed(3), // 8d6 = 24 Fire
      d20: fixed(2),
    })
    assert.equal(fb.characters[0].sheet?.items?.[0]?.used?.["fire-opals"], 1)
    assert.equal(fb.characters[1].hitPoints, 35)
    assert.deepEqual(itemUseProblems(fb.characters[0].sheet!), [])

    // Taking Fire damage and rolling 1 explodes helm for Radiant damage = remaining gems (99)
    const boom = activateItem({
      characters: [fb.characters[0], makeWaterElemental("elem2", 114)],
      actorId: "hero",
      itemId: "helm-of-brilliance",
      mode: "explode",
      targetIds: ["elem2"],
      roll: fixed(1),
      d20: seq(1, 2), // 1 on helm check -> explodes; 2 on elem2 DC 17 Dex -> fails
    })
    assert.equal(boom.characters[0].sheet?.items, undefined)
    assert.equal(boom.characters[1].hitPoints, 114 - 99)
  })

  it("Horn of Blasting deals 5d8 Thunder + Deafened and explodes for 10d6 Force on <= 20%", () => {
    const hero = makeHero([{ id: "horn-of-blasting" }], { hitPoints: 80 })
    const ogre = makeOgre("ogre", 59)
    // 5d8 rolling 4 each = 20 Thunder; explode roll 15 (<=20) -> 10d6 rolling 3 each = 30 Force
    const res = activateItem({
      characters: [hero, ogre],
      actorId: "hero",
      itemId: "horn-of-blasting",
      targetIds: ["ogre"],
      roll: seq(4, 4, 4, 4, 4, 15, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3),
      d20: fixed(2),
    })
    const nextHero = res.characters.find((c) => c.id === "hero")!
    const nextOgre = res.characters.find((c) => c.id === "ogre")!
    assert.equal(nextOgre.hitPoints, 39)
    assert.ok(nextOgre.conditions?.some((c) => c.id === "deafened"))
    assert.equal(nextHero.hitPoints, 26) // Wizard lvl 9 Con 14 max HP 56 - 30 Force
    assert.equal(nextHero.sheet?.items, undefined) // destroyed!
  })

  it("Iron Bands uses Dex+Prof attack roll, restrains on hit, recharges at dawn, and breaks on DC 20 Athletics", () => {
    const hero = makeHero([{ id: "iron-bands" }])
    const ogre = makeOgre("ogre", 59)
    const thrown = activateItem({
      characters: [hero, ogre],
      actorId: "hero",
      itemId: "iron-bands",
      targetId: "ogre",
      roll: fixed(1),
      d20: fixed(15), // 15 + 2(Dex) + 4(Prof) = 21 vs AC 11 -> hit
    })
    assert.ok(thrown.characters[1].conditions?.some((c) => c.id === "restrained"))
    assert.equal(thrown.characters[0].sheet?.items?.[0]?.used?.["iron-bands"], 1)
    // Second throw same day refused
    const again = activateItem({ characters: thrown.characters, actorId: "hero", itemId: "iron-bands", targetId: "ogre", roll: fixed(1), d20: fixed(15) })
    assert.ok(again.problem)
    // Dawn recharge restores use
    const rested = itemsRested(thrown.characters[0].sheet!, "long", fixed(1))
    assert.equal(rested.sheet.items?.[0]?.used, undefined)
    // Break destroys item and frees target
    const broke = activateItem({ characters: thrown.characters, actorId: "hero", itemId: "iron-bands", mode: "break", targetId: "ogre", roll: fixed(1), d20: fixed(19) })
    assert.equal(broke.characters[0].sheet?.items, undefined)
    assert.ok(!broke.characters[1].conditions?.some((c) => c.id === "restrained"))
  })

  it("Necklace of Fireballs scales +1d6 per extra bead up to 12d6 max and consumes beads permanently", () => {
    const hero = makeHero([{ id: "necklace-of-fireballs" }])
    const ogre = makeOgre("ogre", 59)
    // Throwing 3 beads -> 10d6 Fire (rolling 4 each = 40)
    const res = activateItem({
      characters: [hero, ogre],
      actorId: "hero",
      itemId: "necklace-of-fireballs",
      charges: 3,
      targetIds: ["ogre"],
      roll: fixed(4),
      d20: fixed(2),
    })
    assert.equal(res.characters[1].hitPoints, 19)
    assert.equal(res.characters[0].sheet?.items?.[0]?.used?.beads, 3)
    assert.deepEqual(itemUseProblems(res.characters[0].sheet!), [])
    // Long rest does NOT restore thrown beads
    const rested = itemsRested(res.characters[0].sheet!, "long", fixed(1))
    assert.equal(rested.sheet.items?.[0]?.used?.beads, 3)
  })

  it("Pearl of Power restores one expended level <= 3 spell slot once per dawn", () => {
    const hero = makeHero([{ id: "pearl-of-power", attuned: true }], { spellSlots: [1, 0, 2, 1] })
    const res = activateItem({ characters: [hero], actorId: "hero", itemId: "pearl-of-power", roll: fixed(1) })
    const nextHero = res.characters[0]
    // Regains highest expended slot <= 3 (level 3: 2 -> 1)
    assert.deepEqual(nextHero.spellSlots, [1, 0, 1, 1])
    assert.equal(nextHero.sheet?.items?.[0]?.used?.["pearl-of-power"], 1)
    assert.deepEqual(itemUseProblems(nextHero.sheet!), [])
    const again = activateItem({ characters: [nextHero], actorId: "hero", itemId: "pearl-of-power", roll: fixed(1) })
    assert.ok(again.problem)
    const rested = itemsRested(nextHero.sheet!, "long", fixed(1))
    assert.equal(rested.sheet.items?.[0]?.used, undefined)
  })

  it("Pipes of Haunting expends 1 charge and frightens on failed DC 15 Wis save", () => {
    const hero = makeHero([{ id: "pipes-of-haunting" }])
    const ogre = makeOgre("ogre", 59)
    const res = activateItem({
      characters: [hero, ogre],
      actorId: "hero",
      itemId: "pipes-of-haunting",
      targetIds: ["ogre"],
      roll: fixed(1),
      d20: fixed(3),
    })
    assert.equal(res.characters[0].sheet?.items?.[0]?.spent, 1)
    assert.ok(res.characters[1].conditions?.some((c) => c.id === "frightened"))
  })

  it("Rope of Entanglement restrains on failed DC 15 Dex save and lets target escape on DC 15 Athletics/Acrobatics", () => {
    const hero = makeHero([{ id: "rope-of-entanglement" }])
    const ogre = makeOgre("ogre", 59)
    const caught = activateItem({ characters: [hero, ogre], actorId: "hero", itemId: "rope-of-entanglement", targetId: "ogre", roll: fixed(1), d20: fixed(3) })
    assert.ok(caught.characters[1].conditions?.some((c) => c.id === "restrained"))
    const escaped = activateItem({ characters: caught.characters, actorId: "hero", itemId: "rope-of-entanglement", mode: "escape", targetId: "ogre", roll: fixed(1), d20: fixed(16) })
    assert.ok(!escaped.characters[1].conditions?.some((c) => c.id === "restrained"))
  })

  it("Talisman of Pure Good & Ultimate Evil slay on failed DC 20 Dex save, deal 4d6 Psychic on save, and destroy on last charge", () => {
    const cleric: Featured = {
      id: "hero",
      name: "Vael",
      type: "pc",
      sheet: clericSheet([{ id: "talisman-of-pure-good", attuned: true, spent: 6 }]), // 1 charge left!
      hitPoints: 60,
    }
    const skel = makeSkeleton("skel", 13)
    // Undead has Disadvantage on save: rolls 19 and 3 -> min 3 -> fails DC 20 -> destroyed! Last charge destroys talisman!
    const res = activateItem({
      characters: [cleric, skel],
      actorId: "hero",
      itemId: "talisman-of-pure-good",
      targetId: "skel",
      roll: fixed(4),
      d20: seq(19, 3),
    })
    assert.equal(res.characters[1].dead, true)
    assert.equal(res.characters[1].hitPoints, 0)
    assert.equal(res.characters[0].sheet?.items, undefined)

    // Ultimate Evil on successful save deals 4d6 Psychic
    const evilHero = makeHero([{ id: "talisman-of-ultimate-evil", attuned: true }])
    const rogue: Featured = { id: "rogue", name: "Nyx", type: "pc", sheet: wizardSheet([], { abilityScores: { str: 10, dex: 18, con: 14, int: 12, wis: 12, cha: 10 } }), hitPoints: 50 }
    const saved = activateItem({
      characters: [evilHero, rogue],
      actorId: "hero",
      itemId: "talisman-of-ultimate-evil",
      targetId: "rogue",
      roll: fixed(5), // 4d6 = 20 Psychic
      d20: fixed(18), // 18 + 4 = 22 >= 20
    })
    assert.equal(saved.characters[1].dead, undefined)
    assert.equal(saved.characters[1].hitPoints, 30)
    assert.equal(saved.characters[0].sheet?.items?.[0]?.spent, 1)
  })

  it("All 6 Manuals and Tomes permanently raise their ability score by +2 (up to 30) and lose magic for a century", () => {
    const cases: [string, keyof Sheet["abilityScores"]][] = [
      ["manual-of-bodily-health", "con"],
      ["manual-of-gainful-exercise", "str"],
      ["manual-of-quickness-of-action", "dex"],
      ["tome-of-clear-thought", "int"],
      ["tome-of-leadership-and-influence", "cha"],
      ["tome-of-understanding", "wis"],
    ]
    for (const [id, ability] of cases) {
      const hero = makeHero([{ id }], {}, { abilityScores: { str: 20, dex: 29, con: 14, int: 18, wis: 12, cha: 10 } })
      const before = hero.sheet!.abilityScores[ability]
      const res = activateItem({ characters: [hero], actorId: "hero", itemId: id, roll: fixed(1) })
      const nextHero = res.characters[0]
      assert.equal(nextHero.sheet!.abilityScores[ability], Math.min(30, before + 2), id)
      assert.equal(nextHero.sheet!.items?.[0]?.used?.studied, 1)
      assert.deepEqual(itemUseProblems(nextHero.sheet!), [])
      // Second read refused, even after Long Rest
      const rested = itemsRested(nextHero.sheet!, "long", fixed(1))
      const again = activateItem({ characters: [{ ...nextHero, sheet: rested.sheet }], actorId: "hero", itemId: id, roll: fixed(1) })
      assert.ok(again.problem)
    }
  })
})
