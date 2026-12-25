import assert from "node:assert/strict"
import { existsSync } from "node:fs"
import test from "node:test"
import * as THREE from "three"
import { SETS } from "@d20/stage/sets"
import { buildSetGeometry, parseSet } from "@d20/stage/spec/build"
import { alternativesFor, libraryLook } from "./alternatives"
import { LOOKS } from "./looks"
import { playedSet } from "./play"

const KEY = "realm-of-myr/forgotten-temple"
const temple = async () => (await alternativesFor(KEY).find((c) => c.id === "opus-5.6")!.load()).look!

function build(spec: unknown) {
  const made = new Map<string, THREE.Material>()
  const library = { get: (name: string) => made.get(name) ?? made.set(name, new THREE.MeshStandardMaterial({ name })).get(name) }
  return buildSetGeometry(parseSet(spec), library as never)
}
const sorted = (list: object[]) => list.map((f) => JSON.stringify(Object.entries(f).sort())).sort()

test("the marble grove keeps every footprint, anchor, mark and camera", async () => {
  const raw = await SETS[KEY]()
  const before = structuredClone(raw)
  const now = parseSet(await playedSet(raw, await temple()))
  assert.deepEqual(raw, before, "the set itself is untouched")
  const old = parseSet(structuredClone(raw))
  for (const part of ["marks", "shots", "camera"] as const) assert.deepEqual(now[part], old[part], part)
  const [a, b] = [build(raw), build(now)]
  assert.ok(a.footprints.length > 10)
  assert.deepEqual(sorted(b.footprints), sorted(a.footprints))
  assert.deepEqual(sorted(b.anchors), sorted(a.anchors))
})

test("the heavens are the ones the set first laid out", async () => {
  const raw = (await SETS[KEY]()) as { objects: { type: string; material?: string }[] }
  const now = (await playedSet(structuredClone(raw) as never, await temple())) as unknown as { objects: { type: string; bright?: number[][]; lines?: number[][][] }[] }
  const vault = now.objects.find((o) => o.type === "tplHeaven")!
  assert.equal(vault.bright!.length, raw.objects.filter((o) => o.material === "starBright").length)
  assert.equal(vault.lines!.length, raw.objects.filter((o) => o.material === "starLine").length)
  assert.equal(now.objects.filter((o) => o.type === "tplOak").length, 8)
})

test("the marble grove is a choice beside the one the game plays", async () => {
  const look = await temple()
  assert.equal(look.buildId, "opus-5.6")
  assert.notEqual(LOOKS[KEY].buildId, look.buildId)
  assert.equal(LOOKS[KEY].made, undefined)
  assert.equal(libraryLook(KEY, "opus-5.6"), "opus-5.6")
  for (const spec of Object.values(look.made!.materials)) for (const value of Object.values(spec)) if (typeof value === "string" && value.startsWith("/stage/")) assert.ok(existsSync(`public${value}`), value)
})
