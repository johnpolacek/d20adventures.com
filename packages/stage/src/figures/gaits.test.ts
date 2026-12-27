import assert from "node:assert/strict"
import { test } from "node:test"
import { type Gait, gaitRate, gaitShares, gaitsTogether, gaitStep, sameStep, strideStart } from "./gaits"

test("a planted foot keeps to the ground while a walker gathers and loses speed", () => {
  const cases: [Gait, number, number][] = [["walk", 0.66, 1.2], ["walk", 1.2, 1.1], ["sneak", 0.41, 0.5], ["run", 4.34, 2.4]]
  for (const [gait, own, cruise] of cases) {
    const full = gaitRate(gait, own, cruise)
    assert.deepEqual(gaitStep(gait, own, cruise), { rate: full, share: 1 })
    for (let part = 0; part <= 1; part += 0.05) {
      const { rate, share } = gaitStep(gait, own, cruise, cruise * part)
      // The ground the foot covers, as a share of what it does at the pace of the walk.
      assert.ok(Math.abs((rate * share) / full - part) < 1e-9, `${gait} at ${part}`)
    }
    assert.equal(gaitStep(gait, own, cruise, 0).share, 0)
  }
})

test("a walk gives way to a jog about 1.9 metres a second, evenly", () => {
  const have: Gait[] = ["sneak", "walk", "run", "sprint"]
  assert.deepEqual(gaitShares(have, 1.2), { walk: 1 })
  assert.deepEqual(gaitShares(have, 1.6), { walk: 1 })
  assert.deepEqual(gaitShares(have, 2.25), { run: 1 })
  assert.deepEqual(gaitShares(have, 2.4), { run: 1 })
  assert.deepEqual(gaitShares(have, 4.5), { sprint: 1 })
  assert.deepEqual(gaitShares(have, 1.75, "sneak"), { sneak: 1 })
  assert.ok(Math.abs(gaitShares(have, 1.9).run! - 0.5) < 1e-9)
  assert.ok(gaitShares(have, 1.75).run! > 0.1 && gaitShares(have, 1.75).run! < 0.25)
  let was = 0
  for (let v = 1.5; v < 2.3; v += 0.01) {
    const { walk = 0, run = 0 } = gaitShares(have, v)
    assert.ok(Math.abs(walk + run - 1) < 1e-9 && run >= was - 1e-9 && run - was < 0.03)
    was = run
  }
})

test("blended gaits share one step, and one gait alone moves as it did", () => {
  const walk = { gait: "walk" as const, speed: 0.91, seconds: 1.37 }
  const run = { gait: "run" as const, speed: 4.35, seconds: 0.97 }
  for (const going of [0, 0.4, 1.2]) {
    const alone = gaitStep("walk", 0.91, 1.2, going)
    const { cadence, share } = gaitsTogether([{ ...walk, share: 1 }, { ...run, share: 0 }], 1.2, going)
    assert.ok(Math.abs(cadence * walk.seconds - alone.rate) < 1e-9 && Math.abs(share - alone.share) < 1e-9)
  }
  const both = gaitsTogether([{ ...walk, share: 0.4 }, { ...run, share: 0.6 }], 1.75)
  assert.ok(both.cadence < gaitRate("walk", 0.91, 1.75) / 1.37 && both.cadence > gaitRate("run", 4.35, 1.75) / 0.97)
  assert.equal(both.share, 1)
  assert.equal(gaitsTogether([{ ...walk, share: 0.4 }, { ...run, share: 0.6 }], 1.75, 0).share, 0)
})

test("clips that begin on different feet are put in step", () => {
  const clip = (start: number) => Array.from({ length: 12 }, (_, i) => 0.3 * Math.cos(2 * Math.PI * (i / 12 - start)) + 0.02)
  for (const start of [0, 0.25, 0.53, 0.869]) assert.ok(Math.abs(strideStart(clip(start)) - start) < 1e-9)
  assert.equal(strideStart(new Array(12).fill(0)), 0)
  // The left foot is furthest ahead at 0.53 of the one and 0.869 of the other.
  assert.ok(Math.abs(sameStep(0.53, 0.53, 0.869) - 0.869) < 1e-9)
  assert.ok(Math.abs(sameStep(0.9, 0.53, 0.869) - 0.239) < 1e-9)
  assert.ok(Math.abs(sameStep(0.1, 0.869, 0) - 0.231) < 1e-9)
})
