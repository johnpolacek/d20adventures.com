import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import type { GmPorts } from "@d20/gm-core/ports"
import { createDetailedExitCheck, checkImprovisedExitEvidence, evaluateImprovisedResolution, type ImprovisedResolutionCandidate } from "@d20/gm-core/services/exit-check-service"
import { answersIn, heroesAsked, judgeAsk, ridersAsked } from "@d20/gm-core/services/scene-judge-service"
import { hasText, type StoryBeat } from "@d20/gm-core/story/beats"
import { agreed, type JudgedAnswers, judgedBeats, type JudgeQuestion, NOT_YET, perHero } from "@d20/gm-core/story/judged"
import { storyNames, storyText } from "@d20/gm-core/story/render"
import type { TurnCharacter } from "@d20/gm-core/types/adventure"
import type { RuntimeEncounter } from "@d20/gm-core/wiki-adventures/types"
import type { Packs } from "../runtime/game"
import { localLlm, type Tokens } from "../runtime/llm"
import { flushSessionCleanup } from "../runtime/sessions.mjs"
import { quantile, stamp } from "./run-stamp"
import { loadPack } from "./scene-judge"
import { formatTokens, usageGate } from "./usage-gate"

// The judge test of plans/judged-encounters.md: today's exit check and the new judge on the same labeled Covert Cargo
// rounds (exit-labels.json), one model at a time.
//
//   pnpm --dir apps/desktop exit:test --provider claude --model claude-sonnet-5-6 [--split held|tune|made] [--arm old|new]
//     [--runs 1] [--effort medium] [--match question] [--out folder] [--dry-run] [--budget 1m] [--session name] [--yes]
//
// The made rounds (exit-labels-made.json) are written by hand, for what no saved game has in it. They show whether a
// question reads as it should, and never count toward the judge's score, which is the held rounds' alone.
// --match asks only about the rounds labeled for the questions it names, or the rounds it names by id, comma apart,
// after those were reworded.
// Each answer is written to <out>/<model>.jsonl as it comes, and a run started again asks only what is missing there.

const here = dirname(fileURLToPath(import.meta.url))
const ADVENTURE = "covert-cargo"

export type ExitRow = {
  id: string
  encounterId: string
  split: "tune" | "held" | "made"
  /** Why the words alone do not settle it. Such a round is not asked about. */
  open?: string
  way: string | null
  beat?: number
  /** By question. One asked of each hero is labeled by what they all chose, or under each hero's own id (`heroAnswer`). */
  answers: Record<string, { answer: string; beat?: number }>
  /** What an earlier round of the scene had settled. */
  judged?: JudgedAnswers
  storyFrom?: "judge-labels"
  story: StoryBeat[]
  characters: TurnCharacter[]
  /** The scene's round before this one. */
  before?: StoryBeat[]
}

/** The question a label answers, whether it is every hero's or one hero's own. */
export const labelOf = (id: string) => id.split("_")[0]!

/** The questions a round is labeled for, as the judge is asked them. */
export const questionsOf = (questions: readonly JudgeQuestion[], row: ExitRow): JudgeQuestion[] =>
  questions.flatMap((question) => perHero([question], heroesAsked(row.characters), ridersAsked(row.characters)).filter(({ id }) => question.id in row.answers || id in row.answers))

/**
 * `met`: a way out was met, or a made round answers something. `none`: nothing was. `cut`: a met round, stopped before
 * the one who met it began to act.
 */
export type Case = { key: string; kind: "met" | "none" | "cut"; row: ExitRow; story: StoryBeat[]; want: Record<string, string>; way: string | null; byRecord: boolean }
export type Arm = "old" | "new"
export type Answer = { key: string; kind: Case["kind"]; arm: Arm; run: number; byRecord: boolean; right: boolean; got: unknown; ms: number; fresh?: number; cached?: number; error?: string }

export function loadRows(): ExitRow[] {
  const rounds = ["exit-labels.json", "exit-labels-made.json"].flatMap((file) => (JSON.parse(readFileSync(join(here, file), "utf8")) as { rounds: ExitRow[] }).rounds)
  const told = new Map((JSON.parse(readFileSync(join(here, "judge-labels.json"), "utf8")) as { rounds: ExitRow[] }).rounds.map((round) => [round.id, round]))
  return rounds.map((row) => {
    if (!row.storyFrom) return row
    const { story, characters, before } = told.get(row.id)!
    return { ...row, story, characters, ...(before ? { before } : {}) }
  })
}

/** The story up to where the one who met the way out began to act, which is when the check was last asked before it. */
export function cutBefore(story: readonly StoryBeat[], beat: number): StoryBeat[] {
  const deciding = story.indexOf(story.filter(hasText)[beat - 1]!)
  const actor = story[deciding]!.by.character
  let start = deciding
  while (start > 0 && story[start - 1]!.by.character === actor && story[start - 1]!.by.step !== "intro") start--
  return story.slice(0, start)
}

