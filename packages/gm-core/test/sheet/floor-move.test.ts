import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import {
  buildMoveDestination,
  decodeMoveTarget,
  encodeMoveTarget,
  type FloorCreature,
  type FloorMover,
  movementPreview,
  reachableArea,
} from "../../src/sheet/floor-move"
import { takeMove } from "../../src/sheet/moves"
import { type EncounterFloor, type FloorPlanInMetres, floorFromMetres } from "../../src/sheet/placement"
import type { Sheet } from "../../src/sheet/sheet"
import { between2D, type Floor, inWater } from "../../src/sheet/space"

// Expected values are worked out by hand from SRD 5.2.1 rules and exact geometry.

const plan = (path: string) => JSON.parse(readFileSync(new URL(`../../../stage/src/plans/${path}`, import.meta.url), "utf8"))
const sheet = (JSON.parse(readFileSync(new URL("../../../../content/settings/realm-of-myr/adventures/the-midnight-summons/characters/thalbern.json", import.meta.url), "utf8")) as { sheet: Sheet })
  .sheet

const hero = (x: number, y: number, extra: Partial<FloorMover> = {}): FloorMover => ({
  id: "thalbern",
  name: "Thalbern",
  type: "pc",
  sheet,
  hitPoints: 11,
  position: { x, y },
  ...extra,
})

const openFloor: Floor = { solids: [], doors: [] }

const riverFloor = (): Floor => ({
  solids: [],
  doors: [],
  water: [
    [
      { x: 10, y: -100 },
      { x: 50, y: -100 },
      { x: 50, y: 100 },
      { x: 10, y: 100 },
    ],
  ],
})

const hasCellNear = (cells: readonly { x: number; y: number }[], x: number, y: number, tol = 1.5) =>
  cells.some((c) => Math.hypot(c.x - x, c.y - y) <= tol)

test("reachableArea covers open floor up to remainingSpeed and returns empty when unable to move", () => {
  const area = reachableArea(openFloor, hero(0, 0), 30, [])
  assert.equal(area.remainingSpeed, 30)
  assert.ok(hasCellNear(area.cells, 0, 0, 0.1))
  assert.ok(hasCellNear(area.cells, 30, 0, 0.1))
  assert.ok(hasCellNear(area.cells, 0, -30, 0.1))
  assert.ok(!hasCellNear(area.cells, 32.5, 0, 0.1))
  assert.ok(area.outline.length >= 4)

  // Zero speed or Paralyzed cannot move at all.
  const zero = reachableArea(openFloor, hero(0, 0), 0, [])
  assert.equal(zero.cells.length, 0)
  assert.equal(zero.outline.length, 0)

  const paralyzed = reachableArea(openFloor, hero(0, 0, { conditions: [{ id: "paralyzed" }] }), 30, [])
  assert.equal(paralyzed.cells.length, 0)
})

test("reachableArea is wall-aware and routes around doorways", () => {
  // Solid full-height wall along x = 10 blocking straight passage.
  const sealed: Floor = {
    solids: [{ kind: "rect", x: 10, y: 0, halfWidth: 0.5, halfDepth: 50, turn: 0 }],
    doors: [],
  }
  const sealedArea = reachableArea(sealed, hero(0, 0), 30, [])
  assert.ok(hasCellNear(sealedArea.cells, 7.5, 0, 0.5))
  assert.ok(!hasCellNear(sealedArea.cells, 12.5, 0, 0.5))
  assert.ok(!hasCellNear(sealedArea.cells, 15, 0, 0.5))

  // Two wall segments with a 5 ft doorway centered at y = 12.5 (gap from y = 10 to y = 15).
  const withDoor: Floor = {
    solids: [
      { kind: "rect", x: 10, y: -15, halfWidth: 0.5, halfDepth: 25, turn: 0 }, // y in [-40, 10]
      { kind: "rect", x: 10, y: 40, halfWidth: 0.5, halfDepth: 25, turn: 0 }, // y in [15, 65]
    ],
    doors: [[{ x: 8.5, y: 12.5 }, { x: 11.5, y: 12.5 }]],
  }
  const doorArea = reachableArea(withDoor, hero(0, 0), 30, [])
  // Going from (0,0) through doorway at (10, 12.5) to (12.5, 12.5) is ~18.5 ft <= 30 ft -> reachable!
  assert.ok(hasCellNear(doorArea.cells, 12.5, 12.5, 1))
  // Continuing all the way down the far side to (15, -10) requires ~16 + 23 = 39 ft > 30 ft -> unreachable!
  assert.ok(!hasCellNear(doorArea.cells, 15, -10, 1))
})

