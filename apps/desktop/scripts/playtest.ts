import { diceStreams, setDiceSource } from "@d20/gm-core/utils/game-utils"
import { runStatus } from "@d20/bench/suite"
import { spawn } from "node:child_process"
import { appendFileSync, createWriteStream, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import type { GmMeter, TurnRecord } from "@d20/gm-core"
import { jobLane, type LaneTarget, selectNextJob } from "@d20/gm-core/host/jobs"
import {
  buildPlaytestReport,
  continueLocation,
  type ContinueLocation,
  decidePlaytesterTurn,
  getPlaytestPersona,
  personaWithGoal,
  pickPlaytestRoll,
  PLAYTEST_PERSONA_IDS,
  type PlaytestDiceMode,
  type PlaytestPersona,
  type MisplacedFault,
} from "@d20/gm-core/playtest"
import { difficultyModeSchema, type DifficultyMode } from "@d20/gm-core/sheet/difficulty"
import { isHumanPc, isOpenSpotlight, isParallelExploration, pendingHumanPcs, spotlightActor } from "@d20/gm-core/sheet/encounter-mode"
import { isFocusGathering } from "@d20/gm-core/sheet/focus"
import { inFight, levelOwed } from "@d20/gm-core/sheet/level-owed"
import { autoChoices } from "@d20/gm-core/sheet/milestone"
import { misplacedLine } from "@d20/gm-core/sheet/misplaced"
import { hitDiceOffered } from "@d20/gm-core/sheet/rest"
import { slotOf } from "@d20/gm-core/sheet/turn-slot"
import { planPartyBanter } from "@d20/gm-core/story/banter"
import { applyCharacterUpdates } from "../runtime/characters"
import type { DropIn } from "../runtime/drop-in"
import { adventureList, type GameCommand, game, offersIn, type Packs, transitionsOf } from "../runtime/game"
import { floorAt } from "../runtime/floor"
import { type HostJob, type HostPost, hostLoop } from "../runtime/host"
import { localLlm } from "../runtime/llm"
import { flushSessionCleanup } from "../runtime/sessions.mjs"
import { LocalStore } from "../runtime/store"
import { adjudicatePlaytest, checkExpectWorld, coherenceMetricsOf, type DeadNpcViolation, deadNpcViolationsOf, type ExpectWorld, type FoeLine, lineForFoe, lineInWater, type NpcCoherenceMetrics, type PlaytestAdjudication, repeatsOf, setOpeningInitiative } from "./eval-reliability"
import { loadRecordSuite, parseSuite } from "./eval-suites"
import { pinnedJudge } from "./judge-pin"
import { type Metered, meter, type Stamp, stamp } from "./run-stamp"
import { type Judged, judgeRounds, loadPack, readSave, roundsOf } from "./scene-judge"
import { planCosts, usageGate } from "./usage-gate"

// Plays a whole adventure headless on a scripted path: what the hero says in each encounter and the d20s they roll, from
// playtest-plans.json. In process, on the current prompts and content. Each run writes a transcript (log.txt) and a
// summary (summary.json) of what a playtest reviewer asks first:
//   the encounters the path went through, and how many rounds each took
//   each GM call's time, by kind: reply, roll, continue
//   continues that added nothing to the story, the dead waits
//   the hero's health and any level owed, at each turn and at the end
//   lines an NPC said twice, and near repeats, for GM notes that say "once"
//   anyone left standing in something solid, in the water, over a drop or on someone's feet
// Each GM call also goes to gm-trace.jsonl (D20_GM_TRACE), with its tokens.
// The engine's own logging goes to engine.log.
// pnpm --dir apps/desktop playtest <plan> [<plan> ...] [--jobs 2] [--out dir] [--plans file] [--parallel] [--effort low]
// Plans run side by side, two at a time by default. Keep --jobs at 4 or under on a laptop.
// --parallel plays parallel exploration as a hosted table does (plans/parallel-exploration.md): in Open Spotlight with
// two or more scripted heroes ready, every one of them sends at once, and the host's worker runs their beats through
// the website's lane scheduler, side by side on different targets and queued on one.
// --unjudged plays judged encounters (plans/judged-encounters.md) the old way, to set one beside the other.

type Plan = {
  adventure: string
  // The hero whose health the summary follows.
  hero: string
  // The whole party, when more than the one hero. Those in `ai` are played by the game's own AI heroes, on continue.
  party?: string[]
  ai?: string[]
  // The scripted heroes' d20s in turn, round and round. A roll with Advantage or Disadvantage takes the next two.
  rolls: number[]
  // What a scripted hero says, by encounter, in order. The last is said again if the GM asks more. A list is the one
  // hero's. With a party, each hero's list goes under their id.
  lines: Record<string, Line[] | Record<string, Line[]>>
  fallback: string | Record<string, string>
  // What a hero who is in the water does instead, by hero, without using up a line. Nobody can cast or attack there.
  inWater?: Record<string, string>
  // Steps before the run gives up.
  max?: number
  // Another plan, played next as the story going on: its adventure starts from this one's ending, as a player who
  // chooses to go on does, with the same party. Its own lines, rolls and fallback are used there.
  then?: string
  // An encounter the run stops at once it begins, to play part of a long adventure: Welcome to Kordavos's first day.
  until?: string
  // "order" plays exploration in fixed party order, as a host may set it, so every hero acts each round. Open
  // Spotlight, the default, gives each round's beat to one hero.
  spotlight?: "open" | "order"
  // Start fresh at a specific encounter, with no history or rewards from earlier scenes.
  startAt?: string
  // With `startAt`, begin there as a drop does (runtime/drop-in.ts): the heroes at this level, by default the one the
  // encounter or the adventure is played at, and what happened on the road here told to the GM.
  dropIn?: Omit<DropIn, "encounter">
  openingInitiativeRolls?: Record<string, number>
  // End-of-run worldState invariants graded deterministically against store.state.adventure.worldState.
  expectWorld?: ExpectWorld
}

// A plan and the plans it goes on to, in order.
const chainOf = (plan: Plan): Plan[] => {
  const out = [plan]
  for (let next = plan.then; next && out.length < 6; next = plans[next]?.then) {
    if (!plans[next]) throw new Error(`plan goes on to "${next}", which is not a plan`)
    out.push(plans[next])
  }
  return out
}

// A line is what the hero says, or a click on the stage: `click` names a live hotspot by id or an NPC by name, and
// sends what the stage sends, its target and its prompt, or `say` in place of the prompt, as a player edits the draft.
type Line = string | { click: string; say?: string } | FoeLine

const here = fileURLToPath(new URL(".", import.meta.url))
const argv = process.argv.slice(2)
const opt = (k: string) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : undefined)
const seed = opt("--seed")
const streams = seed ? diceStreams(seed) : undefined
const valued = new Set([
  "--seed",
  "--jobs",
  "--out",
  "--plans",
  "--suite",
  "--provider",
  "--model",
  "--effort",
  "--judge-provider",
  "--judge-model",
  "--judge-effort",
  "--budget",
  "--max-calls",
  "--session",
  "--hypothesis",
  "--expect",
  "--persona",
  "--adventure",
  "--hero",
  "--max",
  "--dice",
  "--until",
  "--seed-save",
  "--party",
  "--ai",
  "--goal",
  "--difficulty",
])
const names = argv.filter((a, i) => !a.startsWith("--") && !valued.has(argv[i - 1] ?? ""))
const suite = parseSuite(opt("--suite"))
const provider = (opt("--provider") ?? "claude") as "claude" | "codex" | "grok" | "antigravity" | "opencode"
const modelName = opt("--model")
// The GM's effort, where an eval compares levels. The app's own effort otherwise.
const effort = opt("--effort")
const judgeProvider = opt("--judge-provider")
const judgeModel = opt("--judge-model")
const judgeEffort = opt("--judge-effort")
const personaOpt = opt("--persona")
const goalOpt = opt("--goal")
const persona: PlaytestPersona | undefined = personaOpt ? personaWithGoal(getPlaytestPersona(personaOpt), goalOpt) : undefined
const diceMode = (opt("--dice") ?? "persona") as PlaytestDiceMode
const difficultyOpt: DifficultyMode | undefined = opt("--difficulty") ? difficultyModeSchema.parse(opt("--difficulty")) : undefined
const adventureOpt = opt("--adventure")
const heroOpt = opt("--hero")
const maxOpt = opt("--max") ? Number(opt("--max")) : undefined
const untilOpt = opt("--until")
const seedSaveOpt = opt("--seed-save") ? resolve(opt("--seed-save")!) : undefined
const partyOpt = opt("--party")?.split(",").map((s) => s.trim()).filter(Boolean)
const aiOpt = opt("--ai")?.split(",").map((s) => s.trim()).filter(Boolean)
const runJudge = argv.includes("--judge")
const plans: Record<string, Plan> = loadRecordSuite<Plan>("playtest-plans.json", suite, opt("--plans"))
const parallel = argv.includes("--parallel")
const unjudged = argv.includes("--unjudged")

