import assert from "node:assert/strict"
import test from "node:test"
import type { CrowdPerson } from "./crowd"
import { assignExtras, CrowdBudget, type CrowdFigures, nearbyExtras } from "./crowd-figures"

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

const lens = { x: 0, y: 0.9, z: 0 }

test("the nearest to the lens become models, and a hero in a far view keeps those about them", () => {
  const extras = assignExtras([shopper(3), shopper(5), shopper(11), shopper(25), shopper(40), shopper(60)], figures)
  const pick = (party: { x: number; z: number }[], cap: number) => nearbyExtras(extras, lens, party, p => p.x !== 3, cap).map(e => e.person.x)
  assert.deepEqual(pick([], 2), [5, 11])
  assert.deepEqual(pick([], 12), [5, 11, 25])
  assert.deepEqual(pick([{ x: 42, z: 0 }], 12), [5, 11, 25, 40])
  assert.deepEqual(pick([], 0), [])
})

test("whoever is a model stays one at the edge, and a walker needs a walk", () => {
  const extras = assignExtras([shopper(12.2), shopper(11.9), shopper(26.3), shopper(1)], figures)
  extras[3].person.walk = 1
  const pick = (cap: number) => nearbyExtras(extras, lens, [], () => true, cap).map(e => e.person.x)
  assert.deepEqual(pick(1), [11.9])
  extras[0].person.vis = "model"
  assert.deepEqual(pick(1), [12.2])
  extras[2].person.vis = "model"
  assert.ok(pick(9).includes(26.3))
  assert.deepEqual(nearbyExtras(extras, lens, [], () => true, 1, { walks: () => true }).map(e => e.person.x), [1])
})

test("models never overlap and stop at the frame's draw calls", () => {
  const extras = assignExtras([1, 1.2, 3, 5, 9, 12].map(x => shopper(x)), figures.slice(0, 1))
  const pick = (budget?: number) => nearbyExtras(extras, lens, [], () => true, 12, { draws: () => 3, budget }).map(e => e.person.x)
  assert.deepEqual(pick(), [1, 3, 5, 9, 12])
  assert.deepEqual(pick(10), [1, 3, 5])
  // Whoever stands close has the full model, and it counts for more.
  const heavy = (triangleBudget: number) => nearbyExtras(extras, lens, [], () => true, 12, { triangles: e => (e.distance < 4 ? 20_000 : 6_000), triangleBudget }).map(e => e.person.x)
  assert.deepEqual(heavy(47_000), [1, 3, 5])
})

test("the room for models holds still while a pass runs every other frame", () => {
  const room = new CrowdBudget()
  // The scene takes 200 calls. Thirty meshes are drawn once in one frame and twice, for a reflection, in the next.
  const asked = Array.from({ length: 20 }, (_, i) => room.next(200 + (i % 2 ? 60 : 30), i % 2 ? 60 : 30, 30))
  assert.deepEqual(new Set(asked.slice(2)), new Set([42.5]))
  // A little sway changes nothing, and a heavier view does.
  assert.equal(room.next(265, 60, 30), 42.5)
  assert.equal(room.next(460, 60, 30), 6)
})

test("a body who can be anyone is worn no oftener than the others", () => {
  const crowd = Array.from({ length: 240 }, (_, i) => ({ ...shopper((i % 20) * 1.2, Math.floor(i / 20) * 1.2), kind: i % 3 ? ("merchant" as const) : ("woman" as const) }))
  const bodies: CrowdFigures = [...figures, { id: "townswoman", height: 1.64, kinds: ["merchant", "woman"] }, { id: "dyer", height: 1.7, kinds: ["woman"] }]
  const extras = assignExtras(crowd, bodies)
  for (const { id } of bodies) assert.ok(extras.filter(e => e.id === id).length < 85, id)
  // And nobody has their own double, in the same clothes, within arm's reach.
  for (const a of extras) for (const b of extras) if (a !== b && a.id === b.id && a.dye === b.dye) assert.ok(Math.hypot(a.person.x - b.person.x, a.person.z - b.person.z) > 1.3)
})

test("a uniform is never dyed", () => {
  assert.ok(assignExtras([0, 3, 6, 9].map(x => shopper(x)), [{ ...figures[0], own: "always" }]).every(e => e.dye === null))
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
