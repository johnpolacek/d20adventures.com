// Deletes old or oversized captures in raw/captures, so runs of capture.ts do not pile up gigabytes of frames.
// A plate to keep longer gets a line in raw/captures/keep.txt: a file name, or a pattern with `*`, such as inn-*-view*.
// capture.ts runs this on every start. `pnpm clean:space` runs it too.

import { readdir, readFile, rm, stat } from "node:fs/promises"
import { join } from "node:path"

export const CAPTURES = "lab/stage-art/raw/captures"
const THREE_DAYS = 3 * 24 * 60 * 60 * 1000
const MAX_BYTES = 500 * 1024 * 1024

const glob = (pattern: string) => new RegExp(`^${pattern.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*")}$`)

export async function pruneCaptures(maxAge = THREE_DAYS, maxBytes = MAX_BYTES) {
  const names = await readdir(CAPTURES).catch(() => [] as string[])
  const keep = (await readFile(join(CAPTURES, "keep.txt"), "utf8").catch(() => ""))
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"))
    .map(glob)
  const cutoff = Date.now() - maxAge
  let files = 0
  let bytes = 0
  const live: { path: string; size: number; mtimeMs: number }[] = []
  for (const name of names) {
    if (name === "keep.txt" || keep.some((k) => k.test(name))) continue
    const path = join(CAPTURES, name)
    const s = await stat(path).catch(() => null)
    if (!s?.isFile()) continue
    if (s.mtimeMs <= cutoff) {
      await rm(path)
      files++
      bytes += s.size
    } else {
      live.push({ path, size: s.size, mtimeMs: s.mtimeMs })
    }
  }
  let total = live.reduce((sum, f) => sum + f.size, 0)
  if (total > maxBytes) {
    live.sort((a, b) => a.mtimeMs - b.mtimeMs)
    for (const f of live) {
      if (total <= maxBytes) break
      await rm(f.path)
      total -= f.size
      files++
      bytes += f.size
    }
  }
  if (files) console.log(`pruned ${files} captures, ${(bytes / 1e6).toFixed(0)} MB`)
  return { files, bytes }
}

if (process.argv[1]?.endsWith("prune.ts")) void pruneCaptures()
