import assert from "node:assert/strict"
import test from "node:test"
import * as THREE from "three"
import kordavosGate from "./sets/realm-of-myr/kordavos-south-gate.json" with { type: "json" }
import type { ResolvedShot } from "./spec/resolve"
import { measureInspectVisibility, pickInspectShot } from "./inspect-view"

function makeCamera(pos: [number, number, number], target: [number, number, number], fov: number, aspect = 16 / 10) {
  const cam = new THREE.PerspectiveCamera(fov, aspect, 0.3, 2400)
  cam.position.set(...pos)
  cam.lookAt(...target)
  cam.updateMatrixWorld()
  cam.updateProjectionMatrix()
  return cam
}

const GATES_HOTSPOTS = [
  new THREE.Vector3(-3.3, 3.0 * 0.72, 10.2), // banner
  new THREE.Vector3(5.0, 2.0 * 0.72, 13.3), // cart
  new THREE.Vector3(-0.9, 1.6 * 0.72, 11.6), // ledger
  new THREE.Vector3(3.9, 1.8 * 0.72, 12.9), // brazier
]

const GATES_SHOTS = Object.fromEntries(
  Object.entries(kordavosGate.shots).map(([id, s]) => [
    id,
    { position: s.position as [number, number, number], target: s.target as [number, number, number], fov: s.fov, label: s.label } satisfies ResolvedShot,
  ])
)

test("pickInspectShot pulls out of Poppen's close-up at The Gates of Kordavos to a view that sees the hotspots", () => {
  // Poppen standing in the gate line facing the gate: turn close-up looks back down the line, leaving all 4 hotspots behind camera.
  const poppenCloseUp = makeCamera([-0.47, 1.1, 13.29], [-1.35, 0.66, 15.52], 45)
  const current = measureInspectVisibility(poppenCloseUp, GATES_HOTSPOTS)
  assert.equal(current.visible, 0)

  const picked = pickInspectShot(GATES_SHOTS, GATES_HOTSPOTS, poppenCloseUp, (fov) => fov, { preferSwitch: true })
  assert.equal(picked, "queue")
})

test("pickInspectShot keeps the current view when it already clearly frames the scene's hotspots", () => {
  const checkpoint = makeCamera(
    GATES_SHOTS.checkpoint.position,
    GATES_SHOTS.checkpoint.target,
    GATES_SHOTS.checkpoint.fov
  )
  // Checkpoint already clearly sees 3 of 4 hotspots; manual camera shouldn't be yanked away for +1 item.
  const picked = pickInspectShot(GATES_SHOTS, GATES_HOTSPOTS, checkpoint, (fov) => fov, { preferSwitch: false })
  assert.equal(picked, null)
})

test("pickInspectShot switches when current view only shows hotspots hidden behind the bottom prompt card", () => {
  const gate = makeCamera(GATES_SHOTS.gate.position, GATES_SHOTS.gate.target, GATES_SHOTS.gate.fov)
  const current = measureInspectVisibility(gate, GATES_HOTSPOTS)
  assert.equal(current.visible, 4)
  assert.equal(current.clear, 0)

  const picked = pickInspectShot(GATES_SHOTS, GATES_HOTSPOTS, gate, (fov) => fov)
  assert.equal(picked, "queue")
})

test("pickInspectShot returns null when there are no points or no shot frames them", () => {
  const cam = makeCamera([0, 2, 10], [0, 1, 0], 45)
  assert.equal(pickInspectShot(GATES_SHOTS, [], cam, (fov) => fov), null)
  assert.equal(pickInspectShot({}, GATES_HOTSPOTS, cam, (fov) => fov), null)
})
