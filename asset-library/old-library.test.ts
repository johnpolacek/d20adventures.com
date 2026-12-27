import assert from "node:assert/strict"
import { existsSync, readFileSync } from "node:fs"
import test from "node:test"
import * as THREE from "three"
import { SETS } from "@d20/stage/sets"
import { buildSetGeometry, parseSet } from "@d20/stage/spec/build"
import { footprintGap } from "@d20/stage/spec/walk"
import { alternativeFor, libraryLook } from "./alternatives"
import { KORDAVOS_EARLIER, LOOKS } from "./looks"
import { EARLIER_LOOKS } from "./looks-earlier"
import { playedLook, playedSet } from "./play"

const set = "realm-of-myr/old-grand-library"
const library = async () => playedLook(set)!
const stagings = ["the-old-grand-library", "the-dust-settles"].map((name) => JSON.parse(readFileSync(`packages/stage/src/stagings/welcome-to-kordavos/${name}.json`, "utf8")) as { cast: { id: string; at: [number, number] }[] })

function build(spec: unknown) {
  const made = new Map<string, THREE.Material>()
  const materials = { get: (name: string) => made.get(name) ?? made.set(name, new THREE.MeshStandardMaterial({ name })).get(name) }
  return { ...buildSetGeometry(parseSet(spec), materials as never), drawn: made }
}
// To the centimetre. A table turned half round stands on the same ground.
const same = (key: string, value: unknown) => (typeof value !== "number" ? value : key === "ry" ? (((value % Math.PI) + Math.PI + 1e-6) % Math.PI).toFixed(3) : (value + 1e-9).toFixed(2).replace("-0.00", "0.00"))
const sorted = (list: object[]) => list.map((f) => JSON.stringify(Object.entries(f).map(([key, value]) => [key, same(key, value)]).sort())).sort()

test("the grand library keeps every footprint, anchor, mark and camera of the hall in play", async () => {
  const raw = await SETS[set]()
  const before = structuredClone(raw)
  const now = parseSet(await playedSet(raw, await library()))
  assert.deepEqual(raw, before, "the set itself is untouched")
  const played = parseSet(await playedSet(raw, KORDAVOS_EARLIER[set]))
  for (const part of ["marks", "shots", "camera"] as const) assert.deepEqual(now[part], played[part], part)
  const [a, b] = [build(played), build(now)]
  assert.ok(a.footprints.length > 100)
  assert.deepEqual(sorted(b.footprints), sorted(a.footprints))
  assert.deepEqual(sorted(b.anchors), sorted(a.anchors))
  for (const name of b.drawn.keys()) assert.ok(name in now.materials, `${name} has no finish`)
})

test("the grand library's readers sit clear of what is solid, of the cast and of each other", async () => {
  const look = await library()
  const readers = look.wyrmCompany!
  const { footprints } = build(await playedSet(await SETS[set](), look))
  assert.ok(readers.length >= 8, `${readers.length} reading`)
  for (const [i, p] of readers.entries()) {
    const who = `${p.who} at ${p.at}`
    assert.ok(existsSync(`asset-library/characters/${p.who}/character.json`), p.who)
    for (const q of readers.slice(i + 1)) assert.ok(Math.hypot(p.at[0] - q.at[0], p.at[1] - q.at[1]) > 0.45, `${who} and ${q.who} at ${q.at}`)
    for (const { cast } of stagings) for (const c of cast) assert.ok(Math.hypot(p.at[0] - c.at[0], p.at[1] - c.at[1]) > 0.45, `${who} and ${c.id}`)
    // A reader on a bench is over it. One on their feet is not.
    if (!p.seat) assert.ok(footprintGap(footprints, p.at[0], p.at[1]) > 0.2, `${who} is in something solid`)
  }
})

test("the game plays the grand library, and the builds before it are kept to compare", async () => {
  const look = await library()
  assert.equal(look, LOOKS[set])
  assert.equal(look.buildId, "opus-5.6")
  assert.equal(libraryLook(set, "opus-5.6"), "current")
  assert.equal((await alternativeFor(set)!.load()).look, KORDAVOS_EARLIER[set])
  assert.equal(EARLIER_LOOKS[set][0].look, KORDAVOS_EARLIER[set])
  for (const spec of Object.values(look.made!.materials)) for (const value of Object.values(spec)) if (typeof value === "string" && value.startsWith("/stage/")) assert.ok(existsSync(`public${value}`), value)
})
