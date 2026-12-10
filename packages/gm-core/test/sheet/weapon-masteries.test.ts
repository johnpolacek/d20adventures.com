import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { strike, strikeFacts } from "../../src/sheet/attack"
import { attackRequirement, followingRoll, type InScene } from "../../src/sheet/attack-roll"
import { attacksOf } from "../../src/sheet/attack"
import { hasCondition } from "../../src/sheet/conditions"
import { withUsedThisTurn } from "../../src/sheet/feature-rules"
import { attackWithReactions } from "../../src/sheet/reactions"
import type { Sheet } from "../../src/sheet/sheet"
import type { Floor } from "../../src/sheet/space"
import type { RequiredAttack } from "../../src/validations/roll-requirement-schema"

const falls =
  (...dice: number[]) =>
  () => {
    if (!dice.length) throw new Error("No die left to roll.")
    return dice.shift() as number
  }

function fighterSheet(weapons: string[], masteries: string[], overrides?: Partial<Sheet>): Sheet {
  return {
    class: "fighter",
    level: 1,
    species: "human",
    background: "acolyte",
    abilityScores: { str: 16, dex: 10, con: 14, int: 10, wis: 10, cha: 10 }, // Str +3, PB +2
    classSkills: ["athletics", "perception"],
    weapons,
    weaponMasteries: masteries,
    ...overrides,
  }
}

const bandit = (id: string, pos?: { x: number; y: number }, hp = 11) => ({
  id,
  name: `Bandit ${id}`,
  type: "npc" as const,
  statBlock: "bandit",
  hitPoints: hp,
  ...(pos ? { position: pos } : {}),
})

const openFloor: Floor = { solids: [], doors: [] }

