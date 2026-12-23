// Deletes frames and logs in test-results older than a week. They are scratch: a frame worth keeping is copied into a
// scorecard's comparisons first. stage-verify.ts runs this on every start, and `pnpm clean:space` runs it too.

import { readdir, rm, rmdir, stat } from "node:fs/promises"
import { join } from "node:path"

const DIR = "test-results"
const WEEK = 7 * 24 * 60 * 60 * 1000

export async function pruneTestResults(maxAge = WEEK, root = DIR) {
  const cutoff = Date.now() - maxAge
  let files = 0
  let bytes = 0
  const clear = async (dir: string) => {
    for (const entry of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
      const path = join(dir, entry.name)
      const s = await stat(path).catch(() => null)
      if (!s) continue
      if (entry.isDirectory()) {
        await clear(path)
        // Only an old folder left empty goes, so one another run has just made stays.
        if (s.mtimeMs <= cutoff) await rmdir(path).catch(() => {})
      } else if (entry.isFile() && s.mtimeMs <= cutoff) {
        await rm(path, { force: true })
        files++
        bytes += s.size
      }
    }
  }
  await clear(root)
  if (files) console.log(`pruned ${files} test results older than ${Math.round(maxAge / 86400000)} days, ${(bytes / 1e6).toFixed(0)} MB`)
  return { files, bytes }
}
