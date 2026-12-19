import { benchModels, costPerTask, resultsSchema, score, tokensPerTask } from "@d20/bench"
import { REPO } from "./models"
import { readFileSync } from "node:fs"
import { join, resolve } from "node:path"

// Build a candidate release in isolation. All four inputs must come from the same directory.
export const dataDir = resolve(process.env.D20_BENCH_DATA_DIR ?? "data")
const raw = JSON.parse(readFileSync(join(dataDir, "results.json"), "utf8"))

// The release the site shows, checked against the results schema at build time: a file that fails it fails the build.
export const results = resultsSchema.parse(raw)

export const repoFile = (path: string) => `${REPO}/blob/${results.release.gitSha}/${path}`

export const rows = results.models
  .map((m) => {
    const model = benchModels.find((b) => b.id === m.id)!
    return { ...m, model, score: score(m), tokensPerTask: tokensPerTask(m), costPerTask: costPerTask(m) }
  })
  .sort((a, b) => b.score - a.score || (a.costPerTask ?? Infinity) - (b.costPerTask ?? Infinity))

export type Row = (typeof rows)[number]