// `offer`: the call stopped to offer a hero a reaction, which the player answers, so it is not a dead wait.
// `roundEnded`: the call ended a round and opened a new turn. A mid-round `continue` with 0 beats is an NPC
// choosing not to interrupt a quiet hero move in Open Spotlight, not a stalled round.
type Call = { kind: string; ms: number; beats: number; error?: string; offer?: boolean; roundEnded?: boolean; location?: ContinueLocation }
type Summary = {
  plan: string
  ended: string
  path: { encounter: string; rounds: number }[]
  calls: Record<string, { n: number; avgMs: number; maxMs: number }>
  deadContinues: number
  hero: { turn: number; encounter: string; health?: number; levelDue?: number }[]
  // Each hero's health at the end, with the party.
  party?: Record<string, number | undefined>
  repeats: { speaker: string; text: string; turns: number[] }[]
  // Whom an action left standing in something solid, in the water, over a drop or on someone's feet.
  misplaced: MisplacedFault[]
  // What the game ruled out of a hero's move, told in the story: a spell they do not know, an attack out of reach.
  rulings: { turn: number; who: string; name: string; text: string }[]
  // Spoken lines attributed to a living PC outside their own reply step, dropped by cleanStory.
  pcLineHijacks: number
  // Invalid or disallowed stage references dropped by cleanStory.
  stageDrops: number
  // Exact field/value reasons for each stageDrop (bounded to first 50).
  stageDropDetails?: string[]
  // Non-summoned NPCs that died on an earlier turn and later appeared alive or acted/spoke.
  deadNpcViolations: DeadNpcViolation[]
  // Missed expectWorld invariants at the end of a stage.
  worldFaults: string[]
  errors: string[]
  minutes: number
  // Each task's time in ms: every command a player sent the GM after the start, from sending it to the GM's finished
  // answer. D20 Bench shows their median and p95.
  taskMs: number[]
  replyMs: number[]
  // Phase 5.2 explicit zero-ruling-fault recorded adjudication.
  adjudication?: PlaytestAdjudication
  // Deterministic NPC behavioral coherence telemetry from structured StoryBeat fields.
  coherence?: NpcCoherenceMetrics
  // Telemetry for newly wired Phase 1-4 systems exercised during the run.
  systems?: {
    clockSeconds: number
    worldObjects: number
    splitPartyActive: boolean
    companions: number
    approvals: number
    spellsCast: string[]
  }
  // What ran and what its calls cost (run-stamp.ts).
  stamp?: Stamp
  metered?: Metered
}

