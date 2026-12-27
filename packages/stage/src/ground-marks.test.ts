import assert from "node:assert/strict"
import test from "node:test"
import * as THREE from "three"
import {
  buildGroundMarks,
  createUnitRingMesh,
  disposeGroundMarks,
  type GroundMark,
  type GroundRingRole,
  UNIT_RING_COLORS,
  updateGroundMarks,
} from "./ground-marks"

test("ornate unit rings cover all four roles with depthWrite false, renderOrder 3, and HDR NaN-safe GLSL", () => {
  const roles: GroundRingRole[] = ["active", "ally", "enemy", "targeted"]
  const marks: GroundMark[] = roles.map((role, i) => ({
    kind: "ring",
    role,
    at: { x: i * 2, z: 0, y: 0.25 },
    radius: 0.58,
    color: UNIT_RING_COLORS[role],
  }))
  const group = buildGroundMarks(marks)
  assert.equal(group.children.length, 4)

  const seenRoles = new Set<number>()
  for (const child of group.children) {
    assert.ok(child instanceof THREE.Mesh)
    assert.equal(child.renderOrder, 3)
    const mat = child.material as THREE.ShaderMaterial
    assert.equal(mat.isShaderMaterial, true)
    assert.equal(mat.transparent, true)
    assert.equal(mat.depthWrite, false)
    assert.equal(mat.toneMapped, false)
    assert.equal(mat.customProgramCacheKey(), "d20-unit-ring")
    seenRoles.add(mat.uniforms.uRole.value)
    // HDR NaN safety check: no unguarded pow() calls.
    assert.doesNotMatch(mat.fragmentShader, /pow\([^,]+,\s*2\.0\s*\)/)
    for (const m of mat.fragmentShader.matchAll(/pow\(([^,]+),/g)) {
      assert.match(m[1], /max\(/, `pow() base must be guarded: ${m[0]}`)
    }
  }
  assert.deepEqual([...seenRoles].sort(), [0, 1, 2, 3])

  // Advancing time updates every ornate ring shader uniform without reallocating.
  updateGroundMarks(group, 1.75)
  for (const child of group.children) {
    const mat = (child as THREE.Mesh).material as THREE.ShaderMaterial
    assert.equal(mat.uniforms.uTime.value, 1.75)
  }

  let disposedGeo = 0
  let disposedMat = 0
  for (const child of group.children) {
    const mesh = child as THREE.Mesh
    mesh.geometry.addEventListener("dispose", () => disposedGeo++)
    ;(mesh.material as THREE.Material).addEventListener("dispose", () => disposedMat++)
  }
  disposeGroundMarks(group)
  assert.equal(disposedGeo, 4)
  assert.equal(disposedMat, 4)
})

test("createUnitRingMesh produces non-pickable floor ring with shared cache key", () => {
  const ring = createUnitRingMesh({ role: "active", radius: 0.65 })
  assert.equal(ring.renderOrder, 3)
  assert.equal(ring.material.depthWrite, false)
  assert.equal(ring.material.customProgramCacheKey(), "d20-unit-ring")
  ring.geometry.dispose()
  ring.material.dispose()
})

test("steps ground mark draws split walk/dash spline ribbons, footsteps, and destination cap at renderOrder 3", () => {
  const group = buildGroundMarks([
    {
      kind: "steps",
      path: [
        { x: 0, z: 0, y: 0 },
        { x: 3, z: 0, y: 0.5 },
        { x: 6, z: 0, y: 1.0 },
      ],
      color: "#ffd88a",
      turnAt: 2.5,
      after: "#e39a7c",
    },
  ])
  const splines = group.children.filter((c) => c.name === "path-spline")
  assert.equal(splines.length, 2, "expected walk + dash spline ribbons when split by turnAt")
  for (const child of group.children) {
    assert.ok(child instanceof THREE.Mesh)
    assert.equal(child.renderOrder, 3)
    const mat = child.material as THREE.MeshBasicMaterial
    assert.equal(mat.depthWrite, false)
  }
  disposeGroundMarks(group)
})
