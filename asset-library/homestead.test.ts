import assert from "node:assert/strict"
import { existsSync } from "node:fs"
import test from "node:test"
import * as THREE from "three"
import { SETS } from "@d20/stage/sets"
import { buildSetGeometry, parseSet } from "@d20/stage/spec/build"
import { alternativesFor, libraryLook } from "./alternatives"
import { LOOKS } from "./looks"
import { playedSet } from "./play"

const HOME = "realm-of-myr/thalberns-forest-home"
function build(spec: unknown) {
  const made = new Map<string, THREE.Material>()
  const library = { get: (name: string) => made.get(name) ?? made.set(name, new THREE.MeshStandardMaterial({ name })).get(name) }
  return buildSetGeometry(parseSet(spec), library as never)
}
const homestead = async () => (await alternativesFor(HOME).find((c) => c.id === "opus-5.6")!.load()).look!

test("the homestead keeps every footprint, anchor, mark and camera of the cottage", async () => {
  const raw = await SETS[HOME]()
  const before = structuredClone(raw)
  const now = parseSet(await playedSet(raw, await homestead()))
  assert.deepEqual(raw, before, "the set itself is untouched")
  const old = parseSet(structuredClone(raw))
  for (const part of ["marks", "shots", "camera"] as const) assert.deepEqual(now[part], old[part], part)
  const [a, b] = [build(raw), build(now)]
  assert.ok(a.footprints.length > 20)
  assert.deepEqual(b.footprints, a.footprints)
  assert.deepEqual(b.anchors, a.anchors)
})

test("the homestead is a choice beside the cottage the game plays", async () => {
  const look = await homestead()
  assert.equal(look.buildId, "opus-5.6")
  assert.notEqual(LOOKS[HOME].buildId, look.buildId)
  assert.equal(LOOKS[HOME].homestead, undefined)
  assert.equal(libraryLook(HOME, "opus-5.6"), "opus-5.6")
  for (const spec of Object.values(look.homestead!)) for (const value of Object.values(spec)) if (typeof value === "string" && value.startsWith("/stage/")) assert.ok(existsSync(`public${value}`), value)
})
