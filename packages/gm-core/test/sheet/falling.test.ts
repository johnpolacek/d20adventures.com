import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { hasCondition } from "../../src/sheet/conditions"
import { ignite, isBurning } from "../../src/sheet/environmental-hazards"
import { type Faller, fallingDiceCount, resolveFall, shoveConsequences, slowFallReduction } from "../../src/sheet/falling"
import { resolveHold } from "../../src/sheet/holds"
import type { Sheet } from "../../src/sheet/sheet"
import type { Floor } from "../../src/sheet/space"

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
  classId?: "fighter" | "monk" | "wizard"
  level?: number
  str?: number
  dex?: number
  hp?: number
  position?: { x: number; y: number }
  items?: Sheet["items"]
  spells?: string[]
  turnEffects?: Faller["turnEffects"]
} = {}): Faller & { spellSlots?: Record<string, number> } {
  const sheet: Sheet = {
    species: "human",
    background: "acolyte",
    class: opts.classId ?? "fighter",
    level: opts.level ?? 4,
    abilityScores: {
      str: opts.str ?? 16,
      dex: opts.dex ?? 14,
      con: 14,
      int: 16,
      wis: 14,
      cha: 10,
    },
    backgroundBonuses: {},
    classSkills: ["athletics", "acrobatics"],
    equipment: ["longsword"],
    ...(opts.items ? { items: opts.items } : {}),
    ...(opts.spells ? { spells: opts.spells } : {}),
  }
  return {
    id: opts.id ?? "hero",
    name: opts.name ?? "Branka",
    type: "player",
    sheet,
    hitPoints: opts.hp ?? 36,
    position: opts.position ?? { x: 0, y: 0 },
    ...(opts.turnEffects ? { turnEffects: opts.turnEffects } : {}),
  }
}

function makeNpc(id: string, statBlock: string, hp: number, position: { x: number; y: number }): Faller {
  return { id, name: id, type: "npc", statBlock, hitPoints: hp, position }
}