async function run(name: string, plan: Plan, packs: Packs, dir: string): Promise<Summary> {
  mkdirSync(dir, { recursive: true })
  const logFile = join(dir, "log.txt")
  writeFileSync(logFile, "")
  const log = (line: string) => appendFileSync(logFile, `${line}\n`)
  process.env.D20_GM_TRACE = join(dir, "gm-trace.jsonl")
  // Remove any stale save when --out reuses a directory from an earlier run.
  for (const suffix of ["", "-wal", "-shm"]) rmSync(join(dir, `adventure.sqlite${suffix}`), { force: true })
  const store = new LocalStore(join(dir, "adventure.sqlite"), transitionsOf(packs))
  store.acquire()
  const scratch = mkdtempSync(join(tmpdir(), "d20-session-"))
  const started = Date.now()
  const calls: Call[] = []
  const errors: string[] = []
  const hero: Summary["hero"] = []
  const shown = new Map<string, number>()
  const said: Record<string, number> = {}
  let rolled = 0
  const storyLength = () => store.state!.turns.reduce((n, t) => n + t.story.length, 0)
  const metering = meter()
  const cleanStats = { pcLineHijacks: 0, stageDrops: 0, stageDropDetails: [] as string[] }
  const placed: MisplacedFault[] = []
  const storyMeter: GmMeter = {
    misplaced: (spots, at) => void placed.push(...spots.map((spot) => ({ encounterId: at.encounterId, turn: at.order, line: misplacedLine(spot) }))),
    storyClean(stats, by) {
      cleanStats.pcLineHijacks += stats.pcLineHijacks
      cleanStats.stageDrops += stats.stageDrops
      if (stats.drops?.length && cleanStats.stageDropDetails.length < 50) {
        const turnOrder = store.state ? store.current().order : 0
        const tag = `t${turnOrder} [${by.step}${by.character ? `:${by.character}` : ""}]`
        for (const d of stats.drops) {
          if (cleanStats.stageDropDetails.length < 50) cleanStats.stageDropDetails.push(`${tag} ${d}`)
        }
      }
    },
  }
  const m = localLlm(provider, scratch, (patch) => applyCharacterUpdates(store.current().characters, patch.characterUpdates), true, modelName, true, { effort, onCall: metering.onCall, onSchema: metering.onSchema })
  const playerScratch = persona ? mkdtempSync(join(tmpdir(), "d20-player-")) : undefined
  const playerModel = persona ? localLlm(provider, playerScratch!, undefined, true, modelName, true, { effort: "low", onCall: metering.onCall, onSchema: metering.onSchema }) : undefined
  const recentReplies: string[] = []
  const encounterRounds: Record<string, number> = {}
  const step = async (command: GameCommand) => {
    if (streams) setDiceSource(streams(store.state ? store.current().encounterId : "start", command.kind))
    const t0 = Date.now()
    const before = command.kind === "start" ? 0 : store.state ? storyLength() : 0
    const beforeTurn = store.state ? store.current()._id : undefined
    const location = command.kind === "continue" && store.state ? continueLocation(store.current(), store.state.turns.at(-2)) : undefined
    try {
      await game(store, packs, m.llm, { meter: storyMeter, dropIn: !!plan.dropIn })(command)
      const beats = storyLength() - before
      const roundEnded = beforeTurn !== undefined && store.state?.turns.at(-1)?._id !== beforeTurn
      calls.push({ kind: command.kind, ms: Date.now() - t0, beats, offer: !!store.current().reaction && store.current().reaction?.answer === undefined, roundEnded, location })
      log(`>> ${command.kind}${"text" in command ? `: ${command.text}` : ""}${"result" in command ? ` d20 ${command.result}${command.second ? `/${command.second}` : ""}` : ""} [${((Date.now() - t0) / 1000).toFixed(1)}s, ${beats} beats]`)
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      calls.push({ kind: command.kind, ms: Date.now() - t0, beats: 0, error: message })
      if (message.includes("eval cap reached:")) {
        ended = "budget cap reached"
        log(`>> ${command.kind} STOPPED [${((Date.now() - t0) / 1000).toFixed(1)}s] ${message}`)
        store.reload()
        return
      }
      errors.push(`${command.kind}: ${message}`)
      log(`>> ${command.kind} FAILED [${((Date.now() - t0) / 1000).toFixed(1)}s] ${message}`)
      store.reload()
    }
  }
  // Parallel exploration: the scripted heroes' beats sent at once, run by the host's worker against this save, with the
  // website's lane scheduler in place of the website. Each beat's time is its own, and the batch's is logged beside.
  const batch = async (jobs: HostJob[]) => {
    const t0 = Date.now()
    const before = storyLength()
    const queue = [...jobs]
    const running = new Map<string, { job: HostJob; at: number }>()
    const lane = (job: HostJob) => {
      const turn = store.current()
      const chars = turn.characters as (TurnRecord["characters"][number] & { rollRequired?: { target?: LaneTarget; attack?: { target?: string } } })[]
      return jobLane(job, {
        gathering: isFocusGathering(turn.focus, chars),
        rollTarget: (id) => {
          const rr = chars.find((c) => c.id === id)?.rollRequired
          return rr?.target ?? (rr?.attack?.target ? { id: rr.attack.target, kind: "npc" } : undefined)
        },
      })
    }
    const post: HostPost = async (_path, body) => {
      const b = body as { op: string; jobId: string; error?: string }
      if (b.op === "claim") {
        const turn = store.current()
        const now = Date.now()
        const { next } = selectNextJob(
          [...running.values()].map(({ job, at }) => ({ ...job, createdAt: at, startedAt: at })),
          queue.map((job) => ({ ...job, createdAt: now })),
          now,
          isParallelExploration(turn, store.state!.adventure.spotlight) ? { lane } : undefined
        )
        if (!next) return { job: null }
        const job = queue.splice(
          queue.findIndex((j) => j._id === next._id),
          1
        )[0]
        running.set(job._id, { job, at: now })
        log(`   [${((now - t0) / 1000).toFixed(1)}s] start ${job.kind} ${job.characterId}${job.target ? ` on ${job.target.id}` : ""}`)
        return { job }
      }
      if (b.op !== "finish") return { ok: true }
      const done = running.get(b.jobId)
      running.delete(b.jobId)
      if (done) {
        const ms = Date.now() - done.at
        calls.push({ kind: done.job.kind, ms, beats: 0, ...(b.error ? { error: b.error } : {}) })
        if (b.error) errors.push(`${done.job.kind} ${done.job.characterId}: ${b.error}`)
        log(`>> ${done.job.kind} ${done.job.characterId}${done.job.text ? `: ${done.job.text}` : ""}${done.job.result ? ` d20 ${done.job.result}` : ""} [${(ms / 1000).toFixed(1)}s]${b.error ? ` FAILED ${b.error}` : ""}`)
      }
      return { ok: true }
    }
    let stop = false
    await hostLoop({
      adventureId: store.state!.adventure._id,
      post,
      store,
      packs,
      llm: m.llm,
      emit: () => {},
      stopped: () => stop,
      wait: async () => void (stop = queue.length === 0 && running.size === 0),
      meter: storyMeter,
    })
    log(`>> parallel batch of ${jobs.length} [${((Date.now() - t0) / 1000).toFixed(1)}s, ${storyLength() - before} beats]`)
  }
  const print = () => {
    for (const t of store.state!.turns) {
      if (!shown.has(t._id)) log(`\n=== TURN ${t.order} ${t.encounterId}`)
      const from = shown.get(t._id) ?? 0
      for (const b of t.story.slice(from) as Record<string, unknown>[]) {
        const who = (b.actor ?? b.speaker ?? b.character ?? (b.by as { step?: string } | undefined)?.step ?? "") as string
        const extra =
          b.kind === "roll" ? ` ${b.check} ${b.natural}${b.modifier !== undefined ? `+${b.modifier}` : ""}=${b.total} vs ${b.dc} ${b.success ? "success" : "fail"}${(b.attack as { taken?: number } | undefined)?.taken ? `, ${(b.attack as { taken: number }).taken} damage` : ""}` : b.place ? ` @${b.place}` : ""
        log(`[${b.kind}${who ? `:${who}` : ""}] ${(b.text as string | undefined) ?? ""}${extra}`)
      }
      shown.set(t._id, t.story.length)
    }
  }
  let ended = "step limit"
  // Moves in a row the game refused and handed back, such as a spell with no slot left. The turn is still the hero's, so
  // a scripted hero says their fallback next, and the run stops when the game keeps refusing.
  let handedBack = 0
  // The turns of adventures the run went on from.
  const earlier: TurnRecord[] = []
  const worldFaults: string[] = []
  let finalStage = plan
  let seededFromOrder: number | undefined
  try {
    let party = plan.party ?? [plan.hero]
    let ai = new Set(plan.ai ?? [])
    const scripted = (id?: string) => !!id && party.includes(id) && !ai.has(id)
    const chain = chainOf(plan)
    const hitDiceTaken = new Set<string>()
    const banteredTurns = new Set<string>()
    let stage = plan
    let at = 0
    if (seedSaveOpt) {
      const seeded = readSave(seedSaveOpt)
      seeded.provider = provider
      if (modelName) seeded.model = modelName
      if (difficultyOpt) {
        seeded.difficulty = difficultyOpt
        seeded.adventure.difficulty = difficultyOpt
      }
      store.state = seeded
      store.save()
      const current = store.current()
      seededFromOrder = current.order ?? seeded.turns.length
      for (const t of seeded.turns) {
        if (t._id !== current._id) shown.set(t._id, t.story.length)
      }
      if (!partyOpt) {
        const pcs = current.characters.filter((c) => c.type === "pc")
        if (pcs.length) {
          party = pcs.map((c) => c.id)
          ai = new Set(pcs.filter((c) => (c as { controlledBy?: string }).controlledBy === "ai").map((c) => c.id))
        }
      }
      log(`--- Seeded from ${seedSaveOpt} at turn ${seededFromOrder} (${current.encounterId}); party=[${party.join(",")}] ai=[${[...ai].join(",")}] ---`)
    } else {
      const startPack = packs[plan.adventure]
      for (const id of party) {
        if (!startPack.artifacts.manifest.premadeCharacterIds.includes(id)) {
          const extra = startPack.artifacts.characterSheets.premadeCharacters[id]?.sheet
          if (extra) store.putHero({ ...extra, id } as never)
        }
      }
      await step({ kind: "start", provider, ...(modelName ? { model: modelName } : {}), ...(difficultyOpt ? { difficulty: difficultyOpt } : {}), adventure: plan.adventure, party: party.map((id) => ({ id, ai: ai.has(id) })), ...(plan.startAt && plan.dropIn ? { dropIn: { encounter: plan.startAt, ...plan.dropIn } } : {}) })
      if (plan.openingInitiativeRolls) {
        setOpeningInitiative(store.current(), plan.openingInitiativeRolls)
        store.save()
      }
    }
    if (plan.spotlight && store.state) {
      store.state.adventure.spotlight = plan.spotlight
      store.save()
    }
    // Each hero takes a step of their own each round, so a party has more steps to the end.
    for (let n = 0; n < chain.reduce((sum, p) => sum + (p.max ?? 45 * party.length), 0); n++) {
      print()
      const state = store.state!
      if (state.adventure.status === "completed") {
        if (at + 1 >= chain.length) {
          ended = "completed"
          break
        }
        // Check the finished chapter's world invariants before moving on to the next adventure.
        if (stage.expectWorld) worldFaults.push(...checkExpectWorld(state.adventure.worldState, stage.expectWorld, store.state!.turns, state.adventure.hazards))
        // The story goes on: the next adventure starts from this ending.
        stage = chain[++at]
        finalStage = stage
        earlier.push(...store.state!.turns)
        log(`\n##### going on to ${stage.adventure}`)
        await step({ kind: "start", provider, ...(modelName ? { model: modelName } : {}), ...(difficultyOpt ? { difficulty: difficultyOpt } : {}), adventure: stage.adventure, party: party.map((id) => ({ id, ai: ai.has(id) })), replace: true, continues: true })
        continue
      }
      const turn = store.current()
      if (stage.until && turn.encounterId === stage.until) {
        ended = `reached ${stage.until}`
        break
      }
      const me = turn.characters.find((c) => c.id === plan.hero) as (TurnRecord["characters"][number] & { healthPercent?: number; levelDue?: number }) | undefined
      if (hero.at(-1)?.turn !== turn.order) hero.push({ turn: turn.order ?? 0, encounter: turn.encounterId, health: me?.healthPercent, levelDue: me?.levelDue })
      if (plan.party) log(`   (${party.map((id) => `${id} ${(turn.characters.find((c) => c.id === id) as { healthPercent?: number } | undefined)?.healthPercent ?? "?"}%`).join(", ")})`)
      else log(`   (hero ${me?.healthPercent ?? "?"}% health${me?.levelDue ? `, level ${me.levelDue} owed` : ""})`)
      // Whose turn it is as the game judges it: in Open Spotlight a pending hero goes before an NPC of higher initiative.
      // Open Spotlight lets each hero take a beat in any order, and NPCs answer each one first. Three people at the
      // table send in no fixed order, so the scripted hero who has spoken least in this encounter sends: always the
      // first left Lyra and Thalbern silent while Poppen took every beat.
      const first = spotlightActor(turn, state.adventure.spotlight)
      const waiting = isOpenSpotlight(turn, state.adventure.spotlight) && first && isHumanPc(first) && !first.rollRequired ? pendingHumanPcs(turn).filter((c) => scripted(c.id)) : []
      const spoke = (id: string) => said[`${turn.encounterId}:${id}`] ?? 0
      const actor = waiting.length > 1 ? waiting.reduce((a, b) => (spoke(b.id) < spoke(a.id) ? b : a)) : first
      // A scripted hero takes the Hit Point Dice a Short Rest offers them once, with no count, so the engine spends as
      // many as it would and they do not end the rest hurt with dice in hand.
      const rester = party.find((id) => scripted(id) && !hitDiceTaken.has(`${turn._id}:${id}`) && hitDiceOffered(turn as Parameters<typeof hitDiceOffered>[0], id))
      if (rester) {
        hitDiceTaken.add(`${turn._id}:${rester}`)
        await step({ kind: "hitDice", turnId: turn._id, characterId: rester })
        continue
      }
      // Adaptive persona runs (or explicit --auto-level) take owed milestone levels out of combat so the hero does not
      // stay Level 1 while AI companions auto-level through multi-act adventures.
      const shouldAutoLevel = (Boolean(persona) || argv.includes("--auto-level")) && !argv.includes("--no-auto-level")
      const leveller =
        shouldAutoLevel && !inFight(turn as Parameters<typeof inFight>[0])
          ? turn.characters.find((c) => scripted(c.id) && levelOwed(c as Parameters<typeof levelOwed>[0]) && c.sheet)
          : undefined
      if (leveller?.sheet) {
        await step({ kind: "level", turnId: turn._id, characterId: leveller.id, choices: autoChoices(leveller.sheet) })
        continue
      }
      // Parallel exploration: every scripted hero ready to act or roll sends at once, as players at a hosted table do.
      if (parallel && isParallelExploration(turn, state.adventure.spotlight) && !turn.reaction) {
        const ready = turn.characters.filter((c) => scripted(c.id) && isHumanPc(c) && (slotOf(c).phase === "awaiting_roll" || slotOf(c).phase === "pending"))
        if (ready.length >= 2) {
          const userId = (c: (typeof ready)[number]) => (c as { userId?: string }).userId ?? "local-player"
          const jobs: HostJob[] = []
          for (let i = 0; i < ready.length; i++) {
            const c = ready[i]
            const command = slotOf(c).phase === "awaiting_roll" ? rollFor(stage, c, turn) : await replyFor(stage, c, turn)
            jobs.push({ _id: `${turn._id}:${n}:${i}`, adventureId: state.adventure._id, userId: userId(c), ...command })
          }
          await batch(jobs)
          if (errors.length >= 3) {
            ended = "stopped on errors"
            break
          }
          continue
        }
      }
      let command: GameCommand
      if (!banteredTurns.has(turn._id) && planPartyBanter({ turn, worldState: state.adventure.worldState })) {
        banteredTurns.add(turn._id)
        command = { kind: "banter", turnId: turn._id }
      } else if (actor && scripted(actor.id) && actor.rollRequired && actor.rollResult === undefined) command = rollFor(stage, actor, turn)
      else if (actor && scripted(actor.id) && !actor.hasReplied) command = await replyFor(stage, actor, turn)
      else if (turn.reaction && turn.reaction.answer === undefined) command = { kind: "react", turnId: turn._id, characterId: turn.reaction.offer.to, take: false }
      else command = { kind: "continue", turnId: turn._id }
      await step(command)
      if (ended === "budget cap reached") break
      if (command.kind === "reply") {
        const told = store.current().story.at(-1)
        const refused = told?.kind === "feature" && told.private && told.by?.step === "reply" && !store.current().characters.find((c) => c.id === command.characterId)?.hasReplied
        handedBack = refused ? handedBack + 1 : 0
        if (handedBack >= 5) {
          ended = "stopped on refused moves"
          break
        }
      }
      if (errors.length >= 3) {
        ended = "stopped on errors"
        break
      }
    }
    if (ended === "step limit" && stage.until && store.state && store.current().encounterId === stage.until) {
      ended = `reached ${stage.until}`
    }
    print()
  } finally {
    m.close()
    playerModel?.close()
    store.close()
    await flushSessionCleanup()
    rmSync(scratch, { recursive: true, force: true })
    if (playerScratch) rmSync(playerScratch, { recursive: true, force: true })
  }
  // What a hero says next in this encounter: adaptive persona decision when --persona is set, else scripted line/click.
  async function replyFor(stage: Plan, actor: TurnRecord["characters"][number], turn: TurnRecord): Promise<Extract<GameCommand, { kind: "reply" }>> {
    const swim = !persona && stage.inWater && lineInWater(stage.inWater, actor, await floorAt(turn))
    if (swim) return { kind: "reply", turnId: turn._id, characterId: actor.id, text: swim }
    const k = `${turn.encounterId}:${actor.id}`
    const i = said[k] ?? 0
    said[k] = i + 1
    if (persona && playerModel) {
      encounterRounds[turn.encounterId] = (encounterRounds[turn.encounterId] ?? 0) + 1
      const pack = packs[stage.adventure]
      const { decision, text, target } = await decidePlaytesterTurn(playerModel.llm, {
        persona,
        hero: actor,
        turn,
        recentTurns: store.state?.turns ?? [turn],
        roundsInEncounter: encounterRounds[turn.encounterId],
        recentReplies,
        premise: pack?.artifacts.manifest.premise,
        adventureSummary: store.state?.adventure.adventureSummaryMarkdown,
        worldState: store.state?.adventure.worldState,
      })
      recentReplies.push(text)
      log(`   persona[${persona.id}] (${decision.intent}): ${text}`)
      const spot = target?.kind === "hotspot" ? turn.hotspots?.find((h) => h.id === target.id) : undefined
      const npc = target?.kind === "npc" ? turn.characters.find((c) => c.id === target.id) : undefined
      const resolvedTarget = spot ? { id: spot.id, kind: spot.kind, label: spot.label } : npc ? { id: npc.id, kind: "npc" as const, label: npc.name } : undefined
      return { kind: "reply", turnId: turn._id, characterId: actor.id, text, ...(resolvedTarget ? { target: resolvedTarget } : {}) }
    }
    const own = stage.lines[turn.encounterId]
    const fallback = typeof stage.fallback === "string" ? stage.fallback : (stage.fallback[actor.id] ?? "")
    const lines = (Array.isArray(own) ? (actor.id === plan.hero ? own : undefined) : own?.[actor.id]) ?? [fallback]
    const scriptedLine = handedBack && fallback ? fallback : lines[Math.min(i, lines.length - 1)]
    // Once a hero has said all they came to say, they click the way the others have chosen, as a player would.
    const offer = i >= lines.length ? offersIn(store.state, packs)[actor.id] : undefined
    if (offer) {
      const { answer, text, way } = offer.options[0]
      log(`   pick ${offer.question}=${answer} (${way})`)
      return { kind: "reply", turnId: turn._id, characterId: actor.id, text, pick: { question: offer.question, answer } }
    }
    const line = typeof scriptedLine !== "string" && "foes" in scriptedLine ? lineForFoe(scriptedLine, turn.characters) : scriptedLine
    if (typeof line === "string") return { kind: "reply", turnId: turn._id, characterId: actor.id, text: line }
    const spot = (turn as { hotspots?: { id: string; kind: "prop" | "exit" | "place"; label: string; prompt: string }[] }).hotspots?.find((h) => h.id === line.click)
    const npc = spot ? undefined : turn.characters.find((c) => c.type === "npc" && c.name === line.click)
    const target = spot ? { id: spot.id, kind: spot.kind, label: spot.label } : npc ? { id: npc.id, kind: "npc" as const, label: npc.name } : undefined
    if (!target) {
      errors.push(`click on "${line.click}": no such live hotspot or NPC in ${turn.encounterId}`)
      log(`!! click on "${line.click}": no such live hotspot or NPC`)
    } else log(`   click ${target.kind} ${target.id} (${target.label})`)
    const text = line.say ?? spot?.prompt ?? (npc ? `Speak with ${npc.name}` : line.click)
    return { kind: "reply", turnId: turn._id, characterId: actor.id, text, ...(target ? { target } : {}) }
  }
  // A hero's roll: persona dice policy when --persona is set, else the plan's next d20s.
  function rollFor(stage: Plan, actor: TurnRecord["characters"][number], turn: TurnRecord): Extract<GameCommand, { kind: "roll" }> {
    const rr = actor.rollRequired!
    log(`   roll asked of ${actor.id}: ${rr.rollType} DC ${rr.difficulty} ${rr.modifier >= 0 ? "+" : ""}${rr.modifier}${rr.mode && rr.mode !== "normal" ? ` ${rr.mode}${rr.reasons?.length ? ` (${rr.reasons.join(", ")})` : ""}` : ""}`)
    const next = () => (persona ? pickPlaytestRoll(diceMode, persona, rolled++) : stage.rolls[rolled++ % stage.rolls.length])
    const two = rr.mode === "advantage" || rr.mode === "disadvantage"
    return { kind: "roll", turnId: turn._id, characterId: actor.id, result: next(), ...(two ? { second: next() } : {}) }
  }

  const allTurns = [...earlier, ...(store.state?.turns ?? [])]
  const turns = seededFromOrder !== undefined ? allTurns.filter((t) => (t.order ?? 0) >= seededFromOrder!) : allTurns
  const path: Summary["path"] = []
  for (const t of turns) {
    if (path.at(-1)?.encounter === t.encounterId) path.at(-1)!.rounds++
    else path.push({ encounter: t.encounterId, rounds: 1 })
  }
  const last = turns.at(-1)?.characters.find((c) => c.id === plan.hero) as { healthPercent?: number; levelDue?: number } | undefined
  if (last) hero.push({ turn: turns.at(-1)?.order ?? 0, encounter: `${turns.at(-1)?.encounterId} (end)`, health: last.healthPercent, levelDue: last.levelDue })
  const partyEnd = plan.party ? Object.fromEntries(plan.party.map((id) => [id, (turns.at(-1)?.characters.find((c) => c.id === id) as { healthPercent?: number } | undefined)?.healthPercent])) : undefined
  const byKind: Summary["calls"] = {}
  for (const c of calls) {
    if (c.kind === "start") continue
    const k = (byKind[c.kind] ??= { n: 0, avgMs: 0, maxMs: 0 })
    k.avgMs = Math.round((k.avgMs * k.n + c.ms) / (k.n + 1))
    k.n++
    k.maxMs = Math.max(k.maxMs, c.ms)
  }
  if (finalStage.expectWorld) worldFaults.push(...checkExpectWorld(store.state?.adventure.worldState, finalStage.expectWorld, store.state?.turns, store.state?.adventure.hazards))
  const deadNpcViolations = deadNpcViolationsOf(turns)
  const deadContinues = calls.flatMap((c) => c.location && !c.error && c.beats === 0 && !c.offer && c.roundEnded ? [c.location] : [])
  const finalPack = packs[finalStage.adventure]
  let judgedRounds: Judged[] | undefined
  if (runJudge && ended !== "budget cap reached" && store.state && finalPack) {
    const pinned = pinnedJudge()
    const judge = {
      provider: judgeProvider ?? pinned.provider,
      model: judgeModel ?? (judgeProvider ? undefined : pinned.model),
      effort: judgeEffort ?? (judgeProvider ? undefined : pinned.effort),
    }
    const roundsToJudge = seededFromOrder !== undefined ? roundsOf(store.state).filter((r) => r.order >= seededFromOrder!) : roundsOf(store.state)
    judgedRounds = await judgeRounds(finalPack.artifacts, roundsToJudge, 3, undefined, judge.provider, judge.model, judge.effort)
  }
  if (finalPack) {
    const report = buildPlaytestReport({
      runId: `${name}-${Date.now()}`,
      adventureId: finalStage.adventure,
      artifacts: finalPack.artifacts,
      turns,
      worldState: store.state?.adventure.worldState,
      personaId: persona?.id ?? "scripted",
      ended,
      cleanStats: { pcLineHijacks: cleanStats.pcLineHijacks, stageDrops: cleanStats.stageDrops, drops: cleanStats.stageDropDetails },
      deadContinues,
      misplaced: placed,
      plannedLimit: maxOpt !== undefined,
      errors,
      judged: judgedRounds?.map((j) => ("verdict" in j ? { order: j.order, encounterId: j.encounterId, verdict: j.verdict } : { order: j.order, encounterId: j.encounterId, error: j.error })),
    })
    writeFileSync(join(dir, "report.json"), `${JSON.stringify(report, null, 2)}\n`)
  }
  const adjudication = adjudicatePlaytest(turns, {
    worldFaults,
    pcLineHijacks: cleanStats.pcLineHijacks,
    stageDrops: cleanStats.stageDrops,
  })
  const coherence = coherenceMetricsOf(turns)
  const spellsCast = [
    ...new Set(
      turns.flatMap((t) =>
        (t.story as { kind: string; spell?: string }[])
          .filter((b) => b.kind === "feature" && typeof b.spell === "string" && b.spell.length > 0)
          .map((b) => b.spell!)
      )
    ),
  ]
  const advState = store.state?.adventure
  const systems: NonNullable<Summary["systems"]> = {
    clockSeconds: advState?.clock?.seconds ?? 0,
    worldObjects: advState?.worldObjects?.objects.length ?? 0,
    splitPartyActive: Boolean(advState?.splitParty && new Set(Object.values(advState.splitParty.heroEncounters ?? {})).size > 1),
    companions: Object.keys(advState?.worldState?.companions ?? {}).length,
    approvals: Object.keys(advState?.worldState?.approval ?? {}).length,
    spellsCast,
  }
  return {
    plan: name,
    ended,
    path,
    calls: byKind,
    deadContinues: deadContinues.length,
    hero,
    party: partyEnd,
    repeats: repeatsOf(turns),
    misplaced: placed,
    rulings: turns.flatMap((t) =>
      (t.story as { kind: string; name?: string; text?: string; character?: string; by?: { step?: string } }[])
        .filter((b) => b.kind === "feature" && b.by?.step === "reply" && b.name && !/ casts | uses /.test(b.text ?? ""))
        .map((b) => ({ turn: t.order ?? 0, who: b.character ?? "", name: b.name ?? "", text: (b.text ?? "").slice(0, 140) }))
    ),
    pcLineHijacks: cleanStats.pcLineHijacks,
    stageDrops: cleanStats.stageDrops,
    ...(cleanStats.stageDropDetails.length ? { stageDropDetails: cleanStats.stageDropDetails } : {}),
    deadNpcViolations,
    worldFaults,
    errors,
    minutes: Math.round((Date.now() - started) / 6000) / 10,
    replyMs: calls.filter((c) => c.kind === "reply").map((c) => c.ms),
    taskMs: calls.filter((c) => c.kind !== "start").map((c) => c.ms),
    adjudication,
    coherence,
    systems,
    stamp: await stamp({ provider, model: modelName, effort, suite }, metering.report()),
    metered: metering.report(),
  }
}

