import assert from "node:assert/strict"
import { test } from "node:test"
import { Object3D, PointLight, Vector3 } from "three"
import { type Burning, HeldFlames } from "./held-flames"
import { createShared } from "./materials/atmosphere"

function bearer(id: string): Burning {
  const root = new Object3D()
  const hand = new Object3D()
  hand.name = "LeftHand"
  hand.position.set(0, 1.5, 0)
  root.add(hand)
  root.position.set(2, 0, 3)
  root.scale.setScalar(2)
  return { id, root, flame: { bone: "LeftHand", at: [0.1, 0.2, 0] }, out: false }
}
const near = (a: Vector3, b: Vector3) => assert.ok(a.distanceTo(b) < 1e-6, `${a.toArray()} is not ${b.toArray()}`)

test("a held flame follows the hand, stands upright and lends its light", () => {
  const flames = new HeldFlames(createShared())
  const story = new PointLight("red", 2)
  const free = new PointLight("white", 0)
  const man = bearer("torch")
  const frame = (dt: number, all = [man]) => {
    flames.returnLights()
    flames.update(dt, true, all, [story, free])
  }
  frame(0)
  const [fire] = flames.group.children
  near(fire.position, new Vector3(2.2, 3.4, 3))
  assert.equal(story.intensity, 2)
  assert.ok(free.intensity > 0)
  assert.ok(free.position.y > fire.position.y)

  // The arm turns over: the cup moves, and the fire still burns straight up.
  man.root.getObjectByName("LeftHand")!.rotation.z = Math.PI / 2
  frame(0.1)
  near(fire.position, new Vector3(1.6, 3.2, 3))
  assert.equal(fire.rotation.z, 0)

  // Its bearer falls and it dies, then he gets up and it burns again.
  man.out = true
  frame(0.35)
  assert.ok(fire.visible)
  frame(0.5)
  assert.equal(fire.visible, false)
  assert.equal(free.intensity, 0)
  man.out = false
  frame(0.4)
  assert.ok(fire.visible)

  // Gone from the scene, gone with its light.
  frame(0.1, [])
  assert.equal(flames.group.children.length, 0)
  assert.equal(free.intensity, 0)
  flames.dispose()
})

test("with motion off it neither fades nor flickers", () => {
  const flames = new HeldFlames(createShared())
  const light = new PointLight("white", 0)
  const man = bearer("torch")
  const frame = () => {
    flames.returnLights()
    flames.update(0.3, false, [man], [light])
    return light.intensity
  }
  const first = frame()
  assert.ok(first > 0)
  assert.equal(frame(), first)
  man.out = true
  assert.equal(frame(), 0)
  assert.equal(flames.group.children[0].visible, false)
  flames.dispose()
})
