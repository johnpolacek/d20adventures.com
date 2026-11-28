import assert from "node:assert/strict"
import test from "node:test"
import { figureFolder, parseRef, refOf } from "./figures/ref"

test("a bare id is ours", () => {
  assert.deepEqual(parseRef("thalbern-hi3d"), { owner: "d20adventures", name: "thalbern-hi3d" })
  assert.equal(refOf("thalbern-hi3d"), "d20adventures/thalbern-hi3d")
  assert.equal(refOf("d20adventures/thalbern-hi3d"), "d20adventures/thalbern-hi3d")
})

test("ours stay where they are, another owner's sit apart", () => {
  assert.equal(figureFolder("thalbern-hi3d"), "/asset-library/characters/thalbern-hi3d")
  assert.equal(figureFolder("d20adventures/thalbern-hi3d"), "/asset-library/characters/thalbern-hi3d")
  assert.equal(figureFolder("mira/goblin"), "/shelf/mira/figures/goblin")
})

test("an id that could climb out of its folder is refused", () => {
  for (const id of ["../goblin", "mira/../x", "a/b/c", "Mira/goblin", "", "mira/"]) assert.throws(() => parseRef(id), id)
})
