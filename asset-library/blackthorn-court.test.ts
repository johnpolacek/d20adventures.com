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
import { COURT, courtGuests } from "./alternatives/blackthorn-court"

const SCENES: Record<string, string[]> = { "realm-of-myr/blackthorn-grounds": ["entry-to-the-ball", "the-chase", "the-hunt-for-the-assassin"] }
const look = async (set: string) => playedLook(set)!
const staging = (scene: string) => JSON.parse(readFileSync(`packages/stage/src/stagings/welcome-to-kordavos/${scene}.json`, "utf8")) as { set: string; cast: { name: string; at?: number[] }[] }

function build(spec: unknown) {
  const made = new Map<string, THREE.Material>()
  const library = { get: (name: string) => made.get(name) ?? made.set(name, new THREE.MeshStandardMaterial({ name })).get(name) }
  return { ...buildSetGeometry(parseSet(spec), library as never), drawn: made }
}
const sorted = (list: object[]) => list.map((f) => JSON.stringify(Object.entries(f).sort())).sort()

for (const [set, scenes] of Object.entries(SCENES)) {
  test(`${set} keeps every footprint, anchor, mark and camera`, async () => {
    const raw = await SETS[set]()
    const before = structuredClone(raw)
    const now = parseSet(await playedSet(raw, await look(set)))
    assert.deepEqual(raw, before, "the set itself is untouched")
    const old = parseSet(structuredClone(raw))
    for (const part of ["marks", "shots", "camera"] as const) assert.deepEqual(now[part], old[part], part)
    const [a, b] = [build(await playedSet(raw, KORDAVOS_EARLIER[set])), build(now)]
    assert.ok(a.footprints.length > 2)
    assert.deepEqual(sorted(b.footprints), sorted(a.footprints))
    assert.deepEqual(sorted(b.anchors), sorted(a.anchors))
    for (const name of b.drawn.keys()) assert.ok(name in now.materials, `${name} has no finish`)
  })

  test(`${set} stands nobody in anything solid`, async () => {
    const { footprints } = build(await playedSet(await SETS[set](), await look(set)))
    for (const scene of scenes) {
      const { set: at, cast } = staging(scene)
      assert.equal(at, set, scene)
      for (const { name, at: p } of cast) if (p) assert.ok(footprintGap(footprints, p[0], p[p.length - 1]) > 0.2, `${name} at ${scene} is ${footprintGap(footprints, p[0], p[p.length - 1]).toFixed(2)} m from something solid`)
    }
  })

  test(`the game plays ${set}, and the builds before it are kept to compare`, async () => {
    const now = await look(set)
    assert.equal(now, LOOKS[set])
    assert.equal(now.buildId, "opus-5.6")
    assert.equal(libraryLook(set, "opus-5.6"), "current")
    assert.equal((await alternativeFor(set)!.load()).look, KORDAVOS_EARLIER[set])
    assert.equal(EARLIER_LOOKS[set][0].look, KORDAVOS_EARLIER[set])
    for (const spec of Object.values(now.made!.materials)) for (const value of Object.values(spec)) if (typeof value === "string" && value.startsWith("/stage/")) assert.ok(existsSync(`public${value}`), value)
  })

  test(`${set} keeps its guests off the cast, out of the walls and in its own light`, async () => {
    const { footprints } = build(await playedSet(await SETS[set](), await look(set)))
    for (const scene of scenes) {
      const { cast } = staging(scene)
      const guests = courtGuests(`welcome-to-kordavos/${scene}`)
      assert.ok(guests.length > 5, scene)
      for (const { at, is } of guests) {
        for (const { name, at: p } of cast) if (p) assert.ok(Math.hypot(p[0] - at[0], p[p.length - 1] - at[1]) > 0.8, `a ${is} stands on ${name} at ${scene}`)
        if (at[1] > -10.8) assert.ok(footprintGap(footprints, at[0], at[1]) > 0.15, `a ${is} at ${at.map((v) => v.toFixed(1))} stands in something solid, ${scene}`)
      }
      const lit = structuredClone(await playedSet(await SETS[set](), await look(set)))
      COURT.visit!(lit, `welcome-to-kordavos/${scene}`, [])
      const { atmosphere, backdrops } = parseSet(lit) as unknown as { atmosphere: { lights: unknown[] }; backdrops: unknown[] }
      assert.ok(atmosphere.lights.length <= 8 && backdrops.length <= 4)
    }
  })
}
