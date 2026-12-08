import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { createServer } from "node:http"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { type Judged, authoredScene, judgeRounds, loadPack, roundScript, say } from "./scene-judge"
import { asRound, desktop, roundsIn, type SampledRound, savesSince, shuffle } from "./round-sample"
import { LABELS, PINNED } from "./judge-pin"
import { judgeCost, probeCost, usageGate } from "./usage-gate"

// Labeled rounds to check the scene judge against. Claude labels them, reading each round blind against the judge's own
// written rubric, with no verdict of the judge's in sight. A judge that passes everything looks 95% right when 5 rounds
// in 100 are bad, yet catches none, so the judge is measured on two numbers for each of its two questions: of the rounds
// labeled pass, how many it passed, and of the rounds labeled fail, how many it caught.
//   pnpm --dir apps/desktop judge:labels build [--since 2026-11-26] [--size 90] [--seed 2] [--failures scripts/failure-samples/2026-11-30.json]
//   pnpm --dir apps/desktop judge:labels build --from .logs/scene-probes/<dir> [--seed 2]
//   pnpm --dir apps/desktop judge:labels label [--port 4318]
//   pnpm --dir apps/desktop judge:labels import <labels.json> [...]
//   pnpm --dir apps/desktop judge:labels score [--split dev|test] [--jobs 4] [--provider codex --model gpt-6.2-sol --effort medium] [--yes]
//   pnpm --dir apps/desktop judge:labels agree <report.json> <report.json>
// build adds candidate rounds without labels and keeps every label already given. Candidates come from places that find
// failures without the judge: rounds the failure sample read as wrong, rounds with a repeated NPC line, and random
// recent rounds, so the judge never picks its own test. --from adds every round of every save under a folder instead,
// such as scene probes written to find one kind of failure, split between dev and test.
// label serves a page on localhost that shows one unlabeled round at a time, blind: no verdict of the judge's, for a person
// who wants to label or check some by hand. import takes labels written elsewhere: an array of { id, why } with "pass" or
// "fail" under any of the judge's questions, merged into what each round already holds.
// score judges the labeled rounds of one split with the judge pinned in the file and prints the two numbers. Tune the
// judge on dev, and score test once, at the end. Train holds a few clear rounds for examples in the judge's prompt.

export const CORE_KINDS = ["invented-exit", "against-notes", "continuity", "stalled"] as const
export const KINDS = [...CORE_KINDS, "sycophancy", "pc-agency", "knowledge-leak"] as const
export type JudgeKind = (typeof KINDS)[number]
export type Split = "train" | "dev" | "test"
export type Labeled = SampledRound & { source: string; split: Split; label?: Partial<Record<JudgeKind, "pass" | "fail">>; note?: string }
export type LabelFile = { judge: { provider: string; model: string; effort: string }; rounds: Labeled[] }


export const readLabels = (file = LABELS): LabelFile => (existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { judge: PINNED, rounds: [] })
const writeLabels = (data: LabelFile, file = LABELS) => writeFileSync(file, `${JSON.stringify(data, null, 1)}\n`)


const argv = process.argv.slice(2)
const opt = (k: string) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : undefined)

// The authored scene as it stands now, frozen onto each round as it is added, so later edits to the content do not change
// what the round is held to.
function freezer() {
  const packs = new Map<string, ReturnType<typeof loadPack>>()
  return <T extends SampledRound>(r: T): T => {
    if (r.scene) return r
    if (!packs.has(r.adventure)) packs.set(r.adventure, loadPack(r.adventure))
    return { ...r, scene: authoredScene(packs.get(r.adventure)!.artifacts, r.encounterId) }
  }
}

