import assert from "node:assert/strict"
import { test } from "node:test"
import { answeringNote, buildNpcActionContext } from "../../src/services/npc-turn-generation-service"
import type { StoryBeat } from "../../src/story/beats"
import type { Turn, TurnCharacter } from "../../src/types/adventure"

// Parallel exploration: Bram answers each hero's beat in turn. The third hero to pay for a bed is told apart.

const bram = { id: "bram", name: "Bram", type: "npc" } as TurnCharacter
const branka = { id: "branka", name: "Branka", type: "pc" } as TurnCharacter
const milos = { id: "milos", name: "Milos", type: "pc" } as TurnCharacter
const story: StoryBeat[] = [
  { kind: "action", by: { step: "reply", character: "branka" }, text: "Branka pays Bram two silver for a bed.", actor: "branka" },
  { kind: "line", by: { step: "npc", character: "bram", for: "branka" }, text: "Two silver buys you a bed upstairs and supper.", speaker: "bram" },
  { kind: "action", by: { step: "reply", character: "milos" }, text: "Milos pays Bram two silver for a bed.", actor: "milos" },
]
const turn = { id: "t", adventureId: "a", encounterId: "inn", title: "", story, characters: [bram, branka, milos] } as unknown as Turn

test("the NPC answering one hero is told who, and all it has said this round", () => {
  const note = answeringNote(turn, bram, "milos")
  assert.match(note, /Bram is answering Milos's latest beat/)
  assert.match(note, /Two silver buys you a bed upstairs and supper\./)
  assert.match(note, /short nod/)
})

test("an NPC that has said nothing this round is told only who it answers", () => {
  const note = answeringNote({ ...turn, story: story.filter((b) => b.by.step !== "npc") }, bram, "branka")
  assert.equal(note, "Bram is answering Branka's latest beat. The other heroes act at the same time, each answered on their own. Bram answers Branka alone.")
})

test("only a parallel answer carries the note", () => {
  assert.match(buildNpcActionContext({ turn, npc: bram, answering: "milos" }).contextString, /Bram is answering Milos/)
  assert.doesNotMatch(buildNpcActionContext({ turn, npc: bram }).contextString, /is answering/)
})
