import { verifyProof } from "@d20/bench/proof"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { benchModels, casesSchema, type Details, detailsSchema, sentFileSchema, suites, type Tally, tallyOfRuns } from "@d20/bench"
import { dataDir, results } from "./results"

// The proof behind the scores, checked at build time like the results: what each test asks (data/cases.json) and what
// every run of it did (data/details/<model id>.json). A build fails when a row has no details, when details have no
// row, or when the two tally differently, so a score never links to runs that do not add up to it.

export const cases = casesSchema.parse(JSON.parse(readFileSync(join(dataDir, "cases.json"), "utf8")))
export const suite = suites[results.suite]

const dir = join(dataDir, "details")
const read = (file: string) => detailsSchema.parse(JSON.parse(readFileSync(join(dir, file), "utf8")))
const byModel = new Map<string, Details>(
  !results.sample && existsSync(dir)
    ? readdirSync(dir)
        .filter((file) => file.endsWith(".json"))
        .map((file) => {
          const d = read(file)
          if (file !== `${d.model}.json`) throw new Error(`data/details/${file} holds ${d.model}'s runs`)
          return [d.model, d]
        })
    : []
)

const same = (a: Tally, b: Tally) =>
  a.total === b.total &&
  a.everyTime === b.everyTime &&
  a.flaky === b.flaky &&
  a.alwaysWrong === b.alwaysWrong &&
  (b.passedRuns === undefined || (a.passedRuns === b.passedRuns && a.totalRuns === b.totalRuns))
if (cases.suite !== results.suite) throw new Error(`data/cases.json is ${cases.suite}'s and the results ${results.suite}'s. Run bench:cases`)
for (const row of results.models) {
  // Sample scores are made up, so there are no runs behind them.
  if (results.sample) continue
  const d = byModel.get(row.id)
  if (!d) throw new Error(`${row.id} has a row and no data/details/${row.id}.json. Run bench:results for it`)
  if (d.suite !== results.suite) throw new Error(`${row.id}'s details are ${d.suite}'s and the results ${results.suite}'s`)
  if (suite.gates) {
    const runs = Object.values(d.plans).flat()
    if (runs.some((r) => !r.rulingFaults) || runs.reduce((n, r) => n + (r.rulingFaults?.length ?? 0), 0) !== row.faults.rulingFaults)
      throw new Error(`${row.id} needs matching ruling evidence`)
    if (Object.values(d.plans).some((p) => p.length !== suite.runs) || Object.values(d.probes).some((p) => p.length !== suite.runs))
      throw new Error(`${row.id} needs ${suite.runs} runs of every test`)
    for (const [name, ids] of Object.entries(suite.probes)) {
      if (!same(tallyOfRuns(ids.map((id) => d.probes[id])), row.probeGroups[name])) throw new Error(`${row.id} has inconsistent ${name} totals`)
    }
  }
  if (!same(tallyOfRuns(Object.values(d.plans)), row.plans) || !same(tallyOfRuns(Object.values(d.probes)), row.probes)) throw new Error(`${row.id}'s runs do not tally to its row`)
}
for (const id of byModel.keys()) if (!results.models.some((m) => m.id === id)) throw new Error(`data/details/${id}.json has no row in the results`)

/** A model's runs, or none where it has not run. */
export const detailsOf = (model: string) => byModel.get(model)
/** The models with runs to show, in the bench's order. */
export const ran = benchModels.filter((m) => byModel.has(m.id))

export const probeCase = (id: string) => cases.probes.find((p) => p.id === id)

// What the GM is sent for each probe (data/sent.json), read with fs rather than imported, since its schemas are long.
export const sent = sentFileSchema.parse(JSON.parse(readFileSync(join(dataDir, "sent.json"), "utf8")))
if (sent.suite !== cases.suite) throw new Error(`data/sent.json is ${sent.suite}'s and data/cases.json ${cases.suite}'s. Run bench:cases`)
if (suite.id === "bench-v2" && !results.sample) for (const row of results.models) verifyProof(cases, sent, byModel.get(row.id)!, results.release.gameVersion, row.proof)
export const sentTo = (id: string) => sent.probes[id]
export const planCase = (id: string) => cases.plans.find((p) => p.id === id)

// Ids as a run's log and a probe's ruling write them, longest first so one id inside another is not cut short.
const ids = Object.keys(cases.names).sort((a, b) => b.length - a.length)
const idPattern = new RegExp(`(?<![\\w-])(${ids.map((id) => id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})(?![\\w-])`, "g")
/** Text with each character id put as that character's name. */
export const named = (text: string) => text.replace(idPattern, (id) => cases.names[id] ?? id)
export const nameOf = (id: string) => cases.names[id] ?? id
export const encounterTitle = (id: string) => cases.encounters[id] ?? id

export type Status = "pass" | "flaky" | "fail"
/** How a case's runs went: right every time, on some, or on none. */
export const statusOf = (runs: { pass: boolean }[]): Status => (runs.every((r) => r.pass) ? "pass" : runs.some((r) => r.pass) ? "flaky" : "fail")
