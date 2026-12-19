import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { benchModels, costPerTask, type Results, resultsSchema, score, type Suite, suites, tokensPerTask } from "@d20/bench"
import { dataDir, results as currentResults, rows as currentRows, type Row } from "./results"

// Multi-version release registry: reads the active suite in `data/results.json` plus any archived suites saved under
// `data/archive/<suiteId>/results.json`. Scores never mix across suites; each version keeps its own frozen leaderboard,
// category scores, pass rules, and stamps at `/versions/<suiteId>`.

export type VersionSnapshot = {
  id: string
  evidence?: string[]
  current: boolean
  results: Results
  suite: Suite
  rows: Row[]
}

function toRows(data: Results): Row[] {
  return data.models
    .map((m) => {
      const model = benchModels.find((b) => b.id === m.id)!
      return { ...m, model, score: score(m), tokensPerTask: tokensPerTask(m), costPerTask: costPerTask(m) }
    })
    .sort((a, b) => b.score - a.score || (a.costPerTask ?? Infinity) - (b.costPerTask ?? Infinity))
}

const archiveDir = join(dataDir, "archive")

function loadArchived(): VersionSnapshot[] {
  if (!existsSync(archiveDir)) return []
  const out: VersionSnapshot[] = []
  for (const entry of readdirSync(archiveDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const file = join(archiveDir, entry.name, "results.json")
    if (!existsSync(file)) continue
    const parsed = resultsSchema.parse(JSON.parse(readFileSync(file, "utf8")))
    if (parsed.suite !== entry.name) {
      throw new Error(`data/archive/${entry.name}/results.json holds suite ${parsed.suite}, not ${entry.name}`)
    }
    if (parsed.suite === currentResults.suite) continue
    const suite = suites[parsed.suite]
    if (!suite) throw new Error(`Archived suite ${parsed.suite} is missing from @d20/bench`)
    const evidence = ["results.json", "sent.json", "cases.json", ...parsed.models.map(m => `details/${m.id}.json`)]
      .filter(name => existsSync(join(archiveDir, entry.name, name)))
    out.push({ id: parsed.suite, current: false, evidence, results: parsed, suite, rows: toRows(parsed) })
  }
  return out.sort((a, b) => b.results.release.at.localeCompare(a.results.release.at))
}

export const currentRelease: VersionSnapshot = {
  id: currentResults.suite,
  current: true,
  results: currentResults,
  suite: suites[currentResults.suite],
  rows: currentRows,
}

/** Past frozen releases archived under `data/archive/<suiteId>/`, newest first. */
export const archivedReleases: VersionSnapshot[] = loadArchived()

/** Every browsable release: current first, followed by archived releases. */
export const allReleases: VersionSnapshot[] = [currentRelease, ...archivedReleases]

export const releaseOf = (id: string): VersionSnapshot | undefined => allReleases.find((r) => r.id === id)
