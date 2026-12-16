import assert from "node:assert/strict"
import test from "node:test"
import { distanceFx } from "./fx"

test("nearby and unplaced cues retain their authored timing and tone", () => {
  const cue = { gain: .4, delay: .03, pan: -.5 }
  for (const distance of [undefined, NaN, 0, 3]) assert.equal(distanceFx(distance, true, cue), cue)
})

test("distance rolls off highs without brightening soft steps or altering the mix", () => {
  const floor = { muffle: 800, gain: .22, priority: -1, pan: .35 }
  let previous = 20000
  let soft = floor.muffle
  for (const d of [4, 9, 18, 32, 100]) {
    const dry = distanceFx(d, false, {})
    const step = distanceFx(d, false, floor)
    assert.ok(dry.muffle! < previous && dry.muffle! > 2000)
    assert.ok(step.muffle! < soft && step.muffle! > 400)
    assert.deepEqual(step, { ...floor, muffle: step.muffle, delay: 0 })
    previous = dry.muffle!
    soft = step.muffle!
  }
})

test("only outdoor impacts add travel time, capped independently of authored delay", () => {
  const fall = { delay: .42, muffle: 650 }
  const indoor = distanceFx(15, false, fall)
  const outdoor = distanceFx(15, true, fall)
  assert.equal(indoor.delay, fall.delay)
  assert.equal(outdoor.muffle, indoor.muffle)
  assert.equal(outdoor.delay, fall.delay + 12 / 343)
  assert.equal(distanceFx(300, true, fall).delay, fall.delay + .065)
})