function resolveAdhocPlan(adventureId: string): { plan: Plan; packs: Packs } {
  const pack = loadPack(adventureId)
  const packs: Packs = { [adventureId]: pack }
  const info = adventureList(packs)[0]
  const defaultParty = info?.party?.length ? info.party : pack.artifacts.manifest.premadeCharacterIds
  const party = partyOpt?.length ? partyOpt : defaultParty
  const hero = heroOpt ?? party[0]
  if (!hero) throw new Error(`Adventure "${adventureId}" has no premade hero; pass --hero <id>.`)
  const ai = aiOpt ?? party.filter((id) => id !== hero)
  return {
    packs,
    plan: {
      adventure: adventureId,
      hero,
      ...(party.length > 1 ? { party, ai } : {}),
      rolls: persona?.defaultRolls ?? [12, 14, 9, 15, 11],
      lines: {},
      fallback: `${hero} observes the scene and acts carefully.`,
      max: maxOpt ?? 30,
      ...(untilOpt ? { until: untilOpt } : {}),
    },
  }
}

// One plan in this process, writing its summary. Each plan runs in a process of its own, since the GM trace's file is
// read from the environment on every call.
async function single(name: string, out: string) {
  let plan: Plan
  let packs: Packs
  if (adventureOpt && !plans[name]) {
    const adhoc = resolveAdhocPlan(adventureOpt)
    plan = adhoc.plan
    packs = adhoc.packs
  } else {
    plan = {
      ...plans[name],
      ...(maxOpt ? { max: maxOpt } : {}),
      ...(untilOpt ? { until: untilOpt } : {}),
      ...(partyOpt?.length ? { party: partyOpt } : {}),
      ...(aiOpt ? { ai: aiOpt } : {}),
    }
    packs = Object.fromEntries(chainOf(plan).map((p) => {
      const pack = loadPack(p.adventure)
      if (!p.startAt) return [p.adventure, pack]
      const { artifacts } = pack
      if (!artifacts.encounters[p.startAt]) throw new Error(`Unknown starting encounter ${p.startAt}`)
      return [p.adventure, { ...pack, artifacts: { ...artifacts, manifest: { ...artifacts.manifest, startEncounterId: p.startAt } } }]
    })) as Packs
  }
  if (unjudged) for (const pack of Object.values(packs)) for (const encounter of Object.values(pack.artifacts.encounters)) delete encounter.judge
  const summary = await run(name, plan, packs, join(out, name)).catch(
    (error) => ({ plan: name, ended: `crashed: ${error instanceof Error ? error.message : error}` }) as Summary
  )
  mkdirSync(join(out, name), { recursive: true })
  writeFileSync(join(out, name, "summary.json"), JSON.stringify({ ...summary, seed, status: runStatus(summary) }, null, 2))
}

