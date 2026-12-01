import { benchModels, costPerScene, resultsSchema, score, tokensPerScene } from "@d20/bench"
import raw from "../data/results.json"

// The release the site shows, checked against the results schema at build time: a file that fails it fails the build.
export const results = resultsSchema.parse(raw)

export const rows = results.models
  .map((m) => {
    const model = benchModels.find((b) => b.id === m.id)!
    return { ...m, model, score: score(m), tokensPerScene: tokensPerScene(m), costPerScene: costPerScene(m) }
  })
  .sort((a, b) => b.score - a.score || (a.costPerScene ?? Infinity) - (b.costPerScene ?? Infinity))

export type Row = (typeof rows)[number]