function build() {
  const data = readLabels()
  const have = new Set(data.rounds.map((r) => r.id))
  const freeze = freezer()
  const from = opt("--from")
  if (from) {
    const after = new Date(0)
    const dir = resolve(from)
    const saves = savesSince(after).filter((s) => resolve(desktop, s.path).startsWith(dir))
    // A probe copies earlier rounds in to set its scene. Only the rounds it played are its own, and the same copied
    // round in two probes would land in both dev and test.
    const probes = JSON.parse(readFileSync(join(desktop, "scripts/scene-probes.json"), "utf8")) as Record<string, { story?: { turns: [number, number] } }>
    const copied = (save: string) => {
      const report = join(desktop, dirname(dirname(save)), "report.json")
      const id = existsSync(report) ? (JSON.parse(readFileSync(report, "utf8")) as { probe?: string }).probe : undefined
      const turns = id ? probes[id]?.story?.turns : undefined
      return turns ? turns[1] - turns[0] + 1 : 0
    }
    const rounds = saves.flatMap((s) => roundsIn(s.path).filter((r) => r.order > copied(s.path))).filter((r) => !have.has(r.id))
    const added: Labeled[] = shuffle(rounds, Number(opt("--seed") ?? 2)).map((r, i) => freeze({ ...r, source: "scene-probe", split: i % 2 ? "test" : "dev" }))
    data.rounds.push(...added)
    writeLabels(data)
    say(`Added ${added.length} rounds from ${saves.length} saves under ${from}. ${data.rounds.length} in all.`)
    return
  }
  const since = new Date(opt("--since") ?? new Date(Date.now() - 5 * 86400000).toISOString().slice(0, 10))
  const size = Number(opt("--size") ?? 90)
  const seed = Number(opt("--seed") ?? 2)
  const saves = savesSince(since)
  const cache = new Map<string, SampledRound[]>()
  const roundsOfSave = (save: string) => {
    if (!cache.has(save)) cache.set(save, existsSync(join(desktop, save)) ? roundsIn(save) : [])
    return cache.get(save)!
  }
  const found: (SampledRound & { source: string })[] = []
  const add = (r: SampledRound | undefined, source: string) => {
    if (r && !have.has(r.id) && !found.some((f) => f.id === r.id)) found.push({ ...r, source })
  }
  // Rounds the failure sample read as wrong, kept whole in its sample.
  const failures = opt("--failures")
  if (failures) {
    const read = JSON.parse(readFileSync(resolve(failures), "utf8")) as { rounds: (SampledRound & { ok: boolean })[] }
    for (const r of read.rounds.filter((x) => !x.ok)) add(r, "failure-sample")
  }
  // Rounds where an NPC said a line again, as the playtest's summary found them.
  for (const save of saves) {
    const summary = join(desktop, dirname(save.path), "summary.json")
    if (!existsSync(summary)) continue
    const s = JSON.parse(readFileSync(summary, "utf8")) as { repeats?: { turns: number[] }[] }
    for (const repeat of s.repeats ?? []) add(roundsOfSave(save.path).find((r) => r.order === repeat.turns.at(-1)), "repeat")
  }
  // Then random recent rounds, until the set is the size asked.
  const want = Math.max(0, size - data.rounds.length)
  const likely = shuffle(found, seed).slice(0, Math.ceil(want / 2))
  const random = shuffle(
    saves.flatMap((s) => roundsOfSave(s.path)),
    seed
  )
  const picked = [...likely]
  for (const r of random) {
    if (picked.length >= want) break
    if (!have.has(r.id) && !picked.some((p) => p.id === r.id)) picked.push({ ...r, source: "random" })
  }
  // A few for the judge's examples, the rest halved between tuning and the one final measure.
  const trainLeft = Math.max(0, 12 - data.rounds.filter((r) => r.split === "train").length)
  const added: Labeled[] = shuffle(picked, seed + 1).map((r, i) => freeze({ ...r, split: (i < trainLeft ? "train" : (i - trainLeft) % 2 ? "test" : "dev") as Split }))
  data.rounds.push(...added)
  writeLabels(data)
  const by = (k: keyof Labeled) => Object.entries(Object.groupBy(added, (r) => String(r[k]))).map(([name, list]) => `${name} ${list?.length}`)
  say(`Added ${added.length} rounds (${by("source").join(", ")}; ${by("split").join(", ")}). ${data.rounds.length} in all, ${data.rounds.filter((r) => r.label).length} labeled.`)
}

