import assert from "node:assert/strict"
import test from "node:test"
import { oneAtATime } from "./speech-queue"

test("sentences are made one at a time, and those of a skipped paragraph never are", async () => {
  const queue = oneAtATime()
  const started: string[] = []
  const finish = new Map<string, () => void>()
  const say = (text: string, signal?: AbortSignal) => queue(() => (started.push(text), new Promise<string>((done) => finish.set(text, () => done(text)))), signal)
  const skipped = new AbortController()
  const first = say("first", skipped.signal)
  const dropped = [say("second", skipped.signal), say("third", skipped.signal)]
  const wanted = say("wanted")
  assert.deepEqual(started, ["first"])
  skipped.abort()
  for (const each of dropped) await assert.rejects(each)
  finish.get("first")!()
  assert.equal(await first, "first")
  await new Promise((done) => setTimeout(done, 0))
  assert.deepEqual(started, ["first", "wanted"])
  finish.get("wanted")!()
  assert.equal(await wanted, "wanted")
  await assert.rejects(say("late", skipped.signal))
  assert.deepEqual(started, ["first", "wanted"])
})

test("a sentence that fails does not hold up the next", async () => {
  const queue = oneAtATime()
  const failed = queue(() => Promise.reject(new Error("no voice")))
  const after = queue(async () => "after")
  await assert.rejects(failed, /no voice/)
  assert.equal(await after, "after")
})
