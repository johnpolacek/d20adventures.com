import assert from "node:assert/strict"
import test from "node:test"
import * as THREE from "three"
import { BUILDERS } from "./builders"
import { Batch, taperedSweep, taperedSweepGeometry } from "./kit/geometry"

test("taperedSweepGeometry keeps smooth parallel-transport framing through an S-curve inflection with no 180-degree flip", () => {
  const stations = [
    { at: [0, 0, 0] as [number, number, number], rx: 0.2, rz: 0.08 },
    { at: [0.5, 0.5, 0] as [number, number, number], rx: 0.16, rz: 0.07 },
    { at: [0, 1.0, 0] as [number, number, number], rx: 0.12, rz: 0.06 },
    { at: [-0.5, 1.5, 0] as [number, number, number], rx: 0.06, rz: 0.03 },
    { at: [0, 2.0, 0] as [number, number, number], rx: 0, rz: 0 },
  ]
  const geo = taperedSweepGeometry(stations, { radialSegments: 8, curveSteps: 16 })
  const pos = geo.attributes.position
  const norm = geo.attributes.normal
  const ringStride = 9

  // Every vertex position and normal must be finite.
  for (let i = 0; i < pos.count; i++) {
    assert.ok(Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i)))
    assert.ok(Number.isFinite(norm.getX(i)) && Number.isFinite(norm.getY(i)) && Number.isFinite(norm.getZ(i)))
  }

  // Track ring seam vertex (j=0) relative to its ring center across all intermediate stations:
  // adjacent rings must agree in direction (dot > 0.7), proving no 180-degree Frenet flip at the inflection.
  let prevDir: THREE.Vector3 | null = null
  for (let s = 0; s < 16; s++) {
    const base = s * ringStride
    const center = new THREE.Vector3()
    for (let j = 0; j < 8; j++) center.add(new THREE.Vector3(pos.getX(base + j), pos.getY(base + j), pos.getZ(base + j)))
    center.divideScalar(8)
    const dir = new THREE.Vector3(pos.getX(base), pos.getY(base), pos.getZ(base)).sub(center)
    if (dir.lengthSq() < 1e-8) continue
    dir.normalize()
    if (prevDir) {
      assert.ok(prevDir.dot(dir) > 0.7, `ring ${s} flipped unexpectedly (dot=${prevDir.dot(dir)})`)
    }
    prevDir = dir
  }

  // Final tip station (r=0) converges to [0, 2, 0].
  const lastBase = 16 * ringStride
  for (let j = 0; j <= 8; j++) {
    assert.ok(Math.hypot(pos.getX(lastBase + j), pos.getY(lastBase + j) - 2, pos.getZ(lastBase + j)) < 1e-5)
  }
  geo.dispose()
})

test("taperedSweepGeometry emits outward-facing normals and merges cleanly into a Batch", () => {
  const geo = taperedSweepGeometry(
    [
      { at: [0, 0, 0], r: 0.5 },
      { at: [0, 1, 0], r: 0.5 },
    ],
    { radialSegments: 12, caps: false }
  )
  const pos = geo.attributes.position
  const norm = geo.attributes.normal
  for (let i = 0; i < pos.count; i++) {
    const radialOut = new THREE.Vector3(pos.getX(i), 0, pos.getZ(i)).normalize()
    const n = new THREE.Vector3(norm.getX(i), norm.getY(i), norm.getZ(i))
    assert.ok(radialOut.dot(n) > 0.9, `expected outward normal at vertex ${i}, dot=${radialOut.dot(n)}`)
  }
  geo.dispose()

  const batch = new Batch()
  const mat = new THREE.MeshStandardMaterial({ name: "horn" })
  taperedSweep(batch, mat, [
    { at: [0, 0, 0], r: 0.1 },
    { at: [0, 0.5, 0.2], r: 0.05 },
    { at: [0, 0.9, 0.5], r: 0 },
  ])
  const group = new THREE.Group()
  const meshes = batch.flush(group)
  assert.equal(meshes.length, 1)
  assert.ok("sweep" in BUILDERS)
})
