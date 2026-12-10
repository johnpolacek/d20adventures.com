import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { hasCondition } from "../../src/sheet/conditions"
import { isBurning } from "../../src/sheet/environmental-hazards"
import type { Sheet } from "../../src/sheet/sheet"
import type { Floor } from "../../src/sheet/space"
import {
  creatureThrowRange,
  isOiled,
  throwCreature,
  type Thrower,
  throwFlask,
  throwObject,
  throwPotion,
} from "../../src/sheet/throwing"

const falls = (...values: number[]) => {
  let i = 0
  return () => {
    const v = values[i++]
    if (v === undefined) throw new Error("No die left to roll.")
    return v
  }
}

function makeHero(opts: {
  id?: string
  name?: string
  str?: number
  dex?: number
  hp?: number
  position?: { x: number; y: number }
  items?: Sheet["items"]
  originFeat?: Sheet["originFeat"]
} = {}): Thrower {
  const sheet: Sheet = {
    species: "human",
    background: "acolyte",
    class: "fighter",
    level: 3,
    abilityScores: {
      str: opts.str ?? 16,
      dex: opts.dex ?? 14,
      con: 14,
      int: 10,
      wis: 12,
      cha: 10,
    },
    backgroundBonuses: {},
    classSkills: ["athletics"],
    equipment: ["longsword"],
    ...(opts.items ? { items: opts.items } : {}),
    ...(opts.originFeat ? { originFeat: opts.originFeat } : {}),
  }
  return {
    id: opts.id ?? "hero",
    name: opts.name ?? "Branka",
    type: "player",
    sheet,
    hitPoints: opts.hp ?? 28,
    position: opts.position ?? { x: 0, y: 0 },
  }
}

function makeNpc(id: string, statBlock: string, hp: number, position: { x: number; y: number }, conditions?: Thrower["conditions"]): Thrower {
  return { id, name: id, type: "npc", statBlock, hitPoints: hp, position, ...(conditions ? { conditions } : {}) }
}

