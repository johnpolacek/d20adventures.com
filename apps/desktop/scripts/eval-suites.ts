import { existsSync, readFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { probeIds, suites as benchSuites, type Suite as BenchSuite } from "@d20/bench/suite"

// Resolves practice vs. held-out eval files (`check-probes.json`, `scene-probes.json`, `playtest-plans.json`).
// Practice is the default so iterative tuning never reads or overfits to `holdout/`.
// A D20 Bench suite (`bench-v1`) is a fixed list of practice plans and probes from `@d20/bench`. Runs on it are stamped
// with its id, which the bench's results script requires (plans/bench.md).

export type Suite = "practice" | "holdout" | "all" | `bench-${string}`

const here = fileURLToPath(new URL(".", import.meta.url))

export function parseSuite(raw: string | undefined): Suite {
  const s = (raw ?? "practice").toLowerCase()
  if (s === "practice" || s === "holdout" || s === "all") return s
  if (s.startsWith("bench-") && benchSuites[s]) return s as Suite
  throw new Error(`Invalid --suite "${raw}". Expected practice, holdout, all, or a bench suite (${Object.keys(benchSuites).join(", ")}).`)
}

/** The bench suite a suite names, or undefined for practice, holdout and all. */
export const benchSuiteOf = (suite: Suite): BenchSuite | undefined => benchSuites[suite]

export function suiteFiles(filename: "check-probes.json" | "scene-probes.json" | "playtest-plans.json", suite: Suite, customPath?: string): string[] {
  if (customPath) return [resolve(customPath)]
  const practice = join(here, filename)
  const holdout = join(here, "holdout", filename)
  if (suite === "practice" || benchSuiteOf(suite)) return [practice]
  if (suite === "holdout") {
    if (!existsSync(holdout)) throw new Error(`No held-out suite at ${holdout}`)
    return [holdout]
  }
  return existsSync(holdout) ? [practice, holdout] : [practice]
}

export function loadArraySuite<T extends { id: string }>(filename: "check-probes.json", suite: Suite, customPath?: string): T[] {
  const files = suiteFiles(filename, suite, customPath)
  const all = files.flatMap((file) => JSON.parse(readFileSync(file, "utf8")) as T[])
  const bench = benchSuiteOf(suite)
  if (!bench) return all
  const ids = new Set(probeIds(bench))
  return all.filter((p) => ids.has(p.id))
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
  const bench = benchSuiteOf(suite)
  if (!bench) return merged
  if (filename === "scene-probes.json") return {}
  // A bench plan keeps the plans it goes on to, so a chained plan still finds them.
  const kept: Record<string, T> = {}
  for (const id of bench.plans) {
    for (let next: string | undefined = id; next && !(next in kept); next = (merged[next] as { then?: string } | undefined)?.then) {
      if (!merged[next]) throw new Error(`${bench.id} names plan "${next}", which is not in ${files.join(", ")}`)
      kept[next] = merged[next]
    }
  }
  return kept
}
