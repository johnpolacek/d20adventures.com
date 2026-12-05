import assert from "node:assert/strict"
import { test } from "node:test"
import { costlyMaterial, packSpends, payMaterial, valuableWords, withMaterialSpent } from "../../src/sheet/costly-materials"
import type { PackEntry } from "../../src/sheet/sheet"
import { spellById } from "../../src/sheet/spells"

const spell = (id: string) => spellById.get(id) ?? assert.fail(`no ${id}`)
const diamond = (valueCp: number, count?: number): PackEntry => ({ id: "diamond", kind: "custom", name: "Diamond", valueCp, ...(count ? { count } : {}) })
const letter: PackEntry = { id: "letter", kind: "custom", name: "Sealed Letter" }
const problem = (paid: ReturnType<typeof payMaterial>) => ("problem" in paid ? paid.problem : assert.fail("paid"))

test("a spell's costly material is read from its SRD components, kept or consumed, and one with no cost is none", () => {
  assert.deepEqual(costlyMaterial(spell("revivify")), { text: "a diamond worth 300+ GP, which the spell consumes", costs: [{ copper: 30000, consumed: true }] })
  assert.deepEqual(costlyMaterial(spell("bless"))?.costs, [{ copper: 500, consumed: false }])
  assert.equal(costlyMaterial(spell("cure-wounds")), undefined)
})

test("what a hero carries is numbered: the pack by its places, then weapons, coins and the story's Equipment", () => {
  const amulet: PackEntry = { id: "amulet", kind: "equipment" }
  const hero = { sheet: { pack: [letter, diamond(30000), diamond(10000, 3), amulet], weapons: ["club", "dagger"], copper: 1500 }, equipment: [{ name: "Bronze Compass-Star", description: "A holy symbol" }] }
  assert.deepEqual(valuableWords(hero), [
    "1: Diamond (300 gp)",
    "2: 3 × Diamond (100 gp each)",
    "3: Amulet (5 gp)",
    "4: Club (1 sp)",
    "5: Dagger (2 gp)",
    "6: Coins (15 gp in all)",
    "7: Bronze Compass-Star (Equipment, worth not kept)",
  ])
})

test("Revivify is cast only with a diamond worth 300 GP from the pack, and consumes it", () => {
  const revivify = spell("revivify")
  assert.match(problem(payMaterial({ sheet: { pack: [letter] } }, revivify, [])), /needs a diamond worth 300\+ GP, which the spell consumes, and none is carried/)
  assert.match(problem(payMaterial({ sheet: { pack: [letter] } }, revivify, [0])), /none is carried/)
  assert.match(problem(payMaterial({ sheet: { pack: [diamond(10000)] } }, revivify, [0])), /worth 100 gp/)
  const paid = payMaterial({ sheet: { pack: [letter, diamond(30000)] } }, revivify, [1])
  assert.deepEqual(paid, { uses: [{ from: { pack: 1 }, count: 1, consumed: true }] })
  assert.deepEqual(packSpends("uses" in paid ? paid.uses : []), [{ index: 1, count: 1 }])
  // Three diamonds of 100 GP pay it together, and all three are consumed.
  assert.deepEqual(payMaterial({ sheet: { pack: [diamond(10000, 3)] } }, revivify, [0]), { uses: [{ from: { pack: 0 }, count: 3, consumed: true }] })
  // Coins and story gear never pay a material the spell consumes.
  assert.match(problem(payMaterial({ sheet: { copper: 50000 } }, revivify, [0])), /not one the pack carries/)
  assert.match(problem(payMaterial({ equipment: [{ name: "Diamond" }] }, revivify, [0])), /not one the pack carries/)
})

test("a material the spell keeps is paid by a valued thing worth enough, or by story gear on the game master's reading", () => {
  const bless = spell("bless")
  assert.deepEqual(payMaterial({ sheet: { pack: [{ id: "amulet", kind: "equipment" }] } }, bless, [0]), { uses: [{ from: { pack: 0 }, count: 0, consumed: false }] })
  assert.deepEqual(payMaterial({ equipment: [{ name: "Bronze Compass-Star" }] }, bless, [0]), { uses: [{ from: { gear: 0 }, count: 0, consumed: false }] })
  assert.match(problem(payMaterial({ sheet: { pack: [{ id: "charm", kind: "custom", name: "Tin Charm", valueCp: 100 }] } }, bless, [0])), /worth 1 gp/)
  assert.match(problem(payMaterial({}, bless, [])), /none is carried/)
  // True Strike's weapon worth 1+ CP, and Detect Thoughts' Copper Piece from the purse.
  assert.deepEqual(payMaterial({ sheet: { weapons: ["dagger"] } }, spell("true-strike"), [0]), { uses: [{ from: { weapon: "dagger" }, count: 0, consumed: false }] })
  assert.deepEqual(payMaterial({ sheet: { copper: 3 } }, spell("detect-thoughts"), [0]), { uses: [{ from: { purse: true }, count: 0, consumed: false }] })
  assert.match(problem(payMaterial({ sheet: { copper: 300 } }, spell("chromatic-orb"), [0])), /has 3 gp in coin/)
})

test("a part of a material the spell does not consume is weighed and kept", () => {
  // Clone: a diamond worth 1,000+ GP it consumes, and a sealable vessel worth 2,000+ GP it keeps.
  const clone = spell("clone")
  const vessel: PackEntry = { id: "vessel", kind: "custom", name: "Sealed Vessel", valueCp: 200000 }
  assert.deepEqual(payMaterial({ sheet: { pack: [diamond(100000), vessel] } }, clone, [0, 1]), {
    uses: [
      { from: { pack: 0 }, count: 1, consumed: true },
      { from: { pack: 1 }, count: 0, consumed: false },
    ],
  })
  assert.match(problem(payMaterial({ sheet: { pack: [diamond(100000), vessel] } }, clone, [0, 0])), /one for each part/)
})

test("a consumed material leaves the pack, and a count is drawn down", () => {
  const one = withMaterialSpent({ pack: [letter, diamond(30000)] }, [{ index: 1, count: 1 }])
  assert.deepEqual(one.sheet.pack, [letter])
  assert.deepEqual(one.facts, ["The spell consumes the Diamond."])
  const some = withMaterialSpent({ pack: [diamond(10000, 5)] }, [{ index: 0, count: 3 }])
  assert.equal(some.sheet.pack?.[0]?.count, 2)
  assert.deepEqual(some.facts, ["The spell consumes 3 × Diamond."])
})
