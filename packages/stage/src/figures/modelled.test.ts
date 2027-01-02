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

test("a weapon at the belt goes as it is drawn, and one in a sheath leaves the sheath", () => {
  const skeleton = new THREE.Skeleton(bones())
  // A sword down the hip, its guard a fifth of the way from the pommel.
  const sword = piece(skeleton, 0, "gear-sword")
  const g = sword.geometry
  const long = new THREE.PlaneGeometry(0.05, 1, 1, 20)
  const at = long.attributes.position
  for (let i = 0; i < at.count; i++) if (Math.abs(at.getY(i) - 0.3) < 0.01) at.setX(i, Math.sign(at.getX(i)) * 0.12)
  g.setAttribute("position", at)
  g.setIndex(long.index)
  for (const name of ["skinIndex", "skinWeight"]) g.setAttribute(name, new THREE.BufferAttribute(new Uint8Array(at.count * 4), 4))
  const mace = piece(skeleton, 0, "gear-mace")
  const own = modelled([piece(skeleton, 0, "person"), sword, mace], named)!
  const top = () => {
    const index = g.index!
    let high = -Infinity
    for (let t = 0; t < index.count; t += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => index.getX(t + k))
      if (a !== b && b !== c && a !== c) high = Math.max(high, at.getY(a), at.getY(b), at.getY(c))
    }
    return high
  }
  const count = mace.geometry.index!.count
  assert.equal(top(), 0.5)
  own.clear({ ...none, R: true, drawn: "shortsword" })
  assert.ok(top() < 0.3 && top() > 0.1, `the sheath stays, from its mouth down: ${top()}`)
  assert.ok(drawn(mace.geometry, 0, count))
  own.clear({ ...none, R: true, drawn: "mace" })
  assert.equal(top(), 0.5)
  assert.ok(!drawn(mace.geometry, 0, count))
  own.clear(none)
  assert.ok(drawn(mace.geometry, 0, count))
})

test("what a kit puts away is never seen", () => {
  const skeleton = new THREE.Skeleton(bones())
  const sword = piece(skeleton, 1, "gear-sword")
  const own = modelled([piece(skeleton, 0, "person"), sword], named, [], { "gear-sword": { away: true } })!
  const seen = () => drawn(sword.geometry, 0, sword.geometry.index!.count)
  assert.ok(!seen())
  own.clear(none)
  assert.ok(!seen())
})

test("a figure with nothing modelled in its hands is left alone", () => {
  const skeleton = new THREE.Skeleton(bones())
  assert.equal(modelled([piece(skeleton, 0, "person"), piece(skeleton, 0, "gear-quiver")], named), null)
})

test("a bow takes up both hands, a sword the one that has it, and no weapon neither", () => {
  assert.deepEqual(takenBy({ what: "bow", hand: "L" }), { L: true, R: true, bow: true })
  assert.deepEqual(takenBy({ what: "sword", hand: "R" }), { ...none, R: true, drawn: "longsword" })
  assert.deepEqual(takenBy({ what: "dagger", hand: "R" }), { ...none, R: true, drawn: "dagger" })
  assert.deepEqual(takenBy(null), none)
})
