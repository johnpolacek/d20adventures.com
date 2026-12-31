import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import type { Moved } from "../../src/sheet/moves"
import type { EncounterFloor } from "../../src/sheet/placement"
import type { Sheet } from "../../src/sheet/sheet"
import { shortWalk, shortWalkWords, walkTold } from "../../src/sheet/short-walk"
import type { StoryBeat } from "../../src/story/beats"
import { withShortWalk } from "../../src/story/turn"

// A gangway from the bank to a tug: the bank at 0 feet, the gangway's end at 40, the deck 9 feet past it, and a wood 100 off.
const floor: EncounterFloor = {
  solids: [],
  doors: [],
  places: [
    { id: "bank", label: "the riverbank", at: { x: 0, y: 0 } },
    { id: "pierEnd", label: "the end of the gangway", at: { x: 40, y: 0 } },
    { id: "deck", label: "the foredeck", at: { x: 49, y: 0 } },
    { id: "woods", label: "the woods", at: { x: 0, y: 100 } },
  ],
  cast: [],
  party: [],
  spare: [],
}
const sheet = (JSON.parse(readFileSync(new URL("../../../../content/settings/realm-of-myr/adventures/the-midnight-summons/characters/thalbern.json", import.meta.url), "utf8")) as { sheet: Sheet })
  .sheet
const poppen = { id: "poppen", name: "Poppen", type: "pc", sheet, position: { x: 10, y: 0 } }
const alaric = { id: "alaric", name: "Alaric", type: "npc", statBlock: "bandit", position: { x: 80, y: 0 } }
const walked = (x: number, y = 0): Moved => ({ at: { x, y }, feet: 30, path: [{ x, y }] })
const short = (ask: Parameters<typeof shortWalk>[0]["ask"], moved: Moved | undefined) => shortWalk({ floor, mover: poppen, others: [alaric], ask, moved })

test("a walk that ends at another named place is short of its goal, even a few feet off", () => {
  assert.deepEqual(short({ to: "deck" }, walked(40)), { at: "the end of the gangway", to: "the foredeck", feet: 9 })
  assert.equal(shortWalkWords("Poppen", { at: "the end of the gangway", to: "the foredeck", feet: 9 }), "Poppen gets as far as the end of the gangway, still 9 feet from the foredeck.")
})

test("a walk that ends on open floor is short when it is well off its goal", () => {
  assert.deepEqual(short({ to: "woods" }, walked(0, 30)), { to: "the woods", feet: 70 })
  assert.equal(shortWalkWords("Poppen", { to: "the woods", feet: 70 }), "Poppen is still 70 feet from the woods.")
  assert.equal(short({ to: "woods" }, walked(0, 92)), undefined)
})

test("a walk to someone is short past their reach, and by their name", () => {
  assert.deepEqual(short({ to: "alaric" }, walked(60)), { to: "Alaric", feet: 20 })
  assert.equal(short({ to: "alaric" }, walked(75)), undefined)
})

test("one who arrives, asks for some feet, leaps or does not move is not short", () => {
  assert.equal(short({ to: "deck" }, walked(49)), undefined)
  assert.equal(short({ to: "deck", feet: 10 }, walked(20)), undefined)
  assert.equal(short({ to: "deck", jump: "long" }, walked(20)), undefined)
  assert.equal(short({ away: "alaric" }, walked(20)), undefined)
  assert.equal(short({ to: "deck" }, { ...walked(20), teleport: true }), undefined)
  assert.equal(short({ to: "deck" }, undefined), undefined)
})

test("a hero goes where the words told of them end, when the read has them stay or stop sooner on the way", () => {
  const told = (read: Partial<Parameters<typeof walkTold>[0]["read"]>, ends: string | undefined = "deck") => walkTold({ floor, from: poppen.position, read: { check: "none", ...read }, ends })
  assert.equal(told({}), "deck")
  assert.equal(told({ check: "stealth" }), "deck")
  assert.equal(told({ moveTo: "pierEnd" }), "deck", "the gangway is on the way to the deck")
  assert.equal(told({ moveTo: "deck" }), undefined)
  assert.equal(told({ moveTo: "woods" }), undefined, "the woods are not on the way")
  assert.equal(told({ moveTo: "deck" }, "pierEnd"), undefined, "the read goes further than the words")
  assert.equal(told({ moveTo: "alaric" }), undefined, "someone, not a place")
})

test("the read stands when the words name no place, one the hero is at, or a move that hangs on something else", () => {
  const told = (read: Partial<Parameters<typeof walkTold>[0]["read"]>, ends: string | undefined) => walkTold({ floor, from: poppen.position, read: { check: "none", ...read }, ends })
  assert.equal(told({}, undefined), undefined)
  assert.equal(told({}, "the deck"), undefined)
  assert.equal(told({}, "bank"), undefined, "nearest where he stands")
  assert.equal(told({ check: "athletics" }, "deck"), undefined, "the roll says whether he gets there")
  assert.equal(told({ check: "attack" }, "deck"), undefined, "a blow closes with its target by itself")
  assert.equal(told({ moveAway: "alaric" }, "deck"), undefined)
  assert.equal(told({ jumpKind: "long" }, "deck"), undefined)
  assert.equal(told({ moveTo: "pierEnd", moveAfterTo: "bank" }, "deck"), undefined)
  assert.equal(walkTold({ floor, from: undefined, read: { check: "none" }, ends: "deck" }), undefined)
})

test("the story keeps what a hero said and tells where they got to", () => {
  const by = { step: "reply" as const, character: "poppen" }
  const story: StoryBeat[] = [
    { kind: "line", by, speaker: "poppen", text: "Quiet, now." },
    { kind: "action", by, actor: "poppen", pace: "sneak", text: "Poppen creeps down the gangway and onto the deck." },
    { kind: "action", by, actor: "poppen", ready: "blade", text: "He draws his knife by the cabin door." },
  ]
  assert.deepEqual(withShortWalk(story, { id: "poppen", name: "Poppen" }, { at: "the riverbank", to: "the foredeck", feet: 27 }), [
    story[0],
    { kind: "action", by, actor: "poppen", pace: "sneak", ready: "blade", text: "Poppen gets as far as the riverbank, still 27 feet from the foredeck." },
  ])
})