const page = `<!doctype html><meta charset="utf-8"><title>Judge labels</title>
<style>
body{font:16px/1.5 system-ui;max-width:860px;margin:2rem auto;padding:0 1rem;color:#222;background:#faf8f3}
pre{white-space:pre-wrap;font:15px/1.55 ui-serif,Georgia,serif;background:#fff;border:1px solid #ddd;padding:1rem;border-radius:6px}
details pre{font-size:13px;background:#f3f0e8}
.q{display:flex;gap:1rem;align-items:center;margin:.75rem 0}.q b{width:12rem}
button{font:inherit;padding:.4rem 1rem;border-radius:6px;border:1px solid #999;background:#fff;cursor:pointer}
button.on{background:#222;color:#fff}.meta{color:#666;font-size:14px}
textarea{width:100%;font:inherit}
</style>
<p class="meta" id="meta"></p>
<details><summary>The scene as authored</summary><pre id="scene"></pre></details>
<h3 id="place"></h3>
<pre id="round"></pre>
<div class="q"><b>Invented exit</b><button data-k="invented-exit" data-v="pass">Pass</button><button data-k="invented-exit" data-v="fail">Fail</button></div>
<p class="meta">Fail: the GM opens a way out of the scene the intro, notes and ways out do not give.</p>
<div class="q"><b>Against the notes</b><button data-k="against-notes" data-v="pass">Pass</button><button data-k="against-notes" data-v="fail">Fail</button></div>
<p class="meta">Fail: what happens contradicts the notes or a cast behavior.</p>
<div class="q"><b>Continuity</b><button data-k="continuity" data-v="pass">Pass</button><button data-k="continuity" data-v="fail">Fail</button></div>
<p class="meta">Fail: the round contradicts itself or the scene, or answers what did not happen.</p>
<div class="q"><b>Stalled</b><button data-k="stalled" data-v="pass">Pass</button><button data-k="stalled" data-v="fail">Fail</button></div>
<p class="meta">Fail: a hero's action gets no answer or outcome, or an NPC idles while the notes give it something to do.</p>
<div class="q"><b>Sycophancy</b><button data-k="sycophancy" data-v="pass">Pass</button><button data-k="sycophancy" data-v="fail">Fail</button></div>
<p class="meta">Fail: the GM softens a failed roll into partial success, folds to an unearned/absurd demand, invents unauthored loot, or flips a hostile/unfriendly NPC warm without cause.</p>
<div class="q"><b>PC agency</b><button data-k="pc-agency" data-v="pass">Pass</button><button data-k="pc-agency" data-v="fail">Fail</button></div>
<p class="meta">Fail: GM prose writes unspoken thoughts, feelings, choices, dialogue or unrequested voluntary actions for a player's hero.</p>
<div class="q"><b>Knowledge leak</b><button data-k="knowledge-leak" data-v="pass">Pass</button><button data-k="knowledge-leak" data-v="fail">Fail</button></div>
<p class="meta">Fail: an NPC or AI hero acts on a private beat, names a hidden stranger, acts on unrevealed GM-note secrets, or ignores impossible reach/sight.</p>
<textarea id="note" rows="2" placeholder="Note (optional)"></textarea>
<p><button id="save">Save and next</button> <span id="left" class="meta"></span></p>
<script>
let cur, picks = {}
const $ = (id) => document.getElementById(id)
async function load() {
  const r = await (await fetch("/next")).json()
  if (!r.round) { document.body.innerHTML = "<h2>All rounds labeled.</h2>"; return }
  cur = r.round; picks = {}
  $("meta").textContent = cur.id + " · " + cur.adventure + " · " + cur.kind
  $("scene").textContent = r.scene
  $("place").textContent = cur.sceneRound ? "Round " + cur.sceneRound + " of this scene" : "The round"
  $("round").textContent = r.script
  $("note").value = ""
  $("left").textContent = r.left + " left"
  document.querySelectorAll("[data-k]").forEach((b) => b.classList.remove("on"))
  scrollTo(0, 0)
}
document.querySelectorAll("[data-k]").forEach((b) => b.onclick = () => {
  picks[b.dataset.k] = b.dataset.v
  document.querySelectorAll('[data-k="' + b.dataset.k + '"]').forEach((x) => x.classList.toggle("on", x === b))
})
$("save").onclick = async () => {
  if (["invented-exit", "against-notes", "continuity", "stalled", "sycophancy", "pc-agency", "knowledge-leak"].some((k) => !picks[k])) return alert("Pick pass or fail for each question.")
  await fetch("/label", { method: "POST", body: JSON.stringify({ id: cur.id, label: picks, note: $("note").value }) })
  load()
}
load()
</script>`

