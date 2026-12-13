import assert from "node:assert/strict"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { resolve } from "node:path"
import { test } from "node:test"
import { propBuild } from "./props/source"

test("a Baku sketch cannot take over a Python build", t => {
  const dir = mkdtempSync(resolve(tmpdir(), "d20-prop-"))
  t.after(() => rmSync(dir, { recursive: true }))
  const spec = resolve(dir, "parts.json")
  writeFileSync(spec, "{}")
  writeFileSync(resolve(dir, "baku-source.blend"), "")
  assert.throws(() => propBuild(dir), /build\.py/)
  const script = resolve(dir, "build.py")
  writeFileSync(script, "")
  assert.deepEqual(propBuild(dir), { script, args: [] })
  writeFileSync(spec, JSON.stringify({ source: "typo" }))
  assert.throws(() => propBuild(dir), /Unknown source/)
})

test("the library props rebuild through the stock Blender bake script", () => {
  const script = resolve("asset-library/props/baku_bake.py")
  for (const id of ["globe", "candle-stand", "candle-stand-archive"]) {
    const dir = resolve("asset-library/props", id)
    assert.deepEqual(propBuild(dir), { script, args: [dir] })
  }
})
