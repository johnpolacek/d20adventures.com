import assert from "node:assert/strict"
import { test } from "node:test"
import { answerOf, checkOf, faultRow, markedAnswer } from "../src/answer"

const probe = { id: "inspire-and-thrust", hero: "ilya-veles", checks: ["attack"], attack: { weapon: "rapier", target: "warehouse-thug" }, bonus: { feature: "bard-bardic-inspiration", target: "branka-stoneveil" } }
const got = { attack: { weapon: "rapier", target: "warehouse-thug" }, rollType: "Rapier", difficulty: 12, modifier: 2, mode: "normal" }

test("a check keeps only the fields that grade a ruling", () => {
  assert.deepEqual(Object.keys(checkOf(probe)), ["checks", "attack", "bonus"])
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
