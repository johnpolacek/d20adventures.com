import assert from "node:assert/strict"
import { test } from "node:test"
import * as THREE from "three"
import { stepOrbitCamera } from "./orbit-keys"

function makeRig(pos: [number, number, number], target: [number, number, number] = [0, 1, 0]) {
  const camera = new THREE.PerspectiveCamera(35, 1, 0.05, 50)
  camera.position.set(...pos)
  camera.lookAt(...target)
  camera.updateMatrixWorld()
  const controls = {
    target: new THREE.Vector3(...target),
    minPolarAngle: 0,
    maxPolarAngle: Math.PI * 0.52,
    minDistance: 0.4,
    maxDistance: 14,
    update: () => {
      camera.lookAt(controls.target)
      camera.updateMatrixWorld()
    },
  }
  return { camera, controls }
}

test("W/S and A/D fly and strafe camera and target relative to view", () => {
  // Looking along -Z from (0, 1, 3): screen-right is +X, forward is -Z.
  const { camera, controls } = makeRig([0, 1, 3], [0, 1, 0])
  const movedRight = stepOrbitCamera(camera, controls, new Set(["KeyD"]), 0.5)
  assert.equal(movedRight, true)
  assert.ok(camera.position.x > 0.5, `expected +X move, got ${camera.position.x}`)
  assert.equal(camera.position.x, controls.target.x)
  assert.equal(camera.position.z, 3)
  assert.equal(controls.target.z, 0)

  // Looking along -X from (3, 1, 0): screen-right is -Z, so A (left) moves +Z.
  const side = makeRig([3, 1, 0], [0, 1, 0])
  stepOrbitCamera(side.camera, side.controls, new Set(["KeyA"]), 0.5)
  assert.ok(side.camera.position.z > 0.5, `expected +Z move, got ${side.camera.position.z}`)
  assert.equal(side.camera.position.z, side.controls.target.z)
  assert.equal(side.camera.position.x, 3)
  assert.equal(side.controls.target.x, 0)
})

test("Z and C orbit around target and [ ] / - = zoom along sightline", () => {
  const orbit = makeRig([0, 1, 3], [0, 1, 0])
  assert.equal(stepOrbitCamera(orbit.camera, orbit.controls, new Set(["KeyC"]), 0.5), true)
  assert.ok(orbit.camera.position.x > 0.5)
  assert.equal(orbit.controls.target.x, 0)

  const zoom = makeRig([0, 1, 3], [0, 1, 0])
  assert.equal(stepOrbitCamera(zoom.camera, zoom.controls, new Set(["Equal"]), 0.5), true)
  assert.ok(zoom.camera.position.z < 3)
  assert.equal(zoom.controls.target.z, 0)
})

test("ArrowLeft and ArrowRight strafe only when arrows option is enabled", () => {
  const disabled = makeRig([0, 1, 3], [0, 1, 0])
  assert.equal(stepOrbitCamera(disabled.camera, disabled.controls, new Set(["ArrowRight"]), 0.5, { arrows: false }), false)
  assert.equal(disabled.camera.position.x, 0)
  // ArrowUp/ArrowDown still fly forward/back even when horizontal arrows step frames.
  assert.equal(stepOrbitCamera(disabled.camera, disabled.controls, new Set(["ArrowUp"]), 0.5, { arrows: false }), true)
  assert.ok(disabled.camera.position.z < 3)

  const enabled = makeRig([0, 1, 3], [0, 1, 0])
  assert.equal(stepOrbitCamera(enabled.camera, enabled.controls, new Set(["ArrowRight"]), 0.5, { arrows: true }), true)
  assert.ok(enabled.camera.position.x > 0.5)
  assert.equal(enabled.camera.position.x, enabled.controls.target.x)
})

test("Shift triples strafe speed and opposing keys cancel out", () => {
  const slow = makeRig([0, 1, 3], [0, 1, 0])
  const fast = makeRig([0, 1, 3], [0, 1, 0])
  stepOrbitCamera(slow.camera, slow.controls, new Set(["KeyD"]), 0.25, { fast: false })
  stepOrbitCamera(fast.camera, fast.controls, new Set(["KeyD"]), 0.25, { fast: true })
  assert.ok(Math.abs(fast.camera.position.x - slow.camera.position.x * 3) < 1e-6)

  const both = makeRig([0, 1, 3], [0, 1, 0])
  assert.equal(stepOrbitCamera(both.camera, both.controls, new Set(["KeyA", "KeyD", "KeyZ", "KeyC"]), 0.5), false)
  assert.equal(both.camera.position.x, 0)
})
