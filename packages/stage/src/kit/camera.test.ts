import assert from "node:assert/strict"
import { test } from "node:test"
import * as THREE from "three"
import { CAMERA_NEAREST, fovToLens, lensFov, orbitCamera, type OrbitControlsLike, pushCamera } from "./camera"

function makeControls(camera: THREE.PerspectiveCamera, target: THREE.Vector3, minPolarAngle = 0.05, maxPolarAngle = Math.PI - 0.05): OrbitControlsLike {
  camera.lookAt(target)
  camera.updateMatrixWorld()
  return {
    target,
    minPolarAngle,
    maxPolarAngle,
    update() {
      camera.lookAt(target)
      camera.updateMatrixWorld()
    },
  }
}

test("lensFov and fovToLens round-trip across landscape, square, and portrait viewports", () => {
  // 50mm on 3:2 full-frame is ~26.99° vertical FOV.
  assert.ok(Math.abs(lensFov(50, 1.5) - 26.9915) < 0.01)
  // 35mm portrait uses the 36mm vertical long side: 2 * atan(18 / 35) ≈ 54.432°.
  assert.ok(Math.abs(lensFov(35, 9 / 16) - 54.4322) < 0.01)
  // Portrait viewports of any tall aspect share the same vertical FOV for a given lens.
  assert.equal(lensFov(35, 9 / 16), lensFov(35, 2 / 3))

  for (const aspect of [16 / 9, 3 / 2, 1, 2 / 3, 9 / 16]) {
    for (const mm of [24, 35, 50, 85, 135]) {
      const fov = lensFov(mm, aspect)
      assert.ok(fov > 0 && fov < 180)
      const back = fovToLens(fov, aspect)
      assert.ok(Math.abs(back - mm) < 1e-9, `round-trip failed for ${mm}mm at aspect ${aspect}: got ${back}`)
    }
  }
})

test("pushCamera dollies along line of sight, holds target until 0.3m, then carries target forward", () => {
  const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 100)
  camera.position.set(0, 2, 5)
  const target = new THREE.Vector3(0, 2, 0)
  const controls = makeControls(camera, target)

  // Push 2m forward: target stays at (0, 2, 0), distance drops from 5m to 3m.
  pushCamera(camera, controls, 2)
  assert.ok(Math.abs(camera.position.z - 3) < 1e-6)
  assert.ok(Math.abs(target.z - 0) < 1e-6)

  // Push 4m forward past the target: camera goes to z = -1, target is pushed ahead to stay CAMERA_NEAREST away.
  pushCamera(camera, controls, 4)
  assert.ok(Math.abs(camera.position.z - -1) < 1e-6)
  assert.ok(Math.abs(target.z - (-1 - CAMERA_NEAREST)) < 1e-6)

  // Pull back 1m: target stays where it is.
  pushCamera(camera, controls, -1)
  assert.ok(Math.abs(camera.position.z - 0) < 1e-6)
  assert.ok(Math.abs(target.z - (-1 - CAMERA_NEAREST)) < 1e-6)
})

test("orbitCamera orbits around target preserving radius and clamping polar angle", () => {
  const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 100)
  const target = new THREE.Vector3(1, 1, 1)
  camera.position.set(1, 1, 6) // radius = 5, theta = 0, phi = PI/2
  const controls = makeControls(camera, target, 0.2, Math.PI - 0.2)

  // Quarter-turn right (+PI/2) puts camera at (+5, 0, 0) relative to target.
  orbitCamera(camera, controls, Math.PI / 2, 0)
  assert.ok(Math.abs(camera.position.distanceTo(target) - 5) < 1e-5)
  assert.ok(Math.abs(camera.position.x - 6) < 1e-5)
  assert.ok(Math.abs(camera.position.z - 1) < 1e-5)

  // Huge upward orbit clamps cleanly at minPolarAngle (never flips over the pole).
  orbitCamera(camera, controls, 0, Math.PI * 2)
  const armHigh = new THREE.Spherical().setFromVector3(camera.position.clone().sub(target))
  assert.ok(Math.abs(armHigh.phi - 0.2) < 1e-5)
  assert.ok(Math.abs(armHigh.radius - 5) < 1e-5)

  // Huge downward orbit clamps cleanly at maxPolarAngle.
  orbitCamera(camera, controls, 0, -Math.PI * 2)
  const armLow = new THREE.Spherical().setFromVector3(camera.position.clone().sub(target))
  assert.ok(Math.abs(armLow.phi - (Math.PI - 0.2)) < 1e-5)
})
