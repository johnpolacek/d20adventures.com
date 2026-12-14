import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { test } from "node:test"
import { auditMeshes } from "@d20/stage/materials/pbr-reference"
import * as THREE from "three"
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js"
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js"
import { extractTreeParts } from "./trees"

test("extractTreeParts preserves world bounds and normals on normalized Int16/Int8 quantized geometry", () => {
  const group = new THREE.Group()
  const geo = new THREE.BufferGeometry()
  // Normalized Int16 positions in [-1, 1] that scale up to [-30..30, 0..130, -35..35] via matrixWorld.
  geo.setAttribute("position", new THREE.BufferAttribute(new Int16Array([-32767, 0, -32767, 32767, 32767, 32767, 0, 16384, 0]), 3, true))
  geo.setAttribute("normal", new THREE.BufferAttribute(new Int8Array([0, 127, 0, 127, 0, 0, 0, 0, 127]), 3, true))
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ name: "trunk" }))
  mesh.scale.set(30, 130, 35)
  mesh.position.set(2, 0, -4)
  group.add(mesh)

  const parts = extractTreeParts(group)
  assert.equal(parts.length, 1)
  assert.equal(parts[0].leafy, false)

  const box = new THREE.Box3()
  const p = parts[0].position
  for (let i = 0; i < p.length; i += 3) box.expandByPoint(new THREE.Vector3(p[i], p[i + 1], p[i + 2]))
  assert.ok(Math.abs(box.min.x - -28) < 0.05, `min.x=${box.min.x}`)
  assert.ok(Math.abs(box.max.x - 32) < 0.05, `max.x=${box.max.x}`)
  assert.ok(Math.abs(box.max.y - 130) < 0.05, `max.y=${box.max.y}`)
  assert.ok(Math.abs(box.min.z - -39) < 0.05, `min.z=${box.min.z}`)
  assert.ok(Math.abs(box.max.z - 31) < 0.05, `max.z=${box.max.z}`)

  const n = parts[0].normal
  assert.ok(n)
  for (let i = 0; i < n.length; i += 3) {
    const len = Math.hypot(n[i], n[i + 1], n[i + 2])
    assert.ok(Math.abs(len - 1) < 0.02, `normal length=${len}`)
  }
})

test("extractTreeParts decodes public/stage/trees/ash1-lod0.glb with full un-clamped world height", async () => {
  await MeshoptDecoder.ready
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const buf = await readFile("public/stage/trees/ash1-lod0.glb")
  const gltf = await loader.parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), "")
  assert.deepEqual(auditMeshes(gltf.scene), [])
  const parts = extractTreeParts(gltf.scene)

  assert.ok(parts.length >= 2, `expected trunk + leaves parts, got ${parts.length}`)
  assert.ok(parts.some((part) => !part.leafy), "expected trunk part")
  assert.ok(parts.some((part) => part.leafy), "expected leafy part")

  const box = new THREE.Box3()
  for (const part of parts) {
    for (let i = 0; i < part.position.length; i += 3) {
      assert.ok(Number.isFinite(part.position[i]) && Number.isFinite(part.position[i + 1]) && Number.isFinite(part.position[i + 2]))
      box.expandByPoint(new THREE.Vector3(part.position[i], part.position[i + 1], part.position[i + 2]))
    }
  }
  const size = box.getSize(new THREE.Vector3())
  assert.ok(size.y > 125 && size.y < 135, `expected ash1 height ~130.68, got ${size.y.toFixed(2)}`)
  assert.ok(size.x > 55 && size.x < 65, `expected ash1 width ~59.74, got ${size.x.toFixed(2)}`)
})
