import assert from "node:assert/strict"
import { existsSync, readFileSync } from "node:fs"
import test from "node:test"
import * as THREE from "three"
import { SETS } from "@d20/stage/sets"
import { buildSetGeometry, parseSet } from "@d20/stage/spec/build"
import { footprintGap } from "@d20/stage/spec/walk"
import { alternativeFor, libraryLook } from "./alternatives"
import { BALLROOM, BLADE, KEPT, LANES, moodOf, SOLID } from "./alternatives/blackthorn-ballroom"
import { flight, guestList } from "./alternatives/blackthorn-company"
import { drawnCurtain, WORDS } from "./alternatives/blackthorn-story"
import { KORDAVOS_EARLIER, LOOKS } from "./looks"
import { EARLIER_LOOKS } from "./looks-earlier"
import { playedLook, playedSet } from "./play"

const HALL = "realm-of-myr/blackthorn-ballroom"
const DRAKE = `${HALL}-drake`
const SCENES: Record<string, string[]> = { [HALL]: ["inside-the-ball", "the-blackthorns", "the-lady-and-the-bishop", "a-distraction"], [DRAKE]: ["the-speech", "death-to-the-murderer"] }
const ball = async (set: string) => playedLook(set)!
const staging = (scene: string) => JSON.parse(readFileSync(`packages/stage/src/stagings/welcome-to-kordavos/${scene}.json`, "utf8")) as { set: string; cast: { id: string; at?: [number, number] }[] }

function build(spec: unknown) {
  const made = new Map<string, THREE.Material>()
  const library = { get: (name: string) => made.get(name) ?? made.set(name, new THREE.MeshStandardMaterial({ name })).get(name) }
  return { ...buildSetGeometry(parseSet(spec), library as never), drawn: made }
}
const sorted = (list: object[]) => list.map((f) => JSON.stringify(Object.entries(f).sort())).sort()

for (const set of [HALL, DRAKE]) {
  test(`${set} keeps every footprint, anchor, mark and camera`, async () => {
    const raw = await SETS[set]()
    const before = structuredClone(raw)
    const now = parseSet(await playedSet(raw, await ball(set)))
    assert.deepEqual(raw, before, "the set itself is untouched")
    const old = parseSet(structuredClone(raw))
    for (const part of ["marks", "shots", "camera"] as const) assert.deepEqual(now[part], old[part], part)
    const [a, b] = [build(await playedSet(raw, KORDAVOS_EARLIER[set])), build(now)]
    assert.ok(a.footprints.length > 15)
    assert.deepEqual(sorted(b.footprints), sorted(a.footprints))
    assert.deepEqual(sorted(b.anchors), sorted(a.anchors))
    for (const name of b.drawn.keys()) assert.ok(name in now.materials, `${name} has no finish`)
  })

  test(`${set} is full, and its guests stand clear of what is solid and of each other`, async () => {
    const { footprints } = build(await playedSet(await SETS[set](), await ball(set)))
    for (const scene of SCENES[set]) {
      assert.equal(staging(scene).set, set, scene)
      const guests = guestList(moodOf(scene), KEPT)
      assert.ok(guests.length >= 90, `${guests.length} at ${scene}`)
      const floor = guests.filter((g) => !g.y)
      for (const [i, g] of floor.entries()) {
        const who = `${scene}: ${g.is} at ${g.at.map((n) => n.toFixed(2))}`
        for (const q of floor.slice(i + 1)) assert.ok(Math.hypot(g.at[0] - q.at[0], g.at[1] - q.at[1]) > 0.45, `${who} and ${q.is} at ${q.at}`)
        assert.ok(footprintGap(footprints, g.at[0], g.at[1]) > 0.2, `${who} is ${footprintGap(footprints, g.at[0], g.at[1]).toFixed(2)} m from something solid`)
      }
    }
  })

  test(`the game plays ${set}, and the builds before it are kept to compare`, async () => {
    const look = await ball(set)
    assert.equal(look, LOOKS[set])
    assert.equal(look.buildId, "opus-5.6")
    assert.equal(libraryLook(set, "opus-5.6"), "current")
    assert.equal((await alternativeFor(set)!.load()).look, KORDAVOS_EARLIER[set])
    assert.equal(EARLIER_LOOKS[set][0].look, KORDAVOS_EARLIER[set])
    for (const spec of Object.values(look.made!.materials)) for (const value of Object.values(spec)) if (typeof value === "string" && value.startsWith("/stage/")) assert.ok(existsSync(`public${value}`), value)
  })
}

