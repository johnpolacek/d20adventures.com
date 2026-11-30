import assert from "node:assert/strict"
import { test } from "node:test"
import type { StoryBeat } from "@d20/gm-core/story/beats"
import { isRelevantParagraph, perHeroView } from "./per-hero-view"
import { storyMoments } from "./moments"

const mine = new Set(["milos"])
const reply = (character: string): StoryBeat => ({ kind: "reply", by: { step: "reply", character }, character, text: "..." }) as StoryBeat
const line = (speaker: string, forHero: string, extra: object = {}): StoryBeat => ({ kind: "line", by: { step: "npc", character: speaker, for: forHero, ...extra }, speaker, text: "..." }) as StoryBeat

test("a player reads their own heroes' beats, the round's words, focus moments and combat, and not another hero's beat elsewhere", () => {
  assert.equal(isRelevantParagraph([reply("branka"), line("dmitri", "branka")], mine, false), false)
  assert.equal(isRelevantParagraph([reply("milos")], mine, false), true)
  assert.equal(isRelevantParagraph([line("mira", "milos")], mine, false), true)
  // An answer to Branka that names Milos is his to read too.
  assert.equal(isRelevantParagraph([{ ...line("dmitri", "branka"), to: "milos" } as StoryBeat], mine, false), true)
  assert.equal(isRelevantParagraph([line("barok", "branka", { focus: "barok" })], mine, false), true)
  assert.equal(isRelevantParagraph([{ kind: "narration", by: { step: "round" }, text: "Night falls." } as StoryBeat], mine, false), true)
  assert.equal(isRelevantParagraph([reply("branka")], mine, true), true)
})

test("the per-hero view is a hosted Open Spotlight table where the player plays some heroes, not all", () => {
  assert.equal(perHeroView(true, mine, ["branka", "milos"]), true)
  assert.equal(perHeroView(true, new Set(["branka", "milos"]), ["branka", "milos"]), false)
  assert.equal(perHeroView(true, new Set(), ["branka", "milos"]), false)
  assert.equal(perHeroView(false, mine, ["branka", "milos"]), false)
})

test("a blow is read with its own actor's roll when heroes' beats interleave", () => {
  const roll = (character: string, natural: number, critical = false): StoryBeat =>
    ({ kind: "roll", by: { step: "roll", character }, character, name: "Attack", natural, total: natural, success: natural > 1, attack: { target: "rat", critical } }) as unknown as StoryBeat
  const paragraphs = [{ beats: [roll("branka", 20, true)] }, { beats: [roll("milos", 1)] }, { beats: [{ kind: "action", by: { step: "roll", character: "branka" }, actor: "branka", target: "rat", text: "hits", effect: { kind: "slash" } } as StoryBeat] }]
  const moments = storyMoments(paragraphs, {
    castOf: (id: string | undefined) => id,
    killed: () => [],
    dropped: () => [],
    arriving: () => undefined,
    big: () => false,
    effects: (i: number) => (i === 2 ? [{ actor: "branka", target: "rat", kind: "slash", miss: false }] : []),
    party: [],
  } as unknown as Parameters<typeof storyMoments>[1])
  assert.equal((moments[2] as { outcome?: string }).outcome, "crit")
})
