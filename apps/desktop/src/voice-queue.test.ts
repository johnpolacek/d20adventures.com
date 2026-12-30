import assert from "node:assert/strict"
import test from "node:test"
import { voiceQueue } from "./voice-queue"

const tick = () => new Promise((r) => setTimeout(r, 0))

test("a new scope drops the last one's queued clips and aborts the one being made", async () => {
  const q = voiceQueue()
  const ran: string[] = []
  let inFlight: AbortSignal | undefined
  let release!: () => void
  const a = q.enter("game|turn-1|bf_emma")
  assert.ok(a)
  q.add(a, async (signal) => {
    inFlight = signal
    ran.push("a1")
    await new Promise<void>((r) => (release = r))
  })
  q.add(a, async () => void ran.push("a2"))
  await tick()
  const b = q.enter("game|turn-2|bf_emma")
  assert.ok(b)
  q.add(b, async () => void ran.push("b1"))
  assert.equal(inFlight?.aborted, true)
  release()
  await q.idle()
  assert.deepEqual(ran, ["a1", "b1"])
})

test("the same scope again keeps its queue, and leaving drops it", async () => {
  const q = voiceQueue()
  const a = q.enter("game|turn-1|bf_emma")
  assert.equal(q.enter("game|turn-1|bf_emma"), a)
  assert.equal(q.enter(null), null)
  assert.equal(a?.aborted, true)
})

test("a clip that fails as it starts does not hold up the next", async () => {
  const queue = voiceQueue()
  const signal = queue.enter("a")!
  const made: string[] = []
  queue.add(signal, () => {
    throw new Error("No voice")
  })
  queue.add(signal, async () => void made.push("second"))
  await queue.idle()
  assert.deepEqual(made, ["second"])
})
