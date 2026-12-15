import assert from "node:assert/strict"
import test from "node:test"
import { buildImpulse, REVERB_PRESETS, reverbSpaceFor } from "./reverb"
import { VoicePool } from "./voice-pool"

test("VoicePool steals lowest-priority, quietest, oldest voice and drops weaker arrivals", () => {
  const pool = new VoicePool({ fx: 2, dice: 1 })
  const evicted: string[] = []

  const step1 = pool.acquire({ bus: "fx", priority: -1, gain: 0.2, now: 1, evict: () => evicted.push("step1") })
  const step2 = pool.acquire({ bus: "fx", priority: -1, gain: 0.1, now: 2, evict: () => evicted.push("step2") })
  assert.ok(step1 && step2)
  assert.equal(pool.count("fx"), 2)

  // Higher-priority strike steals the quietest footstep (step2)
  const strike = pool.acquire({ bus: "fx", priority: 2, gain: 0.28, now: 3, evict: () => evicted.push("strike") })
  assert.ok(strike)
  assert.deepEqual(evicted, ["step2"])
  assert.equal(pool.count("fx"), 2)

  // Releasing an already-evicted handle is a no-op
  step2.release()
  assert.equal(pool.count("fx"), 2)

  // Another high-priority spell steals the remaining footstep (step1)
  const spell = pool.acquire({ bus: "fx", priority: 2, gain: 0.25, now: 4, evict: () => evicted.push("spell") })
  assert.ok(spell)
  assert.deepEqual(evicted, ["step2", "step1"])

  // Now full of priority-2 sounds: a low-priority footstep is dropped
  const dropped = pool.acquire({ bus: "fx", priority: -1, gain: 0.9, now: 5, evict: () => evicted.push("dropped") })
  assert.equal(dropped, null)
  assert.deepEqual(evicted, ["step2", "step1"])

  // Independent bus cap still grants a voice on dice
  const roll = pool.acquire({ bus: "dice", priority: 0, gain: 0.5, now: 6, evict: () => evicted.push("roll") })
  assert.ok(roll)
  assert.equal(pool.count("dice"), 1)

  strike.release()
  spell.release()
  roll.release()
  assert.equal(pool.count("fx"), 0)
  assert.equal(pool.count("dice"), 0)
})

test("reverbSpaceFor maps dungeon, indoor wood, and outdoor ambience beds accurately", () => {
  assert.equal(reverbSpaceFor(["dungeon", "drip"]), "cavern")
  assert.equal(reverbSpaceFor(["dungeon", "wind"]), "cavern")
  assert.equal(reverbSpaceFor(["hearth", "crowd"]), "wood")
  assert.equal(reverbSpaceFor(["hearth", "roof-rain"]), "wood")
  assert.equal(reverbSpaceFor(["hull"]), "wood")
  assert.equal(reverbSpaceFor(["crowd", "birds"]), "open")
  assert.equal(reverbSpaceFor(["night", "wind", "river"]), "open")
  assert.equal(reverbSpaceFor([]), "open")
})

test("buildImpulse generates deterministic, decorrelated, decaying stereo IRs", () => {
  const [l1, r1] = buildImpulse(44100, "cavern")
  const [l2, r2] = buildImpulse(44100, "cavern")
  assert.equal(l1.length, Math.round(44100 * REVERB_PRESETS.cavern.seconds))
  assert.equal(l1.length, r1.length)
  assert.deepEqual(l1, l2)
  assert.deepEqual(r1, r2)

  // Left and right channels are decorrelated and finite
  let diff = 0
  for (let i = 0; i < l1.length; i++) {
    assert.ok(Number.isFinite(l1[i]) && Number.isFinite(r1[i]))
    diff += Math.abs(l1[i] - r1[i])
  }
  assert.ok(diff > 10)

  // Early energy is stronger than tail energy
  const energy = (arr: Float32Array, from: number, to: number) => {
    let s = 0
    for (let i = from; i < to; i++) s += arr[i] * arr[i]
    return s / (to - from)
  }
  const quarter = Math.floor(l1.length / 4)
  assert.ok(energy(l1, 0, quarter) > energy(l1, l1.length - quarter, l1.length) * 10)

  const [wl] = buildImpulse(44100, "wood")
  assert.equal(wl.length, Math.round(44100 * REVERB_PRESETS.wood.seconds))
})

test("muting a preview stops scheduled effects once and leaves the other buses playing", () => {
  const pool = new VoicePool({ fx: 2, dice: 1 })
  const evicted: string[] = []
  for (const bus of ["fx", "dice", "fx"] as const)
    pool.acquire({ bus, priority: 2, gain: 0.15, now: 1, evict: () => evicted.push(bus) })
  pool.stop("fx")
  pool.stop("fx")
  assert.deepEqual(evicted, ["fx", "fx"])
  assert.equal(pool.count("fx"), 0)
  assert.equal(pool.count("dice"), 1)
})
