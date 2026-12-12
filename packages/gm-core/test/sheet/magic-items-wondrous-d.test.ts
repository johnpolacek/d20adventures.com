import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { magicItemById } from "@d20/srd/magic-items"
import type { Featured } from "../../src/sheet/class-rules"
import { activateItem, itemsRested } from "../../src/sheet/item-spend"
import { itemUseProblems } from "../../src/sheet/item-use"
import { itemLabel } from "../../src/sheet/items"
import type { OwnedItem, Sheet } from "../../src/sheet/sheet"

const fighterSheet = (items: OwnedItem[]): Sheet => ({
  species: "human",
  class: "fighter",
  background: "sage",
  level: 9,
  abilityScores: { str: 18, dex: 14, con: 16, int: 10, wis: 12, cha: 10 },
  classSkills: ["athletics", "perception"],
  weapons: ["longsword"],
  items,
})

const wizardSheet = (items: OwnedItem[]): Sheet => ({
  species: "human",
  class: "wizard",
  background: "sage",
  level: 9,
  abilityScores: { str: 10, dex: 14, con: 14, int: 18, wis: 12, cha: 10 },
  classSkills: ["arcana", "investigation"],
  weapons: ["dagger"],
  items,
})

const makeHero = (items: OwnedItem[], isWizard = false): Featured => ({
  id: "hero",
  name: isWizard ? "Elara" : "Branka",
  type: "pc",
  sheet: isWizard ? wizardSheet(items) : fighterSheet(items),
  hitPoints: 60,
})

const makeOgre = (id = "ogre", hp = 59): Featured => ({
  id,
  name: "Ogre",
  type: "npc",
  statBlock: "ogre",
  hitPoints: hp,
})

const makeSwarm = (id = "rats", hp = 24): Featured => ({
  id,
  name: "Swarm of Rats",
  type: "npc",
  statBlock: "swarm-of-rats",
  hitPoints: hp,
})

const makeConstruct = (id = "golem", hp = 33): Featured => ({
  id,
  name: "Animated Armor",
  type: "npc",
  statBlock: "animated-armor",
  hitPoints: hp,
})

const fixed = (n: number) => () => n

