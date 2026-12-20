import assert from "node:assert/strict"
import { existsSync, readFileSync } from "node:fs"
import test from "node:test"
import { spellVisualEffect } from "@d20/gm-core/story/spell-visual"
import { spells } from "@d20/srd/spells"
import { EFFECT_KINDS, ELEMENTS } from "@d20/stage/effects"
import { effectCard, effectCards, effectElement, effectImage, effectQuery, effectGroups, matchesEffect, spellCoverage } from "./effects"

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

test("every SRD spell appears once and opens its mapped effect by id, with its own artwork", () => {
  assert.deepEqual(
    spellCoverage.map((s) => s.id),
    spells.map((s) => s.id)
  )
  assert.deepEqual(
    spellCoverage.filter((s) => s.mapping === "missing").map((s) => s.id),
    []
  )
  assert.equal(effectCards.length, EFFECT_KINDS.length + spells.length)
  const directions = new Set<string>()
  const images = new Set<string>()
  for (const { id, card, mapping, school } of spellCoverage) {
    assert.ok(card, id)
    assert.equal(effectCard(undefined, id), card)
    assert.deepEqual({ kind: card.kind, element: card.element }, spellVisualEffect(id), id)
    const query = effectQuery(card, card.element)
    assert.equal(query.get("spell"), id)
    assert.equal(query.get("effect"), card.kind)
    assert.equal(query.get("element"), card.element ?? "steel")
    assert.ok(effectCards.includes(card))
    assert.ok(effectGroups.includes(card.group))
    assert.ok(matchesEffect(card, school))
    assert.ok(matchesEffect(card, id))
    assert.equal(mapping, "explicit")
    assert.ok(card.signature)
    const { kind, element, motion, mark, count } = card.signature
    const key = [kind, element, motion, mark, count].join("/")
    assert.ok(!directions.has(key), id)
    directions.add(key)
    const data = readFileSync(new URL(`../public${effectImage(card)}`, import.meta.url))
    assert.equal(data.toString("ascii", 8, 12), "WEBP")
    images.add(data.toString("base64"))
    assert.equal(effectImage(card), `/effects/${id}.webp`)
  }
  assert.equal(spellCoverage.find((s) => s.id === "identify")?.mapping, "explicit")
  assert.equal(images.size, spells.length)
  assert.equal(effectCard(undefined, "unknown"), undefined)
})

test("every preview plays on Stage at high and mobile quality and frees its spell geometry on replay", async () => {
  const { Effects } = await import("@d20/stage/effects")
  const { PerspectiveCamera, Vector3 } = await import("three")
  const camera = new PerspectiveCamera()
  camera.position.set(1, 2, 4)
  const fx = new Effects({ camera, hit() {} })
  fx.warmed()
  const from = { at: new Vector3(-1, 3.2, 0), floor: 2, hand: true }
  const target = { at: new Vector3(1, 4.1, 0), floor: 3, height: 1.9, id: "mark" }
  try {
    for (const tier of ["mobile", "high"] as const) {
      fx.setTier(tier)
      for (const { id, card } of spellCoverage) {
        assert.ok(card?.signature, id)
        const play = () =>
          card.darts
            ? fx.magicMissile(from, Array(card.darts).fill(target), card.element)
            : fx.play(card.kind, from, target, card.element, undefined, card.signature)
        const done = play()
        assert.ok(fx.hasActive(), id)
        for (let frame = 0; frame < 55; frame++) {
          fx.update(0.05)
          await Promise.resolve()
          if (frame !== 12 || card.darts || card.signature.motion === "scan") continue
          if (id === "fireball") {
            assert.equal(card.signature.motion, "fireball")
            assert.equal(fx.group.getObjectByName("spell-traces"), undefined)
            const volume = fx.group.getObjectByName("fireball:volume") as import("three").Mesh
            assert.ok(volume.visible && volume.position.equals(target.at))
            for (const attr of Object.values(volume.geometry.attributes)) assert.ok(attr.array.every(Number.isFinite))
            continue
          }
          const root = fx.group.getObjectByName("spell-traces")
          assert.ok(root?.visible, id)
          assert.equal(root.position.y, target.floor, id)
          if (card.signature.motion !== "double") assert.ok(root.children[1].position.y >= target.height + 0.33, id)
          const field = root.children[0] as import("three").Mesh
          const points = field.geometry.getAttribute("position")
          assert.ok(points.count > 0 && points.array.every(Number.isFinite), id)
        }
        assert.equal(fx.hasActive(), false, id)
        await done
        assert.equal(fx.group.children.length, 2, id)
        const cancelled = play()
        fx.update(0.1)
        fx.clear()
        await cancelled
        assert.equal(fx.group.children.length, 2, id)
        assert.equal(fx.light.intensity, 0, id)
      }
    }
  } finally {
    fx.dispose()
  }
})
