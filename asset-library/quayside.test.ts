import assert from "node:assert/strict"
import { existsSync } from "node:fs"
import test from "node:test"
import * as THREE from "three"
import { SETS } from "@d20/stage/sets"
import { buildSetGeometry, parseSet } from "@d20/stage/spec/build"
import { alternativeFor, libraryLook } from "./alternatives"
import { KORDAVOS_EARLIER, LOOKS } from "./looks"
import { EARLIER_LOOKS } from "./looks-earlier"
import { playedLook, playedSet } from "./play"

const set = "realm-of-myr/kordavos-riverfront"
const quay = async () => playedLook(set)!

function build(spec: unknown) {
  const made = new Map<string, THREE.Material>()
  const library = { get: (name: string) => made.get(name) ?? made.set(name, new THREE.MeshStandardMaterial({ name })).get(name) }
  return buildSetGeometry(parseSet(spec), library as never)
}

test("the quayside keeps every footprint, anchor, mark and camera", async () => {
  const raw = await SETS[set]()
  const before = structuredClone(raw)
  const now = parseSet(await playedSet(raw, await quay()))
  assert.deepEqual(raw, before, "the set itself is untouched")
  const old = parseSet(structuredClone(raw))
  for (const part of ["marks", "shots", "camera"] as const) assert.deepEqual(now[part], old[part], part)
  // The version in play adds bollards, a wall, a barge and cranes the set does not have. This one stands on the same.
  const [a, b] = [build(await playedSet(raw, KORDAVOS_EARLIER[set])), build(now)]
  assert.ok(a.footprints.length > 100)
  const sorted = (list: object[]) => list.map((f) => JSON.stringify(Object.entries(f).sort())).sort()
  assert.deepEqual(sorted(b.footprints), sorted(a.footprints))
  assert.deepEqual(sorted(b.anchors), sorted(a.anchors))
})

test("the game plays the quayside, and the builds before it are kept to compare", async () => {
  const look = await quay()
  assert.equal(look, LOOKS[set])
  assert.equal(look.buildId, "opus-5.6")
  assert.equal(libraryLook(set, "opus-5.6"), "current")
  assert.equal((await alternativeFor(set)!.load()).look, KORDAVOS_EARLIER[set])
  assert.equal(EARLIER_LOOKS[set][0].look, KORDAVOS_EARLIER[set])
  for (const spec of Object.values(look.made!.materials)) for (const value of Object.values(spec)) if (typeof value === "string" && value.startsWith("/stage/")) assert.ok(existsSync(`public${value}`), value)
})
