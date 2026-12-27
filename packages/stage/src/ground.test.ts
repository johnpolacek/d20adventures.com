import assert from "node:assert/strict"
import test from "node:test"
import * as THREE from "three"
import { contrasted, lampPools } from "./contrast"
import { GROUND_REACH, groundEdges } from "./ground-edges"
import { placeLitter, scatterGround } from "./ground-scatter"
import { Batch, box } from "./kit/geometry"
import { createRand } from "./kit/rng"
import { createShared } from "./materials/atmosphere"
import { TIER_NAMES, TIERS } from "./quality"
import { setSpecSchema, type SetSpec } from "./spec/set"
import { Floor } from "./surface"

// A 12 m square yard with a wall across it, a post, a bush and a rug.
function yard() {
  const materials = {
    paving: { type: "masonry", ground: true },
    wall: { type: "plain", color: "#808080" },
    post: { type: "plain", color: "#604020" },
    bush: { type: "foliage", color: "#305020" },
    rug: { type: "cloth", color: "#702020" },
  } as unknown as SetSpec["materials"]
  const mat = (name: string) => Object.assign(new THREE.MeshStandardMaterial(), { name })
  const batch = new Batch()
  box(batch, mat("paving"), 0, -0.1, 0, 12, 0.2, 12)
  box(batch, mat("wall"), 0, 1.5, -3, 10, 3, 0.4)
  box(batch, mat("post"), 3, 0.4, 3, 0.1, 0.8, 0.1)
  box(batch, mat("bush"), -3, 0.5, 3, 1, 1, 1)
  box(batch, mat("rug"), 0, 0.01, 2, 2, 0.02, 2)
  const ground = setSpecSchema.shape.ground.parse({
    materials: ["paving"],
    box: [-6, -6, 6, 6],
    scatter: [
      { kind: "pebble", density: 40, edge: 0.8, colors: ["#808080"] },
      { kind: "tuft", density: 10, edge: 1, colors: ["#203018", "#607040"] },
    ],
  })!
  return { materials, batch, ground }
}

test("the ground knows how far each thing and each wall stands, and leaves out leaves", () => {
  const { batch, materials, ground } = yard()
  const edges = groundEdges(batch.entries(), materials, ground)
  assert.ok(edges)
  const near = (x: number, z: number) => edges.at(x, z)
  // The wall's near face is at z = -2.8.
  assert.ok(Math.abs(near(0, -2.3).wall - 0.5) < 0.06)
  assert.ok(Math.abs(near(0, -2.3).near - 0.5) < 0.06)
  // A post darkens the ground at its foot, and no dirt banks against it.
  assert.ok(near(3.1, 3).near < 0.12)
  assert.equal(near(3.1, 3).wall, GROUND_REACH)
  assert.equal(near(-3, 2.4).near, GROUND_REACH)
  // Only the long wall is worth soiling at the foot, unless the set keeps it clean.
  assert.deepEqual([...edges.feet], ["wall"])
  assert.equal(groundEdges(batch.entries(), materials, { ...ground, clean: ["wall"] })?.feet.size, 0)
  assert.equal(groundEdges([], materials, ground), null)
})

