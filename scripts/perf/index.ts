import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { type Wait, type WaitKind, WAIT_KINDS, type WaitStats, waitsByKind, waitsOf } from "../../apps/desktop/scripts/waits"
import { freezeOf, FREEZE_LIMIT_MS, measureScenes, NOISE, sceneKeys, type SceneRow, type SceneRun } from "./scenes"
import { type EncounterSize, measureSizes, type Sizes } from "./sizes"

// The game's speed scorecard, over every adventure. Nothing here calls a model.
//   pnpm perf                    all of it, with the scenes as last measured
//   pnpm perf sizes              the first download, and each encounter's files and prompts, counted exactly. In CI
//   pnpm perf waits              what players would have waited in the playtests saved on this Mac
//   pnpm perf scenes [name ...]  opens the scenes whose names match, or every one, about 20 seconds each
//   --save                       keeps what was measured as the new baseline.json, to commit with the change
// Each part is set beside baseline.json, and what went over a limit is listed last, with exit code 1.

const ROOT = join(import.meta.dirname, "../..")
const BASELINE = join(import.meta.dirname, "baseline.json")
const LAST_SCENES = join(ROOT, "node_modules/.cache/d20-perf/scenes.json")

type Waits = Record<string, Partial<Record<WaitKind, WaitStats>>>
type Baseline = { sizes?: Sizes; scenes?: Record<string, SceneRow>; waits?: Waits }

// The most any one encounter may take, and how far the game as a whole may drift from the baseline before a push fails.
const MOST_PROMPT = 65_000
const MOST_MEGABYTES = 100
const DRIFT = 1.05

const args = process.argv.slice(2)
const names = args.filter((a) => !a.startsWith("--"))
const part = names[0]
const save = args.includes("--save")
const read = <T>(file: string): T | undefined => (existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as T) : undefined)
const baseline: Baseline = read<Baseline>(BASELINE) ?? {}
const problems: string[] = []

const at = (values: number[], q: number) => [...values].sort((a, b) => a - b)[Math.floor((values.length - 1) * q)] ?? 0
const change = (now: number, was?: number) => (was ? `${now >= was ? "+" : ""}${Math.round((now / was - 1) * 100)}%` : "new")
const short = (key: string) => key.split("/").pop()!

function table(rows: string[][]) {
  const widths = rows[0].map((_, i) => Math.max(...rows.map((r) => r[i].length)))
  for (const r of rows) console.log(`  ${r.map((cell, i) => (i ? cell.padStart(widths[i]) : cell.padEnd(widths[i]))).join("   ")}`)
}

// How far the typical encounter moved, over those in both. An adventure added or taken away does not count as a change.
function drift(now: Record<string, EncounterSize>, was: Record<string, EncounterSize> | undefined, of: keyof EncounterSize) {
  const ratios = Object.keys(now).flatMap((key) => (now[key][of] && was?.[key]?.[of] ? [now[key][of] / was[key][of]] : []))
  return ratios.length ? at(ratios, 0.5) : 1
}

async function sizes() {
  const now = await measureSizes()
  const was = baseline.sizes
  console.log("\nSIZES")
  const rows = [["", "typical", "most", "", "against baseline"]]
  for (const [page, kb] of Object.entries(now.download)) {
    rows.push([`first download, ${page} play page`, `${kb} KB`, "", "", change(kb, was?.download[page])])
    if (was?.download[page] && kb > was.download[page] * DRIFT) problems.push(`The ${page} play page's first download grew from ${was.download[page]} to ${kb} KB.`)
  }
  const measures: [keyof EncounterSize, string, (n: number) => string, number][] = [
    ["megabytes", "files before a scene shows", (n) => `${n} MB`, MOST_MEGABYTES],
    ["reply", "prompt, answering a player", (n) => n.toLocaleString("en-US"), MOST_PROMPT],
    ["character", "prompt, a character's turn", (n) => n.toLocaleString("en-US"), MOST_PROMPT],
    ["round end", "prompt, the end of a round", (n) => n.toLocaleString("en-US"), MOST_PROMPT],
  ]
  for (const [of, name, show, most] of measures) {
    const found = Object.entries(now.encounters).flatMap(([key, row]) => (row[of] ? [[key, row[of]] as const] : []))
    const top = found.reduce((a, b) => (b[1] > a[1] ? b : a))
    const moved = drift(now.encounters, was?.encounters, of)
    rows.push([name, show(at(found.map(([, n]) => n), 0.5)), show(top[1]), short(top[0]), was ? change(moved, 1) : "new"])
    if (moved > DRIFT) problems.push(`The typical encounter's ${name} grew ${change(moved, 1)}.`)
    for (const [key, n] of found) if (n > most) problems.push(`${key}: ${name} is ${show(n)}, over ${show(most)}.`)
  }
  table(rows)
  if (save) baseline.sizes = now
}

function waits() {
  // By the model that ran, since a wait is mostly the model's own speed.
  const byModel: Record<string, Wait[]> = {}
  const logs = join(ROOT, "apps/desktop/.logs")
  const files = existsSync(logs) ? readdirSync(logs, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith("log.txt")) : []
  let runs = 0
  for (const file of files) {
    const stamp = read<{ stamp?: { resolvedModel?: string } }>(join(logs, dirname(file), "summary.json"))?.stamp
    const found = waitsOf(readFileSync(join(logs, file), "utf8"))
    if (!stamp?.resolvedModel || !found.length) continue
    runs++
    ;(byModel[stamp.resolvedModel.split(" + ").sort().join(" + ")] ??= []).push(...found)
  }
  console.log("\nWAITS, as a player reading the story would feel them")
  if (!runs) return console.log("  No playtests are saved on this Mac.")
  const now: Waits = Object.fromEntries(Object.entries(byModel).map(([model, found]) => [model, waitsByKind(found)]))
  const rows = [["", ...WAIT_KINDS]]
  for (const [model, kinds] of Object.entries(now)) rows.push([model, ...WAIT_KINDS.map((k) => (kinds[k] ? `${kinds[k].median}s / ${kinds[k].p90}s` : "-"))])
  table(rows)
  console.log(`  Half are shorter than the first number, and nine in ten than the second. From ${runs} playtests.`)
  if (save) baseline.waits = now
}

