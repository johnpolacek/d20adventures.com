import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import type { Moved } from "../../src/sheet/moves"
import type { EncounterFloor } from "../../src/sheet/placement"
import type { Sheet } from "../../src/sheet/sheet"
import { shortWalk, shortWalkWords, stillAboard, stillAshore, walkTold } from "../../src/sheet/short-walk"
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

// The same gangway, with the tug's hull from 45 feet out and the river on both sides of it.
const moored: EncounterFloor = {
  ...floor,
  vessel: {
    name: "the tug",
    outline: [{ x: 45, y: -10 }, { x: 65, y: -10 }, { x: 65, y: 10 }, { x: 45, y: 10 }],
    water: [[{ x: 20, y: -50 }, { x: 90, y: -50 }, { x: 90, y: 50 }, { x: 20, y: 50 }]],
    down: { x: 0, y: 1 },
    out: { x: 1, y: 0 },
  },
}

test("a walk toward a boat that ends ashore says so, though the hero got where the game took them to be going", () => {
  const ashore = (moved: Moved | undefined, args: Partial<Parameters<typeof stillAshore>[0]> = {}) => stillAshore({ floor: moored, from: poppen.position, check: "stealth", moved, ...args })
  assert.deepEqual(ashore(walked(40)), { at: "the end of the gangway", boat: "the tug" })
  assert.equal(shortWalkWords("Poppen", { at: "the end of the gangway", boat: "the tug" }), "Poppen gets as far as the end of the gangway, not yet aboard the tug.")
  assert.deepEqual(ashore(walked(25)), { boat: "the tug" })
  assert.equal(shortWalkWords("Poppen", { boat: "the tug" }), "Poppen is not yet aboard the tug.")
  assert.deepEqual(ashore(walked(40), { check: "none" }), { at: "the end of the gangway", boat: "the tug", beside: true })
})

test("nothing is said of one who gets aboard, goes away from the boat, comes off it, swims, leaps or strikes", () => {
  const ashore = (moved: Moved | undefined, args: Partial<Parameters<typeof stillAshore>[0]> = {}) => stillAshore({ floor: moored, from: poppen.position, check: "none", moved, ...args })
  assert.equal(ashore(walked(49)), undefined)
  assert.equal(ashore(walked(0)), undefined, "away")
  assert.equal(ashore(walked(40), { from: { x: 50, y: 0 } }), undefined, "off the boat")
  const river: EncounterFloor = { ...moored, water: [[{ x: 20, y: 5 }, { x: 45, y: 5 }, { x: 45, y: 40 }, { x: 20, y: 40 }]] }
  assert.equal(ashore(walked(40), { floor: river, from: { x: 30, y: 20 } }), undefined, "out of the river")
  assert.equal(ashore(walked(40, 20), { floor: river }), undefined, "into the river")
  assert.equal(ashore(walked(40), { check: "attack" }), undefined)
  assert.equal(ashore(walked(40), { check: "athletics" }), undefined)
  assert.equal(ashore({ ...walked(40), teleport: true }), undefined)
  assert.equal(ashore(undefined), undefined)
  assert.equal(ashore(walked(40), { floor }), undefined, "no boat")
})

test("one told going ashore who ends the turn on the boat is told still aboard", () => {
  const stays = (args: Partial<Parameters<typeof stillAboard>[0]> = {}) => stillAboard({ floor: moored, from: { x: 50, y: 0 }, check: "none", moved: walked(55), ends: "bank", ...args })
  assert.deepEqual(stays(), { boat: "the tug", aboard: true, beside: true })
  assert.deepEqual(stays({ check: "dash" }), { boat: "the tug", aboard: true })
  assert.deepEqual(stays({ moved: undefined }), { boat: "the tug", aboard: true, beside: true }, "the reader had them go nowhere")
  assert.equal(shortWalkWords("Thalbern", stays()!), "Thalbern is still aboard the tug.")
  assert.equal(stays({ moved: walked(25) }), undefined, "ashore")
  assert.equal(stays({ from: { x: 20, y: 0 } }), undefined, "never aboard")
  assert.equal(stays({ ends: "deck" }), undefined, "bound for the deck")
  assert.equal(stays({ ends: undefined }), undefined)
  assert.equal(stays({ check: "athletics" }), undefined, "a roll decides it")
  assert.equal(stays({ floor }), undefined, "no boat")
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
  const ashore = { at: "the end of the gangway", boat: "the tug" }
  const text = "Poppen gets as far as the end of the gangway, not yet aboard the tug."
  assert.deepEqual(withShortWalk(story, { id: "poppen", name: "Poppen" }, ashore), [story[0], { kind: "action", by, actor: "poppen", pace: "sneak", ready: "blade", text }])
  assert.deepEqual(withShortWalk(story, { id: "poppen", name: "Poppen" }, { ...ashore, beside: true }), [...story, { kind: "action", by, actor: "poppen", text }], "beside a deed of theirs")
})