describe("Batch 6D: Summoning, Trapping, Mount & Table Wondrous Items (SRD 5.2.1)", () => {
  it("labels all 19 Batch 6D items as 'run'", () => {
    const ids = [
      "bowl-of-commanding-water-elementals",
      "brazier-of-commanding-fire-elementals",
      "censer-of-controlling-air-elementals",
      "stone-of-controlling-earth-elementals",
      "elemental-gem",
      "ring-of-djinni-summoning",
      "bag-of-tricks",
      "horn-of-valhalla",
      "pipes-of-the-sewers",
      "figurine-of-wondrous-power",
      "feather-token",
      "horseshoes-of-speed",
      "horseshoes-of-a-zephyr",
      "iron-flask",
      "mirror-of-life-trapping",
      "bag-of-devouring",
      "efreeti-bottle",
      "bag-of-beans",
      "sending-stones",
    ]
    for (const id of ids) {
      const item = magicItemById.get(id)
      assert.ok(item, `missing ${id}`)
      assert.equal(itemLabel(item), "run", `${id} should be 'run'`)
    }
  })

  it("Elemental summoners (Bowl, Brazier, Censer, Stone) summon once per dawn and recharge on Long Rest", () => {
    const ids = [
      "bowl-of-commanding-water-elementals",
      "brazier-of-commanding-fire-elementals",
      "censer-of-controlling-air-elementals",
      "stone-of-controlling-earth-elementals",
    ] as const
    for (const id of ids) {
      const hero = makeHero([{ id }])
      const res = activateItem({ characters: [hero], actorId: "hero", itemId: id, roll: fixed(1) })
      assert.equal(res.characters[0].sheet?.items?.[0]?.used?.[id], 1)
      assert.deepEqual(itemUseProblems(res.characters[0].sheet!), [])
      const again = activateItem({ characters: res.characters, actorId: "hero", itemId: id, roll: fixed(1) })
      assert.ok(again.problem)
      const rested = itemsRested(res.characters[0].sheet!, "long", fixed(1))
      assert.equal(rested.sheet.items?.[0]?.used, undefined)
    }
  })

  it("Elemental Gem consumes the gem and summons the matching elemental; Ring of Djinni Summoning has 24h cooldown", () => {
    const hero = makeHero([{ id: "elemental-gem", variant: "Blue sapphire" }, { id: "ring-of-djinni-summoning", attuned: true }])
    const gem = activateItem({ characters: [hero], actorId: "hero", itemId: "elemental-gem", roll: fixed(1) })
    assert.match(gem.facts.join(" "), /Air Elemental/)
    assert.equal(gem.characters[0].sheet?.items?.length, 1)

    const djinni = activateItem({ characters: gem.characters, actorId: "hero", itemId: "ring-of-djinni-summoning", roll: fixed(1) })
    assert.equal(djinni.characters[0].sheet?.items?.[0]?.used?.djinni, 1)
    assert.deepEqual(itemUseProblems(djinni.characters[0].sheet!), [])
    const rested = itemsRested(djinni.characters[0].sheet!, "long", fixed(1))
    assert.equal(rested.sheet.items?.[0]?.used, undefined)
  })

  it("Bag of Tricks rolls 1d8 on color table up to 3/dawn; Horn of Valhalla checks Fighter vs Wizard proficiency", () => {
    const hero = makeHero([{ id: "bag-of-tricks", variant: "Gray" }])
    const pulled = activateItem({ characters: [hero], actorId: "hero", itemId: "bag-of-tricks", roll: fixed(7) })
    assert.match(pulled.facts.join(" "), /Dire Wolf/)
    assert.equal(pulled.characters[0].sheet?.items?.[0]?.used?.["bag-of-tricks"], 1)

    // Fighter meets Iron Horn requirement (Martial weapons -> 5 Friendly Berserkers)
    const fighter = makeHero([{ id: "horn-of-valhalla", variant: "Iron" }], false)
    const fHorn = activateItem({ characters: [fighter], actorId: "hero", itemId: "horn-of-valhalla", roll: fixed(1) })
    assert.match(fHorn.facts.join(" "), /5 Berserker/)
    assert.match(fHorn.facts.join(" "), /Friendly/)

    // Wizard lacks Martial weapons -> 5 Hostile Berserkers!
    const wizard = makeHero([{ id: "horn-of-valhalla", variant: "Iron" }], true)
    const wHorn = activateItem({ characters: [wizard], actorId: "hero", itemId: "horn-of-valhalla", roll: fixed(1) })
    assert.match(wHorn.facts.join(" "), /Hostile/)
  })

  it("Pipes of the Sewers spends charges to call swarms and sways Swarm of Rats on failed DC 15 Wis save", () => {
    const hero = makeHero([{ id: "pipes-of-the-sewers", attuned: true }])
    const swarm = makeSwarm()
    const called = activateItem({ characters: [hero, swarm], actorId: "hero", itemId: "pipes-of-the-sewers", mode: "call", charges: 2, roll: fixed(1) })
    assert.equal(called.characters[0].sheet?.items?.[0]?.spent, 2)
    const swayed = activateItem({ characters: called.characters, actorId: "hero", itemId: "pipes-of-the-sewers", mode: "sway", targetId: "rats", roll: fixed(1), d20: fixed(3) })
    assert.ok(swayed.characters[1].spellEffects?.some((e) => e.spell === "item:pipes-of-the-sewers:friendly"))
  })

  it("Figurine of Wondrous Power (Goat of Terror, Goat of Traveling, Obsidian Steed) & Feather Token (Whip) run cleanly", () => {
    const hero = makeHero([
      { id: "figurine-of-wondrous-power", variant: "Goat of Terror" },
      { id: "figurine-of-wondrous-power", variant: "Goat of Traveling" },
      { id: "feather-token", variant: "Whip" },
    ])
    const ogre = makeOgre()
    // Goat of Terror Frightened aura DC 15 Wis
    const terror = activateItem({ characters: [hero, ogre], actorId: "hero", itemIndex: 0, mode: "terror", targetId: "ogre", roll: fixed(1), d20: fixed(3) })
    assert.ok(terror.characters[1].conditions?.some((c) => c.id === "frightened"))

    // Goat of Traveling spends 4 of 24 charges
    const travel = activateItem({ characters: terror.characters, actorId: "hero", itemIndex: 1, charges: 4, roll: fixed(1) })
    assert.equal(travel.characters[0].sheet?.items?.[1]?.spent, 4)

    // Feather Token (Whip) consumes token, +9 attack vs AC 11, deals 1d6+5 Force (rolling 4 -> 9)
    const whip = activateItem({ characters: travel.characters, actorId: "hero", itemIndex: 2, targetId: "ogre", roll: fixed(4), d20: fixed(10) })
    assert.equal(whip.characters[1].hitPoints, 50)
    assert.equal(whip.characters[0].sheet?.items?.length, 2)
  })

  it("Horseshoes of Speed & Zephyr affix to mounts; Sending Stones casts Sending once per dawn", () => {
    const hero = makeHero([{ id: "horseshoes-of-speed" }, { id: "horseshoes-of-a-zephyr" }, { id: "sending-stones" }])
    const speed = activateItem({ characters: [hero], actorId: "hero", itemId: "horseshoes-of-speed", roll: fixed(1) })
    assert.ok(speed.characters[0].spellEffects?.some((e) => e.spell === "item:horseshoes-of-speed:affixed" && e.amount === 30))

    const zephyr = activateItem({ characters: speed.characters, actorId: "hero", itemId: "horseshoes-of-a-zephyr", roll: fixed(1) })
    assert.ok(zephyr.characters[0].spellEffects?.some((e) => e.spell === "item:horseshoes-of-a-zephyr:affixed"))

    const sent = activateItem({ characters: zephyr.characters, actorId: "hero", itemId: "sending-stones", roll: fixed(1) })
    assert.equal(sent.characters[0].sheet?.items?.[2]?.used?.sending, 1)
    assert.equal(itemsRested(sent.characters[0].sheet!, "long", fixed(1)).sheet.items?.[2]?.used, undefined)
  })

  it("Iron Flask traps on failed DC 17 Wis save and releases; Mirror of Life Trapping traps non-Constructs on DC 15 Cha", () => {
    const hero = makeHero([{ id: "iron-flask" }, { id: "mirror-of-life-trapping" }])
    const ogre = makeOgre()
    const golem = makeConstruct()

    const trapped = activateItem({ characters: [hero, ogre, golem], actorId: "hero", itemId: "iron-flask", targetId: "ogre", roll: fixed(1), d20: fixed(3) })
    assert.equal(trapped.characters[0].sheet?.items?.[0]?.used?.occupied, 1)
    assert.ok(trapped.characters[1].spellEffects?.some((e) => e.spell === "item:iron-flask:trapped" && e.away))
    const released = activateItem({ characters: trapped.characters, actorId: "hero", itemId: "iron-flask", mode: "release", targetId: "ogre", roll: fixed(1) })
    assert.equal(released.characters[0].sheet?.items?.[0]?.used?.occupied, 0)
    assert.ok(!released.characters[1].spellEffects?.some((e) => e.spell === "item:iron-flask:trapped"))

    // Mirror: Construct auto-succeeds; Ogre fails DC 15 Cha -> trapped in cell 1/12
    const mConstruct = activateItem({ characters: released.characters, actorId: "hero", itemId: "mirror-of-life-trapping", mode: "trap", targetId: "golem", roll: fixed(1), d20: fixed(1) })
    assert.ok(!mConstruct.characters[2].spellEffects?.some((e) => e.spell === "item:mirror-of-life-trapping:trapped"))
    const mOgre = activateItem({ characters: mConstruct.characters, actorId: "hero", itemId: "mirror-of-life-trapping", mode: "trap", targetId: "ogre", roll: fixed(1), d20: fixed(3) })
    assert.equal(mOgre.characters[0].sheet?.items?.[1]?.used?.cells, 1)
    assert.ok(mOgre.characters[1].spellEffects?.some((e) => e.spell === "item:mirror-of-life-trapping:trapped"))
  })

  it("Bag of Devouring, Efreeti Bottle, and Bag of Beans run their SRD tables & saves deterministically", () => {
    const hero = makeHero([{ id: "bag-of-devouring" }, { id: "efreeti-bottle" }, { id: "bag-of-beans" }])
    const ogre = makeOgre()

    // Bag of Devouring pulls ogre in on <= 50% and devours on start of turn
    const pulled = activateItem({ characters: [hero, ogre], actorId: "hero", itemId: "bag-of-devouring", mode: "reach", targetId: "ogre", roll: fixed(25) })
    assert.ok(pulled.characters[1].spellEffects?.some((e) => e.spell === "item:bag-of-devouring:inside"))
    const devoured = activateItem({ characters: pulled.characters, actorId: "hero", itemId: "bag-of-devouring", mode: "devour", targetId: "ogre", roll: fixed(1) })
    assert.equal(devoured.characters[1].dead, true)

    // Efreeti Bottle rolls 5 -> obedient (open 1 of 3); rolling 10 -> Wish & loses magic
    const ef1 = activateItem({ characters: [hero], actorId: "hero", itemId: "efreeti-bottle", roll: fixed(5) })
    assert.equal(ef1.characters[0].sheet?.items?.[1]?.used?.opens, 1)
    const efWish = activateItem({ characters: [hero], actorId: "hero", itemId: "efreeti-bottle", roll: fixed(10) })
    assert.equal(efWish.characters[0].sheet?.items?.some((i) => i.id === "efreeti-bottle"), false)

    // Bag of Beans dump deals 5d4 Force (DC 15 Dex half) and destroys bag
    const ogre2 = makeOgre("ogre2", 59)
    const dumped = activateItem({ characters: [hero, ogre2], actorId: "hero", itemId: "bag-of-beans", mode: "dump", targetIds: ["ogre2"], roll: fixed(4), d20: fixed(2) })
    assert.equal(dumped.characters[1].hitPoints, 39) // 59 - 20 Force
    assert.equal(dumped.characters[0].sheet?.items?.some((i) => i.id === "bag-of-beans"), false)
  })
})