async function scenes(measure: boolean) {
  console.log("\nSCENES")
  let run = read<SceneRun>(LAST_SCENES)
  if (measure) {
    const keys = sceneKeys(names.slice(1))
    if (!keys.length) throw new Error(`No scene is called ${names.slice(1).join(" or ")}.`)
    let n = 0
    run = await measureScenes(keys, baseline.scenes, (key, row, error) => console.log(`  ${++n}/${keys.length} ${key}: ${row ? `${(row.waitMs / 1000).toFixed(1)}s, longest stop ${(freezeOf(row) / 1000).toFixed(2)}s` : error}`))
    mkdirSync(dirname(LAST_SCENES), { recursive: true })
    writeFileSync(LAST_SCENES, JSON.stringify({ ...run, rows: { ...read<SceneRun>(LAST_SCENES)?.rows, ...run.rows } }))
  }
  if (!run) return console.log("  Not measured yet on this Mac. Run pnpm perf scenes.")
  const missed = [...Object.entries(run.failed).map(([key, error]) => `${key} did not open: ${error}`), ...(run.stopped ? [run.stopped] : [])]
  problems.push(...missed)
  if (save && missed.length) console.log(missed.map((m) => `  NOT MEASURED: ${m}`).join("\n"))
  const found = Object.entries(run.rows)
  if (!found.length) return
  const was = baseline.scenes
  const measures: [string, (r: SceneRow) => number, (n: number) => string, "time"?][] = [
    ["wait for a scene", (r) => r.waitMs, (n) => `${(n / 1000).toFixed(1)}s`, "time"],
    ["longest stop while loading", (r) => r.loadFreezeMs, (n) => `${(n / 1000).toFixed(2)}s`, "time"],
    ["longest stop once shown", (r) => r.playFreezeMs, (n) => `${(n / 1000).toFixed(2)}s`, "time"],
    ["draw calls", (r) => r.calls, String],
    ["triangles", (r) => r.triangles, (n) => `${(n / 1e6).toFixed(2)}M`],
    ["shader programs", (r) => r.programs, String],
  ]
  const rows = [["", "typical", "worst", "", "against baseline"]]
  const fair = found.filter(([, row]) => !row.starved)
  for (const [name, of, show, time] of measures) {
    const those = time ? fair : found
    if (!those.length) continue
    const top = those.reduce((a, b) => (of(b[1]) > of(a[1]) ? b : a))
    const ratios = those.flatMap(([key, row]) => (was?.[key] && !(time && was[key].starved) ? [of(row) / (of(was[key]) || 1)] : []))
    rows.push([name, show(at(those.map(([, r]) => of(r)), 0.5)), show(of(top[1])), short(top[0]), ratios.length ? change(at(ratios, 0.5), 1) : "new"])
  }
  table(rows)
  const slow = fair.filter(([, row]) => freezeOf(row) > FREEZE_LIMIT_MS)
  console.log(`  ${found.length} scenes, ${slow.length} of them with a stop over a second. Measured ${run.at.slice(0, 16).replace("T", " ")} UTC.`)
  if (fair.length < found.length) console.log(`  The times of ${found.length - fair.length} are left out, since the Mac ran out of memory under them: ${found.filter(([, row]) => row.starved).map(([key]) => short(key)).join(", ")}.`)
  const kept = found.filter(([, row]) => row.kept).map(([key]) => short(key))
  console.log(kept.length ? `  ${kept.length} stay in memory after they close: ${kept.join(", ")}.` : "  Every one leaves memory once it closes.")
  for (const [key, row] of found) {
    const old = was?.[key]
    if (row.kept && !old?.kept) problems.push(`${key} stays in memory after it closes.`)
    if (!row.starved && !old?.starved && freezeOf(row) > FREEZE_LIMIT_MS && old && freezeOf(row) > Math.max(FREEZE_LIMIT_MS, freezeOf(old) * NOISE)) problems.push(`${key} stops for ${(freezeOf(row) / 1000).toFixed(2)}s, where it was ${(freezeOf(old) / 1000).toFixed(2)}s.`)
    if (old && (row.calls > old.calls * 1.1 || row.triangles > old.triangles * 1.1)) problems.push(`${key} draws more: ${row.calls} calls and ${(row.triangles / 1e6).toFixed(2)}M triangles, from ${old.calls} and ${(old.triangles / 1e6).toFixed(2)}M.`)
  }
  if (save) baseline.scenes = { ...was, ...run.rows }
}

async function main() {
  if (part && !["sizes", "waits", "scenes"].includes(part)) throw new Error("Usage: pnpm perf [sizes | waits | scenes [name ...]] [--save]")
  if (!part || part === "sizes") await sizes()
  if (!part || part === "waits") waits()
  if (!part || part === "scenes") await scenes(part === "scenes")
  if (save) {
    writeFileSync(BASELINE, `${JSON.stringify(baseline, null, 1)}\n`)
    console.log("\nSaved as the baseline.")
  } else if (problems.length) {
    console.log(`\nOVER THE LIMIT\n${problems.map((p) => `  ${p}`).join("\n")}\n  If this was meant, run it again with --save and commit scripts/perf/baseline.json.`)
    process.exitCode = 1
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
