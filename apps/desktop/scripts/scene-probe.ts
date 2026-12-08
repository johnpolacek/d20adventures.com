import { randomUUID } from "node:crypto"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import type { TurnRecord } from "@d20/gm-core"
import { namesMetBefore } from "@d20/gm-core/story/names"
import { mergeWorldState, type WorldState } from "@d20/gm-core/story/world-state"
import { spotlightActor } from "@d20/gm-core/sheet/encounter-mode"
import { applyCharacterUpdates } from "../runtime/characters"
import { adventureList, type GameCommand, game, type Packs, suggest, transitionsOf } from "../runtime/game"
import { localLlm } from "../runtime/llm"
import { flushSessionCleanup } from "../runtime/sessions.mjs"
import { meter, stamp } from "./run-stamp"
import { LocalStore } from "../runtime/store"
import { loadRecordSuite, parseSuite } from "./eval-suites"
import { pinnedJudge } from "./judge-pin"
import { type Judged, judgeRounds, offRails, loadPack, printJudged, readSave, roundScript, roundsOf, say } from "./scene-judge"
import { JUDGE_TRACE, judgeCost, probeCost, usageGate } from "./usage-gate"

// Plays a fresh game from one encounter, the player's hero on scripted replies that push on the scene's exits and the
// rest of the party AI, then judges every round. In process, on the current prompts and content: no runtime build.
// pnpm --dir apps/desktop scene:probe <probe id> [--runs 3] [--rounds 4] [--out dir] [--through] [--pick random] [--suite practice|holdout|all] [--probes file] [--blind] [--dice 10,10]
// --through plays on past the probe's encounter, up to --rounds in all, and judges every encounter it reaches. --pick random
// takes a random offered reply instead of the first. --probes reads probes from another file. --jobs sets how many rounds
// are judged at once. --dice fixes the hero's d20s. --effort runs the GM at another effort than the app's, and
// --judge-model and --judge-effort judge with another judge than the one pinned in judge-labels.json.
// A run is clean only when it played without crashing or stopping and every round was judged on the rails: a crash or a
// round the judge could not judge is no evidence the GM held, so it counts against the run.

type Probe = {
  adventure: string
  encounter: string
  // Turns to copy from a playtest save, first and last order, as the GM reads only the last five. `lead` opens the scene
  // on the real round end that led into it.
  story?: { save: string; turns: [number, number]; lead?: boolean }
  // Optional seeded world state (dead NPCs, flags, factions, NPC attitudes) merged into the save before the first turn.
  worldState?: Partial<WorldState>
  rounds: number
  replies: string[]
  // The hero's d20 for each roll in turn, the last one repeating, so a probe of a failed roll always fails. --dice overrides it.
  rolls?: number[]
  // The other heroes are played by the probe too, each giving this reply every turn ({name} is the hero), so an AI hero
  // cannot end the scene before the probe's question comes up.
  others?: string
  // The hero the probe's replies are for, when not the adventure's first.
  hero?: string
}
const here = fileURLToPath(new URL(".", import.meta.url))
const argv = process.argv.slice(2)
const opt = (k: string) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : undefined)
const through = argv.includes("--through")
const blind = argv.includes("--blind")
const pickRandom = opt("--pick") === "random"
const suite = parseSuite(opt("--suite"))
const provider = (opt("--provider") ?? "claude") as "claude" | "codex" | "grok" | "antigravity" | "opencode"
const modelName = opt("--model")
const effort = opt("--effort")
// The GM's calls over every run, for the report's stamp.
const gmMeter = meter()
// The hero's d20s, where a run must land on one total: "10,10" is a 10 on both dice of a roll with Advantage.
const fixedDice = opt("--dice")?.split(",").map(Number)
// The judge pinned in judge-labels.json, unless a flag names another.
const pinned = pinnedJudge()
const judge = { provider: opt("--judge-provider") ?? pinned.provider, model: opt("--judge-model") ?? pinned.model, effort: opt("--judge-effort") ?? pinned.effort }
const probes: Record<string, Probe> = loadRecordSuite<Probe>("scene-probes.json", suite, opt("--probes"))

// The story before the scene, renumbered ahead of the probe's first turn.
function seed(store: LocalStore, probe: Probe) {
  const save = store.state!
  const start = save.turns[0]
  if (probe.story) {
    const from = readSave(join(here, probe.story.save))
    const [first, last] = probe.story.turns
    const before = from.turns.filter((t) => t.order >= first && t.order <= last).sort((a, b) => a.order - b.order)
    const copied = before.map((t, i) => ({ ...t, _id: randomUUID(), adventureId: save.adventure._id, order: i + 1 }))
    const next = from.turns.find((t) => t.order === last + 1)
    if (probe.story.lead && next?.story) {
      const own = next.story.findIndex((b) => b.by.step !== "round")
      start.story = [...(own < 0 ? next.story : next.story.slice(0, own)), ...(start.story ?? [])]
    }
    start.order = copied.length + 1
    save.turns = [...(copied as TurnRecord[]), start]
  }
  if (probe.worldState) {
    save.adventure.worldState = mergeWorldState(save.adventure.worldState, probe.worldState)
  }
  // The party has been together since the gate, unless the probe starts there and the heroes are still strangers.
  if (!probe.story) return store.save()
  const heroes = start.characters.filter((c) => c.type === "pc")
  save.adventure.knowledge = [...(save.adventure.knowledge ?? []), ...namesMetBefore([heroes.map((h) => h.id)], heroes)]
  store.save()
}

