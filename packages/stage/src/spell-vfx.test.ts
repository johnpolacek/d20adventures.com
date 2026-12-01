import assert from "node:assert/strict"
import test from "node:test"
import type * as THREE from "three"
import { createCrystalLance, createShardBurst, paletteOf } from "./spell-vfx"

const seed = { x: 0, y: 0, z: 0, birth: 0, vx: 0, vy: 1, vz: 0, life: 1, size: 1 }

// The renderer's WebGLGeometries frees the GL buffer of every attribute still on a geometry when it is disposed.
// Record those attributes the same way, so a burst cannot take down the shard base the lance and other bursts share.
function freedOnDispose(geo: THREE.BufferGeometry): Set<unknown> {
  const freed = new Set<unknown>()
  geo.addEventListener("dispose", () => {
    for (const name in geo.attributes) freed.add(geo.attributes[name])
  })
  return freed
}

test("disposing a shard burst leaves the shared shard base buffers alive", () => {
  const palette = paletteOf("fire")
  const lance = createCrystalLance(palette)
  const other = createShardBurst([seed], palette)
  const burst = createShardBurst([seed, seed], palette)
  const freed = freedOnDispose(burst.mesh.geometry)
  burst.dispose()
  const shared = lance.mesh.geometry.attributes
  assert.equal(freed.has(shared.position), false)
  assert.equal(freed.has(shared.normal), false)
  assert.equal(other.mesh.geometry.attributes.position, shared.position)
  assert.ok(freed.size > 0)
  other.dispose()
  lance.dispose()
})
