import { execFileSync } from "node:child_process"
import { readdirSync, rmSync, statSync } from "node:fs"
import { homedir } from "node:os"
import { join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

// Playthrough videos run about 3 GB each. record-playthrough.ts and `pnpm clean:space` clear those older than 3 days
// from ~/Desktop/d20-playthroughs, which is time enough to post one to YouTube. A finished video (.mp4) goes to the
// private bucket first (scripts/media-archive.ts) and stays on disk if that fails. An uncut recording (.mov, .wav) is
// deleted. `pnpm media:fetch` brings a video back.
export const PLAYTHROUGHS = join(homedir(), "Desktop", "d20-playthroughs")
const REPO = resolve(fileURLToPath(import.meta.url), "../../../..")
const DAYS = 3

export function prunePlaythroughs(days = DAYS) {
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000
  let files = 0
  let bytes = 0
  let names: string[] = []
  try {
    names = readdirSync(PLAYTHROUGHS)
  } catch {
    return { files, bytes }
  }
  const finished: string[] = []
  for (const name of names) {
    if (!/\.(mp4|mov|wav)$/.test(name)) continue
    const path = join(PLAYTHROUGHS, name)
    const s = statSync(path)
    if (!s.isFile() || s.mtimeMs > cutoff) continue
    if (name.endsWith(".mp4")) {
      finished.push(path)
      continue
    }
    rmSync(path)
    files++
    bytes += s.size
  }
  if (files) console.log(`pruned ${files} uncut recordings older than ${days} days, ${(bytes / 1e9).toFixed(1)} GB`)
  if (finished.length) {
    console.log(`archiving ${finished.length} playthrough videos older than ${days} days`)
    try {
      execFileSync("pnpm", ["media:archive", ...finished, "--prune"], { cwd: REPO, stdio: "inherit" })
    } catch {
      console.error("could not archive every playthrough video, so what is left stays on disk")
    }
  }
  return { files, bytes }
}