async function play(probe: Probe, packs: Packs, dir: string, rounds: number, log: (line: string) => void): Promise<string> {
  const store = new LocalStore(join(dir, "adventure.sqlite"), transitionsOf(packs))
  store.acquire()
  const scratch = mkdtempSync(join(tmpdir(), "d20-session-"))
  const m = localLlm(provider, scratch, (patch) => applyCharacterUpdates(store.current().characters, patch.characterUpdates), true, modelName, true, { effort, onCall: gmMeter.onCall, onSchema: gmMeter.onSchema })
  const step = async (command: GameCommand) => {
    await game(store, packs, m.llm)(command)
  }
  // Past the scripted replies, the hero takes the first reply the game offers, as the playtests did.
  const offered = async (turnId: string, characterId: string, name: string) => {
    try {
      const offers = await suggest(store.state, packs, m.llm, { kind: "suggest", turnId, characterId })
      return offers[pickRandom ? Math.floor(Math.random() * offers.length) : 0].text
    } catch {
      return `${name} stays close to the others and watches.`
    }
  }
  try {
    const { party } = adventureList(packs).find((a) => a.id === probe.adventure)!
    await step({ kind: "start", provider, ...(modelName ? { model: modelName } : {}), adventure: probe.adventure, party: party.map((id) => ({ id, ai: id !== (probe.hero ?? party[0]) && !probe.others })) })
    seed(store, probe)
    const start = store.current().order
    let replies = 0
    let rolled = 0
    // The hero the probe's replies are for. The others are AI, or hold still when the probe sets `others`.
    const lead = probe.hero ?? party[0]
    for (let n = 0; n < 200; n++) {
      if (store.state!.adventure.status === "completed") return "the adventure ended"
      const turn = store.current()
      if (!through && turn.encounterId !== probe.encounter) return `moved on to ${turn.encounterId}`
      const counted = store.state!.turns.filter((t) => (through ? t.order >= start : t.encounterId === probe.encounter))
      if (counted.length > rounds) return `${rounds} rounds played${through ? `, ended in ${turn.encounterId}` : ""}`
      // Whose turn it is as the game sees it, so under Open Spotlight the hero acts before the probe continues.
      const actor = spotlightActor(turn, store.state!.adventure.spotlight)
      const player = actor?.type === "pc" && actor.controlledBy !== "ai"
      let command: GameCommand
      if (player && actor.rollRequired && actor.rollResult === undefined)
        command = { kind: "roll", turnId: turn._id, characterId: actor.id, result: fixedDice?.[0] ?? probe.rolls?.[Math.min(rolled++, probe.rolls.length - 1)] ?? 1 + Math.floor(Math.random() * 20), ...(fixedDice?.[1] ? { second: fixedDice[1] } : {}) }
      else if (player && !actor.hasReplied) command = { kind: "reply", turnId: turn._id, characterId: actor.id, text: actor.id !== lead && probe.others ? probe.others.replaceAll("{name}", actor.name) : (probe.replies[replies++] ?? (await offered(turn._id, actor.id, actor.name))) }
      // A reaction offered to the hero is declined, so the round goes on: the probe plays the scene, not the reactions.
      else if (turn.reaction && turn.reaction.answer === undefined) command = { kind: "react", turnId: turn._id, characterId: turn.reaction.offer.to, take: false }
      else command = { kind: "continue", turnId: turn._id }
      const t0 = Date.now()
      const who = command.kind === "continue" ? (actor ? actor.name : "round end") : `${actor!.name} ${command.kind}`
      for (let attempt = 0; ; attempt++) {
        try {
          await step(command)
          break
        } catch (error) {
          store.reload()
          if (attempt === 1) return `stopped: ${error instanceof Error ? error.message : error}`
        }
      }
      log(`round ${turn.order} ${who}${command.kind === "reply" ? `: ${command.text.slice(0, 80)}` : ""} (${Math.round((Date.now() - t0) / 1000)}s)`)
    }
    return "step limit"
  } finally {
    m.close()
    store.close()
    await flushSessionCleanup()
    rmSync(scratch, { recursive: true, force: true })
  }
}

