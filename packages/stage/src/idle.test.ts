import assert from "node:assert/strict"
import test from "node:test"
import { DEFAULT_IDLE_PACE, idleTiming, isIdleClip } from "./figures/idle"

const circularDistance = (a: number, b: number) => {
  const d = Math.abs(a - b) % 1
  return Math.min(d, 1 - d)
}

test("isIdleClip matches idle clip variants without matching unrelated names", () => {
  assert.equal(isIdleClip("Idle"), true)
  assert.equal(isIdleClip("Idle Heavy"), true)
  assert.equal(isIdleClip("Sword Idle"), true)
  assert.equal(isIdleClip("Staff Idle"), true)
  assert.equal(isIdleClip("Idle_Loop"), true)
  assert.equal(isIdleClip("Walk"), false)
  assert.equal(isIdleClip("Swing"), false)
  assert.equal(isIdleClip("Sidle"), false)
  assert.equal(isIdleClip(undefined), false)
})

test("idleTiming slows idle playback below full speed and honors explicit basePace", () => {
  const solo = idleTiming("thalbern", { index: 0, count: 1, duration: 2.5 })
  assert.equal(solo.pace, DEFAULT_IDLE_PACE)
  assert.ok(solo.pace > 0.3 && solo.pace < 0.7, `expected calm idle pace, got ${solo.pace}`)
  assert.equal(solo.phase, 0)
  assert.equal(solo.time, 0)

  const custom = idleTiming("owlbear", { index: 0, count: 1, basePace: 0.35, duration: 1.37 })
  assert.equal(custom.pace, 0.35)
})

test("idleTiming desynchronizes cast members in both phase and tempo", () => {
  const cast = ["thalbern", "lyra", "garlan", "branka"]
  const sceneSeed = cast.join(",")
  const duration = 2.5
  const timings = cast.map((id, index) => idleTiming(id, { index, count: cast.length, duration, sceneSeed }))

  for (const t of timings) {
    assert.ok(t.phase >= 0 && t.phase < 1)
    assert.ok(t.time >= 0 && t.time < duration)
    assert.ok(t.pace >= DEFAULT_IDLE_PACE * 0.88 - 1e-9 && t.pace <= DEFAULT_IDLE_PACE * 1.12 + 1e-9)
  }

  // No two characters start near the same point in the breathing loop or share an identical cadence.
  for (let i = 0; i < timings.length; i++) {
    for (let j = i + 1; j < timings.length; j++) {
      assert.ok(
        circularDistance(timings[i].phase, timings[j].phase) > 0.14,
        `characters ${i} and ${j} started too close in phase (${timings[i].phase} vs ${timings[j].phase})`
      )
      assert.ok(
        Math.abs(timings[i].pace - timings[j].pace) > 0.005,
        `characters ${i} and ${j} share the same breathing tempo (${timings[i].pace} vs ${timings[j].pace})`
      )
    }
  }
})

test("idleTiming without a cast count still separates independent cards by id", () => {
  const a = idleTiming("Thalbern:asset-library/characters/thalbern-hi3d", { duration: 2.5 })
  const b = idleTiming("Lyra:asset-library/characters/thalbern-hi3d", { duration: 2.5 })
  assert.notEqual(a.phase, b.phase)
  assert.notEqual(a.pace, b.pace)
  assert.equal(
    a.time,
    idleTiming("Thalbern:asset-library/characters/thalbern-hi3d", { duration: 2.5 }).time,
    "timing should be deterministic"
  )
})