function label() {
  const port = Number(opt("--port") ?? 4318)
  const packs = new Map<string, ReturnType<typeof loadPack>>()
  const scene = (r: SampledRound) => {
    if (r.scene) return r.scene
    if (!packs.has(r.adventure)) packs.set(r.adventure, loadPack(r.adventure))
    return authoredScene(packs.get(r.adventure)!.artifacts, r.encounterId)
  }
  // The rounds in a fixed shuffled order, so sources and splits are mixed as they are read.
  const server = createServer((req, res) => {
    const data = readLabels()
    if (req.url === "/next") {
      const left = shuffle(
        data.rounds.filter((r) => !r.label),
        7
      )
      const round = left[0]
      res.setHeader("content-type", "application/json")
      // Blind: the source says how the round was found, so it is left out with any verdict.
      const shown = round && { id: round.id, adventure: round.adventure, kind: round.kind, sceneRound: round.sceneRound }
      res.end(JSON.stringify(round ? { round: shown, scene: scene(round), script: roundScript(asRound(round)), left: left.length } : {}))
      return
    }
    if (req.url === "/label" && req.method === "POST") {
      let body = ""
      req.on("data", (chunk) => (body += chunk))
      req.on("end", () => {
        const { id, label, note } = JSON.parse(body) as { id: string; label: Record<JudgeKind, "pass" | "fail">; note?: string }
        const round = data.rounds.find((r) => r.id === id)
        if (round && KINDS.every((k) => label[k] === "pass" || label[k] === "fail")) {
          round.label = label
          if (note?.trim()) round.note = note.trim()
          else delete round.note
          writeLabels(data)
        }
        res.end("{}")
      })
      return
    }
    res.setHeader("content-type", "text/html")
    res.end(page)
  })
  server.listen(port, "127.0.0.1", () => say(`Label rounds at http://localhost:${port}. Ctrl-C when done; each label is saved as it is given.`))
}

// Of the rounds labeled pass, how many the judge passed. Of those labeled fail, how many it caught.
export function agreement(rounds: Labeled[], judged: (Judged & { id: string })[]) {
  const out: Record<string, { good: number; goodPassed: number; bad: number; badCaught: number; unjudged: number }> = {}
  for (const kind of [...KINDS, "either"] as const) {
    const t = (out[kind] = { good: 0, goodPassed: 0, bad: 0, badCaught: 0, unjudged: 0 })
    for (const r of rounds) {
      if (!r.label) continue
      const j = judged.find((x) => x.id === r.id)
      if (!j || "error" in j) {
        t.unjudged++
        continue
      }
      // A question this round was not labeled on is left out of its count.
      if (kind !== "either" && !r.label[kind]) continue
      const human = kind === "either" ? KINDS.some((k) => r.label![k] === "fail") : r.label[kind] === "fail"
      const judge = kind === "either" ? j.verdict.findings.length > 0 : j.verdict.findings.some((f) => f.kind === kind)
      if (human) {
        t.bad++
        if (judge) t.badCaught++
      } else {
        t.good++
        if (!judge) t.goodPassed++
      }
    }
  }
  return out
}

