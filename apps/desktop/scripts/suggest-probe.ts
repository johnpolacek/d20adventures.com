import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import { homedir, tmpdir } from "node:os"
import { DatabaseSync } from "node:sqlite"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import type { Llm } from "@d20/gm-core"
import type { StoryBeat } from "@d20/gm-core/story/beats"
import { actionSuggestionsSchema, type ActionSuggestion } from "@d20/gm-core/services/ai-pc-turn-service"
import { modeOf } from "@d20/gm-core/sheet/encounter-mode"
import { type Packs, suggestFor } from "../runtime/game"
import { localLlm } from "../runtime/llm"
import { flushSessionCleanup } from "../runtime/sessions.mjs"
import type { Save } from "../runtime/store"
import { loadPack, readSave } from "./scene-judge"
import { usageGate } from "./usage-gate"

// Suggested replies eval.
// capture: rebuilds, from each saved playtest, the suggestion prompt a hero saw just before each reply they sent. No
//   model calls. Each case keeps the reply the hero sent, which for a scripted playtest hero was the game's first offer.
// checkpoints: the same from the turns a person played in the app (--db, the app's save database by default).
// sample: picks --n cases spread over adventure and mode, with a fixed --seed.
// run: asks the model for suggestions on each sampled case, --runs times, and writes them for reading.
// pnpm --dir apps/desktop suggest:probe capture|sample|run [--cases file] [--sample file] [--n 40] [--seed 1] [--runs 1] [--jobs 2] [--out file]

const here = fileURLToPath(new URL(".", import.meta.url))
const logs = join(here, "../.logs")
const argv = process.argv.slice(2)
const opt = (k: string) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : undefined)

type Turn = Save["turns"][number]
type Case = {
  id: string
  save: string
  adventure: string
  encounter: string
  order: number
  hero: string
  mode: string
  prompt: string
  sent: string
}
type Ran = Case & { runs: { suggestions?: ActionSuggestion[]; error?: string; ms: number }[] }

// Every beat of a hero's reply: the raw reply first, then the actions and lines split from it.
const ownReply = (b: StoryBeat, id: string) => b.by.step === "reply" && "character" in b.by && b.by.character === id

async function capture(): Promise<Case[]> {
  const dir = join(here, "playtests")
  const cases: Case[] = []
  const packs: Packs = {}
  for (const file of readdirSync(dir).filter((f) => /\.json(\.gz)?$/.test(f))) {
    const save = readSave(join(dir, file))
    const plan = save.adventure.planId
    packs[plan] ??= loadPack(plan)
    for (const turn of [...save.turns].sort((a, b) => a.order - b.order)) {
      for (const hero of turn.characters.filter((c) => c.type === "pc")) {
        const story = turn.story ?? []
        const at = story.findIndex((b) => ownReply(b, hero.id))
        if (at < 0) continue
        const raw = story[at]
        // A turn keeps each character as the round left them. Health, slots, gear and effects are taken from the round
        // before, as they stood when this one opened. Where each stands stays this round's, as its floor has them.
        const prior = new Map(save.turns.find((t) => t.order === turn.order - 1)?.characters.map((c) => [c.id, c]) ?? [])
        const opening = turn.characters.map((c) => {
          const was = prior.get(c.id)
          const { rollResult: _r, turnEffects: _t, ...rest } = { ...(was ?? c), position: c.position, initiative: c.initiative } as typeof c & { rollResult?: unknown; turnEffects?: unknown }
          return c.id === hero.id ? { ...rest, hasReplied: false, isComplete: false } : rest
        })
        const before: Turn = { ...turn, story: story.slice(0, at), characters: opening as Turn["characters"] }
        // A save keeps the heroes' facts only as they stood at the end, with no round on each, so a replayed round
        // would know the ending. The facts are left out, and names heard are read from the story alone.
        const replay: Save = {
          ...save,
          story: undefined,
          turns: [...save.turns.filter((t) => t.order < turn.order), before],
          adventure: { ...save.adventure, status: "active", currentTurnId: turn._id, knowledge: [] },
        }
        let prompt = ""
        const recorder: Llm = {
          generateObject: async (args) => {
            prompt = args.prompt
            return { object: { suggestions: [] } } as never
          },
          generateText: async () => ({ text: "" }),
        }
        await suggestFor(replay, packs, recorder, before, before.characters.find((c) => c.id === hero.id)!)
        cases.push({
          id: `${file.replace(/\.json(\.gz)?$/, "")}#${turn.order}:${hero.id}`,
          save: file,
          adventure: plan,
          encounter: turn.encounterId,
          order: turn.order,
          hero: hero.id,
          mode: modeOf(before),
          prompt,
          sent: raw.kind === "reply" ? raw.text : "",
        })
      }
    }
  }
  return cases
}

