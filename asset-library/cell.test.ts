import assert from "node:assert/strict"
import { existsSync } from "node:fs"
import test from "node:test"
import * as THREE from "three"
import { SETS, STAGINGS } from "@d20/stage/sets"
import type { StagingSpecInput } from "@d20/stage/spec/staging"
import { buildSetGeometry, parseSet } from "@d20/stage/spec/build"
import { alternativesFor, libraryLook } from "./alternatives"
import { LOOKS } from "./looks"
import { builtPlay, playedSet } from "./play"

const KEY = "realm-of-myr/kordavos-watchhouse-cell"
const cell = async () => (await alternativesFor(KEY).find((c) => c.id === "opus-5.6")!.load()).look!

function build(spec: unknown) {
  const made = new Map<string, THREE.Material>()
  const library = { get: (name: string) => made.get(name) ?? made.set(name, new THREE.MeshStandardMaterial({ name })).get(name) }
  return buildSetGeometry(parseSet(spec), library as never)
}
const sorted = (list: object[]) => list.map((f) => JSON.stringify(Object.entries(f).sort())).sort()

test("the cell keeps every footprint, anchor, mark and camera, and the captain beyond the bars", async () => {
  const raw = await SETS[KEY]()
  const before = structuredClone(raw)
  const now = parseSet(await playedSet(raw, await cell()))
  assert.deepEqual(raw, before, "the set itself is untouched")
  const old = parseSet(structuredClone(raw))
  for (const part of ["marks", "shots", "camera"] as const) assert.deepEqual(now[part], old[part], part)
  const [a, b] = [build(raw), build(now)]
  assert.ok(a.footprints.length > 4)
  assert.deepEqual(sorted(b.footprints), sorted(a.footprints))
  assert.deepEqual(sorted(b.anchors), sorted(a.anchors))
  const staging = await STAGINGS["welcome-to-kordavos/kordavos-watchhouse-cell"]() as StagingSpecInput
  const bars = old.objects.find((o) => o.id === "cellDoor")!.at![1]
  for (const one of staging.cast) assert.equal(Array.isArray(one.at) && one.at[1] < bars, one.id === "captain-toma-kral", one.id)
})

test("the drain is under the pallet until somebody finds it", async () => {
  const [base, look] = [await SETS[KEY](), await cell()]
  const staging = await STAGINGS["welcome-to-kordavos/kordavos-watchhouse-cell"]() as StagingSpecInput
  for (const found of [false, true, false]) {
    const visit = await builtPlay(base, staging, look, { tier: "balanced", changes: found ? ["loose-drain-grate:found"] : [] })
    const set = parseSet(visit.set)
    const [x, z] = set.marks.drainGrate.at
    const pallet = set.objects.find((o) => o.id === "pallet")!.at!
    assert.equal(pallet[0], x)
    assert.equal(z - pallet[1] > 1.2, found)
    assert.equal(visit.staging.shot, found ? "pallet" : "cell")
  }
})

test("the old cell is a choice beside the one the game plays", async () => {
  const look = await cell()
  assert.equal(look.buildId, "opus-5.6")
  assert.notEqual(LOOKS[KEY].buildId, look.buildId)
  assert.equal(LOOKS[KEY].made, undefined)
  assert.equal(libraryLook(KEY, "opus-5.6"), "opus-5.6")
  for (const spec of Object.values(look.made!.materials)) for (const value of Object.values(spec)) if (typeof value === "string" && value.startsWith("/stage/")) assert.ok(existsSync(`public${value}`), value)
})
