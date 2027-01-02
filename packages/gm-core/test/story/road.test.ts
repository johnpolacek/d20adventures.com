import assert from "node:assert/strict"
import { test } from "node:test"
import type { ReplyBeat, RoadAction } from "../../src/story/beats"
import { CROSSING, pierMemory, readingDebit, roadDeparture } from "../../src/story/road"
import { roomChanges } from "../../src/story/room-changes"

const pc = (id: string, copper = 10) => ({ id, name: id, type: "pc", sheet: { copper } })
const vote = (character: string, roadAction: RoadAction): ReplyBeat => ({
  kind: "reply", character, by: { step: "reply", character }, roadAction, text: "The hero chooses.",
})
const round = (order: number, ...story: ReplyBeat[]) => ({ order, encounterId: CROSSING, story })

test("a split vote or another sitter holds both exits, asks once, and keeps the other hero's choice", () => {
  const cast = [pc("A"), pc("B"), { ...pc("C"), controlledBy: "ai" }]
  const rounds = [round(1, vote("A", "gate"), vote("B", "river"))]
  assert.equal(roadDeparture(rounds, cast).next, CROSSING)
  rounds.push(round(2, vote("A", "private-reading")))
  assert.equal(roadDeparture(rounds, cast).next, CROSSING)
  rounds.push(round(3, vote("A", "reading")))
  assert.equal(roadDeparture(rounds, cast).beats.length, 1)
  rounds.push(round(4, vote("A", "stay")))
  assert.equal(roadDeparture(rounds, cast).beats.length, 0)
  rounds.push(round(5, vote("A", "river")))
  const ferry = roadDeparture(rounds, cast)
  assert.equal(ferry.next, "the-river-approach")
  assert.equal(ferry.payer, "B")
  assert.equal(ferry.price, 10)
  assert.equal(roadDeparture([round(1, vote("A", "gate"))], cast).next, CROSSING)
  assert.equal(roadDeparture([round(1, vote("A", "gate"))], [cast[0], cast[2]]).next, "the-gates-ahead")
})

test("a hero who stops to cast a spell withdraws an earlier vote", () => {
  const spell: ReplyBeat = { kind: "reply", character: "A", by: { step: "reply", character: "A" }, text: "I cast Detect Magic." }
  const rounds = [round(1, vote("A", "river"), vote("B", "gate")), round(2, spell, vote("B", "river"))]
  const cast = [pc("A"), pc("B")]
  assert.equal(roadDeparture(rounds, cast).next, CROSSING)
  rounds.push(round(3, vote("A", "river")))
  assert.equal(roadDeparture(rounds, cast).payer, "B")
})

test("rowing by choice or necessity avoids a debt and a reading debits only its sitter", () => {
  for (const [a, copper] of [["row", 50], ["river", 3]] as const) {
    const result = roadDeparture([round(1, vote("A", a), vote("B", "river"))], [pc("A", copper), pc("B", copper)])
    assert.equal(result.next, "the-river-approach")
    assert.equal(result.payer, undefined)
    assert.match(JSON.stringify(result.beats), /oar/)
  }
  const story = [vote("A", "private-reading")]
  assert.equal(readingDebit(CROSSING, "B", story, 10), undefined)
  assert.equal(readingDebit(CROSSING, "A", story, 10), 0)
  assert.throws(() => readingDebit(CROSSING, "A", story, 9))
})

test("the book and crate have independent histories, and a tally never enters a public biography", () => {
  for (const outcome of ["held-boat", "overboard", "escaped"]) {
    for (const tally of [false, true]) {
      const flags = { "cargo.outcome": outcome, "cargo.tally": tally, "oathStone.reachedKordavos": outcome !== "held-boat" }
      assert.match(pierMemory("1749159962941", flags), outcome === "overboard" ? /wet/ : /dry/)
      for (const id of ["1749307435667", "thalbern"]) {
        assert.match(pierMemory(id, flags), outcome === "held-boat" ? /stayed/ : /downriver/)
        assert.doesNotMatch(pierMemory(id, flags), /tally|Warehouse/)
      }
    }
  }
  assert.match(pierMemory("1749159962941", { "cargo.outcome": "held-boat", "cargo.lyraWet": true }), /wet/)
  assert.equal(pierMemory("1749159962941", { "oathStone.reachedKordavos": false }), "")
  assert.equal(pierMemory("thalbern"), "")
  assert.match(pierMemory("thalbern", { "oathStone.reachedKordavos": false, "oathStone.custody": "taken-upriver" }), /upriver/)
  assert.match(pierMemory("thalbern", { "oathStone.reachedKordavos": false, "oathStone.custody": "hidden-sunk" }), /beneath the Mordava/)
  assert.match(pierMemory("thalbern", { "oathStone.reachedKordavos": false, "oathStone.custody": "returned-wollandora" }), /Wollandora/)
  assert.match(pierMemory("thalbern", { "oathStone.reachedKordavos": false, "oathStone.custody": "hidden-ashore" }), /ashore/)
})

test("the offering stone only moves after discovery, including on the last round at the shrine", () => {
  const found = { secrets: { "well-met:shrine-offering-hollow": "found" as const } }
  assert.deepEqual(roomChanges("well-met"), {})
  assert.deepEqual(roomChanges("well-met", found), { roomChanges: ["shrine-offering-hollow:found"] })
  assert.deepEqual(roomChanges(CROSSING, found, "well-met"), roomChanges("well-met", found))
  assert.deepEqual(roomChanges(CROSSING, found), {})
})
