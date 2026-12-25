import assert from "node:assert/strict"
import test from "node:test"
import * as THREE from "three"
import { SHADOW_MOVING_LAYER } from "../three-kit/shadow-cache"
import { shadowBodies } from "./shadow-body"

// A box hung from one bone, its numbers packed as a figure's file packs them.
function piece(skeleton: THREE.Skeleton, x: number, bone: number, packed = true) {
  const box = new THREE.BoxGeometry(0.2, 0.2, 0.2).translate(x, 0, 0)
  const n = box.attributes.position.count
  const g = new THREE.BufferGeometry().setIndex(box.index)
  if (packed) {
    const data = new Int16Array(n * 4)
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) data[i * 4 + k] = Math.round(box.attributes.position.getComponent(i, k) * 32767)
    g.setAttribute("position", new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(data, 4), 3, 0, true))
  } else g.setAttribute("position", box.attributes.position)
  g.setAttribute("skinIndex", new THREE.BufferAttribute(new Uint8Array(n * 4).map((_, i) => (i % 4 ? 0 : bone)), 4))
  g.setAttribute("skinWeight", new THREE.BufferAttribute(new Uint8Array(n * 4).map((_, i) => (i % 4 ? 0 : 255)), 4, true))
  const mesh = new THREE.SkinnedMesh(g, new THREE.MeshStandardMaterial())
  mesh.bind(skeleton, new THREE.Matrix4())
  mesh.castShadow = true
  return mesh
}

test("one shadow body casts every point its pieces cast, in the pose they are in", () => {
  const root = new THREE.Group()
  const bones = [new THREE.Bone(), new THREE.Bone()]
  root.add(...bones)
  const skeleton = new THREE.Skeleton(bones)
  const parts = [piece(skeleton, 0, 0), piece(skeleton, 0.5, 1), piece(skeleton, -0.5, 1)]
  const loose = piece(skeleton, 0.2, 0, false)
  const cut = piece(skeleton, 0.3, 0)
  ;(cut.material as THREE.MeshStandardMaterial).alphaTest = 0.5
  root.add(...parts, loose, cut)
  const bodies = shadowBodies([...parts, loose, cut])
  assert.equal(bodies.length, 1)
  const [body] = bodies
  assert.equal(body.parent, root)
  assert.deepEqual([...parts, loose, cut].map((m) => m.castShadow), [false, false, false, true, true])
  // The picture's camera and a click pass it by, and the shadow pass sees it.
  assert.equal(new THREE.PerspectiveCamera().layers.test(body.layers), false)
  assert.ok(body.layers.isEnabled(SHADOW_MOVING_LAYER))

  bones[1].position.set(0, 1, 0.4)
  bones[1].rotation.z = 0.7
  root.updateMatrixWorld(true)
  skeleton.update()
  const cast = (m: THREE.SkinnedMesh) =>
    Array.from({ length: m.geometry.index!.count }, (_, i) => m.getVertexPosition(m.geometry.index!.getX(i), new THREE.Vector3()).toArray())
  assert.deepEqual(cast(body), parts.flatMap(cast))
  body.computeBoundingSphere()
  for (const p of cast(body)) assert.ok(body.boundingSphere!.distanceToPoint(new THREE.Vector3(...p)) < 1e-6)
})
