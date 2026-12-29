import assert from "node:assert/strict"
import { existsSync } from "node:fs"
import test from "node:test"
import * as THREE from "three"
import { SETS } from "@d20/stage/sets"
import { buildSetGeometry, parseSet } from "@d20/stage/spec/build"
import { alternativeFor, libraryLook } from "./alternatives"
import { HIDEOUT_OF_DEC_28 } from "./alternatives/hideout"
import { KORDAVOS_EARLIER, LOOKS } from "./looks"
import { EARLIER_LOOKS } from "./looks-earlier"
import { playedLook, playedSet } from "./play"

const KEY = "realm-of-myr/silverhand-hideout"
const hideout = async () => playedLook(KEY)!

function build(spec: unknown) {
  const made = new Map<string, THREE.Material>()
  const library = { get: (name: string) => made.get(name) ?? made.set(name, new THREE.MeshStandardMaterial({ name })).get(name) }
  return buildSetGeometry(parseSet(spec), library as never)
}
const sorted = (list: object[]) => list.map((f) => JSON.stringify(Object.entries(f).sort())).sort()

test("the hideout keeps every footprint, anchor, mark and camera", async () => {
  const raw = await SETS[KEY]()
  const before = structuredClone(raw)
  const now = parseSet(await playedSet(raw, await hideout()))
  assert.deepEqual(raw, before, "the set itself is untouched")
  const old = parseSet(structuredClone(raw))
  for (const part of ["marks", "shots", "camera"] as const) assert.deepEqual(now[part], old[part], part)
  const [a, b] = [build(raw), build(now)]
  assert.ok(a.footprints.length > 20)
  assert.deepEqual(sorted(b.footprints), sorted(a.footprints))
  assert.deepEqual(sorted(b.anchors), sorted(a.anchors))
})

test("the game plays the old hideout, and the builds before it are kept to compare", async () => {
  const look = await hideout()
  assert.equal(look, LOOKS[KEY])
  assert.equal(look.buildId, "opus-5.6")
  assert.equal(libraryLook(KEY, "opus-5.6"), "current")
  assert.equal((await alternativeFor(KEY)!.load()).look, KORDAVOS_EARLIER[KEY])
  assert.equal(EARLIER_LOOKS[KEY][0].look, HIDEOUT_OF_DEC_28)
  assert.equal(EARLIER_LOOKS[KEY].find((e) => e.made === "2026-12-27")?.look, KORDAVOS_EARLIER[KEY])
  for (const spec of Object.values(look.made!.materials)) for (const value of Object.values(spec)) if (typeof value === "string" && value.startsWith("/stage/")) assert.ok(existsSync(`public${value}`), value)
})
