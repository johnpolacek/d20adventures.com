import assert from "node:assert/strict"
import test from "node:test"
import { storyBeatSchema, storyOutputSchema } from "../../src/story/beats"
import { cleanStory } from "../../src/story/clean"
import { encounterHands } from "../../src/story/scene-state"

test("using an object in front of another hero does not hand it to them or keep it in hand", () => {
  const scene = { cast: [{ id: "a", name: "Ada" }, { id: "b", name: "Ben" }] }
  const by = { step: "reply" as const }
  const action = { kind: "action", who: "a", to: "b", text: "Ada drinks the potion.", object: "potion", useObject: true }
  const beats = cleanStory(storyOutputSchema.parse([action]), scene, by)
  const beat = storyBeatSchema.parse(beats[0])
  assert.ok(beat.kind === "action")
  assert.deepEqual(beat.object, { kind: "potion", use: true })
  const held = encounterHands([{ story: beats }])
  assert.equal(held.get("a")?.object, undefined)
  assert.equal(held.get("b")?.object, undefined)
  const show = cleanStory(storyOutputSchema.parse([{ ...action, to: undefined, useObject: false, text: "Ada shows a potion." }]), scene, by)
  assert.equal(encounterHands([{ story: show }, { story: beats }]).get("a")?.object, undefined)
  const handoff = cleanStory(storyOutputSchema.parse([{ ...action, text: "Ada passes the lute.", object: "lute", useObject: false }]), scene, by)
  assert.equal(encounterHands([{ story: handoff }]).get("b")?.object, "lute")
})