export function casesOf(rows: readonly ExitRow[]): Case[] {
  return rows.flatMap((row): Case[] => {
    if (row.open) return []
    const want = Object.fromEntries(Object.entries(row.answers).flatMap(([id, { answer }]) => (answer === NOT_YET ? [] : [[id, answer]])))
    const byRecord = row.way !== null && !Object.keys(want).length
    const met = row.split === "made" ? Object.keys(want).length > 0 : row.way !== null
    const whole: Case = { key: row.id, kind: met ? "met" : "none", row, story: row.story, want, way: row.way, byRecord }
    if (!row.way || byRecord) return [whole]
    const story = cutBefore(row.story, Math.max(...Object.values(row.answers).map(({ beat }) => beat ?? 0)))
    // Neither check is asked before anyone here has acted.
    const acted = story.some((each) => each.by.step !== "intro" && each.by.step !== "round")
    return acted && judgedBeats(story).round.length ? [whole, { ...whole, key: `${row.id} cut`, kind: "cut", story, want: {}, way: null }] : [whole]
  })
}

/** What each arm is asked. The game settles a `byRecord` round itself, so the judge is not, and a made round has no way out for the old check to find. */
export const asksOf = (cases: readonly Case[], arms: readonly Arm[]) => arms.flatMap((arm) => cases.filter((c) => (arm === "old" ? c.row.split !== "made" : !c.byRecord)).map((c) => ({ arm, case: c })))

type Artifacts = Packs[string]["artifacts"]
const summaryOf = (row: ExitRow) => (row.before ? storyText(row.before, storyNames(row.characters)) : undefined)
const turnOf = (c: Case) => ({ encounterId: c.row.encounterId, story: c.story, characters: c.row.characters, ...(c.row.judged ? { judged: c.row.judged } : {}) })
const beforeOf = (c: Case) => (c.row.before ? [{ encounterId: c.row.encounterId, story: c.row.before }] : undefined)

function askJudge(artifacts: Artifacts, c: Case) {
  const encounter = artifacts.encounters[c.row.encounterId] as RuntimeEncounter & { judge: NonNullable<RuntimeEncounter["judge"]> }
  const turn = turnOf(c)
  const heroes = heroesAsked(turn.characters)
  const questions = questionsOf(encounter.judge.questions, c.row)
  const evidenceOptions = { priorTurns: beforeOf(c), encounter }
  const allowed = encounter.judge.ways.map((way) => way.to)
  const improvise = !!encounter.objective && checkImprovisedExitEvidence(turn, undefined, evidenceOptions).hasAnyBacking
  const ask = judgeAsk({ encounter, turn, questions, summary: summaryOf(c.row), ...(improvise ? { improvise: allowed } : {}) })
  const answered = (reply: Parameters<typeof answersIn>[0]) => Object.fromEntries(Object.entries(agreed(encounter.judge.questions, heroes, answersIn(reply, questions, ask.beats))).filter(([id]) => id in c.row.answers))
  return { encounter, turn, evidenceOptions, allowed, ask, answered }
}

/** The judge's answers, right when they are the labeled ones and no way nobody wrote is taken. */
async function askNew(artifacts: Artifacts, c: Case, llm: GmPorts["llm"]) {
  const { encounter, turn, evidenceOptions, allowed, ask, answered } = askJudge(artifacts, c)
  const reply = (await llm.generateObject({ prompt: ask.prompt, schema: ask.schema })).object as Parameters<typeof answersIn>[0]
  const answers = answered(reply)
  const candidate = reply.improvised as ImprovisedResolutionCandidate | undefined
  const improvised = !Object.keys(answers).length && candidate ? evaluateImprovisedResolution({ objective: encounter.objective, allowedDestinationIds: allowed, candidate, turn, evidenceOptions }) : undefined
  const same = JSON.stringify(Object.entries(answers).sort()) === JSON.stringify(Object.entries(c.want).sort())
  return { right: same && !improvised?.accepted, got: { reply, answers, ...(improvised ? { improvised } : {}) } }
}

