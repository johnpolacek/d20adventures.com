import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { hasCondition } from "../../src/sheet/conditions"
import { attackProp, damageProp, type DestructibleActor, dropBrazier, propCombatStats } from "../../src/sheet/destructible-props"
import { isBurning } from "../../src/sheet/environmental-hazards"
import { type EncounterHazards, lockStatusOf, normalizeHazardState, propPromptLines, propStateOf, revealedHotspotIds } from "../../src/sheet/hazards-state"
import { evaluatePropAction, resolvePropAttempt } from "../../src/sheet/props"
import type { Sheet } from "../../src/sheet/sheet"

const falls = (...values: number[]) => {
  let i = 0
  return () => {
    const v = values[i++]
    if (v === undefined) throw new Error("No die left to roll.")
    return v
  }
}

function makeHero(id = "hero", position = { x: 0, y: 0 }): DestructibleActor {
  const sheet: Sheet = {
    species: "human",
    background: "acolyte",
    class: "fighter",
    level: 3,
    abilityScores: { str: 16, dex: 12, con: 14, int: 10, wis: 12, cha: 10 },
    classSkills: ["athletics"],
    weapons: ["longsword"],
  }
  return { id, name: "Branka", type: "pc", sheet, hitPoints: 28, position }
}

function makeNpc(id: string, statBlock: string, hp: number, position: { x: number; y: number }): DestructibleActor {
  return { id, name: id, type: "npc", statBlock, hitPoints: hp, position }
}

