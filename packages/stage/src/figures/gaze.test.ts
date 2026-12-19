import assert from "node:assert/strict"
import { test } from "node:test"
import * as THREE from "three"
import { computeGazeAngles, createGazeRig, eyeHeight } from "./gaze"

const DEG = Math.PI / 180

test("computeGazeAngles pitches down for a tall hero looking at a halfling and up in reverse", () => {
  const thalbernEye = eyeHeight({ height: 1.82 })
  const poppenEye = eyeHeight({ height: 1.06 })
  const bearing = Math.atan2(0.17 - 1.01, 17.61 - 16.93)

  const down = computeGazeAngles({ x: 1.01, y: thalbernEye, z: 16.93, yaw: bearing }, { x: 0.17, y: poppenEye, z: 17.61 })
  assert.ok(Math.abs(down.yaw) < 1e-6, "facing target directly yields zero relative yaw")
  assert.ok(down.pitch > 15 * DEG && down.pitch <= 26 * DEG + 1e-6, `expected downward pitch clamped <=26deg, got ${(down.pitch / DEG).toFixed(1)}deg`)

  const up = computeGazeAngles({ x: 0.17, y: poppenEye, z: 17.61, yaw: bearing + Math.PI }, { x: 1.01, y: thalbernEye, z: 16.93 })
  assert.ok(up.pitch < -15 * DEG && up.pitch >= -22 * DEG - 1e-6, `expected upward pitch clamped >=-22deg, got ${(up.pitch / DEG).toFixed(1)}deg`)
})

test("computeGazeAngles respects standing vs seated yaw limits and fades targets behind the figure", () => {
  // Target 60 degrees to the figure's left (+x, +z) when facing +z (yaw = 0).
  const target = { x: Math.sin(60 * DEG) * 2, y: 1.6, z: Math.cos(60 * DEG) * 2 }
  const standing = computeGazeAngles({ x: 0, y: 1.6, z: 0, yaw: 0 }, target, { seated: false })
  const seated = computeGazeAngles({ x: 0, y: 1.6, z: 0, yaw: 0 }, target, { seated: true })
  assert.ok(Math.abs(standing.yaw - 45 * DEG) < 1e-6, "standing clamps at 45 deg")
  assert.ok(Math.abs(seated.yaw - 60 * DEG) < 1e-6, "seated allows up to 68 deg")

  // Target directly behind (-z) returns neutral gaze instead of twisting backward.
  const behind = computeGazeAngles({ x: 0, y: 1.6, z: 0, yaw: 0 }, { x: 0, y: 1.6, z: -2 })
  assert.equal(behind.yaw, 0)
  assert.equal(behind.pitch, 0)
})

test("GazeRig layers Mixamo/rig.py head/neck/chest rotation without accumulating drift on static bones", () => {
  const root = new THREE.Group()
  const spine = new THREE.Bone()
  spine.name = "mixamorig:Spine2"
  const neck = new THREE.Bone()
  neck.name = "mixamorig:Neck"
  const head = new THREE.Bone()
  head.name = "mixamorig:Head"
  // Give a non-identity bind rotation to verify conjugation into bone-local space.
  spine.quaternion.setFromAxisAngle(new THREE.Vector3(0, 0, 1), 12 * DEG)
  root.add(spine)
  spine.add(neck)
  neck.add(head)

  const rig = createGazeRig(root, false)
  assert.ok(rig, "expected GazeRig for standard Mixamo torso/neck/head hierarchy")

  const initialHeadQ = head.quaternion.clone()
  const target = { yaw: 30 * DEG, pitch: 12 * DEG }

  // Apply repeatedly with motion=false (static pose): before()+after() must never drift.
  rig.before()
  rig.after(0.016, false, target, 1)
  const afterFirst = head.quaternion.clone()
  assert.ok(afterFirst.angleTo(initialHeadQ) > 5 * DEG, "head rotated toward target")

  for (let i = 0; i < 10; i++) {
    rig.before()
    rig.after(0.016, false, target, 1)
  }
  assert.ok(head.quaternion.angleTo(afterFirst) < 1e-5, "repeated static updates must not accumulate rotation")

  // Clearing target relaxes back to exact initial bind quaternion when snapped.
  rig.before()
  rig.after(0.016, false, null, 1)
  assert.ok(head.quaternion.angleTo(initialHeadQ) < 1e-5, "clearing gaze restores exact bind pose")
})

test("GazeRig paired with a snapshot/restore pass on a constant mixer track never accumulates head spin", () => {
  const root = new THREE.Group()
  const spine = new THREE.Bone()
  spine.name = "Spine2"
  const neck = new THREE.Bone()
  neck.name = "Neck"
  const head = new THREE.Bone()
  head.name = "Head"
  root.add(spine)
  spine.add(neck)
  neck.add(head)

  const gaze = createGazeRig(root, false)
  assert.ok(gaze)

  // Constant-keyframe clip (like Bow Idle's Head track): Three's mixer skips writing after frame 1.
  const clipQ = new THREE.Quaternion(-0.0938, 0.126, -0.0187, 0.9874).normalize()
  const clip = new THREE.AnimationClip("Bow Idle", 2.5, [
    new THREE.QuaternionKeyframeTrack("Head.quaternion", [0, 2.5], [...clipQ.toArray(), ...clipQ.toArray()]),
  ])
  const mixer = new THREE.AnimationMixer(root)
  mixer.clipAction(clip).play()

  // Simulate looking up at a tall owlbear while an armed pass snapshots/restores Head each frame.
  const target = { yaw: 0, pitch: -20 * DEG }
  let armedSnapshot: THREE.Quaternion | null = null
  let expectedAfterFirst: THREE.Quaternion | null = null

  for (let frame = 0; frame < 60; frame++) {
    // LIFO unwind: gaze before armed.
    gaze.before()
    if (armedSnapshot) head.quaternion.copy(armedSnapshot)
    mixer.update(1 / 30)
    armedSnapshot = head.quaternion.clone()
    gaze.after(1 / 30, false, target, 1)
    if (frame === 0) expectedAfterFirst = head.quaternion.clone()
    assert.ok(
      head.quaternion.angleTo(expectedAfterFirst!) < 1e-4,
      `frame ${frame}: head drifted by ${(head.quaternion.angleTo(expectedAfterFirst!) / DEG).toFixed(2)}deg`
    )
  }
})
