import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { floorFromMetres, type FloorPlanInMetres } from "../../src/sheet/placement"
import {
  connectorMoveCost,
  coverBetween,
  type Floor,
  inArea,
  levelAt,
  multiLevelMove,
  surfaceElevationAt,
} from "../../src/sheet/space"

const galleryFloor: Floor = {
  solids: [
    // Low 4-ft crate at (15, 0) on ground floor.
    { kind: "rect", x: 15, y: 0, halfWidth: 2, halfDepth: 2, turn: 0, top: 4 },
  ],
  doors: [],
  levels: [
    {
      id: "balcony",
      label: "upper balcony",
      z: 15,
      polygon: [
        { x: -10, y: -10 },
        { x: 10, y: -10 },
        { x: 10, y: 10 },
        { x: -10, y: 10 },
      ],
      dropEdge: true,
    },
  ],
  connectors: [
    { id: "stairs-1", kind: "stairs", from: { x: 10, y: 0, z: 0 }, to: { x: 10, y: 0, z: 15 } },
    { id: "ladder-1", kind: "ladder", from: { x: -10, y: 0, z: 0 }, to: { x: -10, y: 0, z: 15 } },
  ],
}

test("multi-level floor lookup and connector move costs (stairs vs ladder climb cost)", () => {
  assert.equal(levelAt(galleryFloor.levels, { x: 0, y: 0, z: 15 })?.id, "balcony")
  assert.equal(surfaceElevationAt(galleryFloor, { x: 0, y: 0, z: 15 }), 15)
  assert.equal(surfaceElevationAt(galleryFloor, { x: 20, y: 0, z: 0 }), 0)

  const stairs = galleryFloor.connectors![0]
  const ladder = galleryFloor.connectors![1]
  assert.equal(connectorMoveCost(stairs, false), 15)
  // SRD 5.2.1 p. 178: Climbing costs +1 extra ft per ft without a Climb Speed (2x vertical).
  assert.equal(connectorMoveCost(ladder, false), 30)
  assert.equal(connectorMoveCost(ladder, true), 15)
})

test("multiLevelMove routes across stairs, flies straight in 3D, and triggers fall when stepping off a dropEdge", () => {
  // Ground to balcony via stairs.
  const climbStairs = multiLevelMove(galleryFloor, { x: 15, y: 0, z: 0 }, { x: 5, y: 0, z: 15 }, { budgetFeet: 30 })
  assert.equal(climbStairs.usedConnector, "stairs-1")
  assert.equal(climbStairs.fellFeet, 0)
  assert.equal(climbStairs.path[climbStairs.path.length - 1]?.z, 15)

  // Flying moves straight in 3D without needing stairs.
  const flyUp = multiLevelMove(galleryFloor, { x: 15, y: 0, z: 0 }, { x: 5, y: 0, z: 15 }, { flying: true, budgetFeet: 60 })
  assert.equal(flyUp.usedConnector, undefined)
  assert.equal(flyUp.fellFeet, 0)
  assert.equal(flyUp.path.length, 2)

  // Walking off the balcony dropEdge onto unsupported ground triggers a 15-ft fall.
  const stepOff = multiLevelMove(galleryFloor, { x: 8, y: 0, z: 15 }, { x: 14, y: 0, z: 15 }, { budgetFeet: 30 })
  assert.equal(stepOff.fellFeet, 15)
  assert.equal(stepOff.path[stepOff.path.length - 1]?.z, undefined)
})

test("3D cover shoots over low crates from elevated balconies and blocks shots through solid floor slabs", () => {
  // Ground-to-ground behind 4-ft crate (4/6 = 0.67 >= 0.5 -> half cover).
  assert.equal(coverBetween(galleryFloor.solids, { at: { x: 0, y: 0, z: 0 } }, { at: { x: 20, y: 0, z: 0 } }), "half")
  // Shooting DOWN from 15-ft balcony over the 4-ft crate clears it completely!
  assert.equal(coverBetween(galleryFloor.solids, { at: { x: 0, y: 0, z: 15 } }, { at: { x: 20, y: 0, z: 0 } }), "none")
  // Shooting directly UP through the solid balcony floor slab grants Total Cover!
  assert.equal(coverBetween([], { at: { x: 0, y: 0, z: 0 } }, { at: { x: 0, y: 0, z: 15 } }, [], "space", galleryFloor.levels), "total")
})

test("3D AoE checks cylinder height and 3D sphere distance across levels", () => {
  // 20-ft sphere centered at z=0 catches target at (10, 0, 15) (dist = sqrt(325) = 18.03 <= 20), misses (15, 0, 15) (dist = 21.21 > 20).
  assert.equal(inArea({ shape: "sphere", size: 20 }, { x: 0, y: 0, z: 0 }, { x: 10, y: 0, z: 0 }, { x: 10, y: 0, z: 15 }), true)
  assert.equal(inArea({ shape: "sphere", size: 20 }, { x: 0, y: 0, z: 0 }, { x: 10, y: 0, z: 0 }, { x: 15, y: 0, z: 15 }), false)
  // 10-ft radius, 40-ft tall cylinder centered at z=0 catches (5, 0, 35) and misses (5, 0, 50).
  assert.equal(inArea({ shape: "cylinder", size: 10, height: 40 }, { x: 0, y: 0, z: 0 }, { x: 5, y: 0, z: 0 }, { x: 5, y: 0, z: 35 }), true)
  assert.equal(inArea({ shape: "cylinder", size: 10, height: 40 }, { x: 0, y: 0, z: 0 }, { x: 5, y: 0, z: 0 }, { x: 5, y: 0, z: 50 }), false)
})

test("generated stage set plans include real multi-level galleries and stairs converted cleanly to feet", () => {
  const stairHall = JSON.parse(
    readFileSync(new URL("../../../../packages/stage/src/plans/sets/realm-of-myr-blackthorn-stair-hall.json", import.meta.url), "utf8")
  ) as FloorPlanInMetres
  const floor = floorFromMetres({ ...stairHall, cast: [], party: [], spare: [] })
  assert.ok((floor.levels?.length ?? 0) >= 1, "Blackthorn Stair Hall should have an elevated gallery level")
  assert.ok((floor.connectors?.length ?? 0) >= 2, "Blackthorn Stair Hall should have two staircases")
  assert.ok((floor.levels?.[0]?.z ?? 0) > 10, "4.2m gallery converts to ~13.8 ft")
})