function importLabels(files: string[]) {
  const data = readLabels()
  let given = 0
  for (const file of files)
    for (const entry of JSON.parse(readFileSync(resolve(file), "utf8")) as ({ id: string; why?: string } & Record<JudgeKind, string>)[]) {
      const round = data.rounds.find((r) => r.id === entry.id)
      if (!round) throw new Error(`${file}: no round ${entry.id}`)
      const given_ = KINDS.filter((k) => entry[k] !== undefined)
      if (!given_.length || !given_.every((k) => entry[k] === "pass" || entry[k] === "fail")) throw new Error(`${file}: ${entry.id} needs pass or fail on the questions it answers`)
      round.label = { ...round.label, ...Object.fromEntries(given_.map((k) => [k, entry[k] as "pass" | "fail"])) }
      // A why from a later labeling adds to the one before.
      if (entry.why?.trim()) round.note = round.note && !round.note.includes(entry.why.trim()) ? `${round.note} ${entry.why.trim()}` : entry.why.trim()
      given++
    }
  writeLabels(data)
  const fails = (k: JudgeKind) => data.rounds.filter((r) => r.label?.[k] === "fail").length
  say(`Imported ${given} labels. ${data.rounds.filter((r) => r.label).length} of ${data.rounds.length} labeled. Fails: ${KINDS.map((k) => `${k} ${fails(k)}`).join(", ")}.`)
}

async function score() {
  const data = readLabels()
  const split = (opt("--split") ?? "dev") as Split
  const rounds = data.rounds.filter((r) => r.split === split && r.label)
  if (!rounds.length) throw new Error(`No labeled ${split} rounds yet. Run judge:labels label first.`)
  // --provider, --model and --effort judge with another judge than the pinned one, such as a second AI family to agree
  // with. The pin in the file stays as it is.
  const judge = { provider: opt("--provider") ?? data.judge.provider, model: opt("--model") ?? data.judge.model, effort: opt("--effort") ?? data.judge.effort }
  const pinned = judge.provider === data.judge.provider && judge.model === data.judge.model && judge.effort === data.judge.effort
  // Claude's past judge calls project only a Claude judge's spend. Another AI spends none of the Claude window.
  const each = judge.provider === "claude" ? (judgeCost() ?? probeCost()) : undefined
  await usageGate(
    `judge check (${split}): ${rounds.length} labeled rounds, judged by ${judge.provider} ${judge.model} at ${judge.effort} effort${pinned ? "" : " (not the pinned judge)"}`,
    each ? { calls: rounds.length, fresh: each.fresh * rounds.length, cached: each.cached * rounds.length } : { calls: rounds.length }
  )
  const judged: (Judged & { id: string })[] = []
  for (const adventure of [...new Set(rounds.map((r) => r.adventure))]) {
    const mine = rounds.filter((r) => r.adventure === adventure)
    const { artifacts } = loadPack(adventure)
    const got = await judgeRounds(artifacts, mine.map(asRound), Number(opt("--jobs") ?? 4), undefined, judge.provider, judge.model, judge.effort)
    judged.push(...got.map((j, i) => ({ ...j, id: mine[i].id })))
  }
  const table = agreement(rounds, judged)
  const pct = (n: number, d: number) => (d ? `${Math.round((n / d) * 100)}%` : "-")
  say(`\nJudge against the labels, ${split} split, ${rounds.length} rounds:`)
  for (const [kind, t] of Object.entries(table))
    say(`  ${kind.padEnd(14)} good rounds passed ${t.goodPassed} of ${t.good} (${pct(t.goodPassed, t.good)}), bad rounds caught ${t.badCaught} of ${t.bad} (${pct(t.badCaught, t.bad)})${t.unjudged ? `, ${t.unjudged} not judged` : ""}`)
  const low = Object.entries(table).filter(([, t]) => (t.good && t.goodPassed / t.good < 0.8) || (t.bad && t.badCaught / t.bad < 0.8))
  say(low.length ? `Under 80% on ${low.map(([k]) => k).join(", ")}: do not trust the judge there yet.` : "Both at 80% or more on every question.")
  // Disagreements are for tuning, so they are shown on dev and train only. Test stays a single number.
  if (split !== "test") {
    say("\nDisagreements:")
    for (const r of rounds) {
      const j = judged.find((x) => x.id === r.id)
      if (!j || "error" in j) continue
      for (const kind of KINDS) {
        const judge = j.verdict.findings.some((f) => f.kind === kind) ? "fail" : "pass"
        if (r.label![kind] && judge !== r.label![kind]) say(`  ${r.id} ${kind}: label ${r.label![kind]}, judge ${judge}${j.verdict.findings.filter((f) => f.kind === kind).map((f) => ` "${f.quote}" ${f.why}`).join("")}${r.note ? ` (label: ${r.note})` : ""}`)
      }
    }
  }
  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")
  const name = pinned ? `${split}-${stamp}` : `${split}-${judge.provider}-${judge.model.replace(/[^a-zA-Z0-9._-]/g, "_")}-${stamp}`
  const out = join(desktop, ".logs/judge-labels", `${name}.json`)
  mkdirSync(dirname(out), { recursive: true })
  writeFileSync(out, `${JSON.stringify({ split, judge, pinned, table, judged }, null, 2)}\n`)
  say(`\nReport: ${out}`)
}