// The turns a person played in the app, from its save database: each checkpoint is the save as a turn opened, before
// anyone replied, so the prompt is the one the player was offered. The reply they sent comes from the latest save.
function checkpointCases(db: string): Promise<Case[]> {
  const sql = new DatabaseSync(db, { readOnly: true })
  const rows = sql.prepare("SELECT json FROM checkpoints ORDER BY created_at").all() as { json: string }[]
  const latest = [
    ...(sql.prepare("SELECT json FROM save").all() as { json: string }[]),
    ...(sql.prepare("SELECT json FROM archive").all() as { json: string }[]),
  ].map((r) => JSON.parse(r.json) as Save)
  sql.close()
  const packs: Packs = {}
  return (async () => {
    const cases: Case[] = []
    for (const row of rows) {
      const save = JSON.parse(row.json) as Save
      const turn = save.turns.find((t) => t._id === save.adventure.currentTurnId)
      if (!turn) continue
      const plan = save.adventure.planId
      packs[plan] ??= loadPack(plan)
      const played = latest.flatMap((s) => s.turns).find((t) => t._id === turn._id)
      for (const hero of turn.characters.filter((c) => c.type === "pc" && c.controlledBy !== "ai" && !c.hasReplied)) {
        let prompt = ""
        const recorder: Llm = {
          generateObject: async (args) => {
            prompt = args.prompt
            return { object: { suggestions: [] } } as never
          },
          generateText: async () => ({ text: "" }),
        }
        await suggestFor(save, packs, recorder, turn, hero)
        const raw = (played?.story ?? []).find((b) => b.kind === "reply" && ownReply(b, hero.id))
        cases.push({
          id: `${plan}#${turn.order}:${hero.id}`,
          save: `${save.provider ?? ""}/${save.model ?? ""}`,
          adventure: plan,
          encounter: turn.encounterId,
          order: turn.order,
          hero: hero.id,
          mode: modeOf(turn),
          prompt,
          sent: raw?.kind === "reply" ? raw.text : "",
        })
      }
    }
    return cases
  })()
}

