import assert from "node:assert/strict"
import test from "node:test"
import type { StoryBeat } from "@d20/gm-core/story/beats"
import { stageEffects } from "./stage-effects"

const turn = { _id: "t1", characters: [{ id: "thalbern", type: "pc" }, { id: "silas", type: "npc" }, { id: "reinhard", type: "npc" }] }
const sentenceOf = () => 0

test("resolved melee roll strike overrides a mismatched reply arrow effect", () => {
  const paragraphs: { text: string; beats: StoryBeat[] }[] = [
    {
      text: "Thalbern looses an arrow.",
      beats: [
        { kind: "reply", by: { step: "reply", character: "thalbern" }, character: "thalbern", text: "attack Silas" },
        { kind: "action", by: { step: "reply", character: "thalbern" }, actor: "thalbern", target: "silas", text: "Thalbern draws his longbow.", effect: { kind: "arrow" } },
      ],
    },
    {
      text: "Shortsword hits.",
      beats: [
        { kind: "roll", by: { step: "roll", character: "thalbern" }, character: "thalbern", name: "Thalbern", check: "Shortsword", natural: 16, modifier: 5, total: 21, dc: 12, success: true, attack: { target: "silas", strike: "slash", taken: 8 } },
      ],
    },
    {
      text: "His shortsword finds Silas.",
      beats: [{ kind: "narration", by: { step: "roll", character: "thalbern" }, text: "His shortsword finds Silas." }],
    },
  ]
  const staged = stageEffects(paragraphs, turn, sentenceOf)
  const fx = staged.get(2)?.[0]
  assert.ok(fx, "expected a staged effect on the outcome paragraph")
  assert.equal(fx.beat.effect?.kind, "slash")
  assert.equal(fx.using, "Shortsword")
  assert.equal(fx.miss, false)
})

test("Shove and Grapple feature beats stage as unarmed impact effects and suppress duplicate impact beats", () => {
  const paragraphs: { text: string; beats: StoryBeat[] }[] = [
    {
      text: "Thalbern tries to throw Silas overboard.",
      beats: [
        { kind: "action", by: { step: "reply", character: "thalbern" }, actor: "thalbern", target: "silas", text: "Thalbern heaves at Silas.", gesture: "push" },
        { kind: "feature", by: { step: "roll", character: "thalbern" }, character: "thalbern", name: "Shove", text: "Thalbern uses Shove on Silas.", target: "silas" },
        { kind: "roll", by: { step: "roll", character: "thalbern" }, character: "silas", name: "Silas", check: "Dexterity Saving Throw", natural: 9, modifier: 2, total: 11, dc: 11, success: true, spell: "Shove" },
      ],
    },
    {
      text: "Reinhard shoves Thalbern.",
      beats: [
        { kind: "feature", by: { step: "npc", character: "reinhard" }, character: "reinhard", name: "Shove", text: "Reinhard uses Shove on Thalbern.", target: "thalbern" },
        { kind: "roll", by: { step: "npc", character: "reinhard" }, character: "thalbern", name: "Thalbern", check: "Dexterity Saving Throw", natural: 4, modifier: 3, total: 7, dc: 12, success: false, spell: "Shove" },
        { kind: "action", by: { step: "npc", character: "reinhard" }, actor: "reinhard", target: "thalbern", text: "Reinhard slams both hands into Thalbern.", effect: { kind: "impact" }, gesture: "push" },
      ],
    },
  ]
  const staged = stageEffects(paragraphs, turn, sentenceOf)
  const heroShove = staged.get(0) ?? []
  assert.equal(heroShove.length, 1)
  assert.equal(heroShove[0].using, "Shove")
  assert.equal(heroShove[0].beat.effect?.kind, "impact")
  assert.equal(heroShove[0].miss, true, "target succeeded on save, so shove missed/resisted")

  const npcShove = staged.get(1) ?? []
  assert.equal(npcShove.length, 1, "duplicate impact action beat on same step should be suppressed")
  assert.equal(npcShove[0].using, "Shove")
  assert.equal(npcShove[0].miss, false, "target failed save, so shove connected")
})
