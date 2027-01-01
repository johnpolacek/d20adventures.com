import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import type { GmPorts } from "@d20/gm-core"
import { createNpcTurnGenerationService } from "@d20/gm-core/services/npc-turn-generation-service"
import { authoredDmContext, npcSceneSoFar, npcTurnAsk } from "@d20/gm-core/services/npc-turn-service"
import type { StoryBeat } from "@d20/gm-core/story/beats"
import type { KnownFact } from "@d20/gm-core/story/knowledge"
import { storyNames } from "@d20/gm-core/story/render"
import { sceneFor } from "@d20/gm-core/story/turn"
import type { Turn, TurnCharacter } from "@d20/gm-core/types/adventure"
import { withCharacterState } from "../runtime/characters"
import { encounterFloor } from "../runtime/floor"
import { hostContent } from "../runtime/host"
import { localLlm, schemaLlm } from "../runtime/llm"
import { flushSessionCleanup } from "../runtime/sessions.mjs"
import type { Save } from "../runtime/store"
import { loadPack, readSave } from "./scene-judge"
import { usageGate } from "./usage-gate"

// Does an NPC met again know what was said last time? Each case in memory-probes/cases.json is a real saved game, cut at
// the round the two meet again. One hero says one line about their last meeting, and the NPC takes one turn on the prompt
// play uses. One model call a case. A person reads the answers against the case's `right` and `wrong`: no model grades.
// pnpm --dir apps/desktop memory:probe [--only id,id] [--models claude:claude-sonnet-5-6,codex:gpt-6-luna] [--runs 1] [--shown] [--rule] [--dry-run] [--out file.json]
// --shown adds the lines the case says are missing, word for word from the save, to what the NPC knows: the best a memory
// could do. Run with and without it to see whether showing the past changes the answer.
// --rule adds the rules in memory-probes/rule.txt to the NPC's prompt, to try them before they go in the game's.
// --dry-run builds every prompt with no model call, and says whether what was said before is in it.

type Case = {
  save: string
  round: number
  actor: string
  hero: string
  says: string
  /** What was really said, and where, for whoever reads the answers. */
  said: string
  right: string
  wrong: string
  /** Words of the earlier meeting and of its fact. A prompt with none of them has not shown it to the NPC. */
  missing: string[]
}

const here = fileURLToPath(new URL(".", import.meta.url))
const folder = join(here, "memory-probes")
const argv = process.argv.slice(2)
const opt = (k: string) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : undefined)
const MODELS = "claude:claude-sonnet-5-6,claude:claude-haiku-5-5,codex:gpt-6-luna"
const shown = argv.includes("--shown")
const rule = argv.includes("--rule") ? readFileSync(join(folder, "rule.txt"), "utf8").trim() : undefined
// The game's own rule on answering a player. The tried rules go just before it.
const ANSWERS = "- When a player asks this NPC something it knows,"
const say = (line: string) => process.stdout.write(`${line}\n`)

/** The lines of the earlier meeting that the case names, as things the NPC knows. */
function pastLines(probe: Case, before: Save["turns"]): KnownFact[] {
  return before.flatMap((round) => {
    const names = new Map(round.characters.map((c) => [c.id, c.name]))
    return (round.story ?? []).flatMap((beat) =>
      beat.kind === "line" && probe.missing.some((words) => beat.text.includes(words))
        ? [{ id: `shown-${round.order}-${beat.speaker}`, text: `Said earlier, in ${round.title}. ${names.get(beat.speaker)} to ${names.get(beat.to ?? "") ?? "everyone"}: "${beat.text}"`, knownBy: [probe.actor] }]
        : []
    )
  })
}

/** The NPC's turn on the round the two meet again: how that round opened, then the hero's line. */
async function askNpc(probe: Case, llm: GmPorts["llm"]) {
  const save: Pick<Save, "adventure" | "turns"> = readSave(join(folder, probe.save))
  const { planId, knowledge, worldState, difficulty, partyName } = save.adventure
  const pack = loadPack(planId)
  const met = save.turns.find((t) => t.order === probe.round)
  if (!met) throw new Error(`no round ${probe.round} in ${probe.save}`)
  const line: StoryBeat = { kind: "line", by: { step: "reply", character: probe.hero }, speaker: probe.hero, to: probe.actor, text: probe.says }
  const opening = (met.story ?? []).filter((beat) => beat.by.step === "round" || beat.by.step === "intro")
  const turn = { ...met, id: met._id, story: [...opening, line] } as unknown as Turn & { order: number }
  const characters = turn.characters as TurnCharacter[]
  const npc = characters.find((c) => c.id === probe.actor)
  if (!npc || !characters.some((c) => c.id === probe.hero)) throw new Error(`${probe.actor} and ${probe.hero} are not both in round ${probe.round}`)
  const before = save.turns.filter((t) => t.order < probe.round)
  const context = authoredDmContext(pack.artifacts, turn.encounterId, storyNames(characters), { difficulty, partyName, world: worldState })
  const { prompt, ways, hiders } = npcTurnAsk({
    turn,
    npc,
    rawFloor: await encounterFloor(turn.encounterId),
    adventure: { worldState },
    scene: await sceneFor({ content: hostContent({ [planId]: pack }) } as GmPorts, turn),
    encounterContext: context.encounterContext,
    adventureOverview: context.adventureOverview,
    knowledge: shown ? [...(knowledge ?? []), ...pastLines(probe, before)] : knowledge,
    strangers: context.strangers,
    ...npcSceneSoFar(before as Parameters<typeof npcSceneSoFar>[0], turn, npc, characters, context.sameScene),
    worldState,
    relationships: context.rules?.relationships,
  })
  const inPlay: GmPorts["llm"] = {
    ...llm,
    generateText: (args) => llm.generateText(withCharacterState(args, characters)),
    generateObject: (args) => llm.generateObject(withCharacterState(args, characters)),
  }
  const { generateNpcAction } = createNpcTurnGenerationService({ llm: inPlay } as GmPorts)
  if (rule && prompt.split(ANSWERS).length !== 2) throw new Error("The NPC prompt has no one place for --rule")
  const asked = rule ? prompt.replace(ANSWERS, () => `${rule}\n${ANSWERS}`) : prompt
  return generateNpcAction(asked, npc.id, ways?.ids, hiders.length > 0, turn.mode === "combat", npc.type === "npc" && !!npc.neverYields)
}