function print(s: Summary) {
  console.log(`\n# ${s.plan}: ${s.ended}${s.minutes ? ` in ${s.minutes} min` : ""}`)
  if (!s.path) return
  console.log(`path: ${s.path.map((p) => `${p.encounter}×${p.rounds}`).join(" > ")}`)
  console.log(`calls: ${Object.entries(s.calls).map(([k, v]) => `${k} ${v.n}× avg ${(v.avgMs / 1000).toFixed(1)}s max ${(v.maxMs / 1000).toFixed(1)}s`).join(", ")}; ${s.deadContinues} continues added nothing`)
  if (s.pcLineHijacks || s.stageDrops) console.log(`clean: ${s.pcLineHijacks} PC line hijacks, ${s.stageDrops} stage drops`)
  const end = s.hero.at(-1)
  console.log(`hero at the end: ${end?.health ?? "?"}% health${end?.levelDue ? `, level ${end.levelDue} owed` : ""}`)
  if (s.party) console.log(`party at the end: ${Object.entries(s.party).map(([id, h]) => `${id} ${h ?? "?"}%`).join(", ")}`)
  if (s.adjudication) {
    const a = s.adjudication
    console.log(`adjudication: ${a.passed ? "PASS" : "FAIL"} (${a.rulingFaultCount} ruling faults across ${a.checkedTurns} turns, ${a.checkedRolls} rolls, ${a.checkedEncounters} encounters)`)
    for (const f of a.rulingFaults) console.log(`  FAULT [${f.kind}] turn ${f.turn} (${f.encounterId}): ${f.detail}`)
  }
  if (s.coherence) {
    const co = s.coherence
    console.log(
      `coherence: rollNpc=${co.rollNpcLines} lines / ${co.rollNpcActions} acts (${co.rollOutcomes} rolls), roll+turn overlap=${co.sameNpcRollAndTurn}, 3+-call NPC turns=${co.npcMultiCallTurns}, silent NPC turns=${co.silentNpcTurns}/${co.npcTurnsTotal}, unaddressed lines=${co.unaddressedMultiPartyLines}`
    )
  }
  if (s.systems) {
    const sy = s.systems
    console.log(`systems: clock=${sy.clockSeconds}s, worldObjects=${sy.worldObjects}, splitParty=${sy.splitPartyActive}, companions=${sy.companions}, approvals=${sy.approvals}, spells=[${sy.spellsCast.join(", ")}]`)
  }
  for (const r of s.repeats) console.log(`REPEAT ${r.speaker} in turns ${r.turns.join(" and ")}: "${r.text}"`)
  for (const m of s.misplaced ?? []) console.log(`MISPLACED turn ${m.turn} ${m.encounterId}: ${m.line}`)
  for (const r of s.rulings ?? []) console.log(`RULING turn ${r.turn} ${r.who} ${r.name}: ${r.text}`)
  for (const v of s.deadNpcViolations ?? []) console.log(`DEAD_NPC turn ${v.turn} ${v.detail}`)
  for (const f of s.worldFaults ?? []) console.log(`WORLD ${f}`)
  for (const e of s.errors) console.log(`ERROR ${e}`)
}

