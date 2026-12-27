import assert from "node:assert/strict"
import test from "node:test"
import * as THREE from "three"
import { GroundDrape } from "./ground-drape"
import { buildGroundMarks, createUnitRingMesh, disposeGroundMarks, RING_UV_RADIUS } from "./ground-marks"
import { Batch, box } from "./kit/geometry"
import type { MaterialSpec } from "./spec/set"
import { Floor } from "./surface"

// Boards 0.3 m wide along x with a 4 cm gap between them, each a little higher or lower than the last, over earth.
function dock() {
  const mat = (name: string) => Object.assign(new THREE.MeshBasicMaterial(), { name })
  const batch = new Batch(false)
  box(batch, mat("earth"), 0, -0.15, 0, 8, 0.2, 8)
  for (let i = -8; i <= 8; i++) box(batch, mat("oak"), 0, [0, 0.06, -0.02, 0.04][(i + 8) % 4] - 0.02, i * 0.34, 6, 0.04, 0.3)
  return new Floor(batch.flush(new THREE.Group()), { earth: { type: "rock" }, oak: { type: "wood" } } as unknown as Record<string, MaterialSpec>)
}

test("a turn ring stays over every board it lies on, wherever its bearer stands", () => {
  const floor = dock()
  const drape = new GroundDrape(floor)
  const ring = createUnitRingMesh({ role: "active", radius: 0.6 * RING_UV_RADIUS })
  ring.rotation.x = -Math.PI / 2
  const seen = new THREE.Mesh(ring.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))
  seen.rotation.copy(ring.rotation)
  let flat = 0
  for (const [x, z] of [[0, 0], [0.313, 0.171], [-1.27, 1.03]]) {
    const at = { x, z, y: floor.follow(x, z, 0, x, z) }
    drape.lay(ring, at, 0.6)
    seen.geometry = ring.geometry
    seen.position.set(x, at.y, z)
    seen.updateMatrixWorld()
    for (let k = 0; k < 400; k++) {
      const q = 0.6 * Math.sqrt((k + 0.5) / 400)
      const [px, pz] = [x + Math.cos(k * 2.4) * q, z + Math.sin(k * 2.4) * q]
      const ground = floor.sample(px, pz, at.y)!.y
      const hit = new THREE.Raycaster(new THREE.Vector3(px, 1, pz), new THREE.Vector3(0, -1, 0)).intersectObject(seen)[0]
      assert.ok(hit.point.y > ground - 1e-4, `under a board at ${px}, ${pz}`)
      if (ground > at.y + 0.032) flat++
    }
  }
  assert.ok(flat > 50, "a flat ring would have gone under")
  ring.geometry.dispose()
  ring.material.dispose()
})

test("past the edge of the ground a ring lies level, and a unit ring fits the square it is drawn on", () => {
  const nothing = new GroundDrape({ sample: () => null })
  const group = buildGroundMarks([{ kind: "ring", role: "active", at: { x: 1, z: 2, y: 3 }, radius: 0.58, color: "#fff" }], nothing)
  const ring = group.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>
  const p = ring.geometry.attributes.position
  let wide = 0
  for (let i = 0; i < p.count; i++) {
    assert.equal(p.getZ(i), 0)
    wide = Math.max(wide, p.getX(i))
  }
  // The rim is drawn at RING_UV_RADIUS of `uHalf`.
  assert.ok(Math.abs(ring.material.uniforms.uHalf.value * RING_UV_RADIUS - 0.58) < 1e-6)
  assert.ok(wide >= ring.material.uniforms.uHalf.value - 1e-6)
  disposeGroundMarks(group)
})

test("someone over the gap between two boards stands on the lower of them, and no stair lifts them early", () => {
  const floor = dock()
  // The middle of the gap between the boards at z = 0 and z = 0.34.
  const boards = [floor.sample(0, 0.1, 0)!.y, floor.sample(0, 0.24, 0)!.y]
  assert.ok(floor.sample(0, 0.17, 0)!.y < -0.04)
  assert.equal(floor.follow(0, 0.17, 0, 0, 0.17), Math.min(...boards))
  const stairs = new Batch(false)
  const oak = Object.assign(new THREE.MeshBasicMaterial(), { name: "oak" })
  for (let i = 0; i < 4; i++) box(stairs, oak, 0, i * 0.18 - 0.05, i * 0.32, 2, 0.1, 0.32)
  const flight = new Floor(stairs.flush(new THREE.Group()), { oak: { type: "wood" } as MaterialSpec })
  assert.ok(Math.abs(flight.follow(0, 0, 0, 0, 0.13)) < 1e-6)
})
