import { existsSync, readFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

// Resolves practice vs. held-out eval files (`check-probes.json`, `scene-probes.json`, `playtest-plans.json`).
// Practice is the default so iterative tuning never reads or overfits to `holdout/`.

export type Suite = "practice" | "holdout" | "all"

const here = fileURLToPath(new URL(".", import.meta.url))

export function parseSuite(raw: string | undefined): Suite {
  const s = (raw ?? "practice").toLowerCase()
  if (s === "practice" || s === "holdout" || s === "all") return s
  throw new Error(`Invalid --suite "${raw}". Expected practice, holdout, or all.`)
}

export function suiteFiles(filename: "check-probes.json" | "scene-probes.json" | "playtest-plans.json", suite: Suite, customPath?: string): string[] {
  if (customPath) return [resolve(customPath)]
  const practice = join(here, filename)
  const holdout = join(here, "holdout", filename)
  if (suite === "practice") return [practice]
  if (suite === "holdout") {
    if (!existsSync(holdout)) throw new Error(`No held-out suite at ${holdout}`)
    return [holdout]
  }
  return existsSync(holdout) ? [practice, holdout] : [practice]
}

export function loadArraySuite<T>(filename: "check-probes.json", suite: Suite, customPath?: string): T[] {
  const files = suiteFiles(filename, suite, customPath)
  return files.flatMap((file) => JSON.parse(readFileSync(file, "utf8")) as T[])
}

export function loadRecordSuite<T>(filename: "scene-probes.json" | "playtest-plans.json", suite: Suite, customPath?: string): Record<string, T> {
  const files = suiteFiles(filename, suite, customPath)
  const merged: Record<string, T> = {}
  for (const file of files) {
    const entries = JSON.parse(readFileSync(file, "utf8")) as Record<string, T>
    for (const [k, v] of Object.entries(entries)) {
      if (k in merged) throw new Error(`Duplicate eval id "${k}" across ${files.join(", ")}`)
      merged[k] = v
    }
  }
  return merged
}
