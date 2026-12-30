import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { expectedEnd } from "../eval-reliability"
import { join } from "node:path"
import {
  adventureSensitivity, benchModels, casesSchema, type Details, modelEffort, planSensitivity, resultsSchema,
  runPassed, score, sentFileSchema, suites, tallyOfRuns, wrongModel,
} from "@d20/bench"
import { verifyProof } from "@d20/bench/proof"
import { createRng } from "@d20/gm-core/utils/game-utils"
import { agree } from "./results"

export function checkPanel(suite: string, files: Details[], expected: string[], root: string) {
  const models = benchModels.filter(m => expected.includes(m.id))
  if (models.length < 3 || new Set(models.map(m => m.maker)).size < 2 || models.length !== expected.length ||
      files.length !== models.length || !models.every(m => files.some(f => f.model === m.id && f.suite === suite)))
    throw new Error("Strict calibration needs --models with exactly the observed panel, at least three distinct models across two makers")
  const read = (file: string) => JSON.parse(readFileSync(join(root, file + ".json"), "utf8"))
  const results = resultsSchema.parse(read("results"))
  const cases = casesSchema.parse(read("cases"))
  const sent = sentFileSchema.parse(read("sent"))
  if (results.suite !== suite || results.models.length !== files.length) throw new Error("Unexpected suite or models")
  const game = results.release.gameVersion
  for (const file of files) {
    const row = results.models.find(r => r.id === file.model)
    const model = models.find(m => m.id === file.model)!
    if (!row || row.stamps.length !== 2 || !row.stamps[0].resolvedModel ||
      row.stamps.some(s => s.gameVersion !== game || s.suite !== suite || (s.gameDirty ?? s.gitDirty) ||
        s.resolvedModel !== row.stamps[0].resolvedModel || s.provider !== model.provider || wrongModel(model, s) || s.effort !== modelEffort(model)))
      throw new Error(`Wrong model, effort or game for ${file.model}`)
    verifyProof(cases, sent, file, game, row.proof)
    agree(row, file)
    for (const [group, ids] of Object.entries(suites[suite].probes)) {
      const tally = tallyOfRuns(ids.map(id => file.probes[id]))
      if (Object.entries(tally).some(([key, v]) => row.probeGroups[group][key as keyof typeof tally] !== v))
        throw new Error(`Mismatched totals for ${file.model} in ${group}`)
    }
  }
  return { plans: planSensitivity(files), adventures: adventureSensitivity(files, cases) }
}

export function reviewPanel(files: Details[], suiteId: string) {
  const suite = suites[suiteId]
  const casesPath = join(fileURLToPath(new URL(".", import.meta.url)), "../playtest-plans.json")
  const plans = JSON.parse(readFileSync(casesPath, "utf8"))
  const fields: Record<string, number> = {}
  const stageOnly: { model: string; plan: string; run: number; drops: string[] }[] = []
  const samples: string[] = []
  const scores = files.filter(f => f.suite === suiteId).map(file => {
    const random = createRng(file.model + suiteId)
    const sample = (list: string[]) => {
      if (list.length) samples.push(list[Math.floor(random() * list.length)])
    }
    const runs = Object.entries(file.plans).flatMap(([plan, runs]) => runs.map((r, i) => ({ plan, r, run: i + 1 })))
    for (const pass of [true, false]) {
      sample(runs.filter(x => x.r.pass === pass).map(x => `${file.model}/${x.plan}/${x.run} ${pass ? "pass" : "fail"}`))
      sample(Object.entries(file.probes).flatMap(([id, replies]) => replies.flatMap((r, i) =>
        r.pass === pass ? [`${file.model}/${id}/${i + 1} ${pass ? "pass" : "fail"}`] : [])))
    }
    const probes = tallyOfRuns(Object.values(file.probes))
    const withGate = score({ probes, plans: tallyOfRuns(Object.values(file.plans)) })
    const relaxed = runs.map(({ plan, r, run }) => {
      const flip = suite.gates?.maxStageDrops === 0 && !r.pass && r.stageDrops > 0 && !!r.rulingFaults &&
        runPassed({ ...r, stageDrops: 0 }, expectedEnd(plan, plans), suite.gates)
      if (flip) {
        const drops = r.stageDropDetails ?? []
        stageOnly.push({ model: file.model, plan, run, drops })
        for (const drop of drops) {
          const field = drop.match(/unknown (who|from|to|alsoTo|place)|action missing who|(?:silent|down|disallowed) speaker/)?.[0] ?? "unclassified"
          const key = field === "unknown place" ? "review placement" : field === "unclassified" ? "review" : "actor or recipient"
          const label = key + " / " + field
          fields[label] = (fields[label] ?? 0) + 1
        }
        if (r.stageDrops > drops.length) fields.unrecorded = (fields.unrecorded ?? 0) + r.stageDrops - drops.length
      }
      return { pass: flip || r.pass }
    })
    return { model: file.model, withGate, withoutGate: score({ probes, plans: tallyOfRuns([relaxed]) }) }
  })
  const ranks = scores.map(s => ({ ...s, before: 1 + scores.filter(o => o.withGate > s.withGate).length, after: 1 + scores.filter(o => o.withoutGate > s.withoutGate).length }))
  return { fields, stageOnly, ranks, changed: ranks.filter(r => r.before !== r.after).length, samples }
}
