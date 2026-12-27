import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import { heroHighlights } from "../../src/sheet/highlights"
import type { Sheet } from "../../src/sheet/sheet"

const sheetOf = (path: string) => JSON.parse(readFileSync(new URL(`../../../../content/settings/realm-of-myr/adventures/${path}.json`, import.meta.url), "utf8")).sheet as Sheet

test("a hero leads with their weapon, then features and spells by turns", () => {
  const rows = heroHighlights(sheetOf("the-midnight-summons/characters/thalbern"))
  assert.equal(rows[0].name, "Longbow")
  assert.deepEqual(rows[0].facts.map((f) => f.value), ["+5", "1d8 + 3 piercing", "150 / 600 ft."])
  assert.ok(rows.some((r) => r.kind === "feature" && r.name === "Favored Enemy"))
  assert.ok(rows.some((r) => r.kind === "spell" && r.name === "Cure Wounds"))
  assert.ok(!rows.some((r) => r.name === "Spellcasting" || r.name === "Weapon Mastery"))
  assert.ok(rows.length <= 6)
})

test("a hero with no spells still has a full list, and each row says what it does", () => {
  const rows = heroHighlights(sheetOf("welcome-to-kordavos/characters/branka-stoneveil"))
  assert.ok(rows.length >= 3)
  assert.ok(!rows.some((r) => r.kind === "spell"))
  for (const row of rows.filter((r) => r.kind === "feature")) assert.ok(row.about, row.name)
})
