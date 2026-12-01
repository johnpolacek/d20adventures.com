import assert from "node:assert/strict"
import test from "node:test"
import { allOrFree } from "./render/painted"

test("allOrFree frees what loaded when a sibling fails, then rejects", async () => {
  const freed: string[] = []
  await assert.rejects(allOrFree([Promise.resolve("map"), Promise.reject(new Error("missing clear"))], (t) => freed.push(t)), /missing clear/)
  assert.deepEqual(freed, ["map"])
})

test("allOrFree resolves every job in order when none fails", async () => {
  const freed: number[] = []
  assert.deepEqual(await allOrFree([Promise.resolve(1), Promise.resolve(2)], (t) => freed.push(t)), [1, 2])
  assert.deepEqual(freed, [])
})
