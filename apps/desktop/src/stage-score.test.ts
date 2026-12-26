import assert from "node:assert/strict"
import test from "node:test"
import { opensWithMusic, stageScore } from "./stage-score"

const hero = { id: "thalbern", type: "pc", hitPoints: 11 }
const bear = { id: "owlbear", type: "npc", hitPoints: 59 }
const intro = { kind: "narration", by: { step: "intro" }, text: "The forest." } as const
const opening: Parameters<typeof stageScore>[0] = {
  plan: "the-midnight-summons", scene: "broken-silence", characters: [hero], combat: false,
  paragraphs: [{ beats: [intro] }, { beats: [{ ...intro, place: "treeLine", sound: "crack" }] }],
  reading: true, paragraph: 0, heard: 0,
}

test("only the start of Broken Silence gives the music the first few seconds", () => {
  assert.equal(opensWithMusic(opening), true)
  assert.equal(opensWithMusic({ ...opening, plan: "d20/the-midnight-summons" }), true)
  assert.equal(opensWithMusic({ ...opening, paragraph: 1 }), false)
  assert.equal(opensWithMusic({ ...opening, reading: false }), false)
  assert.equal(opensWithMusic({ ...opening, paragraphs: [{ beats: [intro] }] }), false)
  assert.equal(opensWithMusic({ ...opening, scene: "meeting-at-the-stones" }), false)
  assert.equal(opensWithMusic({ ...opening, plan: "covert-cargo" }), false)
})

test("the branch cuts the opening at the first spoken word, including on replay", () => {
  assert.equal(stageScore(opening), "valkarr")
  assert.equal(stageScore({ ...opening, paragraph: 1, heard: -1 }), "valkarr")
  assert.equal(stageScore({ ...opening, paragraph: 1 }), null)
  assert.equal(stageScore({ ...opening, reading: false }), null)
  assert.equal(stageScore({ ...opening, paragraphs: [] }), null)
  assert.equal(stageScore({ ...opening, plan: "covert-cargo" }), null)
})

test("the search stays quiet in initiative until Thalbern is discovered", () => {
  const search = { ...opening, scene: "the-owlbear-prowls", combat: true, characters: [hero, bear] }
  assert.equal(stageScore({ ...search, characters: [{ ...hero, conditions: [{ id: "invisible" }] }, bear] }), "prowl")
  assert.equal(stageScore(search), "owlbear")
  assert.equal(stageScore({ ...search, scene: "owlbear-confrontation" }), "owlbear")
  assert.equal(stageScore({ ...search, characters: [hero, { ...bear, fled: true }] }), null)
  assert.equal(stageScore({ ...search, scene: "timely-rescue" }), "wollandora")
})

test("the stones give way to the conversation and both paths reprise the opening", () => {
  const meeting = { ...opening, scene: "meeting-at-the-stones" }
  assert.equal(stageScore(meeting), "stones")
  assert.equal(stageScore({ ...meeting, reading: false }), "wollandora")
  assert.equal(stageScore({ ...meeting, paragraphs: [] }), "wollandora")
  for (const scene of ["preparing-for-the-city", "back-home"]) {
    assert.equal(stageScore({ ...meeting, scene }), "departure")
  }
})

test("the Kordavos overture starts during loading and carries through the hero introductions", () => {
  const gate = { ...opening, plan: "welcome-to-kordavos", scene: "the-gates-of-kordavos", heard: -1 }
  assert.equal(stageScore({ ...gate, waiting: true }), "kordavos")
  assert.equal(stageScore({ ...gate, paragraph: 1, heard: 0 }), "kordavos")
  assert.equal(stageScore({ ...gate, reading: false }), "south-gate")
  assert.equal(stageScore({ ...gate, paragraphs: [] }), "south-gate")
  assert.equal(stageScore({ ...opening, waiting: true }), null)
})