describe("SRD 5.2.1 Destructible Props (Doors, Chests, Barrels, Braziers)", () => {
  it("enforces SRD object immunities (Poison, Psychic) and Damage Threshold", () => {
    const encounter: EncounterHazards = {
      props: [
        {
          id: "iron-door",
          label: "Iron Vault Door",
          kind: "door",
          armorClass: 19,
          hitPoints: 30,
          damageThreshold: 10,
          startsLocked: true,
        },
      ],
    }
    const hero = makeHero()

    // Poison deals 0 damage to objects
    const poison = damageProp({
      encounterId: "enc",
      encounter,
      propId: "iron-door",
      damage: 25,
      damageType: "poison",
      characters: [hero],
      d20: falls(),
      roll: falls(),
    })
    assert.equal(poison.taken, 0)
    assert.equal(poison.hpRemaining, 30)

    // Psychic deals 0 damage to objects
    const psychic = damageProp({
      encounterId: "enc",
      encounter,
      propId: "iron-door",
      damage: 25,
      damageType: "psychic",
      characters: [hero],
      d20: falls(),
      roll: falls(),
    })
    assert.equal(psychic.taken, 0)
    assert.equal(psychic.hpRemaining, 30)

    // Bludgeoning 8 < Damage Threshold 10 -> deals 0 damage!
    const glancing = damageProp({
      encounterId: "enc",
      encounter,
      propId: "iron-door",
      damage: 8,
      damageType: "bludgeoning",
      characters: [hero],
      d20: falls(),
      roll: falls(),
    })
    assert.equal(glancing.taken, 0)
    assert.equal(glancing.hpRemaining, 30)

    // Bludgeoning 14 >= Damage Threshold 10 -> deals 14 damage (16 HP left)
    const solid = damageProp({
      encounterId: "enc",
      encounter,
      propId: "iron-door",
      damage: 14,
      damageType: "bludgeoning",
      characters: [hero],
      d20: falls(),
      roll: falls(),
    })
    assert.equal(solid.taken, 14)
    assert.equal(solid.hpRemaining, 16)
  })

  it("smashes a locked wooden door and chest open (breaking linked lock, revealing hotspot, enabling loot)", () => {
    const encounter: EncounterHazards = {
      locks: [{ id: "cellar-lock", label: "Cellar Lock", dc: 15 }],
      props: [
        {
          id: "cellar-door",
          label: "Oak Cellar Door",
          kind: "door",
          lockId: "cellar-lock",
          revealsHotspotId: "hidden-stairs",
          setsFlag: "cellar_breached",
        },
        {
          id: "strongbox",
          label: "Banded Chest",
          kind: "chest",
          startsLocked: true,
          hitPoints: 12,
          loot: [{ id: "gold", copper: 500 }],
        },
      ],
    }
    const hero = makeHero()
    const stats = propCombatStats(encounter.props![0])
    assert.equal(stats.armorClass, 15)
    assert.equal(stats.maxHp, 18)

    // Attack door with +5: d20=12 -> 17 hits AC 15, deals 20 slashing -> smashed!
    const smashedDoor = attackProp({
      encounterId: "enc",
      encounter,
      propId: "cellar-door",
      attackBonus: 5,
      damage: 20,
      damageType: "slashing",
      characters: [hero],
      actorId: "hero",
      d20: falls(12),
      roll: falls(),
    })
    assert.equal(smashedDoor.hit, true)
    assert.equal(smashedDoor.destroyed, true)
    assert.equal(lockStatusOf(smashedDoor.state, "enc", "cellar-lock"), "broken")
    assert.ok(revealedHotspotIds("enc", encounter, smashedDoor.state).has("hidden-stairs"))
    assert.deepEqual(smashedDoor.worldEffects?.setFlags, { cellar_breached: true })
    assert.ok(propPromptLines("enc", encounter, smashedDoor.state).some((l) => l.includes("smashed open")))

    // Smash locked chest -> now can be looted, but cannot be closed/locked!
    const smashedChest = damageProp({
      encounterId: "enc",
      encounter,
      state: smashedDoor.state,
      propId: "strongbox",
      damage: 15,
      damageType: "bludgeoning",
      characters: [hero],
      d20: falls(),
      roll: falls(),
    })
    assert.equal(smashedChest.destroyed, true)
    assert.equal(propStateOf(smashedChest.state, "enc", encounter.props![1]).locked, false)

    const closeEval = evaluatePropAction({ encounterId: "enc", encounter, state: smashedChest.state, character: hero, propId: "strongbox", action: "close" })
    assert.equal(closeEval?.kind, "ruling")

    const lootEval = evaluatePropAction({ encounterId: "enc", encounter, state: smashedChest.state, character: hero, propId: "strongbox", action: "loot" })
    assert.equal(lootEval?.kind, "prop-attempt")
    const looted = resolvePropAttempt({
      encounterId: "enc",
      encounter,
      state: smashedChest.state,
      actorId: "hero",
      characters: [hero],
      attempt: { propId: "strongbox", action: "loot" },
      d20: falls(),
      roll: falls(),
      by: { step: "roll", character: "hero" },
    })
    assert.equal(looted.characters[0].sheet?.copper, 500)
  })

  it("a smashed lever opens nothing and a burnt book tells nothing", () => {
    const encounter: EncounterHazards = {
      locks: [{ id: "gate-lock", label: "Gate Lock", dc: 15, unlocksFlag: "keep.gateOpen" }],
      props: [
        { id: "winch", label: "Gate Winch", kind: "lever", unlocksLockId: "gate-lock", setsFlag: "keep.winchPulled" },
        { id: "diary", label: "Diary", kind: "book", readText: "The steward did it.", setsFlag: "keep.knowsSteward" },
      ],
    }
    const hero = makeHero("hero", { x: 5, y: 0 })
    const intact = normalizeHazardState(undefined)
    for (const [propId, action, damageType] of [
      ["winch", "pull", "bludgeoning"],
      ["diary", "read", "fire"],
    ] as const) {
      const act = (state: typeof intact) => evaluatePropAction({ encounterId: "enc", encounter, state, character: hero, propId, action })
      assert.equal(act(intact)?.kind, "prop-attempt")
      const smashed = damageProp({ encounterId: "enc", encounter, state: intact, propId, damage: 200, damageType, characters: [hero], d20: falls(), roll: falls() })
      assert.equal(smashed.destroyed, true)
      const refused = act(smashed.state)
      assert.equal(refused?.kind === "ruling" && refused.ruling.name, "Destroyed")
      // Smashed by another hero after this one chose to use it: nothing comes of it either.
      const late = resolvePropAttempt({ encounterId: "enc", encounter, state: smashed.state, actorId: "hero", characters: [hero], attempt: { propId, action }, d20: falls(), roll: falls(), by: { step: "roll", character: "hero" } })
      assert.deepEqual([late.beats, late.worldEffects, late.state.locks], [[], {}, smashed.state.locks])
    }
  })

  it("detonates an oil/powder barrel on Fire damage with Burning and chain-detonates an adjacent barrel", () => {
    const encounter: EncounterHazards = {
      props: [
        { id: "barrel-1", label: "Oil Barrel 1", kind: "barrel", position: { x: 10, y: 0 } },
        { id: "barrel-2", label: "Oil Barrel 2", kind: "barrel", position: { x: 20, y: 0 } },
      ],
    }
    const hero = makeHero("hero", { x: 50, y: 0 }) // safe distance
    const tough = makeNpc("tough", "tough", 32, { x: 15, y: 0 }) // within 15 ft of BOTH barrels!

    // Fire Bolt deals 1 Fire to barrel-1 -> instant detonation (3d6: 4,4,4 = 12) + chain-detonates barrel-2 (3d6: 3,3,3 = 9)!
    // Tough fails first DEX save (d20=2 -> 12 Fire + Burning), succeeds second DEX save (d20=16 -> 4 Fire)!
    const res = damageProp({
      encounterId: "enc",
      encounter,
      propId: "barrel-1",
      damage: 1,
      damageType: "fire",
      characters: [hero, tough],
      actorId: "hero",
      d20: falls(2, 16),
      roll: falls(4, 4, 4, 3, 3, 3),
    })
    assert.equal(res.destroyed, true)
    assert.deepEqual(res.chainDetonated, ["barrel-2"])
    assert.equal(propStateOf(res.state, "enc", encounter.props![1]).destroyed, true)
    const burntTough = res.characters.find((c) => c.id === "tough")!
    assert.equal(burntTough.hitPoints, 16) // 32 - 12 - 4
    assert.equal(isBurning(burntTough), true)
    assert.equal(res.characters.find((c) => c.id === "hero")?.hitPoints, 28) // unaffected at x=50
  })

  it("drops a hanging brazier onto enemies below for Fire damage, Burning, and Prone", () => {
    const encounter: EncounterHazards = {
      props: [{ id: "brazier-1", label: "Iron Hanging Brazier", kind: "brazier", position: { x: 10, y: 0 } }],
    }
    const hero = makeHero("hero", { x: 40, y: 0 })
    const tough = makeNpc("tough", "tough", 32, { x: 12, y: 0 })

    // Drop brazier: tough fails DC 13 DEX save (d20=4) -> 2d6 (5+4 = 9) Fire + Burning + Prone!
    const dropped = dropBrazier({
      encounterId: "enc",
      encounter,
      propId: "brazier-1",
      characters: [hero, tough],
      actorId: "hero",
      d20: falls(4),
      roll: falls(5, 4),
    })
    assert.equal(dropped.destroyed, true)
    const crushed = dropped.characters.find((c) => c.id === "tough")!
    assert.equal(crushed.hitPoints, 23) // 32 - 9
    assert.equal(isBurning(crushed), true)
    assert.equal(hasCondition(crushed, "prone"), true)
    assert.ok(dropped.conditions.some((c) => c.target === "tough" && c.condition === "prone"))
  })
})
