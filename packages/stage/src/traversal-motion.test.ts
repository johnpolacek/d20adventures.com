import assert from "node:assert/strict"
import { test } from "node:test"
import {
  bendAt,
  BRISK_PACE,
  cornerSpeed,
  isAirborneOrSwimTraversal,
  isLowTraversal,
  legPath,
  type Lean,
  locomotionLean,
  MOST_BANK,
  MOST_PITCH,
  partyFollow,
  PULL_UP,
  SET_OFF,
  stridePlan,
  swingToward,
  travelPace,
  traversalElevation,
  traversalSpeedMultiplier,
  turnHold,
  turnToward,
  UPRIGHT,
  WALK_PACE,
  wrapAngle,
} from "./traversal-motion"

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

const near = (a: number, b: number, by = 1e-6) => assert.ok(Math.abs(a - b) <= by, `${a} should be ${b}`)

test("a walk gathers speed, pulls up and ends exactly where it was going, hardly later than before", () => {
  for (const cruise of [0.4, 1.1, 2.4, 4.5])
    for (const dist of [0.03, 0.3, 1, 6]) {
      const plan = stridePlan(dist, cruise)
      near(plan.at(0).speed, 0)
      near(plan.at(plan.seconds).dist, dist)
      near(plan.at(plan.seconds - 1e-9).dist, dist)
      near(plan.leave, 0)
      assert.ok(plan.seconds - dist / cruise <= (SET_OFF + PULL_UP) / 2 + 1e-6, `${dist} m at ${cruise} takes ${plan.seconds} s`)
      let was = 0
      for (let t = 0; t <= plan.seconds; t += 1 / 60) {
        const { dist: d, speed } = plan.at(t)
        assert.ok(d >= was - 1e-9 && speed <= cruise + 1e-9)
        was = d
      }
    }
})

test("a leg carries on at the speed of the one before, whatever room it has", () => {
  const through = stridePlan(2, 1.2, 1.2, 1.2)
  near(through.seconds, 2 / 1.2)
  near(through.at(0.7).speed, 1.2)
  // Too short to stop gently in, too short to reach the speed asked for, and faster coming in than its own pace.
  for (const [dist, cruise, enter, leave] of [[0.1, 2.4, 2.4, 0], [0.05, 2.4, 0, 2.4], [0.02, 0.8, 1.2, 0.8], [2, 0.8, 1.2, 0]]) {
    const plan = stridePlan(dist, cruise, enter, leave)
    near(plan.at(0).speed, enter)
    near(plan.at(plan.seconds).dist, dist)
    assert.ok(plan.seconds > 0 && plan.leave <= Math.max(leave, enter) + 1e-9)
  }
  assert.equal(stridePlan(0, 1.2).seconds, 0)
})

test("a corner is rounded where there is room, and kept where there is none", () => {
  const from = { x: 0, z: 0 }
  const corner = { x: 3, z: 0 }
  const next = { x: 3, z: 3 }
  const r = bendAt(from, corner, next)
  assert.ok(r > 0.2 && r <= 0.45)
  assert.equal(bendAt(from, corner, { x: 6, z: 0.05 }), 0, "a way that is nearly straight has no corner")
  assert.equal(bendAt(from, corner, { x: 0, z: 0.1 }), 0, "doubling back is a turn, not a bend")
  assert.equal(bendAt(from, corner, next, () => false), 0, "a wall on the inside keeps the corner")
  assert.ok(bendAt(from, corner, next, (p) => Math.hypot(p.x - corner.x, p.z - corner.z) < 0.09) < r)
  const start = { x: corner.x - r, z: 0 }
  const way = legPath(start, next, corner)
  assert.deepEqual([way.at(0).x, way.at(0).z], [start.x, start.z])
  assert.deepEqual([way.at(way.length).x, way.at(way.length).z], [next.x, next.z])
  near(way.at(0).heading!, Math.PI / 2)
  near(way.at(way.length).heading!, 0)
  assert.ok(way.length < r + 3)
  // Even steps along it, each turned a little from the last.
  let was = way.at(0)
  for (let d = 0.02; d <= way.length; d += 0.02) {
    const p = way.at(d)
    near(Math.hypot(p.x - was.x, p.z - was.z), 0.02, 0.001)
    assert.ok(Math.abs(wrapAngle(p.heading! - was.heading!)) < 0.2)
    was = p
  }
})

