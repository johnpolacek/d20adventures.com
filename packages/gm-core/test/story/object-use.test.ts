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
  // Facing or bowing to someone while holding or closing a book does not hand it to them without handObject: true.
  const bow = cleanStory(storyOutputSchema.parse([{ kind: "action", who: "a", to: "b", text: "Ada closes her damp book and bows to Ben.", object: "book", useObject: false }]), scene, by)
  assert.ok(bow[0].kind === "action")
  assert.deepEqual(bow[0].object, { kind: "book" })
  assert.equal(encounterHands([{ story: bow }]).get("b")?.object, undefined)
  // Putting something away (ready: "away") suppresses taking it out as an object on the same beat.
  const stow = cleanStory(storyOutputSchema.parse([{ kind: "action", who: "a", to: "b", text: "Ada closes her book and tucks it away.", object: "book", ready: "away" }]), scene, by)
  assert.ok(stow[0].kind === "action")
  assert.equal(stow[0].object, undefined)
  assert.equal(stow[0].ready, "away")
  const handoff = cleanStory(storyOutputSchema.parse([{ ...action, text: "Ada passes the lute.", object: "lute", useObject: false, handObject: true }]), scene, by)
  assert.equal(encounterHands([{ story: handoff }]).get("b")?.object, "lute")
})
