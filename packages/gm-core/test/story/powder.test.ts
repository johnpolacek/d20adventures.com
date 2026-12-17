import assert from "node:assert/strict"
import { test } from "node:test"
import { roomChanges, settleFuse } from "../../src/story/room-changes"
import { activeSurfaces } from "../../src/sheet/surface-reactions"
import type { Floor } from "../../src/sheet/space"

test("the powder chamber's fire is active only while the fuse is burning", () => {
  const encounterId = "into-the-catacombs"
  const floor: Floor = {
    solids: [],
    doors: [],
    hazards: [{ id: "fire-patch", kind: "fire", label: "fuse", shape: { kind: "circle", x: 0, y: 0, radius: 2 } }],
  }
  const burning = [{ id: "fuse-burning" }]
  const lit = settleFuse(encounterId, undefined, burning)
  assert.equal(activeSurfaces({ floor, encounterId }).length, 0)
  assert.equal(activeSurfaces({ floor, encounterId, state: lit }).length, 1)
  assert.equal(activeSurfaces({ floor, encounterId: "other" }).length, 1)
  for (const id of ["fuse-out", "powder-blast"]) {
    const state = settleFuse(encounterId, lit, [{ id }])
    assert.equal(activeSurfaces({ floor, encounterId, state }).length, 0)
    assert.deepEqual(roomChanges(encounterId, state), { roomChanges: [id] })
    assert.equal(settleFuse(encounterId, state, burning), state)
  }
})
