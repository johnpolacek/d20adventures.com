import assert from "node:assert/strict"
import test from "node:test"
import { interiorLighting } from "./interior-lighting"
import { setSpecSchema } from "./spec/set"

const lamp = { at: [0, 2, 0] as [number, number, number], color: "#ffbb80", intensity: 8, distance: 4 }
const source = { ...lamp, target: [0, 0, 0] as [number, number, number] }

test("interior fixtures compile to plain room data with soft shadows and room reflections", () => {
  const rig = interiorLighting({
    fixtures: [
      { ...source, kind: "hearth" },
      { ...source, kind: "overhead", angle: 58 },
      { ...source, kind: "wall" },
    ],
    lights: Array(6).fill(lamp),
  })
  const [room] = setSpecSchema.shape.rooms.parse([{ box: [-3, 0, -3, 3, 4, 3], ...JSON.parse(JSON.stringify(rig)) }])
  assert.deepEqual(room.probe, { reflections: true, intensity: 0.5 })
  assert.equal(room.lights.length, 6)
  assert.deepEqual(room.spots?.map((s) => s.shadowSize), [1024, 1024, 512])
  assert.ok(room.spots?.every((s) => s.castShadow && s.penumbra >= 0.7))
  assert.equal(room.spots[0].map, "soft")
  assert.equal(room.spots[1].angle, 58)
  assert.equal(room.spots[1].shadowIntensity, 0.56)
})

test("an interior needs a source and reserves one light for the probe", () => {
  const fixture = { ...source, kind: "wall" as const }
  assert.throws(() => interiorLighting({ fixtures: [] }), /one to three/)
  assert.throws(() => interiorLighting({ fixtures: Array(4).fill(fixture) }), /one to three/)
  assert.throws(() => interiorLighting({ fixtures: [fixture, fixture], lights: Array(8).fill(lamp) }), /ten lights/)
})
