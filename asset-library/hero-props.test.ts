import assert from "node:assert/strict"
import { test } from "node:test"
import { SETS } from "@d20/stage/sets"
import { markBuiltProps } from "./hero-props"

test("Library swaps keep all six anchors, both crown heights and the original flames", async () => {
  const set = structuredClone(await SETS["realm-of-myr/old-grand-library"]()) as Parameters<typeof markBuiltProps>[0]
  const other = { ...structuredClone(set), id: "another-library" }
  assert.deepEqual(markBuiltProps(other), [])
  const props = markBuiltProps(set)
  assert.deepEqual(props.map(p => [p.def.id, ...p.position, p.height]), [
    ["globe", 2.3, 0, 8.6, 1.318],
    ["candle-stand", -4.3, 0, -3.2, 1.92],
    ["candle-stand", 4.3, 0, -3.2, 1.92],
    ["candle-stand", -4.3, 0, 3.9, 1.92],
    ["candle-stand", 4.3, 0, 3.9, 1.92],
    ["candle-stand-archive", -2.3, 0, -17.5, 1.72],
  ])
  const stands = set.objects.filter(o => o.type === "candleStand")
  assert.notEqual(stands[0].materials?.wax, stands[4].materials?.wax)
  assert.ok(stands.every(o => !o.materials?.flame))
})
