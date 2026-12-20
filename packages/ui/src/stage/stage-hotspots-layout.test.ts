import assert from "node:assert/strict"
import test from "node:test"
import { layoutStageLabels } from "./stage-hotspots-layout"

test("layoutStageLabels separates tightly clustered labels without pushing them outside the viewport", () => {
  // Mirrors the 4 Gates of Kordavos hotspots projected from the 'queue' shot on a 1440x900 viewport.
  const pts = [
    { key: "hotspot:banner", x: 619, y: 324 },
    { key: "hotspot:ledger", x: 670, y: 351 },
    { key: "hotspot:brazier", x: 770, y: 351 },
    { key: "hotspot:cart", x: 799, y: 351 },
  ]
  const laid = layoutStageLabels(pts, { width: 1440, height: 900 })
  const values = Object.values(laid)
  assert.equal(values.length, 4)

  for (let i = 0; i < values.length; i++) {
    const a = values[i]
    assert.ok(a.x >= 96 && a.x <= 1344, `x within bounds: ${a.x}`)
    assert.ok(a.y >= 96 && a.y <= 788, `y within bounds: ${a.y}`)
    for (let j = i + 1; j < values.length; j++) {
      const b = values[j]
      const overlap = Math.abs(a.x - b.x) < 148 && Math.abs(a.y - b.y) < 34
      assert.equal(overlap, false, `labels ${i} and ${j} should not overlap: (${a.x},${a.y}) vs (${b.x},${b.y})`)
    }
  }
})

test("layoutStageLabels leaves well-separated labels at their projected positions", () => {
  const pts = [
    { key: "a", x: 300, y: 400 },
    { key: "b", x: 900, y: 400 },
  ]
  const laid = layoutStageLabels(pts, { width: 1440, height: 900 })
  assert.deepEqual(laid.a, { x: 300, y: 400 })
  assert.deepEqual(laid.b, { x: 900, y: 400 })
})

test("layoutStageLabels clamps edge coordinates inside HUD margins", () => {
  const laid = layoutStageLabels([{ key: "edge", x: 10, y: 12 }], { width: 1280, height: 800 })
  assert.deepEqual(laid.edge, { x: 96, y: 96 })
})

test("a revealed stage label stays above the growing action dock", () => {
  const placed = layoutStageLabels([{ key: "crate", x: 600, y: 670 }], { width: 1280, height: 720, dockHeight: 320 })
  assert.deepEqual(placed.crate, { x: 600, y: 400 })
})
