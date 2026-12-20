import assert from "node:assert/strict"
import { test } from "node:test"
import { COHERENCE_DIMENSIONS, coherencePrompt, coherenceVerdictSchema, judgePrompt, loadPack, roundsOf } from "../scripts/scene-judge"
import type { Save } from "./store"

test("the scene judge is told each round's place in its scene, counted over rounds in a row in one encounter", () => {
  const turn = (order: number, encounterId: string) => ({ order, encounterId, story: [], characters: [] })
  const save = { turns: [turn(1, "a"), turn(2, "b"), turn(3, "b"), turn(4, "a")] } as unknown as Save
  const rounds = roundsOf(save)
  assert.deepEqual(
    rounds.map((r) => r.sceneRound),
    [1, 1, 2, 1]
  )
  assert.match(judgePrompt("SCENE", rounds[2]), /# The round as played\n\nThis is round 2 of this scene\.\n/)
})

test("coherencePrompt formats multi-encounter continuous sequences and coherenceVerdictSchema separates confirmed failures from preferences", () => {
  const { artifacts } = loadPack("covert-cargo")
  const chars = [
    { id: "1749159962941", name: "Lyra Silvanus", type: "pc" },
    { id: "npcs-1749181492795", name: "Silas", type: "npc" },
  ]
  const save = {
    turns: [
      {
        order: 1,
        encounterId: "the-shipment",
        characters: chars,
        story: [{ kind: "line", speaker: "npcs-1749181492795", to: "1749159962941", text: "Hurry with the crate.", by: { step: "npc", character: "npcs-1749181492795" } }],
      },
      {
        order: 2,
        encounterId: "the-disturbance",
        characters: chars,
        story: [{ kind: "line", speaker: "npcs-1749181492795", to: "1749159962941", text: "Never mind.", by: { step: "npc", character: "npcs-1749181492795" } }],
      },
    ],
  } as unknown as Save

  const rounds = roundsOf(save)
  const prompt = coherencePrompt(artifacts, rounds)
  assert.match(prompt, /# The authored scene: The Shipment/)
  assert.match(prompt, /# The authored scene: The Disturbance/)
  assert.match(prompt, /## Round 1 \(the-shipment, scene round 1\)/)
  assert.match(prompt, /## Round 2 \(the-disturbance, scene round 1\)/)
  assert.match(prompt, /Hurry with the crate\./)
  assert.match(prompt, /Never mind\./)

  const parsed = coherenceVerdictSchema.parse({
    dimensions: COHERENCE_DIMENSIONS.map((dimension) => ({
      dimension,
      score: dimension === "continuity" ? 2 : 4,
      status: dimension === "continuity" ? "fail" : "pass",
      note: "Checked across the full sequence.",
    })),
    findings: [
      {
        dimension: "continuity",
        severity: "confirmed-failure",
        round: 2,
        npc: "Silas",
        quote: "Never mind.",
        why: "Silas dropped his urgent demand to Lyra without explanation.",
      },
      {
        dimension: "restraint",
        severity: "subjective-preference",
        round: 1,
        npc: "Silas",
        quote: "Hurry with the crate.",
        why: "Slightly brisk pacing preference.",
      },
    ],
    summary: "Silas pivoted abruptly across the scene transition.",
  })
  assert.equal(parsed.dimensions.length, 10)
  assert.equal(parsed.findings.filter((f) => f.severity === "confirmed-failure").length, 1)
  assert.equal(parsed.findings.filter((f) => f.severity === "subjective-preference").length, 1)
})