test("reachableArea accounts for Difficult Terrain (set rubble and Web) and flying ignores ground rubble", () => {
  const rubbleFloor: Floor = {
    solids: [],
    doors: [],
    hazards: [
      {
        id: "rubble-1",
        kind: "rubble",
        label: "fallen rubble",
        shape: { kind: "rect", x: 15, y: 0, halfWidth: 15, halfDepth: 40, turn: 0 }, // x in [0, 30]
      },
    ],
  }
  // Entire east half x in [0, 30] is rubble (2x cost): 30 ft speed reaches 15 ft east, not 20 ft.
  const area = reachableArea(rubbleFloor, hero(0, 0), 30, [])
  assert.equal(area.hasDifficultTerrain, true)
  assert.ok(hasCellNear(area.cells, 15, 0, 0.5))
  assert.ok(!hasCellNear(area.cells, 20, 0, 0.5))
  const rubbleCell = area.cells.find((c) => Math.hypot(c.x - 10, c.y) < 0.5)
  assert.ok(rubbleCell?.difficult)

  // Flying hero at z = 10 ignores ground rubble and reaches the full 30 ft east.
  const flyingArea = reachableArea(rubbleFloor, hero(0, 0, { position: { x: 0, y: 0, z: 10 } }), 30, [])
  assert.ok(hasCellNear(flyingArea.cells, 30, 0, 0.5))
})

test("reachableArea accounts for swimming cost, Swim Speed, and frozen water", () => {
  // River x in [10, 50]. Hero at (0,0) with 30 ft: 10 ft dry + 10 ft swimming (20 ft cost) = (20, 0).
  const area = reachableArea(riverFloor(), hero(0, 0), 30, [])
  assert.equal(area.hasWater, true)
  assert.ok(hasCellNear(area.cells, 20, 0, 0.5))
  assert.ok(!hasCellNear(area.cells, 25, 0, 0.5))
  const waterCell = area.cells.find((c) => Math.hypot(c.x - 15, c.y) < 0.5)
  assert.ok(waterCell?.water)

  // Giant Frog has Swim Speed 30: crosses water at 1x cost, reaching (30, 0).
  const frog: FloorMover = { id: "frog", name: "Giant Frog", type: "npc", statBlock: "giant-frog", position: { x: 0, y: 0 } }
  const frogArea = reachableArea(riverFloor(), frog, 30, [])
  assert.ok(hasCellNear(frogArea.cells, 30, 0, 0.5))

  // Frozen ice bridge over water: cells on ice are Difficult Terrain (not open water).
  const frozenArea = reachableArea(riverFloor(), hero(0, 0), 30, [], {
    hazards: {
      surfaces: [
        {
          id: "ice-1",
          kind: "ice",
          label: "frozen river",
          source: "reaction",
          shape: { kind: "rect", x: 30, y: 0, halfWidth: 20, halfDepth: 40, turn: 0 },
        },
      ],
    },
  })
  const iceCell = frozenArea.cells.find((c) => Math.hypot(c.x - 15, c.y) < 0.5)
  assert.ok(iceCell)
  assert.equal(iceCell.water, false)
  assert.equal(iceCell.difficult, true)
})

test("movementPreview computes shortest path, exact feet, clamping, and wall routing", () => {
  // Straight reachable move on open floor.
  const straight = movementPreview(openFloor, hero(0, 0), { x: 15, y: 0 }, 30, [])
  assert.equal(straight.reachable, true)
  assert.equal(straight.clamped, false)
  assert.equal(straight.blocked, false)
  assert.equal(straight.cost, 15)
  assert.equal(straight.feet, 15)
  assert.equal(straight.feetRemaining, 15)
  assert.deepEqual(straight.endpoint, { x: 15, y: 0 })
  assert.equal(straight.path.length, 2)

  // Destination beyond remaining speed clamps cleanly along the path.
  const far = movementPreview(openFloor, hero(0, 0), { x: 50, y: 0 }, 30, [])
  assert.equal(far.reachable, false)
  assert.equal(far.clamped, true)
  assert.equal(far.cost, 30)
  assert.equal(far.fullCost, 50)
  assert.ok(between2D(far.endpoint, { x: 30, y: 0 }) < 0.05)

  // Wall blocking straight line from (0,0) to (15,0) with an open end at y = 8: routes around the wall corner.
  const wallFloor: Floor = {
    solids: [{ kind: "rect", x: 7.5, y: -12, halfWidth: 0.5, halfDepth: 20, turn: 0 }], // y in [-32, 8]
    doors: [],
  }
  const around = movementPreview(wallFloor, hero(0, 0), { x: 15, y: 0 }, 40, [])
  assert.equal(around.reachable, true)
  assert.ok(around.path.length >= 3)
  assert.ok(around.cost > 22 && around.cost < 26, `expected ~24 ft around corner, got ${around.cost}`)

  // With only 15 ft speed, the same around-wall path clamps before reaching (15,0).
  const aroundShort = movementPreview(wallFloor, hero(0, 0), { x: 15, y: 0 }, 15, [])
  assert.equal(aroundShort.reachable, false)
  assert.equal(aroundShort.clamped, true)
  assert.equal(aroundShort.cost, 15)
  assert.ok(aroundShort.fullCost !== undefined && aroundShort.fullCost > 22)
})

