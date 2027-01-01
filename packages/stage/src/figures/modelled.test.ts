import assert from "node:assert/strict"
import test from "node:test"
import * as THREE from "three"
import { modelled, takenBy } from "./modelled"
import { shadowBodies } from "./shadow-body"

const none = { L: false, R: false, bow: false }

function piece(skeleton: THREE.Skeleton, bone: number, name: string) {
  const g = new THREE.BoxGeometry()
  const n = g.attributes.position.count
  g.setAttribute("skinIndex", new THREE.BufferAttribute(new Uint8Array(n * 4).map((_, i) => (i % 4 ? 0 : bone)), 4))
  g.setAttribute("skinWeight", new THREE.BufferAttribute(new Uint8Array(n * 4).map((_, i) => (i % 4 ? 0 : 255)), 4, true))
  const mesh = new THREE.SkinnedMesh(g, new THREE.MeshStandardMaterial({ name }))
  mesh.bind(skeleton, new THREE.Matrix4())
  mesh.castShadow = true
  return mesh
}
const bones = () => ["Spine2", "mixamorigRightHand", "mixamorigLeftHand"].map((name) => Object.assign(new THREE.Bone(), { name }))
const named = (m: THREE.Mesh) => (m.material as THREE.Material).name
const drawn = (g: THREE.BufferGeometry, start: number, count: number) => new Set(Array.from({ length: count }, (_, i) => g.index!.getX(start + i))).size > 1

test("a sword modelled in the hand and a bow on the back go as a bow is taken up, with their shadows, and come back", () => {
  const skeleton = new THREE.Skeleton(bones())
  const root = new THREE.Group().add(...skeleton.bones)
  const parts = [piece(skeleton, 0, "person"), piece(skeleton, 1, "gear-sword"), piece(skeleton, 0, "gear-quiver"), piece(skeleton, 0, "gear-bow")]
  root.add(...parts)
  const [shadow] = shadowBodies(parts)
  const own = modelled(parts, named, [shadow])!
  const seen = () => parts.map((m, i) => {
    const count = m.geometry.index!.count
    const here = drawn(m.geometry, 0, count)
    assert.equal(drawn(shadow.geometry, i * count, count), here)
    return here
  })
  const before = [...shadow.geometry.index!.array]
  own.clear({ L: true, R: true, bow: true })
  assert.deepEqual(seen(), [true, false, true, false])
  own.clear({ L: true, R: false, bow: false })
  assert.deepEqual(seen(), [true, true, true, true])
  own.clear({ ...none, R: true })
  assert.deepEqual(seen(), [true, false, true, true])
  own.clear(none)
  assert.deepEqual([...shadow.geometry.index!.array], before)
})

test("a lighter level, one mesh of every piece, leaves out the same pieces", () => {
  const skeleton = new THREE.Skeleton(bones())
  const mesh = piece(skeleton, 0, "person")
  const g = mesh.geometry
  // The box's last two faces are a knife in the left hand.
  const from = 24
  for (let i = from; i < 36; i++) (g.attributes.skinIndex as THREE.BufferAttribute).setX(g.index!.getX(i), 2)
  g.userData.pieces = [{ name: "person", corners: from }, { name: "gear-knife", corners: 12 }]
  const own = modelled([mesh], named)!
  own.clear({ ...none, L: true })
  assert.deepEqual([drawn(g, 0, from), drawn(g, from, 12)], [true, false])
  own.clear(none)
  assert.ok(drawn(g, from, 12))
})

test("a figure with nothing modelled in its hands is left alone", () => {
  const skeleton = new THREE.Skeleton(bones())
  assert.equal(modelled([piece(skeleton, 0, "person"), piece(skeleton, 0, "gear-quiver")], named), null)
})

test("a bow takes up both hands, a sword the one that has it, and no weapon neither", () => {
  assert.deepEqual(takenBy({ what: "bow", hand: "L" }), { L: true, R: true, bow: true })
  assert.deepEqual(takenBy({ what: "sword", hand: "R" }), { ...none, R: true })
  assert.deepEqual(takenBy(null), none)
})
