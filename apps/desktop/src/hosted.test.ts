import assert from "node:assert/strict"
import { test } from "node:test"
import { JobAnswers } from "./hosted"

test("an answer that comes before the call that asked for it is found when it is waited on", async () => {
  const answers = new JobAnswers<string>()
  answers.show([{ id: "a", status: "running" }, { id: "b", status: "done", value: "Yes." }])
  assert.deepEqual(await answers.wait("b", 60_000), { value: "Yes.", error: undefined })
  const waiting = answers.wait("a", 60_000)
  answers.show([{ id: "a", status: "failed", error: "The GM is offline." }])
  assert.equal((await waiting).error, "The GM is offline.")
})

test("leaving the turn lets go of who was waiting, and of a question whose id comes after", async () => {
  const answers = new JobAnswers<string>()
  const waiting = answers.wait("a", 60_000)
  answers.stop()
  assert.deepEqual(await waiting, {})
  assert.deepEqual(await answers.wait("late", 60_000), {})
  answers.start()
  assert.deepEqual(await answers.wait("slow", 5), {}, "and one that never comes is given up on")
})