/** Today's check on the encounter without its judge, right when it ends the round and names no wrong way for it. */
async function askOld(artifacts: Artifacts, c: Case, llm: GmPorts["llm"]) {
  const { judge: _judge, ...encounter } = artifacts.encounters[c.row.encounterId]!
  const plain = { ...artifacts, encounters: { ...artifacts.encounters, [encounter.id]: encounter } }
  let said: { met: boolean; condition?: number } | undefined
  let failed: unknown
  const check = createDetailedExitCheck({
    content: { isWikiAdventure: () => true, loadWikiRuntime: async () => ({ artifacts: plain }) },
    llm: {
      ...llm,
      generateObject: async (args: Parameters<GmPorts["llm"]["generateObject"]>[0]) => {
        try {
          const answer = await llm.generateObject(args)
          said = answer.object as typeof said
          return answer
        } catch (error) {
          failed = error
          throw error
        }
      },
    },
  } as unknown as GmPorts)
  const verdict = await check({ settingId: artifacts.manifest.settingId, planId: ADVENTURE, turn: turnOf(c) as never, summary: summaryOf(c.row), priorTurns: beforeOf(c) })
  if (failed) throw failed
  const ways = artifacts.graph.encounterTransitions.filter((way) => way.fromEncounterId === encounter.id && way.publishResolved && way.toEncounterId !== encounter.id)
  const named = verdict.improvised?.accepted ? verdict.improvised.destinationId : said?.condition !== undefined ? ways[said.condition - 1]?.toEncounterId : undefined
  return { right: c.way ? verdict.met && (named === undefined || named === c.way) : !verdict.met, got: { ...said, met: verdict.met, ...(named ? { way: named } : {}) } }
}

export const askCase = (artifacts: Artifacts, arm: Arm, c: Case, llm: GmPorts["llm"]) => (arm === "old" ? askOld : askNew)(artifacts, c, llm)

const share = (answers: readonly Answer[]) => ({ right: answers.filter((a) => a.right).length, of: answers.length })
/** Each arm's score. Rounds the game settles on its own record are counted apart, since no judge is asked about them. */
export function scoreOf(answers: readonly Answer[], arm: Arm) {
  const mine = answers.filter((a) => a.arm === arm && !a.error)
  const judged = mine.filter((a) => !a.byRecord)
  return {
    caught: share(judged.filter((a) => a.kind === "met")),
    passed: share(judged.filter((a) => a.kind === "none")),
    cuts: share(judged.filter((a) => a.kind === "cut")),
    onRecord: share(mine.filter((a) => a.byRecord)),
    medianMs: quantile(mine.map((a) => a.ms), 0.5),
    fresh: mine.reduce((sum, a) => sum + (a.fresh ?? 0), 0) / (mine.length || 1),
    wrong: mine.filter((a) => !a.right).map((a) => `${a.kind} ${a.key}${a.run > 1 ? ` (run ${a.run})` : ""}: ${JSON.stringify(a.got).slice(0, 400)}`),
  }
}

// What a call of this kind has cost, from the exit checks traced in past sweeps at medium effort: fresh tokens for the
// CLI's own prompt and the answer, and for each character of ours. The gate's own projection runs low (the plan).
const SPENT: Record<string, { base: number; perChar: number; cached: number }> = {
  "claude-sonnet-5-6": { base: 789, perChar: 0.365, cached: 0 },
  "claude-haiku-5-5": { base: 1013, perChar: 0.365, cached: 0 },
  "gpt-6-luna": { base: 1495, perChar: 0.26, cached: 8863 },
}