describe("SRD 5.2.1 Falling Damage & Shove Consequences", () => {
  it("rolls 1d6 Bludgeoning per 10 feet up to 20d6 cap and knocks Prone when taking damage", () => {
    assert.equal(fallingDiceCount(5), 0)
    assert.equal(fallingDiceCount(10), 1)
    assert.equal(fallingDiceCount(35), 3)
    assert.equal(fallingDiceCount(250), 20) // capped at 20d6

    const hero = makeHero({ hp: 36 })
    // 30-foot fall -> 3d6: rolls 4, 5, 3 = 12 Bludgeoning, lands Prone
    const res = resolveFall({
      characters: [hero],
      fallingId: "hero",
      feet: 30,
      roll: falls(4, 5, 3),
    })
    assert.equal(res.taken, 12)
    assert.equal(res.characters[0].hitPoints, 24)
    assert.equal(res.proned, true)
    assert.equal(hasCondition(res.characters[0], "prone"), true)

    // 5-foot drop -> 0 dice, 0 damage, NOT Prone
    const short = resolveFall({
      characters: [hero],
      fallingId: "hero",
      feet: 5,
      roll: falls(),
    })
    assert.equal(short.taken, 0)
    assert.equal(short.proned, false)
    assert.equal(hasCondition(short.characters[0], "prone"), false)
  })

  it("Ring of Feather Falling and Feather Fall spell prevent all falling damage and Prone", () => {
    const ringed = makeHero({ hp: 36, items: [{ id: "ring-of-feather-falling", attuned: true }] })
    const ringRes = resolveFall({
      characters: [ringed],
      fallingId: "hero",
      feet: 100,
      roll: falls(),
    })
    assert.equal(ringRes.taken, 0)
    assert.equal(ringRes.proned, false)
    assert.equal(ringRes.preventedBy, "ring-of-feather-falling")
    assert.equal(ringRes.characters[0].hitPoints, 36)

    // Ally Wizard casts Feather Fall as a Reaction
    const fighter = makeHero({ id: "fighter", name: "Branka", hp: 36, position: { x: 0, y: 0 } })
    const wizard = makeHero({
      id: "wiz",
      name: "Milos",
      classId: "wizard",
      level: 3,
      hp: 20,
      position: { x: 20, y: 0 },
      spells: ["feather-fall"],
    })
    const ffRes = resolveFall({
      characters: [fighter, wizard],
      fallingId: "fighter",
      feet: 60,
      roll: falls(),
      ask: () => true,
    })
    assert.equal(ffRes.taken, 0)
    assert.equal(ffRes.proned, false)
    assert.equal(ffRes.preventedBy, "feather-fall")
    assert.ok(ffRes.reactions.some((r) => r.id === "feather-fall"))
  })

  it("Monk level 4+ Slow Fall reduces falling damage by 5 × Monk level as a Reaction (avoiding Prone if reduced to 0)", () => {
    const monk = makeHero({ id: "monk", name: "Kira", classId: "monk", level: 4, hp: 30 })
    assert.equal(slowFallReduction(monk), 20)

    // 40-foot fall -> 4d6 = 18 damage, Slow Fall reduces by 20 -> 0 damage, NOT Prone!
    const safe = resolveFall({
      characters: [monk],
      fallingId: "monk",
      feet: 40,
      roll: falls(5, 4, 5, 4),
      ask: () => true,
    })
    assert.equal(safe.taken, 0)
    assert.equal(safe.proned, false)
    assert.equal(safe.preventedBy, "slow-fall")
    assert.equal(safe.slowFallReduced, 18)
    assert.equal(safe.characters[0].hitPoints, 30)
    assert.ok(safe.reactions.some((r) => r.id === "slow-fall"))

    // 60-foot fall -> 6d6 = 30 damage, Slow Fall reduces by 20 -> 10 damage, Prone!
    const partial = resolveFall({
      characters: [monk],
      fallingId: "monk",
      feet: 60,
      roll: falls(5, 5, 5, 5, 5, 5),
      ask: () => true,
    })
    assert.equal(partial.taken, 10)
    assert.equal(partial.proned, true)
    assert.equal(partial.characters[0].hitPoints, 20)
  })

  it("Falling into water allows a DC 15 Athletics/Acrobatics Reaction to halve damage and extinguishes Burning", () => {
    const burningHero = ignite(makeHero({ hp: 36, str: 16 })).character // Athletics +5
    assert.equal(isBurning(burningHero), true)

    // 40-foot fall into water: 4d6 = 16 dmg; water dive d20=12 + 5 = 17 >= 15 -> halved to 8! Burning extinguished!
    const res = resolveFall({
      characters: [burningHero],
      fallingId: "hero",
      feet: 40,
      intoWater: true,
      roll: falls(4, 4, 4, 4),
      d20: falls(12),
      ask: () => true,
    })
    assert.equal(res.waterDive?.halved, true)
    assert.equal(res.taken, 8)
    assert.equal(res.extinguishedBurning, true)
    assert.equal(isBurning(res.characters[0]), false)
    assert.equal(res.characters[0].hitPoints, 28)
    assert.equal(res.proned, true)
  })

  it("Shoving an enemy off a cliff edge via resolveHold triggers falling damage and knocks them Prone", () => {
    const hero = makeHero({ id: "hero", name: "Branka", str: 16, position: { x: 0, y: 0 } })
    const tough = makeNpc("tough", "tough", 32, { x: 5, y: 0 })
    const cliffFloor: Floor = {
      solids: [],
      doors: [],
      // Cliff drop starting at x >= 7.5 (tough shoved from x=5 to x=10 falls 30 feet!)
      drops: [{ shape: { kind: "rect", x: 15, y: 0, halfWidth: 7.5, halfDepth: 20, turn: 0 }, feet: 30, label: "the cliff edge" }],
    }
    // Tough save fails (d20=3), then falls 30 ft (3d6: 4, 3, 5 = 12 Bludgeoning!)
    const shoved = resolveHold({
      characters: [hero, tough],
      actorId: "hero",
      feature: { id: "unarmed-shove-push", targets: ["tough"] },
      d20: falls(3),
      roll: falls(4, 3, 5),
      floor: cliffFloor,
    })
    const fallen = shoved.characters.find((c) => c.id === "tough")!
    assert.equal(fallen.hitPoints, 20) // 32 - 12
    assert.equal(hasCondition(fallen, "prone"), true)
    assert.equal(shoved.harm[0]?.amount, 12)
    assert.ok(shoved.conditions.some((c) => c.target === "tough" && c.condition === "prone"))
    assert.ok(shoved.facts.some((f) => f.includes("falls 30 feet off the cliff edge")))
  })

  it("Shoving a Burning enemy into water plunges them in and extinguishes the flames", () => {
    const hero = makeHero({ id: "hero", name: "Branka", str: 16, position: { x: 0, y: 0 } })
    const burningBandit = ignite(makeNpc("bandit", "bandit", 11, { x: 5, y: 0 })).character
    const riverFloor: Floor = {
      solids: [],
      doors: [],
      water: [[{ x: 7, y: -20 }, { x: 25, y: -20 }, { x: 25, y: 20 }, { x: 7, y: 20 }]],
    }
    const shoved = resolveHold({
      characters: [hero, burningBandit],
      actorId: "hero",
      feature: { id: "unarmed-shove-push", targets: ["bandit"] },
      d20: falls(2),
      roll: falls(),
      floor: riverFloor,
    })
    const wetBandit = shoved.characters.find((c) => c.id === "bandit")!
    assert.equal(isBurning(wetBandit), false)
    assert.ok(shoved.facts.some((f) => f.includes("plunges into the water") && f.includes("extinguishing the flames")))

    // Also verify shoveConsequences directly on a pier drop into water
    const pierFloor: Floor = {
      solids: [],
      doors: [],
      drops: [{ shape: { kind: "rect", x: 15, y: 0, halfWidth: 7.5, halfDepth: 20, turn: 0 }, feet: 20, water: true, label: "the pier" }],
    }
    const splash = shoveConsequences({
      characters: [hero, burningBandit],
      targetId: "bandit",
      from: { x: 5, y: 0 },
      to: { x: 10, y: 0 },
      floor: pierFloor,
      roll: falls(4, 4), // 2d6 = 8
      d20: falls(16), // DC 15 dive succeeds -> halved to 4!
      ask: () => true,
    })
    assert.equal(splash.fell?.taken, 4)
    assert.equal(splash.extinguishedBurning, true)
    assert.equal(isBurning(splash.characters.find((c) => c.id === "bandit")!), false)
  })
})
