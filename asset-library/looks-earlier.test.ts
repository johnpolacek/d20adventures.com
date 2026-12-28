import assert from "node:assert/strict"
import { test } from "node:test"
import { parseSet } from "@d20/stage/spec/build"
import { SETS } from "@d20/stage/sets"
import { LOOKS } from "./looks"
import { earlierLook } from "./looks-earlier"
import { playedSet } from "./play"

test("the heroes' three places still build as they stood on December 27, with plain figures", async () => {
  for (const place of ["kordavos-south-gate", "mordava-river-pier", "valkarr-forest-trail"]) {
    const key = `realm-of-myr/${place}`
    const before = earlierLook(key, "2026-12-27")
    assert.ok(before?.plainFigures, key)
    assert.ok(!LOOKS[key].plainFigures, key)
    parseSet(await playedSet(await SETS[key](), before))
  }
})

test("the Gates kept the set's own table and fence until then", async () => {
  const key = "realm-of-myr/kordavos-south-gate"
  const types = async (look: (typeof LOOKS)[string]) => new Set(((await playedSet(await SETS[key](), look)).objects as { type: string }[]).map((o) => o.type))
  const [before, now] = [await types(earlierLook(key, "2026-12-27")!), await types(LOOKS[key])]
  for (const type of ["ledgerTable", "barrier"]) assert.ok(before.has(type) && !now.has(type), type)
  for (const type of ["cellDesk", "fairBarrier"]) assert.ok(now.has(type) && !before.has(type), type)
})
