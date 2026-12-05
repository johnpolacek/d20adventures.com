import assert from "node:assert/strict"
import { test } from "node:test"
import { costlyMaterial, payMaterial, valuableWords, withMaterialSpent } from "../../src/sheet/costly-materials"
import type { PackEntry } from "../../src/sheet/sheet"
import { spellById } from "../../src/sheet/spells"

const spell = (id: string) => spellById.get(id) ?? assert.fail(`no ${id}`)
const diamond = (valueCp: number, count?: number): PackEntry => ({ id: "diamond", kind: "custom", name: "Diamond", valueCp, ...(count ? { count } : {}) })
const rope: PackEntry = { id: "rope", kind: "equipment" }

test("a spell's consumed costly material is read from its SRD components, and one it keeps is not asked for yet", () => {
  assert.deepEqual(costlyMaterial(spell("revivify")), { text: "a diamond worth 300+ GP, which the spell consumes", costs: [{ copper: 30000, consumed: true }] })
  assert.equal(costlyMaterial(spell("bless")), undefined)
  assert.equal(costlyMaterial(spell("cure-wounds")), undefined)
  assert.equal(costlyMaterial(spell("chromatic-orb")), undefined)
})

test("the valuables a material is paid from are the pack's entries with a worth, by their place", () => {
  assert.deepEqual(valuableWords({ pack: [rope, diamond(30000), diamond(10000, 3)] }), ["1: Diamond (300 gp)", "2: 3 × Diamond (100 gp each)"])
})

test("Revivify is cast only with a diamond worth 300 GP, and consumes it", () => {
  const revivify = spell("revivify")
  assert.match((payMaterial({ pack: [rope] }, revivify, []) as { problem: string }).problem, /needs a diamond worth 300\+ GP, which the spell consumes, and none is carried/)
  assert.match((payMaterial({ pack: [rope] }, revivify, [0]) as { problem: string }).problem, /none is carried/)
  assert.match((payMaterial({ pack: [diamond(10000)] }, revivify, [0]) as { problem: string }).problem, /worth 100 gp/)
  assert.deepEqual(payMaterial({ pack: [rope, diamond(30000)] }, revivify, [1]), { uses: [{ index: 1, count: 1, consumed: true }] })
  // Three diamonds of 100 GP pay it together, and all three are consumed.
  assert.deepEqual(payMaterial({ pack: [diamond(10000, 3)] }, revivify, [0]), { uses: [{ index: 0, count: 3, consumed: true }] })
})

test("a part of a material the spell does not consume is weighed and kept", () => {
  // Clone: a diamond worth 1,000+ GP it consumes, and a sealable vessel worth 2,000+ GP it keeps.
  const clone = spell("clone")
  const vessel: PackEntry = { id: "vessel", kind: "custom", name: "Sealed Vessel", valueCp: 200000 }
  assert.deepEqual(costlyMaterial(clone)?.costs.map((each) => each.consumed), [true, false])
  assert.deepEqual(payMaterial({ pack: [diamond(100000), vessel] }, clone, [0, 1]), {
    uses: [
      { index: 0, count: 1, consumed: true },
      { index: 1, count: 0, consumed: false },
    ],
  })
  assert.match((payMaterial({ pack: [diamond(100000), vessel] }, clone, [0, 0]) as { problem: string }).problem, /one for each part/)
})

test("a consumed material leaves the pack, and a count is drawn down", () => {
  const one = withMaterialSpent({ pack: [rope, diamond(30000)] }, [{ index: 1, count: 1 }])
  assert.deepEqual(one.sheet.pack, [rope])
  assert.deepEqual(one.facts, ["The spell consumes the Diamond."])
  const some = withMaterialSpent({ pack: [diamond(10000, 5)] }, [{ index: 0, count: 3 }])
  assert.equal(some.sheet.pack?.[0]?.count, 2)
  assert.deepEqual(some.facts, ["The spell consumes 3 × Diamond."])
})