test("litter gathers at walls, off whatever stands or lies on the ground, and a tier only thins it", () => {
  const { batch, materials, ground } = yard()
  const edges = groundEdges(batch.entries(), materials, ground)!
  const statics = batch.flush(new THREE.Group())
  const floor = new Floor(statics, materials)
  const bare = new Floor(statics.filter((m) => (m.material as THREE.Material).name === "paving"), materials)
  const wall = { kind: "rect" as const, x: 0, z: -3, hw: 5, hd: 0.2, ry: 0 }
  const place = () => placeLitter(ground.scatter[0], ground, edges, floor, bare, [wall], createRand(7))
  const placed = place()
  assert.ok(placed.length > 100)
  assert.deepEqual(placed, place())
  for (const { x, y, z } of placed) {
    assert.ok(Math.abs(y) < 1e-6)
    assert.ok(!(Math.abs(x) < 5 && Math.abs(z + 3) < 0.2), "a pebble inside the wall")
    assert.ok(!(Math.abs(x) < 1 && Math.abs(z - 2) < 1), "a pebble on the rug")
  }
  const strip = (from: number) => placed.filter((p) => Math.abs(p.x) < 5 && p.z > from && p.z < from + 0.5).length
  assert.ok(strip(-2.8) > 2 * strip(-1))

  const before = statics.length
  const scatter = scatterGround({ ground, materials }, edges, statics, floor, [wall], createShared(), createRand(7))!
  assert.equal(statics.length, before)
  const pieces = scatter.group.children as THREE.InstancedMesh[]
  assert.deepEqual(pieces.map((p) => p.name), ["ground:pebble", "ground:tuft"])
  assert.ok(pieces.every((p) => !p.castShadow))
  const drawn = TIER_NAMES.map((tier) => (scatter.setTier(tier), pieces[0].count))
  for (let i = 1; i < drawn.length; i++) assert.ok(drawn[i] > drawn[i - 1], `${TIER_NAMES[i]} draws more litter than ${TIER_NAMES[i - 1]}`)
  assert.equal(drawn.at(-1), pieces[0].userData.total)
  assert.ok(TIERS.mobile.scatter < 0.25)
  scatter.dispose()
})

const lamp = { at: [0, 2, 0] as [number, number, number], color: "#ffb060", intensity: 10, distance: 5, decay: 2 }
const key = { ...lamp, target: [0, 0, 0] as [number, number, number], angle: 60, penumbra: 0.9, castShadow: true, shadowIntensity: 1, shadowSize: 512 as const }
const lit = (contrast?: { cool: number; warm: number; flicker: number }) =>
  ({
    atmosphere: {
      hemisphere: { sky: "#8090a0", ground: "#504030", intensity: 1 },
      environment: 0.3,
      lights: [lamp, { ...lamp, color: "#80a0ff" }],
      contrast,
    },
    rooms: [
      { ambient: 0.2, lights: [lamp], spots: [key] },
      { ambient: 0.2, lights: [lamp] },
      { ambient: 0.9, lights: [lamp], spots: [key] },
    ],
  }) as unknown as Pick<SetSpec, "atmosphere" | "rooms" | "ground">

test("a set that asks for no contrast is lit exactly as it was", () => {
  for (const contrast of [undefined, { cool: 0, warm: 0, flicker: 1 }]) {
    const set = lit(contrast)
    assert.equal(contrasted(set), set)
    assert.deepEqual(lampPools(set), [])
  }
})

test("contrast cools the shade, lifts the flames and leaves cool lamps and the authored set alone", () => {
  const set = lit({ cool: 0.6, warm: 0.6, flicker: 0.5 })
  const saved = structuredClone(set)
  const { atmosphere: a, rooms } = contrasted(set)
  assert.deepEqual(set, saved)
  assert.ok(a.hemisphere.intensity < 1 && a.environment < 0.3)
  const blue = (hex: string) => { const c = new THREE.Color(hex); return c.b / c.r }
  assert.ok(blue(a.hemisphere.sky) > blue("#8090a0") && blue(a.hemisphere.ground) > blue("#504030"))
  assert.ok(a.lights[0].intensity > lamp.intensity && a.lights[0].distance > lamp.distance)
  assert.deepEqual(a.lights[1], set.atmosphere.lights[1])
  // In a room the keyed flame grows and the lamp that only fills sinks. With no key, the lamps are all it has.
  assert.ok(rooms[0].spots![0].intensity > key.intensity)
  assert.ok(rooms[0].lights[0].intensity < lamp.intensity)
  assert.ok(rooms[0].shade! > 0)
  assert.deepEqual(rooms[1].lights, [lamp])
  // A yard under the sky keeps its lamps as pools, and the sky is all the shade it needs.
  assert.ok(rooms[2].lights[0].intensity > lamp.intensity)
  assert.equal(rooms[2].shade, undefined)
  // One pool on the ground under each warm lamp that hangs near it.
  assert.equal(lampPools(set).length, 4)
  assert.ok(lampPools(set).every((p) => p.at[1] < 0.5 && p.gain > 0 && p.gain <= 1))
})
