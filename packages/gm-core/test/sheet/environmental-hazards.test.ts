import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { takeAction, turnEffectsAtRoundStart, turnEffectWords } from "../../src/sheet/actions"
import { exhaustionOf, hasCondition, withCondition } from "../../src/sheet/conditions"
import {
  breathHoldRounds,
  breathState,
  burningAtTurnStart,
  canBreatheUnderwater,
  extinguish,
  type HazardBearer,
  ignite,
  isBurning,
  resumeBreathing,
  startHoldingBreath,
  startSuffocating,
  suffocationAtTurnEnd,
} from "../../src/sheet/environmental-hazards"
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
  con?: number
  hp?: number
  position?: { x: number; y: number }
  spellEffects?: HazardBearer["spellEffects"]
  items?: Sheet["items"]
  species?: Sheet["species"]
} = {}): HazardBearer {
  const sheet: Sheet = {
    species: opts.species ?? "human",
    background: "acolyte",
    class: "fighter",
    level: 3,
    abilityScores: {
      str: 14,
      dex: 12,
      con: opts.con ?? 14,
      int: 10,
      wis: 12,
      cha: 10,
    },
    backgroundBonuses: {},
    classSkills: ["athletics"],
    equipment: ["longsword"],
    ...(opts.items ? { items: opts.items } : {}),
  }
  return {
    id: opts.id ?? "hero",
    name: opts.name ?? "Branka",
    type: "player",
    sheet,
    hitPoints: opts.hp ?? 28,
    position: opts.position ?? { x: 0, y: 0 },
    ...(opts.spellEffects ? { spellEffects: opts.spellEffects } : {}),
  }
}