async function main() {
  const targets = names.length ? names : adventureOpt && persona ? [`${adventureOpt}-${persona.id}`] : []
  const validTargets = targets.length > 0 && targets.every((n) => Boolean(plans[n]) || Boolean(adventureOpt && persona))
  if (!validTargets) {
    throw new Error(
      `Usage: playtest <${Object.keys(plans).join("|")}> [...] [--persona <${PLAYTEST_PERSONA_IDS.join("|")}>] [--jobs 2] [--out dir] [--plans file] [--judge]\n   or: playtest --adventure <id> --persona <${PLAYTEST_PERSONA_IDS.join("|")}> [--hero id] [--max 30] [--dice persona|random|low|high] [--judge]`
    )
  }
  const out = opt("--out") ? resolve(opt("--out")!) : mkdtempSync(join(tmpdir(), "d20-playtest-"))
  if (argv.includes("--single")) return single(targets[0], out)
  const jobs = Math.max(1, Math.min(4, Number(opt("--jobs") ?? 2)))
  const costs = planCosts(targets)
  const known = targets.filter((name) => costs.get(name))
  const sum = (key: "calls" | "fresh" | "cached") => known.reduce((total, name) => total + costs.get(name)![key], 0)
  await usageGate(
    `playtest: ${targets.length} playthrough${targets.length === 1 ? "" : "s"}${persona ? ` (${persona.id} persona)` : ""}${runJudge ? " + scene judge" : ""}`,
    known.length ? { calls: sum("calls"), fresh: sum("fresh"), cached: sum("cached") } : undefined,
    targets.filter((name) => !costs.get(name))
  )
  console.log(`playtest: ${targets.join(", ")} into ${out}`)
  const queue = [...targets]
  const extra = [
    ...(opt("--plans") ? ["--plans", resolve(opt("--plans")!)] : []),
    ...(opt("--suite") ? ["--suite", suite] : []),
    ...(opt("--provider") ? ["--provider", provider] : []),
    ...(parallel ? ["--parallel"] : []),
    ...(unjudged ? ["--unjudged"] : []),
    ...(modelName ? ["--model", modelName] : []),
    ...(effort ? ["--effort", effort] : []),
    ...(personaOpt ? ["--persona", personaOpt] : []),
    ...(adventureOpt ? ["--adventure", adventureOpt] : []),
    ...(heroOpt ? ["--hero", heroOpt] : []),
    ...(maxOpt ? ["--max", String(maxOpt)] : []),
    ...(untilOpt ? ["--until", untilOpt] : []),
    ...(seed ? ["--seed", seed] : []),
    ...(seedSaveOpt ? ["--seed-save", seedSaveOpt] : []),
    ...(partyOpt?.length ? ["--party", partyOpt.join(",")] : []),
    ...(aiOpt ? ["--ai", aiOpt.join(",")] : []),
    ...(goalOpt ? ["--goal", goalOpt] : []),
    ...(difficultyOpt ? ["--difficulty", difficultyOpt] : []),
    ...(opt("--dice") ? ["--dice", diceMode] : []),
    ...(runJudge ? ["--judge"] : []),
    ...(judgeProvider ? ["--judge-provider", judgeProvider] : []),
    ...(judgeModel ? ["--judge-model", judgeModel] : []),
    ...(judgeEffort ? ["--judge-effort", judgeEffort] : []),
    ...(argv.includes("--auto-level") ? ["--auto-level"] : []),
    ...(argv.includes("--no-auto-level") ? ["--no-auto-level"] : []),
  ]
  await Promise.all(
    Array.from({ length: jobs }, async () => {
      for (let name = queue.shift(); name; name = queue.shift()) {
        console.log(`playtest: ${name} started`)
        // The engine's own logging, every prompt and decision, goes to engine.log beside the transcript.
        mkdirSync(join(out, name), { recursive: true })
        const engine = createWriteStream(join(out, name, "engine.log"))
        const child = spawn(process.execPath, [...process.execArgv, process.argv[1], name, "--single", "--out", out, ...extra], { stdio: ["ignore", "pipe", "pipe"] })
        child.stdout.pipe(engine)
        child.stderr.pipe(engine)
        await new Promise((done) => child.on("exit", done))
        console.log(`playtest: ${name} finished`)
      }
    })
  )
  for (const name of targets) {
    const file = join(out, name, "summary.json")
    if (existsSync(file)) print(JSON.parse(readFileSync(file, "utf8")))
    else console.log(`\n# ${name}: no summary`)
  }
  console.log(`\nlogs: ${out}/<plan>/log.txt`)
  console.log(`reports: ${out}/<plan>/report.json`)
}

void main().catch((error) => {
  console.error(error)
  process.exit(1)
})
