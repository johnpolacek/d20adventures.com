import assert from "node:assert/strict"
import { test } from "node:test"
import { storySchema, type FeatureBeat } from "@d20/gm-core/story/beats"
import { storyParagraphs } from "@d20/gm-core/story/render"
import { introTurn, rescueIntro } from "@d20/gm-core/story/turn"
import { contact, healingGlow, mendings, recoveredAt, wrapsAfter } from "./mending"

const hero = { id: "thalbern", name: "Thalbern", type: "pc", hitPoints: 1 }
const cast = [hero, { id: "wollandora", name: "Wollandora", type: "npc", hitPoints: 44 }]
const feature: FeatureBeat = { kind: "feature", by: { step: "reply" }, character: "wollandora", name: "Cure Wounds", text: "A light." }

test("the binding and the line stay together through storage, with one recovery only for the fallen", () => {
  const { story } = introTurn([
    "{actor: wollandora, target: thalbern, posture: kneel} She kneels.",
    "{speaker: wollandora, to: thalbern} You're safe.",
  ].join("\n\n"), { cast })
  assert.deepEqual(mendings(story, cast), [])
  const saved = storySchema.parse(rescueIntro(story, [hero]))
  assert.equal(storyParagraphs(saved).length, 1)
  const [care] = mendings(saved, cast)
  assert.equal(care.label, "Bound by Wollandora")
  assert.equal(contact(care), 5.95)
  assert.equal(recoveredAt(care, -0.1), 0)
  assert.equal(recoveredAt(care, 0), 1)
  assert.ok(healingGlow(care, 0) > 0)
  assert.equal(healingGlow(care, 3), 0)
  assert.equal(wrapsAfter(saved, new Set()).has(hero.id), true)
  assert.equal(rescueIntro([], [hero])[0].kind, "feature")
})

test("a spell can restore less than it rolled, and an NPC never shows numbers", () => {
  const harm = { target: hero.id, kind: "healing" as const, amount: 14, dice: [6, 6], bonus: 2, restored: 2 }
  const patients = [{ ...hero, hitPoints: 18 }, cast[1]]
  const [spell] = mendings([{ ...feature, harm: [harm, { ...harm, target: "wollandora" }] }], patients)
  assert.equal(spell.from, 16)
  assert.equal(mendings([{ ...feature, harm: [{ ...harm, restored: 0 }, { ...harm, target: "wollandora" }] }], patients).length, 0)
  assert.equal(mendings([{ ...feature, drank: true, harm: [harm] }], patients)[0].kind, "potion")
})

test("stabilization stays at zero, hit dice fill in sequence and a long rest clears the linen", () => {
  const target = hero.id
  const [stable] = mendings([{ ...feature, recovery: { kind: "stable", target, from: 0, to: 0 } }], cast)
  assert.equal(recoveredAt(stable, 1), 0)
  assert.equal(healingGlow(stable, 0), 0)
  const short: FeatureBeat = { ...feature, recovery: { kind: "short", target, from: 1, to: 10, gains: [6, 3] } }
  const [rest] = mendings([short], cast)
  assert.deepEqual([-1, 0, 0.56].map(t => recoveredAt(rest, t)), [1, 7, 10])
  const wrapped = wrapsAfter([short], new Set())
  assert.ok(wrapped.has(target))
  wrapsAfter([{ ...feature, recovery: { kind: "long", target, from: 10, to: 18 } }], wrapped)
  assert.equal(wrapped.size, 0)
})

test("a natural 20 wakes the hero without applying a dressing or casting a spell", () => {
  const [care] = mendings([{
    kind: "roll", by: { step: "roll" }, character: hero.id, name: hero.name, check: "Death Saving Throw",
    natural: 20, modifier: 0, total: 20, dc: 10, success: true, deathSave: { successes: 0, failures: 0, fate: "revived" },
  }], cast)
  assert.equal(care.kind, "wake")
  assert.equal(recoveredAt(care, 0), 1)
  assert.ok(!care.binds)
  assert.equal(healingGlow(care, 0), 0)
})
