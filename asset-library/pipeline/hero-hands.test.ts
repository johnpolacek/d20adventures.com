import assert from "node:assert/strict"
import { mkdtemp, copyFile, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import sharp from "sharp"
import { existsSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { Vector3 } from "three"
import { handSections } from "./handcheck"
import { angles, modes, protection, reduceHero, references } from "./hero-hands"

test("the two Hi3D trials have distinct settings and require four matching, distinct views", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "hero-views-"))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const path = (angle: string) => join(dir, "apose-" + angle + ".png")
  const create = (angle: string, n: number, height = 1536) =>
    sharp({ create: { width: 1024, height, channels: 3, background: { r: n, g: 0, b: 0 } } })
      .png()
      .toFile(path(angle))
  for (const [i, angle] of angles.entries()) await create(angle, i)
  const key = await references(dir, "quality", true)
  assert.equal(modes.quality.faces, 2_000_000)
  assert.equal(modes.master.faces, 5_000_000)
  assert.notEqual(key, await references(dir, "master"))
  await create("back", 109)
  assert.notEqual(key, await references(dir, "quality"))
  await copyFile(path("back"), path("right"))
  await assert.rejects(references(dir, "quality"), /Duplicate/)
  await create("right", 4, 1570)
  await assert.rejects(references(dir, "quality"), /matching/)
  await create("right", 4, 768)
  await assert.rejects(references(dir, "quality"), /matching/)
  await rm(path("right"))
  await assert.rejects(references(dir, "quality"), /ENOENT/)
})

test("guides lock hands and head without protecting the trunk", () => {
  const coords = Float32Array.from(Array.from({ length: 120 }, () => [1, 0, 0, -1, 0, 0, 0, 1, 0, 0, 0, 0]).flat())
  const guide = { left: [1, 0, 0, 1, -0.2, 0], right: [-1, 0, 0, -1, -0.2, 0], head: [0, 1, 0, 0.2] }
  const { lock, counts } = protection(coords, guide)
  assert.deepEqual(counts, [120, 120, 120])
  assert.deepEqual([...lock.slice(0, 4)], [1, 1, 1, 0])
  assert.throws(() => protection(coords, { ...guide, left: guide.right }), /Overlapping/)
  assert.throws(() => protection(coords, { ...guide, head: [10, 10, 10, 0.1] }), /missed/)
  assert.throws(() => protection(coords, { ...guide, left: Array(6).fill(0) }), /Zero length/)
})

// Real inputs are local, generated GLBs. Exercise both reduction paths when available.
const raw = fileURLToPath(new URL("../characters/thalbern-hi3d/pilot/model.glb", import.meta.url))
test("the cached Hi3D hand branches survive reduction", { skip: !existsSync(raw) }, async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "hero-model-"))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const out = join(dir, "reduced.glb")
  const guide = {
    left: [0.24, 0.057, 0.02, 0.274, -0.048, 0.036],
    right: [-0.237, 0.06, 0.022, -0.271, -0.047, 0.034],
    head: [0, 0.442, 0.033, 0.069],
  }
  for (const target of [70_000, 40_000]) {
    const report = await reduceHero(raw, out, guide, target)
    assert(report.after <= target * 1.05)
    assert(report.locked > 0)
    if (report.before === report.intermediate)
      assert.equal(
        report.locked,
        report.originalDetail.reduce((a, b) => a + b, 0),
      )
    for (const row of [guide.left, guide.right]) {
      const wrist = new Vector3().fromArray(row),
        tip = new Vector3().fromArray(row, 3)
      const branches = async (file: string) => (await handSections(file, wrist, tip)).map((r) => r.branches)
      assert.deepEqual(await branches(out), await branches(raw))
    }
  }
})
