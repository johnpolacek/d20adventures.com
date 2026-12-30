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

const SQUARES = ["dawn", "funeral"].map((id) => `realm-of-myr/kordavos-square-${id}`)
const square = async (set: string) => playedLook(set)!

function build(spec: unknown) {
  const made = new Map<string, THREE.Material>()
  const library = { get: (name: string) => made.get(name) ?? made.set(name, new THREE.MeshStandardMaterial({ name })).get(name) }
  return buildSetGeometry(parseSet(spec), library as never)
}

for (const set of SQUARES)
  test(`${set} keeps every footprint, anchor, mark and camera`, async () => {
    const raw = await SETS[set]()
    const before = structuredClone(raw)
    const now = parseSet(await playedSet(raw, await square(set)))
    assert.deepEqual(raw, before, "the set itself is untouched")
    const old = parseSet(structuredClone(raw))
    for (const part of ["marks", "shots"] as const) assert.deepEqual(now[part], old[part], part)
    const { far, ...camera } = now.camera!
    const { far: farWas, ...was } = old.camera!
    assert.deepEqual(camera, was, "camera")
    assert.ok(far >= farWas, "the camera sees as far as it did, and on to the mountains")
    const [a, b] = [build(raw), build(now)]
    assert.ok(a.footprints.length > 20)
    const sorted = (list: object[]) => list.map((f) => JSON.stringify(Object.entries(f).sort())).sort()
    assert.deepEqual(sorted(b.footprints), sorted(a.footprints))
    assert.deepEqual(sorted(b.anchors), sorted(a.anchors))
  })

test("the game plays the great square, and the builds before it are kept to compare", async () => {
  for (const set of SQUARES) {
    const look = await square(set)
    assert.equal(look, LOOKS[set])
    assert.equal(look.buildId, "opus-5.6")
    assert.equal(libraryLook(set, "opus-5.6"), "current")
    assert.equal((await alternativeFor(set)!.load()).look, KORDAVOS_EARLIER[set])
    assert.equal(EARLIER_LOOKS[set].find((e) => e.made === "2026-12-27")?.look, KORDAVOS_EARLIER[set])
    for (const spec of Object.values(look.made!.materials)) for (const value of Object.values(spec)) if (typeof value === "string" && value.startsWith("/stage/")) assert.ok(existsSync(`public${value}`), value)
  }
})

test("the square as it stood on December 29 can still be opened", async () => {
  for (const set of SQUARES) {
    const last = EARLIER_LOOKS[set][0]
    assert.equal(last.made, "2026-12-29")
    assert.equal(last.look.made?.place, "city-square-dec-29")
    assert.ok(build(await playedSet(await SETS[set](), last.look)).footprints.length > 20)
  }
})
