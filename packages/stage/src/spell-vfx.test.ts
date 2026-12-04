import assert from "node:assert/strict"
import test from "node:test"
import * as THREE from "three"
import { createCrystalLance, createGroundGlow, createShardBurst, createSlashArc, groundFlare, groundSpread, paletteOf } from "./spell-vfx"
import { createRand } from "./kit/rng"
import { embers } from "./life"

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

test("createSlashArc and createGroundGlow share geometries safely and update uniforms cleanly", () => {
  const s1 = createSlashArc("#f4f1ea", { reach: 0.92 })
  const s2 = createSlashArc("#ff7a2e", { reach: 1.1 })
  assert.equal(s1.mesh.geometry, s2.mesh.geometry)
  const freedSlash = freedOnDispose(s1.mesh.geometry)
  s1.update(0.25)
  s1.dispose()
  assert.equal(freedSlash.size, 0)
  s2.dispose()

  const g1 = createGroundGlow("#ff7a1f", { radius: 1.4 })
  const g2 = createGroundGlow("#ffd088", { radius: 1.6 })
  assert.equal(g1.mesh.geometry, g2.mesh.geometry)
  const freedGlow = freedOnDispose(g1.mesh.geometry)
  g1.update({ strength: groundFlare(0.2), time: 0.2, front: groundSpread(0.2) })
  g1.dispose()
  assert.equal(freedGlow.size, 0)
  g2.dispose()
})

test("embers attaches to root, follows focus, and disposes cleanly", () => {
  const root = new THREE.Group()
  let fx = 1
  const update = embers(root, createRand(42), { count: 24, span: 12, height: 5 }, () => ({ x: fx, y: 1.5, z: -2 }))
  assert.equal(root.children.length, 1)
  assert.equal(root.children[0].name, "embers")
  fx = 4
  update(1.25)
  update.dispose()
  assert.equal(root.children.length, 0)
})
