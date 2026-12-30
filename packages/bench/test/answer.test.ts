import assert from "node:assert/strict"
import { test } from "node:test"
import { answerOf, askedOf, checkOf, faultRow, markedAnswer } from "../src/answer"

const probe = { id: "inspire-and-thrust", hero: "ilya-veles", checks: ["attack"], attack: { weapon: "rapier", target: "warehouse-thug" }, bonus: { feature: "bard-bardic-inspiration", target: "branka-stoneveil" } }
const got = { attack: { weapon: "rapier", target: "warehouse-thug" }, rollType: "Rapier", difficulty: 12, modifier: 2, mode: "normal" }

test("a check keeps only the fields that grade a ruling", () => {
  assert.deepEqual(Object.keys(checkOf(probe)), ["checks", "attack", "bonus"])
})

test("a check says what its call asked the GM for", () => {
  assert.equal(askedOf({ checks: ["attack"] }), "action")
  assert.equal(askedOf({ checks: ["exit"], expectExit: true }), "exit")
  assert.equal(askedOf({ checks: ["npc-turn"], expectNext: "" }), "round-end")
  assert.equal(askedOf({ checks: ["npc-turn"] }), "npc-turn")
})

test("a run with no answer kept has none", () => {
  assert.equal(answerOf({ got: null, bonus: null }), null)
  assert.equal(answerOf({ got, bonus: "x", error: true }), null)
})

test("a wrong Bonus Action marks its line and makes a row", () => {
  const answer = answerOf({ got, bonus: "none" })!
  const { lines, rows } = markedAnswer(checkOf(probe), answer, ["bonus action none, wanted bard-bardic-inspiration for branka-stoneveil"])
  assert.deepEqual(rows, [{ label: "Bonus Action", field: "bonus", got: "none", wanted: "bard-bardic-inspiration for branka-stoneveil" }])
  const mark = (start: string) => lines.find((l) => l.text.trimStart().startsWith(start))?.mark
  assert.equal(mark('"bonus"'), "wrong")
  assert.equal(mark('"attack"'), "right")
  assert.equal(mark('"rollType"'), "right")
  assert.equal(mark('"difficulty"'), "right")
  assert.equal(mark('"modifier"'), "kept")
})

test("a target number fault is about the difficulty, an attack target's about the attack", () => {
  const answer = answerOf({ got, bonus: "none" })!
  assert.equal(faultRow("target 12, wanted 15", answer)?.field, "difficulty")
  assert.equal(faultRow("target warehouse-thug, wanted alaric", answer)?.field, "attack")
  assert.equal(faultRow("target 12 is off the ladder", answer), null)
  assert.equal(faultRow("advantage, wanted normal", answer)?.got, "advantage")
})

test("a no-roll run shows roll: null, omits unasked bonus: none, and still flags hallucinated bonus actions", () => {
  const answer = answerOf({ got: null, bonus: "none" })!
  const fail = markedAnswer({ checks: ["perception", "investigation", "search"] }, answer, [
    "check none, wanted perception or investigation or search",
  ])
  assert.equal(fail.lines.find((l) => l.text.trimStart().startsWith('"roll"'))?.mark, "wrong")
  assert.equal(fail.lines.find((l) => l.text.trimStart().startsWith('"bonus"')), undefined)
  const pass = markedAnswer({ checks: ["none"] }, answer, [])
  assert.equal(pass.lines.find((l) => l.text.trimStart().startsWith('"roll"'))?.mark, "right")
  assert.equal(pass.lines.find((l) => l.text.trimStart().startsWith('"bonus"')), undefined)
  const extra = markedAnswer({ checks: ["none"] }, answerOf({ got: null, bonus: "second-wind" })!, [
    "bonus action second-wind, wanted none",
  ])
  assert.equal(extra.lines.find((l) => l.text.trimStart().startsWith('"bonus"'))?.mark, "wrong")
})

test("an off-floor ruling run records and grades ruling beside roll: null", () => {
  const passAns = answerOf({ got: null, bonus: "none", stoppedBy: "Not Their Spell" })!
  const pass = markedAnswer({ checks: ["none"], ruling: "Not Their Spell" }, passAns, [])
  assert.equal(pass.lines.find((l) => l.text.trimStart().startsWith('"ruling"'))?.mark, "right")
  assert.match(pass.lines.find((l) => l.text.trimStart().startsWith('"ruling"'))?.text ?? "", /"Not Their Spell"/)

  const failAns = answerOf({ got: null, bonus: "none", stoppedBy: null })!
  const fail = markedAnswer({ checks: ["none"], ruling: "Not Their Spell" }, failAns, ["ruling none, wanted Not Their Spell"])
  assert.deepEqual(fail.rows, [{ label: "Stopped By", field: "ruling", got: "none", wanted: "Not Their Spell" }])
  assert.equal(fail.lines.find((l) => l.text.trimStart().startsWith('"ruling"'))?.mark, "wrong")
  assert.match(fail.lines.find((l) => l.text.trimStart().startsWith('"ruling"'))?.text ?? "", /null/)
})

test("an exit-check probe renders and grades exitMet and condition without roll: null", () => {
  const pass = markedAnswer({ checks: ["exit-met"], expectExit: true, expectCondition: 2 }, answerOf({ got: { exitMet: true, condition: 2 }, bonus: "none" })!, [])
  assert.equal(pass.lines.find((l) => l.text.trimStart().startsWith('"roll"')), undefined)
  assert.equal(pass.lines.find((l) => l.text.trimStart().startsWith('"exitMet"'))?.mark, "right")
  assert.equal(pass.lines.find((l) => l.text.trimStart().startsWith('"condition"'))?.mark, "right")

  const fail = markedAnswer({ checks: ["stay-in-scene"], expectExit: false }, answerOf({ got: { exitMet: true, condition: 1 }, bonus: "none" })!, [
    "exit met, wanted not met",
  ])
  assert.deepEqual(fail.rows, [{ label: "Exit Met", field: "exitMet", got: "met", wanted: "not met" }])
  assert.equal(fail.lines.find((l) => l.text.trimStart().startsWith('"exitMet"'))?.mark, "wrong")
})

test("undefined answer values do not crash and raw-model grading fields mark their lines", () => {
  const safe = markedAnswer({ checks: ["none"], namedSpell: "revivify" }, { roll: null, modelCheck: "none", namedSpell: undefined }, [])
  assert.equal(safe.lines.some((l) => l.text.includes('"namedSpell"')), false)

  const probe = checkOf({ id: "sample", checks: ["cast"], modelBonus: "none", modelOffHand: "none", forbidModelSlots: [1] })
  assert.deepEqual(Object.keys(probe), ["checks", "modelBonus", "modelOffHand", "forbidModelSlots"])
  const marked = markedAnswer(probe, { cast: { spell: "mind-spike" }, modelBonus: "ice-knife", modelOffHand: "dagger", modelSlot: 1 }, [
    "model bonus ice-knife, wanted none",
    "model off-hand dagger, wanted none",
    "model slot 1, wanted not 1",
  ])
  const mark = (start: string) => marked.lines.find((l) => l.text.trimStart().startsWith(start))?.mark
  assert.equal(mark('"modelBonus"'), "wrong")
  assert.equal(mark('"modelOffHand"'), "wrong")
  assert.equal(mark('"modelSlot"'), "wrong")
  assert.deepEqual(marked.rows.map((r) => r.label), ["Model Bonus", "Model Off-Hand", "Model Slot"])
})
