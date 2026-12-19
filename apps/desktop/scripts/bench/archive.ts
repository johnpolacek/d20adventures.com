import { cpSync, existsSync, mkdirSync, readFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { resultsSchema } from "@d20/bench"

// Archives the active D20 Bench release in `apps/bench/data/` into `apps/bench/data/archive/<suiteId>/` so `/versions/<suiteId>`
// keeps its frozen leaderboard permanently browsable when the next suite version takes over `/` (plans/bench-v2.md).
//   pnpm --dir apps/desktop bench:archive [--force] [--without-details]

const here = fileURLToPath(new URL(".", import.meta.url))
const dataDir = resolve(here, "../../../bench/data")
const argv = process.argv.slice(2)
const force = argv.includes("--force")
const withDetails = !argv.includes("--without-details")

const resultsFile = join(dataDir, "results.json")
if (!existsSync(resultsFile)) throw new Error(`No active results.json at ${resultsFile}`)
const results = resultsSchema.parse(JSON.parse(readFileSync(resultsFile, "utf8")))
if (results.sample) throw new Error(`Refusing to archive sample placeholder results for ${results.suite}`)

const targetDir = join(dataDir, "archive", results.suite)
if (existsSync(targetDir) && !force) {
  throw new Error(`Archive already exists at ${targetDir}. Pass --force to overwrite.`)
}

mkdirSync(targetDir, { recursive: true })
cpSync(resultsFile, join(targetDir, "results.json"))
for (const optional of ["cases.json", "sent.json"]) {
  const src = join(dataDir, optional)
  if (existsSync(src)) cpSync(src, join(targetDir, optional))
}
if (withDetails && existsSync(join(dataDir, "details"))) {
  cpSync(join(dataDir, "details"), join(targetDir, "details"), { recursive: true })
}
console.log(`Archived ${results.suite} (${results.models.length} models, game ${results.release.gameVersion ?? results.release.gitSha.slice(0, 8)}) to ${targetDir}`)
