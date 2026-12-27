import assert from "node:assert/strict"
import { test } from "node:test"
import { reopenNpcs, spotlightActor } from "@d20/gm-core/sheet/encounter-mode"
import { continueKeyOf, watchPaused } from "./continue-key"

const who = (id: string, type: "pc" | "npc", done: boolean) => ({ id, type, initiative: type === "pc" ? 10 : 0, isComplete: done, hasReplied: done })

test("an NPC who answers a second hero in the same round is a new step, and a failed one is not", () => {
  const first = { _id: "t1", mode: "exploration" as const, characters: [who("thalbern", "pc", true), who("lyra", "pc", false), who("reinhard", "npc", false)] }
  assert.equal(spotlightActor(first)?.id, "reinhard")
  const answered = [who("thalbern", "pc", true), who("lyra", "pc", true), who("reinhard", "npc", true)]
  const second = { ...first, characters: reopenNpcs(answered) }
  assert.equal(spotlightActor(second)?.id, "reinhard")
  assert.notEqual(continueKeyOf(first, "reinhard"), continueKeyOf(second, "reinhard"))
  assert.equal(continueKeyOf(second, "reinhard"), continueKeyOf(structuredClone(second), "reinhard"))
  const ai = (turn: typeof first) => ({ ...turn, characters: turn.characters.map((c) => (c.type === "pc" ? { ...c, controlledBy: "ai" as const } : c)) })
  assert.notEqual(continueKeyOf(ai(first), "reinhard"), continueKeyOf(ai(second), "reinhard"))
  assert.equal(continueKeyOf(second, "reinhard").split(":")[0], "t1")
})

test("an all-AI game asks after ten rounds, and again ten after that", () => {
  const mark = { adventureId: "a", order: 3 }
  assert.equal(watchPaused(mark, "a", 12, 10), false)
  assert.equal(watchPaused(mark, "a", 13, 10), true)
  assert.equal(watchPaused({ ...mark, order: 13 }, "a", 13, 10), false)
  assert.equal(watchPaused(mark, "b", 40, 10), false)
  assert.equal(watchPaused(mark, "a", 40, undefined), false)
})
