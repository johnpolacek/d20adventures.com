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

const shaderOf = (o: THREE.Object3D) => (o as THREE.Mesh).material as THREE.ShaderMaterial

test("aoe marks draw a circle, a cone and a box in metres, animate, and free what they hold", () => {
  const group = buildGroundMarks([
    { kind: "aoe", at: { x: 2, z: -1, y: 0.4 }, radius: 6.1, color: "#ffd88a" },
    { kind: "aoe", at: { x: 0, z: 0 }, radius: 4.57, color: "#e39a7c", shape: "cone", angle: Math.PI / 2 },
    { kind: "aoe", at: { x: 0, z: 0 }, radius: 4, width: 2, color: "#e39a7c", shape: "box", opacity: 0.5 },
  ])
  assert.equal(group.children.length, 3)
  const [circle, cone, box] = group.children.map(shaderOf)
  assert.deepEqual([circle, cone, box].map((m) => m.uniforms.uShape.value), [0, 1, 2])
  assert.equal(circle.uniforms.uRadius.value, 6.1)
  assert.equal(cone.uniforms.uAngle.value, Math.PI / 2)
  // A cone opens as the rules measure it: atan(1/2) to each side.
  assert.ok(Math.abs(cone.uniforms.uHalfSpread.value - Math.atan(0.5)) < 1e-9)
  assert.equal(box.uniforms.uWidth.value, 2)
  assert.equal(box.uniforms.uOn.value, 0.5)
  assert.ok(Math.abs(group.children[0].position.y - 0.432) < 1e-9)

  // The far corners of a cone lie inside its quad.
  const quad = (group.children[1] as THREE.Mesh<THREE.PlaneGeometry>).geometry.parameters
  assert.ok(quad.width / 2 >= Math.hypot(4.57, 4.57 / 2))

  let freed = 0
  for (const child of group.children) {
    const mesh = child as THREE.Mesh
    const mat = shaderOf(child)
    assert.equal(mesh.renderOrder, 3)
    assert.equal(mat.depthWrite, false)
    assert.equal(mat.transparent, true)
    assert.equal(mat.customProgramCacheKey(), "d20-ground-aoe")
    assert.match(mat.fragmentShader, /fwidth/)
    assert.doesNotMatch(mat.fragmentShader, /\bpow\(/)
    mesh.geometry.addEventListener("dispose", () => freed++)
    mat.addEventListener("dispose", () => freed++)
  }
  updateGroundMarks(group, 2.5)
  for (const child of group.children) assert.equal(shaderOf(child).uniforms.uTime.value, 2.5)
  disposeGroundMarks(group)
  assert.equal(freed, 6)
})

test("a shimmer comes up, fades by itself, goes on when laid again, and stands still with motion off", () => {
  const mark: GroundMark = { kind: "shimmer", at: { x: 1, z: 1 }, opacity: 0.8, seconds: 3.5 }
  const group = buildGroundMarks([mark])
  const mat = shaderOf(group.children[0])
  assert.equal(mat.customProgramCacheKey(), "d20-ground-shimmer")
  assert.equal(mat.depthWrite, false)
  assert.doesNotMatch(mat.fragmentShader, /\bpow\(/)

  updateGroundMarks(group, 0)
  assert.equal(mat.uniforms.uOn.value, 0.8)
  updateGroundMarks(group, 10)
  assert.equal(mat.uniforms.uOn.value, 0)
  updateGroundMarks(group, 11.5)
  assert.equal(mat.uniforms.uOn.value, 0.8)

  let freed = 0
  mat.addEventListener("dispose", () => freed++)
  disposeGroundMarks(group)
  assert.equal(freed, 1)

  const again = buildGroundMarks([mark, { kind: "spot", at: { x: 0, z: 0 }, color: "#ffffff" }])
  updateGroundMarks(again, 12)
  assert.equal(shaderOf(again.children[0]).uniforms.uOn.value, 0.8)
  updateGroundMarks(again, 13.5)
  assert.equal(shaderOf(again.children[0]).uniforms.uOn.value, 0)
  disposeGroundMarks(again)
})

test("a shimmer with no span of its own stays until it is lifted", () => {
  const group = buildGroundMarks([{ kind: "shimmer", at: { x: 0, z: 0 } }])
  updateGroundMarks(group, 5)
  updateGroundMarks(group, 60)
  assert.equal(shaderOf(group.children[0]).uniforms.uOn.value, 0.85)
  disposeGroundMarks(group)
})

test("footsteps keep their stride along a path sampled in short stretches", () => {
  const footsteps = (path: { x: number; z: number }[]) => {
    const group = buildGroundMarks([{ kind: "steps", path, color: "#ffd88a" }])
    const count = group.children.filter((c) => ((c as THREE.Mesh).geometry as THREE.BufferGeometry).type === "CircleGeometry").length
    disposeGroundMarks(group)
    return count
  }
  const whole = footsteps([{ x: 0, z: 0 }, { x: 6, z: 0 }])
  assert.equal(whole, 13)
  assert.equal(footsteps(Array.from({ length: 16 }, (_, i) => ({ x: i * 0.4, z: 0 }))), whole)
})