// A small seeded shuffle, so a sample can be drawn again exactly.
function shuffle<T>(items: T[], seed: number): T[] {
  const out = [...items]
  let s = seed
  for (let i = out.length - 1; i > 0; i--) {
    s = (s * 1103515245 + 12345) % 2147483648
    const j = s % (i + 1)
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

// Round-robin over adventure and mode, so the largest save does not crowd out the rest.
function sample(cases: Case[], n: number, seed: number): Case[] {
  const groups = new Map<string, Case[]>()
  for (const c of shuffle(cases, seed)) {
    const k = `${c.adventure} ${c.mode}`
    groups.set(k, [...(groups.get(k) ?? []), c])
  }
  const picked: Case[] = []
  while (picked.length < n && [...groups.values()].some((g) => g.length)) {
    for (const g of groups.values()) if (g.length && picked.length < n) picked.push(g.shift()!)
  }
  return picked
}

async function run(cases: Case[], runs: number, jobs: number): Promise<Ran[]> {
  const fresh = cases.reduce((sum, c) => sum + Math.ceil(c.prompt.length / 4) + 400, 0) * runs
  await usageGate(`suggestion probes: ${cases.length} cases × ${runs} run${runs > 1 ? "s" : ""}`, { calls: cases.length * runs, fresh })
  const scratch = mkdtempSync(join(tmpdir(), "d20-suggest-"))
  const m = localLlm(opt("--provider") ?? "claude", scratch, undefined, true, opt("--model"), true, { effort: opt("--effort") })
  const log = console.log
  if (!process.env.PROBE_LOG) console.log = () => {}
  const done: Ran[] = []
  const queue = cases.flatMap((c) => Array.from({ length: runs }, () => c))
  const byId = new Map<string, Ran>()
  try {
    await Promise.all(
      Array.from({ length: Math.min(jobs, queue.length) }, async () => {
        for (let c = queue.shift(); c; c = queue.shift()) {
          const ran = byId.get(c.id) ?? { ...c, runs: [] }
          if (!byId.has(c.id)) {
            byId.set(c.id, ran)
            done.push(ran)
          }
          const t = Date.now()
          try {
            const { object } = await m.llm.generateObject({ prompt: c.prompt, schema: actionSuggestionsSchema, viewer: c.hero })
            ran.runs.push({ suggestions: object.suggestions.slice(0, 3), ms: Date.now() - t })
          } catch (e) {
            ran.runs.push({ error: e instanceof Error ? e.message : String(e), ms: Date.now() - t })
          }
          log(`${ran.runs.at(-1)!.error ? "ERROR" : "ok   "} ${c.id}`)
        }
      })
    )
  } finally {
    console.log = log
    m.close()
    await flushSessionCleanup()
  }
  return done
}

async function main() {
  const cmd = argv[0]
  const casesFile = resolve(opt("--cases") ?? join(logs, "suggest-cases.json"))
  const sampleFile = resolve(opt("--sample") ?? join(logs, "suggest-sample.json"))
  const write = (file: string, data: unknown) => {
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, JSON.stringify(data, null, 1))
  }
  if (cmd === "capture") {
    const cases = await capture()
    write(opt("--out") ?? casesFile, cases)
    const by = new Map<string, number>()
    for (const c of cases) by.set(`${c.adventure} ${c.mode}`, (by.get(`${c.adventure} ${c.mode}`) ?? 0) + 1)
    console.log(`${cases.length} cases -> ${opt("--out") ?? casesFile}`)
    for (const [k, n] of by) console.log(`  ${k}: ${n}`)
  } else if (cmd === "checkpoints") {
    const db = opt("--db") ?? join(homedir(), "Library/Application Support/com.d20adventures.desktop/adventure.sqlite")
    const cases = await checkpointCases(db)
    write(opt("--out") ?? join(logs, "suggest-mine.json"), cases)
    console.log(`${cases.length} cases -> ${opt("--out") ?? join(logs, "suggest-mine.json")}`)
    for (const c of cases) console.log(`  ${c.id} ${c.mode} (${c.save})`)
  } else if (cmd === "sample") {
    const picked = sample(JSON.parse(readFileSync(casesFile, "utf8")), Number(opt("--n") ?? 40), Number(opt("--seed") ?? 1))
    write(opt("--out") ?? sampleFile, picked)
    console.log(`${picked.length} cases -> ${opt("--out") ?? sampleFile}`)
  } else if (cmd === "run") {
    const ran = await run(JSON.parse(readFileSync(sampleFile, "utf8")), Number(opt("--runs") ?? 1), Number(opt("--jobs") ?? 2))
    const out = opt("--out") ?? join(logs, `suggest-run-${new Date().toISOString().replace(/[:.]/g, "-")}.json`)
    write(out, ran)
    const errors = ran.flatMap((r) => r.runs).filter((r) => r.error).length
    console.log(`${ran.length} cases, ${errors} errors -> ${out}`)
  } else {
    throw new Error("usage: suggest:probe capture|checkpoints|sample|run")
  }
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e)
    process.exit(1)
  }
)
