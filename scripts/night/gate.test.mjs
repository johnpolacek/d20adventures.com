import assert from "node:assert/strict"
import { test } from "node:test"
import { isOpen, nextJob, pace } from "./gate.mjs"

const now = new Date(2027, 0, 5, 1)
// The week is 60% gone.
const limit = (week, five = 0.1, more = {}) => ({
  unifiedWindows: { seven_day: { utilization: week, resetsAt: (now.getTime() + 0.4 * 7 * 86400_000) / 1000 }, five_hour: { utilization: five } },
  ...more,
})

test("opens at midnight and closes at six", () => {
  assert.equal(isOpen(new Date(2027, 0, 5, 23, 59)), false)
  assert.equal(isOpen(new Date(2027, 0, 5, 0, 0)), true)
  assert.equal(isOpen(new Date(2027, 0, 5, 5, 59)), true)
  assert.equal(isOpen(new Date(2027, 0, 5, 6, 0)), false)
})

test("starts only when the week is behind pace", () => {
  assert.equal(pace(limit(0.35), now).state, "go")
  assert.equal(pace(limit(0.58), now).state, "on-pace")
  assert.equal(pace(limit(0.8), now).state, "on-pace")
  assert.equal(pace(limit(0.35, 0.1, { isUsingOverage: true }), now).state, "on-pace")
})

test("waits for the five-hour window, and refuses to guess at usage", () => {
  assert.equal(pace(limit(0.35, 0.8), now).state, "wait")
  assert.throws(() => pace(undefined, now))
})

test("takes turns, and hunts bugs only in new commits", () => {
  assert.equal(nextJob({}, "a").job, "bug-hunter")
  assert.equal(nextJob({ reviewed: "a" }, "a").job, "playtester")
  assert.equal(nextJob({ reviewed: "a", last: { playtester: 5 } }, "a").job, "rules-auditor")
  assert.deepEqual(nextJob({ reviewed: "a", playtests: 4, last: { "rules-auditor": 5 } }, "a"), { job: "playtester", adventure: "welcome-to-kordavos", persona: "staller" })
})