const intro = (scene: string) => readFileSync(`content/settings/realm-of-myr/adventures/welcome-to-kordavos/encounters/${scene}.md`, "utf8").split("## Intro")[1].split("\n## ")[0]

test("what moves in the ballroom waits for words the story says", () => {
  assert.ok(intro("the-speech").includes(WORDS.curtain))
  assert.ok(intro("death-to-the-murderer").includes(WORDS.rout))
  assert.ok(intro("death-to-the-murderer").includes(WORDS.rope))
})

test("the drake is behind its curtain until the speech has it drawn", async () => {
  const set = await playedSet(await SETS[DRAKE](), await ball(DRAKE))
  const before = build(set)
  BALLROOM.visit!(set, "welcome-to-kordavos/the-speech", [])
  const after = build(set)
  assert.deepEqual(sorted(after.footprints), sorted(before.footprints))
  const made = new Map<string, THREE.Material>()
  const curtain = drawnCurtain(set, { get: (name: string) => made.get(name) ?? made.set(name, new THREE.MeshStandardMaterial({ name, vertexColors: true })).get(name) } as never)!
  const cloth = curtain.root.children.filter((c) => (c as THREE.Mesh).castShadow === false && c.frustumCulled === false) as THREE.Mesh[]
  assert.ok(cloth.length >= 1)
  // How wide a gap there is between the two halves, halfway up the cage.
  const gap = () => {
    let near = 9
    for (const mesh of cloth) { const at = mesh.geometry.attributes.position; for (let i = 0; i < at.count; i++) if (Math.abs(at.getY(i) - 2.4) < 0.5) { assert.ok(Number.isFinite(at.getX(i))); near = Math.min(near, Math.abs(at.getX(i) + 3.4)) } }
    return near * 2
  }
  assert.ok(gap() < 0.35, `shut, it leaves ${gap()} m`)
  const cords = curtain.root.children.filter((c) => !cloth.includes(c as THREE.Mesh))
  assert.ok(cords.length && cords.every((c) => !c.visible), "no cord hangs on a curtain that is shut")
  curtain.draw(1)
  assert.ok(cords.every((c) => c.visible))
  assert.ok(gap() > 2.6, `drawn, it leaves ${gap()} m`)
  curtain.draw(0)
  assert.ok(gap() < 0.35)
})

test("the guests who scatter end clear of what is solid, of the heroes' ways and of each other", async () => {
  const { footprints } = build(await playedSet(await SETS[DRAKE](), await ball(DRAKE)))
  const guests = guestList("speech", KEPT)
  const runs = flight(guests, BLADE, [...KEPT, ...LANES], SOLID)
  const floor = guests.map((g, i) => ({ g, run: runs[i] })).filter(({ g }) => !g.y)
  assert.ok(floor.filter((f) => f.run).length > floor.length * 0.9, `${floor.filter((f) => f.run).length} of ${floor.length} run`)
  const ends = floor.map(({ g, run }) => run?.to ?? g.at)
  for (const [i, [x, z]] of ends.entries()) {
    assert.ok(footprintGap(footprints, x, z) > 0.2, `${x.toFixed(2)}, ${z.toFixed(2)} is ${footprintGap(footprints, x, z).toFixed(2)} m from something solid`)
    for (const [a, b] of ends.slice(i + 1)) assert.ok(Math.hypot(a - x, b - z) > 0.45, `two at ${x.toFixed(2)}, ${z.toFixed(2)}`)
    if (floor[i].run) assert.ok(!LANES.some(([a, b, q]) => Math.hypot(a - x, b - z) < q))
  }
  for (const g of runs.filter((_, i) => guests[i].y)) assert.equal(g, null, "the gallery stays where it is")
})
