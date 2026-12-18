import assert from "node:assert/strict"
import test from "node:test"
import { Group } from "three"
import { Face, blinkAt } from "./face"

test("idle blinks vary across actors and stop on a fallen figure", () => {
  const samples = (seed: number) => Array.from({ length: 600 }, (_, i) => blinkAt(i / 60, seed))
  assert.notDeepEqual(samples(1), samples(2))
  assert.ok(samples(1).includes(1))
  assert.ok(samples(1).every(x => x >= 0 && x <= 1))
  const face = new Face(new Group(), "actor", { mouth: [0, 0, 24], eyes: [0, 60, 60, 15, 5] })
  face.update(0.1, { yaw: 0.6, pitch: -0.2 }, { open: 0.7, round: 0.35 }, 1, true)
  assert.ok(face.gaze.x > 0 && face.gaze.y > 0)
  assert.equal(face.pose.x, 0.7)
  face.update(1, null, undefined, 0, false)
  assert.ok(face.pose.length() === 0 && face.gaze.length() < 0.001)
})
