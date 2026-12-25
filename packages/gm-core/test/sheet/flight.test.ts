import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { attackRequirement } from "../../src/sheet/attack-roll"
import { hasCondition } from "../../src/sheet/conditions"
import { altitudeOf, canFly, type Flyer, flyMove, isAirborne, settleFlight, shouldFallFromFlight } from "../../src/sheet/flight"
import type { EncounterFloor } from "../../src/sheet/placement"
import type { Sheet } from "../../src/sheet/sheet"
import { between, canHover, distance, feetBetween, flySpeedOf } from "../../src/sheet/space"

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
  hp?: number
  position?: { x: number; y: number; z?: number }
  spellEffects?: Flyer["spellEffects"]
  conditions?: Flyer["conditions"]
  turnEffects?: Flyer["turnEffects"]
  items?: Sheet["items"]
} = {}): Flyer {
  const sheet: Sheet = {
    species: "human",
    background: "acolyte",
    class: "fighter",
    level: 4,
    abilityScores: { str: 16, dex: 14, con: 14, int: 10, wis: 12, cha: 10 },
    classSkills: ["athletics"],
    weapons: ["longsword", "longbow"],
    ...(opts.items ? { items: opts.items } : {}),
  }
  return {
    id: opts.id ?? "hero",
    name: opts.name ?? "Branka",
    type: "player",
    sheet,
    hitPoints: opts.hp ?? 36,
    position: opts.position ?? { x: 0, y: 0 },
    ...(opts.spellEffects ? { spellEffects: opts.spellEffects } : {}),
    ...(opts.conditions ? { conditions: opts.conditions } : {}),
    ...(opts.turnEffects ? { turnEffects: opts.turnEffects } : {}),
  }
}

const openFloor: EncounterFloor = { solids: [], doors: [], places: [], cast: [], party: [], spare: [] }