describe("SRD 5.2.1 Burning & Suffocation Hazards", () => {
  it("Burning deals 1d4 Fire damage at turn start, persists across rounds, and respects Fire Resistance/Immunity", () => {
    const hero = makeHero({ hp: 28 })
    const lit = ignite(hero, "goblin")
    assert.equal(lit.ignited, true)
    assert.equal(isBurning(lit.character), true)
    assert.equal(turnEffectWords(lit.character), "Burning")

    // Survives round boundary!
    const nextRound = turnEffectsAtRoundStart(lit.character)
    assert.equal(isBurning(nextRound), true)

    // Deals 1d4 Fire damage at start of turn
    const tick = burningAtTurnStart({ character: nextRound, roll: falls(3) })
    assert.equal(tick.damaged, true)
    assert.equal(tick.taken, 3)
    assert.equal(tick.character.hitPoints, 25)

    // Fire-immune creature (Fire Elemental) takes 0 Fire damage
    const elemental: HazardBearer = {
      id: "elem",
      name: "Fire Elemental",
      type: "npc",
      statBlock: "fire-elemental",
      hitPoints: 93,
    }
    const litElem = ignite(elemental)
    const elemTick = burningAtTurnStart({ character: litElem.character, roll: falls(4) })
    assert.equal(elemTick.damaged, false)
    assert.equal(elemTick.taken, 0)
    assert.equal(elemTick.character.hitPoints, 93)
  })

  it("Extinguish action drops Prone and puts out Burning; water auto-extinguishes without Prone", () => {
    const lit = ignite(makeHero({ hp: 28, position: { x: 10, y: 0 } })).character
    const acted = takeAction([lit], "hero", { action: "extinguish" })
    assert.equal(isBurning(acted.characters[0]), false)
    assert.equal(hasCondition(acted.characters[0], "prone"), true)
    assert.ok(acted.fact?.includes("drops Prone"))

    // Water extinguishes Burning automatically at turn start without damage or Prone
    const floorWithWater: Floor = {
      solids: [],
      doors: [],
      water: [[{ x: 5, y: -10 }, { x: 20, y: -10 }, { x: 20, y: 10 }, { x: 5, y: 10 }]],
    }
    const waterTick = burningAtTurnStart({ character: lit, roll: falls(), floor: floorWithWater })
    assert.equal(waterTick.damaged, false)
    assert.equal(waterTick.extinguished, true)
    assert.equal(isBurning(waterTick.character), false)
    assert.equal(hasCondition(waterTick.character, "prone"), false)
    assert.equal(waterTick.character.hitPoints, 28)

    // Dousing extinguishes without Prone
    const doused = extinguish(lit, "doused")
    assert.equal(doused.extinguished, true)
    assert.equal(isBurning(doused.character), false)
    assert.equal(hasCondition(doused.character, "prone"), false)
  })

  it("Suffocation breath hold equals 1 + CON mod minutes (min 30s = 5 rounds) and transitions to Exhaustion per turn", () => {
    assert.equal(breathHoldRounds(makeHero({ con: 14 })), 30) // 1 + 2 = 3 min = 30 rounds
    assert.equal(breathHoldRounds(makeHero({ con: 10 })), 10) // 1 + 0 = 1 min = 10 rounds
    assert.equal(breathHoldRounds(makeHero({ con: 6 })), 5) // min 30s = 5 rounds

    // Hold breath for 2 rounds -> counts down, then suffocates and gains Exhaustion each turn
    let h = startHoldingBreath(makeHero(), 2).character
    assert.deepEqual(breathState(h), { status: "holding", roundsLeft: 2 })
    assert.equal(turnEffectWords(h), "Holding Breath (2 rounds)")

    // Persists across round start
    h = turnEffectsAtRoundStart(h)
    assert.deepEqual(breathState(h), { status: "holding", roundsLeft: 2 })

    // Turn 1 end: 1 round left
    const t1 = suffocationAtTurnEnd({ character: h })
    assert.deepEqual(breathState(t1.character), { status: "holding", roundsLeft: 1 })
    assert.equal(exhaustionOf(t1.character), 0)

    // Turn 2 end: out of breath -> enters suffocation
    const t2 = suffocationAtTurnEnd({ character: t1.character })
    assert.deepEqual(breathState(t2.character), { status: "suffocating", exhaustionGained: 0 })

    // Turn 3 end: gains Exhaustion 1
    const t3 = suffocationAtTurnEnd({ character: t2.character })
    assert.equal(t3.exhaustionGained, true)
    assert.equal(exhaustionOf(t3.character), 1)
    assert.deepEqual(breathState(t3.character), { status: "suffocating", exhaustionGained: 1 })
  })

  it("Resuming breathing removes ONLY Exhaustion levels gained from suffocating, preserving prior Exhaustion", () => {
    // Hero already has 1 Exhaustion from forced march
    let h = withCondition(makeHero(), { id: "exhaustion" }).character
    assert.equal(exhaustionOf(h), 1)

    // Chokes for 2 turns -> Exhaustion climbs to 3 (1 prior + 2 from suffocating)
    h = startSuffocating(h).character
    h = suffocationAtTurnEnd({ character: h }).character
    h = suffocationAtTurnEnd({ character: h }).character
    assert.equal(exhaustionOf(h), 3)

    // Catches breath -> loses the 2 suffocation levels, retains the 1 prior Exhaustion level!
    const freed = resumeBreathing(h)
    assert.equal(freed.clearedLevels, 2)
    assert.equal(exhaustionOf(freed.character), 1)
    assert.equal(breathState(freed.character), undefined)
  })

  it("Reaching Exhaustion level 6 from suffocation kills the creature", () => {
    let h = startSuffocating(makeHero()).character
    for (let i = 0; i < 5; i++) {
      h = suffocationAtTurnEnd({ character: h }).character
      assert.equal(h.dead, undefined)
    }
    assert.equal(exhaustionOf(h), 5)
    const fatal = suffocationAtTurnEnd({ character: h })
    assert.equal(fatal.died, true)
    assert.equal(fatal.character.dead, true)
    assert.equal(fatal.character.hitPoints, 0)
  })

  it("Water Breathing spell and Amphibious monsters do not suffocate underwater", () => {
    const caster = makeHero({ spellEffects: [{ spell: "water-breathing", by: "hero", turns: 100 }] })
    assert.equal(canBreatheUnderwater(caster), true)
    const tick = suffocationAtTurnEnd({ character: caster, underwater: true })
    assert.equal(breathState(tick.character), undefined)
    assert.equal(exhaustionOf(tick.character), 0)

    const frog: HazardBearer = { id: "frog", name: "Giant Frog", type: "npc", statBlock: "giant-frog", hitPoints: 18 }
    assert.equal(canBreatheUnderwater(frog), true)
  })
})
