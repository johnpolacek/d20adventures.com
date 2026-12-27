import assert from "node:assert/strict"
import { test } from "node:test"
import { reopenNpcs, spotlightActor } from "@d20/gm-core/sheet/encounter-mode"
import { continueKeyOf } from "./continue-key"

const who = (id: string, type: "pc" | "npc", done: boolean) => ({ id, type, initiative: type === "pc" ? 10 : 0, isComplete: done, hasReplied: done })

test("an NPC who answers a second hero in the same round is a new step, and a failed one is not", () => {
  const first = { _id: "t1", mode: "exploration" as const, characters: [who("thalbern", "pc", true), who("lyra", "pc", false), who("reinhard", "npc", false)] }
  assert.equal(spotlightActor(first)?.id, "reinhard")
  const answered = [who("thalbern", "pc", true), who("lyra", "pc", true), who("reinhard", "npc", true)]
  const second = { ...first, characters: reopenNpcs(answered) }
  assert.equal(spotlightActor(second)?.id, "reinhard")
  assert.notEqual(continueKeyOf(first, "reinhard"), continueKeyOf(second, "reinhard"))
  assert.equal(continueKeyOf(second, "reinhard"), continueKeyOf(structuredClone(second), "reinhard"))
  assert.equal(continueKeyOf(second, "reinhard").split(":")[0], "t1")
})
