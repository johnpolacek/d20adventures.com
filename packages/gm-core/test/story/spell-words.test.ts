import assert from "node:assert/strict"
import test from "node:test"
import { spellById } from "@d20/srd/spells"
import type { StoryBeat } from "../../src/story/beats"
import { isFlung, phraseFor } from "../../src/story/spell-phrases"
import { spellWordsOf, spokenCast } from "../../src/story/spell-words"

const by = { step: "roll" as const, character: "thalbern" }
type Caster = Parameters<typeof spokenCast>[1]
const hero = (id: string, cls: string, spells: string[]) =>
  ({
    id,
    name: id,
    type: "pc",
    sheet: {
      class: cls,
      level: 5,
      species: "human",
      background: "soldier",
      abilityScores: { str: 13, dex: 17, con: 13, int: 11, wis: 13, cha: 10 },
      classSkills: [],
      weapons: [],
      spells,
    },
  }) as unknown as Caster
const thalbern = hero("thalbern", "ranger", ["ensnaring-strike"])
const ensnaring = spellById.get("ensnaring-strike")!

test("every spell with a Verbal component has words in all four tongues, each tongue saying each spell its own way", () => {
  for (const tradition of ["wood", "arcane", "song", "prayer"] as const) {
    const said = new Map<string, string>()
    for (const spell of spellById.values()) {
      if (!spell.components.verbal) continue
      const words = phraseFor(tradition, spell.id) ?? assert.fail(`${spell.id} has no words`)
      assert.match(words, /^\p{Lu}\p{L}+,?( \p{L}+)+[.!]$/u)
      assert.equal(said.get(words), undefined, `${spell.id} says what ${said.get(words)} does`)
      said.set(words, spell.id)
    }
  }
})

test("a ranger says a spell's words in the wood tongue, and a wizard in the arcane", () => {
  assert.deepEqual(spokenCast(by, thalbern, ensnaring), [{ kind: "line", by, speaker: "thalbern", text: "Virrel thayn!", spell: "ensnaring-strike" }])
  assert.equal(spellWordsOf(hero("lyra", "wizard", ["fog-cloud"]), "fog-cloud"), phraseFor("arcane", "fog-cloud"))
  assert.equal(spellWordsOf(hero("milos", "cleric", ["bless"]), "bless"), phraseFor("prayer", "bless"))
})

test("a creature's tongue comes from its stat block, and one that needs no components says nothing", () => {
  const npc = (id: string) => ({ id, name: id, type: "npc", monster: id, statBlock: id }) as unknown as Caster
  assert.equal(spellWordsOf(npc("druid"), "entangle"), "Virra dunmarel!")
  assert.equal(spellWordsOf(npc("priest"), "bless"), phraseFor("prayer", "bless"))
  assert.equal(spellWordsOf(npc("imp"), "invisibility"), undefined)
})

test("an attack's words are flung, and calm words and other speech are not", () => {
  assert.deepEqual(["Virrel thayn!", "Amareth lissa.", "Look out!"].map(isFlung), [true, false, false])
})

test("no words with no Verbal component, or over the player's own", () => {
  assert.deepEqual(spokenCast(by, thalbern, { ...ensnaring, components: { verbal: false } }), [])
  const own: StoryBeat = { kind: "line", by: { step: "reply", character: "thalbern" }, speaker: "thalbern", text: "Hold still." }
  assert.deepEqual(spokenCast(by, thalbern, ensnaring, [own]), [])
  // The words of a Bonus Action spell this round are not the player's.
  assert.equal(spokenCast(by, thalbern, ensnaring, [{ ...own, spell: "hunters-mark" }]).length, 1)
})
