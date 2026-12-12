import assert from "node:assert/strict"
import { test } from "node:test"
import type { StoryBeat } from "@d20/gm-core/story/beats"
import { isRelevantParagraph, listenableHeroes, perHeroView, resolveCameraActor } from "./per-hero-view"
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

test("listeningTo pulls another hero's non-private beats into view and narration, while strictly excluding private beats and raw replies", () => {
  const publicNpcLine = line("dmitri", "branka")
  const privateNpcLine = { ...line("dmitri", "branka"), private: true } as StoryBeat
  const privateAction = {
    kind: "action",
    by: { step: "reply", character: "branka" },
    actor: "branka",
    target: "dmitri",
    private: true,
    text: "Branka slips Dmitri a note.",
  } as StoryBeat
  const publicAction = {
    kind: "action",
    by: { step: "reply", character: "branka" },
    actor: "branka",
    target: "dmitri",
    text: "Branka leans across the bar.",
  } as StoryBeat

  // Without listeningTo, Branka's public conversation is filtered out of Milos's narration
  assert.equal(isRelevantParagraph([publicNpcLine], mine, false, null), false)
  assert.equal(isRelevantParagraph([publicAction], mine, false, null), false)

  // With listeningTo = "branka", Branka's non-private action and NPC line are pulled in
  assert.equal(isRelevantParagraph([publicNpcLine], mine, false, "branka"), true)
  assert.equal(isRelevantParagraph([publicAction], mine, false, "branka"), true)

  // Raw player reply beats are not narrated for listeners (only the story beats)
  assert.equal(isRelevantParagraph([reply("branka")], mine, false, "branka"), false)

  // Private beats belonging to Branka are STRICTLY excluded even when listeningTo = "branka"
  assert.equal(isRelevantParagraph([privateNpcLine], mine, false, "branka"), false)
  assert.equal(isRelevantParagraph([privateAction], mine, false, "branka"), false)

  // Unrelated third hero's public beats stay filtered out
  assert.equal(isRelevantParagraph([line("mira", "orla")], mine, false, "branka"), false)
})

test("resolveCameraActor routes camera to listeningTo (non-private only), observing-host follow, or own hero", () => {
  const branka = { id: "branka", name: "Branka", type: "pc" as const, userId: "u-a" }
  const milos = { id: "milos", name: "Milos", type: "pc" as const, userId: "u-b" }
  const silas = { id: "silas", name: "Silas", type: "npc" as const }
  const publicTurn = {
    _id: "t1",
    characters: [branka, milos, silas],
    story: [
      { kind: "line" as const, by: { step: "reply", character: "branka" }, speaker: "branka", to: "silas", text: "What did you see?" },
      { kind: "line" as const, by: { step: "npc", character: "silas", for: "branka" }, speaker: "silas", to: "branka", text: "A red lantern." },
    ],
  }
  const privateTurn = {
    ...publicTurn,
    story: [
      ...publicTurn.story,
      { kind: "line" as const, by: { step: "npc", character: "silas", for: "branka" }, speaker: "silas", to: "branka", private: true, text: "Whispered secret." },
    ],
  }

  // Standard perHeroView without listeningTo stays on Milos even when Branka is the active actor
  assert.equal(resolveCameraActor({ actor: branka, turn: publicTurn, mine, perHero: true, listeningTo: null })?.id, "milos")

  // Listening In on Branka's public conversation pulls Milos's camera onto Branka
  assert.equal(resolveCameraActor({ actor: milos, turn: publicTurn, mine, perHero: true, listeningTo: "branka" })?.id, "branka")

  // If Branka's conversation turns private, listeningTo refuses to follow and stays on Milos
  assert.equal(resolveCameraActor({ actor: branka, turn: privateTurn, mine, perHero: true, listeningTo: "branka" })?.id, "milos")

  // Observing host clicking a hero portrait follows that hero cleanly (even in private scenes)
  assert.equal(
    resolveCameraActor({ actor: milos, turn: privateTurn, mine: new Set(), perHero: false, observing: true, followedHeroId: "branka" })?.id,
    "branka"
  )
})

test("listenableHeroes lists only other human heroes in active non-private exchanges", () => {
  const turn = {
    _id: "t1",
    characters: [
      { id: "milos", name: "Milos", type: "pc" as const, userId: "u-b" },
      { id: "branka", name: "Branka", type: "pc" as const, userId: "u-a" },
      { id: "orla", name: "Orla", type: "pc" as const, userId: "u-c" },
      { id: "idle", name: "Idle", type: "pc" as const, userId: "u-d" },
      { id: "kestrel", name: "Kestrel", type: "pc" as const, userId: "u-a", controlledBy: "ai" as const },
      { id: "silas", name: "Silas", type: "npc" as const },
      { id: "garlan", name: "Garlan", type: "npc" as const },
    ],
    story: [
      { kind: "narration" as const, by: { step: "intro" }, text: "Market opens." },
      { kind: "line" as const, by: { step: "reply", character: "branka" }, speaker: "branka", to: "silas", text: "Tell me about the ship." },
      { kind: "line" as const, by: { step: "npc", character: "silas", for: "branka" }, speaker: "silas", to: "branka", text: "Docked at pier three." },
      // Orla is in a private conversation -> MUST NOT be listenable
      { kind: "line" as const, by: { step: "npc", character: "garlan", for: "orla" }, speaker: "garlan", to: "orla", private: true, text: "Secret ledger." },
      // Kestrel is AI -> MUST NOT be listenable
      { kind: "line" as const, by: { step: "reply", character: "kestrel" }, speaker: "kestrel", to: "silas", text: "Agreed." },
    ],
  }

  const list = listenableHeroes(turn, mine, true)
  assert.deepEqual(list, [{ heroId: "branka", name: "Branka", target: { id: "silas", kind: "npc", label: "Silas" } }])

  // Outside Open Spotlight or for an observing host (`mine` empty), list is empty
  assert.deepEqual(listenableHeroes(turn, mine, false), [])
  assert.deepEqual(listenableHeroes(turn, new Set(), true), [])
})
