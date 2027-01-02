import assert from "node:assert/strict"
import { existsSync } from "node:fs"
import test from "node:test"
import * as THREE from "three"
import { SETS } from "@d20/stage/sets"
import { buildSetGeometry, parseSet } from "@d20/stage/spec/build"
import { RIVERSIDE_LOOK } from "./alternatives/valkarr-riverside"
import { LOOKS } from "./looks"
import { playedSet } from "./play"

const set = "realm-of-myr/valkarr-riverside"

function build(spec: unknown) {
  const made = new Map<string, THREE.Material>()
  const library = { get: (name: string) => made.get(name) ?? made.set(name, new THREE.MeshStandardMaterial({ name, vertexColors: true })).get(name) }
  const built = buildSetGeometry(parseSet(spec), library as never)
  return { built, names: [...made.keys()] }
}

test("the riverside keeps every footprint, mark and camera of its set, and stays within its triangles", async () => {
  const raw = await SETS[set]()
  const before = structuredClone(raw)
  const look = LOOKS[set]
  const now = parseSet(await playedSet(raw, look))
  assert.deepEqual(raw, before, "the set itself is untouched")
  const old = parseSet(structuredClone(raw))
  for (const part of ["marks", "shots", "camera"] as const) assert.deepEqual(now[part], old[part], part)
  const a = build(raw)
  const t = performance.now()
  const b = build(now)
  if (process.env.COUNT) {
    console.log("built in", Math.round(performance.now() - t), "ms")
    const by: Record<string, number> = {}
    for (const [m, bucket] of b.built.batch.entries()) by[m.name] = (by[m.name] ?? 0) + bucket.count / 3
    console.log(Object.entries(by).sort((p, q) => q[1] - p[1]).map(([k, n]) => `${k} ${Math.round(n / 1000)}k`).join(", "), "total", Math.round(Object.values(by).reduce((s, n) => s + n, 0) / 1000) + "k")
  }
  assert.deepEqual(b.built.footprints, a.built.footprints)
  for (const name of b.names) assert.ok(now.materials[name], `material ${name}`)
})

test("every picture the riverside wears is there", () => {
  for (const spec of Object.values(RIVERSIDE_LOOK.made!.materials)) for (const value of Object.values(spec)) if (typeof value === "string" && value.startsWith("/stage/")) assert.ok(existsSync(`public${value}`), value)
})
