import assert from "node:assert/strict"
import test from "node:test"
import * as THREE from "three"
import { RoomSpots } from "./room-spots"
import { setSpecSchema } from "./spec/set"

const spec = { at: [1, 2, 3], target: [0, 0, 0], color: "#ff9933", intensity: 4, distance: 8, angle: 65 }
const schema = setSpecSchema.shape.atmosphere.shape.spots

test("room spots reject hard cones, collapsed aims, oversized maps and a fourth light", () => {
  for (const bad of [{ penumbra: 0.6 }, { angle: 90 }, { target: spec.at }, { shadowSize: 4096 }]) {
    assert.equal(schema.safeParse([{ ...spec, ...bad }]).success, false)
  }
  assert.equal(schema.safeParse(Array(4).fill(spec)).success, false)
})

test("room spots keep shadow and cookie samplers across rooms and switches to outdoors", () => {
  const scene = new THREE.Scene()
  const a = schema.parse([{ ...spec, map: "soft", shadowSize: 1024, shadowIntensity: 0.6 }, spec])
  const b = schema.parse([{ ...spec, castShadow: false, target: [3, 0, 0] }])
  const pool = new RoomSpots(scene, [{}, { spots: a }, { spots: b }])
  const lights = scene.children.filter((o): o is THREE.SpotLight => o instanceof THREE.SpotLight)
  assert.equal(lights.length, 2)
  const [one, two] = lights
  pool.apply(a, 0.5, 4096)
  assert.equal(one.intensity, 2)
  assert.equal(one.shadow.mapSize.x, 1024)
  assert.equal(two.shadow.mapSize.x, 512)
  const soft = one.map
  assert.ok(soft)
  assert.equal(two.map, null)
  pool.apply(b, 1, 2048)
  assert.equal(one.castShadow, true)
  assert.equal(one.shadow.intensity, 0)
  assert.equal(one.shadow.mapSize.x, 512)
  assert.deepEqual(one.target.position.toArray(), [3, 0, 0])
  assert.ok(one.map && one.map !== soft)
  assert.equal(two.intensity, 0)
  pool.apply(undefined, 1, 2048)
  assert.equal(one.intensity, 0)
  pool.apply(a, 1, 512)
  assert.equal(one.map, soft)
  assert.equal(one.shadow.intensity, 0.6)
  assert.equal(two.shadow.intensity, 1)
  assert.equal(one.shadow.mapSize.x, 512)
  pool.dispose()
})
