import assert from "node:assert/strict"
import { existsSync } from "node:fs"
import test from "node:test"
import * as THREE from "three"
import { SETS } from "@d20/stage/sets"
import { buildSetGeometry, parseSet } from "@d20/stage/spec/build"
import { alternativeFor, libraryLook } from "./alternatives"
import { LOOKS, PIERS } from "./looks"
import { EARLIER_LOOKS } from "./looks-earlier"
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
    const look = LOOKS[key]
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

test("the tug is built apart from her bank, and nothing of the bank goes with her", async () => {
  const set = parseSet(await playedSet(await SETS[BOAT](), LOOKS[BOAT]))
  const made = new Map<string, THREE.Material>()
  const library = { get: (name: string) => made.get(name) ?? made.set(name, new THREE.MeshStandardMaterial({ name })).get(name) }
  const { batch, bank } = buildSetGeometry(set, library as never, { bank: true })
  const names = (b: typeof batch) => new Set([...b.entries()].map(([m]) => m.name))
  const [aboard, ashore] = [names(batch), names(bank!.batch)]
  for (const name of ["berthTar", "berthRoof", "berthFloor", "berthCrateWood"]) assert.ok(aboard.has(name) && !ashore.has(name), `${name} is aboard`)
  for (const name of ["ground", "water", "berthBark", "berthReed", "berthPile", "bankStone"]) assert.ok(ashore.has(name) && !aboard.has(name), `${name} is ashore`)
  // Nothing aboard reaches past the hull by more than a gangway's end or a lantern's arm. Her flag streams astern.
  const [xs, zs] = [set.vessel!.outline.map((p) => p[0]), set.vessel!.outline.map((p) => p[1])]
  for (const [m, b] of batch.entries()) if (m.name !== "berthFlag") assert.ok(b.minX > Math.min(...xs) - 0.6 && b.maxX < Math.max(...xs) + 0.6 && b.minZ > Math.min(...zs) - 1 && b.maxZ < Math.max(...zs) + 1.2, `${m.name} is over the hull: ${[b.minX, b.maxX, b.minZ, b.maxZ].map((n) => n.toFixed(2))}`)
  assert.ok(bank!.moored.vertices > 0 && bank!.cut.vertices > 0)
})

test("the bank, the pier and the light match after the tug has gone", async () => {
  const [boat, empty] = await Promise.all([BOAT, EMPTY].map(async (key) => ({ look: LOOKS[key], set: await playedSet(await SETS[key](), LOOKS[key]) })))
  const land = (set: { objects: { type: string }[] }) => set.objects.filter((o) => /willow|rushes|Pier|Lantern/.test(o.type)).map((o) => ({ ...o, as: undefined }))
  assert.deepEqual(land(boat.set), land(empty.set))
  const loose = (set: { objects: { id?: string }[] }) => set.objects.filter((o) => o.id?.includes("@")).map((o) => o.id).sort()
  assert.deepEqual(loose(boat.set).filter((id) => !loose(empty.set).includes(id)), [])
  assert.deepEqual(boat.look.willowBerth, empty.look.willowBerth)
  for (const part of ["sun", "sky", "fog", "hemisphere"]) assert.deepEqual(boat.look.atmosphere![part], empty.look.atmosphere![part])
})

test("the game plays the willow berth, and the pier before it is kept to compare", async () => {
  for (const key of [BOAT, EMPTY]) {
    assert.ok(LOOKS[key].play && LOOKS[key].willowBerth)
    assert.equal(LOOKS[key].buildId, "opus-5.6")
    const choice = alternativeFor(key)!
    assert.deepEqual([choice.id, choice.label, choice.currentLabel, choice.previousId], ["opus-5.5", "Opus 5.5", "Opus 5.6", "opus-5.6"])
    assert.equal((await choice.load()).look, PIERS[key])
    assert.equal(PIERS[key].buildId, choice.id)
    assert.equal(EARLIER_LOOKS[key].find((e) => e.made === "2026-12-22")?.look, PIERS[key])
    assert.ok(EARLIER_LOOKS[key].filter((e) => e.made <= "2026-12-22").every((e) => !e.look.willowBerth && e.look.trees !== LOOKS[key].trees))
    assert.deepEqual([undefined, "opus-5.6", "opus-5.5"].map((asked) => libraryLook(key, asked)), ["current", "current", "opus-5.5"])
    for (const spec of Object.values(LOOKS[key].willowBerth!)) for (const value of Object.values(spec)) if (typeof value === "string" && value.startsWith("/stage/")) assert.ok(existsSync(`public${value}`), value)
  }
})
