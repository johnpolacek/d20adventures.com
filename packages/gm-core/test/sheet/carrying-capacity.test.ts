import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import {
  applyCarryingSpeedCap,
  carriedWeightLb,
  carryingLimits,
  carryingSummaryOf,
  coinWeightLb,
  effectiveCarrySize,
} from "../../src/sheet/carrying-capacity"
import type { Sheet } from "../../src/sheet/sheet"
import { sheetView } from "../../src/sheet/view"

const heroSheet = (path: string) =>
  (JSON.parse(readFileSync(new URL(`../../../../content/settings/realm-of-myr/adventures/${path}`, import.meta.url), "utf8")) as { sheet: Sheet }).sheet

test("SRD 5.2.1 p. 178 carrying capacity table scales by size and Strength", () => {
  assert.deepEqual(carryingLimits(10, "Tiny"), { capacityLb: 75, pushDragLiftLb: 150 })
  assert.deepEqual(carryingLimits(10, "Small"), { capacityLb: 150, pushDragLiftLb: 300 })
  assert.deepEqual(carryingLimits(16, "Medium"), { capacityLb: 240, pushDragLiftLb: 480 })
  assert.deepEqual(carryingLimits(16, "Large"), { capacityLb: 480, pushDragLiftLb: 960 })
  assert.deepEqual(carryingLimits(20, "Huge"), { capacityLb: 1200, pushDragLiftLb: 2400 })
  assert.deepEqual(carryingLimits(20, "Gargantuan"), { capacityLb: 2400, pushDragLiftLb: 4800 })
  assert.equal(effectiveCarrySize("Medium", 1), "Large")
  assert.equal(effectiveCarrySize("Medium", -1), "Small")
})

test("over-capacity caps Speed to 5 ft, over Push/Drag/Lift caps to 0 ft, and Enlarge/Reduce + Goliath Powerful Build adjust limits", () => {
  const branka = heroSheet("welcome-to-kordavos/characters/branka-stoneveil.json")
  // Premade hero starts well under carrying capacity.
  const base = carryingSummaryOf({ sheet: branka })!
  assert.equal(base.overCapacity, false)
  assert.equal(base.overMax, false)
  assert.equal(applyCarryingSpeedCap(30, base), 30)

  // Dragging extra weight above Carry (240 lb) up to Push/Drag/Lift (480 lb) caps Speed to 5 ft.
  const heavy = carryingSummaryOf({ sheet: branka }, { extraWeightLb: 250 })!
  assert.equal(heavy.overCapacity, true)
  assert.equal(heavy.overMax, false)
  assert.equal(applyCarryingSpeedCap(30, heavy), 5)

  // Over Push/Drag/Lift (>480 lb) caps Speed to 0 ft.
  const impossible = carryingSummaryOf({ sheet: branka }, { extraWeightLb: 500 })!
  assert.equal(impossible.overMax, true)
  assert.equal(applyCarryingSpeedCap(30, impossible), 0)

  // Enlarge doubles carrying capacity (Large: 480 lb), so +250 lb is no longer over capacity.
  const enlarged = carryingSummaryOf(
    { sheet: branka, spellEffects: [{ spell: "enlarge-reduce", by: "lyra", choice: "enlarge" }] },
    { extraWeightLb: 250 }
  )!
  assert.equal(enlarged.effectiveSize, "Large")
  assert.equal(enlarged.capacityLb, 480)
  assert.equal(enlarged.overCapacity, false)

  // Goliath Powerful Build (+1 size) doubles carrying capacity.
  const goliath = carryingSummaryOf({ sheet: { ...branka, species: "goliath" } })!
  assert.equal(goliath.effectiveSize, "Large")
  assert.equal(goliath.capacityLb, 480)
})

test("extradimensional containers use fixed external weight and coins use 50 coins/lb; sheetView exposes carrying", () => {
  const lyra = heroSheet("welcome-to-kordavos/characters/1749159962941.json")
  const baseWeight = carriedWeightLb(lyra)
  const withBag = carriedWeightLb({ ...lyra, items: [...(lyra.items ?? []), { id: "bag-of-holding" }] })
  assert.equal(Math.round((withBag - baseWeight) * 100) / 100, 5)
  const withHole = carriedWeightLb({ ...lyra, items: [...(lyra.items ?? []), { id: "portable-hole" }] })
  assert.equal(withHole, baseWeight)
  assert.equal(coinWeightLb(5000), 1) // 50 GP = 1 lb

  const view = sheetView(lyra)
  assert.ok(view.carrying)
  assert.equal(view.carrying?.overCapacity, false)
})
