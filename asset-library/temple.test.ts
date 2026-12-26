import assert from "node:assert/strict"
import { existsSync } from "node:fs"
import test from "node:test"
import * as THREE from "three"
import { SETS } from "@d20/stage/sets"
import { buildSetGeometry, parseSet } from "@d20/stage/spec/build"
import { coverBetween, FEET_PER_METRE, type Solid } from "@d20/gm-core/sheet/space"
import { alternativeFor, alternativesFor, libraryLook } from "./alternatives"
import { LOOKS, TEMPLES } from "./looks"
import { EARLIER_LOOKS } from "./looks-earlier"
import { builtPlay, playedLook, playedSet } from "./play"
import { discoverAdventureStage } from "../lib/wiki-adventures/stage-discovery"

const KEY = "realm-of-myr/forgotten-temple"
const temple = async () => playedLook(KEY)!

function build(spec: unknown) {
  const made = new Map<string, THREE.Material>()
  const library = { get: (name: string) => made.get(name) ?? made.set(name, new THREE.MeshStandardMaterial({ name })).get(name) }
  return buildSetGeometry(parseSet(spec), library as never)
}
const sorted = (list: object[]) => list.map((f) => JSON.stringify(Object.entries(f).sort())).sort()

test("the marble grove keeps every footprint, anchor, mark and camera, and its trunks stand as high as they look", async () => {
  const raw = await SETS[KEY]()
  const before = structuredClone(raw)
  const now = parseSet(await playedSet(raw, await temple()))
  assert.deepEqual(raw, before, "the set itself is untouched")
  const old = parseSet(structuredClone(raw))
  for (const part of ["marks", "shots", "camera"] as const) assert.deepEqual(now[part], old[part], part)
  const [a, b] = [build(raw), build(now)]
  assert.ok(a.footprints.length > 10)
  const ground = (list: typeof a.footprints) => sorted(list.map(({ height: _, ...f }) => f))
  assert.deepEqual(ground(b.footprints), ground(a.footprints))
  const trunks = b.footprints.filter((f) => Math.abs(Math.abs(f.x) - 5.4) < 0.01 && f.kind === "rect" && f.hw === 0.75)
  assert.equal(trunks.length, 8)
  for (const t of trunks) assert.equal(t.height, 7)
  // Whoever stands behind one cannot be shot, as the rules read the plan.
  const feet = trunks.map((t) => (t.kind === "rect" ? { kind: "rect", x: t.x * FEET_PER_METRE, y: t.z * FEET_PER_METRE, halfWidth: t.hw * FEET_PER_METRE, halfDepth: t.hd * FEET_PER_METRE, turn: t.ry, top: t.height! * FEET_PER_METRE } : null)) as Solid[]
  const at = (x: number, z: number) => ({ at: { x: x * FEET_PER_METRE, y: z * FEET_PER_METRE } })
  assert.equal(coverBetween(feet, at(5.4, -8.5), at(5.4, -13)), "total")
  assert.equal(coverBetween(feet, at(0, -8.5), at(0, -13)), "none")
  assert.deepEqual(sorted(b.anchors), sorted(a.anchors))
})

test("the heavens are the ones the set first laid out", async () => {
  const raw = (await SETS[KEY]()) as { objects: { type: string; material?: string }[] }
  const now = (await playedSet(structuredClone(raw) as never, await temple())) as unknown as { objects: { type: string; bright?: number[][]; lines?: number[][][] }[] }
  const vault = now.objects.find((o) => o.type === "tplHeaven")!
  assert.equal(vault.bright!.length, raw.objects.filter((o) => o.material === "starBright").length)
  assert.equal(vault.lines!.length, raw.objects.filter((o) => o.material === "starLine").length)
  assert.equal(now.objects.filter((o) => o.type === "tplOak").length, 8)
})

test("the game plays the marble grove, and the two temples before it are kept to compare", async () => {
  const look = await temple()
  assert.equal(look, LOOKS[KEY])
  assert.equal(look.buildId, "opus-5.6")
  assert.equal(look.made!.place, "temple")
  // The desktop package carries the look as JSON.
  assert.deepEqual(JSON.parse(JSON.stringify(look)), look)
  assert.deepEqual(discoverAdventureStage("realm-of-myr", "welcome-to-kordavos").looks[KEY], look)
  assert.deepEqual([libraryLook(KEY), libraryLook(KEY, "opus-5.6"), libraryLook(KEY, "codex-6"), libraryLook(KEY, "original")], ["current", "current", "codex-6", "original"])
  assert.deepEqual(alternativesFor(KEY).map((c) => [c.id, c.currentLabel]), [["codex-6", "Opus 5.6"], ["original", "Opus 5.6"]])
  assert.equal((await alternativeFor(KEY)!.load()).look, TEMPLES[KEY])
  assert.equal(TEMPLES[KEY].buildId, "codex-6")
  assert.equal(EARLIER_LOOKS[KEY][0].look, TEMPLES[KEY])
  for (const spec of Object.values(look.made!.materials)) for (const value of Object.values(spec)) if (typeof value === "string" && value.startsWith("/stage/")) assert.ok(existsSync(`public${value}`), value)
})

test("the marble grove keeps the priest's landing and the Key on the altar", async () => {
  const raw = await SETS[KEY]()
  const visit = async (id: string, changes: string[]) => (await builtPlay(raw, { id: `welcome-to-kordavos/${id}`, set: KEY, cast: [] }, await temple(), { changes })).set as unknown as { shots: Record<string, unknown>; objects: object[] }
  const [plain, stair, end, key] = [await visit("forgotten-temple", []), await visit("forgotten-temple", ["priest-stair"]), await visit("final-confrontation", []), await visit("final-confrontation", ["key-on-altar"])]
  assert.equal(plain.shots.landing, undefined)
  assert.ok(stair.shots.landing)
  assert.equal(key.objects.length, end.objects.length + 3)
  assert.ok(key.shots.offering)
  build(key)
})
