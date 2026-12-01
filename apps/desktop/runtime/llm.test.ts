import assert from "node:assert/strict"
import test from "node:test"
import { limiter } from "./llm"

test("limiter transfers freed slots without letting a newcomer overtake a queued caller", async () => {
  const limit = limiter(1)
  let running = 0
  let peak = 0
  const order: string[] = []

  let releaseA!: () => void
  const aGate = new Promise<void>((resolve) => {
    releaseA = resolve
  })

  const run = (label: string, gate?: Promise<void>) =>
    limit(async () => {
      running++
      peak = Math.max(peak, running)
      order.push(`start:${label}`)
      if (gate) await gate
      await Promise.resolve()
      order.push(`end:${label}`)
      running--
      return label
    })

  const pA = run("A", aGate)
  const pB = run("B")

  // Schedule C inside the microtask that runs right after A's finally resolves B, before B's body starts.
  let pC!: Promise<string>
  const pAfterA = pA.then(() => {
    pC = run("C")
  })
  releaseA()

  await pAfterA
  const results = await Promise.all([pA, pB, pC])

  assert.deepEqual(results, ["A", "B", "C"])
  assert.equal(peak, 1)
  assert.deepEqual(order, ["start:A", "end:A", "start:B", "end:B", "start:C", "end:C"])
})

test("limiter releases slots after rejections and still caps concurrency", async () => {
  const limit = limiter(2)
  let running = 0
  let peak = 0

  const failing = limit(async () => {
    running++
    peak = Math.max(peak, running)
    await Promise.resolve()
    running--
    throw new Error("boom")
  })
  const ok1 = limit(async () => {
    running++
    peak = Math.max(peak, running)
    await Promise.resolve()
    running--
    return 1
  })
  const ok2 = limit(async () => {
    running++
    peak = Math.max(peak, running)
    await Promise.resolve()
    running--
    return 2
  })

  await assert.rejects(failing, /boom/)
  assert.deepEqual(await Promise.all([ok1, ok2]), [1, 2])
  assert.equal(peak, 2)
})
