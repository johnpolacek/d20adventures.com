import assert from "node:assert/strict"
import { existsSync } from "node:fs"
import { test } from "node:test"
import { SETS } from "@d20/stage/sets"
import { alternativesFor, libraryLook } from "./alternatives"
import { FAIR_FILES } from "./alternatives/harvest-fair-look"
import { GATE_AND_SQUARE, LOOKS } from "./looks"
import { EARLIER_LOOKS } from "./looks-earlier"
import { playedSet } from "./play"

const SQUARE = "realm-of-myr/kordavos-harvest-square"
const CONFLICT = `${SQUARE}-conflict`
const GATES = "realm-of-myr/kordavos-south-gate"

test("Opus 5.6's Gates, Harvest Square and clan conflict play together, with the builds before them kept beside", async () => {
  const kept = { [GATES]: ["fable"], [SQUARE]: ["codex-6", "original"], [CONFLICT]: ["codex-6", "original"] }
  for (const [key, ids] of Object.entries(kept)) {
    assert.equal(LOOKS[key].buildId, "opus-5.6", key)
    assert.ok(LOOKS[key].play && LOOKS[key].harvestFair, key)
    // A bookmark to the build from before it played still opens it.
    assert.equal(libraryLook(key), "current")
    assert.equal(libraryLook(key, "opus-5.6"), "current")
    assert.deepEqual(alternativesFor(key).map((c) => c.id), ids, key)
    for (const c of alternativesFor(key)) {
      assert.equal(libraryLook(key, c.id), c.id)
      assert.equal((await c.load()).look.buildId, c.id)
    }
    assert.equal(EARLIER_LOOKS[key].find((e) => e.made === "2026-12-21")?.look, GATE_AND_SQUARE[key])
  }
  // No other standalone (non-made) place wears Harvest Fair's own layout.
  assert.deepEqual(Object.keys(LOOKS).filter((key) => LOOKS[key].harvestFair && !LOOKS[key].made).sort(), Object.keys(kept).sort())
})

test("Opus 5.6's Harvest Square keeps the set's marks and cameras, and Codex 6's footprints, crowd and gate", async () => {
  const { parseSet, buildSetGeometry } = await import("@d20/stage/spec/build")
  const { createStubLibrary } = await import("@d20/stage/materials/library")
  const base = await SETS[SQUARE]()
  const saved = structuredClone(base)
  const look = LOOKS[SQUARE]
  const before = parseSet(structuredClone(base))
  const after = parseSet(await playedSet(base, look))
  const old = parseSet(await playedSet(structuredClone(base), GATE_AND_SQUARE[SQUARE]))
  assert.deepEqual(base, saved)
  for (const key of ["camera", "marks", "shots"] as const) assert.deepEqual(after[key], before[key], key)
  assert.deepEqual({ ...after.crowd, library: "" }, { ...old.crowd, library: "" })
  // The South Gate stands at the square's back with its rolling doors, whatever the paintings show (plans/kordavos-gate-to-square.md).
  const gate = (set: typeof after) => set.objects.filter((o) => (o as { id?: string }).id?.startsWith("join-kordavos-south-gate"))
  assert.match(JSON.stringify(gate(after)), /"type":"gatehouse"[^}]*"slide":4/)
  assert.deepEqual(gate(after), gate(old))
  // The Church of Valkara rises where Codex 6's square has its dome.
  const church = (set: typeof after) => set.objects.find((o) => (o as { id?: string }).id === "temple-valkara") as { type: string; at?: unknown }
  assert.equal(church(after).type, "fairTemple")
  assert.deepEqual(church(after).at, church(old).at)
  // Lots are written to the millimetre, so a solid may sit a hair from where the row drew it.
  const solids = (set: typeof after) => buildSetGeometry(set, createStubLibrary(set.materials)).footprints as unknown as Record<string, number | string>[]
  const [was, is] = [solids(old), solids(after)]
  const same = (keys: string[]) => (a: Record<string, number | string>, b: Record<string, number | string>) => a.kind === b.kind && keys.every((k) => a[k] === undefined || Math.abs(Number(a[k]) - Number(b[k])) < 0.03)
  const plan = same(["x", "z", "hw", "hd", "r"])
  const solid = same(["x", "z", "hw", "hd", "r", "height"])
  assert.equal(is.length, was.length)
  assert.deepEqual(was.filter((f) => !is.some((g) => plan(f, g))), [])
  // Codex 6's look stacks three piles of goods to another height. This build keeps the set's.
  const own = solids(before)
  assert.deepEqual(is.filter((f) => ![...was, ...own].some((g) => solid(f, g))), [])
  for (const spec of Object.values(after.materials)) for (const file of [("map" in spec && spec.map) || "", ("normal" in spec && spec.normal) || ""]) if (file) assert.ok(existsSync(`public${file}`), file)
  for (const file of Object.values(FAIR_FILES)) assert.ok(existsSync(`public${file}`), file)
})

test("Opus 5.6's Gates and clan conflict keep the marks, cameras, crowd and every solid people walk round", async () => {
  const { parseSet, buildSetGeometry } = await import("@d20/stage/spec/build")
  const { createStubLibrary } = await import("@d20/stage/materials/library")
  for (const key of [GATES, CONFLICT]) {
    const [old, after] = [parseSet(await playedSet(await SETS[key](), GATE_AND_SQUARE[key])), parseSet(await playedSet(await SETS[key](), LOOKS[key]))]
    for (const part of ["camera", "marks", "shots"] as const) assert.deepEqual(after[part], old[part], `${key} ${part}`)
    assert.deepEqual({ ...after.crowd, library: "" }, { ...old.crowd, library: "" }, key)
    // Behind the Gates' doors stands this build's own square, which nobody there can reach.
    const solids = (set: typeof after) => (buildSetGeometry(set, createStubLibrary(set.materials)).footprints as unknown as Record<string, number>[]).filter((f) => key !== GATES || f.z > -7)
    const [was, is] = [solids(old), solids(after)]
    const near = (a: Record<string, number>, b: Record<string, number>) => ["x", "z", "hw", "hd", "r"].every((k) => a[k] === undefined || Math.abs(a[k] - b[k]) < 0.03)
    assert.equal(is.length, was.length, key)
    assert.deepEqual(was.filter((f) => !is.some((g) => near(f, g))), [], key)
    // The rolling doors and their gap, by the rulings in plans/kordavos-gate-to-square.md.
    assert.match(JSON.stringify(after.objects), /"type":"gatehouse"[^}]*"slide":4/, key)
  }
})
