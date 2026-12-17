import assert from "node:assert/strict"
import { test } from "node:test"
import { closeWeb, newHandRepair } from "./webbing"

const rim: [number, number][] = [[0, 1], [1, 2], [2, 3], [3, 0]]
const points = [[0, 0, 0], [1, 0, 0], [1, 1, 1], [0, 1, 0]]
const point = (i: number) => points[i]

test("a web closes once with opposite winding, avoiding an occupied diagonal", () => {
  const kept = rim.flatMap(([a, b]) => [a, b, 4])
  for (let i = 5; i < 40; i++) kept.push(0, i, i + 1)
  // Block the shorter diagonal from 1 to 3, and add one unrelated island.
  kept.push(1, 3, 41, 42, 43, 44)
  const cut = [...kept, 45, 46, 47]
  const { patch, skin, fragments } = closeWeb(cut, [...rim, [45, 46], [46, 47], [47, 45]], String, point)
  assert.deepEqual(skin, kept)
  assert.equal(fragments, 3)
  assert.equal(patch.length, 6)
  const edges = patch.map((a, i) => [a, patch[i % 3 === 2 ? i - 2 : i + 1]].join(","))
  for (const [a, b] of rim) assert(edges.includes([b, a].join(",")))
  assert(edges.includes("0,2") && edges.includes("2,0"))
})

test("an ambiguous web stops the repair", () => {
  assert.throws(() => closeWeb([], [...rim, [2, 1]], String, point), /Branched/)
  assert.throws(() => closeWeb([], rim.slice(1), String, point), /Open/)
})

test("only new full-detail Hi3D humans default to mending a cut web", () => {
  const brief = { maker: "hi3d" }
  assert.ok(newHandRepair(brief))
  for (const other of [{ creature: true }, { rig: "bird" }, { stance: "four" }, { trialOf: "old" }, { variantOf: "old" }, { body: "old" }, { low: {} }, { maker: "rodin" }]) {
    assert.equal(newHandRepair({ ...brief, ...other }), false)
  }
  assert.equal(newHandRepair({ ...brief, handRepair: false }), false)
})
