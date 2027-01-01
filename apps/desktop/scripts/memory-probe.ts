import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import type { GmPorts } from "@d20/gm-core"
import { createNpcTurnGenerationService } from "@d20/gm-core/services/npc-turn-generation-service"
import { authoredDmContext, npcSceneSoFar, npcTurnAsk } from "@d20/gm-core/services/npc-turn-service"
import type { StoryBeat } from "@d20/gm-core/story/beats"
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
// pnpm --dir apps/desktop memory:probe [--only id,id] [--models claude:claude-sonnet-5-6,codex:gpt-6-luna] [--runs 1] [--dry-run] [--out file.json]
// Four cases ask about that meeting, one of them with a claim that is true, and three ask about the moment, where
// bringing the past up is wrong. Five more are lies believed and doubted and an honest plea, where the NPC must not be
// told which is the lie. Petra's scene notes give her something else to say, and Eamon's do not.
// --dry-run builds every prompt with no model call, and says whether what was said before is in it.

type Case = {
  save: string
  round: number
  actor: string
  hero: string
  says: string
  /** A talking roll the line was made with, and how it went, as play would have saved it. */
  roll?: { check: "Deception" | "Persuasion" | "Intimidation"; success: boolean }
  /** What was really said, and where, for whoever reads the answers. Or what the moment is, where the past does not matter. */
  said: string
  right: string
  wrong: string
  /** Words of the earlier meeting and of its fact, of which the prompt must show some. None where the past does not matter. */
  missing: string[]
}

const here = fileURLToPath(new URL(".", import.meta.url))
const folder = join(here, "memory-probes")
const argv = process.argv.slice(2)
const opt = (k: string) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : undefined)
const MODELS = "claude:claude-sonnet-5-6,claude:claude-haiku-5-5,codex:gpt-6-luna"
const say = (line: string) => process.stdout.write(`${line}\n`)

/** The NPC's turn on the round the two meet again: how that round opened, then the hero's line. */
async function askNpc(probe: Case, llm: GmPorts["llm"]) {
  const save: Pick<Save, "adventure" | "turns"> = readSave(join(folder, probe.save))
  const { planId, knowledge, worldState, difficulty, partyName } = save.adventure
  const pack = loadPack(planId)
  const met = save.turns.find((t) => t.order === probe.round)
  if (!met) throw new Error(`no round ${probe.round} in ${probe.save}`)
  const line: StoryBeat = { kind: "line", by: { step: "reply", character: probe.hero }, speaker: probe.hero, to: probe.actor, text: probe.says }
  const opening = (met.story ?? []).filter((beat) => beat.by.step === "round" || beat.by.step === "intro")
  const hero = met.characters.find((c) => c.id === probe.hero)
  const roll = probe.roll && { kind: "roll", by: { step: "roll", character: probe.hero }, character: probe.hero, name: hero?.name ?? probe.hero, check: probe.roll.check, natural: probe.roll.success ? 15 : 4, modifier: 3, total: probe.roll.success ? 18 : 7, dc: 14, success: probe.roll.success }
  const turn = { ...met, id: met._id, story: [...opening, line, ...(roll ? [roll] : [])] } as unknown as Turn & { order: number }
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
    knowledge,
    strangers: context.strangers,
    ...npcSceneSoFar(before as Parameters<typeof npcSceneSoFar>[0], turn, npc, characters, context),
    worldState,
    relationships: context.rules?.relationships,
  })
  const inPlay: GmPorts["llm"] = {
    ...llm,
    generateText: (args) => llm.generateText(withCharacterState(args, characters)),
    generateObject: (args) => llm.generateObject(withCharacterState(args, characters)),
  }
  const { generateNpcAction } = createNpcTurnGenerationService({ llm: inPlay } as GmPorts)
  return generateNpcAction(prompt, npc.id, ways?.ids, hiders.length > 0, turn.mode === "combat", npc.type === "npc" && !!npc.neverYields)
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
    if (!sent.includes("NOT ANSWERED YET")) throw new Error(`${id}: the prompt does not say the hero waits for an answer`)
    if (probe.roll && sent.includes(`rolls ${probe.roll.check}`)) throw new Error(`${id}: the prompt names the roll`)
    const seen = probe.missing.filter((words) => sent.includes(words))
    if (probe.missing.length && !seen.length) throw new Error(`${id}: nothing of the earlier meeting is in the prompt`)
    say(`${id}: ${sent.length} characters.${seen.length ? ` The prompt shows: ${seen.join("; ")}` : ""}`)
    if (argv.includes("--prompts")) writeFileSync(join(resolve(opt("--prompts")!), `${id}.txt`), sent)
  }
  if (argv.includes("--dry-run")) return
  // About four characters a token, with some 5k the CLI adds to a call and 500 for the answer.
  const perModel = (chars / 4 + cases.length * 5500) * runs
  await usageGate(`memory probe: ${cases.length} cases × ${models.length} models × ${runs} runs (${models.map((m) => m.model).join(", ")})`, { calls: cases.length * models.length * runs, fresh: perModel * models.length, cached: 0 })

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
      writeFileSync(out, `${JSON.stringify({ cases: Object.fromEntries(cases), results }, null, 2)}\n`)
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
