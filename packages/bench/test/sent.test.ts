import assert from "node:assert/strict"
import { test } from "node:test"
import { excerptOf, outlineSent } from "../src/sent"

const sceneLines = [
  "Encounter Intro:",
  "Men posing as workers watch the door.",
  "Encounter Instructions:",
  "Alaric and his 3 thugs will fight.",
  "1) Alaric shouts first.",
  "Scene lighting: Bright Light.",
  "Recent Narrative Context:",
  "Ilya steps in.",
  "Character Context:",
  "Name: Ilya Veles",
]
const ruleLines = ["You are a Dungeon Master adjudicating whether a dice roll is needed.", "", "1) First, respect the encounter instructions.", "", "IMPORTANT: There are good and evil characters.", "", "7) Otherwise, call for a roll."]
const lists = ["     Their attacks: rapier (Rapier, melee).", "     Who Is Here: warehouse-thug (Warehouse Thug)."]
const tail = ["", 'Action: "I thrust my rapier at the thug."', "", "Return only a JSON value matching this schema:", '{"type":"object","properties":{"weapon":{"type":"string","enum":["rapier"]}}}']
const seen = [
  { label: "Their Attacks", text: "rapier (Rapier, melee)." },
  { label: "Who Is Here", text: "warehouse-thug (Warehouse Thug)." },
]

test("a call outlines into the rules, the scene after them, the action and the schema", () => {
  const call = [...ruleLines, "", ...sceneLines, "", "Actor Menus & Current Scene Details:", ...lists, ...tail].join("\n")
  const sent = outlineSent(call)
  assert.equal(sent.chars, call.length)
  assert.deepEqual(
    sent.sections.map((s) => [s.title, s.scene]),
    [
      ["The GM’s Job", false],
      ["Rule 1", false],
      ["Note", false],
      ["Rule 7", false],
      ["Encounter Intro", true],
      // A numbered line in the scene's own notes is no rule.
      ["Encounter Instructions", true],
      ["Recent Narrative Context", true],
      ["Character Context", true],
      ["Actor Menus & Current Scene Details", true],
    ]
  )
  assert.equal(sent.sections[1].excerpt, "First, respect the encounter instructions.")
  assert.equal(sent.sections[3].excerpt, "Otherwise, call for a roll.")
  assert.equal(sent.sections[4].excerpt, "Men posing as workers watch the door.")
  assert.deepEqual(sent.sections[8].lists, seen)
  assert.equal(sent.action, "I thrust my rapier at the thug.")
  assert.deepEqual(sent.schema, { type: "object", properties: { weapon: { type: "string", enum: ["rapier"] } } })
})

test("an older call, with its scene before the rules, outlines the same", () => {
  const sent = outlineSent([...sceneLines, "", ...ruleLines, ...lists, ...tail].join("\n"))
  assert.deepEqual(
    sent.sections.map((s) => [s.title, s.scene]),
    [
      ["Encounter Intro", true],
      ["Encounter Instructions", true],
      ["Recent Narrative Context", true],
      ["Character Context", true],
      ["The GM’s Job", false],
      ["Rule 1", false],
      ["Note", false],
      ["Rule 7", false],
    ]
  )
  assert.deepEqual(sent.sections[7].lists, seen)
})

test("a call whose scene cannot be found is refused, not shown as rules", () => {
  assert.throws(() => outlineSent([...ruleLines, ...tail].join("\n")), /no scene/)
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

const saved = "\n\nCURRENT SAVED CHARACTER STATE (authoritative, after already resolved actions):\n"
const state = '[{"id":"ilya","name":"Ilya Veles","hitPoints":9}]\nDead: Warehouse Thug.'

test("the characters' saved state after an action's prompt is its own section, and no part of the action", () => {
  const call = [...ruleLines, "", ...sceneLines, "", "Actor Menus & Current Scene Details:", ...lists, ...tail].join("\n")
  const plain = outlineSent(call)
  const played = call.replace("\n\nReturn only", `${saved}${state}\n\nReturn only`)
  const sent = outlineSent(played)
  assert.equal(sent.action, "I thrust my rapier at the thug.")
  assert.equal(sent.chars, played.length)
  assert.deepEqual(sent.sections, [...plain.sections, { title: "Saved Character State", scene: true, chars: state.length, excerpt: state.replace("\n", " "), lists: [] }])
  assert.deepEqual(sent.schema, plain.schema)
})

test("the rules for changing the saved state, at a round's end, stand apart from the state", () => {
  const call = [...ruleLines, "", ...sceneLines, ...tail].join("\n")
  const rules = "Use exact character IDs and existing item/effect/spell names. State patches describe only additional changes."
  const { sections } = outlineSent(call.replace("\n\nReturn only", `${saved}${state}\n${rules}\n\nReturn only`))
  assert.deepEqual(
    sections.slice(-2).map((s) => [s.title, s.scene, s.excerpt]),
    [
      ["Saved Character State", true, state.replace("\n", " ")],
      ["Changing Saved State", false, rules],
    ]
  )
})

test("a judged scene's judge outlines into the scene, the round by beat and its questions", () => {
  const sent = outlineSent(
    [
      "You are the judge of a tabletop scene. You say what has happened in it.",
      "",
      'The scene is "The Shipment".',
      "",
      "This round so far, by beat:",
      '1. Silas: "Well?"',
      '2. Lyra: "It is a fake."',
      "",
      "Your questions:",
      "- lyraVerdict: What has Lyra told Silas the crate is?",
      "",
      "Return only a JSON value matching this schema:",
      '{"type":"object"}',
    ].join("\n")
  )
  assert.deepEqual(
    sent.sections.map((s) => s.title),
    ["Scene", "This Round So Far", "The Judge’s Questions"]
  )
  assert.equal(sent.action, '2. Lyra: "It is a fake."')
})
