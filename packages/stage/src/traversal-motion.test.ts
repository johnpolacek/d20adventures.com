import assert from "node:assert/strict"
import { test } from "node:test"
import { isAirborneOrSwimTraversal, isLowTraversal, traversalElevation, traversalSpeedMultiplier } from "./traversal-motion"

test("traversalElevation arcs cleanly over a window sill and lands at exact start/end elevations", () => {
  const sillY = 1.05
  const start = traversalElevation({ sy: 0.3, ey: 0.3, t: 0, height: 1.7, traversal: { method: "climb", animation: "climb", peakY: sillY } })
  const mid = traversalElevation({ sy: 0.3, ey: 0.3, t: 0.5, height: 1.7, traversal: { method: "climb", animation: "climb", peakY: sillY } })
  const end = traversalElevation({ sy: 0.3, ey: 0.3, t: 1, height: 1.7, traversal: { method: "climb", animation: "climb", peakY: sillY } })
  assert.equal(start, 0.3)
  assert.equal(end, 0.3)
  assert.ok(mid >= sillY - 1e-6, `midpoint ${mid} should clear window sill ${sillY}`)
})

test("traversalElevation climbs vertical ladders linearly without overshoot", () => {
  const q1 = traversalElevation({ sy: 0, ey: 3.6, t: 0.25, height: 1.7, traversal: { method: "climb", animation: "climb" } })
  const q2 = traversalElevation({ sy: 0, ey: 3.6, t: 0.5, height: 1.7, traversal: { method: "climb", animation: "climb" } })
  const q3 = traversalElevation({ sy: 0, ey: 3.6, t: 0.75, height: 1.7, traversal: { method: "climb", animation: "climb" } })
  assert.ok(Math.abs(q1 - 0.9) < 1e-6)
  assert.ok(Math.abs(q2 - 1.8) < 1e-6)
  assert.ok(Math.abs(q3 - 2.7) < 1e-6)
})

test("traversalElevation accelerates drops downward and immerses swimmers below waterline", () => {
  const dropHalf = traversalElevation({ sy: 5.4, ey: 0, t: 0.5, height: 1.7, traversal: { method: "drop", animation: "drop" } })
  assert.ok(dropHalf > 2.7, "gravity drop at t=0.5 should still be above linear midpoint")
  assert.equal(traversalElevation({ sy: 5.4, ey: 0, t: 1, height: 1.7, traversal: { method: "drop", animation: "drop" } }), 0)

  const swimMid = traversalElevation({ sy: 0.2, ey: 0.2, t: 0.5, height: 1.7, traversal: { method: "swim", animation: "swim" }, waterY: 0 })
  assert.ok(swimMid < -0.5, `swimmer at midpoint (${swimMid}) should immerse to chest depth`)
  assert.equal(traversalElevation({ sy: 0.2, ey: 0.2, t: 1, height: 1.7, traversal: { method: "swim", animation: "swim" }, waterY: 0 }), 0.2)
})

test("traversal posture and speed helpers identify crawl/squeeze, flight, and pacing", () => {
  assert.equal(isLowTraversal({ method: "crawl" }), true)
  assert.equal(isLowTraversal({ method: "squeeze" }), true)
  assert.equal(isLowTraversal({ method: "climb" }), false)
  assert.equal(isAirborneOrSwimTraversal({ method: "fly" }), true)
  assert.equal(isAirborneOrSwimTraversal({ method: "swim" }), true)
  assert.equal(isAirborneOrSwimTraversal({ method: "walk" }), false)
  assert.ok(traversalSpeedMultiplier({ method: "crawl" }) < 1)
  assert.ok(traversalSpeedMultiplier({ method: "drop" }) > 1)
})
