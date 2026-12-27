import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import type { GmPorts } from "../../src/ports"
import { visibleForStanding } from "../../src/services/ai-pc-turn-service"
import { createStrangerService } from "../../src/services/stranger-service"
import type { ConditionEntry } from "../../src/sheet/condition-entry"
import { isHidden } from "../../src/sheet/conditions"
import { hidingAfterRoll, searchRoll } from "../../src/sheet/hiding"
import type { EncounterFloor } from "../../src/sheet/placement"
import { hiddenStrangers, strangersNoticed } from "../../src/sheet/strangers"
import type { StoryBeat } from "../../src/story/beats"
import { privateTo } from "../../src/story/render"
import type { TurnCharacter } from "../../src/types/adventure"

const hero = (id: string, name: string, race: string, weapons: string[], at: { x: number; y: number }, ...conditions: ConditionEntry[]): TurnCharacter => {
  const { sheet } = JSON.parse(readFileSync(new URL(`../../../../content/settings/realm-of-myr/adventures/covert-cargo/characters/${id}.json`, import.meta.url), "utf8"))
  assert.deepEqual(sheet.weapons.slice(0, weapons.length), weapons)
  return { id, name, race, type: "pc", sheet, hitPoints: 10, position: at, ...(conditions.length ? { conditions } : {}) } as unknown as TurnCharacter
}
const POPPEN = "1749307435667"
// Where John's play of 2026-12-26 left them: both crept under the cabin windows, 5 feet apart.
const poppen = (at = { x: -1.97, y: 1.64 }) => hero(POPPEN, "Poppen Quickfoot", "Halfling", ["dagger"], at)
const thalbern = (dc = 23, at = { x: 0.53, y: -2.69 }) => hero("thalbern", "Thalbern", "Human", ["longbow"], at, { id: "invisible", dc })
const texts = (beats: StoryBeat[]) => beats.map((beat) => "text" in beat && beat.text)

test("two strangers 5 feet apart notice each other, however well one hides, and each notice is private", () => {
  const beats = strangersNoticed({ characters: [poppen(), thalbern()], turns: [], lighting: "dim" })
  assert.deepEqual(texts(beats), ["Poppen Quickfoot notices a human with a longbow, 5 feet away.", "Thalbern notices a halfling with a dagger, 5 feet away."])
  assert.deepEqual(beats.map(privateTo), [[POPPEN], ["thalbern"]])
  // Told once.
  assert.deepEqual(strangersNoticed({ characters: [poppen(), thalbern()], turns: [{ story: beats }], lighting: "dim" }), [])
})

test("10 feet is close and farther is not, where Passive Perception must meet the Stealth total", () => {
  const at = (feet: number, dc: number, lighting?: "dim") => strangersNoticed({ characters: [poppen({ x: 0, y: 0 }), thalbern(dc, { x: feet, y: 0 })], turns: [], lighting }).map((beat) => "character" in beat && beat.character)
  assert.deepEqual(at(10, 23), [POPPEN, "thalbern"])
  assert.deepEqual(at(11, 23), [])
  // Poppen's Passive Perception is 12, and 7 in Dim Light.
  assert.deepEqual(at(30, 12), [POPPEN])
  assert.deepEqual(at(30, 13), [])
  assert.deepEqual(at(30, 12, "dim"), [])
})

test("a wall between them, the dark, a name already heard and one seen in the open bring no notice", () => {
  const both = [poppen(), thalbern()]
  const floor = { solids: [{ kind: "rect", x: 0, y: -0.5, halfWidth: 20, halfDepth: 0.1, turn: 0 }] } as unknown as EncounterFloor
  assert.deepEqual(strangersNoticed({ characters: both, turns: [], floor }), [])
  assert.deepEqual(strangersNoticed({ characters: both, turns: [], lighting: "dark" }), [])
  const knowledge = [
    { id: `name-${POPPEN}`, text: "Poppen's name", knownBy: ["thalbern"] },
    { id: "name-thalbern", text: "Thalbern's name", knownBy: [POPPEN] },
  ]
  assert.deepEqual(strangersNoticed({ characters: both, turns: [], knowledge }), [])
  const shout: StoryBeat = { kind: "line", by: { step: "reply", character: POPPEN }, speaker: POPPEN, text: "Ho there!" }
  assert.deepEqual(texts(strangersNoticed({ characters: both, turns: [{ story: [shout] }] })), ["Poppen Quickfoot notices a human with a longbow, 5 feet away."])
})

test("a Search for a stranger is against his Stealth total, and finds him for the searcher alone", () => {
  const characters = [poppen(), thalbern(19)]
  const strangers = hiddenStrangers(POPPEN, { characters, turns: [] })
  assert.deepEqual(strangers, ["thalbern"])
  assert.equal(searchRoll(characters[0], characters), undefined)
  const roll = searchRoll(characters[0], characters, undefined, strangers)!
  assert.equal(roll.difficulty, 19)
  const missed = hidingAfterRoll({ characters, rollerId: POPPEN, roll, result: { total: 18, success: false }, strangers })
  assert.equal(missed.spotted, undefined)
  const hit = hidingAfterRoll({ characters, rollerId: POPPEN, roll, result: { total: 19, success: true }, strangers })
  assert.deepEqual(hit.spotted, ["thalbern"])
  assert.equal(isHidden(hit.characters[1]), true)
  assert.deepEqual(hit.conditions, [])
})

test("one noticed is offered to the noticer while still hidden, and to no one else", () => {
  const characters = [poppen(), thalbern()]
  const story = strangersNoticed({ characters, turns: [] }).slice(0, 1)
  assert.equal(visibleForStanding(characters, POPPEN, { strangers: true, story }).length, 2)
  assert.equal(visibleForStanding(characters, "thalbern", { strangers: true, story }).length, 1)
})

test("the turn is written only where the heroes start as strangers", async () => {
  const run = async (strangers: boolean) => {
    const wrote: StoryBeat[] = []
    const turn = { _id: "t", adventureId: "a", encounterId: "the-transaction", story: [], characters: [poppen(), thalbern()] }
    const ports = {
      store: {
        getTurn: async () => turn,
        getTurns: async () => [turn],
        getAdventure: async () => ({ settingId: "s", planId: "p" }),
        mergeTurn: async ({ appendStory }: { appendStory: StoryBeat[] }) => void wrote.push(...appendStory),
      },
      content: { isWikiAdventure: () => true, loadWikiRuntime: async () => ({ artifacts: { manifest: { strangers }, encounters: { "the-transaction": { lighting: "dim" } } } }) },
    } as unknown as GmPorts
    await createStrangerService(ports).noticeStrangers("t")
    return wrote.length
  }
  assert.equal(await run(true), 2)
  assert.equal(await run(false), 0)
})
