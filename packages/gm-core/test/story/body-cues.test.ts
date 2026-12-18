import assert from "node:assert/strict"
import test from "node:test"
import { authoredStory } from "../../src/story/authored"
import { storyOutputSchema, storySchema } from "../../src/story/beats"
import { cleanStory } from "../../src/story/clean"

const scene = { cast: [{ id: "a", name: "Ada" }, { id: "b", name: "Ben" }] }
const by = { step: "intro" as const }

test("authored and generated body cues survive cleaning and saved story validation", () => {
  const raw = authoredStory("{actor: a, posture: kneel, gesture: examine, private: true} Ada examines the tracks.\n\n{speaker: b, to: a, gesture: point} There!")
  const beats = cleanStory(raw, scene, by)
  assert.deepEqual(storySchema.parse(beats), [
    { kind: "action", actor: "a", text: "Ada examines the tracks.", by, private: true, posture: "kneel", gesture: "examine" },
    { kind: "line", speaker: "b", to: "a", text: "There!", by, gesture: "point" },
  ])
  assert.deepEqual(cleanStory(storyOutputSchema.parse(JSON.parse(JSON.stringify(raw))), scene, by), beats)
})

test("unknown directions drop independently, and plain prose never directs the rig", () => {
  const output = storyOutputSchema.parse([
    { kind: "line", who: "a", text: "Nod.", gesture: "bogus", posture: "wary" },
    { kind: "action", who: "b", text: "Ben nods.", posture: "invalid" },
  ])
  assert.deepEqual(cleanStory(output, scene, by), [
    { kind: "line", by, speaker: "a", text: "Nod.", posture: "wary" },
    { kind: "action", by, actor: "b", text: "Ben nods." },
  ])
})
