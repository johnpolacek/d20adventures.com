import assert from "node:assert/strict"
import test from "node:test"
import * as THREE from "three"
import { createCameraKeyTracker, stepCameraKeys, stepTripodKeys, type CameraKeysControlsLike } from "./camera-keys"

function makeRig(
  pos: [number, number, number],
  target: [number, number, number] = [0, 1, 0],
  limits: { minDistance?: number; maxDistance?: number } = {}
) {
  const camera = new THREE.PerspectiveCamera(45, 1, 0.05, 200)
  camera.position.set(...pos)
  camera.lookAt(...target)
  camera.updateMatrixWorld()
  let updates = 0
  const controls: CameraKeysControlsLike = {
    target: new THREE.Vector3(...target),
    minPolarAngle: 0,
    maxPolarAngle: Math.PI * 0.97,
    minDistance: limits.minDistance ?? 0.3,
    maxDistance: limits.maxDistance ?? 900,
    update: () => {
      updates++
      camera.lookAt(controls.target)
      camera.updateMatrixWorld()
    },
  }
  return { camera, controls, getUpdates: () => updates }
}

test("W/S and A/D fly forward/back and strafe left/right translating camera and target together", () => {
  // Looking along -Z from (0, 1, 4) toward (0, 1, 0): forward is -Z, right is +X.
  const fwd = makeRig([0, 1, 4], [0, 1, 0])
  assert.equal(stepCameraKeys(fwd.camera, fwd.controls, new Set(["KeyW"]), 0.5), true)
  assert.ok(fwd.camera.position.z < 4, `expected -Z forward move, got ${fwd.camera.position.z}`)
  assert.ok(Math.abs(fwd.camera.position.z - fwd.controls.target.z - 4) < 1e-6)
  assert.equal(fwd.camera.position.x, 0)

  const strafe = makeRig([0, 1, 4], [0, 1, 0])
  assert.equal(stepCameraKeys(strafe.camera, strafe.controls, new Set(["KeyD"]), 0.5), true)
  assert.ok(strafe.camera.position.x > 0.5, `expected +X strafe right, got ${strafe.camera.position.x}`)
  assert.equal(strafe.camera.position.x, strafe.controls.target.x)
  assert.equal(strafe.camera.position.z, 4)

  // Looking along -X from (4, 1, 0): right is -Z, so A (left) moves +Z.
  const side = makeRig([4, 1, 0], [0, 1, 0])
  assert.equal(stepCameraKeys(side.camera, side.controls, new Set(["KeyA"]), 0.5), true)
  assert.ok(side.camera.position.z > 0.5, `expected +Z strafe left, got ${side.camera.position.z}`)
  assert.equal(side.camera.position.z, side.controls.target.z)
  assert.equal(side.camera.position.x, 4)
})

test("Q and E move camera and target vertically and respect optional yRange", () => {
  const { camera, controls } = makeRig([0, 1, 4], [0, 1, 0])
  assert.equal(stepCameraKeys(camera, controls, new Set(["KeyE"]), 0.5), true)
  assert.ok(camera.position.y > 1.5)
  assert.ok(Math.abs(camera.position.y - controls.target.y) < 1e-6)

  const clamped = makeRig([0, 2.8, 4], [0, 2.8, 0])
  assert.equal(stepCameraKeys(clamped.camera, clamped.controls, new Set(["KeyE"]), 1, { yRange: [0, 3] }), true)
  assert.ok(Math.abs(clamped.controls.target.y - 3) < 1e-6)
  assert.ok(Math.abs(clamped.camera.position.y - 3) < 1e-6)
})

test("Z and C orbit camera left and right around target preserving distance", () => {
  const right = makeRig([0, 1, 4], [0, 1, 0])
  const beforeDist = right.camera.position.distanceTo(right.controls.target)
  assert.equal(stepCameraKeys(right.camera, right.controls, new Set(["KeyC"]), 0.5), true)
  assert.ok(right.camera.position.x > 1, `expected +X orbit right, got ${right.camera.position.x}`)
  assert.equal(right.controls.target.x, 0)
  assert.ok(Math.abs(right.camera.position.distanceTo(right.controls.target) - beforeDist) < 1e-5)

  const left = makeRig([0, 1, 4], [0, 1, 0])
  assert.equal(stepCameraKeys(left.camera, left.controls, new Set(["KeyZ"]), 0.5), true)
  assert.ok(left.camera.position.x < -1, `expected -X orbit left, got ${left.camera.position.x}`)
  assert.equal(left.controls.target.x, 0)
})

