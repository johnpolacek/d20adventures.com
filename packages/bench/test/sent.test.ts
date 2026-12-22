import assert from "node:assert/strict"
import { test } from "node:test"
import { excerptOf, outlineSent } from "../src/sent"

const call = [
  "",
  "",
  "Encounter Intro:",
  "Men posing as workers watch the door.",
  "Encounter Instructions:",
  "Alaric and his 3 thugs will fight.",
  "Character Context:",
  "Name: Ilya Veles",
  "",
  "",
  "You are a Dungeon Master adjudicating whether a dice roll is needed.",
  "",
  "1) First, respect the encounter instructions.",
  "",
  "IMPORTANT: There are good and evil characters.",
  "",
  "7) Otherwise, call for a roll.",
  "     Their attacks: rapier (Rapier, melee).",
  "     Who Is Here: warehouse-thug (Warehouse Thug).",
  "",
  'Action: "I thrust my rapier at the thug."',
  "",
  "Return only a JSON value matching this schema:",
  '{"type":"object","properties":{"weapon":{"type":"string","enum":["rapier"]}}}',
].join("\n")

test("a call outlines into the scene, the rules, the action and the schema", () => {
  const sent = outlineSent(call)
  assert.equal(sent.chars, call.length)
  assert.deepEqual(
    sent.sections.map((s) => [s.title, s.scene]),
    [
      ["Encounter Intro", true],
      ["Encounter Instructions", true],
      ["Character Context", true],
      ["The GM’s Job", false],
      ["Rule 1", false],
      ["Note", false],
      ["Rule 7", false],
    ]
  )
  assert.equal(sent.sections[0].excerpt, "Men posing as workers watch the door.")
  assert.equal(sent.sections[4].excerpt, "First, respect the encounter instructions.")
  assert.deepEqual(sent.sections[6].lists, [
    { label: "Their Attacks", text: "rapier (Rapier, melee)." },
    { label: "Who Is Here", text: "warehouse-thug (Warehouse Thug)." },
  ])
  assert.equal(sent.action, "I thrust my rapier at the thug.")
  assert.deepEqual(sent.schema, { type: "object", properties: { weapon: { type: "string", enum: ["rapier"] } } })
})

test("a call with no schema is refused", () => {
  assert.throws(() => outlineSent("Action: x"), /no schema/)
})

test("an excerpt is cut at a word", () => {
  assert.equal(excerptOf("one two three four", 10), "one two…")
})

test("a round-end call outlines into scene, notes, round, ways out and job", () => {
  const sent = outlineSent(
    [
      "Adventure: Welcome to Kordavos",
      "Current Encounter GM Notes:",
      "The heroes lead.",
      "",
      "This Round So Far:",
      'Lyra: "I think that is everything."',
      "",
      "Most Recent Action/Event:",
      'Lyra: "I think that is everything."',
      "",
      "Roll Context:",
      "None.",
      "",
      "Available Transition Options for 'the-harvest-festival':",
      "Transition Option 1",
      "",
      "Allowed nextEncounterId values:",
      "the-harvest-festival, clan-conflict",
      "",
      "Your Task:",
      "1. Decide from what has already happened.",
      "",
      "Return only a JSON value matching this schema:",
      '{"type":"object"}',
    ].join("\n")
  )
  assert.deepEqual(
    sent.sections.map((s) => s.title),
    ["Scene", "Encounter Instructions", "This Round So Far", "Ways Out & Pace", "The GM’s Job"]
  )
  assert.equal(sent.action, 'Lyra: "I think that is everything."')
})

test("an exit-check call outlines into ways out, notes, round so far, job and schema", () => {
  const exitCall = [
    'You keep the pace of a tabletop scene for its game master. The scene is "The Shipment".',
    "",
    "Its ways out, each with the condition that takes it:",
    "1. Lyra confirms the relic is genuine.",
    "2. Lyra declares the relic is fake.",
    "",
    "The scene's notes:",
    "Silas pays only on Lyra's word.",
    "",
    "This round so far:",
    'Lyra: "It is a fake, Silas."',
    "",
    "Has what already happened this round fully met one of the conditions? Judge only from what is told above.",
    "",
    "Return only a JSON value matching this schema:",
    '{"type":"object","properties":{"met":{"type":"boolean"},"condition":{"type":"integer"}}}',
  ].join("\n")
  const sent = outlineSent(exitCall)
  assert.deepEqual(
    sent.sections.map((s) => [s.title, s.scene]),
    [
      ["Scene & Ways Out", true],
      ["Encounter Instructions", true],
      ["This Round So Far", true],
      ["The GM’s Job", false],
    ]
  )
  assert.equal(sent.action, 'Lyra: "It is a fake, Silas."')
  assert.deepEqual(sent.schema, { type: "object", properties: { met: { type: "boolean" }, condition: { type: "integer" } } })
})
