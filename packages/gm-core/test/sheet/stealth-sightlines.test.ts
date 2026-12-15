import assert from "node:assert/strict"
import { test } from "node:test"
import "../../src/sheet/spells"
import {
  buildNpcSightline,
  evaluateExplorationStealth,
  HOUSE_RULE_TAG,
  isInVisionCone,
  sightlinesPromptLines,
  visionConePolygon,
} from "../../src/sheet/stealth-sightlines"
import type { Floor } from "../../src/sheet/space"

const guard = {
  id: "guard-1",
  name: "Watch Guard",
  type: "npc",
  statBlock: "guard", // Passive Perception 12
  position: { x: 0, y: 0 },
}

const rogue = {
  id: "nyx",
  name: "Nyx",
  type: "pc",
  position: { x: 20, y: 0 },
}

const walledFloor: Floor = {
  solids: [
    // Solid wall at x=10 blocking east sightline.
    { kind: "rect", x: 10, y: 0, halfWidth: 1, halfDepth: 10, turn: 0 },
  ],
  doors: [],
}

test("house exploration sightlines build directional cones, clip against walls, and stay tagged as house rules", () => {
  assert.equal(HOUSE_RULE_TAG, "house:exploration-sightlines")
  const sl = buildNpcSightline(guard, 0, { lighting: "bright" })!
  assert.equal(sl.rangeFt, 60)
  // Directly ahead (east) at (20, 0): inside cone in open room.
  assert.equal(isInVisionCone(sl, { x: 20, y: 0 }), true)
  // Directly behind (west) at (-20, 0): outside cone.
  assert.equal(isInVisionCone(sl, { x: -20, y: 0 }), false)
  // Wall at x=10 blocks sightline to (20, 0) and clips the rendered cone polygon!
  assert.equal(isInVisionCone(sl, { x: 20, y: 0 }, walledFloor), false)
  const poly = visionConePolygon(sl, walledFloor, 8)
  assert.ok(poly.length === 10)
  // Center ray (index 5) should stop before x=10 wall.
  assert.ok(poly[5].x < 10)
})

test("non-combat stealth checks Stealth vs Passive Perception + vision cone + alertness transitions", () => {
  const facingEast = buildNpcSightline(guard, 0, { lighting: "bright" })!
  // Sneaking behind guard's back at (-20, 0) stays completely hidden even with low Stealth 8.
  const behind = evaluateExplorationStealth({
    sneaker: { ...rogue, position: { x: -20, y: 0 } },
    stealthTotal: 8,
    sightlines: [facingEast],
    npcs: [guard],
    lighting: "bright",
  })
  assert.equal(behind.hidden, true)
  assert.equal(behind.sightlines[0]?.alertness, "unaware")

  // Sneaking in front of guard with Stealth 15 (>= Passive 12) stays hidden.
  const highStealth = evaluateExplorationStealth({
    sneaker: rogue,
    stealthTotal: 15,
    sightlines: [facingEast],
    npcs: [guard],
    lighting: "bright",
  })
  assert.equal(highStealth.hidden, true)
  assert.equal(highStealth.sightlines[0]?.alertness, "unaware")

  // Sneaking in front of guard with borderline Stealth 9 (12-5 <= 9 < 12) turns guard suspicious!
  const midStealth = evaluateExplorationStealth({
    sneaker: rogue,
    stealthTotal: 9,
    sightlines: [facingEast],
    npcs: [guard],
    lighting: "bright",
  })
  assert.equal(midStealth.hidden, true)
  assert.deepEqual(midStealth.suspiciousNpcs, ["guard-1"])
  assert.equal(midStealth.sightlines[0]?.alertness, "suspicious")

  // Failing badly in front of guard (Stealth 5 < 7) alerts the guard and spots the hero!
  const blown = evaluateExplorationStealth({
    sneaker: rogue,
    stealthTotal: 5,
    sightlines: [facingEast],
    npcs: [guard],
    lighting: "bright",
  })
  assert.equal(blown.hidden, false)
  assert.deepEqual(blown.spottedBy, ["guard-1"])
  assert.equal(blown.sightlines[0]?.alertness, "alert")

  // Dim light lowers guard's Passive Perception by 5 (12 -> 7), so Stealth 8 stays hidden in dim light!
  const dim = evaluateExplorationStealth({
    sneaker: rogue,
    stealthTotal: 8,
    sightlines: [buildNpcSightline(guard, 0, { lighting: "dim" })!],
    npcs: [guard],
    lighting: "dim",
  })
  assert.equal(dim.hidden, true)

  const lines = sightlinesPromptLines([facingEast], new Map([["guard-1", "Watch Guard"]]))
  assert.ok(lines[0]?.includes("Watch Guard faces east"))
})