test("[ / ] and - / = dolly closer and farther along sightline", () => {
  const zoomIn = makeRig([0, 1, 4], [0, 1, 0])
  assert.equal(stepCameraKeys(zoomIn.camera, zoomIn.controls, new Set(["Equal"]), 0.5), true)
  assert.ok(zoomIn.camera.position.z < 4)
  assert.equal(zoomIn.controls.target.z, 0)

  const zoomOut = makeRig([0, 1, 4], [0, 1, 0], { maxDistance: 5 })
  assert.equal(stepCameraKeys(zoomOut.camera, zoomOut.controls, new Set(["BracketLeft"]), 2), true)
  assert.ok(Math.abs(zoomOut.camera.position.distanceTo(zoomOut.controls.target) - 5) < 1e-5)
})

test("Arrow keys respect arrows and horizontalArrows options", () => {
  // horizontalArrows: false blocks ←/→ (e.g. paragraph/frame stepping) while still allowing ↑/↓.
  const noHoriz = makeRig([0, 1, 4], [0, 1, 0])
  assert.equal(stepCameraKeys(noHoriz.camera, noHoriz.controls, new Set(["ArrowRight"]), 0.5, { horizontalArrows: false }), false)
  assert.equal(stepCameraKeys(noHoriz.camera, noHoriz.controls, new Set(["ArrowUp"]), 0.5, { horizontalArrows: false }), true)
  assert.ok(noHoriz.camera.position.z < 4)

  // arrows: false blocks all arrows.
  const noArrows = makeRig([0, 1, 4], [0, 1, 0])
  assert.equal(stepCameraKeys(noArrows.camera, noArrows.controls, new Set(["ArrowUp", "ArrowRight"]), 0.5, { arrows: false }), false)

  // Default enables all arrows.
  const all = makeRig([0, 1, 4], [0, 1, 0])
  assert.equal(stepCameraKeys(all.camera, all.controls, new Set(["ArrowRight"]), 0.5), true)
  assert.ok(all.camera.position.x > 0.5)
})

test("Shift scales speed and opposing keys cancel out", () => {
  const slow = makeRig([0, 1, 4], [0, 1, 0])
  const fast = makeRig([0, 1, 4], [0, 1, 0])
  stepCameraKeys(slow.camera, slow.controls, new Set(["KeyD"]), 0.25, { fast: false })
  stepCameraKeys(fast.camera, fast.controls, new Set(["KeyD"]), 0.25, { fast: true })
  assert.ok(Math.abs(fast.camera.position.x - slow.camera.position.x * 3) < 1e-6)

  const cancelled = makeRig([0, 1, 4], [0, 1, 0])
  assert.equal(stepCameraKeys(cancelled.camera, cancelled.controls, new Set(["KeyA", "KeyD", "KeyZ", "KeyC"]), 0.5), false)
  assert.equal(cancelled.camera.position.x, 0)
})

test("stepTripodKeys maps turn, tilt, and zoom cleanly for painted tripod cameras", () => {
  const turns: [number, number][] = []
  const zooms: number[] = []
  const handlers = {
    turn: (dx: number, dy: number) => turns.push([dx, dy]),
    zoom: (f: number) => zooms.push(f),
    viewportHeight: () => 1000,
  }

  // D turns view right (negative dx); E tilts up (positive dy).
  assert.equal(stepTripodKeys(handlers, new Set(["KeyD", "KeyE"]), 0.5), true)
  assert.equal(turns.length, 1)
  assert.ok(turns[0][0] < 0)
  assert.ok(turns[0][1] > 0)

  // W zooms in (factor < 1); horizontalArrows: false ignores ArrowLeft.
  assert.equal(stepTripodKeys(handlers, new Set(["KeyW"]), 0.5), true)
  assert.equal(zooms.length, 1)
  assert.ok(zooms[0] < 1)

  assert.equal(stepTripodKeys(handlers, new Set(["ArrowLeft"]), 0.5, { horizontalArrows: false }), false)
})

test("the camera is in the player's hands only while a key is down", () => {
  const page = Object.getOwnPropertyDescriptor(globalThis, "window")
  const target = new EventTarget()
  Object.defineProperty(globalThis, "window", { configurable: true, value: target })
  const press = (type: string, code: string) => target.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { code }))
  let started = 0
  const keys = createCameraKeyTracker({ onStart: () => started++ })
  try {
    assert.equal(keys.held, false)
    press("keydown", "KeyW")
    press("keydown", "KeyD")
    assert.equal(keys.held, true)
    assert.equal(started, 1)
    press("keyup", "KeyW")
    assert.equal(keys.held, true)
    press("keyup", "KeyD")
    assert.equal(keys.held, false)
    press("keydown", "KeyW")
    keys.clear()
    assert.equal(keys.held, false)
  } finally {
    keys.dispose()
    if (page) Object.defineProperty(globalThis, "window", page)
    else Reflect.deleteProperty(globalThis, "window")
  }
})
