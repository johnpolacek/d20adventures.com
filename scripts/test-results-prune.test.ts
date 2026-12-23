import assert from "node:assert/strict"
import { existsSync, mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { pruneTestResults } from "./test-results-prune"

test("deletes only files older than the cutoff, and folders they leave empty", async () => {
  const root = mkdtempSync(join(tmpdir(), "test-results-"))
  try {
    const old = new Date(Date.now() - 8 * 86400000)
    for (const dir of ["old", "mixed", "fresh"]) mkdirSync(join(root, dir))
    for (const file of ["old/a.png", "mixed/a.png", "mixed/b.png"]) writeFileSync(join(root, file), "frame")
    for (const file of ["old/a.png", "mixed/a.png", "old", "mixed"]) utimesSync(join(root, file), old, old)
    const { files } = await pruneTestResults(undefined, root)
    assert.equal(files, 2)
    assert.ok(!existsSync(join(root, "mixed/a.png")))
    assert.ok(existsSync(join(root, "mixed/b.png")))
    assert.ok(existsSync(join(root, "fresh")))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