test("after the opening the same tune carries to the checkpoint, then the square has its own dance until the quarrel", () => {
  const score = (scene: string) => stageScore({ ...opening, plan: "welcome-to-kordavos", scene, reading: false })
  assert.equal(score("the-gates-of-kordavos"), "south-gate")
  assert.equal(score("the-front-of-the-line"), "south-gate")
  assert.equal(score("the-harvest-festival"), "harvest")
  const shout = { ...opening, plan: "welcome-to-kordavos", scene: "the-harvest-festival", closingTo: "clan-conflict" }
  assert.equal(stageScore({ ...shout, heard: -1 }), "harvest")
  assert.equal(stageScore(shout), null)
  assert.equal(score("clan-conflict"), null)
  assert.equal(score("broken-silence"), null)
})

test("the bard plays through the evening at the inn, stops for a brawl and is gone by morning", () => {
  const inn = { ...opening, plan: "welcome-to-kordavos", scene: "the-dragonbone-inn" }
  assert.equal(stageScore(inn), "dragonbone")
  assert.equal(stageScore({ ...inn, reading: false }), "dragonbone")
  assert.equal(stageScore({ ...inn, scene: "an-unsolicited-opportunity" }), "dragonbone")
  assert.equal(stageScore({ ...inn, combat: true }), null)
  assert.equal(stageScore({ ...inn, scene: "morning-at-the-dragonbone" }), null)
})

test("the deal turns on the door, goes quiet for the splash and reprises the stone in the warehouse", () => {
  const trade = { ...opening, plan: "d20/covert-cargo", scene: "the-shipment", combat: true }
  assert.equal(stageScore(trade), "mordava")
  const fight = { ...trade, scene: "battle-on-the-boat", paragraphs: [{ beats: [intro] }, { beats: [
    { ...intro, kind: "action", actor: "silas", sound: "door-close" } as const,
  ] }] }
  assert.equal(stageScore(fight), "mordava")
  assert.equal(stageScore({ ...fight, paragraph: 1, heard: -1 }), "mordava")
  assert.equal(stageScore({ ...fight, paragraph: 1 }), "betrayal")
  assert.equal(stageScore({ ...fight, scene: "overboard" }), null)
  assert.equal(stageScore({ ...fight, scene: "down-the-mordava" }), "harvest-distant")
  const crate = { ...trade, scene: "the-crate" }
  assert.equal(stageScore({ ...crate, roomChanges: ["crate-shipping-tally:found"] }), null)
  assert.equal(stageScore({ ...crate, roomChanges: ["crate-iron-lock:unlocked"] }), "six-vows")
  const docks = { ...trade, plan: "welcome-to-kordavos", scene: "mystery-cargo" }
  assert.equal(stageScore({ ...docks, roomChanges: ["chained-crate-padlock:broken"] }), "six-vows")
  assert.equal(stageScore({ ...docks, roomChanges: ["crate-lost"] }), null)
})

test("the harvest tune starts with the lute, then reaches the gate and the distant ferry", () => {
  const road = { ...opening, plan: "the-road-to-kordavos", scene: "well-met" }
  road.paragraphs = [{ beats: [intro] }, { beats: [{ by: intro.by, kind: "action", actor: "elaraen", object: { kind: "lute" }, text: "He plays." }] }]
  assert.equal(stageScore(road), null)
  assert.equal(stageScore({ ...road, paragraph: 1 }), "harvest-rehearsal")
  assert.equal(stageScore({ ...road, scene: "the-fortune-teller" }), null)
  assert.equal(stageScore({ ...road, scene: "the-gates-ahead" }), "harvest")
  assert.equal(stageScore({ ...road, scene: "the-river-approach" }), "harvest-distant")
})

test("a scene that names its battle music plays it while a foe still stands", () => {
  const fight = { ...opening, plan: "skirmishes", scene: "temple-skirmish", battle: "owlbear" as const, combat: true, characters: [hero, bear] }
  assert.equal(stageScore(fight), "owlbear")
  assert.equal(stageScore({ ...fight, waiting: true }), null)
  assert.equal(stageScore({ ...fight, combat: false }), null)
  assert.equal(stageScore({ ...fight, characters: [hero, { ...bear, hitPoints: 0 }] }), null)
})
