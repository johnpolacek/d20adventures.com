import assert from "node:assert/strict"
import test from "node:test"
import * as THREE from "three"
import { prepareFigurePicking } from "./figures/picking"

test("figure picks follow the posed triangles, including quantised blends and morphs", () => {
  const geometry = new THREE.PlaneGeometry(2, 2, 12, 8)
  const positions = geometry.attributes.position
  const bones = [new THREE.Bone(), new THREE.Bone()]
  const indices = [], weights = []
  for (let i = 0; i < positions.count; i++) {
    indices.push(0, 1, 0, 0)
    const w = Math.round((positions.getX(i) + 1) * 126)
    weights.push(254 - w, w, 0, 0)
  }
  geometry.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(indices, 4))
  geometry.setAttribute("skinWeight", new THREE.Uint8BufferAttribute(weights, 4, true))
  const morph = positions.clone()
  for (let i = 0; i < morph.count; i++) morph.setY(i, morph.getY(i) + 2)
  geometry.morphAttributes.position = [morph]
  const mesh = new THREE.SkinnedMesh(geometry, new THREE.MeshBasicMaterial())
  mesh.add(...bones)
  mesh.bind(new THREE.Skeleton(bones))
  const original = mesh.raycast
  prepareFigurePicking(mesh)
  assert.notEqual(mesh.raycast, original)
  mesh.position.set(2, 0, -1)
  mesh.scale.set(1.5, 1, 1)
  const ray = new THREE.Raycaster()
  for (const weight of [0, 1]) {
    mesh.morphTargetInfluences![0] = weight
    for (const angle of [0, 0.9, -0.45]) {
      bones[1].rotation.y = angle
      bones[1].position.x = angle * 3
      mesh.updateMatrixWorld(true)
      mesh.computeBoundingSphere()
      for (const side of [THREE.FrontSide, THREE.BackSide, THREE.DoubleSide]) {
        mesh.material.side = side
        for (let i = 0; i < 36; i++) {
          ray.set(new THREE.Vector3(i / 4 - 1, weight * 2 + 0.1, 5), new THREE.Vector3(0, 0, -1))
          const expected: THREE.Intersection[] = []
          original.call(mesh, ray, expected)
          assert.deepEqual(ray.intersectObject(mesh).map((h) => h.distance), expected.map((h) => h.distance).sort((a, b) => a - b))
        }
      }
    }
  }
})

test("the culling sphere contains every posed vertex away from the bind pose", () => {
  const geometry = new THREE.BoxGeometry()
  const n = geometry.attributes.position.count
  geometry.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(new Uint16Array(n * 4), 4))
  geometry.setAttribute("skinWeight", new THREE.Uint8BufferAttribute(Array.from({ length: n * 4 }, (_, i) => i % 4 === 0 ? 254 : 0), 4, true))
  const mesh = new THREE.SkinnedMesh(geometry)
  const bone = new THREE.Bone()
  mesh.add(bone)
  mesh.bind(new THREE.Skeleton([bone]))
  mesh.frustumCulled = false
  prepareFigurePicking(mesh, true)
  assert.equal(mesh.frustumCulled, true)
  mesh.position.set(2, 1, -12)
  mesh.scale.set(1.5, 1, 1)
  for (const angle of [0, 1.5, -1.2]) {
    bone.position.set(angle * 3, 2, 1)
    bone.rotation.x = angle
    mesh.updateMatrixWorld(true)
    mesh.computeBoundingSphere()
    for (let i = 0; i < n; i++) assert.ok(mesh.boundingSphere!.containsPoint(mesh.getVertexPosition(i, new THREE.Vector3())))
  }
})
