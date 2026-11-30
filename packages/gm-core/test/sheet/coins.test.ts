import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { copperPer, costToCopper, formatCopper, splitCopper, startingCopperFor, toCopper } from "../../src/sheet/coins"
import { autoCreate, createSheet } from "../../src/sheet/create"
import { addPackEntries, emptyPartyPack, formatCopperPlain, isPartyPackEmpty, normalizePartyPack, removePackEntryAt } from "../../src/sheet/party-pack"
import { packEntrySchema, partyPackSchema, type Sheet, sheetSchema, weaponCoatingSchema } from "../../src/sheet/sheet"

test("SRD coin conversion rates and formatting match 5.2.1 currency rules", () => {
  assert.equal(copperPer("cp"), 1)
  assert.equal(copperPer("sp"), 10)
  assert.equal(copperPer("ep"), 50)
  assert.equal(copperPer("gp"), 100)
  assert.equal(copperPer("pp"), 1000)

  assert.equal(toCopper(14, "gp"), 1400)
  assert.equal(costToCopper({ amount: 5, unit: "sp" }), 50)
  assert.equal(costToCopper({ amount: 2, unit: "pp" }), 2000)
  assert.equal(costToCopper(undefined), 0)

  assert.deepEqual(splitCopper(1452), { gp: 14, sp: 5, cp: 2 })
  assert.equal(formatCopper(0), "0 cp")
  assert.equal(formatCopper(2), "2 cp")
  assert.equal(formatCopper(50), "5 sp")
  assert.equal(formatCopper(4000), "40 gp")
  assert.equal(formatCopper(1450), "14 gp 5 sp")
  assert.equal(formatCopper(1452), "14 gp 5 sp 2 cp")
  assert.equal(formatCopperPlain(1452), "14 gp 5 sp 2 cp")
})

test("createSheet seeds starting coin from SRD class + background starting equipment", () => {
  // Cleric (Option A: 7 gp) + Acolyte (Option A: 8 gp) = 15 gp = 1500 cp.
  assert.equal(startingCopperFor("acolyte"), 800)
  assert.equal(startingCopperFor("acolyte", "cleric"), 1500)
  assert.equal(startingCopperFor("soldier", "fighter"), 1800)
  assert.equal(startingCopperFor("criminal", "rogue"), 2400)
  assert.equal(startingCopperFor("sage", "wizard"), 1300)

  const pick = { class: "cleric", species: "elf", background: "acolyte" } as const
  const result = createSheet(pick, autoCreate(pick))
  if ("problems" in result) assert.fail(result.problems.join("; "))
  assert.equal(result.sheet.copper, 1500)
  assert.ok(sheetSchema.safeParse(result.sheet).success)
})

test("premade hero sheets carry valid starting coin matching their SRD background and class", () => {
  const branka = JSON.parse(readFileSync(new URL("../../../../content/settings/realm-of-myr/adventures/welcome-to-kordavos/characters/branka-stoneveil.json", import.meta.url), "utf8")) as { sheet: Sheet }
  assert.equal(branka.sheet.copper, startingCopperFor("soldier", "fighter"))
  assert.ok(sheetSchema.safeParse(branka.sheet).success)

  const milos = JSON.parse(readFileSync(new URL("../../../../content/settings/realm-of-myr/adventures/welcome-to-kordavos/characters/milos-radan.json", import.meta.url), "utf8")) as { sheet: Sheet }
  assert.equal(milos.sheet.copper, startingCopperFor("acolyte", "cleric"))
  assert.ok(sheetSchema.safeParse(milos.sheet).success)
})

test("packEntry, weaponCoating, and partyPack schemas validate and stack cleanly", () => {
  const entry = packEntrySchema.parse({ id: "thieves-tools" })
  assert.deepEqual(entry, { id: "thieves-tools", kind: "equipment" })

  const custom = packEntrySchema.parse({
    id: "asterian-blue-sapphire",
    kind: "custom",
    name: "Asterian-Cut Blue Sapphire",
    valueCp: 4000,
  })
  assert.equal(custom.kind, "custom")

  const coating = weaponCoatingSchema.parse({ poisonId: "basic-poison", hitsLeft: 1, expiresAtOrder: 5 })
  assert.equal(coating.hitsLeft, 1)

  const pack = partyPackSchema.parse({ copper: 250, gear: [entry, custom], items: [{ id: "ring-of-protection" }] })
  assert.equal(pack.copper, 250)

  assert.equal(isPartyPackEmpty(emptyPartyPack()), true)
  assert.equal(isPartyPackEmpty(normalizePartyPack(pack)), false)

  const stacked = addPackEntries([{ id: "basic-poison", kind: "poison" }], [{ id: "basic-poison", kind: "poison", count: 2 }])
  assert.deepEqual(stacked, [{ id: "basic-poison", kind: "poison", count: 3 }])

  const afterRemove = removePackEntryAt(stacked, 0, 2)
  assert.deepEqual(afterRemove.entries, [{ id: "basic-poison", kind: "poison" }])
  assert.deepEqual(afterRemove.removed, { id: "basic-poison", kind: "poison", count: 2 })
})
