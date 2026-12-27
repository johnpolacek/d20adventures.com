import assert from "node:assert/strict"
import { test } from "node:test"
import { LONG_REST_SECONDS, SHORT_REST_SECONDS } from "@d20/gm-core/sheet/time"
import type { StoryBeat } from "@d20/gm-core/story/beats"
import { toldClock, toldRests } from "@d20/gm-core/story/rests"

const by = { step: "reply", character: "lyra" } as const
const told = (text: string): { beats: StoryBeat[] } => ({ beats: [{ kind: "narration", by, text }] })
const rest = (character: string, name: string): { beats: StoryBeat[] } => ({ beats: [{ kind: "feature", by, character, name, text: `${character} rests.` }] })

test("a party's rest is one rest, told over a paragraph for each hero", () => {
  const story = [told("They bank the fire."), rest("lyra", "Long Rest"), rest("thalbern", "Long Rest"), told("Morning.")]
  assert.deepEqual(toldRests(story), [{ kind: "long", from: 1, to: 2, heroes: ["lyra", "thalbern"] }])
})

test("a hero who rests again, or another kind of rest, begins a new one", () => {
  const story = [rest("lyra", "Short Rest"), rest("lyra", "Short Rest"), rest("lyra", "Long Rest")]
  assert.deepEqual(toldRests(story).map(({ kind, from, to }) => [kind, from, to]), [["short", 0, 0], ["short", 1, 1], ["long", 2, 2]])
  // Words about a rest are not one.
  assert.deepEqual(toldRests([told("Long Rest"), rest("lyra", "Second Wind")]), [])
})

test("the clock holds back the hours of a rest until the story reaches it", () => {
  const rests = toldRests([told("They stop."), rest("lyra", "Short Rest"), told("Later."), rest("lyra", "Long Rest")])
  const now = 40_000
  const reading = (paragraph: number) => toldClock(now, rests, (at) => at > paragraph)
  assert.equal(reading(0), now - SHORT_REST_SECONDS - LONG_REST_SECONDS)
  assert.equal(reading(1), now - LONG_REST_SECONDS)
  assert.equal(reading(3), now)
  // An old save with no clock never runs below its start.
  assert.equal(toldClock(0, rests, () => true), 0)
})