describe("SRD 5.2.1 3D Positions, 3D Distance, and Flyers Held at Height", () => {
  it("computes 3D Euclidean distance and gates melee vs ranged attacks by altitude", () => {
    assert.equal(between({ x: 0, y: 0 }, { x: 3, y: 4 }), 5)
    assert.equal(between({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 20 }), 20)
    assert.equal(between({ x: 0, y: 0, z: 0 }, { x: 30, y: 0, z: 40 }), 50)
    assert.equal(distance({ at: { x: 0, y: 0 } }, { at: { x: 0, y: 0, z: 25 } }), 25)

    const fighter = makeHero({ id: "hero", position: { x: 0, y: 0 } })
    const eagle: Flyer = { id: "eagle", name: "Giant Eagle", type: "npc", statBlock: "giant-eagle", hitPoints: 26, position: { x: 0, y: 0, z: 25 } }
    // Giant Eagle is Large (+2.5 ft beyond square): 25 - 2.5 = 22.5 ft away
    assert.equal(feetBetween(fighter, eagle), 22.5)

    // Melee Longsword (reach 5) is out of reach against a flyer 25 ft overhead
    const melee = attackRequirement({
      character: fighter,
      target: eagle,
      attack: { id: "longsword", name: "Longsword", kind: "melee", reach: 5, bonus: 5, damage: [{ dice: "1d8", amount: 3, type: "slashing" }] },
      present: [fighter, eagle],
      floor: openFloor,
    })
    assert.ok("ruling" in melee)
    assert.equal(melee.ruling.name, "Out Of Reach")

    // Ranged Longbow (150/600) hits cleanly at 22.5 ft 3D slant distance
    const ranged = attackRequirement({
      character: fighter,
      target: eagle,
      attack: { id: "longbow", name: "Longbow", kind: "ranged", range: { normal: 150, long: 600 }, bonus: 4, damage: [{ dice: "1d8", amount: 2, type: "piercing" }] },
      present: [fighter, eagle],
      floor: openFloor,
    })
    assert.ok("roll" in ranged)
  })

  it("moves flyers in 3D via flyMove (ascending, cruising, landing cleanly with z omitted) and blocks non-flyers", () => {
    const grounded = makeHero({ position: { x: 0, y: 0 } })
    assert.equal(canFly(grounded), false)
    const refused = flyMove({ characters: [grounded], moverId: "hero", altitude: 20 })
    assert.equal(refused.moved, false)

    // With Fly spell (60-ft Fly Speed), hero ascends 30 ft vertically and flies horizontally!
    const flying = makeHero({ position: { x: 0, y: 0 }, spellEffects: [{ spell: "fly", by: "hero", turns: 100 }] })
    assert.equal(flySpeedOf(flying), 60)
    const up = flyMove({ characters: [flying], moverId: "hero", to: { x: 0, y: 0, z: 30 } })
    assert.equal(up.moved, true)
    assert.equal(up.feet, 30)
    assert.equal(up.altitude, 30)
    assert.deepEqual(up.characters[0].position, { x: 0, y: 0, z: 30 })
    assert.equal(isAirborne(up.characters[0]), true)

    // Uses remaining 30 ft to descend and land -> z is omitted at ground level!
    const land = flyMove({ characters: up.characters, moverId: "hero", altitude: 0 })
    assert.equal(land.moved, true)
    assert.equal(land.altitude, 0)
    assert.deepEqual(land.characters[0].position, { x: 0, y: 0 })
    assert.equal("z" in (land.characters[0].position ?? {}), false)
  })

  it("drops non-hovering flyers via settleFlight when Prone, Incapacitated, Speed 0, or Fly spell ends", () => {
    // Giant Eagle knocked Prone at z = 30 -> falls 30 ft (3d6 = 12 Bludgeoning) and lands at z = 0
    const proneEagle: Flyer = {
      id: "eagle",
      name: "Giant Eagle",
      type: "npc",
      statBlock: "giant-eagle",
      hitPoints: 26,
      position: { x: 10, y: 5, z: 30 },
      conditions: [{ id: "prone" }],
    }
    assert.equal(canHover(proneEagle), false)
    assert.equal(shouldFallFromFlight(proneEagle), true)

    const dropped = settleFlight({ characters: [proneEagle], roll: falls(4, 4, 4) })
    assert.equal(dropped.falls.length, 1)
    assert.equal(dropped.falls[0].result.taken, 12)
    assert.equal(dropped.characters[0].hitPoints, 14)
    assert.deepEqual(dropped.characters[0].position, { x: 10, y: 5 })
    assert.equal(altitudeOf(dropped.characters[0]), 0)
    assert.equal(hasCondition(dropped.characters[0], "prone"), true)

    // Hero loses Concentration on Fly spell at z = 40 -> falls 40 ft (unless wearing Ring of Feather Falling!)
    const lostFly = makeHero({ id: "h1", hp: 36, position: { x: 0, y: 0, z: 40 } })
    assert.equal(shouldFallFromFlight(lostFly), true)
    const fellHero = settleFlight({ characters: [lostFly], roll: falls(3, 4, 5, 2) })
    assert.equal(fellHero.falls[0].result.taken, 14)
    assert.equal(fellHero.characters[0].hitPoints, 22)
    assert.equal(hasCondition(fellHero.characters[0], "prone"), true)

    // Freezing Burst (speed-zero) knocks a flying Adult Red Dragon out of the sky!
    const frozenDragon: Flyer = {
      id: "red",
      name: "Red Dragon",
      type: "npc",
      statBlock: "adult-red-dragon",
      hitPoints: 256,
      position: { x: 0, y: 0, z: 50 },
      turnEffects: [{ id: "speed-zero", by: "white", turns: 2 }],
    }
    assert.equal(shouldFallFromFlight(frozenDragon), true)
  })

  it("Hovering creatures stay aloft even when Prone, Incapacitated, or Speed 0", () => {
    const airElem: Flyer = {
      id: "air",
      name: "Air Elemental",
      type: "npc",
      statBlock: "air-elemental",
      hitPoints: 90,
      position: { x: 0, y: 0, z: 30 },
      conditions: [{ id: "prone" }, { id: "incapacitated" }],
      turnEffects: [{ id: "speed-zero", by: "foe", turns: 2 }],
    }
    assert.equal(canHover(airElem), true)
    assert.equal(shouldFallFromFlight(airElem), false)
    const settled = settleFlight({ characters: [airElem], roll: falls() })
    assert.equal(settled.falls.length, 0)
    assert.equal(altitudeOf(settled.characters[0]), 30)
  })

  it("does not drop non-flying creatures standing on raised rooftops or elevated balconies", () => {
    const rooftopFloor: EncounterFloor = {
      solids: [],
      doors: [],
      places: [],
      cast: [{ id: "cowl-archer", name: "Cowled Rogue", at: { x: 11.5, y: -40, z: 39.37 } }],
      party: [{ id: "hero", at: { x: 43.3, y: -52.2, z: 17.72 } }],
      spare: [],
    }
    const archer: Flyer = {
      id: "cowl-archer",
      name: "Cowled Rogue",
      type: "npc",
      statBlock: "scout",
      hitPoints: 16,
      position: { x: 11.5, y: -40, z: 39.37 },
    }
    const balconyHero = makeHero({ id: "hero", position: { x: 43.3, y: -52.2, z: 17.72 } })
    assert.equal(shouldFallFromFlight(archer, rooftopFloor), false)
    assert.equal(shouldFallFromFlight(balconyHero, rooftopFloor), false)
    const settled = settleFlight({ characters: [archer, balconyHero], floor: rooftopFloor, roll: falls() })
    assert.equal(settled.falls.length, 0)
    assert.equal(altitudeOf(settled.characters[0]), 39.37)
    assert.equal(altitudeOf(settled.characters[1]), 17.72)
  })
})
