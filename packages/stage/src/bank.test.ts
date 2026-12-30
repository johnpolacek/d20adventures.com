import assert from "node:assert/strict"
import test from "node:test"
import * as THREE from "three"
import { Bank, glideAt } from "./bank"
import { Batch, M4 } from "./kit/geometry"
import type { MaterialSpec } from "./spec/set"
import { buildSight, solidAt } from "./spec/sight"
import { Floor } from "./surface"

const DOWN = [0, 1] as const

test("the bank goes out from the boat before it goes by, and ends where the rules say", () => {
  const [from, to] = [{ x: 0, z: 0 }, { x: -1.8, z: -3 }]
  assert.deepEqual(glideAt(from, to, DOWN, 0), from)
  assert.deepEqual(glideAt(from, to, DOWN, 1), to)
  const third = glideAt(from, to, DOWN, 0.35)
  assert.ok(third.x / to.x > 0.45 && third.z / to.z < 0.2, JSON.stringify(third))
  let last = from
  for (let i = 1; i <= 20; i++) {
    const at = glideAt(from, to, DOWN, i / 20)
    assert.ok(at.x <= last.x && at.z <= last.z, "never back")
    last = at
  }
})

test("a bank that has gone by takes its footprints, its floor, its ropes and what hides anyone with it", () => {
  const materials = { deck: { type: "wood" }, earth: { type: "meadow" }, wall: { type: "wood" }, rope: { type: "cloth" } } as unknown as Record<string, MaterialSpec>
  const mat = Object.fromEntries(Object.keys(materials).map((name) => [name, new THREE.MeshBasicMaterial({ name })]))
  const box = new THREE.BoxGeometry(2, 2, 2)
  const [boat, shore, moored, cut] = [new Batch(), new Batch(), new Batch(), new Batch()]
  boat.add(box, mat.deck, M4(0, -1, 0))
  shore.add(box, mat.earth, M4(-4, -1, 0))
  shore.add(box, mat.wall, M4(-4, 1, 4))
  moored.add(box, mat.rope, M4(-2, 1, 0))
  cut.add(box, mat.rope, M4(-3, 0, 0))
  const own = buildSight(boat.entries(), materials, [-10, -10, 10, 10])
  const sight = buildSight(shore.entries(), materials, [-15, -10, 15, 50])
  const footprints = [{ kind: "circle" as const, x: -4, z: 4, r: 1, h: 2 }]
  const aboard = new Floor(boat.flush(new THREE.Group()), materials)
  const uniform = { value: new THREE.Vector2() }
  const bank = new Bank({ batch: shore, moored, cut, extras: [], footprints, anchors: [], sight } as never, own, aboard, materials, uniform)
  const ropes = () => bank.group.children.filter((c) => c instanceof THREE.Group).map((c) => c.visible)

  assert.deepEqual([aboard.at(0, 0), aboard.at(-4, 0)], ["wood", "earth"])
  assert.ok(solidAt(bank.sight, -3, 1, 4))
  assert.deepEqual([bank.adrift, ropes()], [false, [true, false]])

  bank.moveTo(-2, -6)
  assert.deepEqual([bank.adrift, ropes()], [true, [false, true]])
  assert.deepEqual([footprints[0].x, footprints[0].z], [-6, -2])
  assert.deepEqual(uniform.value.toArray(), [-2, -6])
  assert.ok(aboard.sample(0, 0, 0), "the deck stays")
  assert.equal(aboard.sample(-4, 0, 0), null)
  assert.ok(aboard.sample(-6, -6, 0), "the ground is where the bank is")
  assert.ok(solidAt(bank.sight, -5, 1, -2) && !solidAt(bank.sight, -3, 1, 4))

  bank.moveTo(0, 0)
  assert.deepEqual([footprints[0].x, footprints[0].z, bank.adrift, ropes()], [-4, 4, false, [true, false]])
  assert.ok(solidAt(bank.sight, -3, 1, 4))
})