describe("SRD 5.2.1 Throw Objects, Flasks/Potions, and Creatures", () => {
  it("Improvised thrown object: 20/60 range, 1d4 + mod, Disadvantage at long range, no PB unless Tavern Brawler", () => {
    const hero = makeHero({ dex: 14, position: { x: 0, y: 0 } }) // DEX +2, no PB -> +2 to hit
    const bandit = makeNpc("bandit", "bandit", 11, { x: 15, y: 0 }) // AC 12
    // Normal range (15 ft): d20=10 + 2 = 12 hits AC 12! 1d4=3 + 2 = 5 Bludgeoning
    const hit = throwObject({
      characters: [hero, bandit],
      throwerId: "hero",
      targetId: "bandit",
      objectName: "a cobblestone",
      d20: falls(10),
      roll: falls(3),
    })
    assert.equal(hit.hit, true)
    assert.equal(hit.mode, "normal")
    assert.equal(hit.taken, 5)
    assert.equal(hit.characters.find((c) => c.id === "bandit")?.hitPoints, 6)

    // Long range (40 ft): Disadvantage takes min(15, 5) = 5 + 2 = 7 -> misses AC 12
    const farBandit = makeNpc("bandit", "bandit", 11, { x: 40, y: 0 })
    const miss = throwObject({
      characters: [hero, farBandit],
      throwerId: "hero",
      targetId: "bandit",
      d20: falls(15, 5),
      roll: falls(),
    })
    assert.equal(miss.mode, "disadvantage")
    assert.equal(miss.hit, false)

    // Beyond 60 ft: refused
    const oob = makeNpc("bandit", "bandit", 11, { x: 75, y: 0 })
    const refused = throwObject({
      characters: [hero, oob],
      throwerId: "hero",
      targetId: "bandit",
      d20: falls(),
      roll: falls(),
    })
    assert.ok(refused.problem?.includes("60-foot"))
  })

  it("SRD flasks: Acid (2d6), Oil (+5 Fire), Alchemist's Fire (1d4 + Oil + Burning), and Holy Water (2d8 vs Undead/Fiend only)", () => {
    const hero = makeHero({ dex: 14, position: { x: 0, y: 0 } }) // DC = 8 + 2 + 2 = 12
    const tough = makeNpc("tough", "tough", 32, { x: 15, y: 0 })

    // Acid: fails DC 12 DEX save -> 2d6 (4 + 5 = 9) Acid
    const acid = throwFlask({
      characters: [hero, tough],
      throwerId: "hero",
      targetId: "tough",
      flask: "acid",
      d20: falls(4),
      roll: falls(4, 5),
    })
    assert.equal(acid.dc, 12)
    assert.equal(acid.taken, 9)
    assert.equal(acid.characters.find((c) => c.id === "tough")?.hitPoints, 23)

    // Oil then Alchemist's Fire: coats in Oil, then Alchemist's Fire deals 1d4 (3) + 5 Oil = 8 Fire AND ignites Burning!
    const oiled = throwFlask({
      characters: acid.characters,
      throwerId: "hero",
      targetId: "tough",
      flask: "oil",
      d20: falls(3),
      roll: falls(),
    })
    assert.equal(oiled.oiled, true)
    assert.equal(isOiled(oiled.characters.find((c) => c.id === "tough")!), true)

    const fire = throwFlask({
      characters: oiled.characters,
      throwerId: "hero",
      targetId: "tough",
      flask: "alchemists-fire",
      d20: falls(3),
      roll: falls(3),
    })
    assert.equal(fire.taken, 8) // 3 + 5 Oil bonus!
    assert.equal(fire.ignited, true)
    assert.equal(isBurning(fire.characters.find((c) => c.id === "tough")!), true)
    assert.equal(isOiled(fire.characters.find((c) => c.id === "tough")!), false) // Oil consumed!

    // Holy Water: harms Skeleton (Undead) for 2d8 Radiant, does nothing to Humanoid Tough
    const skel = makeNpc("skel", "skeleton", 13, { x: 15, y: 0 })
    const holyUndead = throwFlask({
      characters: [hero, skel],
      throwerId: "hero",
      targetId: "skel",
      flask: "holy-water",
      d20: falls(2),
      roll: falls(5, 6), // 11 Radiant
    })
    assert.equal(holyUndead.taken, 11)
    assert.equal(holyUndead.characters.find((c) => c.id === "skel")?.hitPoints, 2)

    const holyHumanoid = throwFlask({
      characters: [hero, tough],
      throwerId: "hero",
      targetId: "tough",
      flask: "holy-water",
      d20: falls(2),
      roll: falls(),
    })
    assert.equal(holyHumanoid.taken, 0)
  })

  it("Thrown Healing Potion splashes onto a downed ally up to 20 ft away and spends 1 potion", () => {
    const hero = makeHero({
      id: "hero",
      position: { x: 0, y: 0 },
      items: [{ id: "potions-of-healing", variant: "Potion of Healing", count: 2 }],
    })
    const ally = makeHero({ id: "ally", name: "Milos", hp: 0, position: { x: 15, y: 0 } })
    const res = throwPotion({
      characters: [hero, ally],
      throwerId: "hero",
      targetId: "ally",
      itemId: "potions-of-healing",
      variant: "Potion of Healing",
      roll: falls(3, 4), // 2d4 + 2 = 9 HP
    })
    assert.equal(res.spent, true)
    assert.equal(res.healed, 9)
    assert.equal(res.characters.find((c) => c.id === "ally")?.hitPoints, 9)
    assert.equal(res.characters.find((c) => c.id === "hero")?.sheet?.items?.[0]?.count, undefined) // 2 -> 1 left (count omitted at 1)
  })

  it("Throw a Grappled Goblin into another enemy or off a cliff edge (ending Grapple + impact + shoveConsequences)", () => {
    const hero = makeHero({ str: 16, position: { x: 0, y: 0 } }) // STR +3 -> throw range 20 ft
    const goblin = makeNpc("goblin", "goblin-boss", 21, { x: 5, y: 0 }, [{ id: "grappled", span: "lasting", source: "hero" }])
    const tough = makeNpc("tough", "tough", 32, { x: 20, y: 0 })
    assert.equal(creatureThrowRange(hero, goblin), 20)
    assert.equal(creatureThrowRange(hero, tough), 0) // Medium cannot throw Medium (needs smaller)

    // Hurl goblin at tough (15 ft away): impact 1d4(3)+3 = 6 Bludgeoning to goblin + Prone + ends Grapple; tough fails DEX save -> takes 6!
    const hurled = throwCreature({
      characters: [hero, goblin, tough],
      throwerId: "hero",
      victimId: "goblin",
      impactTargetId: "tough",
      d20: falls(2),
      roll: falls(3),
    })
    assert.equal(hurled.thrown, true)
    assert.equal(hurled.victimDamage, 6)
    assert.equal(hurled.impactDamage, 6)
    const landedGoblin = hurled.characters.find((c) => c.id === "goblin")!
    assert.equal(hasCondition(landedGoblin, "grappled"), false)
    assert.equal(hasCondition(landedGoblin, "prone"), true)
    assert.equal(landedGoblin.hitPoints, 15) // 21 - 6
    assert.equal(hurled.characters.find((c) => c.id === "tough")?.hitPoints, 26)

    // Hurl goblin off a 20-ft cliff edge -> impact damage PLUS 2d6 falling damage!
    const cliffFloor: Floor = {
      solids: [],
      doors: [],
      drops: [{ shape: { kind: "rect", x: 25, y: 0, halfWidth: 10, halfDepth: 20, turn: 0 }, feet: 20, label: "the cliff" }],
    }
    const offCliff = throwCreature({
      characters: [hero, goblin],
      throwerId: "hero",
      victimId: "goblin",
      to: { x: 20, y: 0 },
      floor: cliffFloor,
      d20: falls(),
      roll: falls(2, 4, 3), // impact 2+3=5, then fall 2d6=7 -> total 12 dmg!
    })
    assert.equal(offCliff.characters.find((c) => c.id === "goblin")?.hitPoints, 9) // 21 - 5 - 7
    assert.ok(offCliff.facts.some((f) => f.includes("falls 20 feet off the cliff")))
  })
})
