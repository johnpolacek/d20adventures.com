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

const set = "realm-of-myr/silver-serpent-tavern"
const serpent = async () => playedLook(set)!
const staging = JSON.parse(readFileSync("packages/stage/src/stagings/welcome-to-kordavos/the-silver-serpent-tavern.json", "utf8")) as { cast: { id: string; at: [number, number] }[] }

function build(spec: unknown) {
  const made = new Map<string, THREE.Material>()
  const library = { get: (name: string) => made.get(name) ?? made.set(name, new THREE.MeshStandardMaterial({ name })).get(name) }
  return { ...buildSetGeometry(parseSet(spec), library as never), drawn: made }
}
const sorted = (list: object[]) => list.map((f) => JSON.stringify(Object.entries(f).sort())).sort()

test("the serpent tavern keeps every footprint, anchor, mark and camera", async () => {
  const raw = await SETS[set]()
  const before = structuredClone(raw)
  const now = parseSet(await playedSet(raw, await serpent()))
  assert.deepEqual(raw, before, "the set itself is untouched")
  const old = parseSet(structuredClone(raw))
  for (const part of ["marks", "shots", "camera"] as const) assert.deepEqual(now[part], old[part], part)
  const [a, b] = [build(await playedSet(raw, KORDAVOS_EARLIER[set])), build(now)]
  assert.ok(a.footprints.length > 15)
  assert.deepEqual(sorted(b.footprints), sorted(a.footprints))
  assert.deepEqual(sorted(b.anchors), sorted(a.anchors))
  for (const name of b.drawn.keys()) assert.ok(name in now.materials, `${name} has no finish`)
})

test("the serpent tavern's crowd stands clear of what is solid, of the cast and of each other", async () => {
  const look = await serpent()
  const company = look.wyrmCompany!
  const { footprints } = build(await playedSet(await SETS[set](), look))
  assert.ok(company.length >= 40, `${company.length} in the room`)
  for (const [i, p] of company.entries()) {
    const who = `${p.who} at ${p.at}`
    assert.ok(existsSync(`asset-library/characters/${p.who}/character.json`), p.who)
    for (const q of company.slice(i + 1)) assert.ok(Math.hypot(p.at[0] - q.at[0], p.at[1] - q.at[1]) > 0.45, `${who} and ${q.who} at ${q.at}`)
    for (const c of staging.cast) assert.ok(Math.hypot(p.at[0] - c.at[0], p.at[1] - c.at[1]) > 0.45, `${who} and ${c.id}`)
    // On the long bench a body is over its seat.
    // Behind the bar is only the keeper's own way, a third of a metre between the counter and the shelves.
    const least = p.at[0] > 4.5 && p.at[1] > -7 && p.at[1] < 1 ? 0.14 : 0.2
    if (!(p.at[0] < -3.9 && p.at[1] < -8)) assert.ok(footprintGap(footprints, p.at[0], p.at[1]) > least, `${who} is ${footprintGap(footprints, p.at[0], p.at[1]).toFixed(2)} m from something solid`)
  }
})

test("the game plays the serpent tavern, and the builds before it are kept to compare", async () => {
  const look = await serpent()
  assert.equal(look, LOOKS[set])
  assert.equal(look.buildId, "opus-5.6")
  assert.equal(libraryLook(set, "opus-5.6"), "current")
  assert.equal((await alternativeFor(set)!.load()).look, KORDAVOS_EARLIER[set])
  assert.equal(EARLIER_LOOKS[set][0].look, KORDAVOS_EARLIER[set])
  for (const spec of Object.values(look.made!.materials)) for (const value of Object.values(spec)) if (typeof value === "string" && value.startsWith("/stage/")) assert.ok(existsSync(`public${value}`), value)
})