describe("SRD 5.2.1 Weapon Masteries (Graze, Topple, Cleave)", () => {
  it("Graze deals ability modifier damage of the weapon's type on a miss (respecting resistances and Tactical Master)", () => {
    const hero = { id: "hero", name: "Branka", type: "pc" as const, sheet: fighterSheet(["greatsword"], ["greatsword"]), hitPoints: 12 }
    const foe = bandit("1", undefined, 11)
    // Natural 2 + 5 = 7 misses AC 12 -> Graze deals Str mod (+3) Slashing damage!
    const missed = strike({ attacker: hero, target: foe, weapon: "greatsword", dice: [2], roll: falls() })
    assert.equal(missed.roll.hit, false)
    assert.equal(missed.taken, 3)
    assert.equal(missed.target.hitPoints, 8)
    assert.deepEqual(missed.features, ["Graze"])
    assert.match(strikeFacts("Branka", "Bandit 1", missed), /MISSES.*Grazes for 3 slashing damage/)

    // Without Greatsword mastery, a miss deals 0 damage.
    const unmastered = { ...hero, sheet: fighterSheet(["greatsword"], ["longsword"]) }
    const plainMiss = strike({ attacker: unmastered, target: foe, weapon: "greatsword", dice: [2], roll: falls() })
    assert.equal(plainMiss.taken, 0)
    assert.equal(plainMiss.target.hitPoints, 11)

    // With Str 10 (+0), Graze deals 0 damage.
    const weak = { ...hero, sheet: fighterSheet(["greatsword"], ["greatsword"], { abilityScores: { str: 10, dex: 10, con: 14, int: 10, wis: 10, cha: 10 } }) }
    const zeroMiss = strike({ attacker: weak, target: foe, weapon: "greatsword", dice: [2], roll: falls() })
    assert.equal(zeroMiss.taken, 0)
  })

  it("Topple forces a CON save (DC 8 + attack mod + PB) on a hit and knocks target Prone on failure", () => {
    const hero = { id: "hero", name: "Branka", type: "pc" as const, sheet: fighterSheet(["maul"], ["maul"]), hitPoints: 12 }
    // DC = 8 + 3 (Str) + 2 (PB) = 13. Bandit CON save is +1.
    const foe1 = bandit("1", undefined, 11)
    // Hit (d20=15): Maul 2d6 -> 2, 2 (+3 = 7 dmg -> 4 HP left); CON save d20=5 (+1 = 6 < 13) -> fails -> Prone!
    const failed = strike({ attacker: hero, target: foe1, weapon: "maul", dice: [15], roll: falls(2, 2, 5) })
    assert.equal(failed.roll.hit, true)
    assert.equal(hasCondition(failed.target, "prone"), true)
    assert.equal(failed.riders?.[0]?.effect, "topple")
    assert.equal(failed.riders?.[0]?.save?.dc, 13)
    assert.equal(failed.riders?.[0]?.took, true)
    assert.match(strikeFacts("Branka", "Bandit 1", failed), /Topple forces a Constitution save \(DC 13\): Bandit 1 fails and falls Prone/)

    // Save succeeds (d20=15 + 1 = 16 >= 13) -> stays standing!
    const foe2 = bandit("2", undefined, 11)
    const saved = strike({ attacker: hero, target: foe2, weapon: "maul", dice: [15], roll: falls(2, 2, 15) })
    assert.equal(hasCondition(saved.target, "prone"), false)
    assert.equal(saved.riders?.[0]?.took, false)
    assert.match(strikeFacts("Branka", "Bandit 2", saved), /stays standing/)
  })

  it("Cleave triggers a once-per-turn melee attack against a second foe within 5 ft of the first with positive ability mod stripped", () => {
    const hero = {
      id: "hero",
      name: "Branka",
      type: "pc" as const,
      sheet: fighterSheet(["greataxe"], ["greataxe"]),
      hitPoints: 12,
      position: { x: 0, y: 0 },
    }
    const b1 = bandit("1", { x: 5, y: 0 }, 11)
    const b2 = bandit("2", { x: 5, y: 5 }, 11) // 5 ft from b1, ~7 ft? Wait: 5 ft diagonal (within 5 ft of hero at 5,0 -> put hero at 0,0, b1 at 5,0, b2 at 2.5,4 -> both within 5 ft of hero and each other!)
    const near1 = bandit("1", { x: 5, y: 0 }, 11)
    const near2 = bandit("2", { x: 2.5, y: 4 }, 11) // dist(hero, near2)=4.72<=5, dist(near1, near2)=4.72<=5
    const far = bandit("3", { x: 25, y: 0 }, 11)
    const axe = attacksOf(hero)[0]
    const firstAsk = attackRequirement({ character: hero as unknown as InScene, target: near1 as unknown as InScene, attack: axe, present: [hero, near1, near2, far] as unknown as InScene[], floor: openFloor })
    assert.ok("roll" in firstAsk)

    // On a MISS (hit: false), Cleave does NOT trigger.
    const afterMiss = followingRoll({
      character: hero as unknown as InScene,
      made: firstAsk.roll,
      present: [hero, near1, near2, far] as unknown as InScene[],
      floor: openFloor,
      hit: false,
    })
    assert.equal(afterMiss, undefined)

    // On a HIT (hit: true), Cleave queues a melee attack on near2 with `cleave: true`!
    const cleaveRoll = followingRoll({
      character: hero as unknown as InScene,
      made: firstAsk.roll,
      present: [hero, near1, near2, far] as unknown as InScene[],
      floor: openFloor,
      hit: true,
    }) as RequiredAttack | undefined
    assert.ok(cleaveRoll && "attack" in cleaveRoll)
    assert.equal(cleaveRoll.attack.target, "2")
    assert.equal(cleaveRoll.attack.cleave, true)

    // Executing the Cleave attack strips the +3 Str modifier (1d12 roll of 7 deals 7, NOT 10) and marks "cleave" used.
    const cleaved = attackWithReactions({
      characters: [hero, near1, near2],
      attackerId: "hero",
      targetId: "2",
      weapon: "greataxe",
      dice: [15],
      roll: falls(7),
      cleave: true,
      ask: () => false,
    })
    assert.equal(cleaved.blow.taken, 7)
    assert.equal(cleaved.target.hitPoints, 4)

    // Once used this turn, Cleave cannot trigger a second time on the same turn.
    const heroAfterCleave = cleaved.characters.find((c) => c.id === "hero")!
    const noSecondCleave = followingRoll({
      character: heroAfterCleave as unknown as InScene,
      made: firstAsk.roll,
      present: [heroAfterCleave, near1, near2, b1, b2] as unknown as InScene[],
      floor: openFloor,
      hit: true,
    })
    assert.equal(noSecondCleave, undefined)

    // Also verify Cleave skips when no other enemy is within 5 ft of the first target.
    const soloAfterHit = followingRoll({
      character: withUsedThisTurn(hero, "other", "hero") as unknown as InScene,
      made: firstAsk.roll,
      present: [hero, near1, far] as unknown as InScene[],
      floor: openFloor,
      hit: true,
    })
    assert.equal(soloAfterHit, undefined)
  })
})