test("movementPreview prices Difficult Terrain, Swimming, and cheaper detours accurately", () => {
  // Rubble band across x in [5, 15]: walking straight from (0,0) to (20,0) = 5 + 10*2 + 5 = 30 ft cost.
  const bandFloor: Floor = {
    solids: [],
    doors: [],
    hazards: [
      {
        id: "rubble-band",
        kind: "rubble",
        label: "rubble",
        shape: { kind: "rect", x: 10, y: 0, halfWidth: 5, halfDepth: 50, turn: 0 },
      },
    ],
  }
  const through = movementPreview(bandFloor, hero(0, 0), { x: 20, y: 0 }, 30, [])
  assert.equal(through.reachable, true)
  assert.equal(through.difficultTerrain, true)
  assert.equal(through.straightFeet, 20)
  assert.equal(through.cost, 30)

  // Clamping inside Difficult Terrain with 20 ft budget: 5 ft normal + 7.5 ft rubble = (12.5, 0).
  const clampedRubble = movementPreview(bandFloor, hero(0, 0), { x: 20, y: 0 }, 20, [])
  assert.equal(clampedRubble.reachable, false)
  assert.equal(clampedRubble.clamped, true)
  assert.equal(clampedRubble.difficultTerrain, true)
  assert.equal(clampedRubble.cost, 20)
  assert.ok(between2D(clampedRubble.endpoint, { x: 12.5, y: 0 }) < 0.1)

  // Small 6x6 rubble patch in the middle: detouring around it beats wading through it!
  const patchFloor: Floor = {
    solids: [],
    doors: [],
    hazards: [
      {
        id: "small-patch",
        kind: "rubble",
        label: "rubble patch",
        shape: { kind: "rect", x: 10, y: 0, halfWidth: 5, halfDepth: 2, turn: 0 },
      },
    ],
  }
  const detour = movementPreview(patchFloor, hero(0, 0), { x: 20, y: 0 }, 30, [])
  assert.equal(detour.reachable, true)
  assert.ok(detour.cost < 29, `expected detour under 29 ft (straight through costs 30), got ${detour.cost}`)

  // Swimming across river without Swim Speed vs with Swim Speed.
  const swim = movementPreview(riverFloor(), hero(0, 0), { x: 30, y: 0 }, 30, [])
  assert.equal(swim.reachable, false)
  assert.equal(swim.clamped, true)
  assert.equal(swim.swimming, true)
  assert.equal(swim.swimmingExtraCost, true)
  assert.equal(swim.cost, 30)
  assert.ok(between2D(swim.endpoint, { x: 20, y: 0 }) < 0.1)

  const frog: FloorMover = { id: "frog", name: "Giant Frog", type: "npc", statBlock: "giant-frog", position: { x: 0, y: 0 } }
  const frogSwim = movementPreview(riverFloor(), frog, { x: 30, y: 0 }, 30, [])
  assert.equal(frogSwim.reachable, true)
  assert.equal(frogSwim.swimming, true)
  assert.equal(frogSwim.swimmingExtraCost, false)
  assert.equal(frogSwim.cost, 30)
})

