import assert from "node:assert/strict"
import { existsSync } from "node:fs"
import { test } from "node:test"
import { SETS } from "@d20/stage/sets"
import { alternativeFor, alternativesFor, libraryLook } from "./alternatives"
import { FAIR_FILES } from "./alternatives/harvest-fair-surfaces"
import { LOOKS } from "./looks"
import { playedSet } from "./play"

const SQUARE = "realm-of-myr/kordavos-harvest-square"

test("Opus 5.6's Harvest Square stands beside Original and changes neither the played look nor its neighbours", async () => {
  assert.deepEqual(alternativesFor(SQUARE).map((c) => c.id), ["original", "opus-5.6"])
  assert.equal(alternativeFor(SQUARE)?.id, "original")
  assert.equal(libraryLook(SQUARE), "current")
  assert.equal(libraryLook(SQUARE, "opus-5.6"), "opus-5.6")
  assert.equal(libraryLook(SQUARE, "original"), "original")
  // The conflict shares the square's code and the South Gate joins it. Neither knows this build.
  for (const near of [`${SQUARE}-conflict`, "realm-of-myr/kordavos-south-gate"]) assert.ok(!alternativesFor(near).some((c) => c.id === "opus-5.6"))
  for (const look of Object.values(LOOKS)) assert.equal(look.harvestFair, undefined)
})

test("Opus 5.6's Harvest Square keeps the set's footprints, marks, cameras and crowd", async () => {
  const { parseSet, buildSetGeometry } = await import("@d20/stage/spec/build")
  const { createStubLibrary } = await import("@d20/stage/materials/library")
  const base = await SETS[SQUARE]()
  const saved = structuredClone(base)
  const { look } = await alternativesFor(SQUARE).find((c) => c.id === "opus-5.6")!.load()
  assert.equal(look.buildId, "opus-5.6")
  const before = parseSet(structuredClone(base))
  const after = parseSet(await playedSet(base, look))
  assert.deepEqual(base, saved)
  for (const key of ["camera", "marks", "shots", "crowd"] as const) assert.deepEqual(after[key], before[key], key)
  // Lots are written to the millimetre, so a solid may sit a hair from where the row drew it.
  const solids = (set: typeof after) => buildSetGeometry(set, createStubLibrary(set.materials)).footprints as unknown as Record<string, number | string>[]
  const [was, is] = [solids(before), solids(after)]
  const same = (a: Record<string, number | string>, b: Record<string, number | string>) => a.kind === b.kind && ["x", "z", "hw", "hd", "r", "height"].every((k) => a[k] === undefined || Math.abs(Number(a[k]) - Number(b[k])) < 0.03)
  assert.equal(is.length, was.length)
  assert.deepEqual(was.filter((f) => !is.some((g) => same(f, g))), [])
  for (const spec of Object.values(after.materials)) for (const file of [("map" in spec && spec.map) || "", ("normal" in spec && spec.normal) || ""]) if (file) assert.ok(existsSync(`public${file}`), file)
  for (const file of Object.values(FAIR_FILES)) assert.ok(existsSync(`public${file}`), file)
})