test("someone turns by the shorter way round, with weight, and never swings past", () => {
  near(wrapAngle(turnToward(3, -3, 0.05) - 3), wrapAngle(-6) * (1 - Math.exp(-0.7)))
  for (const fps of [20, 60, 144]) {
    let at = { yaw: 0, spin: 0 }
    let fastest = 0
    let was = 0
    for (let t = 0; t < 1.2; t += 1 / fps) {
      at = swingToward(at, 3, 1 / fps)
      fastest = Math.max(fastest, at.spin)
      assert.ok(at.yaw >= was - 1e-6 && at.yaw <= 3 + 1e-3, `${at.yaw} at ${fps} fps`)
      was = at.yaw
    }
    near(at.yaw, 3, 0.03)
    assert.ok(fastest <= 7.6)
  }
  assert.equal(turnHold(0.5), 0)
  assert.equal(turnHold(Math.PI / 2), 0, "a quarter turn is stepped into")
  assert.ok(turnHold(2) > 0 && turnHold(2) < turnHold(2.3))
  near(turnHold(Math.PI), 0.18)
  near(turnHold(-Math.PI), 0.18)
  assert.equal(cornerSpeed(0.6), 1)
  assert.ok(cornerSpeed(Math.PI / 2) > 0.8 && cornerSpeed(Math.PI) < 0.35)
})

test("a party sets off one behind another, the same way every time", () => {
  const ids = ["thalbern", "lyra", "poppen", "branka"]
  const follows = partyFollow(ids)
  assert.deepEqual(follows, partyFollow(ids))
  assert.deepEqual(follows[0], { delay: 0, tempo: 1 })
  for (const [i, f] of follows.entries()) {
    if (!i) continue
    assert.ok(f.delay >= 0.18 && f.delay <= 0.45 && f.delay > follows[i - 1].delay)
    assert.ok(f.tempo >= 0.95 && f.tempo <= 1.05)
  }
})

test("someone given no speed walks a few steps and strides a longer way, with no jump between", () => {
  for (const d of [0, 0.5, 1.6]) assert.equal(travelPace(d), WALK_PACE)
  for (const d of [2.8, 6, 40]) assert.equal(travelPace(d), BRISK_PACE)
  near(travelPace(2.2), (WALK_PACE + BRISK_PACE) / 2)
  for (let d = 0; d < 4; d += 0.01) assert.ok(travelPace(d + 0.01) >= travelPace(d) && travelPace(d + 0.01) - travelPace(d) < 0.01)
})

test("a full walk is under way sooner than it was", () => {
  assert.equal(SET_OFF, 0.22)
  assert.equal(PULL_UP, 0.28)
  const plan = stridePlan(4, BRISK_PACE)
  near(plan.at(SET_OFF).speed, BRISK_PACE)
  near(plan.seconds, 4 / BRISK_PACE + (SET_OFF + PULL_UP) / 2)
})

test("a body leans ahead as it goes and into its turns, within bounds, and stands straight at rest", () => {
  const run = (from: Lean, how: { going: number; spin: number }, seconds: number, fps = 60) => {
    let at = from
    for (let i = 0; i < Math.round(seconds * fps); i++) {
      at = locomotionLean(at, how, 1 / fps)
      assert.ok(at.pitch >= 0 && at.pitch <= MOST_PITCH && Math.abs(at.roll) <= MOST_BANK)
    }
    return at
  }
  const walk = run(UPRIGHT, { going: WALK_PACE, spin: 0 }, 1)
  const stride = run(UPRIGHT, { going: BRISK_PACE, spin: 0 }, 1)
  assert.ok(walk.pitch > 0 && stride.pitch > walk.pitch)
  assert.equal(stride.roll, 0)
  // Turning left (the heading grows) tips them left, which is a roll below nought.
  const left = run(stride, { going: BRISK_PACE, spin: 1.5 }, 1)
  const right = run(stride, { going: BRISK_PACE, spin: -1.5 }, 1)
  assert.ok(left.roll < 0)
  near(right.roll, -left.roll)
  assert.equal(run(UPRIGHT, { going: 0, spin: 7 }, 1).roll, 0, "turning where they stand is no bank")
  // Beyond any speed and turn in the game.
  const wild = run(UPRIGHT, { going: 20, spin: -50 }, 2)
  near(wild.pitch, MOST_PITCH)
  near(wild.roll, MOST_BANK)
  // Setting off leans further than the speed alone does.
  let off: Lean = UPRIGHT
  for (let i = 1; i <= 13; i++) off = locomotionLean(off, { going: (BRISK_PACE * i) / 13, spin: 0 }, SET_OFF / 13)
  assert.ok(off.pitch > stride.pitch)
  // It eases out over a few frames, never jumps, and leaves nothing behind.
  const next = locomotionLean(wild, { going: 0, spin: 0 }, 1 / 60)
  assert.ok(next.pitch > 0 && next.pitch < wild.pitch && next.roll > 0)
  for (const fps of [20, 60, 144]) assert.deepEqual(run(wild, { going: 0, spin: 0 }, 1, fps), UPRIGHT)
  assert.deepEqual(locomotionLean(wild, { going: 0, spin: 0 }, 0), wild)
  // The same at any frame rate, once the speed is steady.
  near(run(stride, { going: BRISK_PACE, spin: 2 }, 0.25, 20).roll, run(stride, { going: BRISK_PACE, spin: 2 }, 0.25, 120).roll)
})
