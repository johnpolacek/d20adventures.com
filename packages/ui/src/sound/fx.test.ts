import assert from "node:assert/strict"
import test from "node:test"
import { distanceFx, propCue, voiceCue } from "./fx"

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

test("a person's only call is a soft breath just after impact", () => {
  for (const act of ["shriek", "enter", "strike", "idle", "retreat"] as const)
    assert.equal(voiceCue(undefined, act, 1, false), undefined)
  const breath = voiceCue(undefined, "struck", 1, false)!
  assert.equal(breath.takes.length, 3)
  assert.ok(breath.takes.every(url => url.includes("person-hurt")))
  assert.equal(breath.delay, .1)
  assert.ok(voiceCue(undefined, "struck", 1, true)!.gain < breath.gain)
})

test("custom calls keep their pitch, wait for the roar and leave space for narration", () => {
  const cry = voiceCue("owlbear", "shriek", 1.8, true)!
  assert.equal(cry.rate, 1)
  assert.ok(cry.delay > 0 && cry.takes.every(url => url.includes("owlbear-shriek")))
  assert.equal(voiceCue("owlbear", "idle", 1.8, true), undefined)
  assert.ok(voiceCue("owlbear", "idle", 1.8, false)!.gain < cry.gain)
  assert.ok(voiceCue("beast", "struck", 1.8, false)!.takes[0].includes("/hurt-"))
})

test("papers and scroll cases rustle softly and fade with distance", () => {
  for (const kind of ["scroll", "scrollcase", "letter", "map"] as const) {
    const near = propCue(kind, 0)
    assert.ok(near.takes.every(url => url.includes("/cloth-soft-")))
    assert.ok(propCue(kind, 18).gain < near.gain)
    assert.equal(propCue(kind).gain, near.gain)
  }
  assert.ok(propCue("coin").takes.every(url => url.includes("/coins-")))
  assert.equal(propCue("coin", 18).gain, propCue("coin", 0).gain)
})
