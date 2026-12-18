import assert from "node:assert/strict"
import test from "node:test"
import { PerspectiveCamera, Vector3 } from "three"
import { CombatCamera } from "./combat-camera"
import { MagicLayer, type LastingMagic } from "./lasting-magic"
import { weaponTrace } from "./weapon-traces"

test("flight follows the missile, blast opens the frame, crit punches in and the lens settles", () => {
  const camera = new PerspectiveCamera(55, 1, 0.1, 100)
  const lens = new CombatCamera()
  const mark = new Vector3(2, 1, -4)
  lens.follow(mark, "flight")
  lens.step(0.06, camera)
  assert.ok(lens.yaw < 0 && lens.pitch > 0 && lens.kick > 0)
  lens.follow(mark, "blast")
  lens.step(0.15, camera)
  assert.ok(lens.kick < 0)
  lens.follow(mark, "crit")
  lens.step(0.15, camera)
  assert.ok(lens.kick > 0.12)
  for (let i = 0; i < 180; i++) lens.step(1 / 60, camera)
  assert.deepEqual([lens.yaw, lens.pitch, lens.kick], [0, 0, 0])
  assert.deepEqual(camera.position.toArray(), [0, 0, 0])
  assert.equal(camera.zoom, 1)
})

test("lasting magic follows bearers, respects wall endpoints and disposes on expiry", () => {
  const camera = new PerspectiveCamera()
  let x = 1
  const magic = new MagicLayer(() => ({ x, y: 1, z: 0, height: 1.75 }), () => 0.5)
  const specs: LastingMagic[] = [
    { key: "ward", kind: "ward", mark: "shield", element: "arcane", bearer: "hero" },
    { key: "wall", kind: "wall", mark: "flame", element: "fire", at: [0, 1], to: [6, 5] },
    { key: "dragon", kind: "summon", mark: "dragon", element: "fire", at: [4, 4] },
    { key: "cloud", kind: "field", mark: "spiral", element: "frost", at: [1, 3] },
  ]
  magic.sync(specs)
  magic.update(0.5, camera)
  const [ward, wall] = magic.group.children
  assert.deepEqual(wall.position.toArray(), [3, 0.5, 3])
  assert.equal(ward.position.x, 1)
  x = 7
  magic.sync(structuredClone(specs))
  magic.update(0.2, camera)
  assert.equal(ward.position.x, 7)
  assert.equal(magic.group.children.length, 4)
  let disposed = 0
  wall.traverse(o => {
    if ("geometry" in o) (o as import("three").Mesh).geometry.addEventListener("dispose", () => disposed++)
  })
  magic.sync([])
  assert.equal(magic.group.children.length, 0)
  assert.equal(disposed, 3)
})

test("weapon trails have finite geometry and fade completely", () => {
  for (const style of ["stab", "melee", "heavy", "staff", "ranged", "throw", "claw", "block", "blunt"] as const) {
    const { mesh, update } = weaponTrace(style, { at: new Vector3() }, { at: new Vector3(1, 1, 2) })
    update(0.5)
    assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite))
    assert.ok(mesh.material.uniforms.power.value > 0)
    update(1)
    assert.equal(mesh.material.uniforms.power.value, 0)
    mesh.geometry.dispose()
    mesh.material.dispose()
  }
})