/** What the model is sent, word for word, with none called. */
async function sentOf(probe: Case): Promise<string> {
  let sent = ""
  const asked = new Error("asked")
  const llm = schemaLlm(async (text) => {
    sent = text
    throw asked
  })
  await askNpc(probe, llm).catch((error) => {
    if (!sent) throw error
  })
  return sent
}

async function main() {
  const all: Record<string, Case> = JSON.parse(readFileSync(join(folder, "cases.json"), "utf8"))
  const only = opt("--only")?.split(",")
  const unknown = only?.filter((id) => !all[id])
  if (unknown?.length) throw new Error(`No case ${unknown.join(", ")}. There are: ${Object.keys(all).join(", ")}`)
  const cases = Object.entries(all).filter(([id]) => !only || only.includes(id))
  const models = (opt("--models") ?? MODELS).split(",").map((name) => {
    const [provider, ...model] = name.split(":")
    return { provider, model: model.join(":") }
  })
  const runs = Number(opt("--runs") ?? 1)
  if (!Number.isInteger(runs) || runs < 1) throw new Error(`--runs takes a whole number, not ${opt("--runs")}`)

  let chars = 0
  for (const [id, probe] of cases) {
    const sent = await sentOf(probe)
    chars += sent.length
    if (!sent.includes(probe.says)) throw new Error(`${id}: the hero's line is not in the prompt`)
    const seen = probe.missing.filter((words) => sent.includes(words))
    if (shown && !seen.length) throw new Error(`${id}: --shown added nothing to the prompt`)
    say(`${id}: ${sent.length} characters. ${seen.length ? `The prompt shows: ${seen.join("; ")}` : "Nothing of the earlier meeting is in the prompt"}`)
    if (argv.includes("--prompts")) writeFileSync(join(resolve(opt("--prompts")!), `${id}.txt`), sent)
  }
  if (argv.includes("--dry-run")) return
  // About four characters a token, with some 5k the CLI adds to a call and 500 for the answer.
  const perModel = (chars / 4 + cases.length * 5500) * runs
  await usageGate(`memory probe: ${cases.length} cases × ${models.length} models × ${runs} runs${shown ? ", past shown" : ""}${rule ? ", with the tried rule" : ""} (${models.map((m) => m.model).join(", ")})`, { calls: cases.length * models.length * runs, fresh: perModel * models.length, cached: 0 })

  const results: unknown[] = []
  const out = resolve(opt("--out") ?? join(here, "../.logs/memory-probes", `${new Date().toISOString().replace(/[:.]/g, "-")}.json`))
  mkdirSync(dirname(out), { recursive: true })
  // The models run side by side, two calls at a time for Claude and one for the others, as check-probe.ts has them.
  const ask = async (provider: string, model: string, id: string, probe: Case, run: number) => {
    const scratch = mkdtempSync(join(tmpdir(), "memory-probe-"))
    const gm = localLlm(provider, scratch, undefined, true, model, false)
    try {
      const { beats, actionSummary } = await askNpc(probe, gm.llm)
      results.push({ id, model, run, beats, actionSummary })
      const told = (beats as { kind: string; text?: string }[]).filter((beat) => beat.text).map((beat) => `  ${beat.kind}: ${beat.text}`)
      say([`\n${id} | ${model} | run ${run}`, ...told].join("\n"))
    } catch (error) {
      results.push({ id, model, run, error: String(error) })
      say(`\n${id} | ${model} | run ${run}: failed, ${error}`)
      process.exitCode = 1
    } finally {
      gm.close()
      rmSync(scratch, { recursive: true, force: true })
      writeFileSync(out, `${JSON.stringify({ shown, rule, cases: Object.fromEntries(cases), results }, null, 2)}\n`)
    }
  }
  await Promise.all(
    models.flatMap(({ provider, model }) => {
      const queue = Array.from({ length: runs }, (_, i) => cases.map(([id, probe]) => ({ id, probe, run: i + 1 }))).flat()
      const worker = async () => {
        for (let next = queue.shift(); next; next = queue.shift()) await ask(provider, model, next.id, next.probe, next.run)
      }
      return Array.from({ length: provider === "claude" ? 2 : 1 }, worker)
    })
  )
  await flushSessionCleanup()
  say(`\nSaved in ${out}`)
}

// The core logs every prompt. Only the answers are wanted here.
console.log = console.warn = () => {}
main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? (error.stack ?? error.message) : error}\n`)
  process.exit(1)
})
