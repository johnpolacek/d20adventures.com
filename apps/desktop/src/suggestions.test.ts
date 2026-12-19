import assert from "node:assert/strict"
import test from "node:test"
import { GM_USAGE_LIMIT } from "../runtime/usage-limit.mjs"
import { requestSuggestions } from "./suggestions"

test("a usage limit on either attempt stops suggestions until the player retries", async () => {
  for (const firstEmpty of [false, true]) {
    let calls = 0
    const result = await requestSuggestions(async () => {
      calls++
      if (firstEmpty && calls === 1) return []
      throw new Error(GM_USAGE_LIMIT)
    })
    assert.deepEqual(result, { limit: GM_USAGE_LIMIT })
    assert.equal(calls, firstEmpty ? 2 : 1)
  }
})

test("ordinary failures get one retry and never claim the player is out of usage", async () => {
  const list = [{ label: "Listen", text: "Thalbern listens." }]
  let calls = 0
  const ask = async () => {
    if (++calls === 2) return list
    throw new Error("Check its sign-in or usage limit, then retry.")
  }
  assert.deepEqual(await requestSuggestions(ask), list)
  assert.deepEqual(await requestSuggestions(ask), {})
  assert.equal(calls, 4)
})
