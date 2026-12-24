import assert from "node:assert/strict"
import { existsSync, readFileSync } from "node:fs"
import test from "node:test"
import * as THREE from "three"
import { SETS } from "@d20/stage/sets"
import { buildSetGeometry, parseSet } from "@d20/stage/spec/build"
import type { Footprint } from "@d20/stage/builders/types"
import { footprintGap } from "@d20/stage/spec/walk"
import { alternativesFor, libraryLook } from "./alternatives"
import { SQUARED } from "./alternatives/wyrm-hall"
import { markBuiltProps } from "./hero-props"
import { LOOKS } from "./looks"
import { playedSet } from "./play"

const INNS = ["realm-of-myr/dragonbone-inn", "realm-of-myr/dragonbone-inn-morning"]
function build(spec: unknown) {
  const made = new Map<string, THREE.Material>()
  const library = { get: (name: string) => made.get(name) ?? made.set(name, new THREE.MeshStandardMaterial({ name })).get(name) }
  return buildSetGeometry(parseSet(spec), library as never)
}
const wyrm = async (inn: string) => (await alternativesFor(inn).find((c) => c.id === "opus-5.6")!.load()).look!

const SCENES: Record<string, string[]> = {
  "realm-of-myr/dragonbone-inn": ["the-dragonbone-inn", "an-unsolicited-opportunity"],
  "realm-of-myr/dragonbone-inn-morning": ["morning-at-the-dragonbone"],
}
type Spot = { x: number; z: number }
const placed = (inn: string) => SCENES[inn].flatMap((scene) => (JSON.parse(readFileSync(`packages/stage/src/stagings/welcome-to-kordavos/${scene}.json`, "utf8")).cast as { id: string; at: [number, number] }[]).map((c) => ({ id: `${scene}/${c.id}`, x: c.at[0], z: c.at[1] })))
// Everywhere a body can walk to from the front door, over a grid a hand wide.
function walked(footprints: Footprint[], from: Spot) {
  const step = 0.1
  const key = (i: number, j: number) => `${i},${j}`
  const seen = new Set<string>([key(0, 0)])
  const open: [number, number][] = [[0, 0]]
  while (open.length) {
    const [i, j] = open.pop()!
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const [m, n] = [i + di, j + dj]
      const [x, z] = [from.x + m * step, from.z + n * step]
      if (seen.has(key(m, n)) || Math.abs(x) > 7 || z > 5 || z < -8.6 || footprintGap(footprints, x, z) < 0.24) continue
      seen.add(key(m, n))
      open.push([m, n])
    }
  }
  return (to: Spot) => [-2, -1, 0, 1, 2].some((i) => [-2, -1, 0, 1, 2].some((j) => seen.has(key(Math.round((to.x - from.x) / step) + i, Math.round((to.z - from.z) / step) + j))))
}

for (const inn of INNS) {
  test(`${inn}: the wyrm hall keeps the inn's marks and cameras, and all it adds stands clear of them`, async () => {
    const raw = await SETS[inn]()
    const before = structuredClone(raw)
    const look = await wyrm(inn)
    const now = parseSet(await playedSet(raw, look))
    assert.deepEqual(raw, before, "the set itself is untouched")
    const old = parseSet(structuredClone(raw))
    for (const part of ["marks", "shots", "camera"] as const) assert.deepEqual(now[part], old[part], part)
    const [a, b] = [build(raw), build(now)]
    // The two round tables are squared where they stood. Everything else solid is where the inn has it.
    const was = (at: Spot) => [...SQUARED.keys()].some((k) => k === `${at.x},${at.z}`)
    const shape = (f: Footprint) => JSON.stringify({ ...f, id: undefined })
    const kept = new Set(b.footprints.map(shape))
    const lost = a.footprints.filter((f) => !kept.has(shape(f)))
    assert.ok(a.footprints.length > 20)
    assert.equal(lost.filter((f) => !was(f)).length, 0, JSON.stringify(lost))
    for (const [k, t] of SQUARED) assert.ok(Math.hypot(...k.split(",").map((n, i) => Number(n) - t.at[i])) < 0.31, k)
    const extra = b.footprints.length - a.footprints.length
    assert.equal(extra, look.wyrmCompany!.length > 20 ? 5 : 0, "a full house adds three tables, a bench and a settle")
    // Nobody the story places stands in anything new, and every named place is still reached from the door.
    const spots: (Spot & { id: string })[] = [...placed(inn), ...Object.entries(old.marks as Record<string, { at: [number, number] }>).map(([id, m]) => ({ id, x: m.at[0], z: m.at[1] }))]
    for (const p of spots) assert.ok(footprintGap(b.footprints, p.x, p.z) >= Math.min(0.3, footprintGap(a.footprints, p.x, p.z)) - 1e-6, `${p.id} stands ${footprintGap(b.footprints, p.x, p.z).toFixed(2)} m from something solid`)
    const door = { x: 0.6, z: 4.1 }
    const [then, today] = [walked(a.footprints, door), walked(b.footprints, door)]
    for (const p of spots) if (then(p)) assert.ok(today(p), `${p.id} can no longer be reached from the door`)
  })

  test(`${inn}: the company sits apart, on real figures, at tables it can reach`, async () => {
    const company = (await wyrm(inn)).wyrmCompany!
    const { footprints } = build(parseSet(await playedSet(await SETS[inn](), await wyrm(inn))))
    assert.ok(inn.endsWith("morning") ? company.length < 10 : company.length >= 40, `${company.length} in the room`)
    for (const [i, p] of company.entries()) {
      assert.ok(existsSync(`asset-library/characters/${p.who}/character.json`), p.who)
      for (const q of company.slice(i + 1)) assert.ok(Math.hypot(p.at[0] - q.at[0], p.at[1] - q.at[1]) > 0.5, `${p.who} at ${p.at} and ${q.who} at ${q.at}`)
      // On the bench and the settle a body is over its seat. Elsewhere it is clear of what is solid.
      if (!(p.at[0] < -6.5 || (p.at[1] > 4.6 && p.at[0] < 0))) assert.ok(footprintGap(footprints, p.at[0], p.at[1]) > 0.2, `${p.who} at ${p.at} is ${footprintGap(footprints, p.at[0], p.at[1]).toFixed(2)} m from something solid`)
    }
  })

  test(`${inn}: the wyrm hall is a choice beside the inn the game plays`, async () => {
    const look = await wyrm(inn)
    assert.equal(look.buildId, "opus-5.6")
    assert.notEqual(LOOKS[inn].buildId, look.buildId)
    assert.equal(LOOKS[inn].wyrmHall, undefined)
    assert.equal(libraryLook(inn, "opus-5.6"), "opus-5.6")
    for (const spec of Object.values(look.wyrmHall!)) for (const value of Object.values(spec)) if (typeof value === "string" && value.startsWith("/stage/")) assert.ok(existsSync(`public${value}`), value)
    const set = await playedSet(await SETS[inn](), look)
    assert.deepEqual(markBuiltProps(set as never).filter((p) => p.type === "wyrmSkull").map((p) => p.def.id), ["wyrm-skull"])
  })
}