test("movementPreview detects Opportunity Attacks accurately along paths", () => {
  const bandit = (x: number, y: number, extra: Partial<FloorCreature> = {}): FloorCreature => ({
    id: "bandit",
    name: "Bandit",
    type: "npc",
    statBlock: "bandit",
    hitPoints: 11,
    position: { x, y },
    ...extra,
  })

  // Leaving a Bandit's 5 ft reach triggers OA.
  const leaving = movementPreview(openFloor, hero(0, 0), { x: 20, y: 0 }, 30, [bandit(5, 0)])
  assert.deepEqual(leaving.opportunityAttackers.map((t) => t.id), ["bandit"])

  // Staying within the Bandit's 5 ft reach (circling around to an adjacent 5 ft spot) does NOT trigger OA.
  const circling = movementPreview(openFloor, hero(0, 0), { x: 5, y: 5 }, 30, [bandit(5, 0)])
  assert.equal(circling.opportunityAttackers.length, 0)

  // Passing through a Bandit's 5 ft reach and exiting the far side triggers OA.
  const passing = movementPreview(openFloor, hero(0, 0), { x: 20, y: 0 }, 30, [bandit(10, 4)])
  assert.deepEqual(passing.opportunityAttackers.map((t) => t.id), ["bandit"])

  // Reach-10 Hill Giant triggers OA when leaving 10 ft reach.
  const giant: FloorCreature = { id: "giant", name: "Hill Giant", type: "npc", statBlock: "hill-giant", hitPoints: 105, position: { x: 10, y: 0 } }
  const leaveGiant = movementPreview(openFloor, hero(0, 0), { x: -15, y: 0 }, 30, [giant])
  assert.deepEqual(leaveGiant.opportunityAttackers.map((t) => t.id), ["giant"])

  // Disengage or out-of-combat suppresses OA.
  const disengaged = movementPreview(openFloor, hero(0, 0), { x: 20, y: 0 }, 30, [bandit(5, 0)], { disengaged: true })
  assert.equal(disengaged.opportunityAttackers.length, 0)
  const outOfFight = movementPreview(openFloor, hero(0, 0), { x: 20, y: 0 }, 30, [bandit(5, 0)], { fight: false })
  assert.equal(outOfFight.opportunityAttackers.length, 0)

  // Reacted, Blinded, Down, or Ally/Bystander cannot make an OA.
  const reacted = movementPreview(openFloor, hero(0, 0), { x: 20, y: 0 }, 30, [bandit(5, 0, { turnEffects: [{ id: "reacted", by: "bandit", turns: 1 }] })])
  assert.equal(reacted.opportunityAttackers.length, 0)
  const blinded = movementPreview(openFloor, hero(0, 0), { x: 20, y: 0 }, 30, [bandit(5, 0, { conditions: [{ id: "blinded" }] })])
  assert.equal(blinded.opportunityAttackers.length, 0)
  const ally = movementPreview(openFloor, hero(0, 0), { x: 20, y: 0 }, 30, [bandit(5, 0, { side: "party" })])
  assert.equal(ally.opportunityAttackers.length, 0)

  // Solid wall between Bandit and hero blocks OA.
  const walled: Floor = { solids: [{ kind: "rect", x: 2.5, y: 0, halfWidth: 0.5, halfDepth: 20, turn: 0 }], doors: [] }
  const behindWall = movementPreview(walled, hero(0, 0), { x: -15, y: 0 }, 30, [bandit(5, 0)])
  assert.equal(behindWall.opportunityAttackers.length, 0)
})

test("structured move targets encode/decode cleanly and execute through takeMove({ ask: { at } })", () => {
  const floor: EncounterFloor = {
    solids: [{ kind: "rect", x: 10, y: -10, halfWidth: 0.5, halfDepth: 15, turn: 0 }],
    doors: [],
    places: [{ id: "gangway", label: "the gangway", at: { x: 18, y: 10 } }],
    cast: [],
    party: [],
    spare: [],
  }
  const preview = movementPreview(floor, hero(0, 0), { x: 18, y: 10 }, 30, [])
  assert.equal(preview.reachable, true)

  const dest = buildMoveDestination(preview, floor.places)
  assert.equal(dest.placeId, "gangway")
  assert.equal(dest.target.kind, "place")
  assert.ok(dest.text.includes("the gangway"))

  const decoded = decodeMoveTarget(dest.target.id)
  assert.ok(decoded)
  assert.ok(between2D(decoded, { x: 18, y: 10 }) < 0.2)

  // Non-coordinate and malformed ids decode to undefined.
  assert.equal(decodeMoveTarget("gangway"), undefined)
  assert.equal(decodeMoveTarget("at:bad,coord"), undefined)
  assert.equal(decodeMoveTarget(undefined), undefined)

  // Encoding round-trip.
  const encoded = encodeMoveTarget({ x: -12.34, y: 7.89 }, "Test Spot")
  assert.deepEqual(decodeMoveTarget(encoded.id), { x: -12.3, y: 7.9 })

  // Executing the picked coordinate through takeMove lands at the picked spot.
  const moved = takeMove({ floor, mover: hero(0, 0), others: [], ask: { at: decoded } })
  assert.ok(moved)
  assert.ok(between2D(moved.at, { x: 18, y: 10 }) < 0.2)
})

test("reachableArea and movementPreview work on a real authored encounter floor (Battle on the Boat)", () => {
  const floor = floorFromMetres({ ...plan("sets/realm-of-myr-mordava-river-pier.json"), ...plan("encounters/battle-on-the-boat.json") } as FloorPlanInMetres)
  const start = floor.party[0].at
  const mover = hero(start.x, start.y)
  const area = reachableArea(floor, mover, 30, [])
  assert.ok(area.cells.length > 20)
  assert.ok(area.outline.length > 4)
  assert.equal(inWater(floor.water, area.origin), false)

  const gangway = floor.places.find((p) => p.id === "gangway") ?? floor.places[0]
  assert.ok(gangway)
  const preview = movementPreview(floor, mover, gangway.at, 30, [])
  assert.ok(preview.path.length >= 2)
  assert.ok(preview.cost > 0 && preview.cost <= 30)
})
