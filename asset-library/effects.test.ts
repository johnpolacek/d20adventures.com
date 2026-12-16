import assert from "node:assert/strict"
import { existsSync } from "node:fs"
import test from "node:test"
import { spellVisualEffect } from "@d20/gm-core/story/spell-visual"
import { spells } from "@d20/srd/spells"
import { EFFECT_KINDS, ELEMENTS } from "@d20/stage/effects"
import { effectCard, effectCards, effectElement, effectImage, effectQuery, spellCoverage } from "./effects"

test("Magic Missile previews three darts and leaves the generic arcane bolt alone", () => {
  assert.equal(effectCard("bolt", "magic-missile")?.darts, 3)
  assert.equal(effectCard("bolt")?.darts, undefined)
  assert.equal(effectCard("bolt")?.examples.includes("Magic Missile"), false)
})

test("the gallery covers each Stage effect and exposes every element", () => {
  const base = effectCards.filter((card) => !card.spell)
  assert.deepEqual(
    base.map((card) => card.kind),
    EFFECT_KINDS
  )
  for (const card of base) {
    for (const element of ELEMENTS) assert.equal(effectElement(card, element), element)
    if (!card.element) assert.equal(effectElement(card, "steel"), undefined)
  }
  for (const card of effectCards) assert.ok(existsSync(new URL(`../public${effectImage(card)}`, import.meta.url)), card.name)
})

test("every SRD spell appears once and opens its mapped effect by id, including unfeatured defaults", () => {
  assert.deepEqual(
    spellCoverage.map((s) => s.id),
    spells.map((s) => s.id)
  )
  assert.deepEqual(
    spellCoverage.filter((s) => s.mapping === "missing").map((s) => s.id),
    []
  )
  for (const { id, card, featured } of spellCoverage) {
    assert.ok(card, id)
    assert.equal(effectCard(undefined, id), card)
    assert.deepEqual({ kind: card.kind, element: card.element }, spellVisualEffect(id), id)
    const query = effectQuery(card, card.element)
    assert.equal(query.get("spell"), id)
    assert.equal(query.get("effect"), card.kind)
    assert.equal(query.get("element"), card.element ?? "steel")
    assert.equal(effectCards.includes(card), featured)
    assert.equal(effectImage(card), `/effects/${featured ? id : card.kind}.webp`)
  }
  assert.equal(spellCoverage.find((s) => s.id === "identify")?.mapping, "explicit")
  assert.equal(spellCoverage.find((s) => s.id === "healing-word")?.mapping, "default")
  assert.equal(effectCard(undefined, "unknown"), undefined)
})
