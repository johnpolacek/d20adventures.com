import assert from "node:assert/strict"
import { test } from "node:test"
import { emptyWhole, type LiveTable, takeLive, takePast, tableKey, type Whole } from "./whole-table"

type Turn = { _id: string; order: number; text: string }
type Table = Omit<LiveTable, "turns" | "turn"> & { turns: Turn[]; turn: Turn | null }

const turn = (order: number, text = "final"): Turn => ({ _id: `t${order}`, order, text })
const live = (order: number, viewerKey = "lyra", first = 1): Table => ({
  adventure: { _id: "game" },
  turn: turn(order, "open"),
  turns: [...(order > first ? [turn(order - 1)] : []), turn(order, "open")],
  viewerKey,
})
const orders = (whole: Whole<Table>) => whole.table?.turns.map((t) => t.order)
const fill = (whole: Whole<Table>, viewer = "lyra") => {
  const gap = whole.missing!
  const turns = Array.from({ length: 200 }, (_, i) => turn(i + 1)).filter((t) => t.order >= gap.from && t.order < gap.before)
  return takePast(whole, tableKey({ adventure: { _id: "game" }, viewerKey: viewer }), gap, turns)
}

test("a game followed from its first turn never fetches one, and keeps each as it was left", () => {
  let whole = emptyWhole<Table>()
  for (let order = 1; order <= 6; order++) {
    whole = takeLive(whole, live(order))
    assert.equal(whole.missing, null)
    assert.deepEqual(orders(whole), Array.from({ length: order }, (_, i) => i + 1))
    assert.ok(whole.table!.turns.slice(0, -1).every((t) => t.text === "final"))
  }
})

test("a game opened midway shows once its earlier turns are in, and asks for them only once", () => {
  let whole = takeLive(emptyWhole<Table>(), live(5))
  assert.equal(whole.table, null)
  assert.equal(whole.missing?.before, 4)
  whole = fill(whole)
  assert.deepEqual(orders(whole), [1, 2, 3, 4, 5])
  whole = takeLive(whole, live(6))
  assert.equal(whole.missing, null)
  assert.deepEqual(orders(whole), [1, 2, 3, 4, 5, 6])
})

test("a page that slept through turns keeps its last table up and fetches only the gap", () => {
  let whole = fill(takeLive(emptyWhole<Table>(), live(5)))
  whole = takeLive(whole, live(9))
  assert.deepEqual(orders(whole), [1, 2, 3, 4, 5])
  assert.deepEqual(whole.missing, { from: 5, before: 8 })
  whole = fill(whole)
  assert.deepEqual(orders(whole), [1, 2, 3, 4, 5, 6, 7, 8, 9])
  // Turn 5 was open when the page last saw it. The fetched one is as the game left it.
  assert.equal(whole.table!.turns[4].text, "final")
})

test("a changed seat asks for every turn again and shows none filtered for the old one", () => {
  const before = fill(takeLive(emptyWhole<Table>(), live(5)))
  const whole = takeLive(before, live(5, "lyra,poppen"))
  assert.equal(whole.table, null)
  assert.equal(whole.missing?.before, 4)
  // Turns asked for by the old seat are not taken.
  assert.equal(fill(whole), whole)
  assert.deepEqual(orders(fill(whole, "lyra,poppen")), [1, 2, 3, 4, 5])
})

test("a table that moves on while a gap is fetched takes it in and asks for the rest", () => {
  const asked = takeLive(emptyWhole<Table>(), live(5))
  const gap = asked.missing!
  const moved = takeLive(asked, live(8))
  const partly = takePast(moved, "game lyra", { from: gap.from, before: gap.before }, [turn(1), turn(2), turn(3)])
  assert.equal(partly.table, null)
  assert.deepEqual(orders(fill(partly)), [1, 2, 3, 4, 5, 6, 7, 8])
})

test("a table without its turns, a refused one and a game not begun show as they did", () => {
  const whole = fill(takeLive(emptyWhole<Table>(), live(5)))
  assert.equal(takeLive(whole, null).table, null)
  const waiting: Table = { adventure: { _id: "game" }, turn: null, turns: [], viewerKey: "lyra" }
  assert.equal(takeLive(emptyWhole<Table>(), waiting).table, waiting)
})
