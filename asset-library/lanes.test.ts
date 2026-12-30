import assert from "node:assert/strict"
import { existsSync } from "node:fs"
import test from "node:test"
import * as THREE from "three"
import { SETS } from "@d20/stage/sets"
import { buildSetGeometry, parseSet } from "@d20/stage/spec/build"
import { alternativeFor, libraryLook } from "./alternatives"
import { AMBUSH_DEC_28, NIGHT_DEC_28, SHORE_DEC_28 } from "./alternatives/lanes"
import { KORDAVOS_EARLIER, LOOKS } from "./looks"
import { EARLIER_LOOKS } from "./looks-earlier"
import { playedLook, playedSet } from "./play"

const STREETS = ["waterfront", "night-lanes", "ambush-lanes", "lower-districts"].map((id) => `realm-of-myr/kordavos-${id}`)
const lanes = async (set: string) => playedLook(set)!

test("the ambush, the night lanes and the waterfront still build as they stood on December 28", () => {
  for (const [set, look, place] of [["realm-of-myr/kordavos-ambush-lanes", AMBUSH_DEC_28, "lanes-dec-28"], ["realm-of-myr/kordavos-night-lanes", NIGHT_DEC_28, "lanes-dec-28"], ["realm-of-myr/kordavos-waterfront", SHORE_DEC_28, "lanes-dec-28"]] as const) {
    assert.equal(EARLIER_LOOKS[set][0].made, "2026-12-28")
    assert.equal(EARLIER_LOOKS[set][0].look, look)
    assert.equal(look.made!.place, place)
    assert.notEqual(look, LOOKS[set])
  }
})

function build(spec: unknown) {
  const made = new Map<string, THREE.Material>()
  const library = { get: (name: string) => made.get(name) ?? made.set(name, new THREE.MeshStandardMaterial({ name })).get(name) }
  return buildSetGeometry(parseSet(spec), library as never)
}

for (const set of STREETS)
  test(`${set} keeps every footprint, anchor, mark and camera`, async () => {
    const raw = await SETS[set]()
    const before = structuredClone(raw)
    const now = parseSet(await playedSet(raw, await lanes(set)))
    assert.deepEqual(raw, before, "the set itself is untouched")
    const old = parseSet(structuredClone(raw))
    for (const part of ["marks", "shots", "camera"] as const) assert.deepEqual(now[part], old[part], part)
    const [a, b] = [build(raw), build(now)]
    assert.ok(a.footprints.length > 20)
    const sorted = (list: object[]) => list.map((f) => JSON.stringify(Object.entries(f).sort())).sort()
    assert.deepEqual(sorted(b.footprints), sorted(a.footprints))
    assert.deepEqual(sorted(b.anchors), sorted(a.anchors))
  })

test("the game plays the old lanes, and the builds before them are kept to compare", async () => {
  for (const set of STREETS) {
    const look = await lanes(set)
    assert.equal(look, LOOKS[set])
    assert.equal(look.buildId, "opus-5.6")
    assert.equal(libraryLook(set, "opus-5.6"), "current")
    assert.equal((await alternativeFor(set)!.load()).look, KORDAVOS_EARLIER[set])
    assert.equal(EARLIER_LOOKS[set].find((e) => e.made === "2026-12-27")?.look, KORDAVOS_EARLIER[set])
    for (const spec of Object.values(look.made!.materials)) for (const value of Object.values(spec)) if (typeof value === "string" && value.startsWith("/stage/")) assert.ok(existsSync(`public${value}`), value)
  }
})
