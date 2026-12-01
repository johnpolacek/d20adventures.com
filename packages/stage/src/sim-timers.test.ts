import assert from "node:assert/strict"
import test from "node:test"
import { SimTimers } from "./sim-timers"

test("SimTimers fires callbacks only after enough tick(dt) time has accumulated", async () => {
  const timers = new SimTimers()
  const fired: string[] = []
  timers.schedule(0.5, () => fired.push("a"))
  const waited = timers.wait(0.8)

  // Pausing (no ticks) or ticking short of 0.5s fires nothing.
  timers.tick(0.25)
  timers.tick(0.2)
  assert.deepEqual(fired, [])

  timers.tick(0.05)
  assert.deepEqual(fired, ["a"])

  timers.tick(0.35)
  assert.equal(await waited, true)
  assert.equal(timers.size, 0)
})

test("SimTimers cancel and clear invoke onCancel once and never fire later", async () => {
  const timers = new SimTimers()
  let fired = 0
  let cancelled = 0

  const h = timers.schedule(
    0.5,
    () => fired++,
    () => cancelled++
  )
  const w = timers.wait(1.0)

  h.cancel()
  h.cancel() // idempotent
  assert.equal(cancelled, 1)

  timers.clear()
  assert.equal(await w, false)

  timers.tick(5)
  assert.equal(fired, 0)
  assert.equal(timers.size, 0)
})

test("SimTimers timer scheduled inside a firing callback waits for subsequent ticks", () => {
  const timers = new SimTimers()
  const log: string[] = []
  timers.schedule(0.2, () => {
    log.push("first")
    timers.schedule(0.2, () => log.push("second"))
  })

  timers.tick(0.5)
  assert.deepEqual(log, ["first"])
  timers.tick(0.19)
  assert.deepEqual(log, ["first"])
  timers.tick(0.01)
  assert.deepEqual(log, ["first", "second"])
})
