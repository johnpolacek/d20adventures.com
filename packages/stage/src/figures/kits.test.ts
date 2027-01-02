import assert from "node:assert/strict"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import test from "node:test"
import { kitOf, kitted, lookOf } from "./kits"

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../../..")
const model = (id: string) => `/asset-library/characters/${id}/lod1.glb`

test("a figure's kit is found by its id, by its model and by who wears it", () => {
  assert.deepEqual(kitOf("aldith")?.weapons, ["mace"])
  assert.equal(kitOf(model("aldith")), kitOf(model("aldith")))
  assert.deepEqual(kitOf(model("aldith"))?.weapons, ["mace"])
  assert.equal(kitOf("thalbern-hand-sculpt"), undefined)
  assert.equal(kitOf(undefined), undefined)
  // Garlan is a hero of his own, and lends his figure to a captain with a cudgel.
  assert.equal(kitOf(model("garlan-hi3d"), "garlan"), undefined)
  assert.deepEqual(kitOf(model("garlan-hi3d"), "captain-toma-kral")?.weapons, ["longsword", "club"])
  assert.equal(kitOf(model("guard"), "gate-guard-west"), undefined)
  assert.deepEqual(kitOf(model("guard"), "clan-watch-b")?.weapons, ["club"])
})

test("a weapon the rules name is seen as the figure's own of the same use", () => {
  const rogue = kitOf("covenant-rogue")
  assert.equal(lookOf(rogue, "shortsword"), "dagger")
  assert.equal(lookOf(rogue, "light-crossbow"), "hand-crossbow")
  assert.equal(lookOf(rogue, "dagger"), "dagger")
  const torch = kitOf("covenant-torchbearer")
  assert.equal(lookOf(torch, "sickle"), "dagger")
  // Nothing of theirs shoots, or can be thrown.
  assert.equal(lookOf(torch, "longbow"), "longbow")
  assert.equal(lookOf(kitOf("aldith"), "dagger", true), "dagger")
  assert.equal(lookOf(undefined, "spear"), "spear")
})

test("every kit belongs to a figure on the shelf, and every cast id in one is staged with it", () => {
  const stagings = path.join(root, "packages/stage/src/stagings")
  const cast = new Set<string>()
  for (const adventure of readdirSync(stagings, { withFileTypes: true }).filter((d) => d.isDirectory()))
    for (const file of readdirSync(path.join(stagings, adventure.name)))
      for (const [, id] of readFileSync(path.join(stagings, adventure.name, file), "utf8").matchAll(/"id":\s*"([^"]+)"/g)) cast.add(id)
  for (const { figure, as } of kitted()) {
    assert.ok(existsSync(path.join(root, "asset-library/characters", figure, "figure.json")), figure)
    for (const id of as) assert.ok(cast.has(id), `${figure} as ${id}`)
  }
})
