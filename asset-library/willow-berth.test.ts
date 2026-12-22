import assert from "node:assert/strict"
import { existsSync } from "node:fs"
import test from "node:test"
import * as THREE from "three"
import { SETS } from "@d20/stage/sets"
import { buildSetGeometry, parseSet } from "@d20/stage/spec/build"
import { alternativeFor } from "./alternatives"
import { LOOKS } from "./looks"
import { playedSet } from "./play"

const [BOAT, EMPTY] = ["realm-of-myr/mordava-river-pier", "realm-of-myr/mordava-river-pier-empty"]
function build(spec: unknown) {
  const made = new Map<string, THREE.Material>()
  const library = { get: (name: string) => made.get(name) ?? made.set(name, new THREE.MeshStandardMaterial({ name })).get(name) }
  return buildSetGeometry(parseSet(spec), library as never)
}

test("the willow berth keeps every footprint, anchor, mark and camera of both pier sets", async () => {
  for (const key of [BOAT, EMPTY]) {
    const raw = await SETS[key]()
    const before = structuredClone(raw)
    const { look } = await alternativeFor(key)!.load()
    const dressed = parseSet(await playedSet(raw, look))
    assert.deepEqual(raw, before, "the set itself is untouched")
    const [old, now] = [parseSet(structuredClone(raw)), dressed]
    for (const part of ["marks", "shots", "camera"] as const) assert.deepEqual(now[part], old[part], part)
    const [a, b] = [build(raw), build(dressed)]
    assert.deepEqual(b.footprints, a.footprints)
    assert.deepEqual(b.anchors, a.anchors)
    if (process.env.BERTH_COUNT) {
      const count: Record<string, number> = {}
      for (const [m, c] of b.batch.entries()) count[m.name] = (count[m.name] ?? 0) + c.count / 3
      console.log(key, Object.entries(count).sort((p, q) => q[1] - p[1]).slice(0, 26).map(([n, c]) => `${n} ${Math.round(c / 1000)}k`).join(", "))
    }
  }
})

test("the bank, the pier and the light match after the tug has gone", async () => {
  const [boat, empty] = await Promise.all([BOAT, EMPTY].map(async (key) => ({ look: (await alternativeFor(key)!.load()).look, set: await playedSet(await SETS[key](), (await alternativeFor(key)!.load()).look) })))
  const land = (set: { objects: { type: string }[] }) => set.objects.filter((o) => /willow|rushes|Pier|Lantern/.test(o.type)).map((o) => ({ ...o, as: undefined }))
  assert.deepEqual(land(boat.set), land(empty.set))
  const loose = (set: { objects: { id?: string }[] }) => set.objects.filter((o) => o.id?.includes("@")).map((o) => o.id).sort()
  assert.deepEqual(loose(boat.set).filter((id) => !loose(empty.set).includes(id)), [])
  assert.deepEqual(boat.look.willowBerth, empty.look.willowBerth)
  for (const part of ["sun", "sky", "fog", "hemisphere"]) assert.deepEqual(boat.look.atmosphere![part], empty.look.atmosphere![part])
})

test("the played pier stays as it was, and every berth picture exists", async () => {
  for (const key of [BOAT, EMPTY]) {
    assert.ok(LOOKS[key].play && !LOOKS[key].willowBerth)
    const choice = alternativeFor(key)!
    assert.deepEqual([choice.id, choice.label, choice.currentLabel], ["opus-5.6", "Opus 5.6", "Opus 5.5"])
    for (const spec of Object.values((await choice.load()).look.willowBerth!)) for (const value of Object.values(spec)) if (typeof value === "string" && value.startsWith("/stage/")) assert.ok(existsSync(`public${value}`), value)
  }
})
