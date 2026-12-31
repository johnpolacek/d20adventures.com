import assert from "node:assert/strict"
import { test } from "node:test"
import { quietProgressionSchema, wikiEncounterProgressionSchema } from "../../src/orchestration/advance-turn"
import { emptyPartyPack } from "../../src/sheet/party-pack"
import { type Payment, purseWords, takePayments } from "../../src/sheet/payments"
import type { TurnCharacter } from "../../src/types/adventure"

const hero = (id: string, name: string, copper?: number, more: object = {}) => ({ id, name, type: "pc", hitPoints: 10, sheet: { copper }, ...more }) as unknown as TurnCharacter
const guard = { id: "guard", name: "Blackthorn Guard", type: "npc", hitPoints: 10, sheet: { copper: 500 } } as unknown as TurnCharacter
const pays = (from: string, amount: number, unit: Payment["unit"] = "gp", to = "guard"): Payment => ({ from, to, amount, unit })
const take = (payments: Payment[], characters: TurnCharacter[], shared?: number) => {
  const { characters: after, partyPack, beats } = takePayments({ payments, characters, partyPack: shared === undefined ? undefined : { ...emptyPartyPack(), copper: shared } })
  return { purses: Object.fromEntries(after.map((c) => [c.id, c.sheet?.copper])), shared: partyPack?.copper, told: beats.map((b) => b.kind === "feature" && b.text) }
}

test("a bribe leaves the purse of the hero who paid it, told once however many coins it took", () => {
  const cast = [hero("ilya", "Ilya Veles", 2700), hero("yeva", "Yeva Softstep", 50), guard]
  assert.deepEqual(take([pays("ilya", 5), pays("ilya", 5)], cast), { purses: { ilya: 1700, yeva: 50, guard: 500 }, shared: undefined, told: ["Ilya Veles pays 10 gp."] })
  assert.deepEqual(take([pays("ilya", 3, "sp"), pays("yeva", 3, "sp")], cast).told, ["Ilya Veles pays 3 sp.", "Yeva Softstep pays 3 sp."])
  assert.equal(cast[0].sheet?.copper, 2700, "the characters handed in are left as they were")
})

test("the Party Pack covers what a purse cannot, and no one pays more than there is", () => {
  const cast = [hero("ilya", "Ilya Veles", 300), hero("yeva", "Yeva Softstep")]
  assert.deepEqual(take([pays("ilya", 10)], cast, 1000), { purses: { ilya: 0, yeva: undefined }, shared: 300, told: ["Ilya Veles pays 10 gp, 7 gp of it from the Party Pack."] })
  assert.deepEqual(take([pays("yeva", 2)], cast, 1000), { purses: { ilya: 300, yeva: 0 }, shared: 800, told: ["Yeva Softstep pays 2 gp, all of it from the Party Pack."] })
  assert.deepEqual(take([pays("ilya", 10)], cast), { purses: { ilya: 0, yeva: undefined }, shared: undefined, told: ["Ilya Veles pays 3 gp."] })
  assert.deepEqual(take([pays("yeva", 2)], cast), { purses: { ilya: 300, yeva: undefined }, shared: undefined, told: [] })
})

test("coins given to another hero go into their purse", () => {
  const cast = [hero("ilya", "Ilya Veles", 2700), hero("yeva", "Yeva Softstep", 50)]
  assert.deepEqual(take([pays("ilya", 2, "gp", "yeva")], cast), { purses: { ilya: 2500, yeva: 250 }, shared: undefined, told: ["Ilya Veles gives Yeva Softstep 2 gp."] })
})

test("nothing is taken from an NPC, a dead hero, a stranger to the scene or a hero paying themselves", () => {
  const cast = [hero("ilya", "Ilya Veles", 2700), hero("lost", "Lost Hero", 900, { hitPoints: 0, dead: true }), guard]
  assert.deepEqual(take([pays("guard", 1, "gp", "ilya"), pays("lost", 1), pays("nobody", 1), pays("ilya", 1, "gp", "ilya")], cast), {
    purses: { ilya: 2700, lost: 900, guard: 500 }, shared: undefined, told: [],
  })
  assert.deepEqual(take([], cast).told, [])
})

test("the GM is told what each living hero can pay with, or nothing when no one has a coin", () => {
  const cast = [hero("ilya", "Ilya Veles", 2750), hero("yeva", "Yeva Softstep"), guard]
  assert.equal(purseWords(cast), "Ilya Veles (ilya) 27 gp 5 sp, Yeva Softstep (yeva) 0 cp.")
  assert.equal(purseWords([cast[1], guard], { ...emptyPartyPack(), copper: 400 }), "Yeva Softstep (yeva) 0 cp, and 4 gp in the Party Pack they share.")
  assert.equal(purseWords([cast[1], guard]), undefined)
})

test("both round ends read payments, and one they cannot read costs no one a coin or a round", () => {
  for (const schema of [wikiEncounterProgressionSchema, quietProgressionSchema]) {
    const read = (payments: unknown) => schema.parse({ nextEncounterId: "here", beats: [], payments }).payments
    assert.deepEqual(read([pays("ilya", 10)]), [pays("ilya", 10)])
    assert.equal(read([{ from: "ilya", to: "guard", amount: -10, unit: "gp" }]), undefined)
    assert.equal(read("ten gold"), undefined)
    assert.equal(read(undefined), undefined)
  }
})
