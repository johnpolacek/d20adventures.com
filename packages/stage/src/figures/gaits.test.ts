import assert from "node:assert/strict"
import { test } from "node:test"
import { type Gait, gaitRate, gaitStep } from "./gaits"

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
