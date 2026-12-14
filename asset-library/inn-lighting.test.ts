import assert from "node:assert/strict"
import { test } from "node:test"
import { interiorLighting } from "@d20/stage/interior-lighting"
import { SETS } from "@d20/stage/sets"
import { setSpecSchema } from "@d20/stage/spec/set"
import { earlierLook } from "./looks-earlier"
import { playedLook, playedSet } from "./play"

test("the evening inn uses ten lights and its dated view keeps the point lamps", async () => {
  const id = "realm-of-myr/dragonbone-inn"
  const base = await SETS[id]()
  const now = playedLook(id)
  const then = earlierLook(id, "2026-12-12")
  assert.ok(now && then)
  const current = setSpecSchema.parse(await playedSet(base, now))
  const old = setSpecSchema.parse(await playedSet(base, then))
  const room = current.rooms[0]
  assert.ok(room.spots)
  assert.equal(room.spots.filter(s => s.castShadow).length, 3)
  assert.ok(room.probe?.reflections)
  assert.equal(current.atmosphere.fill, undefined)
  assert.equal(current.atmosphere.sun.intensity, 0)
  assert.equal(current.atmosphere.hemisphere.intensity, 0)
  assert.equal(room.lights.length + room.spots.length + 1, 10)
  assert.equal(old.rooms[0].lights.length, 8)
  assert.equal(then.params.isolamps.split(";").length, 3)
  assert.equal(old.rooms[0].spots, undefined)
  assert.equal(old.rooms[0].probe, undefined)
  assert.ok(old.atmosphere.fill)
  assert.deepEqual(current.rooms[1], old.rooms[1])
})

test("a packaged preview can relight one room without changing the played set or its other rooms", async () => {
  const id = "realm-of-myr/dragonbone-inn"
  const base = await SETS[id]()
  const before = setSpecSchema.parse(base)
  const rig = interiorLighting({
    fixtures: [{ kind: "wall", at: [5, 1.8, -7], target: [5, 1.4, -8.5], intensity: 8, distance: 3, color: "#ffb060" }],
    bounce: 0.8,
  })
  const preview = JSON.parse(JSON.stringify({ ...playedLook(id), roomLights: [null, rig] }))
  const after = setSpecSchema.parse(await playedSet(base, preview))
  assert.deepEqual(after.rooms[0], before.rooms[0])
  assert.deepEqual(after.rooms[1].box, before.rooms[1].box)
  assert.deepEqual(after.rooms[1].lights, [])
  assert.equal(after.rooms[1].spots?.[0].shadowSize, 512)
  assert.deepEqual(after.rooms[1].probe, { intensity: 0.8, reflections: true })
  assert.deepEqual(setSpecSchema.parse(base), before)
})
