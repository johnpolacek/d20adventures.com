import assert from "node:assert/strict"
import { test } from "node:test"
import { isOpen, nextJob, pace, playtestBudget } from "./gate.mjs"

const now = new Date(2027, 0, 5, 1)
// The week is 60% gone, and 63% gone at 6am.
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

test("spends up to the even pace for 6am", () => {
  assert.equal(pace(limit(0.35), now).state, "go")
  assert.equal(pace(limit(0.61), now).state, "go")
  assert.equal(pace(limit(0.63), now).state, "on-pace")
  assert.equal(pace(limit(0.8), now).state, "on-pace")
  assert.equal(pace(limit(0.35, 0.1, { isUsingOverage: true }), now).state, "on-pace")
})

test("goes by the real week: 20 hours left at 6am is 88%", () => {
  const resetsAt = new Date(2027, 0, 2, 2).getTime() / 1000
  const at = (date, week) => pace({ unifiedWindows: { seven_day: { utilization: week, resetsAt }, five_hour: { utilization: 0.1 } } }, date)
  const stopped = at(new Date(2027, 0, 1, 1, 58), 0.83)
  assert.equal(stopped.state, "go")
  assert.equal(stopped.target, 0.881)
  assert.equal(stopped.spare, 0.051)
  // The reset comes before 6am, so all but John's share may go.
  assert.equal(at(new Date(2027, 0, 2, 0, 0), 0.83).target, 0.95)
  assert.equal(at(new Date(2027, 0, 2, 0, 0), 0.95).state, "on-pace")
})

test("starts a new week with little to spend", () => {
  const resetsAt = new Date(2027, 0, 9, 2).getTime() / 1000
  const fresh = pace({ unifiedWindows: { seven_day: { utilization: 0, resetsAt }, five_hour: { utilization: 0 } } }, new Date(2027, 0, 2, 2, 5))
  assert.equal(fresh.target, 0.024)
})

test("sizes a playtest by what is spare", () => {
  assert.equal(playtestBudget(0.01), 1_000_000)
  assert.equal(playtestBudget(0.051), 2_550_000)
  assert.equal(playtestBudget(0.12), 3_000_000)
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