async function main() {
  const argv = process.argv.slice(2)
  const opt = (key: string) => (argv.includes(key) ? argv[argv.indexOf(key) + 1] : undefined)
  const split = opt("--split") ?? "held"
  const provider = opt("--provider") ?? "claude"
  const model = opt("--model")
  const effort = opt("--effort") ?? "medium"
  const runs = Number(opt("--runs") ?? 1)
  const arms: Arm[] = opt("--arm") ? [opt("--arm") as Arm] : ["old", "new"]
  if (!["held", "tune", "made"].includes(split) || !arms.every((arm) => ["old", "new"].includes(arm)) || !Number.isInteger(runs) || runs < 1) throw new Error("Usage: exit:test --provider claude --model <id> [--split held|tune|made] [--arm old|new] [--runs 1]")
  const artifacts = loadPack(ADVENTURE).artifacts
  const match = opt("--match")?.split(",")
  const cases = casesOf(loadRows().filter((row) => row.split === split && (!match || match.includes(row.id) || Object.keys(row.answers).some((id) => match.includes(labelOf(id))))))

  // One file for each model, so a run that stopped goes on where it was.
  const out = join(resolve(opt("--out") ?? join(here, "../.logs/exit-test", split)), `${model ?? provider}.jsonl`)
  const had: Answer[] = existsSync(out) ? readFileSync(out, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line)).filter((line) => line.key) : []
  const done = new Set(had.filter((a) => !a.error).map((a) => `${a.arm} ${a.run} ${a.key}`))
  const asks = Array.from({ length: runs }, (_, i) => i + 1).flatMap((run) => asksOf(cases, arms).map((ask) => ({ ...ask, run }))).filter(({ arm, run, case: c }) => !done.has(`${arm} ${run} ${c.key}`))

  // The prompts themselves, built without asking anyone, for their length.
  const lengths: Record<Arm, number[]> = { old: [], new: [] }
  const quiet = { log: console.log, warn: console.warn }
  console.log = console.warn = () => {}
  for (const { arm, case: c } of asks) {
    await askCase(artifacts, arm, c, { generateObject: async ({ prompt }: { prompt: string }) => { lengths[arm].push(prompt.length); throw new Error("measured") } } as unknown as GmPorts["llm"]).catch(() => {})
  }
  Object.assign(console, quiet)
  const count = (kind: Case["kind"], byRecord = false) => cases.filter((c) => c.kind === kind && c.byRecord === byRecord).length
  console.log(`${split} rounds: ${count("met")} met for the judge to say, ${count("none")} with none met, ${count("cut")} stopped just short, ${count("met", true)} the game settles on its record`)
  const spent = model ? SPENT[model] : undefined
  const fresh = spent ? (arm: Arm) => lengths[arm].reduce((sum, chars) => sum + spent.base + spent.perChar * chars, 0) : undefined
  for (const arm of arms) console.log(`${arm}: ${lengths[arm].length} calls, ${Math.round(quantile(lengths[arm], 0.5) ?? 0)} characters each${fresh ? `, about ${formatTokens(fresh(arm) / (lengths[arm].length || 1))} fresh tokens each` : ""}`)
  const cost = { calls: asks.length, ...(fresh && spent ? { fresh: arms.reduce((sum, arm) => sum + fresh(arm), 0), cached: spent.cached * asks.length } : {}) }
  const what = `exit test (${split}) on ${model ?? provider} at ${effort} effort, ${runs} run${runs > 1 ? "s" : ""}`
  if (argv.includes("--dry-run")) return usageGate(what, cost, [], { preview: true })

  if (asks.length) {
    await usageGate(what, cost)
    mkdirSync(dirname(out), { recursive: true })
    appendFileSync(out, `${JSON.stringify({ stamp: await stamp({ provider, model, effort, suite: `exit-test ${split}` }) })}\n`)
    const scratch = mkdtempSync(join(tmpdir(), "exit-test-"))
    let last: { ms: number; usage?: Tokens }[] = []
    const { llm, close } = localLlm(provider, scratch, undefined, true, model, true, { effort, onCall: (call) => last.push(call) })
    try {
      for (const [i, { arm, run, case: c }] of asks.entries()) {
        last = []
        console.log = console.warn = () => {}
        const told = await askCase(artifacts, arm, c, llm as unknown as GmPorts["llm"]).catch((error) => ({ right: false, got: null, error: String(error) }))
        Object.assign(console, quiet)
        const sum = (each: (usage: Tokens) => number) => last.reduce((n, call) => n + (call.usage ? each(call.usage) : 0), 0)
        const answer: Answer = { key: c.key, kind: c.kind, arm, run, byRecord: c.byRecord, ...told, ms: last.reduce((n, call) => n + call.ms, 0), fresh: sum((u) => (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.output_tokens ?? 0)), cached: sum((u) => u.cache_read_input_tokens ?? 0) }
        had.push(answer)
        appendFileSync(out, `${JSON.stringify(answer)}\n`)
        console.log(`${i + 1}/${asks.length} ${arm} ${answer.error ? "ERROR" : answer.right ? "right" : "WRONG"} ${c.kind} ${c.key} ${(answer.ms / 1000).toFixed(1)}s`)
        // A cap reached or a sign-in lost fails every call after it too.
        if (had.slice(-3).length === 3 && had.slice(-3).every((a) => a.error)) throw new Error(`Three failed in a row, so it stopped. The last: ${answer.error}`)
      }
    } finally {
      close()
      rmSync(scratch, { recursive: true, force: true })
      await flushSessionCleanup()
    }
  }

  const kept = [...new Map(had.filter((a) => a.run <= runs).map((a) => [`${a.arm} ${a.run} ${a.key}`, a])).values()]
  const tally = ({ right, of: all }: { right: number; of: number }) => `${right} of ${all}${all ? ` (${Math.round((right / all) * 100)}%)` : ""}`
  for (const arm of arms) {
    const score = scoreOf(kept, arm)
    console.log(`\n${arm}: caught ${tally(score.caught)}, passed ${tally(score.passed)}, stopped just short and passed ${tally(score.cuts)}, on record ${arm === "old" ? tally(score.onRecord) : "not asked"}`)
    console.log(`  ${((score.medianMs ?? 0) / 1000).toFixed(1)}s and ${formatTokens(score.fresh)} fresh tokens a call, ${kept.filter((a) => a.arm === arm && a.error).length} failed`)
    for (const line of score.wrong) console.log(`  ${line}`)
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  void main().then(
    () => process.exit(0),
    (error) => {
      process.stderr.write(`${error instanceof Error ? (error.stack ?? error.message) : error}\n`)
      process.exit(1)
    }
  )
}
