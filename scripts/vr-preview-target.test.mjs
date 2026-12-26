import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { previewPath, stagingsIn } from "./vr-preview-target.mjs"

const stagings = ["skirmishes/temple-skirmish", "welcome-to-kordavos/big-empty"]

test("with no name it opens the solo demo", () => {
  assert.equal(previewPath([], stagings), "/vr/demo")
  assert.equal(previewPath(["--no-open"], stagings), "/vr/demo")
})

test("a short name or a full one opens its staging on the tabletop, wherever --no-open stands", () => {
  const temple = "/dev/vr?staging=skirmishes/temple-skirmish&mode=tabletop&tier=balanced"
  assert.equal(previewPath(["temple-skirmish"], stagings), temple)
  assert.equal(previewPath(["--no-open", "temple-skirmish"], stagings), temple)
  assert.equal(previewPath(["temple-skirmish", "--no-open"], stagings), temple)
  assert.equal(previewPath(["welcome-to-kordavos/big-empty"], stagings), "/dev/vr?staging=welcome-to-kordavos/big-empty&mode=tabletop&tier=balanced")
})

test("an unknown name says what there is", () => {
  assert.throws(() => previewPath(["temple"], stagings), /no staging called temple.*welcome-to-kordavos\/big-empty/s)
  assert.throws(() => previewPath(["temple-skirmish"], stagings.slice(1)), /no staging called temple-skirmish/)
})

test("the stagings are read from the stage's own list", () => {
  const found = stagingsIn(readFileSync(new URL("../packages/stage/src/sets/index.ts", import.meta.url), "utf8"))
  assert.ok(found.includes("welcome-to-kordavos/big-empty"))
  assert.ok(!found.some((s) => s.startsWith("realm-of-myr/")))
})
