import assert from "node:assert/strict"
import test from "node:test"
import * as THREE from "three"
import { slices, wear } from "./worn"

const person = () => {
  const root = new THREE.Group()
  const hips = Object.assign(new THREE.Bone(), { name: "mixamorigHips" })
  hips.position.y = 1
  root.add(hips)
  return { root, hips }
}
const hung = (hips: THREE.Object3D, weapon: string) => hips.children.find((c) => c.name === `worn:${weapon}`)

test("a weapon at the belt leaves its sheath empty as it is drawn, and comes back to it", () => {
  const { root, hips } = person()
  const worn = wear(root, [
    { weapon: "shortsword", at: [0.2, 1, 0], points: [0, -1, 0] },
    { weapon: "mace", at: [-0.2, 1, 0], points: [0, 1, 0] },
  ], new Map())
  const parts = (weapon: string) => hung(hips, weapon)?.children.map((c) => [c.name === "sheath", c.visible])
  assert.deepEqual(parts("shortsword"), [[false, true], [true, true]])
  worn?.show("shortsword")
  assert.deepEqual(parts("shortsword"), [[false, false], [true, true]])
  assert.deepEqual(parts("mace"), [[false, true], [true, true]])
  worn?.show("mace")
  assert.deepEqual(parts("shortsword"), [[false, true], [true, true]])
  assert.deepEqual(parts("mace"), [[false, false], [true, true]])
  worn?.show(undefined)
  assert.deepEqual(parts("mace"), [[false, true], [true, true]])
  assert.equal(wear(root, [], new Map()), null)
})

test("one of two alike stays at the belt", () => {
  const { root, hips } = person()
  const worn = wear(root, [
    { weapon: "dagger", at: [0.2, 1, 0], points: [0, -1, 0] },
    { weapon: "dagger", at: [-0.2, 1, 0], points: [0, -1, 0] },
  ], new Map())
  worn?.show("dagger")
  assert.deepEqual(hips.children.map((c) => c.children[0].visible), [false, true])
})

test("a sheath never narrows round a notch in the blade", () => {
  // A blade up y from its guard, with a bite out of it half way.
  const wide = (y: number) => (y < 0.1 ? 0.01 : y < 0.14 ? 0.08 : y > 0.45 && y < 0.55 ? 0.008 : 0.03 * (1.2 - y))
  const shape = new THREE.PlaneGeometry(1, 1, 1, 60)
  const at = shape.attributes.position
  for (let i = 0; i < at.count; i++) {
    const y = at.getY(i) + 0.5
    at.setXYZ(i, Math.sign(at.getX(i)) * wide(y), y, 0)
  }
  const cut = slices(new THREE.Mesh(shape))
  const widths = cut.map((s) => s.x[1] - s.x[0])
  assert.ok(cut[0].y > 0.13, "it starts past the guard")
  assert.ok(widths.every((w) => Number.isFinite(w) && w > 0))
  for (let i = 1; i < widths.length; i++) assert.ok(widths[i] <= widths[i - 1] + 1e-6, `${i}: ${widths}`)
})
