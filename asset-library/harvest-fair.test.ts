import assert from "node:assert/strict"
import { existsSync } from "node:fs"
import { test } from "node:test"
import { SETS } from "@d20/stage/sets"
import { alternativeFor, alternativesFor, libraryLook } from "./alternatives"
import { FAIR_FILES } from "./alternatives/harvest-fair-surfaces"
import { LOOKS } from "./looks"
import { playedSet } from "./play"

const SQUARE = "realm-of-myr/kordavos-harvest-square"
const CONFLICT = `${SQUARE}-conflict`
const GATES = "realm-of-myr/kordavos-south-gate"

test("Opus 5.6's Harvest Square stands beside Original and changes neither the played look nor its neighbours", async () => {
  assert.deepEqual(alternativesFor(SQUARE).map((c) => c.id), ["original", "opus-5.6"])
  assert.equal(alternativeFor(SQUARE)?.id, "original")
  assert.equal(libraryLook(SQUARE), "current")
  assert.equal(libraryLook(SQUARE, "opus-5.6"), "opus-5.6")
  assert.equal(libraryLook(SQUARE, "original"), "original")
  // The clan conflict stands in the same square and the Gates on the other side of its doors, so each has this build too.
  for (const near of [CONFLICT, GATES]) {
    assert.ok(alternativesFor(near).some((c) => c.id === "opus-5.6"), near)
    assert.equal(libraryLook(near), "current")
  }
  for (const look of Object.values(LOOKS)) assert.equal(look.harvestFair, undefined)
})

test("Opus 5.6's Harvest Square keeps the set's marks and cameras, and the played square's footprints, crowd and gate", async () => {
  const { parseSet, buildSetGeometry } = await import("@d20/stage/spec/build")
  const { createStubLibrary } = await import("@d20/stage/materials/library")
  const base = await SETS[SQUARE]()
  const saved = structuredClone(base)
  const { look } = await alternativesFor(SQUARE).find((c) => c.id === "opus-5.6")!.load()
  assert.equal(look.buildId, "opus-5.6")
  const before = parseSet(structuredClone(base))
  const after = parseSet(await playedSet(base, look))
  const played = parseSet(await playedSet(structuredClone(base), LOOKS[SQUARE]))
  assert.deepEqual(base, saved)
  for (const key of ["camera", "marks", "shots"] as const) assert.deepEqual(after[key], before[key], key)
  assert.deepEqual(after.crowd, played.crowd)
  // The South Gate stands at the square's back with its rolling doors, whatever the paintings show (plans/kordavos-gate-to-square.md).
  const gate = (set: typeof after) => set.objects.filter((o) => (o as { id?: string }).id?.startsWith("join-kordavos-south-gate"))
  assert.match(JSON.stringify(gate(after)), /"type":"gatehouse"[^}]*"slide":4/)
  assert.deepEqual(gate(after), gate(played))
  // The Church of Valkara rises where the played square has its dome.
  const church = (set: typeof after) => set.objects.find((o) => (o as { id?: string }).id === "temple-valkara") as { type: string; at?: unknown }
  assert.equal(church(after).type, "fairTemple")
  assert.deepEqual(church(after).at, church(played).at)
  // Lots are written to the millimetre, so a solid may sit a hair from where the row drew it.
  const solids = (set: typeof after) => buildSetGeometry(set, createStubLibrary(set.materials)).footprints as unknown as Record<string, number | string>[]
  const [was, is] = [solids(played), solids(after)]
  const same = (keys: string[]) => (a: Record<string, number | string>, b: Record<string, number | string>) => a.kind === b.kind && keys.every((k) => a[k] === undefined || Math.abs(Number(a[k]) - Number(b[k])) < 0.03)
  const plan = same(["x", "z", "hw", "hd", "r"])
  const solid = same(["x", "z", "hw", "hd", "r", "height"])
  assert.equal(is.length, was.length)
  assert.deepEqual(was.filter((f) => !is.some((g) => plan(f, g))), [])
  // The played look stacks three piles of goods to another height. This build keeps the set's.
  const own = solids(before)
  assert.deepEqual(is.filter((f) => ![...was, ...own].some((g) => solid(f, g))), [])
  for (const spec of Object.values(after.materials)) for (const file of [("map" in spec && spec.map) || "", ("normal" in spec && spec.normal) || ""]) if (file) assert.ok(existsSync(`public${file}`), file)
  for (const file of Object.values(FAIR_FILES)) assert.ok(existsSync(`public${file}`), file)
})

test("Opus 5.6's Gates and clan conflict keep the played marks, cameras, crowd and every solid people walk round", async () => {
  const { parseSet, buildSetGeometry } = await import("@d20/stage/spec/build")
  const { createStubLibrary } = await import("@d20/stage/materials/library")
  for (const key of [GATES, CONFLICT]) {
    const { look } = await alternativesFor(key).find((c) => c.id === "opus-5.6")!.load()
    const [played, after] = [parseSet(await playedSet(await SETS[key](), LOOKS[key])), parseSet(await playedSet(await SETS[key](), look))]
    for (const part of ["camera", "marks", "shots", "crowd"] as const) assert.deepEqual(after[part], played[part], `${key} ${part}`)
    // Behind the Gates' doors stands this build's own square, which nobody there can reach.
    const solids = (set: typeof after) => (buildSetGeometry(set, createStubLibrary(set.materials)).footprints as unknown as Record<string, number>[]).filter((f) => key !== GATES || f.z > -7)
    const [was, is] = [solids(played), solids(after)]
    const near = (a: Record<string, number>, b: Record<string, number>) => ["x", "z", "hw", "hd", "r"].every((k) => a[k] === undefined || Math.abs(a[k] - b[k]) < 0.03)
    assert.equal(is.length, was.length, key)
    assert.deepEqual(was.filter((f) => !is.some((g) => near(f, g))), [], key)
    // The rolling doors and their gap, by the rulings in plans/kordavos-gate-to-square.md.
    assert.match(JSON.stringify(after.objects), /"type":"gatehouse"[^}]*"slide":4/, key)
  }
})
