import assert from "node:assert/strict"
import { existsSync } from "node:fs"
import test from "node:test"
import * as THREE from "three"
import { SETS } from "@d20/stage/sets"
import { buildSetGeometry, parseSet } from "@d20/stage/spec/build"
import { alternativesFor, libraryLook } from "./alternatives"
import { LOOKS } from "./looks"
import { playedSet } from "./play"

function build(spec: unknown) {
  const made = new Map<string, THREE.Material>()
  const library = { get: (name: string) => made.get(name) ?? made.set(name, new THREE.MeshStandardMaterial({ name })).get(name) }
  return buildSetGeometry(parseSet(spec), library as never)
}

for (const set of ["realm-of-myr/marquis-road", "realm-of-myr/marquis-road-fortune"]) {
  const road = async () => (await alternativesFor(set).find((c) => c.id === "opus-5.6")!.load()).look!

  test(`${set}: the high road keeps every footprint, anchor, mark and camera`, async () => {
    const raw = await SETS[set]()
    const before = structuredClone(raw)
    const now = parseSet(await playedSet(raw, await road()))
    assert.deepEqual(raw, before, "the set itself is untouched")
    const old = parseSet(structuredClone(raw))
    for (const part of ["marks", "shots", "camera"] as const) assert.deepEqual(now[part], old[part], part)
    const [a, b] = [build(raw), build(now)]
    assert.ok(a.footprints.length > 20)
    assert.deepEqual(b.footprints, a.footprints)
    assert.deepEqual(b.anchors, a.anchors)
  })

  test(`${set}: the high road is a choice beside the one the game plays`, async () => {
    const look = await road()
    assert.equal(look.buildId, "opus-5.6")
    assert.notEqual(LOOKS[set].buildId, look.buildId)
    assert.equal(LOOKS[set].highRoad, undefined)
    assert.equal(libraryLook(set, "opus-5.6"), "opus-5.6")
    for (const spec of Object.values(look.highRoad!)) for (const value of Object.values(spec)) if (typeof value === "string" && value.startsWith("/stage/")) assert.ok(existsSync(`public${value}`), value)
  })
}
