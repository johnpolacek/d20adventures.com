import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs"
import { basename, dirname, join } from "node:path"
import { planSeed, runStatus } from "@d20/bench/suite"
import { completeAttempts } from "@d20/bench/proof"
import type { Stamp } from "../run-stamp"

export function finished(out: string, suite: string, job: { plan: string; run: number }, expected: Partial<Stamp>) {
  const file = join(out, `run${job.run}`, job.plan, "summary.json")
  if (!existsSync(file)) return false
  if (suite === "bench-v2" && !existsSync(join(dirname(file), "adventure.sqlite"))) return false
  const summary = JSON.parse(readFileSync(file, "utf8"))
  return runStatus(summary) === "scored" && !summary.stamp?.gameDirty &&
    summary.seed === planSeed(suite, job.plan, job.run) &&
    Object.entries(expected).every(([key, value]) => value === undefined || summary.stamp?.[key] === value)
}

// Keep the SQLite save, engine log and traces together, outside the scored directory.
export function preserveAttempt(path: string) {
  if (!existsSync(path)) return
  const attempts = join(dirname(path), "attempts")
  mkdirSync(attempts, { recursive: true })
  renameSync(path, join(attempts, `${basename(path)}.${Date.now()}`))
}

// Each repetition keeps its own meter. Reusing one must restore its token and schema counts too.
export function checkpoint(path: string, id: string, repetition: number) {
  return join(path + ".runs", `${encodeURIComponent(id)}.${repetition}.json`)
}

export function savedProbe<T>(path: string, expected: Partial<Stamp>, probe: { id: string; steps?: unknown[]; paired?: boolean }) {
  if (!existsSync(path) || !expected.gameVersion || expected.gameDirty) return
  const saved = JSON.parse(readFileSync(path, "utf8"))
  if (saved.stamp?.gameDirty || !Object.entries(expected).every(([k, v]) => saved.stamp?.[k] === v)) return
  const run = saved.run
  if (!run?.metered || run.id !== probe.id || !Array.isArray(run.faults) || run.ms?.length !== run.attempts?.length ||
      !completeAttempts(run, probe.steps?.length ?? 1, probe.paired)) return
  return saved.run as T
}

export function saveProbe(path: string, stamp: Partial<Stamp>, run: unknown) {
  mkdirSync(dirname(path), { recursive: true })
  const temp = path + ".tmp"
  writeFileSync(temp, JSON.stringify({ stamp, run }))
  preserveAttempt(path)
  renameSync(temp, path)
}