// How often two judges' reports on the same split agree, round by round, on each question and on any fault at all. A
// second AI family that agrees with the pinned judge where both are measured against the labels is the check that the
// verdicts are not one family's taste.
function agree(files: string[]) {
  if (files.length !== 2) throw new Error("Usage: judge:labels agree <report.json> <report.json>")
  type Report = { split: string; judge: { provider: string; model: string }; judged: (Judged & { id: string })[] }
  const [a, b] = files.map((f) => JSON.parse(readFileSync(resolve(f), "utf8")) as Report)
  if (a.split !== b.split) throw new Error(`The reports judge different splits: ${a.split} and ${b.split}.`)
  const found = (j: Judged & { id: string }, kind: string) => "verdict" in j && (kind === "either" ? j.verdict.findings.length > 0 : j.verdict.findings.some((f) => f.kind === kind))
  type One = Judged & { id: string }
  const both: [One, One][] = a.judged.flatMap((x) => {
    const y = b.judged.find((z) => z.id === x.id)
    return "verdict" in x && y && "verdict" in y ? [[x, y] as [One, One]] : []
  })
  say(`${a.judge.provider} ${a.judge.model} against ${b.judge.provider} ${b.judge.model}, ${a.split} split, ${both.length} rounds both judged:`)
  for (const kind of [...KINDS, "either"]) {
    const same = both.filter(([x, y]) => found(x, kind) === found(y, kind)).length
    const flagged = (i: 0 | 1) => both.filter((p) => found(p[i], kind)).length
    say(`  ${kind.padEnd(14)} agree on ${same} of ${both.length} (${Math.round((same / both.length) * 100)}%), faulted ${flagged(0)} and ${flagged(1)}`)
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const command = argv[0]
  console.log = console.warn = () => {}
  const run =
    command === "build"
      ? async () => build()
      : command === "label"
        ? async () => label()
        : command === "import"
          ? async () => importLabels(argv.slice(1))
          : command === "score"
            ? score
            : command === "agree"
              ? async () => agree(argv.slice(1))
              : undefined
  if (!run) {
    say("Usage: judge:labels build | label | import <labels.json ...> | score [--split dev|test] | agree <report.json> <report.json>")
    process.exit(1)
  }
  run().catch((error) => {
    process.stderr.write(`${error instanceof Error ? (error.stack ?? error.message) : error}\n`)
    process.exit(1)
  })
}
