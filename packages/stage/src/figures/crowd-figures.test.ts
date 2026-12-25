import assert from "node:assert/strict"
import test from "node:test"
import type { CrowdPerson } from "./crowd"
import { assignExtras, type CrowdFigures, nearbyExtras } from "./crowd-figures"

const figures: CrowdFigures = [
  { id: "merchant", height: 1.74, kinds: ["merchant"] },
  { id: "townsman", height: 1.74, kinds: ["merchant"] },
]

function shopper(x: number, z = 0): CrowdPerson {
  return {
    kind: "merchant", x, z, y: 0, s: 1, ry: 0, walk: 0, i: 0, card: true, vis: "card",
    cv: 0, cflip: 1, cphase: 0, ctint: [1, 1, 1], cs: 0,
  }
}

test("neighbours get different bodies without recasting on camera changes", () => {
  const crowd = [shopper(0), shopper(1), shopper(15), { ...shopper(2), kind: "soldier" as const }]
  const extras = assignExtras(crowd, figures)
  assert.equal(extras.length, 3)
  assert.notEqual(extras[0].id, extras[1].id)
  assert.deepEqual(assignExtras(crowd, figures), extras)
})

test("a split party and a shot across the square promote only the closest visible people", () => {
  const extras = assignExtras([shopper(3), shopper(5), shopper(11), shopper(13), shopper(18), shopper(42)], figures)
  const party = [{ x: 0, z: 0 }, { x: 20, z: 0 }]
  const pick = (focus: number | null, cap: number) =>
    nearbyExtras(extras, party, focus === null ? null : { x: focus, z: 0 }, p => p.x !== 3, cap).map(e => e.person.x)
  assert.deepEqual(pick(null, 2), [18, 5])
  assert.deepEqual(pick(42, 2), [42, 18])
  party.pop()
  assert.deepEqual(pick(null, 12), [5, 11])
  party[0].x = 40
  assert.deepEqual(pick(null, 12), [42])
  assert.deepEqual(pick(null, 0), [])
})

test("keep incumbents at the distance and count boundaries and leave moving cards alone", () => {
  const extras = assignExtras([shopper(12.2), shopper(11.9), shopper(1)], figures)
  extras[2].person.walk = 1
  const best = () => nearbyExtras(extras, [{ x: 0, z: 0 }], null, () => true, 1)[0].person.x
  assert.equal(best(), 11.9)
  extras[0].person.vis = "model"
  assert.equal(best(), 12.2)
  extras[0].person.x = 12.7
  assert.equal(best(), 11.9)
})

test("leave space for the party, avoid overlapping bodies and limit repeated faces", () => {
  const people = [0.4, 1, 1.2, 3, 5, 9, 12].map(x => shopper(x))
  const extras = assignExtras(people, figures.slice(0, 1))
  const selected = nearbyExtras(extras, [{ x: 0, z: 0 }], null, () => true, 12)
  assert.deepEqual(selected.map(e => e.person.x), [1, 5, 9])
})

test("every other one of a body that has its own clothes wears them, and the rest are dyed", () => {
  const crowd = Array.from({ length: 8 }, (_, i) => shopper(i * 3))
  const own = assignExtras(crowd, figures.map(f => ({ ...f, own: true as const })))
  for (const { id } of figures) {
    const dyes = own.filter(e => e.id === id).map(e => e.dye !== null)
    assert.deepEqual(dyes, dyes.map((_, i) => i % 2 === 1))
  }
  assert.ok(assignExtras(crowd, figures).every(e => e.dye !== null))
})
