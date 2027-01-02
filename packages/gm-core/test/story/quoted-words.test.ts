import assert from "node:assert/strict"
import test from "node:test"
import { cleanStoryWithStats } from "../../src/story/clean"

const scene = {
  cast: [
    { id: "cassia", name: "Cassia Verane", type: "pc" },
    { id: "bram", name: "Bram", type: "npc" },
  ],
}
const roll = { step: "roll", character: "cassia" } as const

test("words a hero overhears stay in a roll's outcome", () => {
  const text = "In the glass, Cassia catches “lull” and “the river” on the scholar's lips."
  const { beats, stats } = cleanStoryWithStats([{ kind: "action", who: "cassia", text }], scene, roll)
  assert.deepEqual(beats.map((b) => b.text), [text])
  assert.equal(stats.pcLineHijacks, 0)
})

test("words put in a hero's mouth on a roll are still dropped", () => {
  const { beats, stats } = cleanStoryWithStats([{ kind: "action", who: "cassia", text: "Cassia lowers the glass. “We should go.”" }], scene, roll)
  assert.deepEqual(beats.map((b) => b.text), ["Cassia lowers the glass."])
  assert.equal(stats.pcLineHijacks, 1)
})

test("a word an NPC takes up is not said by them", () => {
  const text = "Barok's face darkens at the word “cloth”, and he pulls the mace from his belt."
  const { beats } = cleanStoryWithStats([{ kind: "action", who: "bram", text }], scene, { step: "npc", character: "bram" })
  assert.deepEqual(beats.map((b) => [b.kind, b.text]), [["action", text]])
})

test("an NPC's quoted words are still their line", () => {
  const { beats } = cleanStoryWithStats([{ kind: "action", who: "bram", text: "Bram wipes a mug. “two silver”" }], scene, { step: "npc", character: "bram" })
  assert.deepEqual(beats.map((b) => b.kind), ["action", "line"])
})

test("initials marked on a thing are not said by whoever picks it up", () => {
  const text = "Cassia lifts out the worn journal marked “M.A.” and turns to the last entry."
  const { beats } = cleanStoryWithStats([{ kind: "action", who: "cassia", text }], scene, { step: "reply", character: "cassia" })
  assert.deepEqual(beats.map((b) => [b.kind, b.text]), [["action", text]])
})

test("a company name written inline in an action stays in the action rather than becoming speech", () => {
  const text = 'Bram grins, writes "Garlan\'s Strays" and an eight-mark surety debt in the gate book, and waves them through.'
  const { beats } = cleanStoryWithStats([{ kind: "action", who: "bram", text }], scene, { step: "npc", character: "bram" })
  assert.deepEqual(beats.map((b) => [b.kind, b.text]), [["action", text]])
})

test("a line keeps the marks of words it quotes, and loses only its own", () => {
  const spoken = (text: string) => cleanStoryWithStats([{ kind: "line", who: "bram", text }], scene, { step: "npc", character: "bram" }).beats.map((b) => b.text)[0]
  assert.equal(spoken("“Privately,” says the one in spectacles. Never liked that."), "“Privately,” says the one in spectacles. Never liked that.")
  assert.equal(spoken('"Privately," says the one in spectacles.'), '"Privately," says the one in spectacles.')
  assert.equal(spoken("He called us “thugs”"), "He called us “thugs”")
  assert.equal(spoken("“Two silver a head.”"), "Two silver a head.")
  assert.equal(spoken("“Take back “thugs”, here.”"), "Take back “thugs”, here.")
})

test("one spoken sentence written as two lines is one line again", () => {
  const say = (...texts: string[]) => cleanStoryWithStats(texts.map((text) => ({ kind: "line" as const, who: "bram", text })), scene, { step: "npc", character: "bram" }).beats.map((beat) => beat.text)
  assert.deepEqual(say("That one ran off,", "so I say we take the boat."), ["That one ran off, so I say we take the boat."])
  assert.deepEqual(say("We have a problem,", "Run."), ["We have a problem.", "Run."])
  assert.deepEqual(say("Two silver.", "one for the room."), ["Two silver.", "one for the room."])
})