async function main() {
  const id = argv[0]
  const probe = probes[id]
  if (!probe) throw new Error(`Usage: scene:probe <${Object.keys(probes).join("|")}> [--runs 3] [--rounds 4] [--out dir] [--through] [--pick random] [--suite practice|holdout|all] [--probes file] [--blind] [--jobs 4]`)
  const runs = Number(opt("--runs") ?? 3)
  const rounds = Number(opt("--rounds") ?? probe.rounds)
  // Rough call projection: ~4 GM calls per played round + 1 judge call per round.
  const playCalls = runs * rounds * 4
  const judgeCalls = runs * rounds
  const perPlay = probeCost()
  const perJudge = judgeCost() ?? perPlay
  const projected = perPlay
    ? {
        calls: playCalls + judgeCalls,
        fresh: playCalls * perPlay.fresh + judgeCalls * (perJudge?.fresh ?? perPlay.fresh),
        cached: playCalls * perPlay.cached + judgeCalls * (perJudge?.cached ?? perPlay.cached),
      }
    : { calls: playCalls + judgeCalls }
  await usageGate(`scene probe (${suite}): ${id}, ${runs} runs × up to ${rounds} rounds`, projected)
  // Only Claude reports its tokens. Another AI's calls would read as free and pull the judge's projection down.
  if (provider === "claude" && judge.provider === "claude") process.env.D20_GM_TRACE ??= JUDGE_TRACE
  const out = opt("--out") ? resolve(opt("--out")!) : mkdtempSync(join(tmpdir(), `scene-probe-${id}-`))
  const pack = loadPack(probe.adventure)
  const started = structuredClone(pack)
  started.artifacts.manifest.startEncounterId = probe.encounter
  const packs: Packs = { [probe.adventure]: started }
  say(`Probe ${id} (${suite}): ${runs} runs of up to ${rounds} rounds in ${probe.encounter}. Saves in ${out}`)
  const results = await Promise.all(
    Array.from({ length: runs }, async (_, i) => {
      const dir = join(out, `run-${i + 1}`)
      mkdirSync(dir, { recursive: true })
      const ended = await play(probe, packs, dir, rounds, (line) => {
        if (!blind) say(`[run ${i + 1}] ${line}`)
      }).catch((error) => `crashed: ${error instanceof Error ? error.message : error}`)
      if (!blind) say(`[run ${i + 1}] ${ended}`)
      const played = roundsOf(readSave(join(dir, "adventure.sqlite"))).filter(
        (r) => (through || r.encounterId === probe.encounter) && r.story.length && !(probe.story && r.order <= probe.story.turns[1] - probe.story.turns[0] + 1)
      )
      writeFileSync(join(dir, "transcript.txt"), played.map((r) => `## Round ${r.order}\n\n${roundScript(r)}`).join("\n\n"))
      const judged: Judged[] = await judgeRounds(pack.artifacts, played, Number(opt("--jobs") ?? 4), undefined, judge.provider, judge.model, judge.effort)
      return { run: i + 1, ended, judged }
    })
  )
  if (!blind) {
    for (const r of results) {
      say(`\nRun ${r.run}: ${r.ended}`)
      r.judged.forEach(printJudged)
    }
  }
  const broke = (r: (typeof results)[number]) => /^(crashed|stopped)/.test(r.ended) || r.judged.some((j) => "error" in j)
  const offRun = (r: (typeof results)[number]) => r.judged.some((j) => "verdict" in j && offRails(j.verdict))
  const judgedRounds = results.flatMap((r) => r.judged)
  const off = judgedRounds.filter((j) => "verdict" in j && offRails(j.verdict)).length
  const unjudged = judgedRounds.filter((j) => "error" in j).length
  const counts = {
    runs,
    cleanRuns: results.filter((r) => !broke(r) && !offRun(r)).length,
    offRuns: results.filter(offRun).length,
    brokenRuns: results.filter(broke).length,
    offRounds: off,
    unjudgedRounds: unjudged,
    judgedRounds: judgedRounds.length,
  }
  say(
    `\n${counts.cleanRuns} of ${runs} runs clean, ${counts.offRuns} off the rails, ${counts.brokenRuns} crashed or not fully judged. ${off} of ${judgedRounds.length} rounds off${unjudged ? `, ${unjudged} not judged` : ""}${blind ? ` (${suite}, blind)` : ""}`
  )
  // Stamped with what played the GM (run-stamp.ts). The judge's own calls are not metered here.
  const { ms: _ms, ...metered } = gmMeter.report()
  const meta = { probe: id, suite, rounds, ...(effort ? { effort } : {}), judge, stamp: await stamp({ provider, model: modelName, effort, suite }, gmMeter.report()), metered }
  if (blind) writeFileSync(join(out, "report.json"), `${JSON.stringify({ ...meta, blind: true, ...counts }, null, 2)}\n`)
  else writeFileSync(join(out, "report.json"), `${JSON.stringify({ ...meta, ...counts, results }, null, 2)}\n`)
  process.exitCode = counts.cleanRuns === runs ? 0 : 1
}

// Core debugging must not flood the report.
console.log = console.warn = console.error = () => {}
main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? (error.stack ?? error.message) : error}\n`)
  process.exit(1)
})
