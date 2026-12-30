import assert from "node:assert/strict"
import test from "node:test"
import { aboard, adrift, berthed, carried, carriedThings, type Drift, type DriftRule, driftOn, driftWords, gapTo, ROUNDS_ADRIFT, type Vessel } from "../../src/sheet/drift"
import type { EncounterFloor } from "../../src/sheet/placement"
import { inWater } from "../../src/sheet/space"

// A river that runs up the page, a pier on its west bank and a boat alongside: x is out from the bank, y downstream.
const ring = (x0: number, y0: number, x1: number, y1: number) => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }]
const river = ring(0, -200, 60, 200)
const pier = ring(0, 8, 9, 12)
const hull = ring(10, -10, 20, 20)
const vessel: Vessel = { name: "the tug", outline: hull, water: [river, pier], down: { x: 0, y: 1 }, out: { x: 1, y: 0 } }
const berth: EncounterFloor = {
  solids: [
    { kind: "rect", x: 10, y: 0, halfWidth: 0.2, halfDepth: 3, turn: 0, top: 3 },
    { kind: "circle", x: -5, y: 0, radius: 1 },
  ],
  doors: [[{ x: 15, y: 4 }, { x: 15, y: 6 }]],
  water: [river, pier, hull],
  drops: [{ shape: { kind: "rect", x: 9, y: 10, halfWidth: 1, halfDepth: 2, turn: 0 }, feet: 5, water: true }],
  links: [
    { id: "window", label: "Window", kind: "window", from: { x: 11, y: 0 }, to: { x: 13, y: 0 }, methods: ["climb"], cost: { kind: "climb" }, state: "open" },
    { id: "plank", label: "Plank", kind: "gap", from: { x: 8, y: 10 }, to: { x: 11, y: 10 }, methods: ["walk"], cost: { kind: "distance" }, state: "open" },
  ],
  places: [
    { id: "cabin", label: "the cabin", at: { x: 15, y: 0 } },
    { id: "bank", label: "the bank", at: { x: -4, y: 6 } },
  ],
  cast: [],
  party: [],
  spare: [],
  vessel,
}
const rule: DriftRule = { flag: "adrift", feet: 10, out: [6, 4] }

test("a boat goes out from the bank first, then straight downstream, and stops where its river ends", () => {
  let drift: Drift | undefined
  const steps = Array.from({ length: ROUNDS_ADRIFT + 2 }, () => (drift = driftOn(rule, vessel, drift)))
  assert.deepEqual(steps.slice(0, 3), [{ x: -6, y: -8, rounds: 1 }, { x: -10, y: -17.2, rounds: 2 }, { x: -10, y: -27.2, rounds: 3 }])
  assert.equal(steps.at(-1)!.rounds, ROUNDS_ADRIFT)
  assert.equal(steps.at(-1), steps[ROUNDS_ADRIFT - 1])
})

test("the bank goes by, and what is aboard stays", () => {
  const drift = driftOn(rule, vessel)
  const floor = adrift(berth, drift)
  assert.equal(adrift(berth, drift), floor, "made once")
  assert.equal(adrift(berth, undefined), berth)
  assert.deepEqual(floor.solids.map(({ x, y }) => [x, y]), [[10, 0], [-11, -8]])
  assert.deepEqual(floor.doors, berth.doors)
  assert.deepEqual(floor.places.map((place) => place.at), [{ x: 15, y: 0 }, { x: -10, y: -2 }])
  assert.deepEqual(floor.links!.map((link) => link.id), ["window"], "the plank to the pier is gone")
  // Open water where the pier was, the deck still dry, and the pier where it is now.
  assert.ok(inWater(floor.water, { x: 8, y: 10 }))
  assert.ok(!inWater(floor.water, { x: 15, y: 10 }))
  assert.ok(!inWater(floor.water, { x: 1, y: 2 }))
  assert.equal(gapTo(floor), 7)
  assert.match(driftWords(floor)!, /^The tug is adrift: one round on the current, about 10 feet from where it lay, with 7 feet of open water/)
  assert.equal(driftWords(berth), undefined)
})

test("whoever is aboard stays by the boat, whoever is ashore goes with the bank, and a swimmer goes with the water", () => {
  const drift = driftOn(rule, vessel)
  const floor = adrift(berth, drift)
  const step = { x: drift.x, y: drift.y }
  const crew = [
    { id: "aboard", position: { x: 15, y: 0 } },
    { id: "rail", position: { x: 9.5, y: 0, z: 3 } },
    { id: "ashore", position: { x: -4, y: 6 } },
    { id: "pier", position: { x: 6, y: 10 } },
    { id: "swims", position: { x: 5, y: -20 } },
    { id: "unplaced" },
  ]
  const after = carried(crew, berth, floor, step)
  assert.deepEqual(after.map((one) => one.position), [{ x: 15, y: 0 }, { x: 9.5, y: 0, z: 3 }, { x: -10, y: -2 }, { x: 0, y: 2 }, { x: 5, y: -20 }, undefined])
  assert.ok(aboard(vessel, after[1].position!))
  // The next scene finds the boat at its berth and those ashore where they had stood.
  assert.deepEqual(berthed(after, floor, berth).map((one) => one.position), crew.map((one) => (one.id === "swims" ? { x: 11, y: -12 } : one.position)))
  // With no boat there, whoever was aboard is where the boat had got to.
  assert.deepEqual(berthed(after, floor, {})[0].position, { x: 21, y: 8 })
  assert.deepEqual(berthed(after, berth, {}), after)
})

test("a swimmer the pier comes down on is put on it", () => {
  const drift = driftOn(rule, vessel)
  const floor = adrift(berth, drift)
  const [one] = carried([{ id: "swims", position: { x: 2, y: 2 } }], berth, floor, { x: drift.x, y: drift.y })
  assert.ok(!inWater(floor.water, one.position!))
})

test("grease ashore goes with the bank and grease on deck stays", () => {
  const surface = (id: string, x: number, encounterId = "boat") => ({ id, encounterId, kind: "grease", shape: { kind: "circle", x, y: 0, radius: 5 } })
  const hazards = { surfaces: [surface("deck", 15), surface("bank", -8), surface("elsewhere", -8, "inn")] } as never
  const moved = carriedThings({ hazards, worldObjects: undefined }, vessel, "boat", { x: -6, y: -8 }) as unknown as { hazards: { surfaces: { shape: { x: number; y: number } }[] } }
  assert.deepEqual(moved.hazards.surfaces.map(({ shape }) => [shape.x, shape.y]), [[15, 0], [-14, -8], [-8, 0]])
})
